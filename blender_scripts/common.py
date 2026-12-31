"""Shared Blender 4.0.2 asset-building toolkit for CRAWL.

Coordinate convention:
  Three.js uses (X right, Y up, Z toward viewer / -Z forward).
  Blender glTF exporter (export_yup=True) maps:
      Blender (bx, by, bz) -> Three.js (bx, bz, -by)
  Therefore, to place geometry at Three.js (tx, ty, tz):
      to_b(tx, ty, tz) = (tx, -tz, ty)
"""

import math
import os
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

REPO_ROOT = "/home/antigravity/JohnTheKraken/crawl"
MODELS_DIR = os.path.join(REPO_ROOT, "assets", "models")
VFX_DIR = os.path.join(REPO_ROOT, "assets", "vfx")
PREVIEW_DIR = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/a5059039-a9dd-47e8-81a2-d864fdd6cdd0/scratch/previews"
)

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(VFX_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def to_b(tx: float, ty: float, tz: float) -> tuple[float, float, float]:
    """Convert Three.js (x, y_up, z) coordinates to Blender (x, y_fwd, z_up)."""
    return (tx, -tz, ty)


def reset_scene():
    """Reset Blender to a clean empty scene with no default objects."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def _make_pbr_mat(
    name: str,
    color: tuple[float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.7,
    emission: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    return mat


def get_palette() -> dict[str, bpy.types.Material]:
    """Cohesive Diesel-Dune Brutalism PBR material palette."""
    return {
        # Metals & Industrial Armor
        "gunmetal": _make_pbr_mat("Gunmetal", (0.14, 0.155, 0.175), metallic=0.84, roughness=0.44),
        "dark_iron": _make_pbr_mat("DarkIron", (0.085, 0.09, 0.10), metallic=0.78, roughness=0.58),
        "steel": _make_pbr_mat("WeatheredSteel", (0.28, 0.30, 0.33), metallic=0.76, roughness=0.50),
        "alloy": _make_pbr_mat("HardenedAlloy", (0.56, 0.65, 0.72), metallic=0.88, roughness=0.28),
        "chrome": _make_pbr_mat("PolishedChrome", (0.76, 0.79, 0.82), metallic=0.95, roughness=0.18),
        "rust_heavy": _make_pbr_mat("RustHeavy", (0.34, 0.17, 0.09), metallic=0.48, roughness=0.78),
        "rust_plate": _make_pbr_mat("RustPlate", (0.44, 0.24, 0.13), metallic=0.52, roughness=0.72),
        "rust_ochre": _make_pbr_mat("RustOchre", (0.56, 0.33, 0.15), metallic=0.35, roughness=0.80),
        "corrugated": _make_pbr_mat("CorrugatedMetal", (0.31, 0.29, 0.27), metallic=0.58, roughness=0.68),
        "brass": _make_pbr_mat("HammeredBrass", (0.72, 0.51, 0.18), metallic=0.84, roughness=0.34),
        "copper": _make_pbr_mat("OxidizedCopper", (0.68, 0.34, 0.17), metallic=0.82, roughness=0.38),
        "hazard_yellow": _make_pbr_mat("HazardYellow", (0.82, 0.56, 0.09), metallic=0.25, roughness=0.55),
        "hazard_black": _make_pbr_mat("HazardBlack", (0.07, 0.075, 0.08), metallic=0.25, roughness=0.65),
        "painted_hull": _make_pbr_mat("PaintedHull", (0.42, 0.34, 0.22), metallic=0.35, roughness=0.60),
        "bunker_concrete": _make_pbr_mat("BunkerConcrete", (0.52, 0.47, 0.41), metallic=0.02, roughness=0.84),
        "charred": _make_pbr_mat("CharredSteel", (0.07, 0.06, 0.055), metallic=0.35, roughness=0.90),
        "rubber": _make_pbr_mat("TireRubber", (0.06, 0.06, 0.065), metallic=0.04, roughness=0.92),
        # Organic, Wood, Cloth, Leather & Bone
        "wood_warm": _make_pbr_mat("DesertWood", (0.42, 0.25, 0.13), metallic=0.02, roughness=0.84),
        "wood_dark": _make_pbr_mat("WalnutWood", (0.24, 0.14, 0.07), metallic=0.02, roughness=0.82),
        "leather": _make_pbr_mat("WornLeather", (0.22, 0.12, 0.07), metallic=0.05, roughness=0.76),
        "leather_tan": _make_pbr_mat("TanLeather", (0.46, 0.29, 0.16), metallic=0.04, roughness=0.78),
        "canvas": _make_pbr_mat("DesertCanvas", (0.74, 0.64, 0.47), metallic=0.0, roughness=0.90),
        "canvas_olive": _make_pbr_mat("OliveCanvas", (0.27, 0.34, 0.25), metallic=0.0, roughness=0.88),
        "canvas_teal": _make_pbr_mat("HaulerTeal", (0.16, 0.38, 0.33), metallic=0.02, roughness=0.84),
        "canvas_gold": _make_pbr_mat("ExpeditionGold", (0.64, 0.46, 0.14), metallic=0.08, roughness=0.78),
        "crimson_cloth": _make_pbr_mat("RaiderCrimson", (0.48, 0.10, 0.07), metallic=0.02, roughness=0.86),
        "bone": _make_pbr_mat("BleachedBone", (0.82, 0.76, 0.64), metallic=0.0, roughness=0.82),
        # Desert Rock, Sand & Foliage
        "sandstone": _make_pbr_mat("RedSandstone", (0.54, 0.28, 0.16), metallic=0.02, roughness=0.93),
        "sandstone_dark": _make_pbr_mat("DarkSandstone", (0.37, 0.19, 0.11), metallic=0.02, roughness=0.95),
        "sandstone_light": _make_pbr_mat("OchreSandstone", (0.70, 0.46, 0.26), metallic=0.02, roughness=0.91),
        "basalt": _make_pbr_mat("VolcanicBasalt", (0.16, 0.15, 0.155), metallic=0.05, roughness=0.84),
        "salt_crust": _make_pbr_mat("SaltCrust", (0.78, 0.67, 0.51), metallic=0.0, roughness=0.86),
        "palm_bark": _make_pbr_mat("PalmBark", (0.32, 0.21, 0.12), metallic=0.0, roughness=0.94),
        "palm_leaf": _make_pbr_mat("PalmLeaf", (0.18, 0.36, 0.14), metallic=0.02, roughness=0.72),
        "palm_leaf_dry": _make_pbr_mat("PalmLeafDry", (0.38, 0.42, 0.17), metallic=0.02, roughness=0.78),
        # Specialized Functional Paints
        "tank_blue": _make_pbr_mat("CisternBlue", (0.12, 0.40, 0.62), metallic=0.42, roughness=0.42),
        "tank_yellow": _make_pbr_mat("FuelYellow", (0.80, 0.56, 0.10), metallic=0.42, roughness=0.44),
        "med_white": _make_pbr_mat("MedWhite", (0.84, 0.82, 0.76), metallic=0.08, roughness=0.58),
        "med_red": _make_pbr_mat("MedRed", (0.82, 0.12, 0.08), metallic=0.1, roughness=0.42),
        "food_crate": _make_pbr_mat("FoodCrate", (0.62, 0.36, 0.17), metallic=0.04, roughness=0.84),
        "jerky": _make_pbr_mat("JerkyPack", (0.36, 0.13, 0.07), metallic=0.04, roughness=0.86),
        "solar_cell": _make_pbr_mat(
            "SolarCell", (0.04, 0.10, 0.24), metallic=0.82, roughness=0.16,
            emission=(0.03, 0.12, 0.28), emission_strength=0.4,
        ),
        "glass_dark": _make_pbr_mat("TintedGlass", (0.06, 0.11, 0.14), metallic=0.2, roughness=0.12),
        # Creatures
        "chitin_dark": _make_pbr_mat("ChitinDark", (0.18, 0.11, 0.07), metallic=0.22, roughness=0.42),
        "chitin_plate": _make_pbr_mat("ChitinPlate", (0.34, 0.20, 0.11), metallic=0.18, roughness=0.48),
        "chitin_belly": _make_pbr_mat("ChitinBelly", (0.50, 0.31, 0.16), metallic=0.08, roughness=0.68),
        "wurm_hide": _make_pbr_mat("WurmHide", (0.36, 0.20, 0.11), metallic=0.08, roughness=0.76),
        "wurm_armor": _make_pbr_mat("WurmArmor", (0.20, 0.12, 0.08), metallic=0.24, roughness=0.52),
        "wurm_fang": _make_pbr_mat("WurmFang", (0.86, 0.78, 0.62), metallic=0.05, roughness=0.36),
        # Emissives (glow dramatically under Godot 4 Forward+ ACES + Bloom!)
        "glow_amber": _make_pbr_mat(
            "GlowAmber", (1.0, 0.70, 0.18), metallic=0.0, roughness=0.2,
            emission=(1.0, 0.66, 0.14), emission_strength=3.4,
        ),
        "glow_ember": _make_pbr_mat(
            "GlowEmber", (1.0, 0.34, 0.06), metallic=0.0, roughness=0.25,
            emission=(1.0, 0.30, 0.04), emission_strength=4.2,
        ),
        "glow_cyan": _make_pbr_mat(
            "GlowCyan", (0.22, 0.92, 1.0), metallic=0.0, roughness=0.18,
            emission=(0.18, 0.88, 1.0), emission_strength=3.8,
        ),
        "glow_green": _make_pbr_mat(
            "GlowGreen", (0.18, 0.95, 0.56), metallic=0.0, roughness=0.2,
            emission=(0.15, 0.92, 0.52), emission_strength=3.2,
        ),
        "glow_red": _make_pbr_mat(
            "GlowRed", (1.0, 0.18, 0.10), metallic=0.0, roughness=0.2,
            emission=(1.0, 0.16, 0.08), emission_strength=3.8,
        ),
        "glow_gold": _make_pbr_mat(
            "GlowGold", (1.0, 0.82, 0.28), metallic=0.3, roughness=0.18,
            emission=(1.0, 0.76, 0.20), emission_strength=4.4,
        ),
    }


def apply_box_uvs(bm: bmesh.types.BMesh, uv_scale: float | None = None):
    """Project clean distortion-free metric box UVs onto every face of a BMesh."""
    bm.faces.ensure_lookup_table()
    if not bm.verts:
        return
    if uv_scale is None:
        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        span = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs), 0.1)
        if span < 0.7:
            uv_scale = 2.6
        elif span < 3.5:
            uv_scale = 0.85
        elif span < 12.0:
            uv_scale = 0.38
        else:
            uv_scale = 0.18

    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * uv_scale, co.y * uv_scale
            elif ax >= ay:
                u, v = co.y * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)


def _link_obj(obj: bpy.types.Object, parent: bpy.types.Object | None = None):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _apply_smooth(mesh: bpy.types.Mesh, smooth: bool = True, auto_angle_deg: float = 42.0):
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True
            mesh.auto_smooth_angle = math.radians(auto_angle_deg)
    mesh.update()


def add_box(
    name: str,
    size: tuple[float, float, float],
    pos_t: tuple[float, float, float] = (0, 0, 0),
    rot_b: tuple[float, float, float] = (0, 0, 0),
    mat: bpy.types.Material | None = None,
    bevel: float = -1.0,
    bevel_segments: int = 2,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Create a beveled industrial box with Three.js/Godot dimensions (sx, sy_up, sz)."""
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    min_dim = min(sx, sy, sz)
    eff_bevel = min(max(min_dim * 0.045, 0.004), 0.07) if bevel < 0.0 else bevel
    if eff_bevel > 0.0:
        max_b = min_dim * 0.34
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(eff_bevel, max_b),
            segments=max(1, bevel_segments),
            affect="EDGES",
            clamp_overlap=True,
        )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _apply_smooth(mesh, smooth=(eff_bevel > 0.0), auto_angle_deg=38.0)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_b(*pos_t)
    obj.rotation_euler = Euler(rot_b, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    return _link_obj(obj, parent)


def add_cylinder(
    name: str,
    r_top: float,
    r_bot: float,
    height: float,
    pos_t: tuple[float, float, float] = (0, 0, 0),
    rot_b: tuple[float, float, float] = (0, 0, 0),
    segments: int = 20,
    mat: bpy.types.Material | None = None,
    bevel: float = -1.0,
    smooth: bool = True,
    cap_ends: bool = True,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Create a smooth high-detail vertical cylinder/cone at Three.js/Godot pos."""
    bm = bmesh.new()
    segs = max(segments, 18) if smooth else max(segments, 10)
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=height,
    )
    max_r = max(r_top, r_bot)
    eff_bevel = min(height * 0.05, max_r * 0.06, 0.05) if (bevel < 0.0 and cap_ends and max_r > 0.02) else max(0.0, bevel)
    if eff_bevel > 0.0 and cap_ends:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(
                bm,
                geom=cap_edges,
                offset=min(eff_bevel, height * 0.25, max_r * 0.28),
                segments=1,
                affect="EDGES",
                clamp_overlap=True,
            )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _apply_smooth(mesh, smooth=smooth, auto_angle_deg=44.0)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_b(*pos_t)
    obj.rotation_euler = Euler(rot_b, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    return _link_obj(obj, parent)


def add_sphere(
    name: str,
    radius: float,
    pos_t: tuple[float, float, float] = (0, 0, 0),
    scale_t: tuple[float, float, float] = (1, 1, 1),
    rot_b: tuple[float, float, float] = (0, 0, 0),
    u_seg: int = 16,
    v_seg: int = 12,
    mat: bpy.types.Material | None = None,
    smooth: bool = True,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=radius)
    sx, sy, sz = scale_t
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _apply_smooth(mesh, smooth=smooth)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_b(*pos_t)
    obj.rotation_euler = Euler(rot_b, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    return _link_obj(obj, parent)


def add_torus(
    name: str,
    major_r: float,
    minor_r: float,
    pos_t: tuple[float, float, float] = (0, 0, 0),
    rot_b: tuple[float, float, float] = (0, 0, 0),
    major_seg: int = 20,
    minor_seg: int = 8,
    arc_angle: float = math.tau,
    mat: bpy.types.Material | None = None,
    smooth: bool = True,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Create a full or partial torus in Blender XY plane (horizontal in Three.js XZ)."""
    bm = bmesh.new()
    is_full = abs(arc_angle - math.tau) < 1e-4
    steps = major_seg if is_full else major_seg + 1
    rings = []
    for i in range(steps):
        theta = (i / major_seg) * arc_angle
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_seg):
            phi = (j / minor_seg) * math.tau
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            v = bm.verts.new((r * ct, r * st, minor_r * sp))
            ring.append(v)
        rings.append(ring)
    ring_count = len(rings) if is_full else len(rings) - 1
    for i in range(ring_count):
        r1 = rings[i]
        r2 = rings[(i + 1) % len(rings)]
        for j in range(minor_seg):
            jn = (j + 1) % minor_seg
            bm.faces.new((r1[j], r2[j], r2[jn], r1[jn]))
    if not is_full:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _apply_smooth(mesh, smooth=smooth)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_b(*pos_t)
    obj.rotation_euler = Euler(rot_b, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    return _link_obj(obj, parent)


def add_wedge(
    name: str,
    width_x: float,
    height_y: float,
    depth_z: float,
    top_depth_z: float,
    pos_t: tuple[float, float, float] = (0, 0, 0),
    rot_b: tuple[float, float, float] = (0, 0, 0),
    mat: bpy.types.Material | None = None,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Sloped armor wedge/trapezoid centered at pos_t (slopes along Three.js -Z / Blender +Y)."""
    hx = width_x * 0.5
    hy = height_y * 0.5
    hz = depth_z * 0.5
    bm = bmesh.new()
    v0 = bm.verts.new((-hx, -hz, -hy))
    v1 = bm.verts.new((hx, -hz, -hy))
    v2 = bm.verts.new((hx, hz, -hy))
    v3 = bm.verts.new((-hx, hz, -hy))
    v4 = bm.verts.new((-hx, -hz, hy))
    v5 = bm.verts.new((hx, -hz, hy))
    v6 = bm.verts.new((hx, -hz + top_depth_z, hy))
    v7 = bm.verts.new((-hx, -hz + top_depth_z, hy))
    bm.faces.new((v0, v3, v2, v1))
    bm.faces.new((v4, v5, v6, v7))
    bm.faces.new((v0, v1, v5, v4))
    bm.faces.new((v2, v3, v7, v6))
    bm.faces.new((v1, v2, v6, v5))
    bm.faces.new((v3, v0, v4, v7))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_b(*pos_t)
    obj.rotation_euler = Euler(rot_b, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    return _link_obj(obj, parent)


def add_corrugated_panel(
    name: str,
    width: float,
    height: float,
    thickness: float,
    ribs: int,
    pos_t: tuple[float, float, float] = (0, 0, 0),
    rot_b: tuple[float, float, float] = (0, 0, 0),
    mat: bpy.types.Material | None = None,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Create a real 3D corrugated sheet metal panel (width along X, height along Three.js Y)."""
    bm = bmesh.new()
    segs = max(4, ribs * 2)
    dx = width / segs
    hx = width * 0.5
    hz = height * 0.5
    ht = thickness * 0.5
    amp = thickness * 0.7

    front_b, front_t, back_b, back_t = [], [], [], []
    for i in range(segs + 1):
        x = -hx + i * dx
        wave = amp if (i % 2 == 0) else -amp
        front_b.append(bm.verts.new((x, wave + ht, -hz)))
        front_t.append(bm.verts.new((x, wave + ht, hz)))
        back_b.append(bm.verts.new((x, wave - ht, -hz)))
        back_t.append(bm.verts.new((x, wave - ht, hz)))

    for i in range(segs):
        bm.faces.new((front_b[i], front_b[i + 1], front_t[i + 1], front_t[i]))
        bm.faces.new((back_b[i + 1], back_b[i], back_t[i], back_t[i + 1]))
        bm.faces.new((front_t[i], front_t[i + 1], back_t[i + 1], back_t[i]))
        bm.faces.new((back_b[i], back_b[i + 1], front_b[i + 1], front_b[i]))
    bm.faces.new((back_b[0], front_b[0], front_t[0], back_t[0]))
    bm.faces.new((front_b[-1], back_b[-1], back_t[-1], front_t[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_b(*pos_t)
    obj.rotation_euler = Euler(rot_b, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    return _link_obj(obj, parent)


def add_tube_along_points(
    name: str,
    points_t: list[tuple[float, float, float]],
    radii: list[float] | float,
    segments: int = 10,
    mat: bpy.types.Material | None = None,
    cap_ends: bool = True,
    smooth: bool = True,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Swept organic/pipe tube through a list of Three.js points with variable radius."""
    pts = [Vector(to_b(*p)) for p in points_t]
    r_list = [radii] * len(pts) if isinstance(radii, (int, float)) else radii
    bm = bmesh.new()
    rings = []
    for idx, p in enumerate(pts):
        if idx == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif idx == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[idx + 1] - pts[idx - 1]).normalized()
        up = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((1, 0, 0))
        side = tangent.cross(up).normalized()
        up2 = side.cross(tangent).normalized()
        rad = r_list[idx]
        ring = []
        for s in range(segments):
            ang = (s / segments) * math.tau
            offset = (side * math.cos(ang) + up2 * math.sin(ang)) * rad
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r1, r2 = rings[i], rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((r1[s], r2[s], r2[sn], r1[sn]))
    if cap_ends and len(rings) >= 2:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    _apply_smooth(mesh, smooth=smooth)
    obj = bpy.data.objects.new(name, mesh)
    if mat:
        obj.data.materials.append(mat)
    return _link_obj(obj, parent)


def export_glb(rel_path: str):
    """Export all mesh objects in the current scene to public/models/<rel_path>."""
    full_path = os.path.join(MODELS_DIR, rel_path)
    os.makedirs(os.path.dirname(full_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=full_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        use_selection=False,
    )
    size_kb = os.path.getsize(full_path) / 1024.0
    print(f"[EXPORT] {rel_path} ({size_kb:.1f} KB)")


def render_preview(filename: str, res_x: int = 512, res_y: int = 384, samples: int = 24, angle_deg: float = 35.0, elev_deg: float = 24.0):
    """Frame all mesh objects in the scene and render a crisp desert-lit Cycles preview."""
    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    if not mesh_objs:
        return

    # Compute combined world bounding box
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in mesh_objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    center = (min_v + max_v) * 0.5
    extent = (max_v - min_v)
    radius = max(0.25, extent.length * 0.5)
    dist = radius * 2.35

    # Setup warm desert studio lighting
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.cycles.samples = samples
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"

    world = bpy.data.worlds.new("DesertPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.58, 0.43, 0.29, 1.0)
    bg.inputs["Strength"].default_value = 0.75

    # Key sun + cool rim light
    sun_data = bpy.data.lights.new("SunKey", type="SUN")
    sun_data.energy = 3.8
    sun_data.color = (1.0, 0.91, 0.76)
    sun_obj = bpy.data.objects.new("SunKey", sun_data)
    sun_obj.rotation_euler = Euler((math.radians(52), math.radians(15), math.radians(-38)), "XYZ")
    bpy.context.collection.objects.link(sun_obj)

    rim_data = bpy.data.lights.new("RimLight", type="SUN")
    rim_data.energy = 1.4
    rim_data.color = (0.62, 0.78, 1.0)
    rim_obj = bpy.data.objects.new("RimLight", rim_data)
    rim_obj.rotation_euler = Euler((math.radians(40), math.radians(-10), math.radians(145)), "XYZ")
    bpy.context.collection.objects.link(rim_obj)

    # Camera framing from front-right 3/4 view (Three.js -Z is Blender +Y, so view from +Y/+X)
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    az = math.radians(angle_deg)
    el = math.radians(elev_deg)
    cam_pos = center + Vector((
        dist * math.cos(el) * math.sin(az),
        dist * math.cos(el) * math.cos(az),
        dist * math.sin(el),
    ))
    cam_obj.location = cam_pos
    direction = center - cam_pos
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    out_path = os.path.join(PREVIEW_DIR, filename)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)

    # Cleanup camera & lights so they don't pollute subsequent exports
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(sun_obj, do_unlink=True)
    bpy.data.objects.remove(rim_obj, do_unlink=True)
    print(f"[PREVIEW] {out_path}")
