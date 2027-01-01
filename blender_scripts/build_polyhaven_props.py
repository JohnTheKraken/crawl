#!/usr/bin/env python3
"""
CRAWL v2.2.0 — Poly Haven CC0 Standalone 3D Prop, Geology, Cache & Firearm Builder.
Imports verified CC0 1k glTF scans from Poly Haven into Blender 4.0.2, decimates to
snappy game-ready triangle budgets, normalizes exact collision-matched dimensions and
bottom-center pivots, prefixes Poly Haven materials with 'PH_' so Godot preserves 100%
of their scanned PBR maps, and exports compact .glb files into assets/models/.

Run via:
  blender --background --python blender_scripts/build_polyhaven_props.py
"""
import json
import math
import os
import sys
import bpy
import mathutils

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CACHE_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a5059039-a9dd-47e8-81a2-d864fdd6cdd0/scratch/polyhaven_cache"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_world_bbox(objs):
    mn = [1e9, 1e9, 1e9]
    mx = [-1e9, -1e9, -1e9]
    found = False
    bpy.context.view_layer.update()
    for o in objs:
        if o.type != "MESH" or not o.data or len(o.data.vertices) == 0:
            continue
        found = True
        for corner in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(corner)
            for i in range(3):
                if w[i] < mn[i]:
                    mn[i] = w[i]
                if w[i] > mx[i]:
                    mx[i] = w[i]
    if not found:
        return mathutils.Vector((0, 0, 0)), mathutils.Vector((0, 0, 0))
    return mathutils.Vector(mn), mathutils.Vector(mx)


def total_tris(objs) -> int:
    t = 0
    for o in objs:
        if o.type == "MESH" and o.data:
            for p in o.data.polygons:
                t += max(1, len(p.vertices) - 2)
    return t


def make_emissive_mat(name: str, color, strength: float = 3.2):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (color[0], color[1], color[2], 1.0)
            bsdf.inputs["Emission Strength"].default_value = strength
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (color[0], color[1], color[2], 1.0)
            bsdf.inputs["Emission Strength"].default_value = strength
    return m


def make_metal_mat(name: str, color=(0.18, 0.20, 0.22), metallic=0.88, roughness=0.35):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return m


