# DIGITAL WILDS · technical design doc

Open-world monster hunting in a living ecosystem. Every name, creature, place, system and piece of UI text is original to OASIS.
Player-facing guide: [DIGITAL_WILDS_PLAYER_GUIDE.md](DIGITAL_WILDS_PLAYER_GUIDE.md).

- Entry: `worlds/digital-wilds/index.html`, registered by `worlds/digital-wilds/world.js` (picked from `OASIS.html`).
- Tech rules: plain classic `<script>` files, Three.js r128 from `lib/three-r128/`, no npm, no modules, no build step. It has to run from
  `file://` (that is how the owner starts it). Never edit `os/` or `lib/` from world work.
- Target hardware: Intel UHD 620 laptop. Fill rate and per-pixel cost hurt most, so look features are judged per pixel.
- Visual target: `devtools/reference/owner-reference.webp` (AAA open-world hunting look, but an original game).

Status (2026-12-13): round 4 done, round 5 running. Sections marked **[being updated in round 5]** cover files another agent is
changing right now (`land.js`, `creatures.js`, `main.js`, `cine.js`, `tutorial.js`). Check them against the code.

> **Shipped vs working copy.** The owner's shipped copy (the shipped folder on the owner's PC) runs the round-4
> gameplay files with the **round-3 `land.js` + `biomes.js`**. Round 4's land work (straw ground, cover layers, leaf cards, strata)
> pushed render CPU time from about 12 ms to about 30 ms at the same draw-call count (paired A/B). The working copy
> (the owner's working folder) still has the round-4 land and biomes while round 5 works on that cost
> (`devtools/landperf/` holds `land_r3.js`, `biomes_r3.js` and the diff).

> **Round 7 (2026-12-22, cloud thread "Expand DIGITAL WILDS into a huge creature world").** Picked up the round-6 working copy
> from the owner's main PC (13 Dec). Added: torso and leg anatomy in `creatures.js` (`anatomyTorso`: withers and vertebral ridge, shoulder
> blades, hip and pin bones, chest keel, carved belly tuck and flank hollows; triceps, forearm, quadriceps and gaskin bellies,
> Achilles and flexor tendons; items flagged `anat`/`sub` fuse into the sculpt or are dropped, never drawn loose), the skin relief
> shader `ANAT_GLSL` (ribs, shoulder and stifle grooves, back gutter, leg muscle heads that swell in the stance phase via `vAnat.w`
> and `uFlexA`, tendon grooves, neck cords; uniforms `uAnatA/B/C`, `uAnatS`, `uAnatK`), the fantasy ornament pass in `bestiary.js`
> (before `DW.MONSTERS`; opt out per species with `fantasy: false`, anatomy with `anatomy: false`), `dw/universe.js` + the
> `os/universe/load.js` line (standing gate beside Lowfire Camp, live events, boons, deeds), and `uCA` 0.0012 -> 0.0003.
> Ships the round-5/6 land (landperf2 measured it no more expensive on the GPU than round 3; OPB: "go all out").

---

