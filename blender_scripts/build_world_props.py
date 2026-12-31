"""Generate high-detail Blender 4.0.2 GLB assets for Desert World Props & POI Landmarks."""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
import bpy
from mathutils import Euler, Vector
from common import (
    add_box,
    add_corrugated_panel,
    add_cylinder,
    add_sphere,
    add_torus,
    add_tube_along_points,
    add_wedge,
    apply_box_uvs,
    export_glb,
    get_palette,
    render_preview,
    reset_scene,
    to_b,
)


def _noise3(x: float, y: float, z: float) -> float:
    return (
        math.sin(x * 2.1 + y * 1.7) * 0.45
        + math.cos(y * 3.3 - z * 2.4) * 0.35
        + math.sin(z * 4.7 + x * 3.1) * 0.20
    )


def build_rock_boulder():
    """Sculpted wind-eroded stratified sandstone boulder (unit radius ~1.0, grounded)."""
    reset_scene()
    p = get_palette()
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        strata = math.sin(z * 9.5) * 0.085
        n = _noise3(x * 1.6, y * 1.6, z * 1.8) * 0.22
        scale = 1.0 + n + strata
        v.co.x = x * scale * 1.12
        v.co.y = y * scale * 0.96
        v.co.z = z * scale * 0.78
        if v.co.z < -0.38:
            v.co.z = -0.38 + (v.co.z + 0.38) * 0.25
        v.co.z += 0.42
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm, uv_scale=0.9)
    mesh = bpy.data.meshes.new("SandstoneBoulder")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("SandstoneBoulder", mesh)
    obj.data.materials.append(p["sandstone"])
    bpy.context.collection.objects.link(obj)
    export_glb("world/rock_boulder.glb")


def build_mesa():
    """Sculpted stratified red-rock mesa (unit base radius 1.0, height 1.0, grounded at y=0)."""
    reset_scene()
    p = get_palette()
    bm = bmesh.new()
    rings = 10
    segs = 24
    vert_rings = []
    for r_idx in range(rings + 1):
        t = r_idx / rings
        if t < 0.25:
            base_r = 1.05 - t * 0.72
        elif t < 0.55:
            base_r = 0.87 - (t - 0.25) * 0.45
        elif t < 0.75:
            base_r = 0.73 - (t - 0.55) * 0.28
        else:
            base_r = 0.67 - (t - 0.75) * 0.22
        z = t * 1.0
        ring = []
        for s in range(segs):
            ang = (s / segs) * math.tau
            flute = 1.0 + 0.08 * math.sin(ang * 5 + t * 2.0) + 0.05 * math.cos(ang * 9 - t * 4.0)
            rad = base_r * flute
            ring.append(bm.verts.new((math.cos(ang) * rad, math.sin(ang) * rad, z)))
        vert_rings.append(ring)

    for i in range(rings):
        r1, r2 = vert_rings[i], vert_rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r1[s], r1[sn], r2[sn], r2[s]))
    top_center = bm.verts.new((0, 0, 1.01))
    top_ring = vert_rings[-1]
    for s in range(segs):
        sn = (s + 1) % segs
        bm.faces.new((top_ring[s], top_ring[sn], top_center))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm, uv_scale=4.0)

    mesh = bpy.data.meshes.new("StratifiedMesa")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("StratifiedMesa", mesh)
    obj.data.materials.append(p["sandstone"])
    bpy.context.collection.objects.link(obj)
    add_cylinder("StrataCap", 0.62, 0.66, 0.14, (0, 0.94, 0), segments=18, mat=p["sandstone_dark"], smooth=False)
    add_cylinder("StrataMid", 0.80, 0.86, 0.16, (0, 0.48, 0), segments=18, mat=p["sandstone_light"], smooth=False)
    export_glb("world/mesa.glb")


