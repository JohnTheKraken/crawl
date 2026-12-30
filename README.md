# CRAWL

**First-person desert survival & modular tracked-platform game** built with Three.js, Vite, TypeScript, and procedural Web Audio.

## Core Fantasy

Command a colossal, building-scale tracked mobile base grinding slowly across a vast, sun-scorched desert basin. Set your Crawler's throttle and heading from the forward Helm, then step off while the rig keeps rolling—leaping down the rear hydraulic ramp to scavenge derelict wrecks, trade at frontier outposts, and fend off Desert Raiders, Raider Sand-Skiffs, Dune Stalkers, and Sand Wurms before dehydration or a howling haboob sandstorm claims you.

## Key Features (v0.1.0)

- **Building-Scale Modular Tracked Platform (`2×2` → `4×4`)**: Start on a `20m × 20m` (`2×2` grid of `10m × 10m` plots) Crawler elevated `4.4m` atop animated caterpillar treads, and expand through 5 chassis tiers up to a `40m × 40m` (`4×4`) Leviathan Sovereign.
- **7 Constructible Deck Modules**: Deck Cannon (manual first-person artillery + unmanned auto-defense), Bulwark Wall, Medical Center, Moisture Condenser, Fuel Refinery, Cargo Silo, and Repair Workshop.
- **Core Survival Simulation**: Manage Water/Hydration, Diesel Fuel, Crawler Hull Integrity, Player Health, and dynamic **Haboob Sandstorms** that drop visibility and punish exposed scavengers.
- **Seamless Moving-Platform First-Person Play**: Walk freely across your moving deck, mount turrets, run down the rear boarding ramp onto the dunes, and sprint to intercept your creeping Crawler.
- **Living Desert World**: Trading Outposts, Derelict Wrecks, Mineral Oases, Raider Camps, Basin Radar Map, Contracts/Quests, and procedural Web Audio.

## Controls

| Key | Action |
|---|---|
| `WASD` / `Shift` / `Space` | Move / Sprint / Jump |
| `Mouse` / `LMB` | Look / Fire Scrap Carbine or Manned Deck Cannon |
| `E` | Interact (Take Helm, Mount Cannon, Use Module, Scavenge, Trade) |
| `W` / `S` & `A` / `D` (at Helm) | Adjust Throttle (`REV / STOP / CREEP / CRUISE / FLANK`) & Steer Tracks |
| `B` | Open Deck Architect Build Mode (while aboard Crawler) |
| `TAB` | Desert Basin Radar Map, Chassis Expansions & Contracts |
| `Q` / `X` / `F` / `R` | Drink Water / Use Medkit / Weld Hull Patch / Reload Carbine |
| `H` / `M` / `ESC` | Sound Crawler Foghorn / Mute Audio / Pause |

## Development

```bash
npm install
npm run dev      # Starts dev server on http://localhost:5181
npm test         # Runs Vitest simulation test suite
npm run build    # Typechecks and builds production bundle
```
