"""Render real Blender 4.0.2 Cycles 3D Volumetric VFX sprites & animated flipbook sheets!

Outputs alpha-transparent PNGs directly into public/vfx/:
  - explosion_flipbook.png  (512x512, 4x4 animated volumetric fireball & soot plume)
  - smoke_puff.png          (256x256, sunlit 3D volumetric exhaust / tread dust cloud)
  - muzzle_flash.png        (256x256, starburst volumetric muzzle blast)
  - spark_streak.png        (128x128, glowing incandescent spark/tracer droplet)
  - shockwave_ring.png      (256x256, turbulent radial blast shockwave ring)
  - sand_wisp.png           (256x128, wind-sheared desert sand/haboob streak)
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Euler
from PIL import Image
from common import PREVIEW_DIR, VFX_DIR, reset_scene


def _setup_ortho_cycles(res_x: int, res_y: int, samples: int = 24, ortho_scale: float = 2.6):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.cycles.samples = samples
    scene.cycles.volume_bounces = 2
    scene.cycles.volume_step_rate = 0.6
    scene.cycles.transparent_max_bounces = 8
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"

    # Black transparent world (no ambient washout)
    world = bpy.data.worlds.new("VFXWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bg.inputs["Strength"].default_value = 0.0

    # Orthographic camera looking straight down -Y toward origin
    cam_data = bpy.data.cameras.new("VFXCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("VFXCam", cam_data)
    cam_obj.location = (0, -4.0, 0)
    cam_obj.rotation_euler = Euler((math.pi / 2, 0, 0), "XYZ")
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene


def _add_sun(energy: float, color: tuple[float, float, float], rot_deg: tuple[float, float, float]):
    ld = bpy.data.lights.new("Sun", type="SUN")
    ld.energy = energy
    ld.color = color
    lo = bpy.data.objects.new("Sun", ld)
    lo.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    bpy.context.collection.objects.link(lo)
    return lo


def _create_volume_sphere(radius: float = 1.15) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=radius, location=(0, 0, 0))
    return bpy.context.active_object


def render_explosion_flipbook():
    """Render 16 frames (4x4 grid, 128x128 each = 512x512) of a Cycles 3D volumetric explosion!"""
    reset_scene()
    scene = _setup_ortho_cycles(128, 128, samples=20, ortho_scale=2.65)
    _add_sun(3.2, (1.0, 0.92, 0.78), (45, 20, -35))
    _add_sun(1.2, (0.85, 0.55, 0.30), (-30, 140, 20))

    domain = _create_volume_sphere(1.25)
    mat = bpy.data.materials.new("VolumetricExplosion")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    vec_len = nt.nodes.new("ShaderNodeVectorMath")
    vec_len.operation = "LENGTH"

    # 3D Turbulent billowing noise
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.2
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.65

    mapping = nt.nodes.new("ShaderNodeMapping")
    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], vec_len.inputs[0])

    # Radial mask = clamp(radius_now - length + noise_disp)
    sub_rad = nt.nodes.new("ShaderNodeMath")
    sub_rad.operation = "SUBTRACT"
    sub_rad.inputs[0].default_value = 0.95  # animated per frame

    add_turb = nt.nodes.new("ShaderNodeMath")
    add_turb.operation = "ADD"
    mul_noise = nt.nodes.new("ShaderNodeMath")
    mul_noise.operation = "MULTIPLY"
    mul_noise.inputs[1].default_value = 0.62

    nt.links.new(vec_len.outputs["Value"], sub_rad.inputs[1])
    nt.links.new(noise.outputs["Fac"], mul_noise.inputs[0])
    nt.links.new(sub_rad.outputs["Value"], add_turb.inputs[0])
    nt.links.new(mul_noise.outputs["Value"], add_turb.inputs[1])

    ramp_dens = nt.nodes.new("ShaderNodeValToRGB")
    ramp_dens.color_ramp.elements[0].position = 0.25
    ramp_dens.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp_dens.color_ramp.elements[1].position = 0.68
    ramp_dens.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(add_turb.outputs["Value"], ramp_dens.inputs["Fac"])

    mul_dens = nt.nodes.new("ShaderNodeMath")
    mul_dens.operation = "MULTIPLY"
    mul_dens.inputs[1].default_value = 8.0
    nt.links.new(ramp_dens.outputs["Color"], mul_dens.inputs[0])
    nt.links.new(mul_dens.outputs["Value"], vol.inputs["Density"])

    # Fire emission color ramp driven by inner core heat + turbulence
    ramp_fire = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp_fire.color_ramp
    cr.elements[0].position = 0.30
    cr.elements[0].color = (0.04, 0.015, 0.008, 1.0)
    e1 = cr.elements.new(0.55)
    e1.color = (0.95, 0.22, 0.02, 1.0)
    e2 = cr.elements.new(0.76)
    e2.color = (1.0, 0.68, 0.12, 1.0)
    cr.elements[-1].position = 0.92
    cr.elements[-1].color = (1.0, 0.97, 0.85, 1.0)
    nt.links.new(add_turb.outputs["Value"], ramp_fire.inputs["Fac"])

    vol.inputs["Color"].default_value = (0.24, 0.19, 0.15, 1.0)
    nt.links.new(ramp_fire.outputs["Color"], vol.inputs["Emission Color"])
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    domain.data.materials.append(mat)

    sheet = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    tmp_path = os.path.join(PREVIEW_DIR, "_exp_frame.png")

    for frame in range(16):
        t = frame / 15.0
        # Expand rapidly then billow & dissolve
        radius_now = 0.42 + 0.68 * (t ** 0.55)
        sub_rad.inputs[0].default_value = radius_now
        noise.inputs["Scale"].default_value = 2.6 + t * 2.2
        mapping.inputs["Location"].default_value = (0.0, t * 0.45, -t * 0.65)
        mul_noise.inputs[1].default_value = 0.42 + t * 0.45
        # Density ramps up then fades softly on final frames
        dens_mult = 12.0 * (1.0 - (t ** 2.1) * 0.88)
        mul_dens.inputs[1].default_value = max(0.4, dens_mult)
        # Blazing emission on early frames -> smoky cooling embers later
        em_strength = max(0.0, 18.0 * ((1.0 - t) ** 1.85))
        vol.inputs["Emission Strength"].default_value = em_strength
        # Shift smoke color from charred soot to warm sandy dust
        vol.inputs["Color"].default_value = (0.18 + t * 0.22, 0.14 + t * 0.16, 0.11 + t * 0.11, 1.0)

        scene.render.filepath = tmp_path
        bpy.ops.render.render(write_still=True)
        tile = Image.open(tmp_path).convert("RGBA")
        col = frame % 4
        row = frame // 4
        sheet.paste(tile, (col * 128, row * 128))

    out_path = os.path.join(VFX_DIR, "explosion_flipbook.png")
    sheet.save(out_path)
    sheet.save(os.path.join(PREVIEW_DIR, "vfx_explosion_flipbook.png"))
    if os.path.exists(tmp_path):
        os.remove(tmp_path)
    print(f"[VFX] {out_path}")


def render_smoke_puff():
    """Render soft sunlit Cycles 3D volumetric smoke/dust puff sprite (256x256)."""
    reset_scene()
    scene = _setup_ortho_cycles(256, 256, samples=28, ortho_scale=2.5)
    _add_sun(3.6, (1.0, 0.94, 0.84), (35, 18, -32))
    _add_sun(1.4, (0.72, 0.60, 0.48), (-55, 145, 25))

    domain = _create_volume_sphere(1.2)
    mat = bpy.data.materials.new("VolSmoke")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vlen = nt.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.8
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.62

    sub_r = nt.nodes.new("ShaderNodeMath")
    sub_r.operation = "SUBTRACT"
    sub_r.inputs[0].default_value = 0.92
    mul_n = nt.nodes.new("ShaderNodeMath")
    mul_n.operation = "MULTIPLY"
    mul_n.inputs[1].default_value = 0.58
    add_v = nt.nodes.new("ShaderNodeMath")
    add_v.operation = "ADD"
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    mul_d = nt.nodes.new("ShaderNodeMath")
    mul_d.operation = "MULTIPLY"
    mul_d.inputs[1].default_value = 4.2

    nt.links.new(tc.outputs["Object"], vlen.inputs[0])
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(vlen.outputs["Value"], sub_r.inputs[1])
    nt.links.new(noise.outputs["Fac"], mul_n.inputs[0])
    nt.links.new(sub_r.outputs["Value"], add_v.inputs[0])
    nt.links.new(mul_n.outputs["Value"], add_v.inputs[1])
    nt.links.new(add_v.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mul_d.inputs[0])
    nt.links.new(mul_d.outputs["Value"], vol.inputs["Density"])
    vol.inputs["Color"].default_value = (0.86, 0.82, 0.76, 1.0)
    vol.inputs["Anisotropy"].default_value = 0.35
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    domain.data.materials.append(mat)

    out_path = os.path.join(VFX_DIR, "smoke_puff.png")
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    Image.open(out_path).save(os.path.join(PREVIEW_DIR, "vfx_smoke_puff.png"))
    print(f"[VFX] {out_path}")


def render_muzzle_flash():
    """Render high-energy Cycles starburst volumetric muzzle flash (256x256)."""
    reset_scene()
    scene = _setup_ortho_cycles(256, 256, samples=24, ortho_scale=2.6)

    # Central glowing core + 6 spiky radial flame cones rendered with additive volumetric shader
    mat = bpy.data.materials.new("MuzzleVol")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vlen = nt.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 5.5
    noise.inputs["Detail"].default_value = 4.0

    # Radial core falloff
    inv = nt.nodes.new("ShaderNodeMapRange")
    inv.inputs["From Min"].default_value = 0.0
    inv.inputs["From Max"].default_value = 1.0
    inv.inputs["To Min"].default_value = 1.0
    inv.inputs["To Max"].default_value = 0.0

    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 14.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.05
    ramp.color_ramp.elements[0].color = (1.0, 0.35, 0.04, 1.0)
    e1 = ramp.color_ramp.elements.new(0.45)
    e1.color = (1.0, 0.78, 0.25, 1.0)
    ramp.color_ramp.elements[-1].position = 0.85
    ramp.color_ramp.elements[-1].color = (1.0, 0.98, 0.92, 1.0)

    nt.links.new(tc.outputs["Object"], vlen.inputs[0])
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(vlen.outputs["Value"], inv.inputs["Value"])
    nt.links.new(inv.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(inv.outputs["Result"], mul.inputs[0])
    nt.links.new(mul.outputs["Value"], vol.inputs["Emission Strength"])
    nt.links.new(ramp.outputs["Color"], vol.inputs["Emission Color"])
    vol.inputs["Density"].default_value = 0.8
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])

    # Starburst geometry: central ball + 7 asymmetric radial spike ellipsoids
    core = _create_volume_sphere(0.48)
    core.data.materials.append(mat)
    for i in range(7):
        ang = (i / 7.0) * math.tau + 0.18
        length = 0.78 + (i % 3) * 0.16
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.0, location=(math.cos(ang) * 0.42, 0, math.sin(ang) * 0.42))
        sp = bpy.context.active_object
        sp.scale = (length * 0.65, 0.18, 0.15)
        sp.rotation_euler = Euler((0, -ang, 0), "XYZ")
        sp.data.materials.append(mat)

    out_path = os.path.join(VFX_DIR, "muzzle_flash.png")
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    Image.open(out_path).save(os.path.join(PREVIEW_DIR, "vfx_muzzle_flash.png"))
    print(f"[VFX] {out_path}")


def render_shockwave_ring():
    """Render turbulent radial Cycles blast/dust shockwave ring (256x256)."""
    reset_scene()
    scene = _setup_ortho_cycles(256, 256, samples=24, ortho_scale=2.5)
    bpy.ops.mesh.primitive_plane_add(size=2.4, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
    plane = bpy.context.active_object

    mat = bpy.data.materials.new("ShockwaveMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")

    tc = nt.nodes.new("ShaderNodeTexCoord")
    vlen = nt.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 6.5
    noise.inputs["Detail"].default_value = 5.0

    # Ring profile peaking around r = 0.72 with noisy jagged outer dust edge
    mul_n = nt.nodes.new("ShaderNodeMath")
    mul_n.operation = "MULTIPLY"
    mul_n.inputs[1].default_value = 0.14
    add_r = nt.nodes.new("ShaderNodeMath")
    add_r.operation = "ADD"
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.48
    cr.elements[0].color = (0, 0, 0, 1)
    e1 = cr.elements.new(0.76)
    e1.color = (1, 1, 1, 1)
    e2 = cr.elements.new(0.86)
    e2.color = (0.75, 0.75, 0.75, 1)
    cr.elements[-1].position = 0.98
    cr.elements[-1].color = (0, 0, 0, 1)

    nt.links.new(tc.outputs["Object"], vlen.inputs[0])
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], mul_n.inputs[0])
    nt.links.new(vlen.outputs["Value"], add_r.inputs[0])
    nt.links.new(mul_n.outputs["Value"], add_r.inputs[1])
    nt.links.new(add_r.outputs["Value"], ramp.inputs["Fac"])
    em.inputs["Color"].default_value = (1.0, 0.85, 0.62, 1.0)
    em.inputs["Strength"].default_value = 1.35
    nt.links.new(ramp.outputs["Color"], mix.inputs["Fac"])
    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(em.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    plane.data.materials.append(mat)

    out_path = os.path.join(VFX_DIR, "shockwave_ring.png")
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[VFX] {out_path}")


def render_spark_and_sand_wisps():
    """Render Cycles incandescent spark streak (128x128) and desert wind sand wisp (256x128)."""
    # 1. Spark Streak
    reset_scene()
    scene = _setup_ortho_cycles(128, 128, samples=16, ortho_scale=2.2)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=1.0, location=(0, 0, 0))
    sp = bpy.context.active_object
    sp.scale = (0.95, 0.25, 0.26)
    mat = bpy.data.materials.new("SparkMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vlen = nt.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    inv = nt.nodes.new("ShaderNodeMapRange")
    inv.inputs["From Min"].default_value = 0.0
    inv.inputs["From Max"].default_value = 1.0
    inv.inputs["To Min"].default_value = 1.0
    inv.inputs["To Max"].default_value = 0.0
    pow_n = nt.nodes.new("ShaderNodeMath")
    pow_n.operation = "POWER"
    pow_n.inputs[1].default_value = 2.6
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 16.0
    nt.links.new(tc.outputs["Object"], vlen.inputs[0])
    nt.links.new(vlen.outputs["Value"], inv.inputs["Value"])
    nt.links.new(inv.outputs["Result"], pow_n.inputs[0])
    nt.links.new(pow_n.outputs["Value"], mul.inputs[0])
    nt.links.new(mul.outputs["Value"], vol.inputs["Emission Strength"])
    vol.inputs["Emission Color"].default_value = (1.0, 0.96, 0.85, 1.0)
    vol.inputs["Density"].default_value = 0.35
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    sp.data.materials.append(mat)
    out_spark = os.path.join(VFX_DIR, "spark_streak.png")
    scene.render.filepath = out_spark
    bpy.ops.render.render(write_still=True)
    print(f"[VFX] {out_spark}")

    # 2. Desert Wind Sand Wisp (elongated streaky volumetric sand gust)
    reset_scene()
    scene = _setup_ortho_cycles(256, 128, samples=20, ortho_scale=2.5)
    _add_sun(3.0, (1.0, 0.90, 0.72), (35, 15, -20))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1.0, location=(0, 0, 0))
    wisp = bpy.context.active_object
    wisp.scale = (1.18, 0.45, 0.52)
    mat2 = bpy.data.materials.new("SandWispMat")
    mat2.use_nodes = True
    nt2 = mat2.node_tree
    nt2.nodes.clear()
    out2 = nt2.nodes.new("ShaderNodeOutputMaterial")
    vol2 = nt2.nodes.new("ShaderNodeVolumePrincipled")
    tc2 = nt2.nodes.new("ShaderNodeTexCoord")
    map2 = nt2.nodes.new("ShaderNodeMapping")
    map2.inputs["Scale"].default_value = (0.7, 2.2, 3.6)
    noise2 = nt2.nodes.new("ShaderNodeTexNoise")
    noise2.inputs["Scale"].default_value = 2.6
    noise2.inputs["Detail"].default_value = 5.0
    vlen2 = nt2.nodes.new("ShaderNodeVectorMath")
    vlen2.operation = "LENGTH"
    sub2 = nt2.nodes.new("ShaderNodeMath")
    sub2.operation = "SUBTRACT"
    sub2.inputs[0].default_value = 0.88
    mul_n2 = nt2.nodes.new("ShaderNodeMath")
    mul_n2.operation = "MULTIPLY"
    mul_n2.inputs[1].default_value = 0.55
    add2 = nt2.nodes.new("ShaderNodeMath")
    add2.operation = "ADD"
    ramp2 = nt2.nodes.new("ShaderNodeValToRGB")
    ramp2.color_ramp.elements[0].position = 0.30
    ramp2.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp2.color_ramp.elements[1].position = 0.85
    ramp2.color_ramp.elements[1].color = (1, 1, 1, 1)
    mul_d2 = nt2.nodes.new("ShaderNodeMath")
    mul_d2.operation = "MULTIPLY"
    mul_d2.inputs[1].default_value = 2.4

    nt2.links.new(tc2.outputs["Object"], map2.inputs["Vector"])
    nt2.links.new(map2.outputs["Vector"], noise2.inputs["Vector"])
    nt2.links.new(tc2.outputs["Object"], vlen2.inputs[0])
    nt2.links.new(vlen2.outputs["Value"], sub2.inputs[1])
    nt2.links.new(noise2.outputs["Fac"], mul_n2.inputs[0])
    nt2.links.new(sub2.outputs["Value"], add2.inputs[0])
    nt2.links.new(mul_n2.outputs["Value"], add2.inputs[1])
    nt2.links.new(add2.outputs["Value"], ramp2.inputs["Fac"])
    nt2.links.new(ramp2.outputs["Color"], mul_d2.inputs[0])
    nt2.links.new(mul_d2.outputs["Value"], vol2.inputs["Density"])
    vol2.inputs["Color"].default_value = (0.94, 0.78, 0.56, 1.0)
    nt2.links.new(vol2.outputs["Volume"], out2.inputs["Volume"])
    wisp.data.materials.append(mat2)

    out_wisp = os.path.join(VFX_DIR, "sand_wisp.png")
    scene.render.filepath = out_wisp
    bpy.ops.render.render(write_still=True)
    print(f"[VFX] {out_wisp}")


if __name__ == "__main__":
    render_explosion_flipbook()
    render_smoke_puff()
    render_muzzle_flash()
    render_shockwave_ring()
    render_spark_and_sand_wisps()
    print("=== BLENDER CYCLES VFX COMPLETE ===")