def build_leviathan_ribs():
    """Colossal bleached desert leviathan ribcage & spinal column emerging from dunes."""
    reset_scene()
    p = get_palette()
    # Half-buried spine vertebrae
    for i in range(7):
        sz = i * 3.1 - 1.5
        add_cylinder(f"Vertebra_{i}", 0.95, 1.05, 1.85, (0, 0.45, sz), (math.pi / 2, 0, 0), segments=10, mat=p["bone"], bevel=0.14)
        add_box(f"SpineFin_{i}", (0.38, 1.25, 0.72), (0, 1.35, sz), mat=p["bone"], bevel=0.08)
    # 5 towering curving organic ribs arching out of the sand
    for r in range(5):
        rad = 6.2 + math.sin(r * 0.75) * 1.4
        z = r * 3.6
        for side in (-1, 1):
            pts = []
            rads = []
            for k in range(8):
                t = k / 7.0
                ang = t * math.pi * 0.72
                rx = side * math.sin(ang) * rad
                ry = -0.6 + math.sin(ang * 0.82) * (rad * 0.95)
                rz = z + t * 0.9
                pts.append((rx, ry, rz))
                rads.append(0.55 * (1.0 - t * 0.72))
            add_tube_along_points(f"Rib_{r}_{side}", pts, rads, segments=8, mat=p["bone"])
    export_glb("world/leviathan_ribs.glb")
    render_preview("world_ribs.png", 440, 320, 20, angle_deg=42, elev_deg=22)


def build_rusted_pylon():
    """Tilted 19m high-voltage steel lattice transmission pylon with ceramic insulators."""
    reset_scene()
    p = get_palette()
    # 4 tapering lattice tower legs
    for sx in (-1, 1):
        for sz in (-1, 1):
            add_tube_along_points(
                f"PylonLeg_{sx}_{sz}",
                [(sx * 1.45, 0.0, sz * 1.45), (sx * 0.85, 9.5, sz * 0.85), (sx * 0.35, 19.2, sz * 0.35)],
                [0.16, 0.12, 0.08],
                segments=6,
                mat=p["rust_plate"],
            )
    # Horizontal cross-bracing rings
    for hy in (3.5, 7.5, 11.5, 15.5, 18.8):
        t = hy / 19.2
        w = 2.9 * (1.0 - t * 0.72)
        add_box(f"Brace_{hy}", (w, 0.16, w), (0, hy, 0), mat=p["rust_heavy"])
    # Upper & lower transmission cross-arms + ceramic insulator stacks
    for cy, cw in ((13.5, 7.4), (17.2, 9.6)):
        add_box(f"CrossArm_{cy}", (cw, 0.42, 0.45), (0, cy, 0), mat=p["rust_plate"], bevel=0.04)
        for side in (-1, 1):
            ix = side * (cw * 0.46)
            add_cylinder(f"Insulator_{cy}_{side}", 0.16, 0.20, 1.05, (ix, cy - 0.65, 0), segments=8, mat=p["alloy"])
            add_torus(f"InsRing_{cy}_{side}", 0.24, 0.05, (ix, cy - 0.65, 0), major_seg=10, minor_seg=6, mat=p["med_white"])
    export_glb("world/rusted_pylon.glb")


def build_desert_palm():
    """Sculpted oasis date palm tree (~8.5m tall) with curved ringed trunk & arched fronds."""
    reset_scene()
    p = get_palette()
    # Curved ringed palm trunk
    trunk_pts = [(0.0, 0.0, 0.0), (0.28, 2.0, 0.12), (0.62, 4.2, 0.22), (0.88, 6.2, 0.18), (0.96, 7.8, 0.05)]
    add_tube_along_points("PalmTrunk", trunk_pts, [0.46, 0.38, 0.33, 0.29, 0.26], segments=10, mat=p["palm_bark"])
    # Bark rings along trunk
    for i in range(1, 9):
        t = i / 9.0
        tx = 0.96 * math.sin(t * math.pi * 0.55)
        ty = t * 7.6
        add_torus(f"BarkRing_{i}", 0.42 - t * 0.14, 0.06, (tx, ty, 0.14), major_seg=10, minor_seg=5, mat=p["wood_dark"])
    # Golden date clusters under crown
    for d in range(4):
        ang = (d / 4.0) * math.tau + 0.3
        add_sphere(f"Dates_{d}", 0.28, (0.96 + math.cos(ang) * 0.42, 7.35, 0.05 + math.sin(ang) * 0.42), (0.8, 1.3, 0.8), mat=p["rust_ochre"])
    # 11 gracefully arched sculpted palm fronds (two tiers)
    crown = (0.96, 7.85, 0.05)
    for tier, (count, lift, reach, mat_key) in enumerate(((6, 1.35, 3.6, "palm_leaf"), (5, 0.45, 3.1, "palm_leaf_dry"))):
        for f in range(count):
            ang = (f / count) * math.tau + tier * 0.52
            ca, sa = math.cos(ang), math.sin(ang)
            pts = [
                crown,
                (crown[0] + ca * reach * 0.35, crown[1] + lift, crown[2] + sa * reach * 0.35),
                (crown[0] + ca * reach * 0.72, crown[1] + lift * 0.55, crown[2] + sa * reach * 0.72),
                (crown[0] + ca * reach, crown[1] - 0.85, crown[2] + sa * reach),
            ]
            add_tube_along_points(f"FrondSpine_{tier}_{f}", pts, [0.09, 0.07, 0.045, 0.02], segments=6, mat=p["palm_bark"])
            # Sculpted leaflet blade along the arching frond
            for k in range(1, 5):
                frac = k / 5.0
                px = crown[0] + ca * reach * frac
                py = crown[1] + lift * math.sin(frac * math.pi * 0.85) - (frac ** 2) * 0.85
                pz = crown[2] + sa * reach * frac
                blade_w = 1.25 * math.sin(frac * math.pi)
                add_box(
                    f"Leaf_{tier}_{f}_{k}",
                    (blade_w, 0.06, 0.72),
                    (px, py, pz),
                    (0.35 * frac, 0, -ang + math.pi / 2),
                    mat=p[mat_key],
                )
    export_glb("world/desert_palm.glb")
    render_preview("world_palm.png", 440, 440, 20, angle_deg=35, elev_deg=18)


