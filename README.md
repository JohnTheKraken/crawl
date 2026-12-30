# CRAWL

**First-person desert survival & modular tracked-platform game** built with Three.js, Vite, TypeScript, and procedural Web Audio.

## Core Fantasy

Command a colossal, building-scale tracked mobile base grinding slowly across a vast, sun-scorched desert basin. Set your Crawler's throttle and heading from the forward Helm, then step off while the rig keeps rolling—leaping down the rear hydraulic ramp to scavenge **Scrap, Desert Timber, Hardened Alloy, Cloth, Fuel, Water, and Relics**, then return aboard to construct defensive walls, artillery cannons, crew quarters, armories, and smithy forges directly on your platform's plots.

## Key Features (v0.6.0)

- **Megalithic 300%-Scale Tracked Platform (`2×2` → `4×4`)**:
  - Towering `16.5m`-high deck atop colossal `11.5m`-wide caterpillar treads, growing from `86m × 86m` (`2×2` Mk I) up to a `158m × 158m` (`4×4` Mk V) Leviathan Sovereign—kept to true human scale next to the `1.75m` player, Helm console, and Cargo Locker.
  - Features monumental **`~14m`-wide walkable steel avenues** between every `2.2×`-scaled deck building and wide **`~14m` outer perimeter boulevards** around all four edges inside the safety railings, plus a `36m`-long rear boarding ramp that adapts seamlessly to sloped dunes.
- **Rolling Desert Dunes & 50% Sparser Landmarks (`7.2 km × 7.2 km`)**:
  - Sculpted rolling sand dunes, windward ridges, elevated desert plateaus, and sunken valleys (`~76m` vertical floor relief) with 4-stop elevation terrain shading and crest-clearing Crawler pitch/roll suspension.
  - Preserves the vast `7.2 km` desert (`WORLD_RADIUS = 3600`) while cutting POI & world prop density by **50%** (`12` rare landmarks, `15` open-desert caches, `7` mesas, `75` scenic props) so discovering walled **120m Major Desert Towns** (*Ironspire Free City*, *Sunreach Grand Bazaar*), **68m Fortresses**, **Dead Caravans**, **Raid Sites**, **Bandit Camps**, **Rock Caves**, **Wrecks**, and **Oases** feels genuinely earned.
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
