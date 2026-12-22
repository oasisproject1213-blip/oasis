/* =====================================================================================
   DIGITAL WILDS · bestiary: every species in the Wilds, as data. All names and designs
   are original to OASIS.

   A FAMILY holds the body plan and behaviour; each VARIANT is a species adapted to one
   biome (its own name, size, colours, ornaments and temper). creatures.js turns these
   numbers into a body; ecosystem.js gives it a life.

   role:  herd (grazers/browsers) | pack (predators) | solo (territorial loners) | flock (birds)
          | swarm (insects) | school (fish) | drift (floaters) | titan (colossi) | monster (huntable)
   temper: skittish (flees early) | docile | territorial (warns, then charges) | aggressive
   colors: [hide, belly, accent, horn, glow]

   EXPAND: add a variant line to a family, or a new family. That's it: it spawns in its
   biome, appears in the Field Guide (B) and on the hunt board if it's a monster.
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW;
  var B = DW.biomeIndex;
  var SPECIES = DW.SPECIES = [], BYID = DW.SP = {};
  function fam(base, variants) {
    variants.forEach(function (v) {
      var s = {}; Object.keys(base).forEach(function (k) { s[k] = base[k]; }); Object.keys(v).forEach(function (k) { s[k] = v[k]; });
      s.family = base.family; s.biomes = (Array.isArray(s.biome) ? s.biome : [s.biome]).map(function (b) { return B[b]; });
      if (!s.id) s.id = s.name.toLowerCase().replace(/[^a-z]+/g, '-');
      SPECIES.push(s); BYID[s.id] = s;
    });
  }

  /* ================================================================ grazers + browsers */
  fam({ family: 'Loamhorn', plan: 'quad', role: 'herd', temper: 'skittish', herd: [5, 9], len: 2.2, girth: 0.62, leg: 1.05, neck: 0.7, neckAngle: 0.5, head: 0.75, tail: 0.6, tailR: 0.2, horns: 'pair', pattern: 'saddle', hp: 70, walk: 1.6, run: 9, diet: 'Grass, flowers, bark', drops: ['hide', 'bone'], blurb: 'The backbone of every food chain in the Wilds. Herds graze in loose rings and stampede at the first wrong sound.' }, [
    { name: 'Amber Loamhorn', biome: 'steppe', size: 1, colors: [0x9a6a3a, 0xe8d8b8, 0x6a4024, 0xe8dcc4] },
    { name: 'Gladehorn', biome: 'glasswood', size: 1.05, horns: 'antler', colors: [0x5a4a3a, 0xd8d0b8, 0x3a3028, 0xbfe8f0], pattern: 'spots' },
    { name: 'Frostcoat Loamhorn', biome: 'rimefang', size: 1.15, girth: 0.72, back: 'fur', colors: [0xd8d8d8, 0xf4f4f4, 0x9aa4b0, 0x5a5050], horns: 'curl' },
    { name: 'Copperback Loamhorn', biome: 'rustbloom', size: 1, colors: [0xb0602e, 0xf0d0a0, 0x7a3418, 0xf0e0c0], pattern: 'stripes' },
    { name: 'Ashen Loamhorn', biome: 'emberfault', size: 0.95, colors: [0x3a3634, 0x6a625a, 0xff7a30, 0x2a2624, 0xff7a30], pattern: 'bands', eyeGlow: true },
    { name: 'Saltbleached Loamhorn', biome: 'saltglare', size: 0.95, colors: [0xe8e0d4, 0xffffff, 0xc8a0a0, 0xc8b8a8] },
    { name: 'Bonepale Loamhorn', biome: 'ossuary', size: 1.05, colors: [0xc8b890, 0xece0c8, 0x8a7a5a, 0xf0e8d8], horns: 'forward' },
    { name: 'Duskhorn', biome: 'driftstone', size: 1, horns: 'curl', colors: [0x6a5a7a, 0xd8d0e0, 0x3a2a4a, 0xe0d0ff, 0xc8a0ff], pattern: 'stripes' },
    { name: 'Mossflank Loamhorn', biome: 'mirelight', size: 1, colors: [0x4a5a34, 0xb8c098, 0x2a3a1a, 0xc8c0a0], back: 'moss', pattern: 'mottle' }
  ]);
  fam({ family: 'Skitterfawn', plan: 'quad', role: 'herd', temper: 'skittish', herd: [3, 6], len: 1.5, girth: 0.38, leg: 1.05, legR: 0.07, neck: 0.75, neckAngle: 0.85, head: 0.55, tail: 0.3, tailR: 0.25, horns: 'antler', pattern: 'spots', hp: 30, walk: 1.8, run: 13, diet: 'Shoots and berries', drops: ['hide'], blurb: 'Slender, nervous and absurdly fast. Startle one and the whole meadow empties.' }, [
    { name: 'Gilded Skitterfawn', biome: 'steppe', size: 1, colors: [0xc89a5a, 0xf8ecd8, 0xf8ecd8, 0x6a5040] },
    { name: 'Glass Skitterfawn', biome: 'glasswood', size: 1, colors: [0x6a5a4a, 0xe8e0d0, 0xb8f0ff, 0x9ae8ff, 0x7af0ff], eyeGlow: true },
    { name: 'Violet Skitterfawn', biome: 'driftstone', size: 0.95, colors: [0x8a7aa0, 0xece4f4, 0xffffff, 0x4a3a5a] },
    { name: 'Snowveil Skitterfawn', biome: 'rimefang', size: 1.05, colors: [0xeef0f4, 0xffffff, 0xa0a8b8, 0x8a8a90], pattern: 'plain' }
  ]);
  fam({ family: 'Burrowhop', plan: 'quad', role: 'herd', temper: 'skittish', herd: [4, 8], len: 0.55, girth: 0.22, leg: 0.18, legR: 0.05, neck: 0.12, neckAngle: 0.9, head: 0.42, tail: 0.12, tailR: 0.4, horns: 'none', hp: 8, walk: 1.2, run: 7, bob: 0.12, swing: 0.9, diet: 'Roots and seeds', drops: ['hide'], small: true, blurb: 'Pocket-sized burrowers that pop out of the ground to feed and vanish when shadows pass overhead.' }, [
    { name: 'Steppe Burrowhop', biome: 'steppe', size: 1, colors: [0xa88a5a, 0xf0e0c8, 0x7a5a3a, 0xd8c8a8] },
    { name: 'Bone Burrowhop', biome: 'ossuary', size: 1, colors: [0xd8c8a0, 0xf4ecd8, 0x9a8a6a, 0xe8e0d0] },
    { name: 'Salt Burrowhop', biome: 'saltglare', size: 0.9, colors: [0xf0e8e0, 0xffffff, 0xe0b8b8, 0xffffff] },
    { name: 'Rime Burrowhop', biome: 'rimefang', size: 1.1, colors: [0xffffff, 0xffffff, 0xc8d0e0, 0xd0d8e8], back: 'fur' },
    { name: 'Rustear Burrowhop', biome: 'rustbloom', size: 1, colors: [0xc0703a, 0xf0d8b8, 0x7a3418, 0xe8c8a0] }
  ]);
  fam({ family: 'Strandneck', plan: 'quad', role: 'herd', temper: 'docile', herd: [2, 5], len: 2.4, girth: 0.6, leg: 2.0, legR: 0.12, neck: 2.8, neckAngle: 1.05, neckR: 0.55, head: 0.6, tail: 0.8, tailR: 0.15, horns: 'nose', pattern: 'spots', patScale: 0.6, hp: 140, walk: 1.4, run: 7, diet: 'Canopy leaves', drops: ['hide', 'bone'], blurb: 'Long-necked browsers that keep watch over the herds. When a Strandneck bolts, everything else follows.' }, [
    { name: 'Spotted Strandneck', biome: 'steppe', size: 1.1, colors: [0xd8a860, 0xf4e4c4, 0x7a4a24, 0x3a2a1a] },
    { name: 'Canyon Strandneck', biome: 'rustbloom', size: 1.05, colors: [0xc87a48, 0xf0dcc0, 0x6a2a18, 0x3a2a1a], pattern: 'stripes' },
    { name: 'Ghost Strandneck', biome: 'ossuary', size: 1.15, colors: [0xd8d0c0, 0xffffff, 0x9a8a7a, 0x6a5a4a], pattern: 'bands' }
  ]);
  fam({ family: 'Shellback', plan: 'quad', role: 'solo', temper: 'territorial', herd: [1, 2], len: 2.6, girth: 0.95, leg: 0.6, legR: 0.24, neck: 0.4, neckAngle: 0.2, head: 0.7, tail: 1.2, tailR: 0.3, tailTip: 'club', back: 'shell', horns: 'nose', snout: 0.6, hp: 260, dmg: 18, walk: 0.9, run: 4.5, diet: 'Lichen and stones', drops: ['hide', 'bone', 'shell'], blurb: 'Slow, armoured and short-tempered. Gets between a Shellback and its feeding ground and it will swing that tail.' }, [
    { name: 'Dome Shellback', biome: 'steppe', size: 1.2, colors: [0x6a6a4a, 0xb8a888, 0x8a7a50, 0xd8c8a0] },
    { name: 'Basalt Shellback', biome: 'emberfault', size: 1.3, colors: [0x2a2828, 0x4a4040, 0x1a1818, 0x3a3434, 0xff6a20], back: 'crystals', glowI: 3 },
    { name: 'Glacier Shellback', biome: 'rimefang', size: 1.25, colors: [0x7a8a9a, 0xc8d0d8, 0xb8e0ff, 0xe8f4ff, 0x9ad8ff] },
    { name: 'Bog Shellback', biome: 'mirelight', size: 1.15, colors: [0x3a4a2a, 0x8a8a6a, 0x4a5a2a, 0xb8b090], back: 'moss', trees: false }
  ]);
  fam({ family: 'Reedstilt', plan: 'flyer', role: 'herd', temper: 'skittish', herd: [3, 7], len: 0.7, girth: 0.28, leg: 1.2, head: 0.32, snout: 1.6, wingSpan: 1.4, feathers: true, hp: 12, walk: 1.0, run: 5, flies: true, diet: 'Fish and frogs', drops: ['feather'], blurb: 'Stilt-legged waders that work the shallows in lines. They lift off in a single clatter of wings.' }, [
    { name: 'Fen Reedstilt', biome: 'mirelight', size: 1, colors: [0xd8d8c8, 0xffffff, 0x3a3a3a, 0xf0a040] },
    { name: 'Rosy Reedstilt', biome: 'saltglare', size: 1, colors: [0xf0a8b8, 0xffe0e8, 0xd06070, 0x2a2a2a] },
    { name: 'River Reedstilt', biome: 'steppe', size: 0.9, colors: [0x7a8a9a, 0xe8e8e8, 0x2a3a4a, 0xf0c040] }
  ]);
  fam({ family: 'Plodmaw', plan: 'quad', role: 'herd', temper: 'territorial', defend: true, herd: [2, 5], len: 2.8, girth: 1.0, leg: 0.6, legR: 0.26, neck: 0.3, neckAngle: 0.1, head: 1.0, snout: 1.1, tail: 0.4, tailR: 0.2, hp: 220, dmg: 16, walk: 1.0, run: 5.5, water: true, diet: 'Water weed', drops: ['hide', 'bone'], blurb: 'Barrel-bodied wallowers. They yawn to show their tusks, which is a warning, not boredom.' }, [
    { name: 'Mire Plodmaw', biome: 'mirelight', size: 1.2, colors: [0x5a4a4a, 0x9a7a7a, 0x3a2a2a, 0xe8e0d0], pattern: 'mottle' },
    { name: 'River Plodmaw', biome: 'steppe', size: 1.1, colors: [0x6a5a5a, 0xb08a80, 0x4a3a3a, 0xf0e8d8] }
  ]);
  fam({ family: 'Rootgrub', plan: 'quad', role: 'herd', temper: 'territorial', herd: [2, 4], len: 1.4, girth: 0.48, leg: 0.5, legR: 0.1, neck: 0.25, neckAngle: 0.0, head: 0.6, snout: 0.9, tail: 0.25, tailR: 0.15, horns: 'forward', back: 'fur', hp: 45, dmg: 10, walk: 1.3, run: 8, diet: 'Tubers, grubs, anything', drops: ['hide', 'fang'], blurb: 'Tusked rooters that plough the forest floor. Bad-tempered when cornered and quicker than they look.' }, [
    { name: 'Glade Rootgrub', biome: 'glasswood', size: 1, colors: [0x4a3a2a, 0x7a6a5a, 0x2a1e14, 0xf0e8d0] },
    { name: 'Bristled Rootgrub', biome: 'steppe', size: 1, colors: [0x6a4a2a, 0x9a7a5a, 0x3a2a1a, 0xf0e8d0] },
    { name: 'Redclay Rootgrub', biome: 'rustbloom', size: 1, colors: [0x9a4a2a, 0xc88a6a, 0x5a2414, 0xf0e8d0] }
  ]);

  /* ================================================================ predators */
  fam({ family: 'Fangstrider', plan: 'biped', role: 'pack', temper: 'aggressive', mob: true, herd: [3, 5], len: 1.6, girth: 0.4, leg: 1.0, legR: 0.1, head: 0.6, neck: 0.4, tail: 1.6, arm: 0.6, horns: 'crown', pattern: 'stripes', hp: 60, dmg: 9, walk: 2.4, run: 11, prey: true, diet: 'Grazers. Anything that falls behind the herd', drops: ['hide', 'fang'], blurb: 'Pack hunters that run their prey down in relays. They test you first: circle, feint, lunge. Then they commit.' }, [
    { name: 'Dune Fangstrider', biome: 'steppe', size: 1, colors: [0xb08a50, 0xe8d8b8, 0x5a3a20, 0xff6a3a] },
    { name: 'Glass Fangstrider', biome: 'glasswood', size: 1, colors: [0x2a4a4a, 0xa0c0b8, 0x7af0ff, 0x9af8ff, 0x7af0ff], horns: 'frill', eyeGlow: true },
    { name: 'Rime Fangstrider', biome: 'rimefang', size: 1.1, colors: [0xe8ecf0, 0xffffff, 0x6a7a90, 0x2a3a4a], back: 'fur' },
    { name: 'Canyon Fangstrider', biome: 'rustbloom', size: 1, colors: [0xc06a30, 0xf0d0a0, 0x5a1a0a, 0xffd0a0] },
    { name: 'Cinder Fangstrider', biome: 'emberfault', size: 1.05, colors: [0x2a2424, 0x4a3a34, 0xff6a20, 0x1a1414, 0xff7a30], eyeGlow: true, glowI: 3 },
    { name: 'Glare Fangstrider', biome: 'saltglare', size: 0.95, colors: [0xf0e8e0, 0xffffff, 0xd08aa0, 0xffd0e0] },
    { name: 'Marrow Fangstrider', biome: 'ossuary', size: 1.05, colors: [0xc8b890, 0xece0c8, 0x6a5a3a, 0xf0e8d8], back: 'spikes' },
    { name: 'Violet Fangstrider', biome: 'driftstone', size: 1, colors: [0x5a4a6a, 0xc8c0d8, 0xb08aff, 0xe0d0ff, 0xc8a0ff], horns: 'frill' },
    { name: 'Fen Fangstrider', biome: 'mirelight', size: 1, colors: [0x3a4a2a, 0x9aa080, 0x9aff6a, 0x2a3a1a, 0x9aff6a], pattern: 'mottle' }
  ]);
  fam({ family: 'Gloomstalker', plan: 'quad', role: 'pack', temper: 'aggressive', herd: [1, 2], active: 'night', len: 2.0, girth: 0.5, leg: 0.85, legR: 0.11, neck: 0.4, neckAngle: 0.25, head: 0.65, snout: 0.7, tail: 1.6, tailR: 0.2, claws: true, eyeGlow: true, hp: 90, dmg: 14, walk: 2.0, run: 12, prey: true, diet: 'Whatever it can ambush', drops: ['hide', 'fang'], blurb: 'Night ambushers. You see the eyes first, then nothing, then everything at once.' }, [
    { name: 'Glass Gloomstalker', biome: 'glasswood', size: 1.1, colors: [0x1a2a2a, 0x3a4a4a, 0x7af0ff, 0x9af8ff, 0x7af0ff], pattern: 'stripes', tailTip: 'glow' },
    { name: 'Violet Gloomstalker', biome: 'driftstone', size: 1.05, colors: [0x2a2234, 0x4a4058, 0xb08aff, 0xe0d0ff, 0xc8a0ff], pattern: 'spots' },
    { name: 'Fen Gloomstalker', biome: 'mirelight', size: 1, colors: [0x1e2a1a, 0x3a4a32, 0x9aff6a, 0x2a3a1a, 0x9aff6a], pattern: 'mottle' },
    { name: 'Snow Gloomstalker', biome: 'rimefang', size: 1.15, colors: [0xd8dce4, 0xffffff, 0x4a5464, 0x2a3040, 0x9ad8ff], pattern: 'spots', back: 'fur' }
  ]);
  fam({ family: 'Hollowhound', plan: 'quad', role: 'pack', temper: 'aggressive', follow: 'monster', herd: [3, 5], len: 1.5, girth: 0.42, leg: 0.85, legR: 0.09, neck: 0.45, neckAngle: 0.45, head: 0.6, snout: 1.2, tail: 0.8, tailR: 0.18, back: 'spikes', hp: 50, dmg: 8, walk: 2.2, run: 10.5, prey: true, diet: 'Carrion first, then the living', drops: ['hide', 'fang', 'bone'], blurb: 'Lean scavenger-dogs with bone spurs down the spine. They follow storms to see what the lightning leaves.' }, [
    { name: 'Barrens Hollowhound', biome: 'ossuary', size: 1, colors: [0x9a8a6a, 0xd8ccb0, 0x4a3a2a, 0xe8e0d0] },
    { name: 'Salt Hollowhound', biome: 'saltglare', size: 0.95, colors: [0xd8ccc0, 0xffffff, 0x8a6a6a, 0xffffff] },
    { name: 'Slag Hollowhound', biome: 'emberfault', size: 1.05, colors: [0x2a2422, 0x4a3a34, 0xff6a20, 0x1a1412, 0xff7a30], eyeGlow: true }
  ]);
  fam({ family: 'Mirefang', plan: 'quad', role: 'solo', temper: 'aggressive', herd: [1, 1], water: true, len: 3.2, girth: 0.55, leg: 0.32, legR: 0.12, neck: 0.3, neckAngle: 0.0, head: 1.0, snout: 1.8, tail: 3.0, tailR: 0.4, back: 'plates', claws: true, hp: 160, dmg: 20, walk: 1.0, run: 7, swing: 0.7, diet: 'Anything that comes to drink', drops: ['hide', 'fang', 'scale'], blurb: 'Lies under the surface with only its eyes showing. Do not wade where the water is still.' }, [
    { name: 'Blackwater Mirefang', biome: 'mirelight', size: 1.3, colors: [0x2a3a24, 0x8a8a5a, 0x1a2414, 0x5a6a3a], pattern: 'mottle' },
    { name: 'River Mirefang', biome: 'steppe', size: 1.15, colors: [0x4a4a34, 0xb0a07a, 0x2a2a1a, 0x7a7a5a], pattern: 'bands' }
  ]);

  /* ================================================================ six-legged */
  fam({ family: 'Dunebore', plan: 'hexa', role: 'herd', temper: 'docile', herd: [2, 4], len: 2.2, girth: 0.9, leg: 0.8, legR: 0.09, head: 0.8, shellSheen: true, horns: 'nose', rough: 0.3, metal: 0.25, hp: 120, walk: 1.0, run: 3.5, diet: 'Dung, dead wood, salt', drops: ['shell'], blurb: 'Big gentle beetles that roll the Wilds\' waste into balls. Their shells ring like bells when struck.' }, [
    { name: 'Scarab Dunebore', biome: 'saltglare', size: 1.1, colors: [0x2a5a6a, 0x1a2a2a, 0x3a8a9a, 0xc8a060] },
    { name: 'Bone Dunebore', biome: 'ossuary', size: 1.15, colors: [0x6a4a2a, 0x2a1e14, 0xa07a40, 0xd8cfb8] },
    { name: 'Jade Dunebore', biome: 'steppe', size: 1, colors: [0x2a6a3a, 0x1a2a1a, 0x4aa060, 0xd8c070] }
  ]);
  fam({ family: 'Saltpincer', plan: 'hexa', role: 'herd', temper: 'territorial', herd: [3, 6], len: 0.9, girth: 0.55, leg: 0.55, legR: 0.05, head: 0.4, claws: true, antennae: false, rough: 0.35, hp: 25, dmg: 6, walk: 1.2, run: 4, diet: 'Brine shrimp, scraps', drops: ['shell'], blurb: 'Sideways-scuttling pincers that wave their claws at anything bigger than them, which is everything.' }, [
    { name: 'Brine Saltpincer', biome: 'saltglare', size: 1, colors: [0xe08a6a, 0xf8e0d0, 0xff6a4a, 0xf0e0d0] },
    { name: 'Mud Saltpincer', biome: 'mirelight', size: 1.1, colors: [0x4a5a3a, 0x9a9a7a, 0x6a7a3a, 0xc0b090] },
    { name: 'Crystal Saltpincer', biome: 'glasswood', size: 0.9, colors: [0x5a7a8a, 0xc8e0e8, 0x9af8ff, 0xd8f8ff, 0x7af0ff], back: 'crystals' }
  ]);
  fam({ family: 'Glimmer Weaver', plan: 'hexa', role: 'solo', temper: 'aggressive', active: 'night', herd: [1, 2], len: 1.5, girth: 0.6, leg: 1.6, legR: 0.05, bodyY: 1.1, head: 0.5, eyeGlow: true, antennae: false, pattern: 'bands', hp: 70, dmg: 12, walk: 1.5, run: 8, prey: true, diet: 'Moths and the curious', drops: ['shell', 'fang'], blurb: 'Long-legged weavers that string glowing silk between the glass trees and wait.' }, [
    { name: 'Glass Weaver', biome: 'glasswood', size: 1.1, colors: [0x1a2224, 0x2a3a3a, 0x7af0ff, 0x9af8ff, 0x7af0ff] },
    { name: 'Dusk Weaver', biome: 'driftstone', size: 1.05, colors: [0x221a2a, 0x3a3044, 0xc8a0ff, 0xe0d0ff, 0xc8a0ff] }
  ]);
  fam({ family: 'Cinderscuttle', plan: 'hexa', role: 'herd', temper: 'docile', herd: [3, 7], len: 0.8, girth: 0.45, leg: 0.4, legR: 0.04, head: 0.35, shellSheen: true, back: 'crystals', rough: 0.3, hp: 15, walk: 0.9, run: 3, diet: 'Sulphur crust', drops: ['shell'], glowI: 3, blurb: 'Beetles that graze the sulphur and glow brighter the hotter the ground. Herds of them light the lava fields at night.' }, [
    { name: 'Cinderscuttle', biome: 'emberfault', size: 1, colors: [0x1a1414, 0x2a1e1a, 0x3a2420, 0x2a2020, 0xff7a20] },
    { name: 'Slagback Scuttle', biome: 'emberfault', size: 2.2, herd: [1, 2], colors: [0x2a2222, 0x3a2a26, 0x4a2a20, 0x1a1414, 0xffa040], hp: 90 }
  ]);
  fam({ family: 'Stilt Mantid', plan: 'hexa', role: 'solo', temper: 'territorial', herd: [1, 2], len: 1.8, girth: 0.35, leg: 1.3, legR: 0.04, bodyY: 1.4, head: 0.45, claws: true, hp: 55, dmg: 10, walk: 1.0, run: 6, prey: true, diet: 'Insects, small hoppers', drops: ['shell'], blurb: 'Tall, still, patient. It sways like a stalk in the wind until something walks within reach.' }, [
    { name: 'Copper Mantid', biome: 'rustbloom', size: 1.2, colors: [0xb0602e, 0xe0a070, 0x6a3018, 0xf0c090] },
    { name: 'Orchid Mantid', biome: 'driftstone', size: 1.15, colors: [0xc8a0d8, 0xf0e0f8, 0x8a5aa8, 0xffffff] }
  ]);

  /* ================================================================ small serpents */
  fam({ family: 'Slither', plan: 'serpent', role: 'solo', temper: 'territorial', herd: [1, 2], len: 4, girth: 0.22, head: 0.45, hp: 35, dmg: 9, walk: 1.2, run: 5, drops: ['scale'], diet: 'Hoppers and eggs', blurb: 'Quick, low and well camouflaged. Most bites happen because someone stepped where they shouldn\'t.' }, [
    { name: 'Sandslither', biome: 'saltglare', size: 1, colors: [0xe8dcc8, 0xffffff, 0xc89a8a, 0xffffff], pattern: 'bands' },
    { name: 'Bonedune Slither', biome: 'ossuary', size: 1.1, colors: [0xb8a07a, 0xe8dcc0, 0x6a4a2a, 0xe8e0d0], pattern: 'spots', back: 'spikes' },
    { name: 'Reedcoil', biome: 'mirelight', size: 1.2, colors: [0x3a5a2a, 0x9aaa6a, 0x9aff6a, 0xc0b090, 0x9aff6a], glowBands: true },
    { name: 'Frostwhip', biome: 'rimefang', size: 1.1, colors: [0xd8e0ec, 0xffffff, 0x6a8aaa, 0xe0f0ff, 0x9ad8ff], back: 'fins' }
  ]);

  /* ================================================================ birds, bats and gliders */
  fam({ family: 'Carrion Kite', plan: 'flyer', role: 'flock', temper: 'docile', herd: [3, 6], scavenger: true, len: 1.2, girth: 0.45, leg: 0.5, head: 0.45, wingSpan: 2.6, feathers: true, hp: 30, walk: 1, run: 4, flies: true, alt: [40, 80], diet: 'Carrion', drops: ['feather'], blurb: 'Broad-winged scavengers. Watch where they circle: something big died there, or is about to.' }, [
    { name: 'Dust Kite', biome: 'steppe', size: 1.2, colors: [0x4a3a2a, 0xc8b890, 0x1a1410, 0xe0c060] },
    { name: 'Ossuary Kite', biome: 'ossuary', size: 1.3, colors: [0x2a2420, 0xd8ccb0, 0xe8e0d0, 0xe8d090], horns: 'crown' },
    { name: 'Canyon Kite', biome: 'rustbloom', size: 1.2, colors: [0x6a2a18, 0xd8a070, 0x2a1008, 0xf0c060] },
    { name: 'Ash Kite', biome: 'emberfault', size: 1.25, colors: [0x1a1616, 0x4a3a34, 0xff6a20, 0x8a8a8a, 0xff7a30], eyeGlow: true }
  ]);
  fam({ family: 'Reedlark', plan: 'flyer', role: 'flock', temper: 'skittish', herd: [8, 14], len: 0.3, girth: 0.11, leg: 0.12, head: 0.16, wingSpan: 0.5, feathers: true, hp: 3, walk: 0.5, run: 3, flies: true, small: true, alt: [6, 22], diet: 'Seeds and gnats', drops: ['feather'], blurb: 'Flocks of tiny singers that turn together like smoke. The Wilds go quiet when they stop.' }, [
    { name: 'Gold Reedlark', biome: 'steppe', size: 1, colors: [0xe0b040, 0xfff0c0, 0x6a4a20, 0xf08030] },
    { name: 'Fen Reedlark', biome: 'mirelight', size: 1, colors: [0x5a7a3a, 0xd8e0b0, 0x2a3a1a, 0xe0c040] },
    { name: 'Glass Reedlark', biome: 'glasswood', size: 1, colors: [0x3a8a9a, 0xd8f0f0, 0x1a3a4a, 0xf0f0f0] },
    { name: 'Violet Reedlark', biome: 'driftstone', size: 1, colors: [0x8a6ab0, 0xf0e8f8, 0x3a2a5a, 0xf0c0f0] },
    { name: 'Copper Reedlark', biome: 'rustbloom', size: 1, colors: [0xd0703a, 0xf8e0c0, 0x5a2a10, 0xf0d060] }
  ]);
  fam({ family: 'Skyray', plan: 'flyer', role: 'flock', temper: 'docile', herd: [2, 4], len: 1.8, girth: 0.3, leg: 0.2, head: 0.4, wingSpan: 3.6, feathers: false, glowWings: true, hp: 40, walk: 1, run: 4, flies: true, alt: [30, 70], flap: 0.35, diet: 'Airborne spores', drops: ['membrane'], blurb: 'Gliders that ride the updrafts in slow spirals and almost never land.' }, [
    { name: 'Spire Skyray', biome: 'driftstone', size: 1.4, colors: [0x4a3a6a, 0xd0c8e8, 0x8a6ad0, 0xe0d0ff, 0xc8a0ff] },
    { name: 'Glare Skyray', biome: 'saltglare', size: 1.3, colors: [0xe8e0e8, 0xffffff, 0xf0a0c0, 0xffffff, 0xffc0e0] }
  ]);
  fam({ family: 'Ashwing', plan: 'flyer', role: 'flock', temper: 'skittish', active: 'night', herd: [5, 9], len: 0.5, girth: 0.16, leg: 0.15, head: 0.22, wingSpan: 0.9, feathers: false, eyeGlow: true, hp: 6, walk: 0.5, run: 3, flies: true, small: true, alt: [8, 30], diet: 'Moths', drops: ['membrane'], blurb: 'Leather-winged night fliers that hunt moths around the lava glow.' }, [
    { name: 'Ember Ashwing', biome: 'emberfault', size: 1, colors: [0x2a1e1a, 0x4a3a34, 0x6a2a18, 0x2a2020, 0xff8a30] },
    { name: 'Canyon Ashwing', biome: 'rustbloom', size: 1, colors: [0x4a2a1a, 0x8a5a3a, 0x8a3a1a, 0x2a2020, 0xffd060] }
  ]);

  /* ================================================================ drifters, fish, insects */
  fam({ family: 'Veilwing', plan: 'floater', role: 'drift', temper: 'docile', herd: [3, 7], girth: 0.9, tail: 3.2, tentacles: 8, hp: 15, walk: 0.6, run: 2, alt: [5, 22], diet: 'Pollen and light', drops: ['membrane'], glowI: 2.2, blurb: 'Air-jellies that drift a few metres up, pulsing softly. Harmless. Everything else eats them.' }, [
    { name: 'Glass Veilwing', biome: 'glasswood', size: 1, nightGlow: true, colors: [0x5ad8e0, 0x9af8ff, 0x3a9aa8, 0xffffff, 0x7af0ff] },
    { name: 'Fen Veilwing', biome: 'mirelight', size: 0.9, nightGlow: true, colors: [0x7ae060, 0xc0ff9a, 0x4a9a3a, 0xffffff, 0x9aff6a] },
    { name: 'Spire Veilwing', biome: 'driftstone', size: 1.2, colors: [0xb08aff, 0xe0d0ff, 0x6a4ab0, 0xffffff, 0xc8a0ff] },
    { name: 'Rime Veilwing', biome: 'rimefang', size: 1.1, colors: [0xc8e8ff, 0xffffff, 0x8ab8e0, 0xffffff, 0xb8e8ff] }
  ]);
  fam({ family: 'Fin', plan: 'fish', role: 'school', temper: 'skittish', herd: [6, 12], len: 0.6, girth: 0.12, hp: 2, walk: 1.2, run: 4, water: true, small: true, diet: 'Plankton', drops: ['scale'], blurb: 'Schooling fish of the rivers and fen pools. A flash of colour under the surface.' }, [
    { name: 'Glintfin', biome: 'steppe', size: 1, colors: [0x8aa0b0, 0xe8f0f0, 0xf0a040, 0xffffff] },
    { name: 'Copperfin', biome: 'rustbloom', size: 1, colors: [0xd0703a, 0xf8e0c0, 0x8a2a10, 0xffffff] },
    { name: 'Murkfin', biome: 'mirelight', size: 1.3, colors: [0x3a4a2a, 0x9a9a6a, 0x9aff6a, 0xffffff, 0x9aff6a], eyeGlow: true, nightGlow: true },
    { name: 'Lanternfin', biome: 'glasswood', size: 0.9, colors: [0x2a4a5a, 0xc0e0e8, 0x7af0ff, 0xffffff, 0x7af0ff], eyeGlow: true, nightGlow: true }
  ]);
  fam({ family: 'Wing', plan: 'insect', role: 'swarm', temper: 'skittish', herd: [5, 10], len: 0.12, wingSpan: 0.16, hp: 1, walk: 1, run: 3, small: true, diet: 'Nectar', drops: [], flap: 1.2, blurb: 'The small life: wings by the thousand that pollinate, glow and feed everything else.' }, [
    { name: 'Sunwing', biome: ['steppe', 'rustbloom'], size: 1.2, colors: [0xf0a030, 0x2a2a2a, 0x2a1a10, 0xffffff], active: 'day', pollinator: true },
    { name: 'Violet Sunwing', biome: 'driftstone', size: 1.2, colors: [0xb08aff, 0x2a2a2a, 0x3a2a5a, 0xffffff], active: 'day', pollinator: true },
    { name: 'Lumenmoth', biome: ['glasswood', 'mirelight'], size: 1.5, colors: [0x9af8ff, 0x2a2a2a, 0x4ab8c8, 0xffffff, 0x9af8ff], glow: true, active: 'night', pollinator: true, nightGlow: true },
    { name: 'Gleamfly', biome: ['mirelight', 'steppe'], size: 1.3, len: 0.22, wingSpan: 0.12, colors: [0x6af0a0, 0x1a2a2a, 0x3ab8a0, 0xffffff, 0x6af0a0], glow: true, active: 'any', nightGlow: true },
    { name: 'Frostmote', biome: 'rimefang', size: 0.8, colors: [0xe0f0ff, 0xffffff, 0xa0c8f0, 0xffffff, 0xd0f0ff], glow: true, active: 'any' },
    { name: 'Cindermite', biome: 'emberfault', size: 0.8, colors: [0xff8a30, 0x1a1a1a, 0xff4a10, 0xffffff, 0xff8a30], glow: true, active: 'any' },
    { name: 'Saltglint', biome: 'saltglare', size: 1, colors: [0xffffff, 0xf0e0e0, 0xf0b0c0, 0xffffff], active: 'day', pollinator: true },
    { name: 'Bonemoth', biome: 'ossuary', size: 1.3, colors: [0xe8e0c8, 0x2a2a2a, 0x8a7a5a, 0xffffff], active: 'night', pollinator: true }
  ]);

  /* ================================================================ titans: walking landscapes */
  fam({ family: 'Titan', plan: 'quad', role: 'titan', temper: 'docile', herd: [1, 1], len: 2.6, girth: 0.9, leg: 1.6, legR: 0.3, neck: 2.6, neckAngle: 0.65, neckR: 0.7, head: 0.7, tail: 3.0, tailR: 0.35, back: 'moss', trees: true, hp: 99999, walk: 1.6, run: 1.6, decoScale: 0.6, diet: 'Whole groves', drops: [], blurb: 'Colossi that walk the same great loop for centuries. Mountains on legs. Nothing hunts them; things live on them.' }, [
    { name: 'Mossbridge Titan', biome: 'glasswood', size: 9, colors: [0x5a5a4a, 0x8a8a6a, 0x3a3a2a, 0xd8cfb8] },
    { name: 'Hollowstride Titan', biome: 'steppe', size: 8, back: 'plates', trees: false, colors: [0x7a6a58, 0xb8a888, 0x5a4a38, 0xd8cfb8], pattern: 'bands' },
    { name: 'Cairnback Titan', biome: 'rimefang', size: 8.5, back: 'shell', colors: [0x6a6f7a, 0xb0b8c8, 0xe8eef6, 0xe8eef6] },
    { name: 'Ashbearer Titan', biome: 'emberfault', size: 8, back: 'crystals', colors: [0x2a2626, 0x4a3e3a, 0x1a1414, 0x3a3434, 0xff7a20], glowI: 3 },
    { name: 'Dunewalker Titan', biome: 'ossuary', size: 8.5, back: 'spikes', colors: [0xb8a888, 0xe0d4b8, 0x8a7a5a, 0xf0e8d8] }
  ]);

  /* ================================================================ MONSTERS (huntable)
     rank 1-5 sets reward and toughness. element: what it deals. weak: what hurts it most.
     attacks: bite, sweep, charge, stomp, pounce, breath, spit, quake, burrow, dive, quills, roar */
  var MON = { role: 'monster', temper: 'aggressive', herd: [1, 1], drops: ['scale', 'bone'] };
  function mon(base, variants) { var b = {}; Object.keys(MON).forEach(function (k) { b[k] = MON[k]; }); Object.keys(base).forEach(function (k) { b[k] = base[k]; }); fam(b, variants); }
  mon({ family: 'Gorrhant', plan: 'quad', len: 2.6, girth: 0.95, leg: 1.0, legR: 0.26, neck: 0.5, neckAngle: 0.15, head: 1.1, snout: 0.9, tail: 0.9, tailR: 0.25, horns: 'forward', back: 'fur', mane: true, bigLegs: true, walk: 1.8, run: 9, attacks: ['charge', 'charge', 'stomp', 'bite', 'roar'], diet: 'Grass by day, rivals by night', blurb: 'A tusked brute the size of a house. It doesn\'t hunt you. It simply decides you are in the way.' }, [
    { name: 'Gorrhant', biome: 'steppe', size: 3.4, rank: 2, hp: 2400, element: 'none', weak: 'fire', colors: [0x6a4a30, 0x9a7a58, 0x3a2414, 0xf0e4c8] },
    { name: 'Rimehorn Gorrhant', biome: 'rimefang', size: 3.6, rank: 3, hp: 3000, element: 'frost', weak: 'fire', colors: [0xb8c0cc, 0xe8ecf0, 0x5a6a80, 0xb8e8ff, 0x9ad8ff], attacks: ['charge', 'stomp', 'breath', 'bite', 'roar'], apex: true }
  ]);
  mon({ family: 'Thrumbask', plan: 'biped', len: 2.6, girth: 0.75, leg: 1.4, legR: 0.22, head: 1.25, neck: 0.5, tail: 2.8, arm: 0.5, horns: 'crown', back: 'plates', walk: 2.2, run: 10, attacks: ['bite', 'bite', 'sweep', 'charge', 'roar', 'stomp'], diet: 'Large grazers', blurb: 'The steppe\'s tyrant. Its roar flattens grass for fifty metres and its bite has ended more hunts than storms have.' }, [
    { name: 'Thrumbask', biome: 'steppe', size: 3.0, rank: 3, hp: 3200, element: 'none', weak: 'shock', colors: [0x5a4a3a, 0xb8a080, 0x8a3a24, 0xe8dcc4], pattern: 'stripes' },
    { name: 'Marrow Thrumbask', biome: 'ossuary', size: 3.3, rank: 4, hp: 4200, element: 'none', weak: 'fire', back: 'spikes', colors: [0xd8cfb8, 0xf0e8d8, 0x6a5a40, 0xffffff], tailTip: 'blade', apex: true }
  ]);
  mon({ family: 'Silkfang', plan: 'hexa', nest: true, len: 2.2, girth: 1.0, leg: 1.8, legR: 0.08, bodyY: 1.3, head: 0.8, eyeGlow: true, antennae: false, pattern: 'bands', walk: 2, run: 9, attacks: ['bite', 'spit', 'spit', 'pounce', 'sweep'], diet: 'Anything that touches the silk', blurb: 'A weaver queen whose webs span whole glades. She spits venom silk and pounces from above.' }, [
    { name: 'Silkfang Matriarch', biome: 'glasswood', size: 3.0, rank: 3, hp: 2800, element: 'venom', weak: 'fire', colors: [0x1a2224, 0x2a3a3a, 0x7af0ff, 0x9af8ff, 0x7af0ff], tailSting: true },
    { name: 'Sporeweave Matriarch', biome: 'mirelight', size: 3.2, rank: 4, hp: 3600, element: 'venom', weak: 'frost', colors: [0x2a3424, 0x4a5a34, 0x9aff6a, 0xc0b090, 0x9aff6a], back: 'crystals', tailSting: true, apex: true }
  ]);
  mon({ family: 'Lanternmaw', plan: 'biped', len: 2.2, girth: 0.6, leg: 1.6, legR: 0.16, head: 1.2, neck: 0.8, tail: 2.6, arm: 1.0, horns: 'glowlure', eyeGlow: true, tailTip: 'glow', walk: 2, run: 9, active: 'night', attacks: ['bite', 'breath', 'pounce', 'sweep'], diet: 'Creatures drawn to its light', blurb: 'A night stalker that dangles a glowing lure. By the time you notice the teeth under the light, it has noticed you.' }, [
    { name: 'Lanternmaw', biome: 'glasswood', size: 2.6, rank: 2, hp: 2200, element: 'shock', weak: 'venom', colors: [0x1a2a2a, 0x3a4a4a, 0x2a6a6a, 0x9af8ff, 0x7af0ff] },
    { name: 'Duskmaw', biome: 'driftstone', size: 2.8, rank: 3, hp: 2800, element: 'shock', weak: 'frost', colors: [0x221a2a, 0x3a3044, 0x5a3a7a, 0xe0d0ff, 0xc8a0ff] }
  ]);
  mon({ family: 'Bramblehorn', plan: 'quad', len: 2.4, girth: 0.7, leg: 1.3, legR: 0.18, neck: 0.9, neckAngle: 0.5, head: 0.9, tail: 0.6, tailR: 0.2, horns: 'antler', back: 'moss', walk: 1.8, run: 11, attacks: ['charge', 'charge', 'stomp', 'sweep'], diet: 'Bark and glass leaves', blurb: 'A great antlered bull that guards its grove. Its antlers grow crystal; it uses them as rams.' }, [
    { name: 'Bramblehorn', biome: 'glasswood', size: 2.8, rank: 2, hp: 2000, element: 'none', weak: 'fire', colors: [0x4a3a2a, 0x8a7a5a, 0x3a5a3a, 0x9af8ff, 0x7af0ff], pattern: 'spots' }
  ]);
  mon({ family: 'Frostmantle', plan: 'quad', len: 2.0, girth: 0.9, leg: 1.0, frontLeg: 1.45, legR: 0.24, neck: 0.3, neckAngle: 0.3, head: 0.95, snout: 0.5, tail: 0.2, tailR: 0.2, back: 'fur', claws: true, bigLegs: true, walk: 2, run: 10, attacks: ['stomp', 'pounce', 'breath', 'bite', 'quake', 'roar'], diet: 'Frozen grazers', blurb: 'A shaggy knuckle-walker that hurls snow and breathes frost. Fights like a brawler, never backs off.' }, [
    { name: 'Frostmantle', biome: 'rimefang', size: 3.0, rank: 3, hp: 3000, element: 'frost', weak: 'fire', colors: [0xe8ecf0, 0xffffff, 0x5a6a80, 0x2a3040, 0x9ad8ff], eyeGlow: true },
    { name: 'Ashmantle', biome: 'emberfault', size: 3.2, rank: 4, hp: 3800, element: 'fire', weak: 'frost', colors: [0x2a2424, 0x4a3a34, 0xff6a20, 0x1a1414, 0xff7a30], eyeGlow: true, apex: true }
  ]);
  mon({ family: 'Hailwing', plan: 'quad', nest: true, len: 2.4, girth: 0.6, leg: 1.0, legR: 0.13, neck: 1.3, neckAngle: 0.6, head: 0.9, tail: 2.6, tailR: 0.3, wings: true, wingSpan: 4.2, horns: 'crown', back: 'spikes', walk: 2, run: 9, attacks: ['bite', 'breath', 'dive', 'sweep', 'dive'], diet: 'Mountain grazers', blurb: 'A four-legged winged drake that rides blizzards and dives out of the white.' }, [
    { name: 'Hailwing', biome: 'rimefang', size: 3.0, rank: 4, hp: 3600, element: 'frost', weak: 'shock', colors: [0x9ab8d8, 0xe8f0f8, 0x3a5a80, 0xe0f0ff, 0x9ad8ff], glowWings: true },
    { name: 'Skyreaver', biome: 'driftstone', size: 3.1, rank: 4, hp: 3700, element: 'shock', weak: 'venom', colors: [0x3a2a4a, 0xb8a8d0, 0x8a5ad0, 0xe0d0ff, 0xc8a0ff], glowWings: true },
    { name: 'Pyrewing', biome: 'emberfault', size: 3.2, rank: 5, hp: 4600, element: 'fire', weak: 'frost', colors: [0x2a1a18, 0x6a3a2a, 0xd04a1a, 0x1a1414, 0xff7a20], glowWings: true, apex: true }
  ]);
  mon({ family: 'Coilwyrm', plan: 'serpent', len: 16, girth: 0.9, head: 1.5, back: 'fins', walk: 2.4, run: 10, attacks: ['bite', 'burrow', 'sweep', 'spit', 'burrow'], diet: 'Whatever walks over it', blurb: 'A great serpent that swims through ground like water. The first sign is the sand starting to move.' }, [
    { name: 'Rimecoil', biome: 'rimefang', size: 1.4, rank: 3, hp: 2900, element: 'frost', weak: 'fire', colors: [0xd8e0ec, 0xffffff, 0x6a8aaa, 0xe0f0ff, 0x9ad8ff] },
    { name: 'Brinewyrm', biome: 'saltglare', size: 1.6, rank: 3, hp: 3200, element: 'venom', weak: 'shock', colors: [0xe8dcd0, 0xffffff, 0xd08a8a, 0xffffff], pattern: 'bands', back: 'spikes' },
    { name: 'Dunemaw', biome: 'ossuary', size: 1.7, rank: 4, hp: 3900, element: 'none', weak: 'frost', colors: [0xb8a07a, 0xe8dcc0, 0x6a4a2a, 0xe8e0d0], pattern: 'spots', back: 'spikes' },
    { name: 'Pyrrhowyrm', biome: 'emberfault', size: 1.5, rank: 4, hp: 3700, element: 'fire', weak: 'frost', colors: [0x2a2020, 0x5a3a2a, 0xff6a20, 0x1a1414, 0xff7a30], glowBands: true },
    { name: 'Venomere', biome: 'mirelight', size: 1.5, rank: 3, hp: 3000, element: 'venom', weak: 'fire', colors: [0x2a3a24, 0x8a9a6a, 0x9aff6a, 0xc0b090, 0x9aff6a], glowBands: true }
  ]);
  mon({ family: 'Quillvaunt', plan: 'quad', len: 2.2, girth: 0.85, leg: 0.8, legR: 0.2, neck: 0.5, neckAngle: 0.25, head: 0.9, snout: 0.8, tail: 1.4, tailR: 0.35, back: 'spikes', tailTip: 'spikes', horns: 'pair', decoScale: 1.5, walk: 1.6, run: 8, attacks: ['quills', 'quills', 'charge', 'sweep', 'bite'], diet: 'Canyon fruit and carrion', blurb: 'Its back is a forest of quills, and it can fire them. Fight it up close or don\'t fight it at all.' }, [
    { name: 'Quillvaunt', biome: 'rustbloom', size: 3.0, rank: 2, hp: 2300, element: 'none', weak: 'shock', colors: [0x8a4a2a, 0xd8a070, 0x3a1a0a, 0xf0d8b0] },
    { name: 'Glassquill Vaunt', biome: 'saltglare', size: 3.1, rank: 3, hp: 2900, element: 'shock', weak: 'venom', colors: [0xe8e0e0, 0xffffff, 0xd08aa0, 0xffd0f0, 0xffc0e0], back: 'crystals' }
  ]);
  mon({ family: 'Cindermane', plan: 'quad', len: 2.2, girth: 0.62, leg: 1.15, legR: 0.15, neck: 0.6, neckAngle: 0.4, head: 0.95, snout: 0.75, tail: 1.8, tailR: 0.22, mane: true, glowMane: true, claws: true, tailTip: 'fan', glowFan: true, walk: 2.2, run: 12, attacks: ['pounce', 'pounce', 'bite', 'breath', 'sweep', 'roar'], diet: 'Canyon grazers', blurb: 'A great maned cat whose ruff smoulders when it\'s angry. It pounces from ledges and leaves burning prints.' }, [
    { name: 'Cindermane', biome: 'rustbloom', size: 2.8, rank: 3, hp: 2700, element: 'fire', weak: 'frost', colors: [0xc0702e, 0xf0d0a0, 0xff6a20, 0x3a2010, 0xff8a30], glowI: 3 },
    { name: 'Glowmane', biome: 'driftstone', size: 2.8, rank: 3, hp: 2800, element: 'shock', weak: 'fire', colors: [0x4a3a6a, 0xd0c8e8, 0xb08aff, 0xe0d0ff, 0xc8a0ff] }
  ]);
  mon({ family: 'Slagmaw', plan: 'quad', len: 3.0, girth: 1.1, leg: 0.7, legR: 0.28, neck: 0.4, neckAngle: 0.05, head: 1.2, snout: 1.1, tail: 1.6, tailR: 0.4, back: 'crystals', tailTip: 'club', bigLegs: true, walk: 1.2, run: 6, attacks: ['breath', 'breath', 'stomp', 'sweep', 'quake', 'bite'], diet: 'Ore and minerals', blurb: 'A living furnace. It chews rock, swallows magma and breathes it back out in rivers.' }, [
    { name: 'Slagmaw', biome: 'emberfault', size: 3.2, rank: 3, hp: 3400, element: 'fire', weak: 'frost', colors: [0x2a2626, 0x4a3e3a, 0x3a2a26, 0x1a1414, 0xff7a20], glowI: 3.2 },
    { name: 'Saltmaw', biome: 'saltglare', size: 3.0, rank: 2, hp: 2600, element: 'none', weak: 'venom', colors: [0xc8bcb0, 0xf0ece8, 0xa09080, 0xffffff, 0xffe0f0] }
  ]);
  mon({ family: 'Glarebeak', plan: 'flyer', nest: true, len: 1.6, girth: 0.6, leg: 1.4, head: 0.7, snout: 1.2, wingSpan: 3.8, feathers: true, horns: 'crown', walk: 1.6, run: 8, flies: true, attacks: ['bite', 'dive', 'dive', 'breath', 'stomp'], diet: 'Burrowers and serpents', blurb: 'A huge stilt-legged raptor-bird. It flares its wings to blind you with reflected glare, then strikes.' }, [
    { name: 'Glarebeak', biome: 'saltglare', size: 3.2, rank: 3, hp: 2600, element: 'shock', weak: 'venom', colors: [0xf0e8e0, 0xffffff, 0xf0a0b0, 0xf0c060, 0xffe0f0] },
    { name: 'Gravewing', biome: 'ossuary', size: 3.4, rank: 3, hp: 2900, element: 'venom', weak: 'fire', colors: [0x2a2420, 0xd8ccb0, 0xe8e0d0, 0xe8d090], horns: 'blade' }
  ]);
  mon({ family: 'Crustgrave', plan: 'hexa', len: 2.6, girth: 1.4, leg: 1.2, legR: 0.12, head: 0.9, claws: true, antennae: false, shellSheen: true, rough: 0.3, metal: 0.2, back: 'crystals', walk: 1.4, run: 6, attacks: ['sweep', 'stomp', 'spit', 'charge', 'quake'], diet: 'Salt crust and the things in it', blurb: 'A crab the size of a hill that wears a crystal pillar as a shell. When it stands up the whole flat moves.' }, [
    { name: 'Crustgrave', biome: 'saltglare', size: 3.0, rank: 4, hp: 4000, element: 'none', weak: 'shock', colors: [0xe08a6a, 0xf8e0d0, 0xf0d8d8, 0xffffff, 0xffe0f0] },
    { name: 'Mudgrave', biome: 'mirelight', size: 2.8, rank: 3, hp: 3200, element: 'venom', weak: 'fire', colors: [0x4a5a3a, 0x9a9a7a, 0x6a7a3a, 0xc0b090, 0x9aff6a] }
  ]);
  mon({ family: 'Ossuarch', plan: 'biped', len: 2.2, girth: 0.7, leg: 1.6, legR: 0.18, head: 1.0, neck: 0.6, tail: 2.2, arm: 1.3, horns: 'blade', back: 'spikes', tailTip: 'blade', pattern: 'bands', walk: 2, run: 9, attacks: ['bite', 'sweep', 'charge', 'stomp', 'roar', 'quills'], diet: 'Bone marrow', blurb: 'It wears the bones of older monsters as armour and adds to the collection after every fight.' }, [
    { name: 'Ossuarch', biome: 'ossuary', size: 3.0, rank: 4, hp: 4000, element: 'none', weak: 'shock', colors: [0x4a3a2a, 0x8a7a5a, 0xd8cfb8, 0xf0e8d8] }
  ]);
  mon({ family: 'Prismhorn', plan: 'quad', len: 2.4, girth: 0.75, leg: 1.2, legR: 0.18, neck: 0.8, neckAngle: 0.45, head: 0.9, tail: 1.4, tailR: 0.25, horns: 'nose', back: 'crystals', decoScale: 1.4, walk: 1.8, run: 10, attacks: ['breath', 'charge', 'stomp', 'sweep'], diet: 'Light, apparently', blurb: 'Crystals grow along its spine and focus sunlight into a beam it can sweep across the ground.' }, [
    { name: 'Prismhorn', biome: 'driftstone', size: 3.0, rank: 3, hp: 2900, element: 'shock', weak: 'venom', colors: [0x5a4a6a, 0xd0c8e8, 0x8a6ad0, 0xe0d0ff, 0xc8a0ff] },
    { name: 'Glassback Prismhorn', biome: 'glasswood', size: 3.1, rank: 4, hp: 3500, element: 'shock', weak: 'fire', colors: [0x2a3a3a, 0xa0c0b8, 0x3a6a6a, 0x9af8ff, 0x7af0ff], apex: true }
  ]);
  mon({ family: 'Bogmaw', plan: 'quad', len: 3.4, girth: 0.9, leg: 0.5, legR: 0.24, neck: 0.4, neckAngle: 0.0, head: 1.4, snout: 1.9, tail: 3.4, tailR: 0.45, back: 'plates', claws: true, water: true, bigLegs: true, swing: 0.7, walk: 1.4, run: 8, attacks: ['bite', 'bite', 'sweep', 'spit', 'charge'], diet: 'Plodmaws, mostly', blurb: 'The fen\'s apex ambusher. It drags prey under and rolls. Its spit blisters armour.' }, [
    { name: 'Bogmaw', biome: 'mirelight', size: 3.0, rank: 3, hp: 3300, element: 'venom', weak: 'fire', colors: [0x2a3a24, 0x8a8a5a, 0x1a2414, 0x5a6a3a, 0x9aff6a], pattern: 'mottle' }
  ]);
  /* the Vharkhal lives in vharkhal.js (its own rig); it is listed here for the guide and contracts */
  fam({ family: 'Vharkhal', plan: 'special', role: 'monster', temper: 'aggressive', herd: [1, 1], id: 'vharkhal', name: 'Vharkhal', biome: 'steppe', rank: 3, hp: 2600, element: 'shock', weak: 'frost', colors: [0x2e2834, 0x6e5c4c, 0x6a4a30, 0xd6cbb0, 0xff5a3a], diet: 'Anything that runs', drops: ['plate', 'crest', 'membrane', 'spur', 'gland'], attacks: ['bite', 'sweep', 'slam', 'charge', 'storm'], blurb: 'The plated wyvern of the steppe. Walks on its wing-arms, calls lightning in a TEMPEST, and remembers every wound.' }, [{}]);


  /* ================================================================ BIOSPHERE: species that fill the ecological roles
     All names, looks and habits are original. noRegion: these stay where they evolved (no regional copies).
     Ecology flags read by ecosystem.js:
       lightningRod  (herd) dorsal spines draw strikes in a TEMPEST; the lead animal grounds them away from the herd
       ring          (herd) adults form a defensive ring, juveniles inside
       rider         (flock) perches on living animals of that family and grooms them
       pairNest      (flock) a bonded pair tends chicks at a nest
       hiveRaid      (herd) troop raids hives; pollinators scatter
       alpha         first member is a bigger alpha the troop follows
       camo / mimic  freezes instead of fleeing (crabs with gardens on their backs, flower lizards)
       decoy         zig-zags and doubles back when fleeing
       rattle        rattles its quills as a warning before bolting
       matriarch     (drift) first member is a huge beacon the bloom gathers around
       ambush        (school) lunges at waders
       migrate       (swarm) streams across the land in one direction before storms
       parasite      (swarm) gathers on large animals
       energy        feeds on Driftstone light; preyOn: family a predator specialises in
       blight        invasive carrier of the FRENZY contagion
       season        BLOOM | WANE | TEMPEST: when it is out and about (others: all year) */
  function eco(base, variants) { base.noRegion = true; fam(base, variants); }
  eco({ family: 'Galvank', plan: 'quad', role: 'herd', temper: 'territorial', defend: true, herd: [4, 7], len: 2.4, girth: 0.82, leg: 0.95, legR: 0.17, neck: 0.55, neckAngle: 0.3, head: 0.85, snout: 0.85, tail: 0.7, tailR: 0.2, back: 'spikes', decoScale: 1.25, horns: 'forward', pattern: 'bands', hp: 180, dmg: 14, walk: 1.3, run: 8, lightningRod: true, ring: true, season: 'TEMPEST', symbionts: ['Pickwren'], diet: 'Coarse grass and storm-wet lichen', drops: ['hide', 'bone', 'scale'], blurb: 'A plated storm-grazer. The iron-rich spines along its back draw lightning; in a TEMPEST the herd bull walks to high ground and takes the strikes so the calves do not.' }, [
    { name: 'Galvank', biome: 'steppe', size: 1.5, colors: [0x55504a, 0x9a8e7e, 0x7a4a2a, 0xcfc2a4, 0xa8c8ff] },
    { name: 'Slatebrow Galvank', biome: 'rimefang', size: 1.6, colors: [0x5e646c, 0xb0b4b8, 0x4a3a30, 0xd8d0c0, 0xa8c8ff] }
  ]);
  eco({ family: 'Pickwren', plan: 'flyer', role: 'flock', temper: 'docile', herd: [3, 5], len: 0.28, girth: 0.1, leg: 0.12, head: 0.15, wingSpan: 0.45, feathers: true, hp: 3, walk: 0.5, run: 3, flies: true, small: true, alt: [3, 10], rider: 'Galvank', symbionts: ['Galvank'], diet: 'Ticks and biting flies groomed from Galvank hide', drops: ['feather'], blurb: 'Small drab birds that ride Galvank herds, picking ticks from between the plates. Their alarm chatter is the herd\'s early warning.' }, [
    { name: 'Pickwren', biome: ['steppe', 'rimefang'], size: 1, colors: [0x7a5e3a, 0xe0d4b8, 0x3a2a1a, 0xd09030] }
  ]);
  eco({ family: 'Hearthbill', plan: 'flyer', role: 'flock', temper: 'skittish', herd: [3, 5], len: 0.55, girth: 0.18, leg: 0.3, head: 0.24, snout: 1.4, wingSpan: 1.0, feathers: true, hp: 6, walk: 0.8, run: 4, flies: true, small: true, alt: [4, 14], pairNest: true, season: 'BLOOM', diet: 'Fruit and beetles; the pair feeds its chicks in turns', drops: ['feather'], blurb: 'Long-billed birds that pair for life and nest in the crowns of flat-topped trees. One always stays with the chicks.' }, [
    { name: 'Hearthbill', biome: ['steppe', 'glasswood'], size: 1, colors: [0x3a3632, 0xe0d8c8, 0xb8402a, 0xd8a030] }
  ]);
  eco({ family: 'Crestmonk', plan: 'quad', role: 'herd', temper: 'territorial', herd: [4, 7], len: 0.9, girth: 0.3, leg: 0.6, frontLeg: 0.75, legR: 0.07, neck: 0.3, neckAngle: 0.7, head: 0.5, snout: 0.5, tail: 1.1, tailR: 0.12, tailUp: 0.6, back: 'fur', ears: 1.2, hp: 30, dmg: 5, walk: 1.6, run: 9, hiveRaid: true, alpha: true, diet: 'Comb honey, grubs, fruit', drops: ['hide', 'fang'], blurb: 'Crested tree-primates that raid wild hives as a troop. The alpha tears the comb open; the rest take the stings and the honey.' }, [
    { name: 'Crestmonk', biome: 'glasswood', size: 1, colors: [0x5a4030, 0x9a8466, 0xa8482a, 0xe0c8a0] },
    { name: 'Russet Crestmonk', biome: 'rustbloom', size: 1, colors: [0x6e4428, 0xb89870, 0xc0602a, 0xe8d0a8] }
  ]);
  eco({ family: 'Hollowshell', plan: 'hexa', role: 'herd', temper: 'docile', herd: [1, 3], len: 1.2, girth: 0.8, leg: 0.5, legR: 0.07, head: 0.45, claws: true, antennae: false, back: 'moss', trees: true, rough: 0.6, camo: true, hp: 60, walk: 0.6, run: 2.5, diet: 'Silt, algae, fallen fruit', drops: ['shell'], blurb: 'Crabs that grow a living garden of moss and saplings on their backs. When something big comes, they stop moving and become a hummock.' }, [
    { name: 'Hollowshell', biome: ['mirelight', 'glasswood'], size: 1.2, colors: [0x4a4a32, 0x8a8668, 0x5a6a2a, 0xb8a888] }
  ]);
  eco({ family: 'Lurkgill', plan: 'fish', role: 'school', temper: 'aggressive', herd: [1, 2], len: 1.4, girth: 0.3, hp: 30, dmg: 8, walk: 0.6, run: 6, water: true, ambush: true, diet: 'Fish, frogs, careless waders', drops: ['scale', 'fang'], blurb: 'A mottled river ambusher that lies on the bottom like a log and lunges at anything that wades in.' }, [
    { name: 'Lurkgill', biome: ['steppe', 'mirelight', 'glasswood'], size: 1.3, colors: [0x4a4a38, 0x9a9878, 0x2a2a1e, 0xd8d0b8] }
  ]);
  eco({ family: 'Ribboneel', plan: 'fish', role: 'school', temper: 'aggressive', herd: [8, 12], len: 1.1, girth: 0.07, hp: 4, dmg: 3, walk: 1.6, run: 6, water: true, small: true, ambush: true, diet: 'Small fish, in packs', drops: ['scale'], blurb: 'Thin eel-fish that hunt in writhing packs and strip a fish to the bone in seconds.' }, [
    { name: 'Ribboneel', biome: ['mirelight', 'rustbloom'], size: 1, colors: [0x3a3a30, 0x8a8a70, 0x6a5a2a, 0xd8d0b8] }
  ]);
  eco({ family: 'Bloomgeck', plan: 'quad', role: 'solo', temper: 'territorial', herd: [1, 2], len: 0.6, girth: 0.16, leg: 0.22, legR: 0.04, neck: 0.15, neckAngle: 0.2, head: 0.3, snout: 0.8, tail: 0.8, tailR: 0.1, back: 'sail', mimic: true, hp: 8, dmg: 3, walk: 0.8, run: 6, small: true, diet: 'Pollinators fooled by its frill', drops: ['hide'], blurb: 'A lizard whose folded frill is the colour and shape of a flower. It holds perfectly still until a pollinator lands on it.' }, [
    { name: 'Bloomgeck', biome: ['glasswood', 'mirelight', 'driftstone'], size: 1, colors: [0x5a6a3a, 0xc8c098, 0xd87890, 0xe8d8c8] }
  ]);
  eco({ family: 'Feintail', plan: 'quad', role: 'herd', temper: 'skittish', herd: [2, 4], len: 0.7, girth: 0.16, leg: 0.3, legR: 0.04, neck: 0.2, neckAngle: 0.3, head: 0.3, snout: 0.9, tail: 1.0, tailR: 0.1, decoy: true, hp: 6, walk: 1.2, run: 10, small: true, diet: 'Beetles and dew', drops: ['hide'], blurb: 'Sand lizards that run in zig-zags and double back over their own prints, leaving a trail that goes nowhere.' }, [
    { name: 'Feintail', biome: ['saltglare', 'ossuary'], size: 1, colors: [0xc8b8a0, 0xf0e8d8, 0x8a6a4a, 0xe8e0d0] }
  ]);
  eco({ family: 'Glimmergecko', plan: 'quad', role: 'herd', temper: 'skittish', active: 'night', herd: [3, 6], len: 0.5, girth: 0.13, leg: 0.2, legR: 0.03, neck: 0.12, neckAngle: 0.2, head: 0.26, snout: 0.8, tail: 0.6, tailR: 0.08, pattern: 'spots', eyeGlow: true, nightGlow: true, hp: 4, walk: 0.9, run: 7, small: true, diet: 'Cave moths', drops: ['hide'], blurb: 'Little cave geckos with glowing freckles. Colonies light the canyon overhangs at night.' }, [
    { name: 'Glimmergecko', biome: ['rustbloom', 'emberfault'], size: 1, colors: [0x5a4a3a, 0xb8a080, 0xf0c060, 0xe8d8c0, 0xf0c060] }
  ]);
  eco({ family: 'Ventkrill', plan: 'hexa', role: 'herd', temper: 'docile', herd: [4, 8], len: 0.45, girth: 0.18, leg: 0.25, legR: 0.03, head: 0.2, antennae: true, shellSheen: true, glowI: 2.5, hp: 3, walk: 0.7, run: 3, small: true, diet: 'Mineral film around hot vents', drops: ['shell'], blurb: 'Pale shrimp-like crawlers that farm the mineral film around steam vents and glow when the vent breathes.' }, [
    { name: 'Ventkrill', biome: 'emberfault', size: 1, colors: [0xd8c8b8, 0xf0e4d8, 0xd08a60, 0xf0e0d0, 0xff9a50] }
  ]);
  eco({ family: 'Rattlequill', plan: 'quad', role: 'herd', temper: 'skittish', herd: [3, 6], len: 1.1, girth: 0.42, leg: 0.45, legR: 0.08, neck: 0.2, neckAngle: 0.2, head: 0.45, snout: 0.7, tail: 0.3, tailR: 0.15, back: 'spikes', decoScale: 1.7, rattle: true, hp: 35, walk: 1.0, run: 6, diet: 'Bark, lichen, frozen berries', drops: ['hide', 'quill'], blurb: 'Stocky browsers covered in hollow quills. They rattle them like dry reeds as a warning, then bolt.' }, [
    { name: 'Rattlequill', biome: ['rimefang', 'rustbloom'], size: 1, colors: [0x6a5a4a, 0xb8a890, 0x3a2e24, 0xd8ccb8] }
  ]);
  eco({ family: 'Arcstag', plan: 'quad', role: 'herd', temper: 'territorial', herd: [3, 6], len: 1.9, girth: 0.48, leg: 1.1, legR: 0.09, neck: 0.8, neckAngle: 0.8, head: 0.6, horns: 'antler', element: 'shock', hp: 80, dmg: 12, walk: 1.6, run: 11, diet: 'Lichen and mineral licks', drops: ['hide', 'bone', 'horn'], blurb: 'Grey deer whose antler tips build a static charge. Bucks spar with crackling shoves; a cornered one will discharge into you.' }, [
    { name: 'Arcstag', biome: ['rimefang', 'driftstone'], size: 1.1, colors: [0x7a7470, 0xd0c8c0, 0x4a4440, 0xd8d0c0, 0xb8a8ff] }
  ]);
  eco({ family: 'Rimeape', plan: 'quad', role: 'herd', temper: 'territorial', herd: [4, 7], len: 1.2, girth: 0.5, leg: 0.6, frontLeg: 0.95, legR: 0.12, neck: 0.25, neckAngle: 0.5, head: 0.55, snout: 0.45, tail: 0.15, tailR: 0.1, back: 'fur', furLen: 0.12, claws: true, alpha: true, hp: 70, dmg: 10, walk: 1.4, run: 8, diet: 'Roots, eggs, bark under the snow', drops: ['hide', 'fang'], blurb: 'Shaggy cliff-apes that live in troops under a silver-backed alpha. They hoot to warn of predators and throw snow when annoyed.' }, [
    { name: 'Rimeape', biome: 'rimefang', size: 1.1, colors: [0x8a8478, 0xd8d4cc, 0x4a443c, 0x2a2622] }
  ]);
  eco({ family: 'Cloakspinner', plan: 'hexa', role: 'solo', temper: 'territorial', herd: [1, 1], len: 1.2, girth: 0.6, leg: 1.2, legR: 0.05, bodyY: 0.9, head: 0.45, back: 'fur', antennae: false, prey: true, hp: 50, dmg: 9, walk: 1.0, run: 6, diet: 'Snow hoppers, birds', drops: ['shell', 'silk'], blurb: 'A spider wrapped in a cloak of its own felted silk against the cold. It builds no web; it waits under the snow crust.' }, [
    { name: 'Cloakspinner', biome: 'rimefang', size: 1.1, colors: [0x8a8070, 0xd0c8b8, 0x3a342c, 0xe0d8c8] }
  ]);
  eco({ family: 'Gnawmite', plan: 'insect', role: 'swarm', temper: 'skittish', herd: [5, 9], len: 0.08, wingSpan: 0.1, hp: 1, walk: 1, run: 3, small: true, flap: 1.6, parasite: true, active: 'any', diet: 'Blood of large grazers', drops: [], blurb: 'Biting mites that swarm around large animals. Where Pickwrens are, Gnawmites are fewer.' }, [
    { name: 'Gnawmite', biome: ['steppe', 'mirelight', 'rimefang', 'rustbloom'], size: 0.8, colors: [0x4a3a2a, 0x1a1a1a, 0x6a2a1a, 0xffffff] }
  ]);
  eco({ family: 'Nectarwisp', plan: 'insect', role: 'swarm', temper: 'skittish', herd: [6, 10], len: 0.1, wingSpan: 0.14, hp: 1, walk: 1, run: 3, small: true, flap: 1.4, pollinator: true, season: 'BLOOM', active: 'day', diet: 'Nectar; carries pollen between blooms', drops: [], blurb: 'Fuzzy pollinators that only come out in BLOOM. Without them the steppe would not flower.' }, [
    { name: 'Nectarwisp', biome: ['steppe', 'glasswood', 'mirelight'], size: 1.1, colors: [0xd0a030, 0x2a2018, 0x5a3a18, 0xffffff] }
  ]);
  eco({ family: 'Galeskipper', plan: 'insect', role: 'swarm', temper: 'skittish', herd: [12, 18], len: 0.14, wingSpan: 0.2, hp: 1, walk: 2, run: 4, small: true, flap: 1.1, migrate: true, season: 'WANE', active: 'any', diet: 'Nothing on the wing; they feed after the storm', drops: [], blurb: 'Rust-winged skippers that pour across the land in streams just before a TEMPEST. Old hunters read them like a barometer.' }, [
    { name: 'Galeskipper', biome: ['steppe', 'rustbloom', 'saltglare', 'ossuary'], size: 1.2, colors: [0xb0602a, 0x2a1e14, 0x3a2414, 0xffffff] }
  ]);
  eco({ family: 'Wardling', plan: 'hexa', role: 'herd', temper: 'territorial', herd: [2, 4], len: 1.0, girth: 0.55, leg: 0.6, legR: 0.06, head: 0.35, back: 'crystals', shellSheen: true, eyeGlow: true, glowI: 2.4, energy: true, hp: 60, dmg: 10, element: 'shock', walk: 0.9, run: 5, diet: 'Light leaking from the Driftstone ruins', drops: ['shell', 'shard'], blurb: 'Crystal-backed crawlers that feed on the energy seeping from the ruins and guard the seams they feed on.' }, [
    { name: 'Wardling', biome: 'driftstone', size: 1.1, colors: [0x5a5466, 0xb8b0c8, 0x6a5a8a, 0xe0d8f0, 0xc8a0ff] }
  ]);
  eco({ family: 'Shardjack', plan: 'biped', role: 'pack', temper: 'aggressive', herd: [2, 3], len: 1.5, girth: 0.36, leg: 1.0, legR: 0.09, head: 0.6, snout: 1.1, neck: 0.4, tail: 1.5, arm: 0.5, claws: true, pattern: 'stripes', preyOn: 'Wardling', hp: 55, dmg: 9, walk: 2.2, run: 11, prey: true, diet: 'Wardlings: it cracks their crystal backs', drops: ['hide', 'fang'], blurb: 'A lean striped hunter with a crushing beak-snout, specialised in cracking Wardling crystal. Where it is gone, Wardlings overrun the ruins.' }, [
    { name: 'Shardjack', biome: 'driftstone', size: 1, colors: [0x6a6058, 0xc8bcac, 0x3a302a, 0xe0d8c8] }
  ]);
  eco({ family: 'Blightcrawler', plan: 'hexa', role: 'pack', temper: 'aggressive', herd: [2, 4], len: 1.3, girth: 0.5, leg: 0.8, legR: 0.06, head: 0.5, antennae: true, claws: true, rough: 0.7, blight: true, hp: 45, dmg: 8, element: 'venom', walk: 1.4, run: 8, prey: true, diet: 'Anything; its bite carries the FRENZY', drops: ['shell', 'gland'], blurb: 'An eyeless invader that came up through the ruins. Its bite spreads the FRENZY: infected creatures hit harder and glow faintly until they are put down.' }, [
    { name: 'Blightcrawler', biome: ['driftstone', 'ossuary'], size: 1, colors: [0x3a3430, 0x6a5a50, 0x8a9a5a, 0xc0b8a0, 0x9aff6a] }
  ]);
  /* new huntable monsters */
  mon({ family: 'Sulvarre', plan: 'biped', noRegion: true, len: 2.4, girth: 0.8, leg: 1.3, legR: 0.22, head: 1.1, neck: 0.6, tail: 2.4, arm: 0.6, horns: 'crown', back: 'sail', glowSail: true, geyser: true, walk: 1.8, run: 8, attacks: ['breath', 'quake', 'quake', 'stomp', 'bite', 'roar'], diet: 'Sulphur bacteria mats and the grazers on them', blurb: 'A geyser wyvern. Gas bladders along its sail fill from the vents; it stamps to burst scalding steam from the ground around it.' }, [
    { name: 'Sulvarre', biome: 'emberfault', size: 3.0, rank: 3, hp: 3200, element: 'fire', weak: 'frost', colors: [0x4a3e34, 0x8a7a64, 0xb06a2a, 0xd8ccb0, 0xffa040], pattern: 'bands' }
  ]);
  mon({ family: 'Arcmandrel', plan: 'quad', noRegion: true, len: 1.9, girth: 0.85, leg: 0.9, frontLeg: 1.5, legR: 0.24, neck: 0.3, neckAngle: 0.35, head: 0.9, snout: 0.5, tail: 0.6, tailR: 0.15, back: 'crystals', mane: true, claws: true, bigLegs: true, eyeGlow: true, walk: 2, run: 10, attacks: ['pounce', 'stomp', 'breath', 'charge', 'roar'], diet: 'Fruit, Wardlings, and charge from the ruins', blurb: 'A great knuckle-walking primate that rubs Driftstone crystal into its fur until it crackles. It fights with thrown sparks and two-fisted slams.' }, [
    { name: 'Arcmandrel', biome: 'driftstone', size: 2.8, rank: 3, hp: 2900, element: 'shock', weak: 'venom', colors: [0x4a4038, 0x9a8a78, 0x5a4a3a, 0xd0c8b8, 0xb8a0ff] }
  ]);
  mon({ family: 'Malletjaw', plan: 'quad', noRegion: true, len: 2.6, girth: 0.9, leg: 0.8, legR: 0.24, neck: 0.5, neckAngle: 0.1, head: 1.7, snout: 0.45, tail: 1.2, tailR: 0.3, horns: 'crown', back: 'plates', bigLegs: true, ambush: true, walk: 1.4, run: 9, attacks: ['charge', 'charge', 'stomp', 'bite', 'sweep'], diet: 'Anything that walks under its ledge', blurb: 'A hammer-headed ambusher of the canyon overhangs. It lies still in the shade and rams anything that passes; the crack echoes down the gorge.' }, [
    { name: 'Malletjaw', biome: 'rustbloom', size: 2.9, rank: 2, hp: 2500, element: 'none', weak: 'shock', colors: [0x6a5444, 0xa89070, 0x3a2a20, 0xd8c8a8] }
  ]);
  /* existing monsters take on their ecological roles (ids unchanged, so saves still match) */
  (function () {
    var RT = {
      gorrhant: { scent: true, furLen: 0.11, diet: 'Roots, grass, and carrion it smells from far off', blurb: 'A shaggy tusked brute that hunts by scent. It follows a trail for kilometres, digs up carcasses and drives off anything smaller. It does not hunt you; it simply decides you are in the way.' },
      thrumbask: { igniter: true, tailTip: 'fan', glowFan: true, element: 'fire', weak: 'frost', diet: 'Large grazers flushed out of burning grass', blurb: 'The grassland brute wyvern. It fans a display plume on its tail and sparks the oily fluid it secretes, setting the dry grass alight to drive herds into its jaws.' },
      'silkfang-matriarch': { storesPrey: true, blurb: 'A canopy weaver whose webs span whole glades. Her bite paralyses; she wraps what she catches and hangs it for later.' },
      bogmaw: { mudGauntlet: true, diet: 'Plodmaws and fish', blurb: 'An amphibian brute that packs wet mineral mud onto its forelimbs as gauntlets. The mud dries and cracks on land, so it always returns to the water.' },
      dunemaw: { pitTrap: true, diet: 'Whatever falls into its pits', blurb: 'A sand-drilling leviathan. It collapses the ground into funnel pits and waits beneath. When it surfaces, scavenger packs dart in to bite its soft belly.' },
      brinewyrm: { pitTrap: true, blurb: 'A salt-flat driller that leaves collapsing pits across the glare. Hollowhounds follow it to bite its belly when it surfaces.' },
      skyreaver: { tempestOnly: true, blurb: 'A storm apex flyer that is only seen in a TEMPEST. It rides the front and strikes out of the rain; when the sky clears, it is gone.' },
      venomere: { foam: true, diet: 'Fish shoals herded in its foam', blurb: 'A river leviathan that secretes a thick foam to trap fish and blind attackers. The foam blisters skin.' },
      mudgrave: { flood: true, season: 'BLOOM', blurb: 'The flood-season apex of the fen. When the water rises it wades out of the deep pools and crushes anything in its path with sheer mass.' },
      slagmaw: { fortress: true, blurb: 'An armoured fortress wyvern. Its back is a rampart of fused rock and it focuses its furnace into a heat beam it sweeps across the ground.' },
      glarebeak: { feign: true, element: 'venom', weak: 'fire', blurb: 'A trickster with a mirror crest that flashes to dazzle. Wounded, it falls and feigns death, then springs up spitting paralytic venom.' },
      frostmantle: { coolant: true, cliffs: true, blurb: 'The frost apex of the heights. It clings to cliff faces and vents freezing coolant from its shoulder sacs; it fights like a brawler and never backs off.' },
      hailwing: { glider: true, blurb: 'A gliding membrane wyvern that rides the blizzard updrafts and dives out of the white.' }
    };
    Object.keys(RT).forEach(function (id) { var s = BYID[id]; if (!s) return; Object.keys(RT[id]).forEach(function (k) { s[k] = RT[id][k]; }); });
    SPECIES.forEach(function (s) { if (s.family === 'Veilwing') s.matriarch = true; if (s.family === 'Loamhorn' || s.family === 'Strandneck' || s.family === 'Plodmaw') s.ring = true; if (s.family === 'Carrion Kite') s.season = s.season || null; });
  })();

  /* ================================================================ regional variants
     Every family adapts to the lands it can live in: same body plan and habits, its own name, palette, ornaments
     and (for monsters) element. Hand-written species above always win; this fills the rest of the map.
     Variants are flagged `regional` so the ecosystem seeds them a little more sparsely. */
  (function () {
    var ADJ = { steppe: 'Amber', glasswood: 'Glade', rimefang: 'Rime', rustbloom: 'Copper', emberfault: 'Cinder', saltglare: 'Salt', ossuary: 'Bone', driftstone: 'Dusk', mirelight: 'Fen' };
    var MADJ = { steppe: 'Sunscar', glasswood: 'Glassveil', rimefang: 'Frostbound', rustbloom: 'Rustcrest', emberfault: 'Emberborn', saltglare: 'Saltwhite', ossuary: 'Gravebone', driftstone: 'Duskspire', mirelight: 'Mirelit' };
    var TINT = { steppe: [0xb08040, 0.25], glasswood: [0x3a6a5a, 0.35], rimefang: [0xe8eef4, 0.55], rustbloom: [0xb0552e, 0.4], emberfault: [0x2a2426, 0.55], saltglare: [0xf0e8e0, 0.5], ossuary: [0xd8ccb0, 0.45], driftstone: [0x6a5a8a, 0.4], mirelight: [0x3a4a2a, 0.4] };
    var GLOW = { glasswood: 0x7af0ff, emberfault: 0xff7a30, driftstone: 0xc8a0ff, mirelight: 0x9aff6a };
    var MEL = { emberfault: 'fire', rimefang: 'frost', driftstone: 'shock', mirelight: 'venom', glasswood: 'shock', saltglare: 'none', ossuary: 'venom' };
    var WEAK = { fire: 'frost', frost: 'fire', shock: 'venom', venom: 'fire' };
    var WET = { steppe: 1, glasswood: 1, rustbloom: 1, mirelight: 1, driftstone: 1 };   // lands with rivers and pools
    var BIO = DW.BIOMES.map(function (b) { return b.id; });
    function mix(c, t, k) { var a = new THREE.Color(c), b = new THREE.Color(t); return a.lerp(b, k).getHex(); }
    function rng(seed) { var x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); }
    var fams = {}; SPECIES.slice().forEach(function (sp) { if (sp.plan === 'special' || sp.role === 'titan' || sp.noRegion) return; (fams[sp.family] = fams[sp.family] || []).push(sp); });
    var names = {}; SPECIES.forEach(function (sp) { names[sp.name] = 1; });
    var made = 0, seed = 1;
    Object.keys(fams).forEach(function (f) {
      var list = fams[f], base = list[0], have = {};
      list.forEach(function (sp) { sp.biomes.forEach(function (b) { have[b] = 1; }); });
      var isMon = base.role === 'monster';
      var want = BIO.filter(function (id, bi) { if (have[bi]) return false; if (base.role === 'school' || base.water) return !!WET[id]; return true; });
      if (isMon) want = want.filter(function (id, k) { return rng(f.length * 13 + k) < 0.38; }).slice(0, 2);   // monsters: one or two new territories each
      want.forEach(function (id) {
        var bi = BIO.indexOf(id), src = list[(seed++) % list.length], v = {}, r = rng(seed * 7.1);
        Object.keys(src).forEach(function (k) { v[k] = src[k]; });
        var nm = isMon ? MADJ[id] + ' ' + base.family : ADJ[id] + ' ' + base.family; if (names[nm]) nm = ADJ[id] + 'land ' + base.family; if (names[nm]) return;
        names[nm] = 1; v.name = nm; v.id = nm.toLowerCase().replace(/[^a-z]+/g, '-'); v.biome = id; v.biomes = [bi]; v.regional = true; v.apex = false;
        var t = TINT[id]; v.colors = (src.colors || [0x888888, 0xcccccc, 0x666666, 0xdddddd]).map(function (c, i) { return i === 4 ? c : mix(c, t[0], t[1] * (i === 1 ? 0.6 : 1)); });
        if (GLOW[id]) { v.colors[4] = GLOW[id]; if (r < 0.6) v.eyeGlow = true; }
        v.size = (src.size || 1) * (0.88 + r * 0.28);
        if (id === 'rimefang' && (src.plan === 'quad' || src.plan === 'biped') && !src.back) v.back = 'fur';
        if (id === 'mirelight' && src.plan === 'quad' && r < 0.5) v.back = 'moss';
        if (id === 'driftstone' && r < 0.4 && (src.plan === 'quad' || src.plan === 'hexa')) v.back = 'crystals';
        v.pattern = ['plain', 'stripes', 'spots', 'bands', 'saddle', 'mottle'][Math.floor(rng(seed * 3.3) * 6)];
        if (isMon) {
          var el = MEL[id] || src.element; v.element = el; v.weak = WEAK[el] || src.weak; v.rank = Math.min(5, (src.rank || 2) + (r < 0.35 ? 1 : 0)); v.hp = Math.round((src.hp || 2500) * (1 + (v.rank - (src.rank || 2)) * 0.25) * (0.95 + r * 0.15));
          v.blurb = 'A ' + DW.BIOMES[bi].name + ' line of the ' + base.family + '. ' + (src.blurb || '');
        } else v.blurb = (src.blurb || '') + ' This line has adapted to ' + DW.BIOMES[bi].name + '.';
        SPECIES.push(v); BYID[v.id] = v; made++;
      });
    });
    DW.REGIONAL = made;
  })();
  /* ---------------------------------------------------------------- fantasy pass
     Turns plausible animals into beasts from another world: horn crowns, crests and frills, armour plates and spine
     ridges, bladed and clubbed tails, manes, glowing eyes and markings in the colour of their land. Apex monsters get
     the full treatment, predators most of it, grazers a lighter touch (horns, a few plated or fan-tailed lines), so
     herds still read as prey. Deterministic per species, and only fills slots a species left empty. */
  (function () {
    var GLOW = { steppe: 0xffb040, glasswood: 0x7af0ff, rimefang: 0xa8e0ff, rustbloom: 0xff7a3a, emberfault: 0xff5a1a, saltglare: 0xfff2b0, ossuary: 0xb890ff, driftstone: 0x9affd8, mirelight: 0x9aff6a };
    function h(id, k) { var x = 0; for (var i = 0; i < id.length; i++) x = (x * 31 + id.charCodeAt(i) + k * 97) | 0; x = Math.sin(x) * 43758.5453; return x - Math.floor(x); }
    function pick(id, k, a) { return a[Math.floor(h(id, k) * a.length) % a.length]; }
    var body = { quad: 1, biped: 1, serpent: 1, hexa: 1 };
    SPECIES.forEach(function (sp) {
      var role = sp.role;
      if (!body[sp.plan] || sp.trees || sp.fantasy === false || role === 'titan' || (sp.size || 1) < 0.45) return;
      var id = sp.id, apex = role === 'monster', pred = role === 'pack' || role === 'solo';
      var glow = GLOW[sp.biome] || 0xffb040;
      sp.colors = (sp.colors || []).slice(); if (sp.colors[4] == null) sp.colors[4] = glow;
      if (apex) {
        if (!sp.horns && sp.plan !== 'hexa') sp.horns = pick(id, 1, ['crown', 'blade', 'curl', 'forward', 'frill', 'crown']);
        if (!sp.back) { sp.back = pick(id, 2, ['spikes', 'plates', 'crystals', 'sail', 'spikes']); if (sp.back === 'sail' || sp.back === 'crystals') sp.glowSail = true; }
        if (sp.back === 'fur' && !sp.mane && sp.plan === 'quad') { sp.mane = true; sp.glowMane = h(id, 3) > 0.5; }
        if (!sp.tailTip && sp.plan !== 'serpent' && sp.plan !== 'hexa') sp.tailTip = pick(id, 4, ['blade', 'club', 'spikes', 'blade']);
        if (sp.plan === 'serpent') sp.glowBands = true;
        if (sp.plan === 'quad' && !sp.bigLegs) sp.claws = true;
        if (h(id, 14) < 0.7) sp.eyeGlow = true;
        if (!sp.pattern || sp.pattern === 'plain') sp.pattern = pick(id, 5, ['bands', 'stripes', 'mottle']);
        if (!sp.wings && (sp.plan === 'quad' || sp.plan === 'biped') && role === 'monster' && h(id, 6) < 0.22) { sp.wings = true; sp.wingSpan = (sp.len || 2.4) * 1.3; sp.glowWings = h(id, 7) < 0.5; }
        sp.decoScale = (sp.decoScale || Math.max(0.6, sp.girth || 0.7)) * 1.25;
      } else if (pred) {
        if (!sp.horns && sp.plan !== 'hexa' && h(id, 1) < 0.65) sp.horns = pick(id, 8, ['crown', 'blade', 'frill', 'forward']);
        if (!sp.back && h(id, 2) < 0.55) sp.back = pick(id, 9, ['spikes', 'plates']);
        if (!sp.tailTip && sp.plan !== 'serpent' && sp.plan !== 'hexa' && h(id, 4) < 0.45) sp.tailTip = pick(id, 10, ['blade', 'spikes']);
        if (h(id, 11) < 0.5) sp.eyeGlow = true;
        if (sp.plan === 'quad' && !sp.bigLegs) sp.claws = true;
      } else if (role === 'herd') {
        if (!sp.horns && sp.plan !== 'hexa' && h(id, 1) < 0.7) sp.horns = pick(id, 12, ['curl', 'antler', 'pair', 'forward', 'crown']);
        if (!sp.back && h(id, 2) < 0.3) sp.back = pick(id, 13, ['plates', 'spikes', 'moss']);
        if (!sp.tailTip && sp.plan === 'quad' && h(id, 4) < 0.2) { sp.tailTip = 'fan'; sp.glowFan = true; }
      }
    });
  })();
  DW.MONSTERS = SPECIES.filter(function (s) { return s.role === 'monster'; });
  DW.ELEMENTS = { none: { name: 'Neutral', color: '#d8d0c0' }, fire: { name: 'Fire', color: '#ff7a30' }, frost: { name: 'Frost', color: '#9ad8ff' }, shock: { name: 'Shock', color: '#c8a0ff' }, venom: { name: 'Venom', color: '#9aff6a' } };
  DW.ROLE_NAMES = { herd: 'Grazer', pack: 'Predator', solo: 'Territorial', flock: 'Flyer', swarm: 'Insect', school: 'Fish', drift: 'Drifter', titan: 'Titan', monster: 'Apex monster' };
})();