def build_caravan_wagon():
    """Weathered desert merchant wagon with spoked wheels, timber hoop frame & tattered canvas."""
    reset_scene()
    p = get_palette()
    # Planked wooden wagon bed & slatted side rails
    add_box("WagonBed", (6.6, 0.45, 3.05), (0, 0.85, 0), mat=p["wood_dark"], bevel=0.04)
    for sz in (-1.45, 1.45):
        add_box(f"SideWall_{sz}", (6.5, 0.95, 0.16), (0, 1.48, sz), mat=p["wood_warm"], bevel=0.03)
    add_box("FrontBoard", (0.18, 1.05, 3.0), (-3.25, 1.52, 0), mat=p["wood_warm"])
    # Curved wooden canopy hoops + draped desert canvas cover
    for hx in (-2.6, -1.3, 0.0, 1.3, 2.6):
        add_torus(f"Hoop_{hx}", 1.48, 0.07, (hx, 1.92, 0), (math.pi / 2, 0, math.pi / 2), major_seg=14, minor_seg=6, arc_angle=math.pi, mat=p["wood_dark"])
    add_cylinder("CanvasTop", 1.54, 1.54, 5.4, (0, 1.92, 0), (0, math.pi / 2, 0), segments=14, mat=p["canvas"], cap_ends=False)
    # 4 authentic 8-spoked iron-rimmed wooden wagon wheels
    for wx in (-2.05, 2.05):
        for wz in (-1.65, 1.65):
            add_torus(f"WheelRim_{wx}_{wz}", 0.78, 0.09, (wx, 0.78, wz), (math.pi / 2, 0, 0), major_seg=16, minor_seg=6, mat=p["wood_dark"])
            add_torus(f"WheelTire_{wx}_{wz}", 0.86, 0.04, (wx, 0.78, wz), (math.pi / 2, 0, 0), major_seg=16, minor_seg=6, mat=p["rust_heavy"])
            add_cylinder(f"WheelHub_{wx}_{wz}", 0.18, 0.18, 0.34, (wx, 0.78, wz), (math.pi / 2, 0, 0), segments=10, mat=p["dark_iron"])
            for sp in range(4):
                ang = (sp / 4.0) * math.pi
                add_cylinder(f"Spoke_{wx}_{wz}_{sp}", 0.045, 0.045, 1.52, (wx, 0.78, wz), (0, ang, 0), segments=6, mat=p["wood_warm"])
    # Cargo crates strapped on rear deck
    add_box("RearChest", (1.25, 0.85, 1.45), (2.55, 1.52, 0), mat=p["food_crate"], bevel=0.04)
    export_glb("world/caravan_wagon.glb")
    render_preview("world_wagon.png", 512, 384, 20, angle_deg=35, elev_deg=20)