> **Round 8 (2026-12-22/23, same cloud thread): player and landscape.** The creatures stay as round 7 left them.
> - `land.js` real grass blades: the near card carpet is replaced (not on low tier) by tufts of 9 curved, tapered blades
>   in a 15 m disc round the hunter (`grassNear` / `blN`, count `Q.grass*0.12`, thinned by `PF.grass`, off below 0.5). Same
>   biome colour tables as the cards, 3D lit (wrap diffuse, sheen, sun through the blade), wind, parting round the hunter,
>   pressed flat by big animals, a few seed heads in the land's flower colour. The card field gets a hole (`uHole`) inside the
>   disc. `land.perfTest({near:0})` hides the blades (A/B). SwiftShader cost ~+15% render time.
> - `land.js` tree limbs (`limb()`): 10 sides x 5 rings with bark ridges, a root flare and a crook (7x2 on low tier).
>   Camp tent is a sagging twelve-rib canvas cone (`tentGeo`); the camp sign is a pennant on its pole.
> - `hunter.js` player fill: `CK.fill` (sky light x0.32, set each frame from the hemisphere light) lights the hunter and
>   the Skiprunner from the camera side so they never go black against the sun. Only materials made while `CK.fill.on`
>   is set get it, so the Vharkhal and the wild animals are unchanged. Cleaver: satin steel, five low back teeth, four small
>   runes and a thin edge line (it used to read as a blue-and-white checker strip).
> - `dw.css`: the onboarding key hints sit in a pill at bottom 118px (they crossed the hunter's legs).

> **Round 9 (2026-12-23, same cloud thread): hunter animation, real pines.**
> - `hunter.js` `GAIT` + `gaitPose(sp, phase)`: walk / jog / sprint joint curves measured from the CC0 Mesh2Motion
>   human clips (lib/motion via os/kit/motion.js, baked as 32-sample tables, no run-time dependency). Blended by speed
>   (2.4 / 5.4 / 8.6 m/s) and faded in from the old idle stance; drives thighs (corrected for pelvis lean), knees,
>   elbows, arm swing, pelvis rise / lean / roll / twist / sway. Combat, dodge, riding and gathering poses are untouched.
>   Feet are planted by moving the pelvis so the lower sole meets the ground each frame.
> - `land.js` pines: props flagged `ez` (steppe, Glasswood, Rimefang pines) are also grown by `OASIS.Kit.Forest`
>   (lib/ez-tree, MIT) at the same spots and sizes (near 35 m, mid 130 m, far 1300 m x view). The cone pines draw until
>   the forest is ready and stay as the fallback (low tier, or the kit files missing). Colliders stay DW's. ~+2 M
>   triangles in Glasswood under SwiftShader. index.html loads lib/ez-tree/ez-tree.js and os/kit/forest.js.
> - Camp tent: its own smooth canvas material (`tentGeoC`, `tentMat`) with rib seams; round 8 had commented out the
>   tent pole by accident, restored.

> **Round 10 (2026-12-23): start-up freezes.** The kit's parallel shader warm-up (stage.prepare) ran before much of DW
> existed, so ~25 shaders (weapons, creatures, forest-kit pines, the world gate, depth variants) compiled one by one on
> the frames that first drew them. `main.js` `warmWatch(c)` (installed on the first update) wraps `stage.render`: if a
> visible object holds a material with no program (`properties.get(m).currentProgram` in r128), it runs
> `stage.prepare(null)` for the scene and holds that frame instead of drawing; each material is tried at most twice;
> every frame for 2 min, then every 10th. `hunter.js` sheathes both weapons at build time so the first warm-up has them.
> SwiftShader (no KHR_parallel_shader_compile): the help card appears at ~15 s instead of ~30 s, longest frame 20 s -> 9 s.

## 1. Architecture

### 1.1 Load order (index.html)
Engine: `three.min.js`, then the post-processing examples (Copy, LuminosityHighPass, EffectComposer, RenderPass, ShaderPass, UnrealBloom).
OASIS: `os/js/core.js`, `account.js`, `wallet.js`, `world-loader.js`, `mobius.js`, `os/kit/kit.js`, `os/kit/look.js`.
World, in this order:

```
biomes.js  land.js  sculpt.js  creatures.js  bestiary.js  ecosystem.js  guide.js  hunter.js  vharkhal.js  main.js
audio.js  fx.js  tame.js  forage.js  cine.js  quests.js  progress.js  tutorial.js  universe.js
```

Then the OASIS tray (`os/shell/shell.js`, `tools.js`, `calendar.js`, `personalise.js`), multiplayer (`os/net/oasis-net.js`,
`os/net/mp.js`, `dw/mp.js`; must load after the shell) and `apps/huddle/bridge.js`.

Everything after `main.js` is an **add-on layer**. Each add-on reads `window.DWDBG` / `window.DW`, chains or wraps existing callbacks,
feature-detects the others, and never throws. Remove any add-on's `<script>` tag and the core game still runs.

### 1.2 Files and their jobs

| File | Job | Public surface |
|---|---|---|
| `biomes.js` | The shape of the world. Data and maths only, no rendering. A 2.8 km square heightfield with 9 biomes, domain-warped borders, river, mesas, lava, water level, camp and nest spots, per-biome ground/grass colours and CC0 texture choices (`tex`, `g2`), cover weights (`DW.COV`). | `DW.BIOMES`, `DW.biomeWeights(x,z,out)`, `DW.biomeAt(x,z)`, `DW.genWorld()`, `DW.height`, `DW.ground`, `DW.slope`, `DW.normal`, `DW.walkable`, `DW.findLand`, `DW.WATER`, `DW.CAMP`, `DW.NEST`, `DW.lava` |
| `land.js` **[being updated in round 5]** | Streamed LOD terrain chunks, CC0 photo splat with colour transfer and cliff triplanar, sky with day/night, stars and moon, HDR image-based lighting (golden-hour HDRI, not on low tier), water, biome props (trees, rocks, spires, acacia leaf cards), GPU grass cards and flowers, height fog with sun glow, weather and storms, ground telegraph decals, camps. | `DW.buildLand(ctx)` returns `land` (`prime`, `refreshProps`, `texInfo()`, `envInfo`); `DW.weather` (BLOOM, WANE, TEMPEST cycle; `.set()`, `.onChange`, `.onStrike`); `DW.time` (`.h`, `.label()`; 1 game hour = 1 real minute); `DW.warn` / `DW.unwarn`; `DW.collide(p,r)`; `DW.atmoPatch(mat)` / `DW.atmoPatchAll(scene)`; `DW.cc0` texture loader; `DW.camps`; `DW.QUALITY`; `DW.mat`, `DW.glowN` |
| `sculpt.js` | Turns a body plan's parts into one organic skin: signed distance fields blended with a smooth minimum, surface nets, analytic normals, baked crease AO, 2-part skinning weights. | used by `creatures.js` and the face rigs |
| `creatures.js` **[being updated in round 5]** | Procedural bodies for every species: 8 body plans (quad, biped, hexa, serpent, flyer, floater, fish, insect, plus wings on any plan), eyes with lids and blinking, horns, hooves, paws and talons, fur locks, hide folds, armour plates, ears. All animation (gait, grazing, roaring, wings, swimming, slithering, broken parts) runs in the vertex shader, so one species is one instanced draw. | `DW.Creatures.build(sp)` returns `{geo, cols, uni}`; `DW.Creatures.pool(scene, sp, max)` with `begin()` / `put(a)` / `end()` |
| `bestiary.js` | Every species as data. A family holds the body plan and behaviour; each variant is a species adapted to one land. Regional forms are generated per land with their own tints, glow, territory and, for monsters, local element and weakness. Add a species by adding one data line. | `DW.SPECIES`, `DW.SP[id]` |
| `ecosystem.js` | Who lives where and what they do all day. Groups are seeded across their land. Near groups wake (spawn, think, render); far ones sleep as a point and drift. Titans and monsters are always tracked. Monster brains: roam, notice, roar, hunt, attack (12 attack types), enrage, flee to rest, sleep. Tracks, carcasses, turf wars. | `DW.Ecosystem(scene, opts)` returns `E`: `animals`, `groups`, `monsters`, `titans`, `carcasses`, `tracks`, `onEvent`, `hitSegment`, `sphereNear`, `damage`, `die`, `update`, plus the taming contract (section 1.3) |
| `guide.js` | Field Guide (B) with live 3D portraits made by the same body code, and the map (M) with fog of war, camps (click to fast travel), Skiprunner, spotted monsters and the contract area. | `DW.Guide(opts)`: `openBook()`, `openMap()`, `close()` |
| `hunter.js` | The hunter and the Skiprunner mount. Procedural rig with face, eyes and hair. Stormfang Cleaver (3-hit combo, 3 charge levels, Rend Strike on wounds in Keen Sight) and Arc Caster (bolts, recharging ammo). Dodge roll, sprint, potions, status effects. Skiprunner: whistle, mount, climb, glide, leap attack. | Stable read API: `hunter.pos`, `vel`, `yaw`, `state`, `riding`, `weapon`, `drawn`, `focus`, `hp` / `maxHp`, `st`, `grounded`; `hunter.hitTest(...)`, `hunter.onHit(hit, dmg, kind)`, `hunter.hurt(dmg, from, power)`, `hunter.friendly(a)` |
| `vharkhal.js` | The flagship monster: a crested, plated wyvern that walks on its wing-arms. 2-bone IK legs with planted feet, membranes rebuilt each frame. Own AI (roam, roar, hunt, attack, enrage, flee, nest, down) and breakable crest, wings and tail. | `DW.Vharkhal(scene)` returns `mon` |
| `main.js` **[being updated in round 5]** | Wiring and frame order (land/weather, hunter, Skiprunner, Vharkhal, ecosystem, camera, HUD), third-person camera, HUD and hunter's chart, help popup, camps (forge, fire, hunt board), carving, rewards, fast travel, save, GPU detection and the perf governor, `window.DWDBG`. | `DWDBG` (section 6.3), `DW.PERFCTL`, `DW.perf`, `DW.look`, `DW.MATS` |
| `audio.js` | All-procedural Web Audio: adaptive score per land (explore, tension, battle, victory, camp, boss "Stormcrown" theme for the Vharkhal), weather and terrain ambience, 3D creature voices for the whole bestiary (at most about 6 at once), footsteps by surface, weapon and impact foley, Hearthbond sounds, sighting and slay stingers. Its own buses follow the OASIS volume settings into a soft limiter. | `DW.audio`: `info()`, `render(theme, state, secs, night)`, `renderSfx()`, `THEMES`, test hooks |
| `fx.js` | Particles and atmosphere. Two GPU instanced billboard pools (soft lit and additive). A particle is written once at spawn; its whole life runs in the vertex shader, so live particles cost no CPU. Canvas-painted 4x4 atlas. Chains `hunter.onHit`, `eco.onEvent`, `mon.onEvent`, `DW.weather.onStrike`. | `DW.fx.burst(kind, pos, opt)` (section 1.3), `DW.FX.stats()` |
| `tame.js` | **Hearthbond**: earn a wild animal's trust with offerings; bonded animals become **Hearthkin** companions that follow, fight, faint and recover. | `DW.tame`, `DWDBG.tame` |
| `forage.js` | Gathering nodes (12 types, seeded and persistent per land), field food, carcass meat. One instanced draw per node type, only nodes near the player are filled in. | `DW.forage`, `DWDBG.forage` |
| `cine.js` **[being updated in round 5]** | First-sighting monster intros, final-blow slow motion, photo mode (V). | `DW.cine`, `DWDBG.cine` |
| `quests.js` | Field events that grow out of what the ecosystem is already doing, and the expedition board (L at a camp). | `DW.quests`, `DWDBG.quests` |
| `progress.js` | Field research per species (levels 0 to 5), Hunter Rank and perks, milestones, journal (J). | `DW.progress`, `DWDBG.progress` |
| `tutorial.js` **[being updated in round 5]** | Placeholder in round 4 (one comment line); the round-5 tutorial agent is building it. | (none yet) |
| `mp.js` | Read-only multiplayer provider (section 9). | registers with `OASIS.mp.provider` |
| `dw.css` | All world UI styling (HUD, chart, help, guide, map, prompts, tags, cine bars, photo panel, journal, tracker). | |

Shared OASIS layers used by the world (not edited from here): `os/kit/kit.js` (stage, input, HUD, `K.save`, `K.audio`, OC earning),
`os/kit/look.js` (AO, FXAA + sharpening, bloom and quality tiers; the Wilds keep their own sky, sun, fog and exposure).

### 1.3 Cross-file contracts

**Damage path.** Blade swings and Arc Caster bolts call `hunter.hitTest(target, a, b, radius, skipSet)` against main.js's combined
target (Vharkhal + `E.hitSegment`) and report through `hunter.onHit(hit, dmg, kind)` (`kind`: `blade`, `focus`, `charged0..3`, `bolt`,
`leap`). Calling `hunter.onHit` yourself deals damage the same way. Ecosystem animals take damage through `E.damage(a, hit, dmg, kind, element)`.

**Taming hook (`E.adopt` / `a.ctrl`).** `ecosystem.js` sets `E.ctrlHook = true` and offers:
- `E.adopt(a, ctrl)`: marks a living animal tamed (`a.tamed = a.keep = true`, `a.ctrl = ctrl`), detaches it from its wild group into a
  solo group, clears chase/flee, fires the `tamed` event.
- `E.release(a)`: back to the wild (rejoins its group if awake, else wanders off and is recycled).
- `E.spawnAnimal(id, pos)`: builds one animal outside any group (restoring saved companions).
- Each frame, before the wild AI: `if (a.alive && a.ctrl && a.ctrl(a, dt, E, io)) return;`. Return `true` to skip the wild AI;
  `move()` still applies `a.want` / `a.faceY`. `tame.js` uses a calm controller while courting and a companion controller after the bond.
- Tamed animals are friendly: `hunter.friendly(a)` is true and `hitTest()` never returns them. Packs may still pick a tamed animal as
  prey (it fights back and faints, never dies).

**`DW.fx.burst`.** `DW.fx.burst(kind, pos, opt)` with `kind` one of `bond`, `calm`, `feed`, `snort`, `dust`, `stomp`, `splash`,
`sparks`, `blood`, `shards`, `hit`, `strike`, `smoke`, `embers`, `breath`, `step`; `opt` is a scale number or
`{scale, color, armour, dir:{x,z}}`. The old `K.Particles` call shape `burst(vec3, n, speed, color, life, size, grav)` still works,
because `land.js` creates `DW.fx` as a `K.Particles` pool first and `fx.js` takes it over (falling back to a stub if it fails).

**`DW.forage` (food API).** `has(kind)`, `count(kind)`, `take(kind[, n])` returns an item id or null, `add`, `kinds`, `kindItems`,
`items`, `ready`. Kinds: `plant`, `berry`, `meat`, `honey`, `fish`, `mineral` (an item id such as `sunberry` also works). Yields go into
main.js's `save.mats` and are labelled through `DW.MATS`, so the camp forge lists them. E-key arbitration: forage wraps `hud.prompt` and
only acts when main.js offers nothing that frame (carve > tracks > Glowmoss > camp always win).

**`DW.quests`.** `{ events, force(type), board(), accept(i), abandon(), expedition(), on(fn) }`. Event types: `stalk`, `tempest`,
`carcass`, `stampede`, `rare`, `injured`, `frenzy`.

**`DW.progress`.** `{ research(id) -> {level, points, unlocked, next}, addXP(n, why), note(kind, spOrId, n), perk(name), rank(), xp(),
open(), close(), toggle(), stats(), on(fn), studying() }`. Other files report with `note(...)` (tracks, carve, gather, bond, kill)
and read perks with `perk('trailwise')` and so on (0 while locked). `quests.js` and `tame.js` call it only if present.

**`DW.tame`.** `list()`, `forceTame(animalOrNearest)`, `order(o)`, `release(i)`, `rename(i, name)`, `companions`, `candidate()`
(`{species, trust, dist, offerAt}`, polled by `audio.js` for the acceptance phrase), `eligible(a)`, `foodsFor(sp)`, `state`, `max`.

**`DW.cine`.** `intro(monster | 'vharkhal' | undefined)`, `finale(m)`, `photo(on)`, `capture()`, `filter(name)`, `set(...)`,
`reset()`, `seen`, `stats()`, `mute(bool)` (the harness mutes intros so they do not hijack test shots). cine.js never chains main.js
callbacks: it polls the ecosystem for spotted/alive transitions, wraps `stage.render` to override camera and grade only while a shot or
photo mode is active, and wraps `hunter/bird/mon/eco.update` once to scale `dt` for slow motion.

**Toasts.** main.js provides one queue: `DW.toast(html, kind, ms)` (kind `'note' | 'good' | 'warn'`). At most 2 toasts are
visible, duplicates merge with a ×N badge, and the rank-up banner waits until the queue is clear. quests.js, progress.js,
tame.js, forage.js and guide.js call `DW.toast`, falling back to `ctx.hud.toast` if it is missing; kit toasts
(`ctx.hud.toast`, used by `hunter.onNote`) are also captured and routed through the same queue.

**Render wrappers.** `main.js` wraps `stage.render` to time it (`PERF.renderMs`, draw calls, triangles). `fx.js` and `cine.js` wrap it
again. Wrappers must call the previous function exactly once and never throw.

**`OASIS.mp`.** `dw/mp.js` registers `{world:'digital-wilds', ctx(), local()}` and reads only `DWDBG.hunter.pos / yaw / riding` and
`DWDBG.ctx`. If `OASIS.mp` is missing it retries 40 times over 10 s and then gives up silently.

---

## 2. The world: 9 lands

A 2.8 x 2.8 km heightfield. The Amberwind Steppe sits in the middle; eight lands ring it. Every land has a camp (forge, fire, hunt
board, expedition board, fast-travel point), its own ground, grass, props, colours, storm type and wildlife.

| id | Land | Storm | Character |
|---|---|---|---|
| `steppe` | Amberwind Steppe | dust | Centre. Pale wheat grass, acacias, river, mesas, lake, first camp, Vharkhal nest. |
| `glasswood` | Glasswood | rain | Crystal-leaved forest; glows at night. |
| `rimefang` | Rimefang Heights | snow | Ice peaks, conifers. |
| `rustbloom` | Rustbloom Canyons | dust | Red-ochre canyons, copper scrub. |
| `emberfault` | Emberfault | ash | Lava fields (lava burns), ash drifts, glowing ember cracks. |
| `saltglare` | Saltglare Flats | glare | Salt plates with bright rims. |
| `ossuary` | Ossuary Barrens | dust | Bone dunes, bone shards, scree. |
| `driftstone` | Driftstone Spires | rain | Floating rock spires with layered strata. |
| `mirelight` | Mirelight Fen | rain | Glowing swamp; frogs and lanterns. |

Weather cycles BLOOM, WANE, TEMPEST, WANE; each land turns a TEMPEST into its own storm, with lightning strikes telegraphed on the
ground. Day and night run at 1 game hour per real minute.

## 3. Ecology: roles and the food web

`DW.SPECIES` holds 274 species at runtime (hand-written families plus regional forms generated per land). Hand-written role counts
(from `devtools/docs/probe.cjs`, before regional generation): herd 49, pack 18, solo 16, flock 15, swarm 11, school 6, drift 4,
titan 5, monster 37 (6 apex). The world card lists 56 huntable monsters including the Vharkhal.

| Role | Behaviour | Examples (original) |
|---|---|---|
| `herd` | Graze, drink, watch, stampede when threatened; regrow numbers over time. | Loamhorns, Skitterfawns, Burrowhops |
| `pack` | Get hungry, pick the nearest herd animal small enough to take, chase as a group, feed. | Fangstriders, Gloomstalkers, Hollowhounds |
| `solo` | Territorial loners and ambushers. | Shellbacks, Mirefangs, Weavers, Mantids |
| `flock` | Wheel and scatter; kites are scavengers and circle carcasses. | Dust Kites, Reedlarks, Skyrays, Ashwings, Pickwren |
| `swarm` | Insects that gather near the player. | Sunwings, Lumenmoths, Gnawmites |
| `school` | Fish that school in rivers and lakes. | Glintfins, Lurkgill, Ribboneel |
| `drift` | Air-jellies that drift on the wind. | Veilwings |
| `titan` | Colossi that walk huge loops whatever you do. | Mossbridge, Cairnback, Dunewalker Titans |
| `monster` | Huntable. Roam territories, eat prey, sleep at night, fight each other in turf wars, enrage, flee to rest. | Gorrhant, Thrumbask, Frostmantle, Lanternmaw, Vharkhal |

Food web, as simulated:
- Grass and browse feed the herds (diet text per species: grass, shoots, roots, lichen).
- Packs hunt herd animals (and tamed animals) that are small enough; monsters with `hunger > 1` stalk prey within 70 m.
- Every kill leaves a carcass (120 s for game, 420 s for monsters). Scavenger species fly to the nearest carcass. Field event
  "Carrion Call" builds on this. Carving yields materials and Raw Meat / Fish Fillets.
- Monsters that meet while worked up fight (turf war); the loser runs. Killed monsters respawn after 420 s. Apex variants wake after 3 hunts.
- Flavour links in the data: Pickwren grooms ticks off large grazers, Gnawmites drink grazer blood, Nectarwisps carry pollen, Galeskippers
  feed after storms. These are descriptive (Field Guide text), not simulated systems.

Elements: fire, frost, shock, venom. Weakness x1.35, own element x0.75. Studying a monster reveals its weakness.

## 4. Gameplay systems (summary)

- **Hunting:** Cleaver combo, charged slams, Keen Sight lock-on, Rend Strike on glowing wounds (x3), Arc Caster bolts, breakable parts,
  topple, status effects (burning, poison, frostbite, shock), potions refilled from Glowmoss.
- **Tracking the Vharkhal:** the hunter's chart (top centre, 600 m, contours every 8 m) never shows it directly; a search area grows
  while the trail is cold and shrinks as you read its tracks; roar bearings, last-seen mark, nest.
- **Camps:** forge (Cleaver, Arc Caster, armour to Lv 10; Lv 2-6 from Vharkhal parts, 7-10 from Monster Hide and wider drops, Lv 9+ needs an
  Apex Shard; element infusion), fire (rest until dawn, dusk or night), hunt board (contracts: 25 + 5 x rank OC + 2 Monster Hide).
- **Hearthbond (tame.js):** eligible = not monster, titan, swarm, apex, special plan or the Vharkhal. Walk up calmly (weapon sheathed,
  not sprinting or riding, not right after hurting its kin), hold G inside the offer distance (3.4 m + 1.6 x body radius) with food it
  eats or an empty hand (slower). Predators are harder; the wounded and the young are easier. Max 2 Hearthkin out (1 on low tier;
  extras rest in the save). Orders: follow, stay, hold back. Name tags with mini health bars within 45 m. A stuck detector re-places a
  companion beside you.
- **Gathering (forage.js):** Sunberry bushes, Bitterleaf and Frostmint herbs, Glasscap and Mirelamp mushrooms, wild hives, Rustcopper,
  Cinderite and Rimequartz outcrops, Glare Salt crusts, bone heaps, shore shells. About 1100 nodes; respawn timers are wall-clock.
- **Field events (quests.js):** checked at 4 Hz, one every few minutes, each with objective, marker, timer and success/fail read from the
  live ecosystem. Rewards OC (once per event key), Hunter Rank XP and research.
- **Expeditions:** 3 per land on the board (L at a camp), rotating every 4 hours, one active at a time: Survey (find, observe 15 s, read
  tracks, return; 40 OC / 160 XP), Hunt (2 tracks, find, hunt, return; 70 OC / 240 XP), Forager's round (gather 4, find, observe, return;
  45 OC / 180 XP).
