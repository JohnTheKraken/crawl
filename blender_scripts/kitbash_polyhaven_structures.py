#!/usr/bin/env python3
"""
CRAWL v2.2.0 — Poly Haven CC0 Structure Kitbasher (Blender 4.0.2).
Imports our existing custom hero architecture .glb files (preserving 100% of their exact
collision dimensions, doorways, and Road Warrior x Waterworld 2K PBR material names) and
dresses their interiors & decks with authentic Poly Haven CC0 photogrammetry props:
  1. crawler/helm_cockpit.glb   — radio transceiver, spacecraft instrument, binoculars, gas mask, extinguisher, caged lights
  2. crawler/engine_v16.glb     — portable generator, power box, multimeter, fire extinguisher, propane tank
  3. crawler/engine_manifold.glb— dual propane & LPG tanks, utility box, pipe wrench
  4. modules/armory.glb         — 7.62 bolt-action rifle & service pistol on bench, ammo boxes, military crates, gas mask, caged light
  5. modules/smithy.glb         — tool cart, bench vice, sledgehammer, pipe wrench, propane torch, metal toolbox, barrel stove
  6. modules/house.glb          — vintage day bed, barrel stove, brass lantern, wooden crate, thermos, canned rations
  7. modules/medbay.glb         — vintage day bed, medical boxes, caged hanging light, metal desk
  8. modules/cargo.glb          — military crates, wooden crates, industrial storage cart, plastic crates, steel barrels, jerrycans
  9. modules/refinery.glb       — portable generator, power box, propane tanks, fuel drum & military jerrycans
 10. world/trade_kiosk.glb      — vintage radio transceiver, lantern, wooden crate, jerrycan, ration packs

Run via:
  blender --background --python blender_scripts/kitbash_polyhaven_structures.py
"""
import math
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from build_polyhaven_props import (
    REPO_ROOT,
    clear_scene,
    import_ph,
    export_glb,
)


def gd(gx: float, gy: float, gz: float) -> tuple[float, float, float]:
    """Convert Godot Y-up local coordinates (x, y, z) to Blender Z-up (x, -z, y)."""
    return (gx, -gz, gy)


def load_base_glb(rel_path: str):
    """Load existing hero .glb structure, stripping any prior PH_ kitbash meshes so script is idempotent."""
    clear_scene()
    full_path = os.path.join(REPO_ROOT, rel_path)
    bpy.ops.import_scene.gltf(filepath=full_path)
    # Remove previously kitbashed PH_ objects if re-running idempotently
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            has_ph = any(slot.material and slot.material.name.startswith("PH_") for slot in o.material_slots)
            if has_ph:
                bpy.data.objects.remove(o, do_unlink=True)
        elif o.type != "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)
    # Unparent remaining base meshes cleanly while preserving transforms
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
    for o in list(bpy.data.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)


