"""Generate detailed Blender 4.0.2 GLB architectural models for all remaining POI buildings
(Major Towns, Outposts, Fortresses, Raider Camps) so ZERO untextured box placeholders remain.

All footprints match src/game/collision.ts 1:1.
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
    add_wedge,
    export_glb,
    get_palette,
    reset_scene,
)


def build_town_hall():
    """18 x 12 x 14m Sandstone & Iron Desert Guild Hall with arched facade, cupola & glowing windows."""
    reset_scene()
    p = get_palette()
    add_box("BasePlinth", (18.4, 1.4, 14.4), (0, 0.7, 0), mat=p["sandstone_dark"], bevel=0.14)
    add_box("MainBlock", (17.8, 10.6, 13.8), (0, 6.4, 0), mat=p["sandstone_light"], bevel=0.22)
    add_box("Cornice", (19.0, 1.1, 15.0), (0, 12.1, 0), mat=p["rust_plate"], bevel=0.12)
    # Rooftop clock/bell cupola & wind-catchers
    add_cylinder("CupolaBase", 3.4, 3.8, 2.2, (0, 13.6, 0), segments=8, mat=p["sandstone"], smooth=False)
    add_sphere("CupolaDome", 3.3, (0, 14.8, 0), (1.0, 0.72, 1.0), mat=p["brass"])
    for sx in (-6.5, 6.5):
        add_box(f"ButtressF_{sx}", (1.6, 11.4, 1.4), (sx, 5.8, 7.1), mat=p["sandstone_dark"], bevel=0.08)
        add_box(f"ButtressB_{sx}", (1.6, 11.4, 1.4), (sx, 5.8, -7.1), mat=p["sandstone_dark"], bevel=0.08)
    # Warm glowing recessed guild hall windows on all faces
    for wx in (-4.8, 0.0, 4.8):
        for wy in (4.2, 8.6):
            add_box(f"WinF_{wx}_{wy}", (2.1, 2.4, 0.35), (wx, wy, 6.95), mat=p["wood_dark"], bevel=0.04)
            add_box(f"GlowF_{wx}_{wy}", (1.65, 1.95, 0.42), (wx, wy, 6.98), mat=p["glow_amber"])
            add_box(f"WinB_{wx}_{wy}", (2.1, 2.4, 0.35), (wx, wy, -6.95), mat=p["wood_dark"], bevel=0.04)
            add_box(f"GlowB_{wx}_{wy}", (1.65, 1.95, 0.42), (wx, wy, -6.98), mat=p["glow_amber"])
    export_glb("world/town_hall.glb")


def build_town_market():
    """19 x 8.2 x 14m Grand Bazaar Pavilion with steel truss roof, corrugated walls & market lanterns."""
    reset_scene()
    p = get_palette()
    add_box("HallCore", (18.8, 7.6, 13.8), (0, 3.8, 0), mat=p["corrugated"], bevel=0.14)
    add_box("RoofMain", (20.0, 0.75, 15.0), (0, 7.95, 0), mat=p["rust_plate"], bevel=0.08)
    add_box("RoofMonitor", (14.0, 1.8, 6.8), (0, 9.1, 0), mat=p["gunmetal"], bevel=0.10)
    for lx in (-7.2, -2.4, 2.4, 7.2):
        add_box(f"TrussCol_{lx}", (0.65, 7.8, 0.65), (lx, 3.9, 7.0), mat=p["dark_iron"])
        add_sphere(f"Lantern_{lx}", 0.42, (lx, 6.6, 7.45), mat=p["glow_amber"])
    add_box("BazaarSign", (9.2, 1.4, 0.35), (0, 7.2, 7.15), mat=p["hazard_yellow"], bevel=0.05)
    export_glb("world/town_market.glb")


def build_town_garage():
    """18 x 7.5 x 13m Mechanic's Desert Hangar & Fuel Depot with roller bay doors & roof vents."""
    reset_scene()
    p = get_palette()
    add_box("HangarCore", (17.8, 7.2, 12.8), (0, 3.6, 0), mat=p["rust_plate"], bevel=0.14)
    add_box("RoofCap", (18.6, 0.55, 13.6), (0, 7.45, 0), mat=p["dark_iron"], bevel=0.06)
    add_box("HazardStripe", (18.1, 0.65, 13.1), (0, 0.55, 0), mat=p["hazard_yellow"])
    # Twin corrugated mechanic roller bay doors
    for dx in (-4.4, 4.4):
        add_box(f"BayFrame_{dx}", (6.4, 5.2, 0.45), (dx, 2.7, 6.42), mat=p["dark_iron"], bevel=0.06)
        add_corrugated_panel(f"BayDoor_{dx}", 5.8, 4.7, 0.16, 8, (dx, 2.6, 6.52), mat=p["steel"])
    for vx in (-5.0, 0.0, 5.0):
        add_cylinder(f"RoofVent_{vx}", 0.85, 1.05, 1.4, (vx, 8.35, -1.5), segments=10, mat=p["gunmetal"])
    export_glb("world/town_garage.glb")