- **Research and Hunter Rank (progress.js):** see the player guide for numbers. Note there are two research layers: the older Field Guide
  points in `save.guide` (sighted / studied / mastered, used for weakness reveal and Guide text) and the round-4 0-5 levels in
  `oasis.dw.progress.v1`. They are not merged yet.
- **Cinematics (cine.js) [being updated in round 5]:** first-sighting intro once per species (never when hurt, just hit, or under attack;
  any key or click skips), final-blow slow motion with a "felled" card, photo mode.

## 5. Rendering, quality tiers and the perf governor

### 5.1 Quality tiers
OASIS Settings > Graphics (`gfx`) and Quality (`quality`) feed three layers:
- **Stage tier** (`c.stage.tier`: high / balanced / low) drives `DW.QUALITY` in land.js:

  | tier | terrain LOD rings (m) | props | grass cards | view | prop LOD (m) |
  |---|---|---|---|---|---|
  | high | 300 / 640 / 1150 | 1.0 | 95 000 | 1.0 | 150 |
  | balanced | 220 / 480 / 900 | 0.7 | 56 000 | 0.8 | 100 |
  | low | 160 / 360 / 720 | 0.45 | 22 000 | 0.6 | 90 |

  and the ecosystem wake radius (`act` / `deact`: 420/500, 340/420, 240/300 m; monster view 900 / 760 / 560 m).