def kitbash_all():
    print("=== CRAWL v2.2.0: Kitbashing 10 Hero Structures with Poly Haven CC0 Props ===")

    # ── 1. YELLOW SPLIT-LEVEL PANORAMIC BOW HELM (1:1 Human Scale) ───────────
    load_base_glb("assets/models/crawler/helm_cockpit.glb")
    # Forward Helm dashboard instruments (left & right of steering wheel, sitting atop y=-0.85+0.92=+0.07)
    import_ph("vintage_radio_transceiver", target_tris=1200, fit_max_dim=0.62, rot_euler=(0.0, 0.0, math.radians(-22)), offset=gd(-1.45, -0.05, -8.85))
    import_ph("vintage_spacecraft_instrument", target_tris=1100, fit_max_dim=0.48, rot_euler=(0.0, 0.0, math.radians(15)), offset=gd(-0.68, 0.14, -9.05))
    import_ph("vintage_binocular", target_tris=700, fit_max_dim=0.28, rot_euler=(0.0, 0.0, math.radians(38)), offset=gd(0.62, 0.14, -9.08))
    # Rear Helm bulkhead safety gear (flanking the x=[-2.3..+2.3] Engine Room door at z=+7.45, well clear of doorway!)
    import_ph("korean_fire_extinguisher_01", target_tris=800, fit_max_dim=0.88, offset=gd(-3.20, 0.02, 6.85))
    import_ph("old_gas_mask", target_tris=900, fit_max_dim=0.38, rot_euler=(0.0, 0.0, math.radians(180)), offset=gd(3.40, 0.02, 6.75))
    import_ph("metal_toolbox", target_tris=900, fit_max_dim=0.68, rot_euler=(0.0, 0.0, math.radians(14)), offset=gd(4.20, 0.02, 6.65))
    # Twin industrial caged ceiling lights mounted beneath Helm roof (y = 4.30)
    import_ph("caged_hanging_light", target_tris=900, fit_max_dim=0.95, offset=gd(-3.6, 3.35, 1.5), ground_z=True)
    import_ph("caged_hanging_light", target_tris=900, fit_max_dim=0.95, offset=gd(3.6, 3.35, 1.5), ground_z=True)
    export_glb("assets/models/crawler/helm_cockpit.glb", albedo_max=512, map_max=256)

    # ── 2. BELLY ENGINE ROOM: V16 DIESEL ENGINE SKID (1:1 Human Scale) ───────
    load_base_glb("assets/models/crawler/engine_v16.glb")
    import_ph("power_box_01", target_tris=1100, fit_max_dim=1.25, rot_euler=(0.0, 0.0, math.pi * 0.5), offset=gd(2.45, 0.15, 0.4))
    import_ph("portable_generator", target_tris=1500, fit_max_dim=1.35, rot_euler=(0.0, 0.0, 0.2), offset=gd(-2.15, 0.10, 2.05))
    import_ph("korean_fire_extinguisher_01", target_tris=700, fit_max_dim=0.92, offset=gd(2.35, 0.10, 2.30))
    import_ph("retro_multimeter", target_tris=600, fit_max_dim=0.45, rot_euler=(0.0, 0.0, 0.4), offset=gd(0.95, 1.95, 2.10))
    export_glb("assets/models/crawler/engine_v16.glb", albedo_max=512, map_max=256)

    # ── 3. BELLY ENGINE ROOM: FUEL MANIFOLD / GEARBOX SKID (1:1 Human Scale) ─
    load_base_glb("assets/models/crawler/engine_manifold.glb")
    import_ph("propane_tank", target_tris=1100, fit_max_dim=1.45, offset=gd(-1.85, 0.08, 1.05))
    import_ph("small_lpg_tank", target_tris=900, fit_max_dim=0.92, offset=gd(-1.15, 0.08, 1.35))
    import_ph("utility_box_01", target_tris=1000, fit_max_dim=1.45, rot_euler=(0.0, 0.0, math.pi), offset=gd(1.85, 0.08, 0.85))
    import_ph("pipe_wrench", target_tris=600, fit_max_dim=0.68, rot_euler=(0.0, 0.0, 0.65), offset=gd(0.35, 1.55, 0.95))
    export_glb("assets/models/crawler/engine_manifold.glb", albedo_max=512, map_max=256)

    # ── 4. DECK ARMORY WORKBENCH (Base Module Scale = 1/2.6x) ────────────────
    load_base_glb("assets/models/modules/armory.glb")
    # Real 7.62 rifle, service pistol (_a only), ammo box & gas mask laid cleanly on the workbench (y = 1.22, z = -2.30)!
    import_ph("bolt_action_rifle_7_62", target_tris=1800, exclude_substrings=["bullet"], fit_max_dim=1.55, rot_euler=(math.pi * 0.5, 0.0, 0.08), offset=gd(0.35, 1.23, -2.28))
    import_ph("service_pistol", target_tris=1200, keep_only_substrings=["_a", "loaded"], fit_max_dim=0.52, rot_euler=(math.pi * 0.5, 0.0, -0.35), offset=gd(-0.95, 1.23, -2.18))
    import_ph("old_gas_mask", target_tris=800, fit_max_dim=0.45, rot_euler=(0.0, 0.0, 0.4), offset=gd(1.85, 1.23, -2.25))
    import_ph("ammo_box", target_tris=700, fit_max_dim=0.72, rot_euler=(0.0, 0.0, 0.2), offset=gd(-2.60, 1.03, 1.50))
    import_ph("old_military_crate", target_tris=1200, keep_only_substrings=["_a"], fit_max_dim=1.65, rot_euler=(0.0, 0.0, 0.06), offset=gd(-2.55, 0.24, 2.85))
    export_glb("assets/models/modules/armory.glb", albedo_max=512, map_max=256)

    # ── 5. DECK SMITHY FORGE (Base Module Scale = 1/2.6x) ────────────────────
    load_base_glb("assets/models/modules/smithy.glb")
    # Tool cart, bench vice, sledgehammer, propane torch & metal toolbox beside hearth & anvil
    import_ph("tool_cart", target_tris=1400, fit_max_dim=1.65, rot_euler=(0.0, 0.0, -0.25), offset=gd(2.55, 0.02, 1.65))
    import_ph("bench_vice_01", target_tris=800, fit_max_dim=0.58, offset=gd(2.55, 1.20, 1.65))
    import_ph("sledgehammer_01", target_tris=700, fit_max_dim=1.15, rot_euler=(0.18, 0.24, 0.5), offset=gd(1.38, 0.02, 0.92))
    import_ph("propane_torch", target_tris=700, fit_max_dim=0.65, offset=gd(-0.45, 0.02, -1.65))
    import_ph("metal_toolbox", target_tris=800, fit_max_dim=0.82, rot_euler=(0.0, 0.0, 0.32), offset=gd(-2.55, 0.02, 2.55))
    export_glb("assets/models/modules/smithy.glb", albedo_max=512, map_max=256)

    # ── 6. DECK CREW HOUSE (Base Module Scale = 1/2.6x) ──────────────────────
    load_base_glb("assets/models/modules/house.glb")
    # Real field day bed overlay, barrel stove in corner, lantern & thermos on desk, food crate
    import_ph("barrel_stove", target_tris=1100, fit_max_dim=1.25, offset=gd(2.65, 0.28, 1.85))
    import_ph("Lantern_01", target_tris=700, fit_max_dim=0.48, offset=gd(1.75, 1.10, -2.05))
    import_ph("modified_thermos", target_tris=600, fit_max_dim=0.38, offset=gd(2.25, 1.10, -1.85))
    import_ph("russian_food_cans_01", target_tris=600, fit_max_dim=0.42, offset=gd(1.35, 1.10, -1.92))
    import_ph("wooden_crate_01", target_tris=900, fit_max_dim=1.05, rot_euler=(0.0, 0.0, 0.18), offset=gd(-2.45, 0.28, 2.15))
    export_glb("assets/models/modules/house.glb", albedo_max=512, map_max=256)

    # ── 7. DECK MEDBAY CLINIC (Base Module Scale = 1/2.6x) ───────────────────
    load_base_glb("assets/models/modules/medbay.glb")
    import_ph("medical_box", target_tris=900, fit_max_dim=0.72, rot_euler=(0.0, 0.0, 0.25), offset=gd(2.15, 2.26, -2.45))
    import_ph("medical_box", target_tris=900, fit_max_dim=0.68, rot_euler=(0.0, 0.0, -0.35), offset=gd(2.45, 0.22, 1.85))
    import_ph("metal_office_desk", target_tris=1100, fit_max_dim=1.85, rot_euler=(0.0, 0.0, math.pi * 0.5), offset=gd(2.45, 0.22, 0.15))
    import_ph("caged_hanging_light", target_tris=800, fit_max_dim=0.90, offset=gd(0.0, 2.95, 0.0))
    export_glb("assets/models/modules/medbay.glb", albedo_max=512, map_max=256)

    # ── 8. DECK CARGO BAY (Base Module Scale = 1/2.6x) ───────────────────────
    load_base_glb("assets/models/modules/cargo.glb")
    import_ph("old_military_crate", target_tris=1100, keep_only_substrings=["_a"], fit_max_dim=1.65, rot_euler=(0.0, 0.0, 0.15), offset=gd(-2.20, 2.88, 1.45))
    import_ph("wooden_military_crate", target_tris=1000, fit_max_dim=1.55, rot_euler=(0.0, 0.0, -0.22), offset=gd(-2.20, 2.88, -1.55))
    import_ph("industrial_storage_cart", target_tris=1300, fit_max_dim=1.65, rot_euler=(0.0, 0.0, 0.35), offset=gd(2.35, 0.02, 2.95))
    import_ph("barrel_03", target_tris=800, fit_max_dim=1.18, offset=gd(0.15, 0.02, -2.85))
    import_ph("metal_jerrycan", target_tris=800, fit_max_dim=0.68, rot_euler=(0.0, 0.0, 0.45), offset=gd(0.85, 0.02, -2.95))
    export_glb("assets/models/modules/cargo.glb", albedo_max=512, map_max=256)

    # ── 9. DECK FUEL REFINERY (Base Module Scale = 1/2.6x) ───────────────────
    load_base_glb("assets/models/modules/refinery.glb")
    import_ph("portable_generator", target_tris=1400, fit_max_dim=1.55, rot_euler=(0.0, 0.0, 0.35), offset=gd(0.15, 0.02, 2.45))
    import_ph("power_box_01", target_tris=900, fit_max_dim=1.15, offset=gd(-0.25, 0.02, -2.55))
    import_ph("propane_tank", target_tris=900, fit_max_dim=1.35, offset=gd(0.35, 0.02, 0.55))
    import_ph("barrel_03", target_tris=800, fit_max_dim=1.15, offset=gd(-2.75, 0.02, 0.45))
    import_ph("metal_jerrycan", target_tris=800, fit_max_dim=0.72, rot_euler=(0.0, 0.0, -0.4), offset=gd(-2.85, 0.02, 1.35))
    export_glb("assets/models/modules/refinery.glb", albedo_max=512, map_max=256)

    # ── 10. TOWN / OUTPOST TRADE KIOSK (1:1 Human Scale) ─────────────────────
    load_base_glb("assets/models/world/trade_kiosk.glb")
    import_ph("vintage_radio_transceiver", target_tris=1100, fit_max_dim=0.58, rot_euler=(0.0, 0.0, 0.32), offset=gd(-0.65, 1.05, 0.55))
    import_ph("Lantern_01", target_tris=700, fit_max_dim=0.45, offset=gd(0.75, 1.05, 0.62))
    import_ph("long_life_food", target_tris=600, fit_max_dim=0.42, offset=gd(0.15, 1.05, 0.58))
    import_ph("wooden_crate_01", target_tris=900, fit_max_dim=0.95, rot_euler=(0.0, 0.0, 0.25), offset=gd(1.65, 0.02, 0.35))
    import_ph("metal_jerrycan", target_tris=800, fit_max_dim=0.68, rot_euler=(0.0, 0.0, -0.35), offset=gd(-1.62, 0.02, 0.45))
    export_glb("assets/models/world/trade_kiosk.glb", albedo_max=512, map_max=256)

    print("=== Completed all 10 Poly Haven CC0 Kitbashed Structures! ===")


if __name__ == "__main__":
    kitbash_all()
