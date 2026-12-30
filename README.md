# CRAWL

**First-person desert survival & modular tracked-platform game** built with Three.js, Vite, TypeScript, and procedural Web Audio.

## Core Fantasy

Command a colossal, building-scale tracked mobile base grinding slowly across a vast, sun-scorched desert basin. Set your Crawler's throttle and heading from the forward Helm, then step off while the rig keeps rolling—leaping down the rear hydraulic ramp to scavenge **Scrap, Desert Timber, Hardened Alloy, Cloth, Fuel, Water, and Relics**, then return aboard to construct defensive walls, artillery cannons, crew quarters, armories, and smithy forges directly on your platform's plots.

## Key Features (v0.2.0)

- **Building-Scale Modular Tracked Platform (`2×2` → `4×4`)**: Start on a `20m × 20m` (`2×2` grid of `10m × 10m` buildable plots) Crawler elevated `4.4m` atop animated caterpillar treads, and expand through 5 chassis tiers up to a `40m × 40m` (`4×4`) Leviathan Sovereign.
- **On-Plot Building & 9 Constructible Structures** (`[E]` on any open deck plot or `[B]` Deck Architect):
  - **Deck Cannon**: Mountable first-person twin-barrel artillery + unmanned automatic perimeter fire.
  - **Bulwark Wall**: Rotatable `3.8m`-tall steel-and-timber rampart that **physically intercepts enemy gunfire** aimed at you and buildings behind it, plus boosts Hull Armor and storm shelter.
  - **Crew House**: Desert quarters granting Health/Hydration/Stamina recovery and a 3-minute **Well-Rested Recovery Buff** (`[E]`).
  - **Armory**: Craft & equip 4 distinct first-person weapons (*Scrap Carbine*, *Dune Scattergun*, *Rail Lance Rifle*, *Sun-Core Plasma Repeater*) and press ammo (`[E]`).
  - **Smithy Forge**: Forge 4 tiers of wearable desert **Armor** (*Drifter Rags* → *Scrap-Plate Vest* → *Sand-Steel Cuirass* → *Leviathan Exo-Plate*), hammer Reinforced Hull Plating, and repair damaged walls & buildings (`[E]`).
  - **Medical Center**, **Moisture Condenser**, **Fuel Refinery**, and **Cargo Silo** (+25% scavenged loot).
- **Scavenged Crafting Economy**: Harvest Scrap Steel, Desert Timber, Hardened Alloy, Woven Cloth, Diesel Fuel, Water, and Old-World Relics from wrecks, oases, raider camps, defeated enemies, and Outpost brokers.
- **Core Survival Simulation**: Manage Water/Hydration, Diesel Fuel, Crawler Hull Integrity, Building HP, Player Health, and dynamic **Haboob Sandstorms**.

## Controls

| Key | Action |
|---|---|
| `WASD` / `Shift` / `Space` | Move / Sprint / Jump |
| `Mouse` / `LMB` | Look / Fire Equipped Weapon or Manned Deck Cannon |
| `E` | Interact (Build on Empty Plot, Helm, Mount Cannon, Rest in House, Open Armory/Smithy, Scavenge, Trade) |
| `B` | Open Full Deck Plot Architect (Build, Rotate, Dismantle, Repair) |
| `1–4` | Switch Unlocked Crafted Weapons |
| `W` / `S` & `A` / `D` (at Helm) | Adjust Throttle (`REV / STOP / CREEP / CRUISE / FLANK`) & Steer Tracks |
| `TAB` | Desert Basin Radar Map, Chassis Expansions & Contracts |
| `Q` / `X` / `F` / `R` | Drink Water / Use Medkit / Weld Hull & Walls / Reload |
| `H` / `M` / `ESC` | Sound Crawler Foghorn / Mute Audio / Pause |

## Development

```bash
npm install
npm run dev      # Starts dev server on http://localhost:5181
npm test         # Runs Vitest simulation test suite
npm run build    # Typechecks and builds production bundle
```