- **Look tier** (`DW.look.setQuality`, wrapped by main.js): "Auto" means MEDIUM on strong PCs and LOW on weak ones; High / Ultra in
  Settings still give the full look. Base DPR: low 0.75, medium 1, high 1.5, ultra 2.
- **GPU detection** (`perfDetect`): Intel UHD/HD/Iris (not Arc), Mali, Adreno, PowerVR, Apple GPU, AMD APUs count as weak; software
  renderers as soft. On Auto quality, weak GPUs get the `balanced` stage tier (soft: `low`), hard-edged 1-tap PCF shadows, a pixel budget
  of about 1280x720 (floored at 75%), and start at governor level 3 (soft: 5).

### 5.2 The governor (main.js `GOV`, 9 levels)
It watches the real (unclamped) frame time, steps down when frames run long and climbs back (about 4 s per level) when there is headroom.
Order measured with GPU timer queries on a UHD 620: prop view distance and LOD first (hidden by haze), grass thins gently (never below
about 40%), pixels last and never below 75% of the window.

| lv | lod | view | grass | AO | bloom | shadow refresh | eco radius | pixels |
|---|---|---|---|---|---|---|---|---|
| 0 | 1 | 1 | 1 | on | on | every frame | 1 | 1 |
| 1 | 0.8 | 0.9 | 0.9 | off | on | 1 | 1 | 1 |
| 2 | 0.62 | 0.78 | 0.8 | off | off | 1/2 | 0.88 | 1 |
| 3 | 0.46 | 0.66 | 0.7 | off | off | 1/2 | 0.76 | 1 |
| 4 | 0.34 | 0.58 | 0.62 | off | off | 1/3 | 0.66 | 1 |
| 5 | 0.28 | 0.52 | 0.55 | off | off | 1/4 | 0.6 | 1 |
| 6 | 0.26 | 0.5 | 0.5 | off | off | 1/4 | 0.56 | 0.9 |
| 7 | 0.24 | 0.48 | 0.45 | off | off | 1/5 | 0.52 | 0.82 |
| 8 | 0.22 | 0.46 | 0.4 | off | off | 1/6 | 0.5 | 0.75 |

