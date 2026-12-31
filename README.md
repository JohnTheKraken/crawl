# CRAWL

**First-person desert mobile-base survival & modular tracked-platform game** rebuilt natively in **Blender 4.0.2** & **Godot 4.8 Forward+ (Vulkan / D3D12)**.

> Previous Three.js web builds remain preserved in git history under tag `v0.8.0`.

## Core Fantasy

Command a colossal, building-scale tracked mobile base grinding across a 7.2 km sun-scorched desert basin. Set your Crawler's throttle and heading from the forward Helm, then step off while the rig keeps rolling—leaping down the rear dune-adapting hydraulic ramp to scavenge **Scrap, Desert Timber, Hardened Alloy, Cloth, Fuel, Water, Food, and Relics**, then return aboard to construct defensive walls, twin artillery cannons, crew quarters, armories, solar arrays, and smithy forges directly on your platform's plots.

## What's New in v1.0.0 (Blender + Godot 4.8 Forward+ Rebuild)

- **Native Godot 4.8 Forward+ Graphics**: Real-time **SDFGI** global illumination (sunlit sand bounce onto the Crawler underside), **Volumetric Fog** haboob sandstorms, **SSAO / SSIL / SSR**, ACES Filmic tonemapping + HDR bloom, **4-cascade 4096px soft PCF directional shadows**, and a **2048×1024 32-bit Cycles Nishita Desert Sky HDRI**.
- **20 Seamless 1024×1024 PBR + ORM + OpenGL Normal Material Sets (60 Maps)**: Per-pixel Ambient Occlusion, Roughness, Metallic edge wear, and crisp normal relief across every deck plate, rusted hull, corrugated roof, sandstone cliff, wind-rippled dune, cracked alkali salt flat, basalt cavern, and weapon receiver.
- **59 Beveled Blender 4.0.2 `.glb` Models & Cycles Volumetric VFX**: Rebuilt weapons, articulated enemies & bosses, all 10 deck modules, Crawler hero structures, 8 themed loot caches, 3 backpack tiers, and all 9 named POI landmarks, paired with Cycles 4×4 fireball flipbooks, shockwaves, welding sparks, diesel exhaust, and haboob GPU particles.
- **100% Feature Parity + Native Save/Load (`[F5]` / Pause Menu)**:
  - Timed ~50–70s on-deck scaffolding construction with rising structure & 3D progress gauge
  - 9 unique named landmarks with Boss Champions, Conquest Vault Packs, and Lore
  - Multi-fuel drive (`Gasoline / Bio-Fuel / Solar Electric / Relic Fusion`) & `2×2 → 4×4` Chassis expansions
  - Tarkov-style 2D grid inventory (`[I]`) + physical deployable 3D backpacks (`[G]`) + Cargo Locker offload
  - Physical sandstorm wind-shelter raycasting, sprint exhaustion hysteresis, interact movement-halt, and procedural PCM audio engine

## Controls

| Key | Action |
|---|---|
| `WASD` / `Shift` / `Space` | Move / Sprint / Jump |
| `Mouse` / `LMB` | Look / Fire Equipped Weapon or Manned Deck Cannon |
| `E` | Interact (Halts movement immediately — Helm, Caches, Packs, Locker, Scaffolds, Modules, Plots, Brokers) |
| `F` | Weld Targeted Scaffold or Field-Repair Hull & Deck Armor |
| `B` | Open Deck Architect (`Build / Rotate / Dismantle / Repair`) |
| `G` / `I` / `R` | Deploy Backpack on Ground / Open Tarkov 2D Grid Rig / Rotate Item (or Reload Weapon) |
| `V` | Switch Active Crawler Fuel Drive (`Gasoline / Bio-Fuel / Solar / Fusion`) |
| `1–4` | Switch Unlocked Crafted Weapons |
| `W/S` & `A/D` (at Helm) | Adjust Throttle (`REV / STOP / CREEP / CRUISE / FLANK`) & Steer Tracks |
| `TAB` | Basin Radar Map, Engine & Multi-Fuel Bay, Chassis Expansions & Contracts |
| `Q` / `C` / `X` / `H` / `M` | Drink Water / Eat Food / Use Medkit / Crawler Foghorn / Mute Audio |
| `F5` / `ESC` | Quick-Save Expedition / Pause & Menu |

## Development & Headless Build

```bash
# 1. Regenerate 1024px PBR textures & Blender 3D assets (optional)
python3 blender_scripts/generate_pbr_textures_v2.py
blender -b -P blender_scripts/build_weapons_enemies_loot.py
blender -b -P blender_scripts/build_modules_crawler.py
blender -b -P blender_scripts/build_world_props.py
blender -b -P blender_scripts/build_poi_architecture.py
blender -b -P blender_scripts/render_vfx_sheets.py
blender -b -P blender_scripts/render_desert_hdri.py

# 2. Import assets & run automated Godot 4.8 test suite
godot4 --headless --path . --import
godot4 --headless --path . --script res://tests/run_tests.gd

# 3. Export native Windows x86_64 release
godot4 --headless --path . --export-release "Windows Desktop" build/Crawl.exe
```
