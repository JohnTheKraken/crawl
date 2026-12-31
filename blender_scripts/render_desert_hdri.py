"""Render a physically-based 32-bit floating-point Desert Sky HDRI (.hdr) in Blender 4.0.2 Cycles.

Uses Blender's physical Nishita Rayleigh/Mie atmospheric scattering model +
high-altitude wispy desert clouds + warm sun-baked ochre ground bounce hemisphere.
Outputs:
  - public/env/desert_sky.hdr   (1024x512 32-bit Radiance RGBE HDRI for Three.js HDRLoader + PMREM)
  - scratch preview PNG         (tone-mapped visual inspection)
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Euler
from common import PREVIEW_DIR, REPO_ROOT, reset_scene

ENV_DIR = os.path.join(REPO_ROOT, "assets", "env")
os.makedirs(ENV_DIR, exist_ok=True)


def render_desert_hdri():
    reset_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.cycles.samples = 24
    scene.render.resolution_x = 2048
    scene.render.resolution_y = 1024
    scene.render.film_transparent = False

    # 360-degree Equirectangular Panoramic Camera at origin
    cam_data = bpy.data.cameras.new("HDRICam")
    cam_data.type = "PANO"
    cam_data.panorama_type = "EQUIRECTANGULAR"
    cam_obj = bpy.data.objects.new("HDRICam", cam_data)
    cam_obj.location = (0, 0, 0)
    cam_obj.rotation_euler = Euler((math.pi / 2, 0, 0), "XYZ")
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # Build Physically-Based Desert World Shader: Nishita Sky + Cirrus Wisps + Warm Sand Ground Bounce
    world = bpy.data.worlds.new("DesertNishitaHDRI")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.38

    # 1. Physical Nishita Atmospheric Sky
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "NISHITA"
    sky.sun_disc = True
    sky.sun_size = math.radians(1.8)
    sky.sun_intensity = 0.85
    sky.sun_elevation = math.radians(28.0)
    sky.sun_rotation = math.radians(32.0)
    sky.altitude = 450.0
    sky.air_density = 1.45
    sky.dust_density = 2.8
    sky.ozone_density = 1.25

    # 2. Direction vector for sky/ground split & high-altitude desert cirrus wisps
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])

    # High-altitude wispy clouds stretched horizontally
    cloud_map = nt.nodes.new("ShaderNodeMapping")
    cloud_map.inputs["Scale"].default_value = (2.2, 2.2, 9.5)
    cloud_noise = nt.nodes.new("ShaderNodeTexNoise")
    cloud_noise.inputs["Scale"].default_value = 3.2
    cloud_noise.inputs["Detail"].default_value = 6.0
    cloud_noise.inputs["Roughness"].default_value = 0.58
    cloud_ramp = nt.nodes.new("ShaderNodeValToRGB")
    cloud_ramp.color_ramp.elements[0].position = 0.56
    cloud_ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    cloud_ramp.color_ramp.elements[1].position = 0.82
    cloud_ramp.color_ramp.elements[1].color = (0.38, 0.38, 0.38, 1)

    # Mask clouds only in upper sky (Z > 0.08)
    sky_mask = nt.nodes.new("ShaderNodeMapRange")
    sky_mask.inputs["From Min"].default_value = 0.06
    sky_mask.inputs["From Max"].default_value = 0.35
    sky_mask.inputs["To Min"].default_value = 0.0
    sky_mask.inputs["To Max"].default_value = 1.0

    cloud_fac = nt.nodes.new("ShaderNodeMath")
    cloud_fac.operation = "MULTIPLY"

    nt.links.new(tc.outputs["Generated"], cloud_map.inputs["Vector"])
    nt.links.new(cloud_map.outputs["Vector"], cloud_noise.inputs["Vector"])
    nt.links.new(cloud_noise.outputs["Fac"], cloud_ramp.inputs["Fac"])
    nt.links.new(sep.outputs["Z"], sky_mask.inputs["Value"])
    nt.links.new(cloud_ramp.outputs["Color"], cloud_fac.inputs[0])
    nt.links.new(sky_mask.outputs["Result"], cloud_fac.inputs[1])

    mix_clouds = nt.nodes.new("ShaderNodeMix")
    mix_clouds.data_type = "RGBA"
    mix_clouds.inputs["B"].default_value = (4.2, 3.3, 2.2, 1.0)  # Sunlit golden cirrus clouds (HDR!)
    nt.links.new(cloud_fac.outputs["Value"], mix_clouds.inputs["Factor"])
    nt.links.new(sky.outputs["Color"], mix_clouds.inputs["A"])

    # 3. Warm Sun-Baked Desert Sand Bounce below horizon (Z < 0)
    # Gradient from bright hazy golden horizon (Z=0) to rich sun-baked ochre sand nadir (Z=-1)
    ground_grad = nt.nodes.new("ShaderNodeMapRange")
    ground_grad.inputs["From Min"].default_value = -0.65
    ground_grad.inputs["From Max"].default_value = 0.02
    ground_grad.inputs["To Min"].default_value = 0.0
    ground_grad.inputs["To Max"].default_value = 1.0
    nt.links.new(sep.outputs["Z"], ground_grad.inputs["Value"])

    ground_col = nt.nodes.new("ShaderNodeMix")
    ground_col.data_type = "RGBA"
    ground_col.inputs["A"].default_value = (0.78, 0.44, 0.20, 1.0)  # Deep sunlit ochre dune nadir
    ground_col.inputs["B"].default_value = (2.15, 1.52, 0.88, 1.0)  # Warm golden dust horizon
    nt.links.new(ground_grad.outputs["Result"], ground_col.inputs["Factor"])

    # Smooth blend between ground bounce and Nishita sky around horizon
    horizon_blend = nt.nodes.new("ShaderNodeMapRange")
    horizon_blend.inputs["From Min"].default_value = -0.04
    horizon_blend.inputs["From Max"].default_value = 0.05
    horizon_blend.inputs["To Min"].default_value = 0.0
    horizon_blend.inputs["To Max"].default_value = 1.0
    nt.links.new(sep.outputs["Z"], horizon_blend.inputs["Value"])

    final_mix = nt.nodes.new("ShaderNodeMix")
    final_mix.data_type = "RGBA"
    nt.links.new(horizon_blend.outputs["Result"], final_mix.inputs["Factor"])
    nt.links.new(ground_col.outputs["Result"], final_mix.inputs["A"])
    nt.links.new(mix_clouds.outputs["Result"], final_mix.inputs["B"])

    nt.links.new(final_mix.outputs["Result"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # 1. Export true 32-bit float Radiance RGBE .hdr file
    hdr_path = os.path.join(ENV_DIR, "desert_sky.hdr")
    scene.render.image_settings.file_format = "HDR"
    scene.render.filepath = hdr_path
    bpy.ops.render.render(write_still=True)
    size_kb = os.path.getsize(hdr_path) / 1024.0
    print(f"[HDRI] Exported {hdr_path} ({size_kb:.1f} KB)")

    # 2. Export tone-mapped PNG preview for visual verification
    prev_path = os.path.join(PREVIEW_DIR, "desert_sky_hdri_preview.png")
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.render.filepath = prev_path
    bpy.ops.render.render(write_still=True)
    print(f"[HDRI PREVIEW] {prev_path}")


if __name__ == "__main__":
    render_desert_hdri()
