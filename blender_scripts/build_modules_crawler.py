"""Generate high-detail Blender 4.0.2 GLB assets for all 10 Deck Modules & Crawler Hero Props.

All deck modules use exact base local coordinates matching src/game/collision.ts
before MODULE_SCALE (2.4) is applied in Three.js!
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (
    add_box,
    add_corrugated_panel,
    add_cylinder,
    add_sphere,
    add_torus,
    add_tube_along_points,
    add_wedge,
    export_glb,
    get_palette,
    render_preview,
    reset_scene,
)


# ─────────────────────────────────────────────────────────────────────────────
# 1. ALL 10 DECK MODULES (Base local coords; scaled by MODULE_SCALE in Three.js)
# ─────────────────────────────────────────────────────────────────────────────

def build_cannon():
    # Part A: Octagonal armored barbette base (y = 0..1.85)
    reset_scene()
    p = get_palette()
    add_cylinder("BasePlinth", 3.35, 3.85, 0.55, (0, 0.275, 0), segments=8, mat=p["dark_iron"], bevel=0.08)
    add_cylinder("BarbetteDrum", 3.15, 3.40, 1.35, (0, 1.15, 0), segments=12, mat=p["rust_plate"], bevel=0.06)
    add_torus("TurretRace", 3.05, 0.16, (0, 1.82, 0), major_seg=20, minor_seg=8, mat=p["steel"])
    for i in range(8):
        ang = (i / 8.0) * math.tau
        bx, bz = math.cos(ang) * 3.35, math.sin(ang) * 3.35
        add_box(f"Buttress_{i}", (0.55, 1.35, 0.72), (bx, 0.72, bz), (0, 0, -ang + math.pi / 2), mat=p["gunmetal"], bevel=0.05)
        add_cylinder(f"Bolt_{i}", 0.14, 0.14, 0.28, (bx * 0.92, 1.52, bz * 0.92), segments=6, mat=p["brass"])
    export_glb("modules/cannon_base.glb")

    # Part B: Rotating turret casemate (origin at y=1.85 pivot!)
    reset_scene()
    p = get_palette()
    add_box("CasemateCore", (3.65, 1.85, 4.10), (0, 0.98, 0.35), mat=p["gunmetal"], bevel=0.14, bevel_segments=2)
    add_wedge("FrontGlacis", 3.45, 1.65, 1.25, 0.35, (0, 0.92, -1.55), mat=p["rust_plate"])
    # Side reactive armor skirts & ammo bustle box
    for side in (-1, 1):
        add_box(f"SideSkirt_{side}", (0.28, 1.25, 3.45), (side * 1.92, 0.92, 0.45), mat=p["corrugated"], bevel=0.04)
        add_cylinder(f"SmokeLauncher_{side}", 0.16, 0.16, 0.65, (side * 1.75, 1.92, -0.55), (0.65, 0, side * -0.35), segments=8, mat=p["dark_iron"])
    add_box("AmmoBustle", (2.65, 1.25, 1.20), (0, 1.05, 2.65), mat=p["rust_heavy"], bevel=0.08)
    add_box("HazardBand", (2.72, 0.28, 1.26), (0, 0.56, 2.65), mat=p["hazard_yellow"])
    # Commander cupola + optical rangefinder + spotlight
    add_cylinder("Cupola", 0.72, 0.80, 0.48, (-0.75, 2.08, 0.45), segments=12, mat=p["steel"], bevel=0.05)
    add_box("Rangefinder", (1.25, 0.34, 0.42), (0.75, 2.08, -0.45), mat=p["brass"], bevel=0.04)
    add_cylinder("SpotLens", 0.22, 0.22, 0.12, (1.15, 2.08, -0.68), (math.pi / 2, 0, 0), segments=12, mat=p["glow_amber"])
    export_glb("modules/cannon_turret.glb")

    # Part C: Pitching twin artillery barrels (origin at barrelPitchGroup!)
    reset_scene()
    p = get_palette()
    add_box("Mantlet", (2.45, 1.15, 0.85), (0, 0.0, -0.15), mat=p["gunmetal"], bevel=0.10, bevel_segments=2)
    for bx in (-0.65, 0.65):
        # Heavy rifled main barrel + reinforced breech jacket
        add_cylinder(f"Jacket_{bx}", 0.38, 0.42, 2.1, (bx, 0, -1.25), (math.pi / 2, 0, 0), segments=14, mat=p["steel"], bevel=0.04)
        add_cylinder(f"Barrel_{bx}", 0.24, 0.32, 3.8, (bx, 0, -3.95), (math.pi / 2, 0, 0), segments=14, mat=p["dark_iron"])
        # Hydraulic recoil recuperator cylinder underneath
        add_cylinder(f"RecoilCyl_{bx}", 0.16, 0.16, 2.8, (bx, -0.36, -1.65), (math.pi / 2, 0, 0), segments=10, mat=p["brass"])
        # Heavy flanged artillery muzzle brake
        add_box(f"MuzzleBrake_{bx}", (0.64, 0.56, 0.88), (bx, 0, -5.65), mat=p["brass"], bevel=0.05)
        add_cylinder(f"Bore_{bx}", 0.20, 0.20, 0.92, (bx, 0, -5.68), (math.pi / 2, 0, 0), segments=12, mat=p["charred"])
    export_glb("modules/cannon_barrels.glb")
    render_preview("mod_cannon_barrels.png", 440, 320, 20, angle_deg=45, elev_deg=20)


def build_wall():
    reset_scene()
    p = get_palette()
    # Heavy sloped armored bulwark rampart matching [-4.75..4.75, -4.45..-2.6, 0..4.1]
    add_box("MainWallCore", (9.3, 3.7, 1.35), (0, 1.85, -3.55), mat=p["gunmetal"], bevel=0.08)
    add_corrugated_panel("FrontArmor", 9.0, 3.5, 0.18, 12, (0, 1.85, -4.22), mat=p["rust_plate"])
    # Sloped lower glacis skirt deflecting blasts
    add_wedge("LowerGlacis", 9.4, 1.55, 0.72, 0.15, (0, 0.78, -4.28), mat=p["dark_iron"])
    # Top hazard parapet trim & embrasure firing shields
    add_box("TopCap", (9.5, 0.32, 1.85), (0, 3.82, -3.52), mat=p["hazard_yellow"], bevel=0.04)
    # 4 heavy vertical I-beam buttresses bracing the rear
    for sx in (-3.6, -1.2, 1.2, 3.6):
        add_box(f"Buttress_{sx}", (0.62, 3.4, 2.25), (sx, 1.70, -2.35), mat=p["rust_heavy"], bevel=0.05)
        add_box(f"Flange_{sx}", (0.85, 3.4, 0.24), (sx, 1.70, -1.30), mat=p["steel"], bevel=0.03)
    # Elevated firing catwalk with wooden planks & steel edge rails
    add_box("CatwalkDeck", (9.0, 0.28, 2.45), (0, 1.36, -1.25), mat=p["wood_dark"], bevel=0.04)
    add_box("CatwalkFrame", (9.2, 0.20, 2.60), (0, 1.22, -1.25), mat=p["dark_iron"])
    # Sandbag firing nests atop the catwalk edge
    for bx in (-2.4, 0.0, 2.4):
        for stack_y in (2.42, 2.72):
            add_sphere(f"Sandbag_{bx}_{stack_y}", 0.42, (bx, stack_y, -2.65), (1.35, 0.45, 0.72), mat=p["canvas"])
    # Slanted overhead blast & sandstorm deflector visor + twin floodlights
    add_box("Visor", (9.5, 0.26, 4.3), (0, 3.98, -1.9), (-0.14, 0, 0), mat=p["rust_plate"], bevel=0.05)
    for lx in (-3.1, 3.1):
        add_box(f"FloodHousing_{lx}", (0.65, 0.34, 0.42), (lx, 4.24, -3.75), mat=p["dark_iron"], bevel=0.04)
        add_box(f"FloodLens_{lx}", (0.52, 0.22, 0.08), (lx, 4.24, -3.98), mat=p["glow_amber"])
    export_glb("modules/wall.glb")
    render_preview("mod_wall.png", 512, 384, 20, angle_deg=35, elev_deg=22)


def build_house():
    reset_scene()
    p = get_palette()
    # Timber plank floor foundation & porch step
    add_box("Floor", (8.2, 0.28, 8.2), (0, 0.14, 0), mat=p["wood_dark"], bevel=0.03)
    add_box("PorchStep", (3.2, 0.18, 1.15), (0, 0.09, 4.35), mat=p["wood_warm"], bevel=0.02)
    # Cabin walls matching exact collision.ts walk-in doorway x=[-1.25..1.25] at z=3.6
    add_box("BackWall", (8.0, 3.7, 0.42), (0, 1.98, -3.70), mat=p["wood_warm"], bevel=0.03)
    add_corrugated_panel("BackClad", 7.8, 3.4, 0.12, 10, (0, 1.98, -3.94), mat=p["rust_plate"])
    for sx in (-3.8, 3.8):
        add_box(f"SideWall_{sx}", (0.42, 3.7, 7.6), (sx, 1.98, 0), mat=p["wood_warm"], bevel=0.03)
        # Warm glowing cabin side windows with timber shutters
        add_box(f"WinFrame_{sx}", (0.54, 1.35, 1.85), (sx, 2.25, 0.2), mat=p["wood_dark"], bevel=0.03)
        add_box(f"WinGlow_{sx}", (0.58, 1.05, 1.52), (sx, 2.25, 0.2), mat=p["glow_amber"])
    for fx in (-2.55, 2.55):
        add_box(f"FrontWall_{fx}", (2.55, 3.7, 0.42), (fx, 1.98, 3.60), mat=p["wood_warm"], bevel=0.03)
        add_box(f"FrontTrim_{fx}", (0.28, 3.8, 0.52), (fx + (1.2 if fx < 0 else -1.2), 1.98, 3.60), mat=p["wood_dark"])
    add_box("DoorLintel", (2.8, 0.85, 0.52), (0, 3.42, 3.60), mat=p["wood_dark"], bevel=0.04)
    # Pitched corrugated metal roof + steel roof rafters + porch overhang posts
    add_box("RoofMain", (8.9, 0.34, 9.4), (0, 4.18, 0.35), (0.10, 0, 0), mat=p["corrugated"], bevel=0.05)
    add_box("RoofRidge", (9.1, 0.26, 0.55), (0, 4.65, -3.7), mat=p["rust_heavy"], bevel=0.03)
    for px in (-3.6, 3.6):
        add_cylinder(f"PorchPost_{px}", 0.14, 0.16, 3.75, (px, 1.95, 4.55), segments=8, mat=p["dark_iron"])
    # Hanging brass porch cage lantern
    add_cylinder("LanternCap", 0.26, 0.18, 0.14, (1.65, 3.35, 4.12), segments=8, mat=p["brass"])
    add_sphere("LanternGlow", 0.24, (1.65, 3.08, 4.12), (0.9, 1.25, 0.9), mat=p["glow_amber"])
    # Cozy interior steel bunk bed with mattress, pillow & blanket (matches [-3.35..-1.05, -3.3..0.9])
    add_box("BedFrame", (2.15, 0.55, 4.05), (-2.2, 0.48, -1.2), mat=p["dark_iron"], bevel=0.04)
    add_box("Mattress", (2.02, 0.30, 3.85), (-2.2, 0.88, -1.2), mat=p["canvas"], bevel=0.08, bevel_segments=2)
    add_box("Blanket", (2.06, 0.18, 2.55), (-2.2, 1.02, -0.65), mat=p["crimson_cloth"], bevel=0.06)
    add_box("Pillow", (1.45, 0.22, 0.65), (-2.2, 1.12, -2.55), mat=p["med_white"], bevel=0.08)
    # Interior chart desk + warm brass lamp (matches [1.0..3.25, -2.85..-1.35])
    add_box("DeskTop", (2.15, 0.16, 1.38), (2.1, 1.02, -2.1), mat=p["wood_warm"], bevel=0.03)
    for lx in (1.2, 3.0):
        for lz in (-2.65, -1.55):
            add_box(f"DeskLeg_{lx}_{lz}", (0.14, 0.92, 0.14), (lx, 0.54, lz), mat=p["wood_dark"])
    add_cylinder("LampBase", 0.16, 0.22, 0.48, (2.65, 1.32, -2.35), segments=10, mat=p["brass"])
    add_sphere("LampShade", 0.20, (2.65, 1.62, -2.35), mat=p["glow_amber"])
    # Cast-iron roof chimney flue
    add_cylinder("Chimney", 0.28, 0.34, 2.35, (-2.5, 5.15, -2.4), segments=10, mat=p["dark_iron"])
    add_cylinder("ChimneyCap", 0.46, 0.12, 0.24, (-2.5, 6.45, -2.4), segments=10, mat=p["rust_plate"])
    export_glb("modules/house.glb")
    render_preview("mod_house.png", 512, 384, 20, angle_deg=150, elev_deg=22)


def build_armory():
    reset_scene()
    p = get_palette()
    # Heavy bolted concrete-steel deck floor & reinforced armored bunker walls
    add_box("Floor", (8.5, 0.24, 8.2), (0, 0.12, 0), mat=p["dark_iron"])
    add_box("BackWall", (8.4, 3.9, 0.52), (0, 2.02, -3.80), mat=p["gunmetal"], bevel=0.05)
    add_corrugated_panel("BackRibs", 7.8, 3.5, 0.14, 10, (0, 2.02, -3.50), mat=p["corrugated"])
    for sx in (-4.0, 4.0):
        add_box(f"SideWall_{sx}", (0.52, 3.9, 7.6), (sx, 2.02, 0), mat=p["rust_plate"], bevel=0.05)
        add_box(f"SideTrim_{sx}", (0.58, 0.32, 7.7), (sx, 0.42, 0), mat=p["hazard_yellow"])
    # Vaulted industrial truss roof
    add_box("RoofMain", (8.9, 0.38, 8.4), (0, 4.18, 0), mat=p["rust_heavy"], bevel=0.06)
    add_box("RoofMonitor", (5.4, 0.72, 6.2), (0, 4.68, -0.3), mat=p["gunmetal"], bevel=0.08)
    # Heavy steel gunsmith workbench + bench vise (matches [-2.65..2.65, -3.15..-1.45])
    add_box("BenchTop", (5.15, 0.20, 1.58), (0, 1.12, -2.30), mat=p["steel"], bevel=0.04)
    add_box("BenchBase", (4.85, 0.96, 1.38), (0, 0.56, -2.30), mat=p["dark_iron"], bevel=0.04)
    add_box("Vise", (0.45, 0.36, 0.42), (-1.95, 1.38, -1.78), mat=p["med_red"], bevel=0.04)
    # Illuminated pegboard rifle rack on back wall holding 4 detailed rifles
    add_box("RackBoard", (5.0, 1.85, 0.22), (0, 2.48, -3.40), mat=p["wood_dark"], bevel=0.03)
    for rx in (-1.7, -0.58, 0.58, 1.7):
        add_box(f"WallGunBody_{rx}", (0.20, 1.05, 0.20), (rx, 2.42, -3.22), mat=p["alloy"], bevel=0.02)
        add_cylinder(f"WallGunBarrel_{rx}", 0.055, 0.065, 0.65, (rx, 3.10, -3.22), segments=8, mat=p["dark_iron"])
        add_box(f"WallGunGlow_{rx}", (0.08, 0.45, 0.22), (rx, 2.48, -3.20), mat=p["glow_cyan" if rx > 0 else "glow_amber"])
    # Banded ordnance ammo crates (matches collision.ts boxes)
    for idx, (cx, cz, cy) in enumerate(((-2.6, 1.5, 0.55), (2.6, 1.2, 0.55), (2.6, 2.55, 0.55), (2.6, 1.85, 1.55))):
        add_box(f"Crate_{idx}", (1.48, 0.96, 1.18), (cx, cy, cz), mat=p["canvas_olive"], bevel=0.05)
        add_box(f"CrateBand_{idx}", (1.54, 0.18, 1.24), (cx, cy + 0.22, cz), mat=p["hazard_yellow"])
    # Glowing orange Armory fascia marquee
    add_box("SignHousing", (3.8, 0.78, 0.45), (0, 4.68, 4.02), mat=p["dark_iron"], bevel=0.05)
    add_box("SignGlow", (3.4, 0.46, 0.16), (0, 4.68, 4.24), mat=p["glow_ember"])
    export_glb("modules/armory.glb")
    render_preview("mod_armory.png", 512, 384, 20, angle_deg=155, elev_deg=20)


def build_smithy():
    reset_scene()
    p = get_palette()
    # Heavy girder open-sided canopy & 4 corner posts (matches collision.ts posts)
    add_box("CanopyRoof", (8.8, 0.34, 8.4), (0, 4.42, 0), mat=p["corrugated"], bevel=0.05)
    add_box("CanopyBeamF", (8.6, 0.38, 0.32), (0, 4.12, 3.7), mat=p["rust_heavy"])
    add_box("CanopyBeamB", (8.6, 0.38, 0.32), (0, 4.12, -3.7), mat=p["rust_heavy"])
    for px, pz in ((-3.9, -3.7), (3.9, -3.7), (-3.9, 3.7), (3.9, 3.7)):
        add_box(f"Post_{px}_{pz}", (0.44, 4.35, 0.44), (px, 2.18, pz), mat=p["dark_iron"], bevel=0.03)
        add_box(f"PostFoot_{px}_{pz}", (0.68, 0.22, 0.68), (px, 0.11, pz), mat=p["rust_plate"])
    # Roaring blast coal forge hearth + blazing embers + tapered iron chimney hood (-1.8, -2.0)
    add_box("HearthMasonry", (3.2, 1.38, 2.6), (-1.8, 0.69, -2.0), mat=p["rust_heavy"], bevel=0.08)
    add_box("HearthRim", (3.35, 0.22, 2.75), (-1.8, 1.42, -2.0), mat=p["dark_iron"], bevel=0.04)
    add_sphere("MoltenCoals", 1.15, (-1.8, 1.56, -2.0), (1.05, 0.36, 0.85), mat=p["glow_ember"])
    add_cylinder("ExhaustHood", 0.56, 1.78, 3.2, (-1.8, 3.95, -2.0), (0, 0, math.pi / 4), segments=4, mat=p["dark_iron"], smooth=False)
    add_cylinder("FlueStack", 0.52, 0.62, 2.8, (-1.8, 6.65, -2.0), segments=10, mat=p["charred"])
    # Sculpted horned blacksmith anvil on banded timber block + forging hammer (0.6, 0.6)
    add_cylinder("AnvilStump", 0.64, 0.72, 0.84, (0.6, 0.42, 0.6), segments=12, mat=p["wood_dark"], bevel=0.04)
    add_torus("StumpBand", 0.68, 0.04, (0.6, 0.62, 0.6), major_seg=14, minor_seg=6, mat=p["dark_iron"])
    add_box("AnvilFoot", (1.05, 0.22, 0.62), (0.6, 0.94, 0.6), mat=p["gunmetal"], bevel=0.04)
    add_box("AnvilWaist", (0.72, 0.28, 0.42), (0.6, 1.14, 0.6), mat=p["gunmetal"], bevel=0.04)
    add_box("AnvilFace", (1.28, 0.24, 0.56), (0.55, 1.36, 0.6), mat=p["alloy"], bevel=0.03)
    add_cylinder("AnvilHorn", 0.04, 0.22, 0.65, (1.42, 1.36, 0.6), (0, math.pi / 2, 0), segments=10, mat=p["alloy"])
    add_cylinder("HammerHandle", 0.045, 0.045, 0.66, (0.55, 1.54, 0.58), (0, math.pi / 2, 0.45), segments=8, mat=p["wood_warm"])
    add_box("HammerHead", (0.20, 0.18, 0.34), (0.30, 1.56, 0.46), (0, 0, 0.45), mat=p["steel"], bevel=0.03)
    # Iron-hooped wooden quenching water tub (-1.9, 1.5)
    add_cylinder("QuenchTub", 0.62, 0.56, 1.24, (-1.9, 0.62, 1.5), segments=14, mat=p["wood_warm"], bevel=0.04)
    for ry in (0.32, 0.92):
        add_torus(f"TubHoop_{ry}", 0.61, 0.035, (-1.9, ry, 1.5), major_seg=14, minor_seg=6, mat=p["dark_iron"])
    add_cylinder("QuenchWater", 0.56, 0.56, 0.06, (-1.9, 1.18, 1.5), segments=14, mat=p["tank_blue"])
    # Sculpted armor mannequin stand with forged alloy cuirass & pauldrons (2.5, -1.6)
    add_cylinder("StandBase", 0.55, 0.62, 0.16, (2.5, 0.08, -1.6), segments=10, mat=p["wood_dark"])
    add_cylinder("StandPole", 0.12, 0.14, 2.25, (2.5, 1.15, -1.6), segments=8, mat=p["wood_warm"])
    add_box("Cuirass", (1.05, 1.12, 0.62), (2.5, 1.68, -1.6), mat=p["alloy"], bevel=0.14, bevel_segments=2)
    for side in (-1, 1):
        add_sphere(f"Pauldron_{side}", 0.34, (2.5 + side * 0.68, 2.02, -1.6), (0.95, 0.85, 1.05), mat=p["brass"])
    add_sphere("HelmDisplay", 0.32, (2.5, 2.48, -1.6), mat=p["gunmetal"])
    export_glb("modules/smithy.glb")
    render_preview("mod_smithy.png", 512, 384, 20, angle_deg=145, elev_deg=22)


def build_medbay():
    reset_scene()
    p = get_palette()
    # Floor & corrugated armored lower bulkheads + arched desert canvas roof
    add_box("Floor", (8.2, 0.22, 8.2), (0, 0.11, 0), mat=p["steel"])
    add_box("BackWall", (8.2, 3.65, 0.42), (0, 1.92, -3.90), mat=p["canvas"], bevel=0.04)
    for sx in (-3.9, 3.9):
        add_box(f"SideWall_{sx}", (0.42, 3.65, 8.0), (sx, 1.92, 0), mat=p["corrugated"], bevel=0.04)
        add_box(f"SideStripe_{sx}", (0.48, 0.32, 7.8), (sx, 2.55, 0), mat=p["med_white"])
    # Arched tensioned medical canopy roof with steel rib hoops
    add_box("CanopyDeck", (8.6, 0.35, 8.6), (0, 3.95, 0), mat=p["med_white"], bevel=0.10, bevel_segments=2)
    for rz in (-3.6, -1.2, 1.2, 3.6):
        add_box(f"RoofRib_{rz}", (8.8, 0.44, 0.26), (0, 4.02, rz), mat=p["dark_iron"])
    # Bold illuminated Red Cross hospital beacon on front fascia
    add_box("CrossBoard", (3.2, 3.0, 0.28), (0, 4.85, 4.08), mat=p["med_white"], bevel=0.06)
    add_box("CrossH", (2.35, 0.68, 0.18), (0, 4.85, 4.26), mat=p["glow_red"], bevel=0.03)
    add_box("CrossV", (0.68, 2.35, 0.18), (0, 4.85, 4.26), mat=p["glow_red"], bevel=0.03)
    # Articulated steel field cot + IV drip stand (matches [-2.95..-0.65, -3.05..1.05])
    add_box("CotFrame", (2.15, 0.55, 3.95), (-1.8, 0.42, -1.0), mat=p["alloy"], bevel=0.04)
    add_box("CotMattress", (2.05, 0.26, 3.80), (-1.8, 0.80, -1.0), mat=p["med_white"], bevel=0.08, bevel_segments=2)
    add_cylinder("IVPole", 0.05, 0.06, 2.45, (-0.85, 1.35, -2.55), segments=8, mat=p["chrome"])
    add_box("IVBag", (0.24, 0.36, 0.12), (-0.85, 2.35, -2.42), mat=p["glow_cyan"], bevel=0.04)
    # Medical supply cabinet with glowing cyan vital monitor (matches [1.35..3.05, -3.05..-1.95])
    add_box("MedCabinet", (1.62, 2.15, 1.02), (2.2, 1.18, -2.5), mat=p["med_white"], bevel=0.06)
    add_box("MedScreen", (1.12, 0.68, 0.10), (2.2, 1.65, -1.96), mat=p["glow_cyan"])
    add_box("MedCrossCab", (0.45, 0.14, 0.08), (2.2, 0.72, -1.96), mat=p["med_red"])
    add_box("MedCrossCabV", (0.14, 0.45, 0.08), (2.2, 0.72, -1.96), mat=p["med_red"])
    export_glb("modules/medbay.glb")
    render_preview("mod_medbay.png", 512, 384, 20, angle_deg=155, elev_deg=20)


def build_condenser():
    # Static tower + condenser coils + dual blue water cisterns
    reset_scene()
    p = get_palette()
    # Heavy steel tripod base & central lattice mast
    add_cylinder("MastBase", 0.65, 0.95, 0.75, (0, 0.38, 0), segments=8, mat=p["dark_iron"], bevel=0.05)
    add_cylinder("MainMast", 0.28, 0.46, 9.2, (0, 4.6, 0), segments=10, mat=p["steel"])
    for gy in (2.2, 4.5, 6.8):
        add_torus(f"MastRing_{gy}", 0.52, 0.06, (0, gy, 0), major_seg=12, minor_seg=6, mat=p["brass"])
    # Copper condenser spiral cooling fins & manifold pipes
    for cy in (2.6, 3.0, 3.4, 3.8):
        add_torus(f"CopperCoil_{cy}", 0.72, 0.09, (0, cy, 0), major_seg=16, minor_seg=8, mat=p["copper"])
    # Dual pressurized blue water cisterns at (±2.3, 1.6)
    for tx in (-2.3, 2.3):
        add_cylinder(f"TankBase_{tx}", 1.48, 1.58, 0.35, (tx, 0.18, 1.6), segments=12, mat=p["dark_iron"])
        add_cylinder(f"TankBody_{tx}", 1.36, 1.36, 2.95, (tx, 1.72, 1.6), segments=18, mat=p["tank_blue"], bevel=0.08)
        add_sphere(f"TankDome_{tx}", 1.32, (tx, 3.16, 1.6), (1.0, 0.38, 1.0), mat=p["tank_blue"])
        for ry in (1.0, 2.35):
            add_torus(f"TankBand_{tx}_{ry}", 1.40, 0.06, (tx, ry, 1.6), major_seg=18, minor_seg=6, mat=p["steel"])
        add_box(f"SightGlass_{tx}", (0.18, 1.45, 0.14), (tx, 1.72, 2.98), mat=p["glow_cyan"], bevel=0.03)
        add_tube_along_points(
            f"FeedPipe_{tx}",
            [(0, 2.4, 0), (tx * 0.5, 2.4, 0.8), (tx, 2.4, 1.6)],
            0.14,
            segments=8,
            mat=p["copper"],
        )
    export_glb("modules/condenser.glb")

    # Separate rotating/fluttering sail vanes mounted at y=6.2
    reset_scene()
    p = get_palette()
    add_cylinder("Hub", 0.48, 0.48, 0.72, (0, 0, 0), segments=12, mat=p["brass"])
    for i in range(4):
        ang = (i / 4.0) * math.tau
        ca, sa = math.cos(ang), math.sin(ang)
        add_box(f"Spar_{i}", (3.1, 0.14, 0.14), (ca * 1.55, 0.0, sa * 1.55), (0, 0, -ang), mat=p["wood_dark"])
        add_box(f"SailVane_{i}", (2.65, 3.85, 0.08), (ca * 1.72, 0.0, sa * 1.72), (0.28, 0, -ang), mat=p["canvas"], bevel=0.02)
    export_glb("modules/condenser_sails.glb")
    render_preview("mod_condenser_sails.png", 440, 320, 20, angle_deg=35, elev_deg=22)


def build_refinery():
    reset_scene()
    p = get_palette()
    # Tall tiered distillation cracker column at (-1.6, -1.2)
    add_cylinder("TowerBase", 1.75, 1.95, 1.2, (-1.6, 0.6, -1.2), segments=12, mat=p["dark_iron"])
    add_cylinder("TowerMain", 1.28, 1.62, 6.6, (-1.6, 4.2, -1.2), segments=14, mat=p["rust_plate"], bevel=0.06)
    add_sphere("TowerCap", 1.24, (-1.6, 7.55, -1.2), (1.0, 0.55, 1.0), mat=p["gunmetal"])
    for cy in (2.8, 5.4):
        add_torus(f"CatwalkRing_{cy}", 1.88, 0.14, (-1.6, cy, -1.2), major_seg=16, minor_seg=6, mat=p["steel"])
    # Twin banded yellow industrial fuel silos at (2.1, -1.2) and (2.1, 2.3)
    for sz in (-1.2, 2.3):
        add_cylinder(f"SiloBase_{sz}", 1.68, 1.75, 0.35, (2.1, 0.18, sz), segments=14, mat=p["dark_iron"])
        add_cylinder(f"SiloDrum_{sz}", 1.58, 1.58, 3.35, (2.1, 1.92, sz), segments=18, mat=p["tank_yellow"], bevel=0.08)
        for ry in (1.1, 2.75):
            add_torus(f"SiloBand_{sz}_{ry}", 1.62, 0.06, (2.1, ry, sz), major_seg=18, minor_seg=6, mat=p["hazard_black"])
        add_tube_along_points(
            f"CrackPipe_{sz}",
            [(-1.6, 4.2, -1.2), (0.3, 4.2, sz * 0.5), (2.1, 3.65, sz)],
            0.18,
            segments=8,
            mat=p["copper"],
        )
    # Cast-iron roaring firebox furnace at (-1.6, 2.1)
    add_box("FurnaceBox", (2.05, 1.55, 2.05), (-1.6, 0.85, 2.1), mat=p["dark_iron"], bevel=0.08)
    add_box("FireboxGlow", (1.35, 0.72, 0.16), (-1.6, 0.78, 3.12), mat=p["glow_ember"])
    add_cylinder("FurnaceFlue", 0.32, 0.38, 3.4, (-1.6, 3.25, 2.1), segments=10, mat=p["charred"])
    export_glb("modules/refinery.glb")
    render_preview("mod_refinery.png", 512, 384, 20, angle_deg=35, elev_deg=24)


def build_cargo():
    reset_scene()
    p = get_palette()
    # Left heavy corrugated ISO container (-2.2, 0) matching [-3.95..-0.45, -3.65..3.65]
    add_box("Cont1Core", (3.35, 2.85, 7.15), (-2.2, 1.45, 0), mat=p["rust_plate"], bevel=0.06)
    for side in (-1, 1):
        add_corrugated_panel(f"Cont1Side_{side}", 6.6, 2.45, 0.12, 10, (-2.2 + side * 1.70, 1.45, 0), (0, 0, math.pi / 2), mat=p["rust_heavy"])
    add_box("Cont1FrameF", (3.48, 2.96, 0.24), (-2.2, 1.48, 3.55), mat=p["dark_iron"])
    add_box("Cont1FrameB", (3.48, 2.96, 0.24), (-2.2, 1.48, -3.55), mat=p["dark_iron"])
    # Right corrugated container (+2.2, -0.6) matching [0.55..3.85, -3.35..2.15]
    add_box("Cont2Core", (3.15, 2.55, 5.35), (2.2, 1.30, -0.6), mat=p["canvas_olive"], bevel=0.06)
    for side in (-1, 1):
        add_corrugated_panel(f"Cont2Side_{side}", 4.9, 2.2, 0.12, 8, (2.2 + side * 1.60, 1.30, -0.6), (0, 0, math.pi / 2), mat=p["corrugated"])
    # Strapped tarp cargo bundle on top of container 2
    add_box("RoofCargo", (2.2, 0.85, 3.2), (2.2, 2.98, -0.6), mat=p["canvas"], bevel=0.14, bevel_segments=2)
    # Industrial yellow-and-black A-frame overhead gantry crane + hoist trolley + forged hook
    for gx in (-4.15, 4.15):
        add_box(f"GantryLegF_{gx}", (0.42, 5.8, 0.42), (gx, 2.9, 0.75), (-0.12, 0, 0), mat=p["hazard_yellow"], bevel=0.03)
        add_box(f"GantryLegB_{gx}", (0.42, 5.8, 0.42), (gx, 2.9, -0.75), (0.12, 0, 0), mat=p["hazard_yellow"], bevel=0.03)
        add_box(f"GantryFoot_{gx}", (0.85, 0.24, 2.15), (gx, 0.12, 0), mat=p["dark_iron"])
    add_box("GantryGirder", (9.1, 0.68, 0.78), (0, 5.75, 0), mat=p["hazard_yellow"], bevel=0.06)
    add_box("GantryStripe", (9.15, 0.24, 0.82), (0, 5.75, 0), mat=p["hazard_black"])
    add_box("Trolley", (1.35, 0.75, 1.05), (0, 5.15, 0), mat=p["gunmetal"], bevel=0.05)
    add_cylinder("HoistCable", 0.05, 0.05, 1.65, (0, 4.15, 0), segments=8, mat=p["steel"])
    add_torus("CraneHook", 0.28, 0.075, (0, 3.22, 0), (math.pi / 2, 0, 0), major_seg=14, minor_seg=6, arc_angle=math.pi * 1.45, mat=p["brass"])
    export_glb("modules/cargo.glb")
    render_preview("mod_cargo.png", 512, 384, 20, angle_deg=40, elev_deg=22)


def build_solar():
    reset_scene()
    p = get_palette()
    # Heavy ribbed capacitor battery bank matching [-2.8..2.8, -2.6..2.6]
    add_box("BatteryCore", (4.7, 1.52, 4.05), (0, 0.76, 0), mat=p["gunmetal"], bevel=0.10, bevel_segments=2)
    add_box("HazardCollar", (4.92, 0.24, 4.26), (0, 1.56, 0), mat=p["hazard_yellow"], bevel=0.03)
    # Radiator cooling fins on sides + glowing cyan charge level bars front & back
    for sx in (-2.42, 2.42):
        for fz in (-1.4, -0.7, 0.0, 0.7, 1.4):
            add_box(f"Fin_{sx}_{fz}", (0.24, 1.15, 0.14), (sx, 0.76, fz), mat=p["steel"])
    for sz in (-2.08, 2.08):
        add_box(f"ChargeBar_{sz}", (2.8, 0.34, 0.10), (0, 0.98, sz), mat=p["glow_cyan"])
    # 4 hydraulic support stanchions & tilt truss frame
    for px, pz in ((-2.05, -1.75), (2.05, -1.75), (-2.05, 1.75), (2.05, 1.75)):
        add_cylinder(f"Stanchion_{px}_{pz}", 0.16, 0.22, 2.85, (px, 1.45, pz), segments=10, mat=p["rust_plate"])
        add_cylinder(f"Piston_{px}_{pz}", 0.10, 0.10, 0.95, (px, 2.65, pz), segments=10, mat=p["chrome"])
    # Tilted 2x2 photovoltaic mirror array at y=3.25 tilted -0.24 rad (faces sun!)
    tilt = -0.24  # Blender X rot corresponding to Three.js +0.24 X rot
    add_box("RackFrame", (8.4, 0.20, 7.4), (0, 3.15, 0), (tilt, 0, 0), mat=p["alloy"], bevel=0.04)
    # Normal to RackFrame in Three.js (y, z) for Blender rot_x = tilt: n = (cos(tilt), sin(tilt))
    # Tangent along Three.js +Z (Blender -Y) after rot_x = tilt: u = (-sin(tilt), cos(tilt))
    for px in (-2.02, 2.02):
        for pz in (-1.78, 1.78):
            cy = 3.15 + 0.17 * math.cos(tilt) - pz * math.sin(tilt)
            cz = 0.17 * math.sin(tilt) + pz * math.cos(tilt)
            add_box(f"SolarPanel_{px}_{pz}", (3.65, 0.12, 3.18), (px, cy, cz), (tilt, 0, 0), mat=p["solar_cell"], bevel=0.03)
            # Silver aluminum busbar cross-lines flush atop each solar panel
            by = 3.15 + 0.24 * math.cos(tilt) - pz * math.sin(tilt)
            bz = 0.24 * math.sin(tilt) + pz * math.cos(tilt)
            add_box(f"BusH_{px}_{pz}", (3.62, 0.04, 0.07), (px, by, bz), (tilt, 0, 0), mat=p["chrome"])
            add_box(f"BusV_{px}_{pz}", (0.07, 0.04, 3.14), (px, by, bz), (tilt, 0, 0), mat=p["chrome"])
    export_glb("modules/solar.glb")
    render_preview("mod_solar.png", 512, 384, 20, angle_deg=35, elev_deg=26)


# ─────────────────────────────────────────────────────────────────────────────
# 2. CRAWLER CHASSIS HERO PROPS
# ─────────────────────────────────────────────────────────────────────────────

def build_crawler_props():
    # A. Command Bridge Pavilion & Helm Console (origin at helmLocalPos!)
    reset_scene()
    p = get_palette()
    # Armored raised deck platform
    add_box("BridgePlinth", (7.6, 0.22, 5.2), (0, 0.11, -0.2), mat=p["dark_iron"], bevel=0.04)
    # Angled armored steel bridge canopy roof + solar/radar mast + front floodlights
    add_box("BridgeRoof", (7.6, 0.44, 5.2), (0, 4.35, -0.3), (-0.06, 0, 0), mat=p["rust_plate"], bevel=0.08)
    add_box("RoofVisor", (7.8, 0.24, 1.05), (0, 4.22, -3.15), (0.35, 0, 0), mat=p["hazard_yellow"], bevel=0.03)
    for lx in (-2.6, 0.0, 2.6):
        add_box(f"Spot_{lx}", (0.65, 0.34, 0.36), (lx, 4.68, -2.75), mat=p["dark_iron"])
        add_box(f"SpotGlow_{lx}", (0.52, 0.22, 0.08), (lx, 4.68, -2.96), mat=p["glow_amber"])
    for sx, sz in ((-3.3, -2.3), (3.3, -2.3), (-3.3, 1.7), (3.3, 1.7)):
        add_cylinder(f"BridgePillar_{sx}_{sz}", 0.16, 0.20, 4.3, (sx, 2.18, sz), segments=10, mat=p["gunmetal"])
    # Heavy slanted steel Helm Console binnacle
    add_box("ConsoleBase", (3.5, 1.25, 1.48), (0, 0.72, 0.0), mat=p["gunmetal"], bevel=0.08, bevel_segments=2)
    add_box("ConsoleDash", (3.2, 0.45, 0.92), (0, 1.38, -0.18), (0.55, 0, 0), mat=p["dark_iron"], bevel=0.04)
    # Illuminated desert radar & engine telemetry screens
    add_box("RadarScreen", (1.22, 0.44, 0.08), (-0.82, 1.44, 0.22), (0.62, 0, 0), mat=p["glow_amber"])
    add_box("EngineScreen", (0.72, 0.38, 0.08), (0.0, 1.48, 0.14), (0.62, 0, 0), mat=p["glow_cyan"])
    # Spoked Brass Ship's Helm Wheel
    add_torus("HelmWheel", 0.50, 0.06, (0, 1.46, 0.56), (math.pi / 2 - 0.42, 0, 0), major_seg=20, minor_seg=8, mat=p["brass"])
    add_cylinder("HelmHub", 0.12, 0.14, 0.22, (0, 1.46, 0.50), (math.pi / 2 - 0.42, 0, 0), segments=10, mat=p["brass"])
    for sp in range(6):
        ang = (sp / 6.0) * math.tau
        add_cylinder(
            f"Spoke_{sp}", 0.028, 0.028, 1.18,
            (0, 1.46, 0.56),
            (-0.42, ang, 0),
            segments=6,
            mat=p["wood_warm"],
        )
    # Twin industrial brass & crimson throttle levers
    for tx, col in ((0.92, "med_red"), (1.16, "brass")):
        add_box(f"ThrottleSlot_{tx}", (0.14, 0.14, 0.52), (tx, 1.38, 0.14), mat=p["dark_iron"])
        add_cylinder(f"ThrottleArm_{tx}", 0.035, 0.035, 0.54, (tx, 1.58, 0.12), (-0.28, 0, 0), segments=8, mat=p["steel"])
        add_sphere(f"ThrottleKnob_{tx}", 0.085, (tx, 1.82, 0.04), mat=p[col])
    export_glb("crawler/helm_bridge.glb")
    render_preview("crawler_helm_bridge.png", 512, 384, 20, angle_deg=145, elev_deg=22)

    # B. Deck Cargo Intake Locker Terminal (origin at cargoLockerLocalPos!)
    reset_scene()
    p = get_palette()
    add_box("LockerBase", (2.75, 1.92, 1.58), (0, 0.96, 0), mat=p["gunmetal"], bevel=0.08, bevel_segments=2)
    add_box("HazardCrown", (2.86, 0.28, 1.68), (0, 1.98, 0), mat=p["hazard_yellow"], bevel=0.04)
    add_box("IntakeChute", (1.85, 0.65, 1.15), (0, 2.38, 0.08), mat=p["rust_plate"], bevel=0.05)
    add_box("ManifestScreen", (1.32, 0.64, 0.10), (0, 1.28, -0.82), mat=p["glow_cyan"])
    add_cylinder("StatusBeacon", 0.18, 0.22, 0.34, (1.12, 2.26, -0.45), segments=10, mat=p["glow_green"])
    export_glb("crawler/cargo_locker.glb")

    # C. Colossal 22m Diesel Exhaust Stack (origin at deck base!)
    reset_scene()
    p = get_palette()
    add_cylinder("FlangeBase", 2.05, 2.35, 1.4, (0, 0.7, 0), segments=12, mat=p["dark_iron"], bevel=0.08)
    add_cylinder("MainStack", 1.12, 1.62, 20.5, (0, 10.6, 0), segments=14, mat=p["gunmetal"])
    add_cylinder("HeatShroud", 1.68, 1.78, 9.5, (0, 6.2, 0), segments=12, mat=p["rust_heavy"])
    for ry in (3.5, 7.5, 11.5, 16.0, 20.2):
        add_torus(f"Collar_{ry}", 1.55 - ry * 0.018, 0.14, (0, ry, 0), major_seg=14, minor_seg=6, mat=p["steel"])
    add_cylinder("RainCap", 1.42, 1.42, 0.22, (0.25, 21.35, 0), (0, 0.32, 0), segments=12, mat=p["dark_iron"])
    add_torus("EmberLip", 1.08, 0.10, (0, 20.75, 0), major_seg=14, minor_seg=6, mat=p["glow_ember"])
    export_glb("crawler/exhaust_stack.glb")

    # D. Soaring 42m Crawler Lattice Radio Mast (origin at deck base!)
    reset_scene()
    p = get_palette()
    add_cylinder("MastPedestal", 1.55, 2.15, 2.2, (0, 1.1, 0), segments=8, mat=p["dark_iron"], bevel=0.1)
    # 4 tapering steel lattice legs
    for sx in (-1, 1):
        for sz in (-1, 1):
            add_tube_along_points(
                f"Leg_{sx}_{sz}",
                [(sx * 1.15, 1.8, sz * 1.15), (sx * 0.72, 22.0, sz * 0.72), (sx * 0.38, 42.0, sz * 0.38)],
                [0.18, 0.14, 0.10],
                segments=6,
                mat=p["rust_plate"],
            )
    for hy in (8, 16, 24, 32, 39):
        t = hy / 42.0
        w = 2.3 * (1.0 - t * 0.65)
        add_box(f"RingFrame_{hy}", (w, 0.24, w), (0, hy, 0), mat=p["steel"])
    # Cross-arms, parabolic radar dish & glowing amber navigation beacon cage
    add_box("CrossArm", (8.8, 0.32, 0.32), (0, 34.5, 0), mat=p["gunmetal"])
    add_cylinder("RadarDish", 2.2, 0.45, 0.85, (1.6, 27.5, -1.2), (math.pi / 2 + 0.25, 0, -0.35), segments=14, mat=p["alloy"])
    add_torus("BeaconCage", 2.15, 0.14, (0, 42.8, 0), major_seg=14, minor_seg=6, mat=p["dark_iron"])
    add_sphere("BeaconLight", 1.75, (0, 42.8, 0), mat=p["glow_amber"])
    export_glb("crawler/beacon_mast.glb")

    # E. Heavy Armored Track Bogie Road-Wheel (axis along X, radius 3.1m, width 12.2m!)
    reset_scene()
    p = get_palette()
    add_cylinder("OuterRim", 3.15, 3.15, 12.2, (0, 0, 0), (0, math.pi / 2, 0), segments=18, mat=p["dark_iron"], bevel=0.14)
    add_cylinder("InnerWeb", 2.55, 2.55, 12.5, (0, 0, 0), (0, math.pi / 2, 0), segments=14, mat=p["rust_heavy"])
    add_cylinder("HubCap", 1.25, 1.45, 12.9, (0, 0, 0), (0, math.pi / 2, 0), segments=10, mat=p["brass"], bevel=0.08)
    for i in range(6):
        ang = (i / 6.0) * math.tau
        for side in (-1, 1):
            add_cylinder(
                f"Lug_{side}_{i}", 0.28, 0.28, 0.35,
                (side * 6.32, math.cos(ang) * 1.95, math.sin(ang) * 1.95),
                (0, math.pi / 2, 0),
                segments=6,
                mat=p["steel"],
            )
    export_glb("crawler/track_bogie.glb")


if __name__ == "__main__":
    build_cannon()
    build_wall()
    build_house()
    build_armory()
    build_smithy()
    build_medbay()
    build_condenser()
    build_refinery()
    build_cargo()
    build_solar()
    build_crawler_props()
    print("=== DECK MODULES & CRAWLER PROPS COMPLETE ===")
