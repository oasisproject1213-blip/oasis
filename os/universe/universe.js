/* =====================================================================================
   THE LIVING UNIVERSE  ·  one simulation behind every OASIS world
   Time here is real time. One tick is one hour, counted from a fixed genesis, and every tick is
   seeded, so every player on every computer sees the same universe without a server. Worlds rise
   and fall, events start, end and set off other events along the lanes between worlds, and 36
   wayfarers live their lives travelling them. It all goes on while OASIS is closed.

     OASIS.universe.now()                    -> { tick, frac }
     OASIS.universe.world(id)                -> { vigor, peace, wonder, mood, event }
     OASIS.universe.events(id?)              -> live events (all, or one world's)
     OASIS.universe.mods(id)                 -> merged multipliers a world can apply (see README.md)
     OASIS.universe.residents(id?)           -> wayfarers there right now
     OASIS.universe.chronicle(n)             -> latest history, newest first
     OASIS.universe.price(world, good)       -> OC price right now
   The player's own mark on the universe (deeds, trades) is a separate overlay kept in their save
   (traveller.js): the shared history itself is never rewritten.
   Needs core.js. Load through os/universe/load.js, or directly on the home page.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var clamp = OASIS.util.clamp;
  var SIM = 3;                                     // bump when any table or rule below changes
  var GENESIS = Date.UTC(2026, 11, 1), HOUR = 3600000, CHECK = 240;

  /* ---------------------------------------------------------------- the worlds and the lanes between them */
  var W = {
    'neon-city':         { name: 'OASIS CITY',         people: 'the Halcyon wards',     hue: '#38f2ff', hue2: '#ff3fd2', base: [66, 42, 46], pos: [-3.3, 0.5, 1.1],  lanes: ['farpoint', 'crownlands', 'pelagic-frontier', 'balemarch'] },
    'digital-wilds':     { name: 'DIGITAL WILDS',     people: 'the hunters\' camps',   hue: '#ffb070', hue2: '#7bd88f', base: [58, 48, 66], pos: [-1.5, -0.7, 2.7], lanes: ['crownlands', 'shattered-expanse'] },
    'shattered-expanse': { name: 'SHATTERED EXPANSE', people: 'the river houses',      hue: '#f7c27a', hue2: '#e2734a', base: [44, 45, 55], pos: [1.4, -0.4, 2.8],  lanes: ['digital-wilds', 'aetherreach', 'pelagic-frontier', 'balemarch', 'land-of-the-gods'] },
    'crownlands':        { name: 'CROWNLANDS',        people: 'the folk of Hearthmoor', hue: '#ffcf6a', hue2: '#c4303c', base: [54, 46, 44], pos: [-3.0, -0.1, -1.5], lanes: ['neon-city', 'digital-wilds', 'aetherreach', 'balemarch'] },
    'pelagic-frontier':  { name: 'PELAGIC FRONTIER',  people: 'Saltmere Haven',        hue: '#3fd0c6', hue2: '#ffc27a', base: [52, 60, 62], pos: [3.3, -0.6, 1.0],  lanes: ['neon-city', 'shattered-expanse', 'farpoint'] },
    'aetherreach':       { name: 'AETHERREACH',       people: 'the Vellani isles',     hue: '#7fc0ff', hue2: '#ffc46a', base: [56, 62, 68], pos: [0.7, 1.5, -2.5],  lanes: ['crownlands', 'shattered-expanse', 'farpoint', 'land-of-the-gods'] },
    'farpoint':          { name: 'FARPOINT',          people: 'the station crews',     hue: '#9fb4ff', hue2: '#ff5a78', base: [48, 50, 74], pos: [3.0, 1.2, -1.5],  lanes: ['neon-city', 'pelagic-frontier', 'aetherreach'] },
    'land-of-the-gods':  { name: 'THE LAND OF THE GODS', people: 'the pilgrims of Kailasa', hue: '#f6c15e', hue2: '#e07a3c', base: [54, 60, 70], pos: [-1.2, 1.6, -2.7], lanes: ['aetherreach', 'shattered-expanse'], gift: true },
    /* soon: news and trade already reach everyone, but there is no road there until worlds/balemarch ships: delete the flag then */
    'balemarch':         { name: 'BALEMARCH',         people: 'the Free Companies',   hue: '#ff7a2e', hue2: '#58d6c8', base: [46, 24, 52], pos: [-3.9, 1.5, -0.3], lanes: ['neon-city', 'crownlands', 'shattered-expanse'], soon: true }
  };
  var IDS = Object.keys(W);

  /* what each world sends down the lanes. `gift` worlds sell nothing: things are only ever brought there. */
  var GOODS = {
    chips:  { name: 'Halcyon chips',  from: 'neon-city',         base: 42, hue: '#38f2ff' },
    ghost:  { name: 'Ghost neon',     from: 'neon-city',         base: 26, hue: '#ff6ad5' },
    hide:   { name: 'Stormhide',      from: 'digital-wilds',     base: 34, hue: '#ffb070' },
    wood:   { name: 'Glasswood',      from: 'digital-wilds',     base: 18, hue: '#8fe0b0' },
    glass:  { name: 'Basin glass',    from: 'shattered-expanse', base: 30, hue: '#f7c27a' },
    spice:  { name: 'Red spice',      from: 'shattered-expanse', base: 22, hue: '#ff7a4a' },
    steel:  { name: 'Crown steel',    from: 'crownlands',        base: 38, hue: '#d9dee8' },
    ale:    { name: 'Hearth ale',     from: 'crownlands',        base: 12, hue: '#ffcf6a' },
    pearl:  { name: 'Black pearl',    from: 'pelagic-frontier',  base: 48, hue: '#b9a7ff' },
    kelp:   { name: 'Lumen kelp',     from: 'pelagic-frontier',  base: 14, hue: '#3fd0c6' },
    silk:   { name: 'Drift silk',     from: 'aetherreach',       base: 32, hue: '#a8d8ff' },
    shard:  { name: 'Aether shard',   from: 'aetherreach',       base: 54, hue: '#7fe6ff' },
    metal:  { name: 'Starmetal',      from: 'farpoint',          base: 60, hue: '#9fb4ff' },
    resin:  { name: 'Quiet resin',    from: 'farpoint',          base: 36, hue: '#ff8aa0' },
    iron:   { name: 'Kiln-iron',      from: 'balemarch',         base: 28, hue: '#ff7a2e' },
    relic:  { name: 'Colossus salvage', from: 'balemarch',       base: 58, hue: '#58d6c8' }
  };

  /* ---------------------------------------------------------------- events
     w world · t title · x what is happening · h hours [min,max] · e per-tick push on [vigor, peace, wonder]
     m multipliers and tags a world can use · d demand for goods · n what may follow [world, event, chance, lag] · r rarity weight
     k 'later' events only ever happen because another event caused them. */
  var E = {
    blackout:   { w: 'neon-city', t: 'The Halcyon blackout', x: 'Half the ward has lost power. The signs are dead, the gangs are not.', h: [8, 18], e: [-1.2, -1.4, .2], m: { danger: 1.35, bounty: 1.3, trade: .8, weather: 'rain', tags: { blackout: 1 } }, d: { metal: .5, resin: .4 }, n: [['farpoint', 'convoy', .6, 3], ['neon-city', 'lanternfest', .4, 10]] },
    lanternfest:{ w: 'neon-city', t: 'Night of ten thousand signs', x: 'Every sign in the city runs its first advert again. Nobody has slept.', h: [12, 24], e: [1.1, .8, .9], m: { danger: .75, bounty: 1.15, trade: 1.25, weather: 'clear', tags: { festival: 1 } }, d: { ale: .6, kelp: .4, silk: .3 }, n: [['crownlands', 'minstrels', .5, 4]] },
    ghostrace:  { w: 'neon-city', t: 'A ghost car on the ring road', x: 'It posts a faster lap every night and no camera has caught a driver.', h: [14, 30], e: [.3, -.3, 1.0], m: { danger: 1.1, bounty: 1.4, wonder: 1.3, weather: 'fog', tags: { race: 1 } }, d: { chips: .3 } },
    chipglut:   { w: 'neon-city', t: 'The chip crash', x: 'A foundry flooded the market overnight. Traders are paying to have stock taken away.', h: [10, 20], e: [-.9, -.5, 0], m: { trade: .7, tags: { crash: 1 } }, d: { chips: -.45, ghost: -.25 }, n: [['farpoint', 'refit', .5, 4]] },

    migration:  { w: 'digital-wilds', t: 'The great crossing', x: 'The herds are moving south, and everything that eats them is moving too.', h: [18, 36], e: [.9, -.6, 1.2], m: { danger: 1.3, bounty: 1.35, wonder: 1.4, tags: { migration: 1 } }, d: { steel: .4, hide: -.3 }, n: [['crownlands', 'strays', .55, 5]] },
    glassbloom: { w: 'digital-wilds', t: 'The glass forest flowers', x: 'It flowers once in a while and rings when the wind passes. Hunters have hung up their blades to listen.', h: [12, 22], e: [.4, 1.0, 1.4], m: { danger: .7, wonder: 1.6, weather: 'clear', tags: { bloom: 1 } }, d: { wood: -.35 }, n: [['aetherreach', 'seedwind', .5, 4]] },
    apex:       { w: 'digital-wilds', t: 'Something is hunting the hunters', x: 'Two camps empty. The tracks are wider than a cart and go in one direction.', h: [10, 24], e: [-1.0, -1.5, .6], m: { danger: 1.7, bounty: 1.7, weather: 'storm', tags: { apex: 1 } }, d: { steel: .7, glass: .2 }, n: [['crownlands', 'muster', .5, 3]] },

    sandstorm:  { w: 'shattered-expanse', t: 'The brown wall', x: 'A storm three days wide. The markets have shuttered and the dunes will not be where you left them.', h: [10, 26], e: [-1.3, -.4, .5], m: { danger: 1.4, bounty: 1.25, trade: .7, weather: 'dust', tags: { storm: 1 } }, d: { kelp: .5, ale: .4 }, n: [['shattered-expanse', 'unburied', .6, 2], ['aetherreach', 'redrain', .35, 6]] },
    unburied:   { w: 'shattered-expanse', k: 1, t: 'A city the storm uncovered', x: 'Streets, doors, a bell still hanging. The houses are racing each other to it.', h: [18, 40], e: [.8, -.9, 1.8], m: { danger: 1.2, bounty: 1.6, wonder: 1.6, tags: { ruins: 1 } }, d: { steel: .3, chips: .4 }, n: [['farpoint', 'signal', .5, 8]] },
    waterrights:{ w: 'shattered-expanse', t: 'The houses close the wells', x: 'Two river houses claim the same spring. Caravans are being turned back at spear point.', h: [12, 28], e: [-.9, -1.4, 0], m: { danger: 1.35, trade: .75, tags: { feud: 1 } }, d: { kelp: .8, ale: .5 }, n: [['pelagic-frontier', 'waterfleet', .7, 3]] },
    firstrain:  { w: 'shattered-expanse', t: 'Rain on the Expanse', x: 'Real rain. People are standing in the street with bowls, laughing.', h: [6, 14], e: [1.6, 1.8, 1.0], m: { danger: .65, trade: 1.3, wonder: 1.3, weather: 'rain', tags: { festival: 1, rain: 1 } }, d: { spice: -.3 } },

    muster:     { w: 'crownlands', k: 1, t: 'The banners are called', x: 'Hearthmoor is arming. Every smith is working through the night and every farm has sent a son or daughter.', h: [12, 26], e: [.4, -1.2, .2], m: { danger: 1.4, bounty: 1.4, tags: { muster: 1 } }, d: { steel: .8, hide: .5 }, n: [['crownlands', 'raid', .7, 3]] },
    raid:       { w: 'crownlands', t: 'Redfang on the road', x: 'Raiders hold the north road. Bring steel, or bring a very good story.', h: [10, 22], e: [-1.2, -1.6, 0], m: { danger: 1.6, bounty: 1.5, trade: .75, weather: 'fog', tags: { raid: 1 } }, d: { steel: .6, chips: .2 }, n: [['crownlands', 'harvest', .45, 6]] },
    harvest:    { w: 'crownlands', t: 'Harvest-home', x: 'The barns are full and so are the taverns. Even the blacksmith is dancing.', h: [14, 28], e: [1.4, 1.2, .4], m: { danger: .7, trade: 1.3, bounty: 1.1, weather: 'clear', tags: { festival: 1, harvest: 1 } }, d: { ale: -.35, spice: .4 }, n: [['neon-city', 'realbread', .4, 4]] },
    minstrels:  { w: 'crownlands', k: 1, t: 'Songs from a city of glass', x: 'Minstrels came back up the lane humming adverts. The king has asked what a discount is.', h: [8, 16], e: [.6, .6, .8], m: { trade: 1.15, wonder: 1.2, tags: { festival: 1 } }, d: { ghost: .7, chips: .3 } },
    strays:     { w: 'crownlands', k: 1, t: 'Strange beasts at the treeline', x: 'Something followed the herds through a gate. The dogs will not go near the woods.', h: [10, 24], e: [-.5, -.9, .9], m: { danger: 1.45, bounty: 1.5, wonder: 1.2, tags: { beasts: 1 } }, d: { hide: -.2, steel: .4 } },

    songbelow:  { w: 'pelagic-frontier', t: 'The trench is singing', x: 'One note, held for hours, too low to hear and strong enough to rattle the cups in Saltmere.', h: [14, 34], e: [-.2, -.3, 1.9], m: { wonder: 1.7, bounty: 1.3, danger: 1.15, weather: 'calm', tags: { song: 1 } }, d: { chips: .4, resin: .4 }, n: [['farpoint', 'signal', .65, 4]] },
    kelpglow:   { w: 'pelagic-frontier', t: 'The sea is lit from below', x: 'The kelp has bloomed. You could read a letter by the water at midnight.', h: [12, 26], e: [1.1, .9, 1.3], m: { danger: .75, trade: 1.2, wonder: 1.5, weather: 'aurora', tags: { bloom: 1 } }, d: { kelp: -.4 }, n: [['neon-city', 'lanternfest', .35, 6]] },
    blackswell: { w: 'pelagic-frontier', t: 'The black swell', x: 'Waves as tall as the lighthouse. Three boats are late.', h: [8, 20], e: [-1.4, -.6, .4], m: { danger: 1.55, bounty: 1.45, trade: .7, weather: 'storm', tags: { storm: 1, rescue: 1 } }, d: { steel: .4, wood: .6 }, n: [['pelagic-frontier', 'wreckfield', .6, 2]] },
    wreckfield: { w: 'pelagic-frontier', k: 1, t: 'Wreckage on the tide', x: 'The swell gave back ships it took a century ago. Salvagers are asleep in their suits.', h: [16, 34], e: [.9, -.4, .9], m: { bounty: 1.7, wonder: 1.2, tags: { salvage: 1 } }, d: { pearl: -.25, metal: -.1 } },
    waterfleet: { w: 'pelagic-frontier', k: 1, t: 'The water fleet sails', x: 'Forty hulls of sweet water, bound for the dry wells of the Expanse.', h: [8, 16], e: [.5, .8, .3], m: { trade: 1.4, bounty: 1.2, tags: { convoy: 1 } }, d: { wood: .3 }, n: [['shattered-expanse', 'firstwater', .8, 1]] },
    firstwater: { w: 'shattered-expanse', k: 1, t: 'The fleet reaches the wells', x: 'The feud ended the moment the first barrel was opened. Both houses drank from it.', h: [8, 16], e: [1.4, 2.0, .3], m: { danger: .7, trade: 1.35, tags: { festival: 1 } }, d: { kelp: -.3, spice: -.2 } },

    tempest:    { w: 'aetherreach', t: 'The Long Tempest', x: 'Skyposts have gone dark from Brasswind to Thornrest. The Kith are flying anyway.', h: [10, 24], e: [-1.2, -.5, .7], m: { danger: 1.5, bounty: 1.4, trade: .75, weather: 'storm', tags: { storm: 1 } }, d: { wood: .5, metal: .3 }, n: [['aetherreach', 'fallenisle', .45, 2], ['crownlands', 'raid', .25, 8]] },
    fallenisle: { w: 'aetherreach', k: 1, t: 'An isle has come loose', x: 'It is drifting toward the wind rivers with eleven families and a very calm goat.', h: [12, 24], e: [-.6, -.7, 1.4], m: { danger: 1.25, bounty: 1.6, wonder: 1.4, tags: { rescue: 1 } }, d: { steel: .5, silk: .4 }, n: [['digital-wilds', 'skyseed', .5, 6]] },
    seedwind:   { w: 'aetherreach', k: 1, t: 'Glass seeds on the wind', x: 'Something bloomed a world away and the seeds have found the thermals. They chime as they climb.', h: [10, 20], e: [.5, .8, 1.5], m: { danger: .8, wonder: 1.6, weather: 'clear', tags: { bloom: 1 } }, d: { wood: -.2 } },
    galecup:    { w: 'aetherreach', t: 'The Gale Cup', x: 'Every isle has sent a flyer. Every flyer has sent a rude letter to Brasswind.', h: [14, 28], e: [1.2, .7, .7], m: { bounty: 1.4, trade: 1.25, danger: .85, weather: 'clear', tags: { festival: 1, race: 1 } }, d: { ale: .5, silk: .4 } },
    redrain:    { w: 'aetherreach', k: 1, t: 'Red rain', x: 'Expanse dust, carried up from below. The gardens love it. The laundry does not.', h: [6, 14], e: [.4, -.2, .8], m: { wonder: 1.25, weather: 'dust', tags: { rain: 1 } }, d: { silk: -.3 } },

    signal:     { w: 'farpoint', t: 'The signal repeats', x: 'The same nine seconds from past the Scatter. This time there is a pause in it, as if for an answer.', h: [18, 40], e: [.2, -.4, 2.0], m: { wonder: 1.8, bounty: 1.35, tags: { signal: 1 } }, d: { chips: .5, shard: .4 }, n: [['pelagic-frontier', 'songbelow', .45, 6], ['land-of-the-gods', 'bells', .5, 4]] },
    flare:      { w: 'farpoint', t: 'Flare season', x: 'The star is throwing fire. Crews are flying from shadow to shadow.', h: [8, 18], e: [-1.1, -.3, .9], m: { danger: 1.5, bounty: 1.3, trade: .7, weather: 'aurora', tags: { flare: 1 } }, d: { glass: .5, chips: .3 }, n: [['neon-city', 'blackout', .5, 3], ['aetherreach', 'tempest', .35, 5]] },
    convoy:     { w: 'farpoint', k: 1, t: 'The starmetal convoy', x: 'Nine haulers in a line, running dark for Halcyon. Scrappers can count to nine.', h: [8, 16], e: [.8, -.6, .2], m: { bounty: 1.5, danger: 1.3, trade: 1.3, tags: { convoy: 1 } }, d: { ale: .5 }, n: [['neon-city', 'relit', .8, 2]] },
    relit:      { w: 'neon-city', k: 1, t: 'The ward comes back on', x: 'Block by block, to applause. Somebody spelled FARPOINT in windows, forty floors high.', h: [8, 16], e: [1.4, 1.5, .8], m: { danger: .8, trade: 1.3, weather: 'clear', tags: { festival: 1 } }, d: { ghost: -.2 } },
    refit:      { w: 'farpoint', k: 1, t: 'Everyone is refitting', x: 'Cheap chips from the crash. Half the fleet is in pieces on the dock floor.', h: [10, 20], e: [1.2, .3, .3], m: { trade: 1.35, tags: { market: 1 } }, d: { chips: .5, metal: .2 } },
    realbread:  { w: 'neon-city', k: 1, t: 'The bread queue', x: 'A Crownlands baker opened in the Ward. The queue has its own weather and a black market.', h: [8, 18], e: [.7, .8, .5], m: { trade: 1.25, danger: .9, tags: { market: 1 } }, d: { ale: .6 } },
    skyseed:    { w: 'digital-wilds', k: 1, t: 'A piece of sky has landed', x: 'A splinter of an isle came down in the steppe. It still floats, about a hand above the grass.', h: [14, 30], e: [.4, .1, 1.8], m: { wonder: 1.7, bounty: 1.3, tags: { ruins: 1 } }, d: { shard: -.25 } },

    kilnsurge:  { w: 'balemarch', t: 'The Kiln is burning white', x: 'It is forging faster than the Companies can break. The trenches have moved back twice since morning.', h: [12, 26], e: [-1.0, -1.5, .4], m: { danger: 1.5, bounty: 1.35, trade: .8, tags: { raid: 1 } }, d: { steel: .7, kelp: .6, wood: .5 }, n: [['balemarch', 'companies', .75, 2], ['crownlands', 'warorders', .5, 2], ['shattered-expanse', 'fieldglass', .4, 4]] },
    companies:  { w: 'balemarch', k: 1, t: 'The Free Companies muster', x: 'They came down the lanes from everywhere, singing in nine languages. One of them brought a goat.', h: [10, 22], e: [.9, .3, .6], m: { danger: 1.2, bounty: 1.4, tags: { muster: 1 } }, d: { ale: .7, hide: .4 }, n: [['balemarch', 'coldforge', .6, 2]] },
    coldforge:  { w: 'balemarch', k: 1, t: 'The forge goes cold', x: 'No hammer since dawn. People are walking about on top of the trenches, unsure what to do with their hands.', h: [14, 28], e: [1.2, 2.4, .5], m: { danger: .6, trade: 1.4, bounty: 1.1, weather: 'clear', tags: { festival: 1, salvage: 1 } }, d: { iron: -.45, relic: -.3 }, n: [['neon-city', 'scrapfair', .5, 3], ['balemarch', 'kilnsurge', .5, 16]] },
    ashfall:    { w: 'balemarch', t: 'Ashfall', x: 'It comes down like snow and does not melt. Both sides have stopped to dig out their guns.', h: [8, 20], e: [-.5, .3, .8], m: { danger: 1.15, wonder: 1.25, trade: .85, weather: 'dust', tags: { storm: 1 } }, d: { silk: .5, kelp: .3 }, n: [['aetherreach', 'greysky', .45, 4]] },
    warorders:  { w: 'crownlands', k: 1, t: 'Every anvil in Hearthmoor', x: 'The Balemarch wants blades and will pay for them by the cartload. You can hear the smithies from the next valley.', h: [10, 20], e: [1.0, -.3, 0], m: { bounty: 1.2, trade: 1.3, tags: { market: 1 } }, d: { steel: .7, iron: .5 } },
    fieldglass: { w: 'shattered-expanse', k: 1, t: 'The healers\' caravan', x: 'Red spice for wounds and glass for lenses, forty camels long, going toward the noise.', h: [8, 18], e: [.5, .2, .2], m: { bounty: 1.35, danger: 1.15, tags: { convoy: 1 } }, d: { spice: .5, glass: .4 } },
    scrapfair:  { w: 'neon-city', k: 1, t: 'A colossus in the park', x: 'Somebody bought the head of a war machine and put it by the pond. There is a queue to sit in the eye.', h: [10, 22], e: [.8, .5, 1.0], m: { wonder: 1.3, trade: 1.2, tags: { market: 1, festival: 1 } }, d: { relic: .5 } },
    greysky:    { w: 'aetherreach', k: 1, t: 'Ash above the clouds', x: 'The sunsets have gone copper and the Kith are flying with scarves on. It is beautiful, and it is smoke.', h: [8, 16], e: [-.3, -.3, .9], m: { wonder: 1.3, danger: 1.1, weather: 'dust', tags: { ash: 1 } }, d: { silk: .3 } },

    pilgrimage: { w: 'land-of-the-gods', t: 'The road to Kailasa is full', x: 'Travellers from every world are walking the mountain road tonight, each with one lamp.', h: [18, 36], e: [.7, 1.4, 1.2], m: { bounty: 1.25, wonder: 1.3, tags: { pilgrims: 1 } }, d: { silk: .3 }, n: [['aetherreach', 'skylamps', .5, 4]] },
    ghatraid:   { w: 'land-of-the-gods', t: 'Torches on the wrong side of the river', x: 'Rakshasas have been seen on the far bank for three nights. The city is awake, armed and unusually polite.', h: [10, 22], e: [-.9, -1.5, .2], m: { danger: 1.5, bounty: 1.5, tags: { raid: 1 } }, d: { steel: .4 }, n: [['land-of-the-gods', 'lampnight', .7, 3]] },
    lampnight:  { w: 'land-of-the-gods', k: 1, t: 'A lamp for every name', x: 'When the fighting ends they float one lamp for each of the lost, ours and theirs. The river is gold as far as the bend.', h: [10, 20], e: [.8, 2.0, 1.0], m: { danger: .7, bounty: 1.2, wonder: 1.3, weather: 'clear', tags: { festival: 1, lamps: 1 } }, d: { kelp: .3 } },
    bells:      { w: 'land-of-the-gods', k: 1, t: 'Bells no one is ringing', x: 'Every temple bell, together, in time with something far away. The pilgrims have stopped to listen.', h: [10, 20], e: [.4, .8, 1.6], m: { bounty: 1.25, wonder: 1.4, tags: { bells: 1 } } },
    riverrise:  { w: 'land-of-the-gods', t: 'The river has climbed the steps', x: 'Snowmelt from Kailasa, very cold and very clean. The priests have moved the lamps up nine steps and are in good spirits about it.', h: [12, 26], e: [1.0, .5, .9], m: { bounty: 1.2, wonder: 1.2, tags: { river: 1 } }, n: [['shattered-expanse', 'firstrain', .4, 5]] },
    onedream:   { w: 'land-of-the-gods', t: 'Everyone had the same dream', x: 'A hunter in the snow, looking up. Nobody in Vajrapuri has asked what it means, because each of them is sure they already know.', h: [12, 24], e: [-.1, .3, 1.9], m: { bounty: 1.25, wonder: 1.6, tags: { dream: 1 } }, d: { resin: .3 }, n: [['farpoint', 'signal', .3, 8]] },
    whiteelephant: { w: 'land-of-the-gods', t: 'The white elephant in the market', x: 'It came down at dawn, touched one child on the head, ate a great many bananas and left by a road nobody built.', h: [10, 22], e: [1.1, 1.1, 1.3], m: { danger: .8, bounty: 1.3, wonder: 1.5, tags: { festival: 1, omen: 1 } }, d: { spice: .4 } },
    skylamps:   { w: 'aetherreach', k: 1, t: 'Lamps above the isles', x: 'Somebody on the mountain let them go one at a time. The Kith are steering around every single one.', h: [8, 18], e: [.4, .9, 1.3], m: { danger: .8, wonder: 1.4, weather: 'clear', tags: { festival: 1, lamps: 1 } }, d: { silk: -.2 } }
  };
  var EV = Object.keys(E);

  /* ---------------------------------------------------------------- the wayfarers: 36 people who actually go places
     [name, home, trade, temper] · temper: how often they move (1 restless .. 0 settled) */
  var P = [
    ['Ysolde Marr', 'neon-city', 'courier', .9], ['Tobin Ashlock', 'crownlands', 'farrier', .3], ['Senna Quill', 'aetherreach', 'mapmaker', .95], ['Old Corvane', 'pelagic-frontier', 'salvager', .4],
    ['Ilvane', 'aetherreach', 'mender of nets', .7], ['Dax Ferro', 'neon-city', 'mechanic', .5], ['Nahla of Tarn', 'shattered-expanse', 'glassblower', .5], ['Brother Oswin', 'crownlands', 'brewer', .6],
    ['Kestrel Voss', 'farpoint', 'pilot', 1], ['Mirrim', 'digital-wilds', 'tracker', .7], ['Hale Undertow', 'pelagic-frontier', 'diver', .6], ['Sister Emberly', 'crownlands', 'healer', .7],
    ['Juno Static', 'neon-city', 'sound thief', .85], ['Rook Halloran', 'digital-wilds', 'hunter', .5], ['Azadeh', 'shattered-expanse', 'caravaneer', .95], ['Pim Thistledown', 'aetherreach', 'apprentice', .8],
    ['Warden Kesh', 'shattered-expanse', 'judge', .2], ['Lumi Okoro', 'farpoint', 'xenobotanist', .6], ['Garrick Two-Bells', 'pelagic-frontier', 'harbourmaster', .15], ['Wren Calloway', 'neon-city', 'detective', .6],
    ['Bryony Hask', 'digital-wilds', 'bonecarver', .4], ['Teodor Vane', 'aetherreach', 'duellist', .8], ['Captain Imre Sol', 'farpoint', 'hauler', .9], ['Maudlin Pike', 'crownlands', 'minstrel', .95],
    ['Zephyrine', 'aetherreach', 'windreader', .5], ['Cass Nine', 'neon-city', 'retired machine', .7], ['Orsolya Fenn', 'digital-wilds', 'beekeeper', .3], ['Quietly', 'farpoint', 'listener', .4],
    ['Ravi Anantam', 'land-of-the-gods', 'lamp-bearer', .5], ['Thessaly Drum', 'pelagic-frontier', 'shipwright', .4], ['Idris Sand', 'shattered-expanse', 'water-finder', .7], ['Halloway Finch', 'crownlands', 'poacher', .65],
    ['Sergeant Oda Brask', 'balemarch', 'sapper', .5], ['Tamsin Reel', 'balemarch', 'stretcher-bearer', .6],
    ['Meenakshi Rao', 'land-of-the-gods', 'dancer', .8], ['Old Govinda', 'land-of-the-gods', 'boatman', .25]
  ];

  /* ---------------------------------------------------------------- deterministic random */
  function hash(a, b, c) { var h = 0x811c9dc5 ^ (a | 0); h = Math.imul(h ^ (b | 0), 0x01000193); h = Math.imul(h ^ (c | 0), 0x5bd1e995); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
  function rnd(a, b, c) { return hash(a, b, c) / 4294967296; }
  function noise(seed, x) { var i = Math.floor(x), f = x - i; f = f * f * (3 - 2 * f); return rnd(seed, i, 77) * (1 - f) + rnd(seed, i + 1, 77) * f; }

  /* ---------------------------------------------------------------- the simulation */
  function fresh() {
    var s = { tick: 0, w: {}, live: [], queue: [], log: [], p: [], seen: {}, uid: 1 };
    IDS.forEach(function (id) { s.w[id] = W[id].base.slice(); });
    P.forEach(function (p) { s.p.push({ at: p[1], to: null, arr: 0 }); });
    return s;
  }
  function start(s, id, cause) {
    var d = E[id], u = s.uid++;
    var ev = { u: u, id: id, w: d.w, a: s.tick, b: s.tick + d.h[0] + Math.floor(rnd(s.tick, u, 5) * (d.h[1] - d.h[0] + 1)), c: cause || null };
    s.live.push(ev); s.seen[id] = s.tick;
    s.log.push({ k: 'start', at: s.tick, w: d.w, id: id, c: cause || null });
    return ev;
  }
  function step(s) {
    var t = ++s.tick, i;
    // 1. events end, and what they set in motion is queued
    s.live = s.live.filter(function (ev) {
      if (t < ev.b) return true;
      s.log.push({ k: 'end', at: t, w: ev.w, id: ev.id });
      (E[ev.id].n || []).forEach(function (n, j) { if (rnd(t, ev.u, 20 + j) < n[2]) s.queue.push({ at: t + n[3], id: n[1], c: ev.id }); });
      return false;
    });
    // 2. consequences arrive (one event at a time per world: late ones wait a little, then fade)
    s.queue = s.queue.filter(function (q) {
      if (q.at > t) return true;
      if (s.live.some(function (ev) { return ev.w === E[q.id].w; })) return t - q.at < 10;
      start(s, q.id, q.c); return false;
    });
    // 3. something new, somewhere quiet
    if (s.live.length < 5 && rnd(t, 1, 3) < 0.16) {
      var best = null, bs = 0;
      EV.forEach(function (id, j) {
        var d = E[id]; if (d.k || s.live.some(function (ev) { return ev.w === d.w; })) return;
        var since = s.seen[id] == null ? 400 : t - s.seen[id]; if (since < 96) return;
        var st = s.w[d.w], bad = d.e[1] < 0;                     // troubled worlds breed trouble, calm ones celebrate
        var sc = rnd(t, j, 9) * (0.6 + Math.min(1, since / 300)) * (bad ? 1.35 - st[1] / 100 : 0.6 + st[0] / 130);
        if (sc > bs) { bs = sc; best = id; }
      });
      if (best) start(s, best);
    }
    // 4. every world drifts home, feels its events, and leans on its neighbours
    var next = {};
    IDS.forEach(function (id, k) {
      var a = s.w[id], b = W[id].base, n = a.slice();
      for (i = 0; i < 3; i++) {
        n[i] += (b[i] - a[i]) * 0.035 + (rnd(t, k, 30 + i) - 0.5) * 1.1;
        var avg = 0; W[id].lanes.forEach(function (o) { avg += s.w[o][i] - W[o].base[i]; }); n[i] += avg / W[id].lanes.length * 0.02;
      }
      next[id] = n;
    });
    s.live.forEach(function (ev) { var e = E[ev.id].e; for (i = 0; i < 3; i++) next[ev.w][i] += e[i] * (i === 2 ? 0.55 : 1); });
    IDS.forEach(function (id) { for (i = 0; i < 3; i++) next[id][i] = Math.round(clamp(next[id][i], 4, 98) * 100) / 100; });
    s.w = next;
    // 5. the wayfarers walk
    s.p.forEach(function (p, j) {
      if (p.to) { if (t >= p.arr) { p.at = p.to; p.to = null; var ev = s.live.filter(function (e) { return e.w === p.at; })[0]; if (ev && rnd(t, j, 41) < 0.35) s.log.push({ k: 'arrive', at: t, w: p.at, p: j, id: ev.id }); } return; }
      if (rnd(t, j, 40) > 0.012 + P[j][3] * 0.045) return;
      var L = W[p.at].lanes, pick = L[0], ps = -1;
      L.forEach(function (o, m) { var q = rnd(t, j, 50 + m) + (o === P[j][1] ? 0.25 : 0) + (s.live.some(function (e) { return e.w === o; }) ? 0.22 : 0); if (q > ps) { ps = q; pick = o; } });
      p.to = pick; p.arr = t + 1 + Math.floor(rnd(t, j, 60) * 3);
    });
    if (s.log.length > 90) s.log = s.log.slice(-90);
  }

  var CK = 'uni.check.' + SIM, sim = null;
  function realTick() { return Math.max(1, Math.floor((Date.now() - GENESIS) / HOUR)); }
  function load() {
    var target = realTick(), c = OASIS.store.get(CK, null);
    sim = c && c.tick <= target && c.w && c.p && c.p.length === P.length ? c : fresh();
    advance(target);
  }
  function advance(target) {
    var changed = [];
    while (sim.tick < target) {
      var n = sim.uid, before = sim.live.slice(); step(sim);
      if (target - sim.tick < 1) {
        sim.live.forEach(function (ev) { if (ev.u >= n) changed.push({ type: 'event-start', event: view(ev) }); });
        before.forEach(function (ev) { if (sim.live.indexOf(ev) < 0) changed.push({ type: 'event-end', event: view(ev) }); });
      }
      if (sim.tick % CHECK === 0) OASIS.store.set(CK, sim);
    }
    return changed;
  }

  /* ---------------------------------------------------------------- views */
  function view(ev) {
    var d = E[ev.id]; if (!d) return null;
    var t = (Date.now() - GENESIS) / HOUR;
    return { uid: ev.u, id: ev.id, world: ev.w, worldName: W[ev.w].name, title: d.t, text: d.x, mods: d.m, demand: d.d || {}, cause: ev.c ? { id: ev.c, title: E[ev.c].t, world: E[ev.c].w } : null,
      start: GENESIS + ev.a * HOUR, end: GENESIS + ev.b * HOUR, left: Math.max(0, ev.b - t), progress: clamp((t - ev.a) / (ev.b - ev.a), 0, 1), good: d.e[0] + d.e[1] > 0 };
  }
  var over = function () { return null; };           // the player's overlay, set by traveller.js
  function mood(s) {
    if (s.peace < 26) return 'at breaking point'; if (s.peace < 40) return s.vigor > 58 ? 'restless and rich' : 'uneasy';
    if (s.vigor < 32) return 'struggling'; if (s.wonder > 82) return 'full of omens';
    if (s.vigor > 68 && s.peace > 60) return 'thriving'; if (s.peace > 72) return 'at peace'; return 'steady';
  }
  var U = OASIS.universe = {
    HOUR: HOUR, IDS: IDS, WORLDS: W, GOODS: GOODS, PEOPLE: P, hash: hash, rnd: rnd,
    /* is there a way in yet? (a world can be in the news before its gate opens) */
    open: function (id) { return !!W[id] && !W[id].soon; },
    canon: function (id) { return id === 'neon-district' ? 'neon-city' : id; },
    now: function () { var t = (Date.now() - GENESIS) / HOUR; return { tick: sim.tick, frac: t - Math.floor(t), day: Math.floor(t / 24) }; },
    world: function (id) {
      id = U.canon(id); var a = sim.w[id]; if (!a) return null; var o = over(id) || [0, 0, 0];
      var s = { id: id, name: W[id].name, vigor: clamp(a[0] + o[0], 0, 100), peace: clamp(a[1] + o[1], 0, 100), wonder: clamp(a[2] + o[2], 0, 100) };
      s.mood = mood(s); s.event = U.events(id)[0] || null; return s;
    },
    events: function (id) { id = id && U.canon(id); return sim.live.filter(function (e) { return !id || e.w === id; }).map(view); },
    mods: function (id) {
      var m = { danger: 1, bounty: 1, trade: 1, wonder: 1, weather: null, tags: {}, events: [] };
      U.events(id).forEach(function (e) {
        ['danger', 'bounty', 'trade', 'wonder'].forEach(function (k) { if (e.mods[k]) m[k] *= e.mods[k]; });
        if (e.mods.weather) m.weather = e.mods.weather; for (var k in e.mods.tags || {}) m.tags[k] = 1; m.events.push(e);
      });
      return m;
    },
    residents: function (id) {
      id = id && U.canon(id); var out = [];
      sim.p.forEach(function (p, i) { if ((id && (p.at !== id || p.to))) return; out.push(U.person(i)); });
      return out;
    },
    person: function (i) {
      var p = sim.p[i], d = P[i]; if (!d) return null; var ev = !p.to && U.events(p.at)[0];
      return { id: i, name: d[0], home: d[1], trade: d[2], at: p.at, to: p.to, arrives: p.to ? GENESIS + p.arr * HOUR : 0, hue: W[d[1]].hue, line: doing(i, p, d, ev) };
    },
    chronicle: function (n) {
      return sim.log.slice(-(n || 30)).reverse().map(function (l) {
        var d = E[l.id], at = GENESIS + l.at * HOUR, r = { at: at, world: l.w, kind: l.k };
        if (l.k === 'start') { r.title = d.t; r.text = d.x; if (l.c) r.because = E[l.c].t + ', ' + W[E[l.c].w].name; }
        else if (l.k === 'end') r.title = 'Over: ' + d.t.charAt(0).toLowerCase() + d.t.slice(1);
        else r.title = P[l.p][0] + ' has arrived in ' + W[l.w].name + (l.p % 2 ? ', drawn by the news' : ' to see for themselves');
        return r;
      });
    },
    /* price of a good in a world, in OC: cheap where it is made, dearer down the lanes, moved by events */
    price: function (world, good) {
      world = U.canon(world); var g = GOODS[good]; if (!g || !W[world] || W[world].gift) return 0;
      var t = (Date.now() - GENESIS) / HOUR, k = IDS.indexOf(world), gi = Object.keys(GOODS).indexOf(good);
      var hops = U.hops(g.from, world), f = hops === 0 ? 0.72 : 0.9 + hops * 0.17;
      f *= 0.86 + 0.28 * noise(k * 31 + gi * 7 + 5, t / 9);
      U.events(world).forEach(function (e) { if (e.demand[good]) f *= 1 + e.demand[good] * Math.min(1, 0.4 + e.progress * 2); });
      f *= 1.12 - sim.w[world][0] / 420;
      return Math.max(2, Math.round(g.base * f));
    },
    hops: function (a, b) {
      if (a === b) return 0; var seen = {}, q = [[a, 0]]; seen[a] = 1;
      while (q.length) { var c = q.shift(); for (var i = 0; i < W[c[0]].lanes.length; i++) { var o = W[c[0]].lanes[i]; if (o === b) return c[1] + 1; if (!seen[o]) { seen[o] = 1; q.push([o, c[1] + 1]); } } }
      return 4;
    },
    setOverlay: function (f) { over = f; },
    /* call now and then on a long-running page; fires 'universe' events as the hour turns */
    pulse: function () { advance(realTick()).forEach(function (c) { OASIS.emit('universe', c); }); }
  };

  var DO = {
    festival: ['has not sat down in two days', 'is judging a contest they entered', 'is dancing, badly, with great confidence'],
    storm: ['is waiting out the weather and losing at cards', 'went out in it. Of course they did', 'is lashing down other people\'s roofs'],
    raid: ['is standing watch on the north wall', 'has hidden the good cheese'], rescue: ['has joined the search', 'is handing out blankets'],
    signal: ['has been listening for nine hours', 'thinks it is a name'], market: ['is haggling over something they do not need', 'bought six. Of what, they will not say'],
    bloom: ['is sitting very still, listening', 'is filling a jar with light'], ruins: ['is copying down inscriptions', 'is the first to touch that door in an age'],
    beasts: ['is following tracks the wrong way', 'has a theory about the footprints'], feud: ['is carrying messages between people who will not speak', 'is keeping out of it, loudly'],
    race: ['has put money on the wrong horse', 'is adjusting something they were told not to touch'], pilgrims: ['is walking the mountain road with one lamp', 'is carrying somebody else\'s grandmother\'s bag'],
    lamps: ['has let a lamp go and is watching it', 'is lighting other people\'s lamps from their own'], bells: ['is standing under a bell with their eyes shut', 'is counting. They have got to nine'],
    river: ['is up to the knees in it and shouting about the cold', 'has moved their shoes up a step'], dream: ['will not say what they dreamed', 'has not been back to sleep'], omen: ['is holding a banana, just in case', 'has seen it. They keep saying so']
  };
  var IDLE = {
    courier: 'is late with a parcel that hums', farrier: 'is shoeing a horse that disagrees', mapmaker: 'is erasing a coastline', salvager: 'is arguing with a winch', 'mender of nets': 'is mending something that is not a net',
    mechanic: 'is under an engine, singing', glassblower: 'is making a bowl nobody ordered', brewer: 'is letting people help with the tasting', pilot: 'is asleep in a cockpit', tracker: 'is reading the mud like a letter',
    diver: 'is drying out, for once', healer: 'is setting a small wing', 'sound thief': 'is recording a very quiet room', hunter: 'is sharpening the same knife', caravaneer: 'is counting water twice',
    apprentice: 'is definitely not touching the rudder', judge: 'is hearing a case about a well', xenobotanist: 'is apologising to a plant', harbourmaster: 'is ringing the second bell', detective: 'is following someone who is following them',
    bonecarver: 'is carving a bird from memory', duellist: 'is apologising in advance', hauler: 'is checking the straps again', minstrel: 'is rhyming a name that does not rhyme', windreader: 'says it will turn by evening',
    'retired machine': 'is learning to whittle', beekeeper: 'is moving slowly on purpose', listener: 'has asked everyone to hush', 'lamp-bearer': 'is trimming a wick', shipwright: 'is walking round a hull, disappointed',
    'water-finder': 'is standing where the well should go', poacher: 'was never here', sapper: 'is digging, and will not say toward what', 'stretcher-bearer': 'is asleep sitting up',
    dancer: 'is teaching a step to someone who came to argue', boatman: 'has rowed the same crossing nine thousand times and still looks up'
  };
  function doing(i, p, d, ev) {
    if (p.to) return 'is on the lane to ' + W[p.to].name;
    if (ev && ev.mods.tags && hash(i, ev.uid, 3) % 3) { for (var k in ev.mods.tags) if (DO[k]) return DO[k][hash(i, ev.uid, 8) % DO[k].length]; }
    return IDLE[d[2]] || 'is resting';
  }

  load();
  setInterval(U.pulse, 30000);
})(window.OASIS);