def build_town_inn():
    """13 x 10 x 22m Two-Story Drifter's Inn & Tavern with timber balcony & glowing windows."""
    reset_scene()
    p = get_palette()
    add_box("LowerStory", (12.8, 5.0, 21.8), (0, 2.5, 0), mat=p["sandstone_light"], bevel=0.14)
    add_box("UpperStory", (12.6, 4.8, 21.6), (0, 7.4, 0), mat=p["wood_warm"], bevel=0.14)
    add_box("PitchedRoof", (14.4, 0.75, 23.2), (0, 10.1, 0), mat=p["corrugated"], bevel=0.08)
    # East-facing balcony ledge facing central plaza (+X)
    add_box("BalconyDeck", (2.2, 0.35, 20.8), (7.1, 5.05, 0), mat=p["wood_dark"], bevel=0.04)
    add_box("BalconyRail", (0.22, 1.15, 20.6), (8.05, 5.75, 0), mat=p["wood_warm"])
    for bz in (-9.2, -3.2, 3.2, 9.2):
        add_cylinder(f"PorchPost_{bz}", 0.22, 0.26, 9.8, (7.95, 4.9, bz), segments=8, mat=p["wood_dark"])
    for wz in (-6.5, 0.0, 6.5):
        for wy in (2.6, 7.3):
            add_box(f"InnWin_{wz}_{wy}", (0.45, 1.9, 2.5), (6.42, wy, wz), mat=p["wood_dark"], bevel=0.04)
            add_box(f"InnGlow_{wz}_{wy}", (0.52, 1.5, 2.1), (6.45, wy, wz), mat=p["glow_amber"])
    export_glb("world/town_inn.glb")


def build_town_foundry():
    """13 x 9.5 x 22m Industrial Refinery Foundry with sawtooth roof, forge vents & twin 18m smokestacks."""
    reset_scene()
    p = get_palette()
    add_box("FoundryHull", (12.8, 9.2, 21.8), (0, 4.6, 0), mat=p["gunmetal"], bevel=0.14)
    for sz in (-6.5, 0.0, 6.5):
        add_wedge(f"Sawtooth_{sz}", 12.6, 2.2, 5.6, 0.8, (0, 10.3, sz), mat=p["rust_plate"])
        add_box(f"FurnaceVent_{sz}", (0.42, 2.2, 3.2), (-6.45, 3.0, sz), mat=p["glow_ember"])
    # Twin banded smokestacks
    for fz in (-5.0, 5.0):
        add_cylinder(f"Stack_{fz}", 0.95, 1.38, 17.5, (1.0, 14.2, fz), segments=12, mat=p["charred"])
        for ry in (12.0, 17.0, 22.0):
            add_torus(f"StackBand_{fz}_{ry}", 1.25 - (ry - 12.0) * 0.025, 0.10, (1.0, ry, fz), major_seg=12, minor_seg=6, mat=p["rust_plate"])
    export_glb("world/town_foundry.glb")


def build_town_shop():
    """16 x 6.5 x 9m Desert Bazaar Shophouse with adobe masonry, timber joists & canvas awning."""
    reset_scene()
    p = get_palette()
    add_box("ShopBody", (15.8, 6.2, 8.8), (0, 3.1, 0), mat=p["sandstone_light"], bevel=0.14)
    add_box("RoofParapet", (16.4, 0.75, 9.4), (0, 6.4, 0), mat=p["sandstone_dark"], bevel=0.08)
    for bx in (-6.0, -2.0, 2.0, 6.0):
        add_cylinder(f"Joist_{bx}", 0.18, 0.18, 10.2, (bx, 5.6, 0), (math.pi / 2, 0, 0), segments=8, mat=p["wood_dark"])
    for wx in (-4.4, 4.4):
        add_box(f"ShopWin_{wx}", (2.6, 1.8, 0.35), (wx, 2.6, 4.45), mat=p["wood_dark"])
        add_box(f"ShopGlow_{wx}", (2.2, 1.4, 0.42), (wx, 2.6, 4.48), mat=p["glow_amber"])
    add_box("DoorFrame", (2.6, 3.2, 0.4), (0, 1.6, 4.45), mat=p["wood_dark"])
    export_glb("world/town_shop.glb")


