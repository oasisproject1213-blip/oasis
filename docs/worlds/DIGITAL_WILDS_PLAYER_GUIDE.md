# DIGITAL WILDS · player guide

Nine wild lands, hundreds of species and a living food chain. You track, study, hunt and sometimes befriend the creatures of the Wilds.
Start it from `OASIS.html` and pick **DIGITAL WILDS** (double-click works, no install or server needed).

Technical design doc: [DIGITAL_WILDS.md](DIGITAL_WILDS.md). This guide is current as of round 6 (field notes, toast queue, Hearthbond
companions that keep out of the camera's way).

---

## 1. Controls

### On foot
| Key | Action |
|---|---|
| **W A S D** | Move |
| **Mouse** | Look / aim the camera |
| **Shift** | Sprint (uses stamina) |
| **Space** | Dodge roll. You can't be hurt mid-roll, and rolling puts out burning. |
| **LMB** | Stormfang Cleaver combo (3 swings). **Hold LMB** to charge a slam (3 levels). |
| **RMB (hold)** | **Keen Sight**: lock on; wounds glow. **LMB on a glowing wound** = **Rend Strike** (x3 damage). |
| **Q** | Switch between the Cleaver and the **Arc Caster** (RMB aim, LMB fire; bolts recharge by themselves) |
| **R** | Drink a potion |
| **E** | Interact: **carve** a body, **read tracks**, **gather** a node, use the camp forge, rest by the fire, hunt board. When several are in reach, carving and tracks come before gathering. |
| **F** | Whistle for the Skiprunner / mount / dismount |
| **B** | Field Guide |
| **M** | Map and fast travel (click a camp you have found) |
| **L** | Expedition board (at a camp) |
| **J** | Hunter's Journal (rank, perks, milestones, research, stats) |
| **G (hold)** | Hearthbond: hold about 1 s near a calm wild animal to offer it food (section 5) |
| **T** | Hearthkin orders. Tap: cycle follow / stay / hold back. Hold about 1.2 s: send the newest one back to the wild. |
| **N** | Rename your newest Hearthkin (type a name, Enter to confirm, Esc to cancel) |
| **V** | Photo mode |
| **H** or the **?** button | How-to-play help (pauses). It also has the **Field notes on/off** switch (section 1.1). |
| **Mouse wheel** | Camera distance |
| **Esc / P** | Pause menu |
| **Alt+M** | Multiplayer window (section 9) |

### 1.1 Field notes (first-time tutorial)
Small **FIELD NOTE** cards appear bottom-left the first time something new happens near you: a herd, something to gather, an animal
that could trust you, a monster, low health, the first Tempest, your Skiprunner, the Field Guide, the map, a field event, the camp
boards and photo mode. Each card names the real key, shows once (remembered across reloads), stays about 11 s, and only one shows at a
time with a quiet gap between cards. They never appear while a monster is fighting you, over menus, in photo mode or during intros.

**To turn them off**: open the help card (**H** or **?**) and click the **Field notes** switch to *off*. The **reset** button next to it
shows every note again from the start.

### 1.2 Messages (the toast queue)
Messages at the top centre (new species, research, rewards, Hearthbond news) go through one queue:
- at most **2** are on screen at once; the rest wait their turn and get a little less time each when the queue is busy;
- the same message twice merges into one with a **×2** (×3...) badge instead of stacking;
- if too many pile up (more than 6 waiting), the oldest plain notes are dropped; warnings and rewards are always kept; chatter older
  than about 16 s is skipped;
- big banners (rank-up, new land, field event) wait until the messages have cleared, so the top of the screen never stacks up.

### Riding the Skiprunner
**F** mounts and dismounts. **WASD** steer, **Shift** runs faster, **Space** jumps, **LMB** is a leap attack. It climbs cliffs you can't
and glides off ledges by itself.

### Photo mode (V)
Drag to orbit, right-drag or **WASD** to move, **Q / E** down / up (Shift = faster), wheel to dolly (up to 25 m from you),
**[ / ]** field of view, **1-4** filters (Neutral, Golden, Cool, B&W Film), **H** hide the panel, **Enter / Space** save a PNG,
**Esc** or **V** to leave. The panel also has exposure, vignette, grain and roll.

---

## 2. The hunting loop

1. **Explore** a land and spot species. Everything you see goes into the Field Guide.
2. **Track** a monster from its tracks and roars (section 3).
3. **Fight**: open wounds, break parts, topple it with head hits. Red rings on the ground mean an attack is about to land there: roll out.
4. Hurt monsters **flee to rest**. Follow and finish them.
5. **Carve** the body with **E** (3 times). Small game gives hide, bone, fang, shell, scale, plume and Raw Meat (fish give Fillets).
   Monsters give Monster Hide, element cores and, from apex monsters, Apex Shards.
6. At a **camp**: upgrade at the **forge**, infuse an element, rest by the **fire**, take contracts from the **hunt board** and
   expeditions from the **expedition board (L)**.
7. Take harder contracts. After 3 hunts, **apex** monsters start to wake.

### Gear
- **Forge** levels 1-10 for the Cleaver (+16% damage per level), Arc Caster (+18% bolt damage, +2 bolts) and plated armour (+20 health,
  less damage taken). Levels 2-6 use Vharkhal parts (plates, crest shards, wing membrane, chain spurs, storm gland). Levels 7-10 use
  Monster Hide and parts from the wider ecosystem; level 9 and 10 each need an Apex Shard.
- **Element infusion**: fire, frost, shock or venom. Hitting a monster's weakness does x1.35 damage; its own element only x0.75.
  The blade's runes, edge and swing trail take the element's colour.
- **Status effects** from monster hits: burning (roll to put it out), poison (a potion cures it), frostbite, shock.
- **Potions**: gather glowing **Glowmoss** with **E** to refill.

---

## 3. Tracking

The **hunter's chart** at the top of the screen (600 m across, north up, contour lines every 8 m) never shows the Vharkhal itself:
- A **search area** (red circle) shows where it might be. It grows while the trail goes cold.
- **Read its tracks**: walk over glowing claw-drag marks and press **E**. Fresh tracks shrink the search area most and show which way it went.
- **Listen**: each roar you hear draws a bearing wedge on the chart. Two roars heard from different places cross near it.
- **Spot it**: once you see it, it shows on the chart until you lose sight of it, then a last-seen mark stays.
- **Find its nest**: a wounded Vharkhal flies home to sleep there.

Other monsters work the same way on the map: they appear only after you have seen them or studied their tracks. Contracts mark the
territory, not the animal. Studying tracks of any species (**E**) also earns research.

---

## 4. Gathering

Glinting nodes appear in every land. Walk up and press **E** (carving and tracks take priority if both are in reach). Picked nodes
regrow on a real-time timer, even across reloads.

| Node | Where |
|---|---|
| Sunberry bushes | Amberwind Steppe, Rustbloom Canyons, Driftstone Spires, Mirelight Fen |
| Bitterleaf herbs | Steppe, Glasswood, Driftstone, Rustbloom, Ossuary |
| Frostmint, Rimequartz | Rimefang Heights |
| Glasscap mushrooms | Glasswood |
| Mirelamp mushrooms | Mirelight Fen |
| Wild honeycomb (hives) | Steppe, Glasswood |
| Rustcopper | Rustbloom Canyons |
| Cinderite | Emberfault |
| Glare Salt | Saltglare Flats |
| Bone heaps (bone, sometimes marrow) | Ossuary Barrens, Saltglare Flats |
| Shells | Shorelines |

Everything goes into your materials (shown at the forge). Food (greens, berries, meat, honey, fish) is also what you offer animals
when you Hearthbond.

---

## 5. Hearthbond: befriending wild animals

Most small and mid-sized ground animals can be befriended (grazers, burrowers, shellbacks, even pack hunters); monsters, titans,
insect swarms, flyers, fish and apex creatures cannot.
1. **Approach calmly**: weapon sheathed, walking (not sprinting), not riding, and not right after hurting one of its group. Face an
   animal within about 20 m and it stops and watches you: a **trust meter** appears over it and a prompt reads *Walk up calmly*.
   While trust is low it shies back a step if you crowd it, but never out of reach of an offering.
2. When you are close enough the prompt changes to **G Hold to offer ...**. **Hold G for about a second** (a pale bar fills under the
   trust bar). It eats the food it likes from your satchel: greens, berries, meat, honey or fish (the prompt names it). Gather food
   with **E** first (section 4). With no suitable food you can hold out an open hand, which works, but more slowly.
3. *Let it eat*, wait a moment, then offer again. Trust fills over several offerings: a skittish grazer with food takes about four,
   predators take more; wounded and young animals warm faster. Sprinting at it, riding into it or attacking it or its group breaks
   trust: prey bolts, predators charge.
4. At full trust it becomes one of your **Hearthkin**: a chime, a glow and the message *Hearthbond · ... Its name is ...*.

**Hearthkin**
- **Following**: it keeps beside and a little behind you, **outside the camera's view**, so it never blocks the shot or stands between
  the camera and you (it steps aside if you swing the camera onto it). Stand still for a few seconds and it strolls out in front to
  graze where you can see it. It keeps up with the Skiprunner, and if it gets stuck behind a cliff or water it finds its own way back.
- **Fighting**: it joins in against whatever you attack and anything that charges you or it, with bites and kicks that hurt like
  yours. The panel (bottom right) shows **FIGHTING**.
- **Hurt**: below about 30% health it backs off (**HURT**) and slowly heals while not fighting. At 0 it **faints** (never dies) and gets
  back up after about 30 s with some health back.
- **Orders (T)**: *follow*; *stay* (waits where it is); *hold back* (keeps further off and stays out of fights; good for a breather).
  Hold **T** to send the newest one back to the wild. **N** renames the newest.

You can have **2 Hearthkin** out at once (1 on the low graphics tier; extras wait safely in your save). A name tag with a health bar floats
over each one. They come back beside you after a reload or fast travel. Bonding gives research (+25) and the *Hearthbound* milestone.
The Hunter Rank perk *Hearth Friend* makes animals warm to you faster.

---

## 6. Field events and expeditions

### Field events
The Wilds create small events from what is already happening near you, one every few minutes. Each has a marker, a timer and a short
goal, shown in the tracker under the clock (right side). Rewards: OC (paid once per event), Hunter Rank XP and research.

| Event | Goal |
|---|---|
| **Pack on the Hunt** | A pack is stalking a herd. Reach the herd and drive the pack off. |
| **Tempest Coming** | Glimmer-midges swarm low: reach a camp before the storm breaks. |
| **Carrion Call** | Scavengers circle a carcass. Claim it with **E** before they strip it. |
| **Stampede** | Watch a stampeding herd from within 60 m for 10 s, clear of the hooves. |
| **Rare at Dusk** | A rarely seen animal is out in the dusk light. Observe it from within 40 m for 12 s. |
| **Wounded in the Grass** | An injured animal is limping. Stay close and calm with your weapon away, or bond with it (**G**). |
| **Frenzy** | A frenzied monster is tearing through the land. Slay it or wear it down until it calms. |

### Expeditions
Press **L** at any camp. Each land posts 3 multi-step expeditions, refreshed every 4 hours; you can run one at a time.
- **Survey**: find a species, observe it for 15 s, read tracks, return to camp (40 OC, 160 XP).
- **Hunt**: read 2 sets of tracks, find the monster, hunt it, return (70 OC, 240 XP).
- **Forager's round**: gather 4 items, find and observe a species, return (45 OC, 180 XP).

Camps also have a **hunt board** (**E**) with monster contracts: 25 OC + 5 per monster rank, plus 2 Monster Hide.

---

## 7. Research and Hunter Rank

### Field research
Each species has a research level from 0 to 5. Points come from what you actually do around it:
- **Observing** it alive, on screen, within 40 m: 1 point every 4 s (up to 40 points).
- Seeing a **new behaviour** (grazing, walking, fleeing, chasing, feeding, fighting, sleeping...): +4 each.
- **Reading its tracks**: +3. **Carving or gathering** its drops: +3. **Bonding** with it: +25. **Defeating** it: +10.

Levels at 8, 25, 50, 90 and 140 points unlock its habitat and range, diet and temper, weak points, rare drops, and the complete study.
The Field Guide (**B**) shows a live 3D portrait of every species, and studying a monster reveals its elemental weakness.
"STUDYING" in the tracker shows the nearest species you are learning about.

### Hunter Rank
XP comes from research, hunts, field events, expeditions, bonds and gathering. Ranks: Greenhand, Trailhand, Pathfinder, Wayward,
Fieldwarden, Wildreader, Stormwalker, Lorekeeper, Elder Warden, Wildsage. Perks:

| Rank | Perk | Effect |
|---|---|---|
| 2 | Trailwise | Tracks you read give double research. |
| 3 | Still Watcher | Study animals from 55 m instead of 40 m. |
| 4 | Hearth Friend | Wild animals warm to your offerings faster. |
| 5 | Field Ration | Completing a field event also gives a potion. |
| 6 | Keen Satchel | Gathering sometimes yields extra. |
| 8 | Beast Lore | All research gains are 25% larger. |

The **Hunter's Journal** (**J**) shows your rank, perks, milestones (First Notes, Reader of Signs, Full Satchel, Hearthbound, Far Walker,
Ten Thousand Steps and more) and lifetime stats.