def import_ph(
    asset_id: str,
    target_tris: int = 2400,
    keep_only_substrings=None,
    exclude_substrings=None,
    uniform_scale: float = 1.0,
    fit_max_dim: float = 0.0,
    fit_size_xyz=None,
    rot_euler=(0.0, 0.0, 0.0),
    offset=(0.0, 0.0, 0.0),
    center_xy: bool = True,
    ground_z: bool = True,
    keep_alpha: bool = False,
):
    """
    Imports a Poly Haven 1k glTF model, cleans hierarchy, decimates cleanly to target_tris,
    prefixes materials with PH_ so Godot retains authentic Poly Haven scanned PBR textures,
    normalizes center/ground pivot, and places at offset with rot_euler.
    """
    asset_dir = os.path.join(CACHE_DIR, asset_id)
    meta_path = os.path.join(asset_dir, "_entry.json")
    if not os.path.exists(meta_path):
        raise FileNotFoundError(f"Missing Poly Haven cache entry: {meta_path}")
    meta = json.load(open(meta_path, "r", encoding="utf-8"))
    gltf_path = os.path.join(asset_dir, meta["gltf"])

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=gltf_path)
    imported = [o for o in bpy.data.objects if o not in before]

    # Unparent meshes preserving world transform, remove empties/cameras/lights
    meshes = []
    to_delete = []
    for o in imported:
        if o.type == "MESH":
            nm_low = o.name.lower()
            keep = True
            if keep_only_substrings:
                keep = any(s.lower() in nm_low for s in keep_only_substrings)
            if exclude_substrings and any(s.lower() in nm_low for s in exclude_substrings):
                keep = False
            if keep:
                mw = o.matrix_world.copy()
                o.parent = None
                o.matrix_world = mw
                meshes.append(o)
            else:
                to_delete.append(o)
        else:
            to_delete.append(o)

    for o in to_delete:
        if o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)

    if not meshes:
        raise RuntimeError(f"No mesh objects retained for {asset_id}")

    # Make meshes single-user & clear shape keys so Decimate & transform_apply never fail!
    for o in meshes:
        if o.data and o.data.users > 1:
            o.data = o.data.copy()
        if o.data and o.data.shape_keys is not None:
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            try:
                bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
            except Exception:
                try:
                    o.shape_key_clear()
                except Exception:
                    pass

    # Prefix Poly Haven materials so Godot AssetLibrary keeps scanned PBR textures intact
    for o in meshes:
        for slot in o.material_slots:
            mat = slot.material
            if mat and not mat.name.startswith("PH_") and not mat.name.startswith("Glow"):
                mat.name = f"PH_{asset_id}_{mat.name}"
            if mat and keep_alpha and mat.blend_method == "OPAQUE":
                if mat.use_nodes:
                    bsdf = mat.node_tree.nodes.get("Principled BSDF")
                    if bsdf and bsdf.inputs["Alpha"].is_linked:
                        mat.blend_method = "CLIP"
                        mat.alpha_threshold = 0.45

    # Decimate heavy photogrammetry scans to clean game-ready poly budgets
    cur_t = total_tris(meshes)
    if target_tris > 0 and cur_t > target_tris:
        ratio = max(0.015, min(0.95, float(target_tris) / float(cur_t)))
        for o in meshes:
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            try:
                mod = o.modifiers.new(name="PHDecimate", type="DECIMATE")
                mod.decimate_type = "COLLAPSE"
                mod.ratio = ratio
                mod.use_collapse_triangulate = True
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass

    # Create temporary root empty to normalize rotation, scale, center_xy & ground_z cleanly
    root = bpy.data.objects.new(f"PH_{asset_id}_Root", None)
    bpy.context.collection.objects.link(root)
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = root
        o.matrix_parent_inverse = root.matrix_world.inverted()
        o.matrix_world = mw

    # Apply requested rotation first so bbox is measured in final orientation
    root.rotation_euler = rot_euler
    bpy.context.view_layer.update()

    mn, mx = get_world_bbox(meshes)
    sz = mx - mn

    # Compute scale
    sx = sy = sz_s = uniform_scale
    if fit_size_xyz is not None:
        sx = (fit_size_xyz[0] / max(0.001, sz.x)) if fit_size_xyz[0] > 0 else 1.0
        sy = (fit_size_xyz[1] / max(0.001, sz.y)) if fit_size_xyz[1] > 0 else 1.0
        sz_s = (fit_size_xyz[2] / max(0.001, sz.z)) if fit_size_xyz[2] > 0 else 1.0
    elif fit_max_dim > 0.0:
        mx_d = max(0.001, sz.x, sz.y, sz.z)
        u = fit_max_dim / mx_d
        sx = sy = sz_s = u

    root.scale = (sx, sy, sz_s)
    bpy.context.view_layer.update()

    mn2, mx2 = get_world_bbox(meshes)
    shift = mathutils.Vector((0.0, 0.0, 0.0))
    if center_xy:
        shift.x = -(mn2.x + mx2.x) * 0.5
        shift.y = -(mn2.y + mx2.y) * 0.5
    if ground_z:
        shift.z = -mn2.z
    root.location = shift + mathutils.Vector(offset)
    bpy.context.view_layer.update()

    # Bake transforms directly onto meshes and delete helper empty
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    bpy.data.objects.remove(root, do_unlink=True)

    return meshes


def optimize_scene_images(albedo_max: int = 1024, map_max: int = 512):
    """Scale embedded Poly Haven maps to game-ready resolution so .glb stays crisp & lean."""
    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0:
            continue
        nm = (img.name + " " + img.filepath).lower()
        is_aux = any(k in nm for k in ("nor_", "normal", "arm_", "rough", "metal", "ao_", "bump"))
        lim = map_max if is_aux else albedo_max
        if max(w, h) > lim:
            scale = float(lim) / float(max(w, h))
            nw = max(64, int(round(w * scale)))
            nh = max(64, int(round(h * scale)))
            try:
                img.scale(nw, nh)
                img.pack()
            except Exception:
                pass


