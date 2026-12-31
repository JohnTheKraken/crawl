"""Generate high-detail Blender 4.0.2 GLB assets for Weapons, Enemies, Loot Caches & Backpacks."""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from common import (
    add_box,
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
# 1. FIRST-PERSON WEAPONS (Origin near weapon grip/receiver; -Z forward!)
# ─────────────────────────────────────────────────────────────────────────────

def build_carbine():
    reset_scene()
    p = get_palette()
    # Milled main receiver + upper dust cover
    add_box("Receiver", (0.088, 0.105, 0.42), (0, 0.0, -0.10), mat=p["gunmetal"], bevel=0.012, bevel_segments=2)
    add_box("UpperCover", (0.078, 0.036, 0.38), (0, 0.062, -0.10), mat=p["steel"], bevel=0.008, bevel_segments=2)
    # Side rivets & charging handle
    for rz in (-0.24, -0.14, -0.02, 0.06):
        add_cylinder(f"RivetL_{rz}", 0.006, 0.006, 0.095, (0, 0.01, rz), (0, math.pi / 2, 0), segments=8, mat=p["brass"])
    add_box("ChargingHandle", (0.055, 0.018, 0.022), (0.058, 0.042, -0.18), mat=p["brass"], bevel=0.004)
    # Perforated brass barrel cooling shroud + heavy fluted barrel + muzzle brake
    add_cylinder("Shroud", 0.036, 0.038, 0.24, (0, 0.028, -0.41), (math.pi / 2, 0, 0), segments=14, mat=p["brass"], bevel=0.004)
    for ring_z in (-0.33, -0.40, -0.47):
        add_torus(f"ShroudBand_{ring_z}", 0.039, 0.006, (0, 0.028, ring_z), (math.pi / 2, 0, 0), major_seg=14, minor_seg=6, mat=p["dark_iron"])
    add_cylinder("Barrel", 0.019, 0.023, 0.48, (0, 0.028, -0.53), (math.pi / 2, 0, 0), segments=12, mat=p["dark_iron"])
    add_cylinder("GasTube", 0.011, 0.011, 0.34, (0, 0.058, -0.44), (math.pi / 2, 0, 0), segments=8, mat=p["rust_plate"])
    # Slotted muzzle compensator
    add_box("MuzzleBrake", (0.044, 0.042, 0.085), (0, 0.028, -0.77), mat=p["steel"], bevel=0.006)
    add_cylinder("MuzzleBore", 0.014, 0.014, 0.09, (0, 0.028, -0.78), (math.pi / 2, 0, 0), segments=10, mat=p["charred"])
    # Curved magazine + trigger guard + pistol grip
    add_box("MagUpper", (0.046, 0.13, 0.095), (0, -0.10, -0.21), (0.14, 0, 0), mat=p["rust_plate"], bevel=0.006)
    add_box("MagLower", (0.044, 0.11, 0.09), (0, -0.19, -0.24), (0.34, 0, 0), mat=p["dark_iron"], bevel=0.006)
    add_box("PistolGrip", (0.052, 0.14, 0.068), (0, -0.09, 0.02), (-0.28, 0, 0), mat=p["leather"], bevel=0.008)
    add_box("TriggerGuard", (0.036, 0.012, 0.09), (0, -0.085, -0.06), mat=p["gunmetal"])
    # Walnut desert stock with leather cheek wrap & brass buttplate
    add_box("Stock", (0.068, 0.115, 0.25), (0, -0.035, 0.19), (-0.08, 0, 0), mat=p["wood_warm"], bevel=0.012, bevel_segments=2)
    add_box("LeatherWrap", (0.074, 0.055, 0.11), (0, -0.005, 0.17), (-0.08, 0, 0), mat=p["leather_tan"], bevel=0.006)
    add_box("ButtPlate", (0.072, 0.122, 0.022), (0, -0.04, 0.32), mat=p["brass"], bevel=0.005)
    # Picatinny top rail + holo iron ring sight + glowing amber reticle post
    add_box("TopRail", (0.036, 0.018, 0.26), (0, 0.086, -0.12), mat=p["dark_iron"], bevel=0.003)
    add_torus("SightRing", 0.024, 0.005, (0, 0.118, -0.14), (math.pi / 2, 0, 0), major_seg=14, minor_seg=6, mat=p["brass"])
    add_sphere("SightDot", 0.0045, (0, 0.118, -0.14), mat=p["glow_amber"])
    add_box("FrontSight", (0.012, 0.042, 0.022), (0, 0.064, -0.68), mat=p["brass"])
    export_glb("weapons/carbine.glb")
    render_preview("weapon_carbine.png", 440, 320, 20, angle_deg=65, elev_deg=18)


def build_scattergun():
    reset_scene()
    p = get_palette()
    # Reinforced breech receiver
    add_box("Receiver", (0.125, 0.112, 0.34), (0, 0.0, -0.08), mat=p["gunmetal"], bevel=0.014, bevel_segments=2)
    add_box("BreechPlate", (0.132, 0.055, 0.14), (0, 0.028, -0.12), mat=p["rust_plate"], bevel=0.008)
    # Twin side-by-side heavy shotgun barrels + muzzle rings + ventilated center rib
    for bx in (-0.034, 0.034):
        add_cylinder(f"Barrel_{bx}", 0.029, 0.032, 0.48, (bx, 0.034, -0.46), (math.pi / 2, 0, 0), segments=14, mat=p["dark_iron"], bevel=0.003)
        add_cylinder(f"MuzzleCrown_{bx}", 0.034, 0.031, 0.04, (bx, 0.034, -0.69), (math.pi / 2, 0, 0), segments=14, mat=p["brass"])
        add_cylinder(f"Bore_{bx}", 0.022, 0.022, 0.03, (bx, 0.034, -0.705), (math.pi / 2, 0, 0), segments=10, mat=p["charred"])
    add_box("CenterRib", (0.018, 0.026, 0.46), (0, 0.056, -0.45), mat=p["steel"], bevel=0.003)
    add_sphere("FrontBead", 0.009, (0, 0.072, -0.66), mat=p["glow_amber"])
    # Ribbed walnut pump forend + underbarrel tube
    add_cylinder("MagTube", 0.022, 0.022, 0.38, (0, -0.025, -0.42), (math.pi / 2, 0, 0), segments=12, mat=p["steel"])
    add_box("PumpBody", (0.105, 0.075, 0.22), (0, -0.032, -0.40), mat=p["wood_dark"], bevel=0.012, bevel_segments=2)
    for pz in (-0.47, -0.43, -0.39, -0.35, -0.31):
        add_box(f"PumpRib_{pz}", (0.112, 0.078, 0.016), (0, -0.032, pz), mat=p["wood_warm"], bevel=0.004)
    # Side-saddle brass shell holder (4 shells visible on left side!)
    add_box("SaddlePlate", (0.014, 0.055, 0.17), (-0.068, 0.01, -0.10), mat=p["leather"])
    for sz in (-0.155, -0.12, -0.085, -0.05):
        add_cylinder(f"ShellRed_{sz}", 0.011, 0.011, 0.048, (-0.080, 0.012, sz), mat=p["med_red"], segments=10)
        add_cylinder(f"ShellBrass_{sz}", 0.0115, 0.0115, 0.018, (-0.080, -0.014, sz), mat=p["brass"], segments=10)
    # Heavy carved stock + brass guard
    add_box("Stock", (0.085, 0.115, 0.26), (0, -0.052, 0.18), (-0.18, 0, 0), mat=p["wood_dark"], bevel=0.014, bevel_segments=2)
    add_box("ButtCap", (0.088, 0.12, 0.02), (0, -0.072, 0.31), (-0.18, 0, 0), mat=p["brass"], bevel=0.004)
    export_glb("weapons/scattergun.glb")
    render_preview("weapon_scattergun.png", 440, 320, 20, angle_deg=65, elev_deg=18)


def build_rail_lance():
    reset_scene()
    p = get_palette()
    # Chamfered aerospace-desert alloy chassis
    add_box("Receiver", (0.095, 0.125, 0.48), (0, 0.0, -0.14), mat=p["alloy"], bevel=0.014, bevel_segments=2)
    add_box("LowerHousing", (0.082, 0.065, 0.34), (0, -0.06, -0.22), mat=p["gunmetal"], bevel=0.008)
    # Twin magnetic accelerator rails + copper induction coils
    for rx in (-0.036, 0.036):
        add_box(f"Rail_{rx}", (0.022, 0.038, 0.68), (rx, 0.032, -0.66), mat=p["gunmetal"], bevel=0.004)
        add_box(f"RailEdge_{rx}", (0.012, 0.014, 0.66), (rx * 1.15, 0.052, -0.65), mat=p["alloy"])
    for cz in (-0.42, -0.54, -0.66, -0.78, -0.90):
        add_box(f"CoilBridge_{cz}", (0.105, 0.068, 0.028), (0, 0.032, cz), mat=p["copper"], bevel=0.005)
    # Glowing cyan plasma core conduit + capacitor drum
    add_cylinder("CoreBeam", 0.015, 0.015, 0.64, (0, 0.032, -0.64), (math.pi / 2, 0, 0), segments=10, mat=p["glow_cyan"])
    add_cylinder("Capacitor", 0.034, 0.034, 0.14, (0, -0.068, -0.28), (math.pi / 2, 0, 0), segments=12, mat=p["glow_cyan"])
    # Desert sniper scope with brass rings & tinted glass
    add_cylinder("ScopeBody", 0.024, 0.022, 0.24, (0, 0.115, -0.18), (math.pi / 2, 0, 0), segments=12, mat=p["dark_iron"], bevel=0.003)
    add_cylinder("ScopeObj", 0.030, 0.025, 0.06, (0, 0.115, -0.31), (math.pi / 2, 0, 0), segments=12, mat=p["brass"])
    add_cylinder("ScopeLens", 0.025, 0.025, 0.01, (0, 0.115, -0.34), (math.pi / 2, 0, 0), segments=12, mat=p["glow_cyan"])
    for sz in (-0.11, -0.24):
        add_box(f"ScopeMount_{sz}", (0.032, 0.045, 0.024), (0, 0.085, sz), mat=p["brass"])
    # Rear stock + angled grip
    add_box("Stock", (0.072, 0.11, 0.24), (0, -0.02, 0.18), mat=p["gunmetal"], bevel=0.01)
    add_box("Grip", (0.048, 0.13, 0.062), (0, -0.10, 0.01), (-0.25, 0, 0), mat=p["rubber"], bevel=0.006)
    export_glb("weapons/rail_lance.glb")
    render_preview("weapon_rail_lance.png", 440, 320, 20, angle_deg=65, elev_deg=18)


def build_plasma_repeater():
    reset_scene()
    p = get_palette()
    # Heavy industrial bullpup chassis
    add_box("Chassis", (0.135, 0.145, 0.48), (0, 0.0, -0.12), mat=p["gunmetal"], bevel=0.016, bevel_segments=2)
    add_box("ArmorHood", (0.142, 0.065, 0.38), (0, 0.072, -0.36), mat=p["brass"], bevel=0.01)
    # Glowing molten-orange pressurized plasma canister + protective ribs
    add_cylinder("PlasmaCore", 0.050, 0.050, 0.28, (0, 0.028, -0.44), (math.pi / 2, 0, 0), segments=14, mat=p["glow_ember"])
    for rz in (-0.34, -0.41, -0.48, -0.55):
        add_torus(f"CageRing_{rz}", 0.056, 0.007, (0, 0.028, rz), (math.pi / 2, 0, 0), major_seg=14, minor_seg=6, mat=p["dark_iron"])
    # Thermal muzzle diffuser + triple emitter prongs
    add_cylinder("MuzzleCollar", 0.052, 0.058, 0.09, (0, 0.028, -0.63), (math.pi / 2, 0, 0), segments=12, mat=p["steel"], bevel=0.005)
    for ang in (0, 2.094, 4.188):
        px = math.cos(ang) * 0.044
        py = 0.028 + math.sin(ang) * 0.044
        add_box(f"Prong_{ang:.1f}", (0.016, 0.016, 0.11), (px, py, -0.70), mat=p["copper"], bevel=0.003)
    # Side copper coolant hose + pressure gauge
    add_tube_along_points(
        "CoolantHose",
        [(-0.075, -0.02, -0.16), (-0.095, 0.01, -0.28), (-0.088, 0.03, -0.40), (-0.058, 0.03, -0.48)],
        0.011,
        segments=8,
        mat=p["copper"],
    )
    add_cylinder("PressureGauge", 0.022, 0.022, 0.016, (-0.072, 0.055, -0.18), (0, math.pi / 2, 0), segments=12, mat=p["glow_amber"])
    add_box("Grip", (0.056, 0.13, 0.07), (0, -0.10, -0.04), (-0.22, 0, 0), mat=p["leather"], bevel=0.008)
    add_box("ButtPad", (0.11, 0.135, 0.06), (0, -0.01, 0.14), mat=p["rubber"], bevel=0.01)
    export_glb("weapons/plasma_repeater.glb")
    render_preview("weapon_plasma_repeater.png", 440, 320, 20, angle_deg=65, elev_deg=18)


# ─────────────────────────────────────────────────────────────────────────────
# 2. ENEMIES & BOSS CREST (Origin at ground y=0; -Z forward!)
# ─────────────────────────────────────────────────────────────────────────────

def build_raider():
    reset_scene()
    p = get_palette()
    # Grounded combat boots & armored shin greaves
    for side in (-1, 1):
        lx = side * 0.19
        add_box(f"Boot_{side}", (0.20, 0.16, 0.30), (lx, 0.08, -0.04), mat=p["dark_iron"], bevel=0.02)
        add_cylinder(f"Shin_{side}", 0.105, 0.095, 0.42, (lx, 0.34, 0.0), segments=10, mat=p["leather"])
        add_box(f"KneePad_{side}", (0.15, 0.14, 0.09), (lx, 0.50, -0.09), mat=p["rust_plate"], bevel=0.018)
        add_cylinder(f"Thigh_{side}", 0.125, 0.105, 0.38, (lx, 0.72, 0.0), segments=10, mat=p["leather_tan"])
    # Utility belt + waist pouches
    add_box("Belt", (0.64, 0.16, 0.42), (0, 0.92, 0.0), mat=p["leather"], bevel=0.025)
    for px in (-0.26, 0.0, 0.26):
        add_box(f"Pouch_{px}", (0.14, 0.15, 0.12), (px, 0.90, -0.22), mat=p["leather_tan"], bevel=0.015)
    # Armored torso + layered scrap cuirass + bandolier
    add_box("Torso", (0.62, 0.66, 0.38), (0, 1.28, 0.0), mat=p["crimson_cloth"], bevel=0.05, bevel_segments=2)
    add_box("ChestArmor", (0.58, 0.44, 0.44), (0, 1.32, -0.03), mat=p["gunmetal"], bevel=0.03, bevel_segments=2)
    add_box("ChestRib", (0.50, 0.10, 0.47), (0, 1.38, -0.04), mat=p["rust_plate"], bevel=0.015)
    # Spiked left shoulder pauldron + right leather guard
    add_sphere("PauldronL", 0.22, (-0.42, 1.52, 0.0), (1.0, 0.85, 1.15), mat=p["rust_plate"])
    for sp_y, sp_x in ((1.68, -0.46), (1.58, -0.60)):
        add_cylinder(f"Spike_{sp_y}", 0.01, 0.045, 0.18, (sp_x, sp_y, 0.0), (0, 0.55, 0), segments=6, mat=p["steel"])
    add_sphere("PauldronR", 0.18, (0.40, 1.50, 0.0), (1.0, 0.85, 1.05), mat=p["leather"])
    # Ragged desert crimson scarf & fluttering cape
    add_torus("Scarf", 0.23, 0.08, (0, 1.62, 0.0), major_seg=14, minor_seg=8, mat=p["crimson_cloth"])
    add_wedge("Cape", 0.72, 1.05, 0.22, 0.06, (0, 1.12, 0.26), (0.16, 0, 0), mat=p["crimson_cloth"])
    # Articulated arms gripping desert rifle
    add_tube_along_points("ArmL", [(-0.42, 1.48, 0.0), (-0.44, 1.24, -0.18), (-0.12, 1.22, -0.52)], [0.095, 0.085, 0.075], mat=p["leather"])
    add_tube_along_points("ArmR", [(0.40, 1.48, 0.0), (0.44, 1.22, -0.16), (0.30, 1.22, -0.34)], [0.095, 0.085, 0.075], mat=p["leather"])
    # Riveted desert dome helmet + respirator mask + glowing amber goggles
    add_sphere("Helmet", 0.24, (0, 1.84, 0.0), (0.98, 1.05, 1.08), mat=p["gunmetal"])
    add_cylinder("HelmetBrim", 0.26, 0.28, 0.06, (0, 1.83, -0.02), segments=14, mat=p["rust_plate"])
    add_box("GoggleFrame", (0.36, 0.13, 0.14), (0, 1.85, -0.20), mat=p["dark_iron"], bevel=0.02)
    for gx in (-0.09, 0.09):
        add_cylinder(f"GoggleLens_{gx}", 0.055, 0.055, 0.06, (gx, 1.85, -0.25), (math.pi / 2, 0, 0), segments=12, mat=p["glow_amber"])
    add_cylinder("Respirator", 0.085, 0.075, 0.14, (0, 1.71, -0.22), (math.pi / 2 + 0.35, 0, 0), segments=10, mat=p["brass"])
    # Desert Raider Rifle held forward
    add_box("RifleBody", (0.10, 0.13, 0.62), (0.28, 1.24, -0.45), mat=p["dark_iron"], bevel=0.015)
    add_cylinder("RifleBarrel", 0.028, 0.032, 0.68, (0.28, 1.27, -0.96), (math.pi / 2, 0, 0), segments=10, mat=p["steel"])
    add_box("RifleStock", (0.08, 0.14, 0.30), (0.28, 1.20, -0.05), mat=p["wood_dark"], bevel=0.012)
    export_glb("enemies/raider.glb")
    render_preview("enemy_raider.png", 440, 440, 20, angle_deg=30, elev_deg=15)


def build_skiff():
    reset_scene()
    p = get_palette()
    # Welded armored buggy chassis (approx 2.6m wide x 4.8m long)
    add_box("MainChassis", (2.35, 0.72, 4.4), (0, 0.92, 0.0), mat=p["rust_plate"], bevel=0.08, bevel_segments=2)
    add_wedge("SlopedHood", 2.05, 0.60, 1.85, 1.15, (0, 1.48, -1.25), mat=p["crimson_cloth"])
    add_box("RearBed", (2.20, 0.55, 1.65), (0, 1.42, 1.25), mat=p["rust_heavy"], bevel=0.06)
    # Exposed supercharger V8 blower + side chrome exhaust headers
    add_box("Supercharger", (0.68, 0.42, 0.86), (0, 1.84, -1.15), mat=p["steel"], bevel=0.04)
    add_box("IntakeScoop", (0.56, 0.22, 0.42), (0, 2.12, -1.32), mat=p["chrome"], bevel=0.03)
    for side in (-1, 1):
        add_tube_along_points(
            f"ExhaustPipe_{side}",
            [(side * 1.18, 1.18, -1.2), (side * 1.32, 1.35, -0.2), (side * 1.30, 1.75, 1.4), (side * 1.35, 2.25, 1.95)],
            0.09,
            segments=8,
            mat=p["dark_iron"],
        )
    # Jagged prow ramming wedge + 5 steel spikes
    add_wedge("RamBumper", 2.85, 0.58, 0.65, 0.20, (0, 0.86, -2.42), mat=p["dark_iron"])
    for sx in (-1.2, -0.6, 0.0, 0.6, 1.2):
        add_cylinder(f"Spike_{sx}", 0.015, 0.14, 0.88, (sx, 0.84, -2.92), (-math.pi / 2, 0, 0), segments=6, mat=p["steel"])
    # Twin glowing amber floodlights
    for lx in (-0.82, 0.82):
        add_cylinder(f"LampHousing_{lx}", 0.20, 0.22, 0.18, (lx, 1.26, -2.28), (math.pi / 2, 0, 0), segments=12, mat=p["dark_iron"])
        add_cylinder(f"LampLens_{lx}", 0.16, 0.16, 0.05, (lx, 1.26, -2.36), (math.pi / 2, 0, 0), segments=12, mat=p["glow_amber"])
    # Welded tubular roll cage + armored canopy roof
    cage_pts = [
        [(-1.06, 1.25, -0.45), (-1.02, 2.52, -0.15), (-1.02, 2.52, 1.55), (-1.06, 1.25, 1.85)],
        [(1.06, 1.25, -0.45), (1.02, 2.52, -0.15), (1.02, 2.52, 1.55), (1.06, 1.25, 1.85)],
    ]
    for i, pts in enumerate(cage_pts):
        add_tube_along_points(f"RollBar_{i}", pts, 0.08, segments=8, mat=p["gunmetal"])
    add_box("RoofPlate", (2.15, 0.14, 1.85), (0, 2.58, 0.70), mat=p["crimson_cloth"], bevel=0.04)
    # Swivel turret ring + heavy twin autocannon + armored gunner
    add_torus("TurretRing", 0.58, 0.08, (0, 2.66, 0.65), major_seg=16, minor_seg=6, mat=p["steel"])
    add_box("TurretShield", (0.95, 0.56, 0.12), (0, 2.94, 0.12), (0.25, 0, 0), mat=p["rust_plate"], bevel=0.02)
    add_box("GunReceiver", (0.36, 0.30, 0.72), (0, 2.92, 0.18), mat=p["gunmetal"], bevel=0.03)
    for bx in (-0.09, 0.09):
        add_cylinder(f"Autocannon_{bx}", 0.055, 0.068, 1.85, (bx, 2.94, -0.95), (math.pi / 2, 0, 0), segments=10, mat=p["dark_iron"])
    add_cylinder("GunnerBody", 0.28, 0.34, 0.95, (0, 2.02, 0.65), segments=10, mat=p["leather"])
    add_sphere("GunnerHead", 0.22, (0, 2.62, 0.65), mat=p["gunmetal"])
    # 4 Oversized knobbly off-road tires with brass hubs & axle struts
    for wx in (-1.48, 1.48):
        for wz in (-1.52, 1.52):
            add_cylinder(f"Tire_{wx}_{wz}", 0.72, 0.72, 0.54, (wx, 0.72, wz), (0, math.pi / 2, 0), segments=16, mat=p["rubber"], bevel=0.08)
            add_cylinder(f"Rim_{wx}_{wz}", 0.36, 0.36, 0.58, (wx, 0.72, wz), (0, math.pi / 2, 0), segments=12, mat=p["steel"])
            add_cylinder(f"Hub_{wx}_{wz}", 0.14, 0.14, 0.64, (wx, 0.72, wz), (0, math.pi / 2, 0), segments=8, mat=p["brass"])
            add_box(f"Axle_{wx}_{wz}", (0.65, 0.18, 0.22), (wx * 0.68, 0.76, wz), mat=p["dark_iron"])
    export_glb("enemies/skiff.glb")
    render_preview("enemy_skiff.png", 512, 384, 20, angle_deg=38, elev_deg=22)


def build_stalker():
    reset_scene()
    p = get_palette()
    # Layered armored cephalothorax + segmented carapace plates
    add_sphere("Thorax", 0.95, (0, 0.96, -0.25), (1.02, 0.58, 1.25), mat=p["chitin_dark"])
    for idx, tz in enumerate((-0.85, -0.45, -0.05, 0.35)):
        add_sphere(f"Plate_{idx}", 0.88 - idx * 0.04, (0, 1.18 - idx * 0.03, tz), (1.05, 0.36, 0.52), mat=p["chitin_plate"])
        add_cylinder(f"DorsalSpike_{idx}", 0.02, 0.11, 0.42, (0, 1.50 - idx * 0.03, tz + 0.08), (-0.45, 0, 0), segments=6, mat=p["wurm_armor"])
    # Segmented abdomen + raised scorpion-like barbed tail stinger
    add_sphere("Abdomen", 0.92, (0, 1.06, 1.15), (0.92, 0.68, 1.32), mat=p["chitin_plate"])
    tail_pts = [(0, 1.15, 2.05), (0, 1.65, 2.45), (0, 2.20, 2.20), (0, 2.42, 1.55), (0, 2.28, 1.05)]
    add_tube_along_points("Tail", tail_pts, [0.32, 0.24, 0.18, 0.12, 0.03], segments=10, mat=p["chitin_dark"])
    add_sphere("VenomGland", 0.14, (0, 2.38, 1.48), (0.85, 0.85, 1.3), mat=p["glow_amber"])
    # Multi-eye glowing amber cluster & curved serrated pincer mandibles
    for ex, ey, ez, er in ((-0.32, 1.08, -1.26, 0.09), (-0.12, 1.14, -1.36, 0.11), (0.12, 1.14, -1.36, 0.11), (0.32, 1.08, -1.26, 0.09)):
        add_sphere(f"Eye_{ex}", er, (ex, ey, ez), mat=p["glow_amber"])
    for side in (-1, 1):
        add_tube_along_points(
            f"Mandible_{side}",
            [(side * 0.45, 0.86, -1.22), (side * 0.62, 0.78, -1.62), (side * 0.36, 0.74, -1.98), (side * 0.14, 0.72, -2.05)],
            [0.14, 0.11, 0.07, 0.02],
            segments=8,
            mat=p["wurm_armor"],
        )
        # 6 Articulated sharp chitin legs touching y=0 cleanly
        for l_idx, lz in enumerate((-0.78, 0.08, 0.92)):
            z_spread = (l_idx - 1) * 0.35
            pts = [
                (side * 0.72, 0.95, lz),
                (side * 1.35, 1.34, lz + z_spread * 0.5),
                (side * 1.72, 0.72, lz + z_spread * 0.8),
                (side * 1.56, 0.02, lz + z_spread),
            ]
            add_tube_along_points(f"Leg_{side}_{l_idx}", pts, [0.13, 0.10, 0.07, 0.025], segments=8, mat=p["chitin_dark"])
    export_glb("enemies/stalker.glb")
    render_preview("enemy_stalker.png", 512, 384, 20, angle_deg=42, elev_deg=24)


def build_wurm():
    reset_scene()
    p = get_palette()
    # 9 colossal undulating armored segments with overlapping osteoderm collars & dorsal fins
    for seg in range(9):
        t = seg / 8.0
        rad = 2.25 * (1.0 - t * 0.62)
        sy = max(rad * 0.72, 1.95 + math.sin(seg * 0.72) * 0.95)
        sz = seg * 2.05
        add_sphere(f"SegBody_{seg}", rad, (0, sy, sz), (1.0, 0.95, 1.18), u_seg=18, v_seg=12, mat=p["wurm_hide"])
        add_torus(
            f"ArmorRing_{seg}",
            rad * 0.92,
            rad * 0.22,
            (0, sy, sz - 0.35),
            (math.pi / 2, 0, 0),
            major_seg=16,
            minor_seg=8,
            mat=p["wurm_armor"],
        )
        # Swept dorsal fin spine + side ridges
        add_cylinder(
            f"Spine_{seg}",
            0.04,
            rad * 0.24,
            rad * 0.75,
            (0, sy + rad * 1.05, sz + 0.15),
            (-0.42, 0, 0),
            segments=6,
            mat=p["wurm_armor"],
        )
    # Gaping tri-lobed maw with molten orange gullet & concentric fang rings
    add_torus("MawOuter", 1.72, 0.44, (0, 2.0, -1.75), (math.pi / 2, 0, 0), major_seg=20, minor_seg=10, mat=p["wurm_armor"])
    add_cylinder("GulletGlow", 1.52, 1.52, 0.35, (0, 2.0, -1.82), (math.pi / 2, 0, 0), segments=18, mat=p["glow_ember"])
    for ring_idx, (fr, fz, flen) in enumerate(((1.56, -2.18, 0.92), (1.02, -2.02, 0.68))):
        count = 12 if ring_idx == 0 else 8
        for f in range(count):
            ang = (f / count) * math.tau
            fx = math.cos(ang) * fr
            fy = 2.0 + math.sin(ang) * fr
            add_cylinder(
                f"Fang_{ring_idx}_{f}",
                0.02,
                0.15 - ring_idx * 0.03,
                flen,
                (fx, fy, fz),
                (-math.pi / 2 - math.sin(ang) * 0.25, 0, math.cos(ang) * 0.25),
                segments=6,
                mat=p["wurm_fang"],
            )
    export_glb("enemies/wurm.glb")
    render_preview("enemy_wurm.png", 512, 384, 20, angle_deg=48, elev_deg=22)


def build_boss_crest():
    reset_scene()
    p = get_palette()
    add_torus("CrownRing", 0.68, 0.08, (0, 0.0, 0), major_seg=20, minor_seg=8, mat=p["brass"])
    for i in range(6):
        ang = (i / 6.0) * math.tau
        add_cylinder(
            f"CrownSpike_{i}",
            0.01,
            0.08,
            0.38,
            (math.cos(ang) * 0.68, 0.22, math.sin(ang) * 0.68),
            segments=5,
            mat=p["glow_gold"],
        )
    add_sphere("CoreCrystal", 0.34, (0, 0.52, 0), (0.8, 1.35, 0.8), u_seg=8, v_seg=6, mat=p["glow_red"], smooth=False)
    export_glb("enemies/boss_crest.glb")


# ─────────────────────────────────────────────────────────────────────────────
# 3. ALL 8 LOOT CACHES + 3 TACTICAL BACKPACK TIERS
# ─────────────────────────────────────────────────────────────────────────────

def build_loot_nodes():
    p = get_palette()

    # 1. SCRAP — twisted I-beam, cogwheel gear, riveted hull plate, exhaust pipe
    reset_scene()
    p = get_palette()
    add_box("HullPlate", (1.95, 0.24, 1.35), (0, 0.22, 0), (0.14, 0.12, 0.35), mat=p["rust_plate"], bevel=0.03)
    add_box("IBeamWeb", (2.3, 0.42, 0.16), (0.15, 0.55, 0.12), (0.2, -0.18, 0.55), mat=p["gunmetal"], bevel=0.02)
    add_box("IBeamTop", (2.3, 0.08, 0.46), (0.15, 0.76, 0.12), (0.2, -0.18, 0.55), mat=p["rust_heavy"])
    add_cylinder("CogRim", 0.52, 0.52, 0.16, (-0.55, 0.52, 0.32), (0.65, 0.25, 0.4), segments=14, mat=p["steel"], bevel=0.02)
    for t in range(8):
        ang = (t / 8.0) * math.tau
        add_box(f"Tooth_{t}", (0.16, 0.16, 0.16), (-0.55 + math.cos(ang) * 0.54, 0.52 + math.sin(ang) * 0.32, 0.32), mat=p["brass"])
    add_cylinder("Pipe", 0.22, 0.26, 1.65, (0.45, 0.48, -0.35), (0.2, math.pi / 2, -0.45), segments=10, mat=p["rust_ochre"])
    export_glb("loot/node_scrap.glb")

    # 2. TIMBER — iron-banded desert timber beams & driftwood planks
    reset_scene()
    p = get_palette()
    for i, (dx, dy, dz, ry) in enumerate((
        (-0.35, 0.16, -0.18, 0.18), (0.35, 0.16, 0.20, 0.24),
        (-0.22, 0.44, 0.06, 0.20), (0.32, 0.44, -0.14, 0.14),
        (0.05, 0.72, 0.0, 0.22),
    )):
        add_box(f"Beam_{i}", (2.45, 0.26, 0.36), (dx, dy, dz), (0, 0, ry), mat=p["wood_warm" if i % 2 == 0 else "wood_dark"], bevel=0.025)
    for bx in (-0.65, 0.65):
        add_box(f"IronStrap_{bx}", (0.10, 0.86, 1.05), (bx, 0.44, 0), (0, 0, 0.2), mat=p["dark_iron"])
    export_glb("loot/node_timber.glb")

    # 3. ALLOY — stacked chamfered titanium ingots on a steel pallet
    reset_scene()
    p = get_palette()
    add_box("Pallet", (1.95, 0.16, 1.65), (0, 0.08, 0), mat=p["dark_iron"], bevel=0.02)
    for idx, (dx, dy, dz) in enumerate((
        (-0.46, 0.36, -0.32), (0.46, 0.36, -0.32),
        (-0.46, 0.36, 0.32), (0.46, 0.36, 0.32),
        (0.0, 0.76, 0.0),
    )):
        add_box(f"Ingot_{idx}", (0.78, 0.36, 0.56), (dx, dy, dz), mat=p["alloy"], bevel=0.06, bevel_segments=2)
        add_box(f"Tag_{idx}", (0.28, 0.04, 0.10), (dx, dy + 0.19, dz), mat=p["glow_cyan"])
    export_glb("loot/node_alloy.glb")

    # 4. CLOTH — strapped canvas sailcloth bolts & folded desert tarps
    reset_scene()
    p = get_palette()
    for i, (dx, dy, dz, rot) in enumerate(((-0.45, 0.34, 0.15, 0.25), (0.45, 0.34, 0.22, -0.32), (0.0, 0.34, -0.45, 1.05), (0.0, 0.82, 0.0, 0.12))):
        add_cylinder(f"Bolt_{i}", 0.32, 0.32, 1.55, (dx, dy, dz), (0, math.pi / 2, rot), segments=14, mat=p["canvas"], bevel=0.04)
        add_cylinder(f"Core_{i}", 0.10, 0.10, 1.62, (dx, dy, dz), (0, math.pi / 2, rot), segments=8, mat=p["wood_dark"])
        add_torus(f"Strap_{i}", 0.33, 0.03, (dx, dy, dz), (0, math.pi / 2, rot), major_seg=14, minor_seg=6, mat=p["leather"])
    export_glb("loot/node_cloth.glb")

    # 5. FUEL — ribbed industrial yellow fuel drums + hand pump + red jerrycan
    reset_scene()
    p = get_palette()
    for idx, (dx, dz) in enumerate(((-0.48, 0.12), (0.48, 0.22), (0.0, -0.52))):
        add_cylinder(f"Drum_{idx}", 0.42, 0.42, 1.32, (dx, 0.66, dz), segments=16, mat=p["tank_yellow"], bevel=0.03)
        for ry in (0.38, 0.94):
            add_torus(f"DrumRib_{idx}_{ry}", 0.43, 0.03, (dx, ry, dz), major_seg=16, minor_seg=6, mat=p["hazard_black"])
        add_cylinder(f"Bung_{idx}", 0.07, 0.07, 0.08, (dx + 0.16, 1.34, dz), segments=8, mat=p["steel"])
    add_box("Jerrycan", (0.28, 0.56, 0.44), (0.78, 0.28, -0.45), (0, 0, -0.5), mat=p["med_red"], bevel=0.04)
    export_glb("loot/node_fuel.glb")

    # 6. WATER — pressurized blue cistern drum with cooling fins, gauge & brass valve
    reset_scene()
    p = get_palette()
    add_cylinder("BaseFrame", 0.86, 0.92, 0.24, (0, 0.12, 0), segments=12, mat=p["dark_iron"])
    add_cylinder("Cistern", 0.74, 0.74, 1.38, (0, 0.92, 0), segments=18, mat=p["tank_blue"], bevel=0.08)
    add_sphere("DomeTop", 0.72, (0, 1.56, 0), (1.0, 0.35, 1.0), mat=p["tank_blue"])
    for ry in (0.55, 1.05, 1.48):
        add_torus(f"Band_{ry}", 0.76, 0.035, (0, ry, 0), major_seg=18, minor_seg=6, mat=p["steel"])
    add_cylinder("ValveStem", 0.06, 0.06, 0.28, (0, 1.88, 0), segments=8, mat=p["brass"])
    add_torus("ValveWheel", 0.22, 0.03, (0, 2.02, 0), major_seg=14, minor_seg=6, mat=p["med_red"])
    add_cylinder("Gauge", 0.14, 0.14, 0.08, (0, 1.22, -0.76), (math.pi / 2, 0, 0), segments=12, mat=p["glow_cyan"])
    export_glb("loot/node_water.glb")

    # 7. FOOD — slatted ration crate, tin cans, leather jerky satchel & grain sack
    reset_scene()
    p = get_palette()
    add_box("CrateCore", (1.48, 0.88, 1.08), (-0.18, 0.46, 0), (0, 0, 0.22), mat=p["food_crate"], bevel=0.03)
    add_box("CrateFrame", (1.56, 0.94, 1.14), (-0.18, 0.48, 0), (0, 0, 0.22), mat=p["wood_dark"], bevel=0.02)
    add_box("JerkySatchel", (0.76, 0.56, 0.68), (0.62, 0.30, 0.36), (0, 0, -0.35), mat=p["jerky"], bevel=0.08, bevel_segments=2)
    add_sphere("GrainSack", 0.44, (-0.15, 1.22, -0.05), (0.95, 1.15, 0.85), mat=p["canvas"])
    for cx, cz in ((0.22, 0.0), (0.38, -0.14)):
        add_cylinder(f"Tin_{cx}", 0.11, 0.11, 0.22, (cx, 1.05, cz), segments=12, mat=p["alloy"])
    export_glb("loot/node_food.glb")

    # 8. RELIC — ornate concentric brass gimbal + glowing faceted desert relic crystal
    reset_scene()
    p = get_palette()
    add_cylinder("Pedestal", 0.52, 0.78, 0.36, (0, 0.18, 0), segments=8, mat=p["dark_iron"], bevel=0.04)
    add_torus("GimbalOuter", 0.95, 0.06, (0, 1.45, 0), (0.45, 0.25, 0), major_seg=22, minor_seg=8, mat=p["brass"])
    add_torus("GimbalInner", 0.72, 0.05, (0, 1.45, 0), (-0.55, 0.85, 0.4), major_seg=20, minor_seg=8, mat=p["copper"])
    add_sphere("RelicCrystal", 0.56, (0, 1.45, 0), (0.78, 1.38, 0.78), u_seg=6, v_seg=4, mat=p["glow_gold"], smooth=False)
    export_glb("loot/node_relic.glb")
    render_preview("loot_relic.png", 400, 400, 20, angle_deg=35, elev_deg=20)


def build_backpacks():
    for tier, mat_key, trim_key in (
        ("scavenger", "canvas", "brass"),
        ("hauler", "canvas_teal", "alloy"),
        ("expedition", "canvas_gold", "glow_amber"),
    ):
        reset_scene()
        p = get_palette()
        # Sculpted main tactical rucksack body (tilted slightly back as if resting upright)
        add_box("MainBody", (0.68, 0.82, 0.42), (0, 0.42, 0.0), (0.14, 0, 0), mat=p[mat_key], bevel=0.08, bevel_segments=2)
        add_box("TopFlap", (0.72, 0.18, 0.46), (0, 0.83, -0.05), (0.14, 0, 0), mat=p["leather"], bevel=0.05, bevel_segments=2)
        # Front MOLLE pocket + dual vertical cinch straps + brass buckles
        add_box("FrontPocket", (0.48, 0.36, 0.16), (0, 0.34, -0.24), (0.14, 0, 0), mat=p["leather_tan"], bevel=0.04)
        for sx in (-0.18, 0.18):
            add_box(f"StrapF_{sx}", (0.07, 0.62, 0.04), (sx, 0.52, -0.23), (0.14, 0, 0), mat=p["leather"])
            add_box(f"Buckle_{sx}", (0.10, 0.10, 0.06), (sx, 0.62, -0.26), (0.14, 0, 0), mat=p[trim_key], bevel=0.015)
        # Side utility pouches + desert canteen
        add_box("PouchL", (0.18, 0.44, 0.30), (-0.42, 0.34, 0.02), mat=p["leather"], bevel=0.04)
        add_cylinder("CanteenR", 0.12, 0.12, 0.32, (0.42, 0.36, -0.04), segments=12, mat=p["alloy"], bevel=0.03)
        add_cylinder("CanteenCap", 0.045, 0.045, 0.07, (0.42, 0.54, -0.04), segments=8, mat=p["brass"])
        # Rolled canvas desert bedroll strapped across top
        add_cylinder("Bedroll", 0.14, 0.14, 0.74, (0, 0.96, 0.05), (0, math.pi / 2, 0), segments=14, mat=p["canvas_olive"], bevel=0.03)
        for rx in (-0.22, 0.22):
            add_torus(f"RollStrap_{rx}", 0.148, 0.02, (rx, 0.96, 0.05), (0, math.pi / 2, 0), major_seg=12, minor_seg=6, mat=p["leather"])
        # Rear contoured harness shoulder straps
        for sx in (-0.20, 0.20):
            add_box(f"ShoulderStrap_{sx}", (0.10, 0.68, 0.06), (sx, 0.44, 0.24), (0.14, 0, 0), mat=p["leather"], bevel=0.02)
        export_glb(f"loot/backpack_{tier}.glb")
        if tier == "expedition":
            render_preview("loot_backpack.png", 400, 400, 20, angle_deg=35, elev_deg=20)


if __name__ == "__main__":
    build_carbine()
    build_scattergun()
    build_rail_lance()
    build_plasma_repeater()
    build_raider()
    build_skiff()
    build_stalker()
    build_wurm()
    build_boss_crest()
    build_loot_nodes()
    build_backpacks()
    print("=== WEAPONS, ENEMIES & LOOT COMPLETE ===")
