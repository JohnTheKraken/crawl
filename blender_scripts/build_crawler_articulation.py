"""Build articulated Crawler mechanical hero models in Blender 4.0.2:
  - assets/models/crawler/flex_hinge.glb     : Heavy accordion bellows + twin hydraulic hinge rams
  - assets/models/crawler/drive_sprocket.glb : Armored toothed tank-track drive/idler sprocket
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import add_box, add_cylinder, export_glb, get_palette, reset_scene


def build_flex_hinge():
    """Articulated deck flex-seam module: 1m unit span along Z, 1m unit width along X, centered at origin."""
    reset_scene()
    p = get_palette()

    # Central ribbed rubber/steel accordion bellows (5 ridges)
    for i in range(-2, 3):
        z = i * 0.22
        add_box(f"BellowsRib_{i}", (0.94, 0.34, 0.14), (0.0, -0.06, z), mat=p["rubber"])
        add_box(f"BellowsCap_{i}", (0.96, 0.08, 0.10), (0.0, 0.11, z), mat=p["dark_iron"])

    # Heavy interlocking steel knuckle hinge pins along center line
    add_cylinder(
        "HingeAxle", 0.14, 0.14, 0.98, (0.0, -0.18, 0.0),
        rot_b=(0.0, math.pi * 0.5, 0.0), segments=20, mat=p["chrome"],
    )
    for x in (-0.36, 0.0, 0.36):
        add_cylinder(
            f"Knuckle_{x}", 0.20, 0.20, 0.16, (x, -0.18, 0.0),
            rot_b=(0.0, math.pi * 0.5, 0.0), segments=18, mat=p["gunmetal"],
        )

    # Twin flanking heavy hydraulic flex cylinders & chrome piston rods
    for side in (-0.42, 0.42):
        add_cylinder(
            f"HydroBarrel_{side}", 0.11, 0.11, 0.52, (side, -0.32, -0.22),
            rot_b=(math.pi * 0.5, 0.0, 0.0), segments=16, mat=p["hazard_yellow"],
        )
        add_cylinder(
            f"HydroRod_{side}", 0.065, 0.065, 0.58, (side, -0.32, 0.18),
            rot_b=(math.pi * 0.5, 0.0, 0.0), segments=16, mat=p["chrome"],
        )
        add_box(f"ClevisFront_{side}", (0.18, 0.22, 0.16), (side, -0.28, -0.48), mat=p["rust_plate"])
        add_box(f"ClevisRear_{side}", (0.18, 0.22, 0.16), (side, -0.28, 0.48), mat=p["rust_plate"])

    # Hazard expansion lip plates at front & rear edges
    add_box("LipFront", (0.98, 0.10, 0.14), (0.0, 0.12, -0.47), mat=p["hazard_yellow"])
    add_box("LipRear", (0.98, 0.10, 0.14), (0.0, 0.12, 0.47), mat=p["hazard_yellow"])

    export_glb("crawler/flex_hinge.glb")


def build_drive_sprocket():
    """Massive toothed caterpillar drive sprocket (radius ~2.4m, axle along X)."""
    reset_scene()
    p = get_palette()

    # Main heavy steel drum & outer flange rings
    add_cylinder(
        "SprocketDrum", 1.95, 1.95, 4.9, (0.0, 0.0, 0.0),
        rot_b=(0.0, math.pi * 0.5, 0.0), segments=28, mat=p["dark_iron"],
    )
    for sx in (-2.35, 2.35):
        add_cylinder(
            f"ToothRing_{sx}", 2.25, 2.25, 0.36, (sx, 0.0, 0.0),
            rot_b=(0.0, math.pi * 0.5, 0.0), segments=28, mat=p["gunmetal"],
        )
        # 14 radial sprocket drive teeth gripping the tank track cleats!
        for t in range(14):
            ang = (t / 14.0) * math.tau
            ty = math.sin(ang) * 2.42
            tz = math.cos(ang) * 2.42
            add_box(
                f"Tooth_{sx}_{t}", (0.34, 0.42, 0.32), (sx, ty, tz),
                rot_b=(ang, 0.0, 0.0), mat=p["steel"],
            )

    # Armored final-drive planetary hub & brass pressure bolts
    add_cylinder(
        "PlanetaryHub", 1.25, 1.38, 5.55, (0.0, 0.0, 0.0),
        rot_b=(0.0, math.pi * 0.5, 0.0), segments=20, mat=p["rust_plate"],
    )
    add_cylinder(
        "HubCap", 0.72, 0.84, 5.95, (0.0, 0.0, 0.0),
        rot_b=(0.0, math.pi * 0.5, 0.0), segments=16, mat=p["brass"],
    )

    export_glb("crawler/drive_sprocket.glb")


if __name__ == "__main__":
    build_flex_hinge()
    build_drive_sprocket()
    print("ARTICULATION BLENDER ASSETS BUILT!")