`lod`, `view` and `grass` multiply `DW.QUALITY` through `DW.perf`. With Render scale on Auto the Wilds takes the resolution over from the
kit (whose own adaptive scale dropped to 55% and looked blocky) and drives it from this table; a fixed Render scale is respected.
The UHD 620 usually sits at level 4 to 8. Other systems read `DWDBG.PERF.level` (fx.js particle budget, audio.js voice count, chart
redraw rate). `DWDBG.govern(lv)` pins a level (0 to 8; `null` releases it).

### 5.3 Per-pixel and CPU budget notes
- Creatures: one instanced draw per species, animation in the vertex shader. Fur locks are geometry in the same draw (no shell fur on
  low/balanced); shell fur only on high.
- Particles: no CPU per live particle (fx.js about 0.15 ms/frame).
- Forage: one draw per node type, capped at 48 instances per type near the player.
- Round-4 land features (straw/cover layers, extra terrain samples, leaf cards, strata) are the known regression; see the shipped vs working
  copy note at the top. **[being updated in round 5]**

## 6. Test tooling

All under a `devtools/` folder beside the game folder on the owner's PC (never shipped).

### 6.1 Serving
`file://` works (open `worlds/digital-wilds/index.html` inside the OASIS folder). A local server is optional:
`python -m http.server 8765 --bind 127.0.0.1 --directory <OASIS folder>`, then
`http://127.0.0.1:8765/worlds/digital-wilds/index.html`.

