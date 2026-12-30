# CRAWL

**First-person desert survival & modular tracked-platform game** built with Three.js, Vite, TypeScript, and procedural Web Audio.

## Core Fantasy

Command a colossal, building-scale tracked mobile base grinding slowly across a vast, sun-scorched desert basin. Set your Crawler's throttle and heading from the forward Helm, then step off while the rig keeps rolling—leaping down the rear hydraulic ramp to scavenge **Scrap, Desert Timber, Hardened Alloy, Cloth, Fuel, Water, and Relics**, then return aboard to construct defensive walls, artillery cannons, crew quarters, armories, and smithy forges directly on your platform's plots.

## Key Features (v0.5.0)

- **Colossal Street-Grid Tracked Platform (+30% Scale, `2×2` → `4×4`)**:
  - Towering `5.8m`-tall deck atop enlarged caterpillar treads, growing from `28.4m × 28.4m` (`2×2`) up to a `52.8m × 52.8m` (`4×4`) Leviathan Sovereign.
  - Features broad **`~4.0m` walkable steel streets** between every building plot and a wide **`~4.0m` outer perimeter promenade** around all four edges inside the safety railings.
- **Vast 7.2 km × 7.2 km Scarce Desert & Sprawling Major Desert Towns**:
  - Expanded 50% further (`WORLD_RADIUS = 3600`, over 40 sq km) so open desert crossings feel monumental and lonely.
  - Discover **3 sprawling 120m × 120m walled Major Desert Towns** (*Ironspire Free City*, *Sunreach Grand Bazaar*, *Basalt Spire Metropolis*) complete with cross-avenue boulevards, Town Hall radio spires, Market Pavilions, Fuel Depots, Aquifer Water Towers, Taverns, Foundries, Trade Brokers, sandstorm shelter, and district alley caches — alongside expanded **68m Desert Fortresses**, **Dead Caravans**, **Raid Leftovers**, **Bandit Camps**, **Natural Rock Caves**, **Derelict Wrecks**, **Oases**, and **Frontier Outposts**.
- **Multi-Fuel Crawler Engine & Solar Panel Array**:
  - Starts on scarce **Gasoline** (find or refine); build **Solar Panel Arrays** (`[B]`) to unlock **Solar Electric Drive** (Level 1 powers lowest `CREEP` speed on sunlight with zero gasoline burn; 2+ unlock `CRUISE`), or adapt your engine (`[TAB]`) to **Bio-Fuel** or **Relic Fusion** and switch drives anytime with `[V]`.
- **Food, Water & Fuel Survival + Deployable Tarkov 2D Grid Backpacks**: Manage Nutrition (`[C]`), Hydration (`[Q]`), scarce Fuel, and Haboob Sandstorms; drop your 3D backpack (`[G]`), rotate (`[R]`) and pack loot grids, strap it back on (`[E]`), loot/swap abandoned packs, and offload at the Deck Cargo Locker.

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