def export_glb(rel_path: str, image_format: str = "JPEG", jpeg_quality: int = 84, albedo_max: int = 1024, map_max: int = 512):
    out_path = os.path.join(REPO_ROOT, rel_path)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    optimize_scene_images(albedo_max=albedo_max, map_max=map_max)

    # Apply transforms cleanly across all meshes
    bpy.ops.object.select_all(action="DESELECT")
    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in mesh_objs:
        if o.data and o.data.users > 1:
            o.data = o.data.copy()
        o.select_set(True)
    if mesh_objs:
        bpy.context.view_layer.objects.active = mesh_objs[0]
        try:
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        except Exception:
            pass

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format=image_format,
        export_jpeg_quality=jpeg_quality,
    )
    mn, mx = get_world_bbox(mesh_objs)
    sz = mx - mn
    kb = os.path.getsize(out_path) / 1024.0
    print(f"  [GLB] {rel_path:44s} | {total_tris(mesh_objs):5d} tris | size=({sz.x:.2f},{sz.y:.2f},{sz.z:.2f}) | {kb:6.0f} KB")


def add_box(name, size, loc, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    return o


def add_cyl(name, r, depth, loc, rot, mat, segs=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o


def build_all():
    print("=== CRAWL v2.2.0: Building 23 Poly Haven CC0 Standalone Models ===")

    # ── 1. DESERT GEOLOGY & ARID FLORA (6 Models) ────────────────────────────
    clear_scene()
    import_ph("boulder_01", target_tris=2200, fit_max_dim=2.45)
    export_glb("assets/models/world/rock_boulder.glb")

    clear_scene()
    import_ph("namaqualand_rocks_01", target_tris=2000, keep_only_substrings=["_a"], fit_max_dim=2.45)
    export_glb("assets/models/world/rock_boulder_02.glb")

    clear_scene()
    import_ph("rock_07", target_tris=1800, fit_max_dim=2.40)
    export_glb("assets/models/world/rock_boulder_03.glb")

    clear_scene()
    # Normalized to exact old mesa.glb footprint (~2.25 x 2.15 x 1.05) so desert_world.gd scaling stays 1:1!
    import_ph("namaqualand_cliff_02", target_tris=3800, fit_size_xyz=(2.30, 2.20, 1.05))
    export_glb("assets/models/world/mesa.glb")

    clear_scene()
    import_ph("rock_face_01", target_tris=2600, fit_max_dim=11.5)
    export_glb("assets/models/world/cave_arch_rock.glb")

    clear_scene()
    import_ph("quiver_tree_01", target_tris=4200, fit_max_dim=6.8, keep_alpha=True)
    export_glb("assets/models/world/quiver_tree.glb", image_format="AUTO")

    # ── 2. ALL 8 DESERT SUPPLY CACHES (100% Poly Haven Upgraded!) ────────────
    # node_scrap: rusted wheel rim + industrial steel drum + rusted tins
    clear_scene()
    import_ph("barrel_03", target_tris=1200, fit_max_dim=1.25, rot_euler=(0.0, math.radians(82), 0.35), offset=(-0.35, -0.10, 0.0))
    import_ph("rusted_wheel_rim_01", target_tris=1400, fit_max_dim=0.95, rot_euler=(0.45, 0.25, 0.7), offset=(0.55, 0.25, 0.0))
    import_ph("can_rusted", target_tris=600, fit_max_dim=0.45, offset=(0.35, -0.55, 0.0))
    export_glb("assets/models/loot/node_scrap.glb")

    # node_timber: arid desert quiver trunks + weathered wood crate
    clear_scene()
    import_ph("dead_quiver_trunk", target_tris=1400, fit_max_dim=2.65, rot_euler=(math.radians(84), 0.0, 0.12), offset=(0.0, -0.12, 0.0))
    import_ph("dead_quiver_trunk", target_tris=1100, fit_max_dim=2.35, rot_euler=(math.radians(87), 0.0, -0.24), offset=(0.10, 0.28, 0.0))
    import_ph("wooden_crate_01", target_tris=900, fit_max_dim=0.95, rot_euler=(0.0, 0.0, 0.38), offset=(-0.75, 0.38, 0.0))
    export_glb("assets/models/loot/node_timber.glb")

    # node_alloy: heavy military crate + twin ordnance ammo boxes
    clear_scene()
    import_ph("old_military_crate", target_tris=1800, keep_only_substrings=["_a"], fit_max_dim=1.80, offset=(0.0, 0.0, 0.0))
    import_ph("ammo_box", target_tris=900, fit_max_dim=0.62, rot_euler=(0.0, 0.0, 0.35), offset=(-0.32, 0.12, 0.45))
    import_ph("ammo_box", target_tris=900, fit_max_dim=0.58, rot_euler=(0.0, 0.0, -0.52), offset=(0.38, -0.10, 0.45))
    export_glb("assets/models/loot/node_alloy.glb", albedo_max=512, map_max=512)

    # node_cloth: wooden military crate + stacked canvas salvage sacks
    clear_scene()
    import_ph("wooden_military_crate", target_tris=1600, fit_max_dim=1.65, offset=(-0.22, 0.0, 0.0))
    import_ph("cement_bag", target_tris=1000, fit_max_dim=1.05, rot_euler=(0.0, 0.0, 0.45), offset=(0.55, 0.25, 0.0))
    import_ph("cement_bag", target_tris=1000, fit_max_dim=1.00, rot_euler=(0.0, 0.0, -0.35), offset=(0.48, -0.20, 0.24))
    export_glb("assets/models/loot/node_cloth.glb", albedo_max=512, map_max=512)

    # node_fuel: Road Warrior steel fuel drum + twin military metal jerrycans + oil tin
    clear_scene()
    import_ph("barrel_03", target_tris=1200, fit_max_dim=1.35, offset=(-0.38, 0.05, 0.0))
    import_ph("metal_jerrycan", target_tris=1400, fit_max_dim=0.72, rot_euler=(0.0, 0.0, 0.42), offset=(0.48, 0.28, 0.0))
    import_ph("metal_jerrycan_green", target_tris=1400, fit_max_dim=0.72, rot_euler=(0.0, 0.0, -0.68), offset=(0.52, -0.36, 0.0))
    import_ph("oil_tin", target_tris=700, fit_max_dim=0.44, offset=(-0.15, -0.62, 0.0))
    export_glb("assets/models/loot/node_fuel.glb", albedo_max=512, map_max=512)

    # node_water: industrial water cistern container + plastic jerrycan + canteen thermos
    clear_scene()
    import_ph("industrial_pastic_container", target_tris=1400, fit_max_dim=1.55, offset=(-0.25, 0.0, 0.0))
    import_ph("plastic_jerrycan", target_tris=1200, fit_max_dim=0.76, rot_euler=(0.0, 0.0, 0.55), offset=(0.62, 0.24, 0.0))
    import_ph("modified_thermos", target_tris=800, fit_max_dim=0.46, offset=(0.52, -0.46, 0.0))
    export_glb("assets/models/loot/node_water.glb", albedo_max=512, map_max=512)

    # node_food: wood ration crate + military MRE packs + canned rations
    clear_scene()
    import_ph("wooden_crate_01", target_tris=1300, fit_max_dim=1.45, offset=(-0.15, 0.0, 0.0))
    import_ph("long_life_food", target_tris=900, fit_max_dim=0.58, rot_euler=(0.0, 0.0, 0.25), offset=(-0.18, 0.08, 0.72))
    import_ph("russian_food_cans_01", target_tris=1000, fit_max_dim=0.62, rot_euler=(0.0, 0.0, -0.35), offset=(0.65, -0.15, 0.0))
    export_glb("assets/models/loot/node_food.glb", albedo_max=512, map_max=512)

    # node_relic: retro spacecraft core instrument + transceiver atop armored case with amber glow
    clear_scene()
    import_ph("old_military_crate", target_tris=1400, keep_only_substrings=["_a"], fit_max_dim=1.65, offset=(0.0, 0.0, 0.0))
    import_ph("vintage_spacecraft_instrument", target_tris=2000, fit_max_dim=0.95, rot_euler=(0.0, 0.0, 0.25), offset=(-0.15, 0.0, 0.42))
    import_ph("vintage_radio_transceiver", target_tris=1400, fit_max_dim=0.72, rot_euler=(0.0, 0.0, -0.45), offset=(0.55, 0.15, 0.42))
    glow_gold = make_emissive_mat("GlowAmber", (1.0, 0.76, 0.22), 4.2)
    add_cyl("RelicHaloRing", 0.52, 0.06, (-0.15, 0.0, 0.44), (0.0, 0.0, 0.0), glow_gold, 20)
    export_glb("assets/models/loot/node_relic.glb", albedo_max=512, map_max=512)

    # ── 3. FIRST-PERSON FIREARMS (Real Poly Haven 7.62 Bolt Action Rifle!) ───
    clear_scene()
    import_ph(
        "bolt_action_rifle_7_62",
        target_tris=4800,
        exclude_substrings=["scope", "bullet"],
        fit_max_dim=1.14,
        rot_euler=(0.0, 0.0, math.pi * 0.5),
        offset=(0.0, 0.22, -0.02),
        center_xy=True,
        ground_z=False,
    )
    export_glb("assets/models/weapons/carbine.glb", albedo_max=1024, map_max=512)

    # Rail Lance: Poly Haven scoped & wrapped 7.62 rifle + twin electromagnetic accelerator rails & glowing cyan coils!
    clear_scene()
    import_ph(
        "bolt_action_rifle_7_62",
        target_tris=5200,
        exclude_substrings=["bullet"],
        fit_max_dim=1.26,
        rot_euler=(0.0, 0.0, math.pi * 0.5),
        offset=(0.0, 0.30, -0.02),
        center_xy=True,
        ground_z=False,
    )
    rail_steel = make_metal_mat("Gunmetal", (0.20, 0.24, 0.28), 0.90, 0.30)
    glow_cyan = make_emissive_mat("GlowCyan", (0.22, 0.88, 1.0), 4.5)
    for sx in (-0.036, 0.036):
        add_box(f"EMRail_{sx}", (0.016, 0.54, 0.028), (sx, 0.66, 0.032), rail_steel)
    for cy in (0.46, 0.60, 0.74, 0.86):
        add_box(f"EMCoil_{cy}", (0.082, 0.024, 0.038), (0.0, cy, 0.032), glow_cyan)
    export_glb("assets/models/weapons/rail_lance.glb", albedo_max=1024, map_max=512)

    # ── 4. CRAWLER CARGO LOCKER (Upgraded with Real Tool Chest & Military Gear) ─
    clear_scene()
    import_ph("metal_tool_chest", target_tris=2200, fit_max_dim=2.15, offset=(-0.35, 0.0, 0.0))
    import_ph("old_military_crate", target_tris=1400, keep_only_substrings=["_a"], fit_max_dim=1.45, rot_euler=(0.0, 0.0, math.pi * 0.5), offset=(0.95, 0.0, 0.0))
    import_ph("ammo_box", target_tris=800, fit_max_dim=0.58, rot_euler=(0.0, 0.0, 0.25), offset=(-0.55, 0.05, 1.55))
    import_ph("metal_jerrycan", target_tris=1100, fit_max_dim=0.78, rot_euler=(0.0, 0.0, -0.35), offset=(0.95, 0.25, 0.42))
    import_ph("korean_fire_extinguisher_01", target_tris=900, fit_max_dim=0.88, offset=(-1.25, 0.25, 0.0))
    export_glb("assets/models/crawler/cargo_locker.glb", albedo_max=512, map_max=512)

    # ── 5. STANDALONE INDUSTRIAL LIGHTING & POI DRESSING PROPS (6 New GLBs!) ──
    clear_scene()
    import_ph("caged_hanging_light", target_tris=1800, fit_max_dim=1.15, center_xy=True, ground_z=False)
    glow_warm = make_emissive_mat("GlowAmber", (1.0, 0.78, 0.38), 4.6)
    add_cyl("BulbCore", 0.07, 0.14, (0.0, 0.0, -0.58), (0.0, 0.0, 0.0), glow_warm, 10)
    export_glb("assets/models/props/caged_light.glb")

    clear_scene()
    import_ph("flood_lights", target_tris=3200, fit_max_dim=3.60)
    export_glb("assets/models/props/flood_lights.glb")

    clear_scene()
    import_ph("portable_searchlight", target_tris=1800, fit_max_dim=1.15)
    export_glb("assets/models/props/searchlight.glb")

    clear_scene()
    import_ph("barrel_stove", target_tris=1800, fit_max_dim=1.45)
    glow_ember = make_emissive_mat("GlowOrange", (1.0, 0.42, 0.08), 5.0)
    add_cyl("EmberCore", 0.24, 0.18, (0.0, 0.0, 0.48), (0.0, 0.0, 0.0), glow_ember, 12)
    export_glb("assets/models/props/barrel_stove.glb")

    clear_scene()
    import_ph("portable_generator", target_tris=2600, fit_max_dim=1.85)
    export_glb("assets/models/props/generator.glb")

    clear_scene()
    import_ph("old_gas_mask", target_tris=1600, fit_max_dim=0.48)
    export_glb("assets/models/props/gas_mask.glb")

    print("=== Completed all 23 Poly Haven CC0 Standalone GLB Exports! ===")


if __name__ == "__main__":
    build_all()