def build_wreck_hulk():
    """Sunken split leviathan crawler hull with exposed steel ribs & crushed drive gears."""
    reset_scene()
    p = get_palette()
    # Massive canted armored prow hull half-buried in sand
    add_box("HullCore", (17.5, 6.8, 10.5), (0, 2.2, 0), (0.20, -0.16, 0.45), mat=p["rust_heavy"], bevel=0.35)
    add_wedge("ProwBeak", 11.2, 6.4, 5.2, 1.6, (-8.8, 2.8, 3.8), (0.20, -0.16, 0.45), mat=p["rust_plate"])
    # Exposed giant structural rib frames tearing out of the deck
    for r in range(5):
        rx = -4.5 + r * 2.8
        add_box(f"RibFrame_{r}", (0.65, 9.2, 1.8), (rx, 4.6, -2.5 + r * 0.4), (-0.18, 0.25, 0.42), mat=p["dark_iron"], bevel=0.08)
    # Crushed giant crawler track drum & broken exhaust pipes
    add_cylinder("CrushedDrum", 3.6, 3.6, 5.5, (6.2, 1.9, 4.8), (0.15, math.pi / 2 + 0.3, 0.4), segments=16, mat=p["gunmetal"], bevel=0.2)
    add_cylinder("BrokenStack", 0.85, 1.15, 9.5, (-3.2, 6.8, -3.5), (0.35, 0.25, 0.1), segments=10, mat=p["charred"])
    export_glb("world/wreck_hulk.glb")
    render_preview("world_wreck.png", 512, 384, 20, angle_deg=35, elev_deg=24)


def build_raid_hulk():
    """Burned-out charred raider buggy chassis with twisted roll-cage & blown engine."""
    reset_scene()
    p = get_palette()
    add_box("CharredBody", (5.2, 1.45, 2.75), (0, 0.95, 0), (0.10, -0.14, 0), mat=p["charred"], bevel=0.12)
    add_box("BentHood", (2.4, 0.55, 2.35), (-1.4, 1.65, 0), (0.18, 0.32, 0.12), mat=p["rust_heavy"], bevel=0.06)
    add_tube_along_points("BentCage", [(0.2, 1.5, -1.1), (0.6, 2.6, -0.8), (1.8, 2.2, 0.2), (1.9, 1.3, 1.1)], 0.09, segments=6, mat=p["dark_iron"])
    for wx, wz in ((-1.6, -1.5), (1.6, 1.5)):
        add_cylinder(f"BurnedWheel_{wx}", 0.65, 0.65, 0.42, (wx, 0.62, wz), (math.pi / 2, 0, 0.2), segments=12, mat=p["rubber"])
    export_glb("world/raid_hulk.glb")


def build_trade_kiosk():
    """Armored outpost trade broker kiosk with sunshade hood, dish & glowing market terminal."""
    reset_scene()
    p = get_palette()
    add_box("KioskBody", (2.5, 2.85, 1.65), (0, 1.425, 0), mat=p["gunmetal"], bevel=0.08, bevel_segments=2)
    add_box("HazardBase", (2.68, 0.34, 1.82), (0, 0.17, 0), mat=p["hazard_yellow"], bevel=0.04)
    add_box("SunHood", (2.75, 0.22, 1.25), (0, 2.88, 0.42), (-0.28, 0, 0), mat=p["rust_plate"], bevel=0.04)
    add_box("ScreenBezel", (1.85, 1.15, 0.16), (0, 1.92, 0.82), mat=p["dark_iron"], bevel=0.03)
    add_box("MarketScreen", (1.62, 0.92, 0.08), (0, 1.92, 0.92), mat=p["glow_green"])
    add_box("CounterShelf", (2.25, 0.16, 0.62), (0, 1.08, 1.05), mat=p["steel"], bevel=0.03)
    add_cylinder("DishPole", 0.08, 0.10, 1.65, (-0.9, 3.65, -0.45), segments=8, mat=p["steel"])
    add_cylinder("Dish", 0.65, 0.12, 0.28, (-0.9, 4.45, -0.35), (math.pi / 2 - 0.35, 0, 0.25), segments=14, mat=p["alloy"])
    export_glb("world/trade_kiosk.glb")
    render_preview("world_kiosk.png", 400, 400, 20, angle_deg=155, elev_deg=18)


