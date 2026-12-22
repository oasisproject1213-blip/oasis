# The living universe: how a world plugs in

One line in a world's `index.html`, AFTER the kit scripts (kit/look/surface/fx) and BEFORE the world's own scripts:

    <script src="../../os/universe/load.js"></script>

That is all that is required. With no other change the world gets: gateways to and from every other world,
the Atlas (key **O**), arrivals, cross-world story progress (read from `K.oc.earn` keys, so keep existing keys
stable), attunement, and live events. **O is reserved by the OS in every world. Don't bind it.**

LAND OF THE GODS never uses load.js: it gets its own quiet connection (no lights, materials or per-frame work), agreed with its thread. Nothing there is for sale (`gift: true`), but letters, gates and the Atlas do go there.

## Optional hooks (all safe to call any time; guard with `if (OASIS.universe)`)

| Call | Use |
|---|---|
| `U.mods('crownlands')` | live events here, merged: `{danger, bounty, trade, wonder, weather, tags, events}`. Numbers are multipliers around 1 (0.6 to 1.8). `weather` is `null` or one of `storm, rain, fog, clear, aurora, dust, snow, calm`. `tags` is an object such as `{raid:1, festival:1, migration:1}`. |
| `U.boons()` | what the traveller carries from other worlds: `{might, guard, haste, breath, fortune, insight}`, each 0 to 0.3. Suggested use: damage x(1+might), damage taken x(1-guard), move/vehicle speed x(1+haste*0.5), stamina/oxygen x(1+breath), loot x(1+fortune), scan/xp x(1+insight). |
| `U.deed('siege-won', 'Broke the siege of Hearthmoor', {weight: 3, peace: 4, vigor: 2})` | report something notable that has no `K.oc.earn` call. `weight` 1 to 10. `peace`/`vigor`/`wonder` push this world's state in the shared simulation. |
| `U.residents('crownlands')` | wayfarers in this world right now `[{id,name,trade,home,line,hue}]`. Good for named NPCs who really do come and go. |
| `U.gate({x, y, z, yaw})` | a permanent standing gate at this spot (y = ground). Place it near the spawn point. |
| `U.gates([{to, x, y, z, yaw, radius}])` | a hall of permanent gates, one per world, always open (OASIS CITY's arrival hall). Past 90 m each one sleeps. |
| `U.arrivedFrom` | set before your scripts run: `'opening'` (first arrival, from the opening flight), a world id (they walked through that world's gate) or `null`. Use it to choose the spawn point. |
| `U.playerPos = function () { return vec3 }` | where the player's body is, if it isn't the camera. |
| `OASIS.on('universe', fn)` | `{type:'event-start'|'event-end'|'deed'|'level'|'chapter', ...}` while the world is running. |

`U` is `OASIS.universe`. State advances with real time and is the same for every player.

## The Underside, rungs, callings and keepsakes (display only for worlds)

`os/underside/` is an OS place, opened from the Atlas. Worlds don't need to do anything for it: what players earn there
already comes back through `U.boons()`. If you want characters to react to who the traveller has become:

| Call | Gives |
|---|---|
| `T.rungInfo()` | `{t:'Kindled', cap:9, ...}`, the traveller's rung. `T.rung()` is 0 to 6 |
| `T.calling()` | `null`, or `{t:'The Oathbearer', x, y, ...}`. `y` is a line others notice about them |
| `T.title()` / `T.level()` | name of the rung (or The Mender) / resonance level |
| `T.worn()` | up to 3 keepsakes `[{name, kind, w, g}]` |
| `T.hold('crownlands')` | the player's hold here `{name, owned, pressed, tribute}` |

`T` is `OASIS.traveller`. Everything is stored in the browser, so treat it as display and flavour, never as proof of anything.
Never call `K.start` with a world id other than your own registered id.

## Worlds that are not open yet
`U.open(id)` is false while a world has `soon: true` in universe.js. Every world is open today. For a world that is not built yet, its news,
goods and Underside are live, but gates, letters and the Atlas do not send anyone there. `U.gates()` skips it by itself: pass it in the list
now and its gate appears the day the flag is removed. Ids: neon-city, digital-wilds, shattered-expanse, crownlands,
pelagic-frontier, aetherreach, farpoint, land-of-the-gods (gift), balemarch.

## The opening
os/opening plays once on the very first visit: every world, the landing in the city, the oasis title, then up into the home screen's sky.
Its last picture is handed to OASIS.html (`oasis.arrive` in sessionStorage), which fades it off the same running sky (os/js/scene.js `OASIS.livingSky`).
It never opens a world by itself. A new place needs a shader in places.js (`O.K`, `P.name`, `TUNE`) and a shot in flight.js (`SHOTS`).
Settings has "Watch the opening". To replay the first visit: remove `oasis.opening.seen` and `oasis.opening.try` from localStorage.
