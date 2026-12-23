/* BATTLE WORLD · war machines sold in the O-Store for OASIS Credits (virtual, no cash value).
   Safe to load anywhere: it only adds entries to OASIS.GOODS. Owned = OASIS.wallet.has(id).
   Buying = OASIS.wallet.spend(price, 'Fighter: ' + name, 'balemarch', id). The world's own hangar reads the same list. */
(function (O) {
  'use strict';
  O.GOODS = O.GOODS || [];
  function add(id, name, tag, price, stats, desc, moves) { O.GOODS.push({ id: 'fighter:' + id, world: 'balemarch', group: 'War machines', name: name, tag: tag, price: price, stats: stats, desc: desc, moves: moves, art: 'worlds/balemarch/art/' + id + '.jpg' }); }
  add('stormhart', 'Stormhart', 'Thunder stag', 600, { power: 5, speed: 9, armour: 4 }, 'A stag as tall as a watchtower with a storm caught in its antlers. It outruns everything on the field.', ['Chain lightning', 'Antler toss', 'Great leap', 'Thunderclap']);
  add('galefin', 'Galefin', 'Sky shark', 900, { power: 6, speed: 9, armour: 4 }, 'A jet-driven shark that swims through the air, and through the ground when it feels like it.', ['Torpedoes', 'Bite dash', 'Groundswim and breach']);
  add('loomstrider', 'Loomstrider', 'Eight-legged walker', 1200, { power: 7, speed: 6, armour: 6 }, 'Eight iron legs, two long lances of light and a snare that pins an army where it stands.', ['Twin lances', 'Leg spear', 'Pounce', 'Snare field']);
  add('cinderwing', 'Cinderwing', 'Fire dragon', 1800, { power: 8, speed: 8, armour: 5 }, 'Fly it over the line and leave a burning road behind you. The Kiln taught it nothing.', ['Fire breath', 'Talon strike', 'Free flight', 'Ember rain']);
  add('rimewing', 'Rimewing', 'Frost dragon', 2000, { power: 7, speed: 8, armour: 6 }, 'Its breath stops the Forgeborn cold, titans included. What stands still is easy to break.', ['Frost breath', 'Talon strike', 'Free flight', 'Whiteout']);
  add('irontide', 'Irontide', 'Mechanical kaiju', 3000, { power: 10, speed: 3, armour: 10 }, 'Thirty metres of ivory armour with a reactor for a heart. When its fins light up, get behind it.', ['Rocket salvo', 'Claw and tail', 'Seismic roar', 'Reactor beam']);
})(window.OASIS = window.OASIS || {});