### 6.2 Harnesses
- **`dwshot.mjs`**: `node dwshot.mjs <steps.json> <outdir>`. Headless Chrome (ANGLE d3d11, real GPU) over the DevTools protocol;
  writes screenshots, console log and fps. Steps file: `{url, w, h, steps:[{wait:ms} | {eval:"js"} | {shot:"name"} | {fps:ms, tag}]}`.
  Examples: `check3.json` (general check), `ab-r4b.json` (fps across steppe, rustbloom, glasswood, saltglare), `hybrid2.json` (features).
- **`regress.mjs`**: `node regress.mjs <label> [--quick] [--url=...] [--angle=d3d11]`. Full run: 9 lands x day 10:00 / golden 17:30 /
  night 23:00 x ground and wide shots, one TEMPEST, fps and perf per land, Field Guide, map, weapon swing, and probes for
  `DWDBG.tame / forage / cine`. `--quick`: 3 lands, day only. Output `devtools/regress/<label>/report.json`, `index.html` contact sheet,
  `shots/*.jpg`.
- Harness pattern: wait for `#dw-help.on .go` and click it (or `DWDBG.closeHelp()`), `DWDBG.cine.mute(true)`, then `DWDBG.biome(...)`
  and `DWDBG.setTime(...)`, wait about 7 s for streaming, then measure.

