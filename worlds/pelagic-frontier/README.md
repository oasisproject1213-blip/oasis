# PELAGIC FRONTIER · design notes (ocean world)

Original ocean exploration world for OASIS. Original names and designs throughout. Plain classic scripts, no npm, runs from file://.

## Files
- `index.html` world page (same script order as DIGITAL WILDS)
- `pf/ocean.js` seabed + islands heightfield, sky, Gerstner ocean (shader and CPU agree via `PF.waveH`), underwater look (caustics, light absorption, fog, god rays, marine snow, screen wobble), time of day, `PF.mat()` (the shared underwater-aware material)
- `pf/reef.js` coral, kelp, sea grass, rocks, palms, Saltmere Haven (stilt village, piers, dock, wind turbine, boats), Gannet Rock lighthouse, Fathom Station, the Ferrous Maiden and Gull's Lament wrecks, the Drowned Gate, the Ember Vents, the trench crystals and Spiral Relic, salvage crates
- `pf/life.js` 12-species Codex and all creatures (schools, rays, turtles, reefhounds, skipback pod, lanternbells, kelpweaver eels, cinder shrimp, gloamlures, the Thalassid)
- `pf/craft.js` the Wren submarine and the diver
- `pf/tex.js` procedural tileable textures (sand, rock, wood, stone, rust, panel, coral, scales, skin, bark, leaves) for triplanar detail
- `pf/expanse.js` Ostrel (drowned city, pylon puzzle, vault), the Leviathan Fall (skeleton, hoard), Current Runs, the Haven job board, Merrow's chart bottles, pearl clams, Vastback / Glassjelly / Spirecrab / Marrowfeeder
- `pf/main.js` camera, HUD, quests, scanning, sonar, salvage, dock refit, OC rewards, journal
- `pf/pf.css` HUD styling

## Loop
Explore -> scan species -> salvage crates at wrecks and ruins -> refit the Wren at Saltmere Haven -> go deeper.
Expedition chain: FIRST DIVE -> THE CODEX -> SALVAGE -> REFIT -> THE DEEP (find the Thalassid) -> FRONTIER (free roam).

## Rules kept
- Salvage is the in-world currency. OASIS Credits (OC) are sandboxed and never cashable; they are only paid on milestones with unique keys:
  `q-0..q-7`, `run-<id>`, `run-<id>-gold`, `job-first`, `jobs-5/15/30`, `chart-<0..5>`, `hoard`, `pylon-<0..3>`, `ostrel-vault`, `pearls-25`, `poi-<site>`, `scan-<species>`, `codex-full`, `depth-100/200/300`, `crate-<id>` (2 OC), `all-crates`, `upg-<key>-<level>`.
- Save slot: `K.save` key `pf` (per O-Account).

## Expanse (2026-11-28)
- Ostrel, the Drowned City (SW, 64 m): wake 4 pylons (E) to open the vault and take the Crown of Ostrel (+150 salvage).
- The Leviathan Fall (NE, 118 m): whale skeleton with a ribcage tunnel. Merrow's hoard (+250) opens once all 6 chart bottles are found.
- Current Runs: Lumen Sprint (reef loop), Halls Slalom (kelp), The Plunge (down the Eye). Medal times scale with course length.
- Haven job board (dock menu): courier (timed), sonar survey, fresh specimen scan, lost cargo. Pays salvage; new jobs each in-game day.
- Pearl clams refill every in-game day. Sonar array upgrade extends ping range and shows bottles and pylons.
- A how-to-play card shows before the dive. The shared OASIS look layer (os/kit/look.js) adds AO, FXAA and the quality menu; PF keeps its own sky, sun, fog and shafts.