---

## 8. Cinematics and photo mode

- The **first time** you meet a large monster of a species, a short intro plays: letterbox, a low camera on its head and a title card
  with its name and epithet. Once per species; any key or click skips it. It never interrupts you while you are hurt or under attack.
- The **final blow** on a large monster plays a short slow-motion punch-in with a "felled" card.
- **Photo mode (V)** freezes the world and frees the camera (controls in section 1).

---

## 9. Multiplayer (prototype)

Press **Alt+M** (or the multiplayer button in the right tray), choose a callsign, then:
- **Same computer (tabs)**: open OASIS in two tabs of the same browser and join the same lobby, or "Create private" in one and
  "Join code" in the other. Keep the host tab open and visible.
- **Server**: someone runs `cd server && npm i ws && node oasis-server.mjs` in the OASIS folder and shares the address
  (`ws://localhost:2567/oasis`, or `ws://<their-ip>:2567/oasis` on a home network).

You see other hunters as simple figures with name tags and can chat. Only position and movement are shared; monsters, weather, quests,
Hearthkin, OC and inventory stay your own. Nothing happens until you press JOIN, so solo play is unaffected.

---

## 10. The nine lands: tips

| Land | What to expect | Tips |
|---|---|---|
| **Amberwind Steppe** (centre) | Wheat grass, acacias, a river and lake, mesas, the first camp. Grazing herds, Fangstrider packs, the Hollowstride Titan, Gorrhant, Thrumbask (fire) and the **Vharkhal** (shock). Dust storms. | Start here. Sunberries, Bitterleaf and hives make Hearthbond food easy. The Vharkhal's nest is in this land: find it early. The Vharkhal and Thrumbask are weak to frost, the Gorrhant to fire. |
| **Glasswood** | Crystal-leaved forest that glows at night. Silkfang Matriarch (venom), Lanternmaw (shock), Bramblehorn, apex Glassback Prismhorn; the Mossbridge Titan. Rain. | Glasscap mushrooms and hives. Visit at night for the glow, but Gloomstalkers ambush in the dark. Fire works on most of its monsters (Lanternmaw: venom). |
| **Rimefang Heights** | Ice peaks and conifers. Frostmantle, Hailwing, Rimecoil (all frost), apex Rimehorn Gorrhant; the Cairnback Titan. Snow storms. | Frostmint and Rimequartz. Fire infusion pays off here (Hailwing: shock). Let the Skiprunner climb the cliffs. |
| **Rustbloom Canyons** | Red-ochre canyons and copper scrub. Quillvaunt, Cindermane (fire), Malletjaw. Dust storms. | Rustcopper on the slopes. Canyons hide tracks well: use roars and the chart contours. Shock beats Quillvaunt and Malletjaw; Cindermane is weak to frost. |
| **Emberfault** | Lava fields, ash drifts, glowing ember cracks. Slagmaw, Pyrrhowyrm, Sulvarre (fire), apex Ashmantle and Pyrewing; the Ashbearer Titan. Ash storms. | **Lava burns**: watch your footing and roll if you catch fire. Every fire monster here is weak to frost. Cinderite outcrops. |
| **Saltglare Flats** | Salt plates under a hard sky. Brinewyrm, Glarebeak (venom), Glassquill Vaunt (shock), Saltmaw, Crustgrave. Glare storms. | Glare Salt and bone heaps. Open ground: monsters see you from far away, so close in on the Skiprunner. Mixed weaknesses (venom, shock, fire): check the Guide. |
| **Ossuary Barrens** | Bone dunes and scree. Dunemaw, Gravewing (venom), Ossuarch, apex Marrow Thrumbask; the Dunewalker Titan; carrion kites. | Bone heaps (sometimes marrow). Follow circling kites to fresh carcasses and Carrion Call events. Mostly weak to fire (Dunemaw: frost, Ossuarch: shock). |
| **Driftstone Spires** | Floating rock spires. Duskmaw, Skyreaver, Glowmane, Prismhorn, Arcmandrel (all shock). Rain. | Sunberries and Bitterleaf. Venom beats most of this shock-heavy roster (Duskmaw: frost, Glowmane: fire). |
| **Mirelight Fen** | Glowing swamp, frog chorus, lantern light. Venomere, Mudgrave, Bogmaw (venom), apex Sporeweave Matriarch. Rain. | Mirelamp mushrooms and Sunberries. Carry potions for poison. Fire beats most of its venom monsters (Sporeweave Matriarch: frost). Fish school in the open water. |

Weaknesses above are for each land's main monsters. Regional forms carry their own local element and weakness, so check the Field Guide.

## 11. General tips
- Studying a monster before you fight it reveals its weakness. A few seconds of watching from cover pays off.
- Fresh tracks matter most. If the search area is huge, find any track first.
- Break parts (head, tail, back) for rarer drops. Head hits topple.
- Topple and flinch get harder each time (no stunlocking), so save your charged slams for openings.
- Rest by a camp fire to skip to dawn, dusk or night. Some events (Rare at Dusk) and glowing lands are best at certain hours.
- Fast travel from the map (**M**) to any camp you have found.
- Hearthkin are great bait and back-up, but they faint when badly hurt: give them a breather with the "hold back" order.