### 6.3 DWDBG (window.DWDBG, built in main.js `build()`)
Handles: `hunter`, `bird` (Skiprunner), `mon` (Vharkhal), `eco`, `guide`, `cam`, `weather`, `ctx`, `save`, `travel`, `VH`, `land`, `PERF`.
Added by add-ons: `tame`, `forage`, `cine`, `quests`, `progress`.

| Helper | What it does |
|---|---|
| `tp(x, z, yaw, pitch, zoom)` | Teleport the hunter (dismounts first), prime streaming. |
| `closeHelp()` | Close the help popup and unpause. |
| `setTime(h)` | Set the hour; returns the clock label. |
| `setWeather(w)` | `'BLOOM'`, `'WANE'`, `'TEMPEST'` or a phase index. |
| `biome(q)` | Jump to a land's camp by id, index or name, facing into the land. |
| `perf()` | `{fps, frameMs, renderCpuMs, calls, tris, scale, pixelRatio, level, gpu, weak, tier, look, bloom, programs, geometries, textures, ms}` |
| `govern(lv)` | Pin the governor level (0 to 8), `null` to release. |
| `chartBench(n)` | ms per HUD chart redraw. |
| `tame.forceTame(a)`, `tame.list()`, `tame.order(o)` | Bond instantly, list, order. |
| `forage.goto(type)`, `near(r)`, `gather()`, `stored()`, `respawnAll()`, `stats` | Gathering probes. |
| `cine.intro(m)`, `finale(m)`, `photo(on)`, `capture()`, `filter(n)`, `mute(b)`, `reset()`, `stats()` | Cinematic probes. |
| `quests.force(type)`, `succeed(i)`, `fail(i)`, `tick(dt)`, `board()`, `accept(i)` | Field events and expeditions. |
| `progress.observe(spId, secs)`, `tick()`, `reset()` | Research probes. |

### 6.4 Measuring fps: the paired A/B method
The laptop throttles and fps is noisy (about +-20%), and slower while other agents run headless Chrome. **Never compare against old
numbers.** Run variant A and variant B back to back with the same steps, twice (A, B, A, B), and compare `DWDBG.perf().renderCpuMs`
and `fps`. `renderCpuMs` (CPU time inside `stage.render`) is the steadier signal. The speed baseline is the shipped copy:
the shipped copy's `worlds/digital-wilds/index.html` (read-only). `devtools/ab-*.json` are ready-made A/B step files;
`devtools/ab-no-*` toggle subsystems off to find the cost of each.

### 6.5 Other tools
`devtools/<agent>/PROGRESS.md` (per-agent log), `devtools/landperf/` (round-3 vs round-4 land diff), `devtools/anatomy/nodebuild.js`
(builds all species in node: 299 built, 0 failed), `devtools/skin/view.html` and `devtools/characters/face.html` (6-panel creature and
face viewers), `devtools/taming/sim.js` (simulated taming clock tests), `devtools/cc0/` (asset pipeline).

## 7. CC0 asset pipeline

Owner-approved (2026-12-06) photo-scanned textures from Poly Haven, CC0 (public domain). 44 bundles, about 20 MB, in
`oasis/assets/dw-cc0/` (`tex/*.js`, `index.json`, `LICENSE-CC0.txt` with every source URL, `README.md`).