def build_radio_spire():
    """38m steel truss beacon tower with microwave dishes & glowing warning crown."""
    reset_scene()
    p = get_palette()
    for sx in (-1, 1):
        for sz in (-1, 1):
            add_tube_along_points(
                f"SpireLeg_{sx}_{sz}",
                [(sx * 2.2, 0.0, sz * 2.2), (sx * 1.15, 19.0, sz * 1.15), (sx * 0.42, 38.0, sz * 0.42)],
                [0.24, 0.16, 0.10],
                segments=6,
                mat=p["rust_plate"],
            )
    for hy in (6, 12, 18, 24, 30, 36):
        t = hy / 38.0
        w = 4.4 * (1.0 - t * 0.78)
        add_box(f"Ring_{hy}", (w, 0.24, w), (0, hy, 0), mat=p["steel"])
    # Maintenance platform & dual microwave dishes
    add_cylinder("Platform", 2.2, 2.2, 0.28, (0, 28.0, 0), segments=10, mat=p["dark_iron"])
    for side in (-1, 1):
        add_cylinder(f"Dish_{side}", 1.65, 0.35, 0.65, (side * 2.0, 30.5, 0), (0, side * (math.pi / 2 - 0.2), 0), segments=12, mat=p["alloy"])
    add_cylinder("AntennaTip", 0.08, 0.18, 4.5, (0, 40.0, 0), segments=8, mat=p["chrome"])
    export_glb("world/radio_spire.glb")


def build_fortress_bastion():
    """Battered octagonal sandstone desert citadel watchtower (radius ~4.8m, height 19.5m)."""
    reset_scene()
    p = get_palette()
    add_cylinder("BaseTalus", 4.9, 5.8, 3.8, (0, 1.9, 0), segments=8, mat=p["sandstone_dark"], smooth=False)
    add_cylinder("TowerShaft", 4.3, 4.9, 13.8, (0, 10.6, 0), segments=8, mat=p["sandstone"], smooth=False)
    add_cylinder("CrownCollar", 4.85, 4.55, 1.8, (0, 18.2, 0), segments=8, mat=p["rust_plate"], smooth=False)
    # 8 Heavy iron crenelation merlons around parapet
    for i in range(8):
        ang = (i / 8.0) * math.tau
        mx, mz = math.cos(ang) * 4.45, math.sin(ang) * 4.45
        add_box(f"Merlon_{i}", (1.95, 1.65, 0.72), (mx, 19.8, mz), (0, 0, -ang + math.pi / 2), mat=p["gunmetal"], bevel=0.06)
    # Glowing fire brazier atop tower
    add_cylinder("Brazier", 1.15, 0.75, 0.95, (0, 19.6, 0), segments=10, mat=p["dark_iron"])
    add_sphere("BrazierFire", 0.95, (0, 20.4, 0), mat=p["glow_amber"])
    export_glb("world/fortress_bastion.glb")


def build_town_watertower():
    """Aquifer desert town cistern water tower (matches 14x14 base + elevated blue tank)."""
    reset_scene()
    p = get_palette()
    add_box("PumpHouse", (13.6, 6.8, 13.6), (0, 3.4, 0), mat=p["sandstone_light"], bevel=0.18)
    add_box("PumpRoof", (14.4, 0.65, 14.4), (0, 7.05, 0), mat=p["rust_plate"], bevel=0.08)
    for sx in (-4.8, 4.8):
        for sz in (-4.8, 4.8):
            add_cylinder(f"SupportLeg_{sx}_{sz}", 0.42, 0.55, 5.2, (sx, 9.2, sz), segments=8, mat=p["dark_iron"])
    add_cylinder("WaterTank", 5.8, 5.8, 7.8, (0, 13.2, 0), segments=18, mat=p["tank_blue"], bevel=0.16)
    for ry in (10.5, 13.2, 15.8):
        add_torus(f"TankHoop_{ry}", 5.92, 0.14, (0, ry, 0), major_seg=20, minor_seg=6, mat=p["steel"])
    add_cylinder("ConicalRoof", 0.4, 6.3, 2.8, (0, 18.5, 0), segments=18, mat=p["rust_heavy"])
    add_torus("Catwalk", 6.6, 0.22, (0, 9.6, 0), major_seg=20, minor_seg=6, mat=p["steel"])
    export_glb("world/town_watertower.glb")


if __name__ == "__main__":
    build_rock_boulder()
    build_mesa()
    build_leviathan_ribs()
    build_rusted_pylon()
    build_desert_palm()
    build_caravan_wagon()
    build_wreck_hulk()
    build_raid_hulk()
    build_trade_kiosk()
    build_radio_spire()
    build_fortress_bastion()
    build_town_watertower()
    print("=== DESERT WORLD PROPS & LANDMARKS COMPLETE ===")
