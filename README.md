# CRAWL

**First-person desert survival & modular tracked-platform game** built with Three.js, Vite, TypeScript, and procedural Web Audio.

## Core Fantasy

Command a colossal, building-scale tracked mobile base grinding slowly across a vast, sun-scorched desert basin. Set your Crawler's throttle and heading from the forward Helm, then step off while the rig keeps rolling—leaping down the rear hydraulic ramp to scavenge **Scrap, Desert Timber, Hardened Alloy, Cloth, Fuel, Water, and Relics**, then return aboard to construct defensive walls, artillery cannons, crew quarters, armories, and smithy forges directly on your platform's plots.

## Key Features (v0.7.0)

- **Timed Deck Building Construction (~50–70s) with Progress Bar & 3D Scaffolding**:
  - Lay blueprints on your `86m–158m` deck plots via `[E]` or `[B]` Deck Architect, then weld & construct them on deck (`[E]` or `[F]` at the scaffold) over ~1 minute with a live center-bottom progress bar, floating 3D world-space progress gauge, pulsing amber strobes, welding sparks, and rising structure geometry.
  - Progress is saved automatically if you step away to steer or fight Raiders, and canceling an unfinished blueprint refunds **100%** of materials!
- **9 Rare High-Stakes Landmarks (25% Sparser) with Champions, Lore & Conquest Rewards**:
  - Preserves the vast `7.2 km` rolling-dune basin while cutting POI & desert cache density another **25%** (`9` unique landmarks across all 9 archetypes: *Ironspire Free City*, *Rustgate Waystation*, *Stranded Salt Caravan*, *Jackal Ambush Wreckage*, *Iron-Gate Citadel*, *Scorch-Track Holdout*, *Whispering Basalt Cavern*, *Hulk of the "Red Mammoth"*, and *Amber Spring Oasis*).
  - Entering any landmark displays a live **POI Zone Objectives Banner** (`Hostiles Remaining`, `Caches Looted`, threat rating) and a **Boss Health Bar** for named POI Champions (*Warlord Korr the Ironclad*, *Scorch Captain Vex*, *Brood Matriarch Stalker*, etc.). Eliminating a garrison triggers a **Conquest Bounty**, spawns a **Vault Supply Pack**, marks the landmark `✓ CLEARED` on Radar & Compass, and logs field lore in `[TAB]`.
- **Megalithic 300%-Scale Tracked Platform (`2×2` → `4×4`) & Rolling Dunes**:
  - Towering `16.5m`-high deck (`86m × 86m` → `158m × 158m`) with `~14m` steel avenues, wide outer boulevards, and a `36m` dune-adapting rear boarding ramp traversing sculpted rolling sand dunes (`~76m` vertical relief).
- **Multi-Fuel Crawler Engine, Solar Panels & Tarkov Deployable Backpacks**:
  - Starts on scarce **Gasoline**; construct **Solar Panel Arrays** for free Level 1 `CREEP` on sunlight, adapt to **Bio-Fuel** or **Relic Fusion**, manage Food (`[C]`) & Water (`[Q]`), and deploy your physical 3D Tarkov grid backpack (`[G]`) to haul salvage home.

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