1. `devtools/cc0/fetch.mjs` downloaded the trimmed set into a `cc0-raw/` folder outside the game (outside the game; done once, do not re-run
   without the owner's approval).
2. `devtools/cc0/pack.mjs` converts them in headless Chrome to WebP (1024 px; normals 512 px for plant cards), merges diffuse + alpha
   into one RGBA WebP, and writes each as a tiny script:
   `(window.DW_CC0 = window.DW_CC0 || {})['<name>'] = 'data:image/webp;base64,...';`. HDRIs (`sky_day_hdr`, `sky_golden_hdr`) are stored
   as base64 Radiance `.hdr`.
3. **Why `.js` bundles:** from `file://`, Chrome treats image files as cross-origin and refuses them as WebGL textures. A `<script>` tag
   inserted at runtime loads fine from `file://`, and a data URL is same-origin, so `new THREE.TextureLoader().load(DW_CC0[name])` works.
4. `land.js` `DW.cc0` loads bundles on demand for the current land (ground `_diff` / `_nor`, cliff, bark, rock, grass and leaf cards),
   caches them, frees the data URL, and falls back to the procedural look if a bundle is missing. `land.texInfo()` and `land.envInfo`
   report what is bound. The golden-hour HDRI becomes `scene.environment` (not on low tier).

Contents: ground/rock (`aerial_grass_rock`, `dry_ground_rocks`, `forest_leaves_02`, `snow_02`, `red_laterite_soil_stones`, `cliff_side`,
`rock_face_03`, `aerial_rocks_04`, `sand_01`, `brown_mud_leaves_01`, barks, `mossy_rock`, `rock_boulder_dry`), vegetation cards
(`grass_blades[_dry]`, `fern`, `broadleaf`, `branches`, `fir_twig`, `fir_bark`, `shrub`, `scrub`), sky HDRIs.

## 8. Save keys

All in the browser's localStorage, per OASIS account.

| Key | Owner | Contents |
|---|---|---|
| `dw` via `K.save` (stored as `save.digital-wilds.dw`, account-prefixed by `OASIS.account.store`) | main.js (+ forage.js, guide.js) | `mats` (all materials incl. forage items), `weaponLv`, `armorLv`, `casterLv`, `potions`, `element`, `hunts`, `hunted`, `guide` (Field Guide research), `camps`, `biomes`, `trophies`, `contractsDone`, `vhNest`, `forage.t` (node respawn times) |
| `oasis.dw.tame.v1` | tame.js | `{v, order, nameI, comps:[{sp, name, uid, hp}]}` (hearthkin out plus resting extras) |
| `oasis.dw.cine.v1` | cine.js | species whose intro has played |
| `oasis.dw.quests.v1` | quests.js | `{v, done, failed, paid (OC keys already paid), exp (active expedition + step), expDone, byType}` |
| `oasis.dw.progress.v1` | progress.js | `xp`, `rank`, per-species research `sp`, `miles`, `bonded`, lifetime `stats` |

OC (OASIS Credits) are a sandboxed, non-redeemable ledger shared across worlds, with unique keys so nothing pays twice (`hunt-N`,
`first-<species>`, `break-...`, `contract-N`, `see-<species>`, `disc-<count>`, `biome-<id>`, `camp-<id>`, `turf-first`, field-event keys).
Daily cap 2000.

## 9. Multiplayer (OASIS 0.3.0-dev prototype)

See `docs/MULTIPLAYER.md`. In the Wilds:
- Press **Alt+M** (or the tray button), pick a callsign and a mode. Idle until you press JOIN, so solo and `file://` play are untouched.
- **Same computer (tabs):** no server. Two tabs of the same browser; one tab quietly hosts (keep it open and visible).
- **Server:** from the `oasis` folder, `cd server && npm i ws && node oasis-server.mjs` (default `ws://localhost:2567/oasis`). LAN friends
  use `ws://<your-ip>:2567/oasis` (set `HOST=0.0.0.0` and `OASIS_ORIGINS`; see the file header). No TLS, no accounts: not for the internet.
- Lobby = shared shard of up to 16 players; Create private = 6-letter room code. Chat in the window, toasts for incoming messages.
- Shared: position, heading, speed, height, movement kind (on foot = 1, riding the Skiprunner = ground mount 0) and zone. Not shared:
  monsters, ecosystem, weather, quests, Hearthkin, OC, inventory. Remote players are generic proxy avatars with name tags.
- Provider: `dw/mp.js` (read-only, forward vector `(-sin yaw, -cos yaw)`).
- Not tested yet: a real two-player session inside the Wilds on a real GPU.

## 10. Known gaps

- **Performance:** round-4 `land.js` + `biomes.js` cost about 2.5x render CPU; shipped copy uses round 3. **[being updated in round 5]**
- **Look:** grass cards still read as discrete tufts at 2-10 m (density capped by perf); far mesa walls flat; some tufts dark
  (rustbloom, driftstone). Steppe straw tone and acacia leaf cards landed in round 4 but are only on the working copy.
- **Creatures [being updated in round 5]:** insect mandibles and serpent fins are still simple cones; shell fur (high tier) uses the old
  comb on faces; several round-4 skin tweaks (face comb, neck rolls, mud crazing, ventral scute fix) were never seen in a shot.
- **main.js requests still open [being updated in round 5]:** Keen Sight lock-on (`pickLock`) should skip tamed animals; Skiprunner leap hit
  check skips tamed in one path only; fast travel while riding fails (travel revives then dismounts, placing the hunter back by the bird).
- **Research is split** between Field Guide points (`save.guide`) and progress.js levels; they should be unified.
- **Tutorial** is a placeholder. **[being updated in round 5]**
- **Not verified in a browser:** forage carcass-meat path, Hearthkin name tags, monster footfall sounds live, fx herd plumes / rain
  streak tuning.
- **Multiplayer:** generic avatars, no shared monsters or world state, no real-GPU two-player test.
- **Honest limit:** a browser game built from procedural geometry, shaders and a small CC0 texture set on a UHD 620 will not literally
  match a console game built from scanned assets. The goal is a rich, readable, smooth world on a normal laptop.

## 11. Expanding

- New species: one variant line in `bestiary.js` (it spawns, lives, appears in the Field Guide and gets a voice).
- New land: push to `DW.BIOMES` in `biomes.js` (centre, colours, height function, storm, textures) and give it fauna.
- New biome props: `PROPS` in `land.js`; new weather: `PHASES` + `LOOKS`.
- New weapon: an entry in `MOVES` and a build function in `hunter.js`.
- New gear tier / material: `FORGE` / `MATS` in `main.js`.
- New monster with its own rig: copy `vharkhal.js`, change `build()` and `CFG`.
- New add-on: a new `dw/<name>.js` after `progress.js` in `index.html`; read `DWDBG`, chain callbacks, feature-detect, never throw, check
  free keys first (taken: E F B M H R Q G T N V J L, Space, Shift, Alt+M, LMB/RMB, Esc/P).