def build_outpost_bunker():
    """12 x 5.2 x 9m Armored Desert Frontier Trade Bunker with blast buttresses, dish & roof condenser."""
    reset_scene()
    p = get_palette()
    add_box("BunkerCore", (11.8, 4.8, 8.8), (0, 2.4, 0), mat=p["rust_plate"], bevel=0.16)
    add_box("BunkerRoof", (12.4, 0.65, 9.4), (0, 5.05, 0), mat=p["gunmetal"], bevel=0.10)
    for sx in (-4.6, 4.6):
        add_wedge(f"BlastButtress_{sx}", 1.4, 4.4, 1.2, 0.3, (sx, 2.2, 4.6), mat=p["dark_iron"])
    add_box("VisorSlit", (6.2, 0.85, 0.35), (0, 3.4, 4.45), mat=p["dark_iron"])
    add_box("InteriorGlow", (5.6, 0.45, 0.40), (0, 3.4, 4.48), mat=p["glow_green"])
    add_box("RoofAC", (2.8, 1.25, 2.2), (-3.2, 5.95, -1.5), mat=p["steel"], bevel=0.06)
    add_box("RoofSolar", (4.2, 0.16, 2.8), (2.5, 5.85, -1.0), (-0.25, 0, 0), mat=p["solar_cell"], bevel=0.04)
    export_glb("world/outpost_bunker.glb")


def build_fortress_keep():
    """15 x 21.5 x 13m Desert Citadel Warlord Keep with battered armor walls & command tower."""
    reset_scene()
    p = get_palette()
    add_box("KeepLower", (15.0, 12.0, 13.0), (0, 6.0, 0), mat=p["sandstone_dark"], bevel=0.22)
    add_box("KeepUpper", (13.4, 9.2, 11.4), (0, 16.4, 0), mat=p["rust_heavy"], bevel=0.18)
    add_box("KeepCrown", (14.6, 1.2, 12.6), (0, 21.3, 0), mat=p["gunmetal"], bevel=0.12)
    for sx in (-5.5, 0.0, 5.5):
        add_box(f"Embrasure_{sx}", (1.2, 2.6, 0.45), (sx, 16.5, 5.75), mat=p["glow_red"])
        add_box(f"Rib_{sx}", (1.4, 12.2, 1.0), (sx, 6.1, 6.6), mat=p["gunmetal"], bevel=0.06)
    export_glb("world/fortress_keep.glb")


def build_camp_tower():
    """4 x 12 x 4m Raider Scrap-Steel Watchtower with scaffold legs, sniper nest & brazier."""
    reset_scene()
    p = get_palette()
    for sx in (-1.65, 1.65):
        for sz in (-1.65, 1.65):
            add_cylinder(f"Leg_{sx}_{sz}", 0.22, 0.28, 12.0, (sx, 6.0, sz), segments=8, mat=p["rust_heavy"])
    for hy in (3.5, 7.0, 10.2):
        add_box(f"Platform_{hy}", (3.9, 0.28, 3.9), (0, hy, 0), mat=p["wood_dark"], bevel=0.04)
    # Upper armored sniper parapet
    for side in (-1, 1):
        add_corrugated_panel(f"ShieldX_{side}", 3.9, 1.8, 0.14, 6, (0, 11.2, side * 1.92), mat=p["corrugated"])
        add_corrugated_panel(f"ShieldZ_{side}", 3.9, 1.8, 0.14, 6, (side * 1.92, 11.2, 0), (0, 0, math.pi / 2), mat=p["rust_plate"])
    export_glb("world/camp_tower.glb")


if __name__ == "__main__":
    build_town_hall()
    build_town_market()
    build_town_garage()
    build_town_inn()
    build_town_foundry()
    build_town_shop()
    build_outpost_bunker()
    build_fortress_keep()
    build_camp_tower()
    print("=== POI ARCHITECTURAL GLBS COMPLETE ===")
