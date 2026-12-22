/* =====================================================================================
   NEON CITY · people who remember you
   Every person in Halcyon Ward has a stable identity (same name, face and voice every visit)
   and a memory that is saved to your O-Account:
     met count, relationship (-100..100), when they last saw you, whether they know your name,
     and a list of facts: you bought from them, tipped, insulted, apologised, hit them with
     your car, finished or failed their job, or something they SAW or HEARD about you.
   Gossip: named characters pass facts to each other over time, and anyone within 30 m of an
   event witnesses it. So the noodle vendor can bring up what the warden saw you do last night.
   Talking: E opens a conversation. Pick a line (1-9) or TYPE anything; a keyword brain
   understands names ("I'm Kai"), questions ("where's the garage?", "do you remember me?"),
   apologies, insults, jobs, rumours and directions, and answers in character.
   EXPAND: add a character to CAST (id, name, place, look, lines, services). Add a topic by
   adding a regex + handler to INTENTS. Everything else (memory, gossip, voice) is automatic.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, NC = window.NC, C = NC.C, U = OASIS.util;

  var FIRST = ['Ari', 'Bex', 'Cato', 'Dara', 'Emi', 'Faro', 'Gia', 'Hal', 'Ines', 'Jax', 'Kiri', 'Lio', 'Mara', 'Nico', 'Odi', 'Pia', 'Quin', 'Rhea', 'Sol', 'Tavi', 'Uma', 'Vos', 'Wren', 'Xio', 'Yuki', 'Zed', 'Amaru', 'Bao', 'Chidi', 'Dev', 'Esme', 'Femi', 'Goro', 'Hana', 'Ilya', 'Juno', 'Kofi', 'Lena', 'Mo', 'Nadia', 'Oren', 'Priya', 'Ravi', 'Suki', 'Teo', 'Vik', 'Yara'];
  var LAST = ['Okafor', 'Lindqvist', 'Tanaka', 'Moreau', 'Haddad', 'Novak', 'Reyes', 'Mbeki', 'Castell', 'Ivanova', 'Park', 'Sato', 'Adeyemi', 'Kova', 'Brandt', 'Quill', 'Saar', 'Ortega', 'Wilde', 'Achebe', 'Lund', 'Varga', 'Iyer', 'Duarte'];
  var SKIN = ['#f1c9a5', '#e0ac85', '#c68863', '#a66b47', '#7c4a2e', '#5a3420', '#3e2416', '#d9b18f'];
  var CLOTH = ['#1b1d26', '#2a2f3d', '#3b1f2e', '#14232b', '#2d2a22', '#41413f', '#0f0f14', '#2b1846', '#3a1414', '#123a32', '#40362a', '#252525'];
  var GLOW = ['#38f2ff', '#ff3fd2', '#7dffb2', '#ffd36e', '#9a7dff', '#ff5a3a'];
  var STOP = /^(fine|good|ok|okay|hungry|sorry|lost|here|back|new|tired|bored|ready|just|not|so|very|the|a|an|looking|trying|going|from|in|at|on|alright|well|great|cool)$/i;

  /* ---------------------------------------------------------------- the cast */
  var CAST = [
    { id: 'wen', name: 'Auntie Wen', role: 'noodle vendor', at: [-21, 22.3], face: 0, voice: 175,
      look: { skin: '#d9b18f', top: '#7a1f2b', bottom: '#1b1d26', hair: '#d8d8d8', coat: '#5a1622', hat: false, height: 0.94 },
      intro: 'First time at my stall? Sit, sit. Nobody in Halcyon Ward goes hungry in this rain. Not while I am alive.',
      self: 'Thirty-one years at this corner. I have fed cops, couriers, a mayor, and two people who later became cops.',
      district: 'Halcyon Ward. The rain never stops, so we stopped waiting for it to. Everyone ends up at my stall eventually.',
      services: [{ label: 'Buy a bowl of noodles · 3 OC', fn: 'noodles' }, { label: 'Ask for delivery work', fn: 'job', job: 'wen-delivery' }] },
    { id: 'juno', name: 'Juno', role: 'street musician', at: [17, -19], face: -0.73, voice: 230,
      look: { skin: '#7c4a2e', top: '#2b1846', bottom: '#0f0f14', hair: '#ff3fd2', glow: '#ff3fd2', coat: '#1a0f2a', height: 1.02 },
      intro: 'Oh, an audience. Stay for one song. If you hate it, I will play a sadder one.',
      self: 'I play the square every night. The rain is my drummer. It is very reliable and never asks for money.',
      district: 'The square is the only place where the city slows down. That is why I play here.',
      services: [{ label: 'Tip Juno · 5 OC', fn: 'tip' }, { label: 'Request a song', fn: 'request' }, { label: 'Hand out flyers for the show', fn: 'job', job: 'juno-flyers' }] },
    { id: 'kas', name: 'Kasimir Vale', role: 'fixer', at: [50.5, -50.5], face: -Math.PI / 4, voice: 95,
      look: { skin: '#e0ac85', top: '#0f0f14', bottom: '#0f0f14', hair: '#111', coat: '#16161c', hat: true, hatColor: '#0a0a0e', glow: '#ffd36e', height: 1.06 },
      intro: 'You have the look of someone who needs credits and does not ask questions. Good. I have both kinds of work.',
      self: 'I connect people who need things moved with people who move things. Nobody remembers my face. Mostly.',
      district: 'Halcyon is a machine that runs on favours. I keep a ledger of all of them.',
      services: [{ label: 'Take a courier job', fn: 'job', job: 'kas-courier' }, { label: 'Ask about the data shards', fn: 'shards' }] },
    { id: 'reyes', name: 'Warden Reyes', role: 'city warden', at: [12, -30.5], face: -0.375, voice: 120,
      look: { skin: '#a66b47', top: '#14232b', bottom: '#14232b', hair: '#111', hat: true, hatColor: '#0c1a22', glow: '#38f2ff', coat: '#0c1a22', height: 1.04 },
      intro: 'Warden Reyes, Ward Nine. I see everything that happens on these streets, so let us keep it boring.',
      self: 'Twelve years on the beat. The streets got wetter and the cars got faster. I got more patient.',
      district: 'Mostly decent people. A few bad drivers. I keep a list of the bad drivers.',
      services: [{ label: 'Ask about your record', fn: 'record' }] },
    { id: 'pixel', name: 'Pixel', role: 'courier kid', at: [-30.5, -12], face: 1.2, voice: 290,
      look: { skin: '#c68863', top: '#e0b830', bottom: '#1b1d26', hair: '#38f2ff', glow: '#7dffb2', height: 0.82 },
      intro: 'Whoa, nice ride. Bet it is not as fast as me on foot. Okay it is. Wanna race the checkpoints anyway?',
      self: 'Fastest courier in the ward. Twelve years old, which is like forty in courier years.',
      district: 'I know every shortcut. Rooftops, back alleys, the bit under the sky-rail where it does not rain.',
      services: [{ label: 'Race Pixel through the checkpoints', fn: 'job', job: 'pixel-race' }, { label: 'Brag about your speed and drift records', fn: 'records' }] },
    { id: 'imani', name: 'Doc Imani', role: 'street medic', at: [-50.5, 10], face: Math.PI / 2, voice: 160,
      look: { skin: '#5a3420', top: '#e8f0ff', bottom: '#2a2f3d', hair: '#1a1410', glow: '#7dffb2', coat: '#d0d8e0', height: 0.98 },
      intro: 'Clinic is open. Whatever happened, I have seen worse tonight, and it is not even late.',
      self: 'I patch up whoever walks in. Couriers, mostly. Sometimes people who got hit by couriers.',
      district: 'This ward bleeds neon and rainwater. I handle the rest.',
      services: [{ label: 'Get patched up · 4 OC', fn: 'heal' }] },
    { id: 'tomasz', name: 'Tomasz', role: 'mechanic', at: [-14, 50.5], face: Math.PI, voice: 105,
      look: { skin: '#f1c9a5', top: '#40362a', bottom: '#2d2a22', hair: '#6b4a2a', hat: true, hatColor: '#c05a1a', height: 1.08 },
      intro: 'That VANTA yours? Pretty thing. Bring it by when you dent it. You will dent it.',
      self: 'I fix cars, drones and once a vending machine that had feelings. Do not ask.',
      district: 'Everybody drives too fast here. Good for business.',
      services: [{ label: 'Repair the VANTA-7 · 10 OC', fn: 'repair' }, { label: 'Respray paint and glow · 40 OC', fn: 'paint' }] },
    { id: 'sable', name: 'Sable', role: 'bartender', at: [50.5, 14], face: -Math.PI / 2, voice: 140,
      look: { skin: '#3e2416', top: '#0f0f14', bottom: '#3b1f2e', hair: '#e8e8f0', glow: '#9a7dff', coat: '#24104a', height: 1.0 },
      intro: 'Welcome to The Low Note. I remember every face and every tab. You do not have a tab. Yet.',
      self: 'I pour drinks and listen. People tell bartenders everything. I tell no one. Usually.',
      district: 'You want to know what really happens in Halcyon? Sit at my bar for an hour.',
      services: [{ label: 'Ask what people are saying about you', fn: 'gossip' }, { label: 'Drive a regular home safely', fn: 'job', job: 'sable-fare' }] }
  ];
  NC.CAST = CAST;

  /* callback lines: what someone says when they remember a fact. {n} = your name, {who} = gossip source */
  var CALLBACK = {
    hit: ['You again. My hip still remembers your bumper.', 'Last time I saw you, I was on the ground. Remember that?', 'Stay on your side of the curb this time.'],
    near_miss: ['You nearly flattened me last time. I have not forgotten.', 'Slow down near me, okay? Last time was too close.'],
    saw_hit: ['I saw you run someone down by the square. Not a great look.', 'Weren\'t you the one who knocked that person flying?'],
    saw_crash: ['I watched you wrap that car around a wall. Spectacular. Terrible, but spectacular.'],
    heard: ['{who} told me about you.', 'Word travels. {who} mentioned you.'],
    bought: ['Same as last time?', 'Good to see a regular.'],
    tip: ['My favourite listener is back.', 'You tipped last time. I remember the generous ones.'],
    job_done: ['Clean work on that job. People noticed.', 'You delivered. That counts for something here.'],
    job_failed: ['Last job did not go well. I am still cleaning that up.', 'You owe me a delivery, you know.'],
    insult: ['Come to apologise?', 'You were rude last time. I remember rude.'],
    apology: ['We are square. For now.'],
    compliment: ['Ah, the charmer is back.'],
    told_name: ['{n}! You came back.', 'Evening, {n}.'],
    race_won: ['You beat me last time. Rematch?'], race_lost: ['Ready to lose again?'],
    healed: ['How are the stitches holding?'],
    shards: ['{v} shards so far. Bring me the rest and I will know what the Spire is hiding.', 'Still hunting shards? {v} is more than most find in a year.'],
    speed_record: ['{v} km/h through the trap. The whole ward heard the gantry squeal.', 'Clocked at {v}. You know that is a residential street, right?'],
    drift_king: ['{v} points sideways. You are wearing my tyres out and I love it.', 'Heard you held a {v} point slide. My tyre bill thanks you.'],
    fare_done: ['My regulars say you drive them home gentle. Rare, in this ward.'], flyers: ['Half the square came to my set because of your flyers.'],
    painted: ['How is the new paint holding up in this rain?'], requested: ['Want to hear your song again?']
  };
  var WEIGHT = { hit: 10, job_failed: 8, saw_hit: 7, insult: 7, near_miss: 6, job_done: 6, tip: 5, race_won: 5, heard: 4, saw_crash: 4, bought: 3, healed: 3, painted: 3, requested: 3, compliment: 3, apology: 2, race_lost: 2, told_name: 1, shards: 3, speed_record: 5, drift_king: 5, fare_done: 5, flyers: 4 };
  var HEARD_TXT = { hit: 'you hit someone with your car', near_miss: 'you nearly ran someone over', job_done: 'you finished a job without trouble', job_failed: 'you dropped a job', tip: 'you tip musicians', insult: 'you were rude to someone', crash: 'you crashed spectacularly', race_won: 'you beat Pixel in a race', told_name: 'your name', speed_record: 'you went through a speed trap like a comet', drift_king: 'you can hold a drift for a whole block', fare_done: 'you drive people home safe', flyers: 'you hand out flyers for Juno', shards: 'you hunt data shards' };

  NC.People = function (scene, ctx, opts) {
    var tier = ctx.stage.tier, PED = opts.count || (tier === 'high' ? 120 : tier === 'balanced' ? 80 : 45);
    var crowd = K.Crowd(scene, PED + CAST.length + 4, { drawDistance: tier === 'low' ? 90 : 150 });
    var save = K.save, now = function () { return Date.now(); };
    var MEM = save.get('npcMemory', {}), PLAYER = save.get('player', { name: null, rep: 0, hits: 0, crashes: 0, jobs: 0, fails: 0, tips: 0, meals: 0 });
    var dirty = false; setInterval(function () { if (dirty) { save.set('npcMemory', MEM); save.set('player', PLAYER); dirty = false; } }, 2000);
    window.addEventListener('beforeunload', function () { save.set('npcMemory', MEM); save.set('player', PLAYER); });
    function mem(id) { return MEM[id] || (MEM[id] = { met: 0, rel: 0, facts: [], last: 0, name: false }); }
    function remember(id, k, extra) {
      var m = mem(id), f = m.facts.find(function (x) { return x.k === k && (!extra || x.from === extra.from); });
      if (f) { f.n++; f.t = now(); } else { f = Object.assign({ k: k, t: now(), n: 1 }, extra || {}); m.facts.push(f); }
      m.facts.sort(function (a, b) { return b.t - a.t; }); if (m.facts.length > 16) m.facts.length = 16; dirty = true;
    }
    function rel(id, d) { var m = mem(id); m.rel = U.clamp(m.rel + d, -100, 100); dirty = true; }
    NC.player = PLAYER; NC.mem = mem; NC.remember = remember;

    /* ---------- spawn the cast ---------- */
    var people = [];
    CAST.forEach(function (c) {
      var p = crowd.add(c.look); p.pos.set(c.at[0], C.CURB, c.at[1]); p.yaw = c.face; p.homeYaw = c.face;
      p.def = c; p.id = c.id; p.name = c.name; p.named = true; p.home = p.pos.clone(); p.voice = c.voice; p.state = 'post';
      people.push(p);
    });
    // stall, synth stand, clinic sign etc. (simple props so the cast has a place)
    props(scene);

    /* ---------- pedestrians ---------- */
    var rng = K.rng(1337);
    for (var i = 0; i < PED; i++) {
      var f = FIRST[Math.floor(rng() * FIRST.length)], l = LAST[Math.floor(rng() * LAST.length)];
      var umb = rng() < 0.42, glow = rng() < 0.45 ? GLOW[Math.floor(rng() * GLOW.length)] : null;
      var look = { skin: SKIN[Math.floor(rng() * SKIN.length)], top: CLOTH[Math.floor(rng() * CLOTH.length)], bottom: CLOTH[Math.floor(rng() * CLOTH.length)], hair: rng() < 0.15 ? GLOW[Math.floor(rng() * GLOW.length)] : ['#120d0a', '#2a1a10', '#5a3a20', '#c8b8a0', '#0a0a0a'][Math.floor(rng() * 5)],
        coat: rng() < 0.45 ? CLOTH[Math.floor(rng() * CLOTH.length)] : null, umbrella: umb ? (rng() < 0.5 ? '#0b0d14' : '#1a0e22') : null, umbrellaGlow: umb && rng() < 0.7 ? GLOW[Math.floor(rng() * GLOW.length)] : null,
        glow: glow, hat: rng() < 0.15, hatColor: '#111', height: 0.9 + rng() * 0.18 };
      var p2 = crowd.add(look); if (!p2) break;
      p2.id = 'p' + i; p2.name = f + ' ' + l; p2.voice = 100 + rng() * 180; p2.temper = rng(); p2.warmth = rng();
      var bi = Math.floor(rng() * C.N), bj = Math.floor(rng() * C.N);
      p2.bi = bi; p2.bj = bj; p2.s = rng() * 236; p2.dir = rng() < 0.5 ? 1 : -1; p2.walk = 1.05 + rng() * 0.55; p2.state = 'walk'; p2.idleT = 0; p2.rng = K.rng(i * 77 + 3);
      if (bi === 4 && bj === 4) { p2.state = 'plaza'; p2.target = new THREE.Vector3((rng() - 0.5) * 50, C.CURB, (rng() - 0.5) * 50); }
      placeLoop(p2); people.push(p2);
    }
    NC.people = people;
    var RING = 29.5, SIDE = RING * 2;
    function placeLoop(p) {
      var s = ((p.s % (SIDE * 4)) + SIDE * 4) % (SIDE * 4), side = Math.floor(s / SIDE), t = s - side * SIDE, cx = NC.blockCenter(p.bi), cz = NC.blockCenter(p.bj);
      var x, z, yaw;
      if (side === 0) { x = cx - RING + t; z = cz - RING; yaw = Math.PI / 2; } else if (side === 1) { x = cx + RING; z = cz - RING + t; yaw = 0; }
      else if (side === 2) { x = cx + RING - t; z = cz + RING; yaw = -Math.PI / 2; } else { x = cx - RING; z = cz + RING - t; yaw = Math.PI; }
      if (p.dir < 0) yaw += Math.PI;
      p.tx = x; p.tz = z; p.tyaw = yaw;
    }

    /* where on a block's walking loop a point sits (inverse of placeLoop) */
    function loopParam(bi, bj, x, z) {
      var lx = x - NC.blockCenter(bi), lz = z - NC.blockCenter(bj);
      var d = [Math.abs(lz + RING), Math.abs(lx - RING), Math.abs(lz - RING), Math.abs(lx + RING)], side = d.indexOf(Math.min.apply(null, d));
      var t = side === 0 ? lx + RING : side === 1 ? lz + RING : side === 2 ? RING - lx : RING - lz;
      return side * SIDE + U.clamp(t, 0, SIDE);
    }

    /* ---------- conversation brain ---------- */
    function fill(s, who, v) { return s.replace(/\{n\}/g, PLAYER.name || 'friend').replace(/\{who\}/g, who || 'Someone').replace(/\{v\}/g, v == null ? 'a few' : Number(v).toLocaleString()); }
    function pick(a, seed) { return a[Math.abs(Math.floor(seed)) % a.length]; }
    function sinceText(m) {
      if (!m.last) return '';
      var h = (now() - m.last) / 3.6e6;
      if (h < 0.05) return ''; if (h < 1) return 'Back already? '; if (h < 20) return 'Good to see you again. '; if (h < 72) return 'Haven\'t seen you since yesterday. '; return 'It has been days. I wondered where you went. ';
    }
    function salient(m) {
      var best = null, bs = 0;
      m.facts.forEach(function (f) { var age = (now() - f.t) / 3.6e6, w = (WEIGHT[f.k] || 1) * (1 + Math.log(f.n + 1)) / (1 + age / 12); if (w > bs) { bs = w; best = f; } });
      return best;
    }
    function tone(m) { return m.rel > 40 ? 'warm' : m.rel < -30 ? 'cold' : 'neutral'; }
    function greet(p) {
      var m = mem(p.id), d = p.def || {}, line;
      if (!m.met) {
        line = d.intro || pick(['Evening. Strange weather, even for us.', 'Hm? Oh. Hi. Didn\'t see you there under all this rain.', 'You lost? Everyone looks lost in Halcyon at first.', 'Hey. Nice night for a walk, if you like getting wet.'], p.voice);
        var h = m.facts.find(function (f) { return f.k === 'heard' || f.k === 'saw_hit' || f.k === 'saw_crash'; });
        if (h) line += ' ' + (h.k === 'heard' ? 'Wait. ' + (h.from ? nameOf(h.from) : 'Someone') + ' mentioned you. Something about how ' + (HEARD_TXT[h.what] || 'you get around') + '.' : fill(pick(CALLBACK[h.k], p.voice)));
        else if (PLAYER.rep < -35) line += ' Wait... aren\'t you the one everyone keeps talking about?';
        else if (PLAYER.rep > 45) line += ' Hold on, I have heard good things about you.';
      } else {
        var f = salient(m), base = sinceText(m);
        if (m.name && PLAYER.name && (!f || (WEIGHT[f.k] || 1) < 5)) base = fill(pick(CALLBACK.told_name, m.met)) + ' ' + base;
        if (f && CALLBACK[f.k]) {
          var cb = f.k === 'heard' ? fill(pick(CALLBACK.heard, m.met), nameOf(f.from)) + ' Apparently ' + (HEARD_TXT[f.what] || 'you get around') + '.' : fill(pick(CALLBACK[f.k], m.met + f.n), null, f.v);
          if (f.n > 2 && (f.k === 'hit' || f.k === 'bought' || f.k === 'tip')) cb += ' That makes ' + f.n + ' times now.';
          line = base + cb;
        } else line = base + pick(['What can I do for you?', 'Still raining. Still here.', 'What brings you by?'], m.met);
        if (tone(m) === 'cold') line += pick([' Make it quick.', ' I am watching you.', ''], m.met);
        if (tone(m) === 'warm') line += pick([' Always good to see you.', ' You are one of the good ones.', ''], m.met);
      }
      return line;
    }
    function nameOf(id) { var p = people.find(function (x) { return x.id === id; }); return p ? p.name : 'Someone'; }
    function recount(p) {
      var m = mem(p.id); if (!m.met) return 'Remember you? We have never met. I would remember that jacket.';
      var bits = m.facts.filter(function (f) { return f.k !== 'told_name'; }).slice(0, 4).map(function (f) {
        var x = { hit: 'you hit me with your car', near_miss: 'you nearly ran me over', bought: 'you bought from me', tip: 'you tipped', job_done: 'you did a job for me', job_failed: 'you failed a job for me', insult: 'you insulted me', apology: 'you apologised', compliment: 'you were kind', race_won: 'you beat me in a race', race_lost: 'I beat you in a race', healed: 'I patched you up', painted: 'I resprayed your car', requested: 'you requested a song', saw_hit: 'I saw you hit someone', saw_crash: 'I saw you crash', shards: 'you found ' + (f.v || 'some') + ' data shards', speed_record: 'you hit ' + (f.v || 'silly') + ' km/h in a speed trap', drift_king: 'you drifted ' + (f.v || 'a lot of') + ' points', fare_done: 'you drove my regulars home', flyers: 'you handed out my flyers', heard: nameOf(f.from) + ' told me ' + (HEARD_TXT[f.what] || 'about you') }[f.k] || f.k;
        return x + (f.n > 1 ? ' (' + f.n + ' times)' : '');
      });
      var s = 'Of course I remember' + (m.name && PLAYER.name ? ', ' + PLAYER.name : '') + '. We have talked ' + m.met + ' time' + (m.met > 1 ? 's' : '') + '.';
      if (bits.length) s += ' ' + bits.join(', ').replace(/^./, function (c) { return c.toUpperCase(); }) + '.';
      if (!m.name) s += ' You never told me your name, though.';
      return s;
    }
    var PLACES = function () { return {
      noodles: { at: new THREE.Vector3(-21, 0, 24), say: 'Auntie Wen\'s stall, south-west corner of the square.' },
      garage: { at: new THREE.Vector3(-14, 0, 50), say: 'Tomasz\'s garage is just south of the square, across the road.' },
      bar: { at: new THREE.Vector3(50, 0, 14), say: 'The Low Note. East of the square, look for the violet sign.' },
      clinic: { at: new THREE.Vector3(-50, 0, 10), say: 'Doc Imani\'s clinic, west of the square. Green cross, cannot miss it.' },
      music: { at: new THREE.Vector3(17, 0, -19), say: 'Juno plays in the square every night, north-east side.' },
      fixer: { at: new THREE.Vector3(50, 0, -50), say: 'Kasimir? Corner north-east of the square. Long coat, gold glow. Do not stare.' },
      square: { at: new THREE.Vector3(0, 0, 0), say: 'Halcyon Square is the centre of the ward. Follow the giant Möbius sign.' }
    }; };
    var INTENTS = [
      [/\b(my name is|my name's|i'm called|call me|i am|i'm|im)\s+([a-z][a-z'\-]{1,15})/i, function (p, mt, m) {
        var nm = mt[2]; if (STOP.test(nm)) return null; nm = nm.charAt(0).toUpperCase() + nm.slice(1).toLowerCase();
        var had = PLAYER.name, same = had && had.toLowerCase() === nm.toLowerCase();
        PLAYER.name = nm; m.name = true; remember(p.id, 'told_name'); rel(p.id, 2);
        return same ? (m.met > 1 ? 'I know, ' + nm + '. I remember.' : nm + '. Got it.') : had && !same ? 'Funny, someone told me your name was ' + had + '. ' + nm + ' it is, then.' : nm + '. ' + pick(['I will remember that.', 'Good name for a rainy city.', 'Nice to meet you properly.'], p.voice);
      }],
      [/(what'?s|what is) my name|who am i|do you know my name/i, function (p, mt, m) { return m.name && PLAYER.name ? 'You are ' + PLAYER.name + '. I do not forget names.' : PLAYER.name ? 'I think I heard it was ' + PLAYER.name + ', but you never told me yourself.' : 'You never told me. Mystery suits you, I suppose.'; }],
      [/remember me|know me|have we met|met before|recogni[sz]e me/i, function (p) { return recount(p); }],
      [/(what'?s|what is) your name|who are you|your name/i, function (p) { return (p.def ? p.name + '. ' + p.def.self : 'I am ' + p.name + '. Just someone walking home.'); }],
      [/\b(job|work|gig|mission|task|earn|credits|money|hire)\b/i, function (p) { var j = p.def && p.def.services.find(function (s) { return s.fn === 'job'; }); if (j) { setTimeout(function () { svc(p, j); }, 50); return null; } return 'Work? Talk to Kasimir, north-east corner of the square. Or Auntie Wen, she always needs a delivery run.'; }],
      [/\b(food|eat|hungry|noodle|ramen|starving)\b/i, function (p) { if (p.id === 'wen') { return 'You came to the right corner. Three credits a bowl, best in the ward.'; } waypoint('noodles'); return 'Auntie Wen. ' + PLACES().noodles.say + ' I marked it for you.'; }],
      [/\b(where|find|how do i get|directions?|way to)\b.*\b(garage|mechanic|repair|bar|drink|low note|clinic|doctor|medic|heal|music|juno|square|plaza|fixer|kasimir|noodle|wen)\b/i, function (p, mt) {
        var w = mt[2].toLowerCase(), key = /garage|mechanic|repair/.test(w) ? 'garage' : /bar|drink|low/.test(w) ? 'bar' : /clinic|doctor|medic|heal/.test(w) ? 'clinic' : /music|juno/.test(w) ? 'music' : /fixer|kasimir/.test(w) ? 'fixer' : /noodle|wen/.test(w) ? 'noodles' : 'square';
        waypoint(key); return PLACES()[key].say + ' I put it on your compass.';
      }],
      [/rumou?r|gossip|news|what'?s (up|new|happening)|heard anything|word on the street|what are people saying/i, function (p) { return gossipLine(p); }],
      [/\b(rain|weather|storm|wet|umbrella)\b/i, function () { var w = NC.weather ? NC.weather.state : 'rain'; return w === 'storm' ? 'Storm\'s rolling in hard tonight. Lightning loves the Spire.' : w === 'drizzle' ? 'Just a drizzle. Practically sunshine, for Halcyon.' : 'Same rain as always. You get used to it. Or you leave.'; }],
      [/\b(sorry|apolog|my bad|forgive)/i, function (p, mt, m) { var bad = m.facts.some(function (f) { return f.k === 'hit' || f.k === 'insult' || f.k === 'near_miss' || f.k === 'job_failed'; }); if (bad) { rel(p.id, 8); remember(p.id, 'apology'); m.facts = m.facts.filter(function (f) { return f.k !== 'insult'; }); return pick(['Fine. Apology accepted. Do not make me regret it.', 'Alright. Thank you for saying it.', 'Hm. We are square. For now.'], p.voice); } return 'Sorry for what? You have been fine to me.'; }],
      [/\b(stupid|idiot|ugly|hate you|shut up|loser|dumb|moron|useless|trash)\b/i, function (p, mt, m) { rel(p.id, -10); remember(p.id, 'insult'); return pick(['Wow. I will remember that.', 'Charming. Truly.', 'Say that again and see what happens.', 'Noted. And I keep notes.'], p.voice + m.met); }],
      [/\b(nice|cool|love|great|beautiful|awesome|amazing|best|good job|like your)\b/i, function (p) { rel(p.id, 4); remember(p.id, 'compliment'); return pick(['Ha. Flattery works on me. Do not tell anyone.', 'You are sweet. Rare, around here.', 'Thank you. That made my night.'], p.voice); }],
      [/\b(thank|thanks|thx|cheers)\b/i, function (p) { rel(p.id, 1); return pick(['Any time.', 'Do not mention it.', 'Sure thing.'], p.voice); }],
      [/how are you|how'?s it going|you ok|how have you been|how do you feel/i, function (p, mt, m) { return tone(m) === 'warm' ? 'Better now you are here.' : tone(m) === 'cold' ? 'Fine until you showed up.' : pick(['Wet. Tired. Alive. The usual.', 'Can\'t complain. Well, I can. I won\'t.', 'Good night so far. Mostly.'], p.voice); }],
      [/\b(halcyon|city|ward|spire|oasis|mobius|möbius|sky.?rail|train)\b/i, function (p) { return p.def ? p.def.district : pick(['They say the Spire was built to touch the clouds. Now the clouds just sit on it.', 'The sky-rail never stops. Neither does anyone here.', 'The big Möbius sign in the square? Some company put it up. Now it is the only thing everyone agrees on.'], p.voice); }],
      [/\b(hi|hello|hey|yo|sup|evening|greetings)\b/i, function (p, mt, m) { return m.met > 1 ? pick(['Hey yourself.', 'Hello again.', 'Evening.'], m.met) : 'Hello there.'; }],
      [/\b(bye|goodbye|see you|later|gotta go|cya)\b/i, function () { return '__bye'; }]
    ];
    function gossipLine(p) {
      // something another character knows about you, or about the city
      var others = people.filter(function (x) { return x.named && x !== p; });
      for (var i = 0; i < others.length; i++) {
        var m = MEM[others[i].id]; if (!m) continue;
        var f = m.facts.find(function (x) { return ['hit', 'job_done', 'job_failed', 'tip', 'insult', 'race_won', 'near_miss', 'speed_record', 'drift_king', 'fare_done'].indexOf(x.k) >= 0; });
        if (f) return 'Word is ' + HEARD_TXT[f.k] + '. ' + others[i].name + ' was telling everyone.';
      }
      return pick(['They say the Spire\'s top floor has not had the lights off in nine years.', 'Someone keeps leaving origami cranes on the sky-rail pillars. Nobody knows who.', 'Kasimir is paying double for night runs this week.', 'Juno got offered a record deal. Turned it down. Says the square is better acoustics.', 'Pixel claims to have found a dry alley. Nobody believes it.'], p.voice + now() / 6e4);
    }
    function waypoint(key) { var pl = PLACES()[key]; if (pl && NC.setWaypoint) NC.setWaypoint(pl.at, key); }

    /* services (vendor actions). Each returns a line. */
    function svc(p, s) {
      var m = mem(p.id), line;
      switch (s.fn) {
        case 'noodles': var today = new Date().toDateString(), free = m.rel >= 60 && m.freeDay !== today; if (free) m.freeDay = today; if (free || K.oc.spend(3, 'Noodles at Auntie Wen\'s')) { if (free) ctx.hud.toast('Auntie Wen waves your money away. On the house, for a regular.'); remember(p.id, 'bought'); rel(p.id, 3); PLAYER.meals++; if (NC.heal) NC.heal(0.5); line = pick(['Extra chili, the way you like it.', 'Eat it while it is hot. The rain will cool it for you otherwise.', 'There. Now you look less like a ghost.'], PLAYER.meals); K.audio.success(); } else line = 'Three credits, dear. Come back when your wallet does.'; break;
        case 'tip': if (K.oc.spend(5, 'Tipped Juno')) { remember(p.id, 'tip'); rel(p.id, 6); PLAYER.tips++; line = 'You are a legend. This next one is for you.'; NC.music && NC.music.special(4); } else line = 'Nice thought. Empty pockets, though.'; break;
        case 'request': remember(p.id, 'requested'); line = m.rel > 15 ? 'For you? Anything. This one is called "Rain on the Spire".' : 'Requests are for tippers. But fine, one song.'; NC.music && NC.music.special(m.rel > 15 ? 6 : 2); break;
        case 'record': line = PLAYER.hits === 0 && PLAYER.crashes < 3 ? 'Clean record. Keep it that way and we will get along.' : 'Your file says ' + PLAYER.hits + ' pedestrian incident' + (PLAYER.hits === 1 ? '' : 's') + ' and ' + PLAYER.crashes + ' crash' + (PLAYER.crashes === 1 ? '' : 'es') + '. ' + (PLAYER.hits > 2 ? 'People are scared of your car.' : 'Drive softer.'); break;
        case 'heal': if (NC.health && NC.health() > 0.98) line = 'You are fine. Go home, drink water.'; else if (K.oc.spend(4, 'Doc Imani\'s clinic')) { NC.heal && NC.heal(1); remember(p.id, 'healed'); rel(p.id, 2); line = 'Hold still. There. Good as new. Mostly.'; K.audio.success(); } else line = 'Four credits. I take payment in credits, not promises.'; break;
        case 'repair': if (NC.car && NC.car.damage < 0.02) line = 'Car is fine. Not a scratch. Suspicious.'; else if (K.oc.spend(10, 'Repaired the VANTA-7')) { NC.car.damage = 0; rel(p.id, 2); remember(p.id, 'painted'); line = 'Hull is back to factory. Try to keep it that way for a whole night.'; K.audio.success(); } else line = 'Ten credits for parts. Labour is free, I like you.'; break;
        case 'paint': if (K.oc.spend(40, 'Resprayed the VANTA-7')) { var cols = [[0x101018, 0x38f2ff], [0x2a0612, 0xff3fd2], [0xd8dce4, 0x7dffb2], [0x0a1a3a, 0xffd36e], [0x1a0a2a, 0x9a7dff], [0x05140e, 0x7dffb2]]; var c = cols[(PLAYER.paint = ((PLAYER.paint || 0) + 1) % cols.length)]; NC.car.setPaint(c[0], c[1]); save.set('carPaint', c); remember(p.id, 'painted'); rel(p.id, 3); line = 'Fresh coat, new glow. She is beautiful. Do not crash her.'; K.audio.success(); } else line = 'Forty credits. Good paint is not cheap.'; break;
        case 'gossip': line = PLAYER.rep > 30 ? 'They like you. Couriers say you are reliable, Juno says you tip. Keep it up.' : PLAYER.rep < -20 ? 'Honestly? They say you drive like the rain owes you money. ' + (PLAYER.hits ? PLAYER.hits + ' people hit. ' : '') + 'Fix that.' : 'Not much yet. You are new. Do something memorable.'; if (PLAYER.name) line += ' And they know you as ' + PLAYER.name + '.'; break;
        case 'shards': var stS = NC.activityStats ? NC.activityStats() : null;
          if (!stS) line = 'Shards? Not tonight.';
          else if (stS.shards >= stS.total) line = 'All ' + stS.total + '. Every last one. I owe you a favour, and I always pay my favours.';
          else { var nx = NC.nearestShard ? NC.nearestShard() : null; line = (stS.shards ? 'You have ' + stS.shards + ' of ' + stS.total + '. ' : 'Old Spire data, scattered when the uplink cracked. ' + stS.total + ' shards, glowing teal. I pay two credits a piece. ') + (nx ? 'One is pinging close. I put it on your compass.' : 'None close to here. Try further out.'); if (nx && NC.setWaypoint) NC.setWaypoint(nx, 'shard'); }
          rel(p.id, 1); break;
        case 'records': var stR = NC.activityStats ? NC.activityStats() : { topSpeed: 0, drift: 0 };
          line = !stR.topSpeed && !stR.drift ? 'Records? You do not have any. The gantries over the avenues clock you, and holding a slide on Space counts as a drift. Go make some noise.'
            : 'Top speed ' + (stR.topSpeed || 0) + ' km/h, best drift ' + (stR.drift || 0).toLocaleString() + '. ' + (stR.topSpeed > 220 ? 'Okay. That is actually fast. Do not tell Reyes I said so.' : stR.topSpeed > 150 ? 'Not bad. My scooter does 90 downhill.' : 'Cute. Floor it next time.');
          rel(p.id, 1); break;
        case 'job': if (NC.missions) { var r = NC.missions.offer(s.job, p); line = r; } break;
      }
      return line;
    }

    /* ---------- the dialogue loop ---------- */
    var talking = null;
    function say(p, line) { K.audio.voice(p.voice, line, { pitch: p.voice }); ctx.hud.say(p.name, line, 3600); }
    function talk(p) {
      talking = p; var m = mem(p.id); ctx.setUI(true); p.pose = 'talk'; p.poseT = 0;
      var line = greet(p); m.met++; m.last = now(); dirty = true;
      menu(p, line);
    }
    function menu(p, line) {
      var m = mem(p.id), opts = [];
      if (p.def) p.def.services.forEach(function (s) { opts.push({ label: s.label, s: s }); });
      opts.push({ label: 'Do you remember me?', q: 'do you remember me' });
      if (!m.name) opts.push({ label: 'Tell them your name', name: true });
      opts.push({ label: 'Heard any rumours?', q: 'heard any rumours' });
      opts.push({ label: 'Goodbye', bye: true });
      K.audio.voice(p.voice, line, { pitch: p.voice });
      ctx.hud.choices(p.name + (p.def ? ' · ' + p.def.role : ''), line + (m.rel > 40 ? ' ♥' : m.rel < -30 ? ' ⚠' : ''), opts, function (i, text) {
        if (i === 'text') return respond(p, text);
        if (i < 0 || opts[i].bye) return end(p, pick(['Stay dry.', 'See you around.', 'Mind the puddles.', 'Later.'], m.met));
        var o = opts[i];
        if (o.s) { var r = svc(p, o.s); if (o.s.fn === 'job' && r && r.indexOf('__go') === 0) return end(p, r.slice(4)); return menu(p, r || '...'); }
        if (o.name) { if (PLAYER.name) return respond(p, 'my name is ' + PLAYER.name); return menu(p, 'Go on then, type it in the box below. "I\'m ..."'); }
        return respond(p, o.q);
      }, true);
    }
    function respond(p, text) {
      var m = mem(p.id), out = null;
      for (var i = 0; i < INTENTS.length && out == null; i++) { var mt = text.match(INTENTS[i][0]); if (mt) out = INTENTS[i][1](p, mt, m); }
      if (out === '__bye') return end(p, pick(['Take care out there.', 'See you, ' + (m.name && PLAYER.name ? PLAYER.name : 'stranger') + '.', 'Go on, then.'], m.met));
      if (out == null) { if (talking !== p) return; var kw = (text.match(/[a-z]{4,}/i) || [''])[0]; out = kw ? pick(['"' + kw + '"? Not my area. Ask me about the ward, work, food or rumours.', 'Hm. Never thought much about ' + kw.toLowerCase() + '. Ask Sable, she knows everything.', 'You are a strange one. I like that. Anything else?'], text.length) : 'Sorry, the rain is loud. Say again?'; }
      dirty = true; menu(p, out);
    }
    function end(p, line) { ctx.hud.closeChoices(); say(p, line); talking = null; p.pose = 'idle'; ctx.setUI(false); }
    NC.inConversation = function () { return !!talking; };
    NC.endConversation = function () { if (talking) end(talking, 'Fine, go.'); };

    /* ---------- events: witnesses + gossip ---------- */
    NC.event = function (kind, at, victim) {
      people.forEach(function (q) {
        if (q === victim) return; var d = q.pos.distanceTo(at); if (d > 30) return;
        if (kind === 'hit') remember(q.id, 'saw_hit'); if (kind === 'crash' && q.named) remember(q.id, 'saw_crash');
        if ((kind === 'hit' || kind === 'near_miss') && d < 14 && q.state !== 'fallen') { q.flee = 2.2; q.pose = 'cower'; q.poseT = 0; }
      });
      if (kind === 'hit') { PLAYER.hits++; PLAYER.rep = Math.max(-100, PLAYER.rep - 6); }
      if (kind === 'crash') PLAYER.crashes++;
      dirty = true;
    };
    var gossipT = 25;
    function gossip(dt) {
      gossipT -= dt; if (gossipT > 0) return; gossipT = 20 + Math.random() * 20;
      var named = people.filter(function (x) { return x.named; }), a = named[Math.floor(Math.random() * named.length)], b = named[Math.floor(Math.random() * named.length)];
      if (a === b) return; var ma = MEM[a.id]; if (!ma) return;
      var f = ma.facts.find(function (x) { return HEARD_TXT[x.k] && x.k !== 'told_name' && now() - x.t < 864e5 * 3; });
      if (f) remember(b.id, 'heard', { what: f.k, from: a.id });
      if (ma.name && PLAYER.name && Math.random() < 0.4 && !mem(b.id).name) { mem(b.id).name = true; remember(b.id, 'heard', { what: 'told_name', from: a.id }); }
    }

    /* ---------- barks: short lines people say as you pass ---------- */
    var barkT = 4;
    function bark(dt, me) {
      barkT -= dt; if (barkT > 0) return;
      var best = null, bd = 8;
      people.forEach(function (q) { if (q.state === 'fallen') return; var d = q.pos.distanceTo(me); if (d < bd) { bd = d; best = q; } });
      if (!best) return; barkT = 6 + Math.random() * 6;
      var m = MEM[best.id], line = null;
      if (m && m.facts.some(function (f) { return f.k === 'hit'; })) line = pick(['That\'s the one who ran me over!', 'Keep that car away from me.', 'Oh great, you.'], m.met);
      else if (m && m.name && PLAYER.name && m.rel >= 0) line = pick(['Hey, ' + PLAYER.name + '!', 'Evening, ' + PLAYER.name + '.', PLAYER.name + '! Stay dry!'], barkT * 10);
      else if (m && m.facts.some(function (f) { return f.k === 'saw_hit'; })) line = pick(['I saw what you did.', 'Watch where you drive.'], barkT * 10);
      else if (PLAYER.rep > 40 && Math.random() < 0.5) line = pick(['Is that...? Nice.', 'Big fan, seriously.'], barkT * 10);
      else if (Math.random() < 0.25) line = pick(['Rain again.', '...told him the Spire is haunted...', 'Did you see the train?', 'I need new boots.', 'Is the noodle stall still open?'], barkT * 10);
      if (line) say(best, line);
    }

    /* ---------- per-frame AI ---------- */
    var near = null, tmpV = new THREE.Vector3();
    var P = {
      people: people, crowd: crowd, get near() { return near; },
      talk: talk,
      /* me: player position; car: the player car (or null); onFoot: bool */
      update: function (dt, t, me, car, onFoot, camPos) {
        near = null; var nd = 3.3;
        var carFast = car && car.driving && car.speed > 4, cf = carFast ? car.forward(tmpV) : null;
        for (var i = 0; i < people.length; i++) {
          var p = people[i], dme = p.pos.distanceTo(me);
          // the player car
          if (car && p.state !== 'fallen' && Math.abs(p.pos.x - car.pos.x) < 9 && Math.abs(p.pos.z - car.pos.z) < 9) {
            var dx = p.pos.x - car.pos.x, dz = p.pos.z - car.pos.z, dcar = Math.hypot(dx, dz);
            if (carFast && dcar < 1.9) { // hit
              p.state = 'fallen'; p.pose = 'fall'; p.poseT = 0; p.fallT = 3 + Math.random(); p.kv = new THREE.Vector3(car.vel.x * 0.5 + dx * 2, 0, car.vel.y * 0.5 + dz * 2);
              remember(p.id, 'hit'); rel(p.id, -25); NC.event('hit', p.pos, p); K.audio.thud(1.2); K.audio.voice(p.voice, 'aaah!', { pitch: p.voice * 1.4 });
              if (P.onHit) P.onHit(p); continue;
            }
            if (carFast && car.speed > 7 && dcar < 7) { var ah = -dx * cf.x - dz * cf.z; if (ah < 0 && !p.flee) { p.flee = 1.4; p.fleeDir = new THREE.Vector3(-cf.z, 0, cf.x).multiplyScalar(Math.sign(dx * -cf.z + dz * cf.x) || 1); remember(p.id, 'near_miss'); rel(p.id, -4); p.pose = 'cower'; p.poseT = 0; say(p, pick(['Are you insane?!', 'Watch it!', 'Hey! Sidewalk!', 'You trying to kill someone?!'], t * 7)); } }
          }
          if (p.state === 'fallen') {
            p.fallT -= dt; if (p.kv) { p.pos.addScaledVector(p.kv, dt); p.kv.multiplyScalar(Math.exp(-4 * dt)); NC.collide(p.pos, 0.3); }
            p.speed = 0; if (p.fallT < 0) { p.state = p.named ? 'post' : 'walk'; p.pose = 'idle'; p.poseT = 0; if (dme < 12) say(p, pick(['Ow. OW. I will remember that.', 'My back...', 'You! Yes, you!'], t)); }
            p.pos.y = NC.groundY(p.pos.x, p.pos.z); continue;
          }
          if (p.flee > 0) { p.flee -= dt; if (p.fleeDir) { p.pos.addScaledVector(p.fleeDir, dt * 4.5); NC.collide(p.pos, 0.3); } p.speed = 3; if (p.flee <= 0) { p.pose = 'idle'; p.fleeDir = null; } continue; }
          if (p === talking) { p.speed = 0; p.yaw = K.dampAngle(p.yaw, Math.atan2(me.x - p.pos.x, me.z - p.pos.z), 6, dt); p.lookYaw = 0; continue; }
          // look at the player when close
          var lookT = 0;
          if (onFoot && dme < 5) { var ang = Math.atan2(me.x - p.pos.x, me.z - p.pos.z) - p.yaw; ang = Math.atan2(Math.sin(ang), Math.cos(ang)); if (Math.abs(ang) < 1.6) lookT = ang * 0.8; }
          p.lookYaw = K.damp(p.lookYaw, lookT, 5, dt);
          if (onFoot && dme < nd && !p.flee) { nd = dme; near = p; }
          if (p.named) {
            p.speed = 0; var hy = p.def.face; if (onFoot && dme < 4) hy = Math.atan2(me.x - p.pos.x, me.z - p.pos.z); p.yaw = K.dampAngle(p.yaw, hy, 3, dt);
            if (p.id === 'juno') { p.pose = 'talk'; p.arm = -1.2 + Math.sin(t * 6) * 0.15; } else if (p.pose !== 'talk') p.pose = 'idle';
            continue;
          }
          // pedestrians
          if (p.state === 'plaza') {
            var to = tmpV.subVectors(p.target, p.pos); to.y = 0; var dl = to.length();
            if (dl < 0.6) { p.idleT = 2 + p.rng() * 6; p.target.set((p.rng() - 0.5) * 52, C.CURB, (p.rng() - 0.5) * 52); if (Math.hypot(p.target.x, p.target.z) < 8) p.target.x += 12; }
            if (p.idleT > 0) { p.idleT -= dt; p.speed = 0; var dj = p.pos.distanceTo(people[1].pos); p.pose = dj < 14 ? 'cheer' : 'idle'; if (dj < 14) p.yaw = K.dampAngle(p.yaw, Math.atan2(people[1].pos.x - p.pos.x, people[1].pos.z - p.pos.z), 3, dt); }
            else { to.normalize(); p.speed = p.walk; p.pos.addScaledVector(to, p.walk * dt); p.yaw = K.dampAngle(p.yaw, Math.atan2(to.x, to.z), 5, dt); p.pose = 'walk'; NC.collide(p.pos, 0.3); }
          } else if (p.state === 'cross') {
            var tc = tmpV.subVectors(p.target, p.pos); tc.y = 0; var dc = tc.length();
            if (dc < 0.5) { p.state = 'walk'; p.bi = p.nbi; p.bj = p.nbj; p.s = p.ns; }
            else { tc.normalize(); p.speed = p.walk * 1.25; p.pos.addScaledVector(tc, p.speed * dt); p.yaw = K.dampAngle(p.yaw, Math.atan2(tc.x, tc.z), 6, dt); p.pose = 'walk'; }
          } else {
            if (p.idleT > 0) { p.idleT -= dt; p.speed = 0; p.pose = 'idle'; }
            else {
              // keep a polite distance from the player
              var blocked = onFoot && dme < 1.1;
              if (!blocked) p.s += p.dir * p.walk * dt;
              var prevSide = Math.floor((((p.s - p.dir * p.walk * dt) % 236) + 236) % 236 / 59), side = Math.floor(((p.s % 236) + 236) % 236 / 59);
              placeLoop(p);
              if (side !== prevSide && p.rng() < 0.28) {   // at a corner: maybe cross the street
                var corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]][p.dir > 0 ? side : prevSide], horiz = p.rng() < 0.5;
                var nbi = p.bi + (horiz ? corner[0] : 0), nbj = p.bj + (horiz ? 0 : corner[1]);
                if (nbi >= 0 && nbj >= 0 && nbi < C.N && nbj < C.N && !(nbi === 4 && nbj === 4)) {
                  p.state = 'cross'; p.nbi = nbi; p.nbj = nbj; p.target = new THREE.Vector3(p.tx + (horiz ? corner[0] * (C.CELL - SIDE) : 0), C.CURB, p.tz + (horiz ? 0 : corner[1] * (C.CELL - SIDE)));
                  p.ns = loopParam(nbi, nbj, p.target.x, p.target.z); continue;
                }
              }
              if (p.rng() < dt * 0.02) p.idleT = 2 + p.rng() * 5;
              p.speed = blocked ? 0 : p.walk; p.pose = 'walk';
              p.pos.x = K.damp(p.pos.x, p.tx, 10, dt); p.pos.z = K.damp(p.pos.z, p.tz, 10, dt); p.yaw = K.dampAngle(p.yaw, p.tyaw, 6, dt);
              if (blocked) { var away = Math.atan2(p.pos.x - me.x, p.pos.z - me.z); p.pos.x += Math.sin(away) * dt * 0.8; p.pos.z += Math.cos(away) * dt * 0.8; }
            }
          }
          p.pos.y = K.damp(p.pos.y, NC.groundY(p.pos.x, p.pos.z), 12, dt);
        }
        crowd.update(dt, camPos);
        gossip(dt);
        if (onFoot && !talking) bark(dt, me);
      },
      /* pedestrians currently on the road (traffic brakes for them) */
      onRoad: function (out) { out.length = 0; people.forEach(function (p) { if (p.state === 'cross' || (!NC.blockAt(p.pos.x, p.pos.z) && p.state !== 'fallen')) out.push({ pos: p.pos, r: 0.4 }); }); return out; }
    };
    return P;
  };

  /* ---------- props for the cast ---------- */
  function label(text, color, w, h) {
    var tex = K.canvasTex(512, 128, function (g) { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 128); g.font = '700 70px "Pixelify Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = color; g.shadowBlur = 22; g.fillStyle = color; g.fillText(text, 256, 68); });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.4, 2.4, 2.4), toneMapped: false, side: THREE.DoubleSide }));
  }
  function props(scene) {
    var y = C.CURB, dark = new THREE.MeshStandardMaterial({ color: 0x1a1a20, roughness: 0.5, metalness: 0.5 });
    // Auntie Wen's noodle stall
    var st = new THREE.Group(); st.position.set(-21, y, 23.5);
    var counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.2), new THREE.MeshStandardMaterial({ color: 0x3a1a12, roughness: 0.6 })); counter.position.y = 0.52; st.add(counter);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 3.2), new THREE.MeshStandardMaterial({ color: 0x5a1622, roughness: 0.5 })); roof.position.set(0, 2.7, 0.6); roof.rotation.x = -0.08; st.add(roof);
    [-2.3, 2.3].forEach(function (x) { var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 6), dark); pole.position.set(x, 1.35, -0.4); st.add(pole); });
    for (var k = 0; k < 5; k++) { var lan = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.9, 0.3), toneMapped: false })); lan.position.set(-2 + k, 2.45, 2.1); st.add(lan); }
    var sg = label('AUNTIE WEN', '#ffb070', 3.4, 0.85); sg.position.set(0, 3.25, 2.05); st.add(sg);
    var stool = new THREE.CylinderGeometry(0.22, 0.2, 0.7, 10); for (var s2 = 0; s2 < 3; s2++) { var stl = new THREE.Mesh(stool, dark); stl.position.set(-1.3 + s2 * 1.3, 0.35, 1.2); st.add(stl); }
    scene.add(st); NC.stallPos = new THREE.Vector3(-21, y, 23.5);
    NC.solids.push({ x0: -23.1, x1: -18.9, z0: 22.9, z1: 24.1, h: 1 }); (NC.grid['4,4'] = NC.grid['4,4'] || []).push(NC.solids[NC.solids.length - 1]);
    // Juno's synth stand
    var syn = new THREE.Group(); syn.position.set(16.55, y, -18.5); syn.rotation.y = -0.73;
    var stand = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.45), dark); stand.position.y = 0.95; syn.add(stand);
    var keys = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.5, 2.2), toneMapped: false })); keys.position.set(0, 1.02, 0.08); syn.add(keys);
    var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), dark); leg.position.y = 0.47; syn.add(leg);
    scene.add(syn);
    // signs for the clinic, bar, garage, fixer
    var cl = label('+ CLINIC', '#7dffb2', 3, 0.75); cl.position.set(-53.5 + 0.2, 4.5, 10); cl.rotation.y = Math.PI / 2; scene.add(cl);
    var bar = label('THE LOW NOTE', '#b07dff', 4.4, 1.1); bar.position.set(53.3, 4.8, 14); bar.rotation.y = -Math.PI / 2; scene.add(bar);
    var gar = label('TOMASZ GARAGE', '#ff8a3a', 4.6, 1.15); gar.position.set(-14, 5.2, 53.3); gar.rotation.y = Math.PI; scene.add(gar);
  }
})();
