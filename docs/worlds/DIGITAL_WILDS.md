# DIGITAL WILDS · design notes (monster-hunt world)

Genre: open-world monster hunting with a mount and a living ecosystem. Every name, creature, place and system here is original to OASIS.
Play: `worlds/digital-wilds/index.html` (from OASIS.html). Plain classic scripts, Three.js r128, no npm, works from file://.

## Core loop
Explore a land → sight and study species (Field Guide) → follow glowing tracks to a monster → fight: open wounds, break parts,
topple it → it flees to rest → finish it → carve → forge, infuse elements → take harder contracts and wake the apex monsters.

## What players said they want (research, in our own words)
Notes from reviews, design write-ups and long playthrough commentary of modern hunting/exploration games (PC Gamer, Windows Central,
Game Developer's piece on emergent AI ecosystems):
- **Tracking should matter.** When the map simply shows every monster, the hunt loses its tension. → In the Wilds monsters only appear on the
  compass/map after you have *seen* them or *studied their tracks*; contracts only mark the territory, not the animal.
- **Fights need weight, not stunlock.** → Topple and flinch thresholds grow each time (diminishing crowd control); monsters telegraph every attack.
- **Gear and elements should change how you hunt.** → Weapons can be infused (fire/frost/shock/venom); weakness is ×1.35, own element ×0.75,
  and the Field Guide reveals weaknesses only once you have studied a species.
- **A world that lives without you.** → Herds graze and stampede, packs hunt herds, scavengers circle carcasses, monsters eat prey,
  walk territories, sleep at night and fight each other (turf wars). Titans walk huge loops whatever you do.
- **Exploration rewards.** → New lands, camps (fast travel), species and research levels all pay OC once (unique keys).

## The world
- 2.8 × 2.8 km heightfield (`dw/biomes.js`), 9 biomes: Amberwind Steppe (centre), Glasswood, Rimefang Heights, Rustbloom Canyons, Emberfault
  (lava burns), Saltglare Flats, Ossuary Barrens, Driftstone Spires, Mirelight Fen. Domain-warped borders, rivers, per-biome storms
  (dust, rain, snow, ash, glare), day/night with stars and moon.
- `dw/land.js`: streamed LOD terrain chunks, GPU grass with clumping and per-biome colours, water, per-biome props with procedural surface
  detail (bark, rock, leaf colour breakup + bump that fades before it can shimmer), organic leaf crowns, height fog, camps in every biome.
- Quality tiers (OASIS settings): high / balanced / low change view distance, grass density, prop density, shadow size, active-animal radius.

## Finding the Vharkhal (hunter's chart)
The old compass bar is replaced by a topographic chart (top centre, 600 m wide, north up, contours every 8 m). It never shows the
Vharkhal directly. It shows a **search area** that grows while the trail is cold and shrinks when you read its claw-drag tracks (fresher
tracks shrink it more and give a heading), **roar bearings** (a wedge toward each roar heard; two bearings cross near it), a **last-seen**
mark, and the **nest** once found (a wounded Vharkhal flies back there). Once in sight it appears on the chart until you lose it.
Click the chart or press M for the full map.

## Help and controls
A "How to hunt" popup opens before play (pauses the game) and can be reopened any time with the **?** button (top-left) or **H**.

## Stormfang Cleaver
The hunter's sword is a modelled weapon: curved steel blade with a serrated spine, fuller, six glowing runes, a glowing edge, bronze
winged guard with a crystal, wrapped grip and pommel. Swings leave an additive light trail. Rune, edge and trail colour follow the
infused element (fire, frost, shock, venom). Hit reach is unchanged.

## Graphics layer
`os/kit/look.js` adds ambient occlusion and FXAA by quality tier. Creature skin uses a cellular scale shader with anti-aliasing fades;
the Vharkhal uses the same skin on hide, belly, plates and bone, with doubled mesh resolution.

## Creatures (`dw/creatures.js`, `dw/bestiary.js`, `dw/ecosystem.js`)
- 274 species: 135 hand-written plus regional forms generated per land (e.g. Frostbound Thrumbask, Duskspire Bogmaw) with their own
  tints, glow, territories and, for monsters, a local element and matching weakness. 56 huntable monsters including the Vharkhal.
- Hand-written families (grazers, burrowers, browsers, shell-backs, pack predators, night stalkers, flocks, fish, insects, air-drifters,
  titans and 34 ecosystem monsters + the hand-rigged Vharkhal). Add a species = add one data line.
- Bodies are procedural (8 body plans) merged into one mesh per species with smooth normals and a cellular skin/scale shader.
  Animation is all in the vertex shader (gait, wings, serpent waves, neck/jaw, broken parts collapsing). One instanced draw per species.
- Monsters: 12 attack types (bite, sweep, charge, stomp, pounce, breath, spit, quake, burrow, dive, quills, roar), elements, breakable
  head/tail/back, wounds, enrage, flee-and-sleep, tracks, prey hunting, turf wars. Apex variants wake after 3 hunts.

## Player systems (`dw/main.js`, `dw/guide.js`)
- Cleaver + Arc Caster, **Keen Sight** (hold RMB: lock on, wounds glow), **Rend Strike** (LMB on a wound).
- Status effects from elemental hits: burning (roll to put out), poison (potion clears), frostbite, shock.
- Carving: small game → hide, bone, fang, shell, scale, plume; monsters → Monster Hide, element cores, Apex Shards.
- Forge Lv 1–10 (Lv 2–6 from the Vharkhal, 7–10 from the wider ecosystem), element infusion, rest until dawn/dusk/night.
- Hunt boards at every camp (contracts with bonus OC), Field Guide (B) with live 3D portraits and research levels, Map (M) with fog of war,
  fast travel to discovered camps.

## OC (sandboxed, non-redeemable; unique keys)
`hunt-N`, `first-<species>`, `break-…`, `contract-N`, `see-<species>`, `disc-<count>`, `biome-<id>`, `camp-<id>`, `turf-first`. Daily cap 2000.

## Honest limits
It is a browser game built from procedural geometry and shaders with no downloaded art, so it will not literally match a AAA console game
built from scanned assets. The goal is a smooth, rich, readable world on a normal PC.
