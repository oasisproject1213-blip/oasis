# OASIS multiplayer (0.3.0-dev)

Status: **working prototype, tested in a cloud sandbox with a software renderer. Not production, not public.**

## Using it
1. Open `OASIS.html`, enter any world.
2. Press **Alt+M** or click the multiplayer button in the right tray. A "Multiplayer" window opens.
3. Pick a callsign, then a mode:
   - **Same computer (tabs)**: no server. Open OASIS in two tabs/windows of the same browser, join the same lobby or
     use "Create private" in one and "Join code" in the other. One tab quietly acts as the host; keep that tab open
     and visible (browsers throttle hidden tabs). If the host tab closes, its private room is lost.
   - **Server**: `cd server && npm i ws && node oasis-server.mjs` (default `ws://localhost:2567/oasis`).
     Put the URL in the window. Friends on your LAN can use `ws://<your-ip>:2567/oasis`
     (set `OASIS_ORIGINS` / `HOST=0.0.0.0` env vars; see header of the file).
4. Join lobby = shared shard of up to 16 players. Create private = 6-letter room code to share.
5. Chat is in the window; incoming messages also pop up as toasts. Remote players appear as simple proxy avatars with name tags.

## What is shared
Position, heading, speed, height, movement kind (on foot, ground vehicle, air, water craft, ...), and a zone
(e.g. which planet) so you only see players in the same place. Chat. Nothing else: NPCs, weather, quests, OC credits
and inventory stay per-player. Remote avatars are generic shapes (figure / box / capsule / cone), not each world's real models.
FARPOINT: only on-foot players on a planet surface are shared; ships and space flight are hidden.

## Architecture
- `os/net/oasis-net.js`: generated client library (Session, interpolation, transports). `os/net/mp.js`: OS-level UI + avatars.
- Each world gets a ~40-line read-only **provider** (`worlds/<w>/<prefix>/mp.js`) that reads the player's pose from the
  world's existing debug handle and calls `OASIS.mp.provider({world, ctx(), local()})`. Worlds' own code is untouched.
- `server/oasis-server.mjs`: generated from `net-src`. The Hub is server-authoritative for what it relays:
  validates every message, caps speed per movement kind, clamps teleports (a one-off WARP flag is allowed once per 4 s),
  rate-limits, derives join/leave, caps connections per IP, kicks idle clients, checks the Origin header.
  Protocol: JSON v1 (see `net-src/packages/protocol/src/index.ts`).

## Security / hosting notes (read before putting this on the internet)
- GitHub Pages can host the **frontend only**. The server needs a separate Node host (a small VPS, Fly.io, Railway, Render...).
- The dev server has **no TLS, no accounts, no persistence**. Behind a public https page you need `wss://` (put it behind
  Caddy/nginx or a platform that terminates TLS). Callsigns are not identities. Do not treat it as production.
- The old public-MQTT idea from NEON DRIVE is **not** used and should not be considered production-ready.
- No economy/trading is shared. OC stays a local sandbox ledger (no crypto, NFTs, real money).

## Tested vs not tested
Tested (sandbox, software GL): Hub rules (36 checks), client Session/transports (24), two tabs over file:// (18),
real WebSocket server with origin `null` (7), and a per-world smoke test (`tests/worlds_smoke.cjs`): each of the 7 real world pages loads,
its provider returns a finite pose, and the avatar layer adds/hides/removes avatars in that world's real 3D scene (7/7 worlds pass).
Caveat: in the sandbox the worlds ran at under 1 frame/s, which starves network timers, so that smoke test drives the avatar layer with a fake
session; the live network flow was tested separately on a light page. A real two-player session inside a real world on a real GPU is still untested.
NOT tested: real GPUs, audio, phones, WAN latency, more than 2 real clients, packet loss, long sessions, other browsers than Chromium,
internet WebRTC/PeerJS (not implemented), whether each world's heading/vehicle detection feels right in real play.

## Next
Per-world avatar models; server-side shared world state (pickups, bosses); accounts (also moves OC off the browser);
WebRTC/relay for no-server play; proper deploy recipe with TLS.
