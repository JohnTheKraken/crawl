# CRAWL

**First-person desert survival & modular tracked-platform game** built with Three.js, Vite, TypeScript, and procedural Web Audio.

## Core Fantasy

Command a colossal, building-scale tracked mobile base grinding slowly across a vast, sun-scorched desert basin. Set your Crawler's throttle and heading from the forward Helm, then step off while the rig keeps rolling—leaping down the rear hydraulic ramp to scavenge **Scrap, Desert Timber, Hardened Alloy, Cloth, Fuel, Water, and Relics**, then return aboard to construct defensive walls, artillery cannons, crew quarters, armories, and smithy forges directly on your platform's plots.

## Key Features (v0.4.0)

- **Multi-Fuel Crawler Engine & Solar Panel Array**:
  - Starts on scarce **Gasoline** that you must scavenge or refine (`14 Scrap + 4 Alloy`).
  - Construct a **Solar Panel Array** on your deck plots (`[B]`) to unlock **Solar Electric Drive**: Level 1 (1 panel) lets your Crawler move at lowest speed (`CREEP`) in sunlight with **zero gasoline burn**, while 2+ panels unlock `CRUISE` and larger daytime capacitor storage.
  - Adapt your engine in the **Engine & Multi-Fuel Bay** (`[TAB]`) to run on **Bio-Fuel** (brewed from Timber + Water) or an endgame **Relic Fusion Drive**, and switch drive modes anytime with `[V]`.
- **Vast 4.8 km Scarce Desert & Diverse Points of Interest**:
  - Traverse a wide, unforgiving **4.8 km × 4.8 km** desert basin where resources and fuel are genuinely scarce.
  - Navigate long stretches between **Dead Caravans**, **Raid Leftovers**, **Desert Fortresses**, **Bandit Camps**, **Natural Rock Caves** (natural sandstorm shelter!), **Derelict Wrecks**, **Desert Oases**, and **Frontier Outposts**.
- **Food, Water & Fuel Survival Simulation**: Manage **Nutrition (Food)** (`[C]`), **Hydration (Water)** (`[Q]`), scarce **Fuel**, Crawler Hull Integrity, Building HP, Player Health, and dynamic **Haboob Sandstorms**.
- **Deployable Escape-from-Tarkov–Style 2D Grid Backpack**: Drop your 3D backpack onto the sand or deck (`[G]`), search loot caches (`[E]`), rotate (`[R]`) and pack multi-cell items, strap your pack back on (`[E]`), loot/swap abandoned desert packs, and offload at the Deck Cargo Locker.
- **Building-Scale Modular Tracked Platform (`2×2` → `4×4`) & 10 Deck Buildings**: Construct **Solar Panel Arrays**, **Deck Cannons**, projectile-blocking **Bulwark Walls**, **Crew Houses**, **Armories**, **Smithy Forges**, **Medical Centers**, **Moisture Condensers**, **Fuel Refineries**, and **Cargo Silos** directly on deck plots (`[E]` / `[B]`).

## Controls

| Key | Action |
|---|---|
| `WASD` / `Shift` / `Space` | Move / Sprint / Jump |
| `Mouse` / `LMB` | Look / Fire Equipped Weapon or Manned Deck Cannon |
| `G` / `I` / `R` | Deploy Backpack on Ground / Open Tactical Rig & Grid / Rotate Held Item (or Reload) |
| `E` | Interact (Search Caches, Loot/Equip Packs, Cargo Locker, Build on Plot, Helm, Cannon, House, Armory, Smithy, Trade) |
| `B` | Open Full Deck Plot Architect (Build, Rotate, Dismantle, Repair) |
| `V` | Switch Active Crawler Fuel Drive (`Gasoline / Bio-Fuel / Solar / Fusion`) |
| `1–4` | Switch Unlocked Crafted Weapons |
| `W` / `S` & `A` / `D` (at Helm) | Adjust Throttle (`REV / STOP / CREEP / CRUISE / FLANK`) & Steer Tracks |
| `TAB` | Vast Basin Radar Map, Engine & Multi-Fuel Bay, Chassis Expansions & Contracts |
| `Q` / `C` / `X` / `F` | Drink Water / Eat Food / Use Medkit / Weld Hull & Walls |
| `H` / `M` / `ESC` | Sound Crawler Foghorn / Mute Audio / Pause |

## Development

```bash
npm install
npm run dev      # Starts dev server on http://localhost:5181
npm test         # Runs Vitest simulation test suite
npm run build    # Typechecks and builds production bundle
```
