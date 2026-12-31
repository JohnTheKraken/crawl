"""Build CRAWL v2.0.0 Blender 4.0.2 Hero Assets from user concept art.

Generates:
  - crawler/helm_cockpit.glb        : Yellow split-level panoramic bow helm (above + below glass,
                                      opposite top side doors, rear engine-room door, fitted
                                      captain's driver seat, console & radar pedestal)
  - crawler/massive_rear_exhaust.glb: Massive horizontal/angled stern exhaust turbine nozzle
  - crawler/boarding_ladder.glb     : Heavy 14.8m industrial steel boarding ladder with grab rails
  - crawler/ladder_lever.glb        : Retract/release winch cabinet + lever base for front ladders
  - crawler/engine_v16.glb          : Colossal V16 supercharged belly engine room diesel unit
  - crawler/engine_manifold.glb     : High-pressure fuel/steam manifold & hydraulic drive unit
  - crawler/keel_breach_frame.glb   : Underbelly keel armor maintenance & breach repair station
  - modules/cannon_base.glb         : Reinforced 90-degree arc-bounded siege barbette base
  - modules/cannon_turret.glb       : Colossal weathered-blue armored naval siege dome turret
  - modules/cannon_barrels.glb      : Massive siege-blue rifled artillery barrel & recoil cradle
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (
    _make_pbr_mat,
    add_box,
    add_corrugated_panel,
    add_cylinder,
    add_sphere,
    add_torus,
    add_tube_along_points,
    add_wedge,
    export_glb,
    get_palette,
    reset_scene,
)


def get_v2_palette():
    p = get_palette()
    p["helm_yellow"] = _make_pbr_mat("HelmYellow", (0.86, 0.64, 0.11), metallic=0.28, roughness=0.50)
    p["siege_blue"] = _make_pbr_mat("SiegeBlue", (0.14, 0.42, 0.66), metallic=0.56, roughness=0.42)
    p["siege_blue_dark"] = _make_pbr_mat("SiegeBlueDark", (0.09, 0.25, 0.42), metallic=0.68, roughness=0.48)
    p["armored_glass"] = _make_pbr_mat("ArmoredGlass", (0.50, 0.76, 0.86), metallic=0.14, roughness=0.08, alpha=0.22)
    p["bastion_orange"] = _make_pbr_mat("BastionOrange", (0.76, 0.36, 0.12), metallic=0.42, roughness=0.64)
    p["arc_purple"] = _make_pbr_mat(
        "ArcPurple", (0.52, 0.24, 0.86), metallic=0.20, roughness=0.38,
        emission=(0.45, 0.18, 0.80), emission_strength=1.4,
    )
    return p


def build_helm_cockpit():
    """Yellow Panoramic Split-Level Bow Helm.

    Origin (0, 0, 0) sits on the upper deck surface at the front bow edge (lz = -half_l).
    - Upper gallery floor: y = 0.0 (z = -4.2 .. +5.6, x = -7.6 .. +7.6)
    - Opposite top side doors: x = -7.6 and x = +7.6, z = -2.2 .. +1.8 (4.0m wide x 3.2m tall OPEN!)
    - Rear engine-room bulkhead door: z = +5.6, x = -2.2 .. +2.2 (4.4m wide x 3.4m tall OPEN!)
    - Recessed front driver cockpit: y = -0.9 (z = -11.5 .. -5.6), reached via 3 wide steps (z = -4.2..-5.6)
    - Fitted Captain's Driver Seat at (0, -0.9, -7.8) facing -Z
    - Live Radar Console Housing right beside seat at (+1.95, -0.9, -8.5)
    - Cantilevered Lower Underbelly Chin Glass Observation Bay: y = -3.8 .. -1.1 (z = -12.0 .. -4.0)
      so player can see cleanly BOTH above the platform floor AND underneath the bow!
    """
    reset_scene()
    p = get_v2_palette()

    # ── 1. UPPER GALLERY FLOOR & RECESSED COCKPIT STEPS ──────────────────────
    # Rear gallery floor (z = -4.2 .. +5.6), with central stair well cutout left cleanly behind z=+5.6
    add_box("UpperFloorMain", (15.4, 0.34, 9.8), (0.0, -0.17, 0.7), mat=p["dark_iron"], bevel=0.04)
    # 3 wide steel steps descending from upper gallery (y=0.0, z=-4.2) to driver cockpit (y=-0.9, z=-5.6)
    for si in range(3):
        sy = -0.30 * (si + 1)
        sz = -4.45 - si * 0.45
        add_box(f"CockpitStep_{si}", (7.4, 0.24, 0.48), (0.0, sy, sz), mat=p["steel"], bevel=0.02)
        add_box(f"CockpitStepLip_{si}", (7.4, 0.05, 0.08), (0.0, sy + 0.13, sz - 0.21), mat=p["helm_yellow"])
    # Side raised catwalk wings flanking the recessed cockpit
    for side in (-1, 1):
        add_box(f"SideGalleryWing_{side}", (3.9, 0.34, 4.4), (side * 5.65, -0.17, -6.4), mat=p["dark_iron"], bevel=0.03)
    # Driver cockpit floor plate with big glass floor observation window right ahead of the seat!
    add_box("CockpitFloorBack", (8.2, 0.24, 3.6), (0.0, -1.02, -7.2), mat=p["dark_iron"], bevel=0.03)
    for side in (-1, 1):
        add_box(f"CockpitFloorSide_{side}", (1.8, 0.24, 3.2), (side * 3.2, -1.02, -10.5), mat=p["gunmetal"], bevel=0.03)
    # Armored glass floor viewport right under/ahead of pilot's feet!
    add_box("FloorGlassPane", (4.6, 0.08, 3.1), (0.0, -0.96, -10.45), mat=p["armored_glass"])
    add_box("FloorGlassCrossbar", (4.6, 0.14, 0.18), (0.0, -0.96, -10.45), mat=p["gunmetal"])

    # ── 2. YELLOW ARMORED EXTERIOR WALLS WITH TWO OPPOSITE TOP SIDE DOORS ────
    # Wall height y = 0.0 .. 4.35
    for side in (-1, 1):
        wx = side * 7.55
        # Forward side wall segment (z = -6.2 .. -2.2) with panoramic upper side window
        add_box(f"SideWallFwdLower_{side}", (0.48, 1.35, 4.0), (wx, 0.68, -4.2), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"SideWallFwdUpper_{side}", (0.48, 0.72, 4.0), (wx, 3.98, -4.2), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"SideWindowFwd_{side}", (0.10, 2.35, 3.7), (wx, 2.50, -4.2), mat=p["armored_glass"])
        # OPEN SIDE DOORWAY at z = -2.2 .. +1.8 (4.0m wide x 3.3m tall!)
        add_box(f"DoorLintel_{side}", (0.64, 0.95, 4.4), (wx, 3.85, -0.2), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"DoorHazardTrim_{side}", (0.68, 0.22, 4.4), (wx, 3.36, -0.2), mat=p["hazard_black"])
        add_box(f"DoorFrameF_{side}", (0.62, 3.45, 0.34), (wx, 1.72, -2.25), mat=p["gunmetal"], bevel=0.03)
        add_box(f"DoorFrameB_{side}", (0.62, 3.45, 0.34), (wx, 1.72, 1.85), mat=p["gunmetal"], bevel=0.03)
        add_box(f"DoorStep_{side}", (1.35, 0.14, 4.2), (wx + side * 0.55, 0.05, -0.2), mat=p["steel"], bevel=0.02)
        add_box(f"DoorLamp_{side}", (0.28, 0.18, 0.85), (wx + side * 0.42, 3.55, -0.2), mat=p["glow_amber"])
        # Rear side wall segment (z = +1.8 .. +5.6)
        add_box(f"SideWallRear_{side}", (0.50, 4.35, 3.8), (wx, 2.18, 3.7), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"SideArmorRib_{side}", (0.62, 4.10, 0.42), (wx, 2.18, 5.45), mat=p["gunmetal"], bevel=0.04)

    # ── 3. REAR WALL WITH INTERIOR ENGINE-ROOM BULKHEAD DOORWAY (z = +5.6) ──
    for side in (-1, 1):
        # Solid rear wall segments left & right of open x = [-2.2 .. +2.2] center doorway
        add_box(f"RearWallWing_{side}", (5.45, 4.35, 0.52), (side * 4.95, 2.18, 5.55), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"RearBulkheadJamb_{side}", (0.38, 3.60, 0.72), (side * 2.28, 1.80, 5.55), mat=p["gunmetal"], bevel=0.04)
    add_box("RearDoorLintel", (4.95, 0.92, 0.68), (0.0, 3.92, 5.55), mat=p["helm_yellow"], bevel=0.05)
    add_box("RearDoorSign", (3.10, 0.34, 0.12), (0.0, 3.58, 5.20), mat=p["glow_amber"])

    # ── 4. ARMORED YELLOW ROOF & PANORAMIC UPPER GLASS NOSE ──────────────────
    add_box("HelmRoofMain", (16.0, 0.56, 13.8), (0.0, 4.55, -1.1), mat=p["helm_yellow"], bevel=0.10)
    add_box("HelmRoofBrow", (14.4, 0.48, 5.2), (0.0, 4.18, -9.8), (0.14, 0, 0), mat=p["helm_yellow"], bevel=0.08)
    add_box("HelmRoofRidge", (11.2, 0.62, 7.6), (0.0, 5.05, 0.6), mat=p["gunmetal"], bevel=0.08)
    # 3 forward roof floodlights cutting through the desert haze
    for lx in (-4.4, 0.0, 4.4):
        add_box(f"BowFloodBox_{lx}", (0.95, 0.42, 0.55), (lx, 4.42, -12.1), mat=p["dark_iron"], bevel=0.04)
        add_box(f"BowFloodGlow_{lx}", (0.78, 0.28, 0.10), (lx, 4.42, -12.40), mat=p["glow_amber"])

    # Heavy curved/angled structural mullions around panoramic front windshield (leaves massive clear view!)
    for mx, mz_top, mz_bot in (
        (-7.4, -6.2, -6.2), (7.4, -6.2, -6.2),
        (-5.6, -11.4, -12.2), (5.6, -11.4, -12.2),
        (-2.6, -12.1, -12.8), (2.6, -12.1, -12.8),
    ):
        add_tube_along_points(
            f"NoseMullion_{mx:.1f}",
            [(mx, -1.05, mz_bot), (mx, 1.5, (mz_bot + mz_top) * 0.5), (mx, 3.85, mz_top)],
            [0.18, 0.16, 0.18],
            segments=8,
            mat=p["gunmetal"],
        )
    # Upper panoramic glass windshield panes (front center + 2 angled cheek windows)
    add_box("FrontGlassCenter", (5.1, 4.65, 0.08), (0.0, 1.45, -12.42), (-0.12, 0, 0), mat=p["armored_glass"])
    for side in (-1, 1):
        add_box(f"FrontGlassCheek_{side}", (3.25, 4.65, 0.08), (side * 4.10, 1.45, -11.95), (-0.12, side * 0.24, 0), mat=p["armored_glass"])
        add_box(f"FrontGlassSide_{side}", (0.08, 4.65, 5.4), (side * 6.55, 1.45, -8.95), (0, side * 0.30, 0), mat=p["armored_glass"])

    # ── 5. CANTILEVERED LOWER UNDERBELLY CHIN GLASS BAY (VIEW UNDERNEATH!) ──
    # Projects underneath the deck floor (y = -4.0 .. -1.0) so you see straight under the Crawler!
    add_box("ChinFrameBottom", (9.2, 0.42, 7.6), (0.0, -3.95, -8.2), mat=p["helm_yellow"], bevel=0.06)
    add_box("ChinBellyGlass", (6.8, 0.08, 4.8), (0.0, -3.72, -9.2), mat=p["armored_glass"])
    add_box("ChinFrontGlass", (8.2, 2.85, 0.08), (0.0, -2.42, -12.15), (0.22, 0, 0), mat=p["armored_glass"])
    for side in (-1, 1):
        add_box(f"ChinSideGlass_{side}", (0.08, 2.85, 6.8), (side * 4.65, -2.42, -8.5), (0, 0, side * -0.10), mat=p["armored_glass"])
        add_box(f"ChinArmorSkirt_{side}", (0.42, 3.25, 7.8), (side * 5.25, -2.45, -8.2), mat=p["helm_yellow"], bevel=0.05)
        add_tube_along_points(
            f"ChinStrut_{side}",
            [(side * 4.5, -3.85, -11.7), (side * 5.5, -1.05, -12.1)],
            [0.20, 0.20],
            segments=8,
            mat=p["gunmetal"],
        )
    # Yellow lower nose bumper bar framing the chin glass
    add_box("ChinNoseBar", (11.2, 0.48, 0.65), (0.0, -1.05, -12.65), mat=p["helm_yellow"], bevel=0.06)
    add_box("ChinLowerBar", (9.4, 0.46, 0.65), (0.0, -3.88, -11.95), mat=p["helm_yellow"], bevel=0.06)

    # ── 6. ERGONOMIC FITTED CAPTAIN'S DRIVER SEAT (x=0, y=-0.9, z=-7.8) ─────
    # Built accurately to 1.75m human ergonomics (seat pan 0.48m, backrest 1.32m, wheel 1.05m)
    seat_z = -7.8
    seat_y = -0.90
    add_cylinder("SeatPedestal", 0.28, 0.42, 0.42, (0.0, seat_y + 0.21, seat_z), segments=12, mat=p["gunmetal"], bevel=0.03)
    add_box("SeatPanFrame", (0.76, 0.12, 0.72), (0.0, seat_y + 0.44, seat_z), mat=p["dark_iron"], bevel=0.02)
    add_box("SeatCushion", (0.70, 0.14, 0.66), (0.0, seat_y + 0.54, seat_z - 0.02), mat=p["leather"], bevel=0.04, bevel_segments=2)
    add_box("SeatBackFrame", (0.72, 0.92, 0.14), (0.0, seat_y + 0.98, seat_z + 0.30), (0.12, 0, 0), mat=p["dark_iron"], bevel=0.03)
    add_box("SeatBackCushion", (0.64, 0.84, 0.14), (0.0, seat_y + 0.98, seat_z + 0.22), (0.12, 0, 0), mat=p["leather"], bevel=0.04, bevel_segments=2)
    add_box("SeatHeadrest", (0.42, 0.26, 0.14), (0.0, seat_y + 1.50, seat_z + 0.28), (0.08, 0, 0), mat=p["leather_tan"], bevel=0.04)
    for side in (-1, 1):
        add_box(f"SeatArmPost_{side}", (0.08, 0.30, 0.12), (side * 0.40, seat_y + 0.62, seat_z + 0.08), mat=p["steel"])
        add_box(f"SeatArmRest_{side}", (0.12, 0.09, 0.48), (side * 0.40, seat_y + 0.78, seat_z - 0.04), mat=p["leather"], bevel=0.02)

    # ── 7. DRIVER CONTROL BINNACLE, HELM WHEEL, THROTTLES & RADAR PEDESTAL ──
    # Positioned low enough in front of seat so you see right over it AND down through floor glass!
    dash_z = -9.15
    add_box("HelmPedestal", (1.85, 0.92, 0.72), (0.0, seat_y + 0.46, dash_z), mat=p["gunmetal"], bevel=0.05)
    add_box("HelmDashSlant", (1.76, 0.28, 0.62), (0.0, seat_y + 0.96, dash_z + 0.06), (0.45, 0, 0), mat=p["dark_iron"], bevel=0.03)
    add_box("GaugePanelCenter", (0.76, 0.22, 0.05), (0.0, seat_y + 1.05, dash_z + 0.26), (0.45, 0, 0), mat=p["glow_amber"])
    # Brass Steering Wheel right at hands height (y = seat_y + 1.08, z = seat_z - 0.95)
    w_y = seat_y + 1.06
    w_z = dash_z + 0.46
    add_torus("HelmWheel", 0.38, 0.042, (0.0, w_y, w_z), (math.pi / 2 - 0.52, 0, 0), major_seg=20, minor_seg=8, mat=p["brass"])
    add_cylinder("HelmHub", 0.09, 0.11, 0.18, (0.0, w_y, w_z - 0.04), (math.pi / 2 - 0.52, 0, 0), segments=10, mat=p["brass"])
    for sp in range(6):
        ang = (sp / 6.0) * math.tau
        add_cylinder(f"WheelSpoke_{sp}", 0.022, 0.022, 0.76, (0.0, w_y, w_z), (-0.52, ang, 0), segments=6, mat=p["wood_warm"])
    # Left-side Throttle & Fuel-Mode Lever Quadrant
    add_box("ThrottleBox", (0.44, 0.78, 0.66), (-0.98, seat_y + 0.42, seat_z - 0.58), mat=p["dark_iron"], bevel=0.03)
    for tx, col in ((-1.08, "med_red"), (-0.88, "brass")):
        add_cylinder(f"ThrStick_{tx:.2f}", 0.026, 0.026, 0.44, (tx, seat_y + 0.98, seat_z - 0.58), (-0.25, 0, 0), segments=8, mat=p["chrome"])
        add_sphere(f"ThrKnob_{tx:.2f}", 0.068, (tx, seat_y + 1.18, seat_z - 0.66), mat=p[col])

    # Right-side Angled Marine-Brass Radar Console Stand (Godot mounts live 3D RadarCanvas screen here!)
    add_box("RadarStandBase", (1.28, 0.96, 0.78), (1.72, seat_y + 0.48, -8.78), (0, -0.45, 0), mat=p["gunmetal"], bevel=0.05)
    add_box("RadarHousing", (1.36, 1.18, 0.34), (1.72, seat_y + 1.48, -8.82), (0.18, -0.45, 0), mat=p["brass"], bevel=0.04)
    add_box("RadarBackCap", (1.24, 1.06, 0.26), (1.78, seat_y + 1.48, -8.94), (0.18, -0.45, 0), mat=p["dark_iron"], bevel=0.03)

    export_glb("crawler/helm_cockpit.glb")
    print("  [GLB] crawler/helm_cockpit.glb")


def build_blue_siege_cannon():
    """Colossal Weathered-Blue Armored Naval Siege Dome Cannon (matching crawler1.png!)."""
    # Part A: Massive reinforced barbette plinth with 90-deg traverse stop lugs
    reset_scene()
    p = get_v2_palette()
    add_cylinder("SiegeBasePlinth", 4.65, 5.20, 0.72, (0, 0.36, 0), segments=12, mat=p["dark_iron"], bevel=0.10)
    add_cylinder("SiegeBarbetteDrum", 4.35, 4.70, 1.65, (0, 1.42, 0), segments=16, mat=p["siege_blue_dark"], bevel=0.08)
    add_torus("SiegeTurretRace", 4.28, 0.20, (0, 2.22, 0), major_seg=24, minor_seg=8, mat=p["steel"])
    for i in range(12):
        ang = (i / 12.0) * math.tau
        bx, bz = math.cos(ang) * 4.62, math.sin(ang) * 4.62
        add_box(f"Buttress_{i}", (0.68, 1.62, 0.88), (bx, 0.88, bz), (0, 0, -ang + math.pi / 2), mat=p["gunmetal"], bevel=0.06)
        add_cylinder(f"Bolt_{i}", 0.16, 0.16, 0.32, (bx * 0.92, 1.82, bz * 0.92), segments=6, mat=p["brass"])
    # Purple-accented mechanical 90-degree traverse stop bumpers at +-45 degrees!
    for side in (-1, 1):
        ang = side * (math.pi * 0.25)
        sx = math.sin(ang) * 4.65
        sz = -math.cos(ang) * 4.65
        add_box(f"ArcStop_{side}", (0.58, 0.95, 1.15), (sx, 2.18, sz), (0, -ang, 0), mat=p["arc_purple"], bevel=0.05)
    export_glb("modules/cannon_base.glb")

    # Part B: Colossal rounded riveted weathered-blue siege dome turret (origin at y=2.25 pivot!)
    reset_scene()
    p = get_v2_palette()
    # Heavy domed battleship cupola shell (squashed armored hemisphere)
    add_sphere("BlueDomeCore", 4.45, (0, 1.15, 0.25), (1.02, 0.72, 1.08), mat=p["siege_blue"])
    add_cylinder("BlueDomeSkirt", 4.45, 4.60, 1.15, (0, 0.58, 0.20), segments=20, mat=p["siege_blue_dark"], bevel=0.08)
    # Riveted external armor ribs arching over the blue dome
    for rx in (-2.1, 0.0, 2.1):
        add_torus(f"DomeRib_{rx:.1f}", 4.32 - abs(rx) * 0.22, 0.15, (rx, 1.20, 0.25), (0, math.pi / 2, 0), major_seg=20, minor_seg=8, mat=p["gunmetal"], arc_angle=math.pi)
    # Front armored mantlet collar & recessed gun slot
    add_box("MantletHousing", (2.65, 2.25, 1.55), (0, 1.48, -3.85), mat=p["siege_blue_dark"], bevel=0.14, bevel_segments=2)
    # Side elevation scale brackets & brass rangefinder pods
    for side in (-1, 1):
        add_box(f"TrunnionGuard_{side}", (0.45, 1.65, 2.65), (side * 4.58, 1.42, 0.15), mat=p["gunmetal"], bevel=0.06)
        add_box(f"RangePod_{side}", (0.95, 0.62, 1.35), (side * 3.10, 3.15, -0.85), mat=p["brass"], bevel=0.05)
        add_cylinder(f"OpticLens_{side}", 0.24, 0.24, 0.16, (side * 3.10, 3.15, -1.56), (math.pi / 2, 0, 0), segments=12, mat=p["glow_cyan"])
    # Commander hatch cupola + rear ammo bustle
    add_cylinder("CommanderCupola", 1.10, 1.22, 0.68, (-1.15, 3.95, 0.85), segments=14, mat=p["siege_blue_dark"], bevel=0.06)
    add_box("RearBustle", (3.85, 1.85, 1.95), (0, 1.55, 4.45), mat=p["siege_blue_dark"], bevel=0.10)
    add_box("BustleHazard", (3.92, 0.32, 2.02), (0, 0.78, 4.45), mat=p["hazard_yellow"])
    export_glb("modules/cannon_turret.glb")

    # Part C: Colossal single/heavy siege artillery barrel (thick blue sleeve + rifled iron tube!)
    reset_scene()
    p = get_v2_palette()
    add_box("MantletShield", (2.35, 1.75, 1.25), (0, 0.0, -0.25), mat=p["siege_blue_dark"], bevel=0.12, bevel_segments=2)
    # Massive blue armored barrel jacket + thick rifled siege barrel
    add_cylinder("BlueBarrelJacket", 0.92, 1.06, 3.65, (0, 0.0, -2.15), (math.pi / 2, 0, 0), segments=18, mat=p["siege_blue"], bevel=0.06)
    add_cylinder("MainSiegeTube", 0.68, 0.82, 5.45, (0, 0.0, -6.35), (math.pi / 2, 0, 0), segments=18, mat=p["siege_blue"], bevel=0.05)
    add_torus("BarrelCollar1", 0.88, 0.11, (0, 0.0, -3.90), (math.pi / 2, 0, 0), major_seg=18, minor_seg=8, mat=p["gunmetal"])
    add_torus("BarrelCollar2", 0.76, 0.10, (0, 0.0, -6.85), (math.pi / 2, 0, 0), major_seg=18, minor_seg=8, mat=p["brass"])
    # Twin underslung hydraulic recoil recuperators
    for rx in (-0.52, 0.52):
        add_cylinder(f"RecoilCyl_{rx:.2f}", 0.24, 0.24, 4.2, (rx, -0.82, -2.45), (math.pi / 2, 0, 0), segments=10, mat=p["brass"])
    # Flanged colossal siege muzzle brake + deep bore
    add_cylinder("MuzzleBrake", 0.94, 0.84, 1.25, (0, 0.0, -9.25), (math.pi / 2, 0, 0), segments=14, mat=p["gunmetal"], bevel=0.08)
    add_cylinder("MuzzleBore", 0.56, 0.56, 1.32, (0, 0.0, -9.30), (math.pi / 2, 0, 0), segments=14, mat=p["charred"])
    export_glb("modules/cannon_barrels.glb")
    print("  [GLB] modules/cannon_{base,turret,barrels}.glb (Blue Siege Dome Cannon)")


def build_massive_rear_exhaust():
    """Colossal Horizontal/Angled Rear Stern Exhaust Turbine Pipe (matching crawler1.png!).

    Origin (0, 0, 0) bolts onto rear stern bulkhead (+Z aft).
    """
    reset_scene()
    p = get_v2_palette()
    # Heavy bolted stern mounting flange
    add_cylinder("SternFlange", 2.55, 2.75, 1.2, (0, 0.0, 0.6), (math.pi / 2, 0, 0), segments=16, mat=p["dark_iron"], bevel=0.10)
    # Massive angled turbine exhaust barrel pointing aft (+Z) and slightly upward (+14 deg)
    tilt = -0.24
    add_cylinder("ExhaustBarrel", 1.72, 2.15, 8.8, (0, 1.15, 4.8), (math.pi / 2 + tilt, 0, 0), segments=18, mat=p["gunmetal"], bevel=0.08)
    add_cylinder("HeatShroud", 2.24, 2.38, 4.6, (0, 0.68, 2.9), (math.pi / 2 + tilt, 0, 0), segments=16, mat=p["rust_heavy"], bevel=0.06)
    for k, dist in enumerate((2.2, 5.2, 7.6, 8.9)):
        cy = math.sin(-tilt) * dist
        cz = math.cos(-tilt) * dist + 0.4
        rad = 2.25 - k * 0.14
        add_torus(f"ExhaustRing_{k}", rad, 0.16, (0, cy, cz), (math.pi / 2 + tilt, 0, 0), major_seg=18, minor_seg=8, mat=p["steel"])
    # Radial blast diffuser fins around exhaust mouth
    mouth_y = math.sin(-tilt) * 9.0
    mouth_z = math.cos(-tilt) * 9.0 + 0.4
    add_cylinder("NozzleLip", 1.92, 1.72, 0.95, (0, mouth_y, mouth_z), (math.pi / 2 + tilt, 0, 0), segments=16, mat=p["dark_iron"], bevel=0.06)
    add_cylinder("NozzleCoreDark", 1.48, 1.48, 1.02, (0, mouth_y + 0.04, mouth_z + 0.06), (math.pi / 2 + tilt, 0, 0), segments=16, mat=p["charred"])
    export_glb("crawler/massive_rear_exhaust.glb")
    print("  [GLB] crawler/massive_rear_exhaust.glb")


def build_boarding_ladder_and_lever():
    """14.8m Industrial Steel Boarding Ladder + Front Retract/Release Winch Lever."""
    # A. Boarding Ladder (bottom rung at y=0, deck top at y=14.5, grab rails to y=15.9)
    reset_scene()
    p = get_v2_palette()
    ladder_h = 15.8
    for sx in (-0.88, 0.88):
        add_box(f"Stile_{sx:.2f}", (0.14, ladder_h, 0.24), (sx, ladder_h * 0.5, 0.0), mat=p["gunmetal"], bevel=0.02)
        # Side guide flanges
        add_box(f"StileTrim_{sx:.2f}", (0.06, ladder_h, 0.32), (sx + (0.08 if sx > 0 else -0.08), ladder_h * 0.5, 0.0), mat=p["rust_plate"])
    # Anti-slip industrial rungs every 0.42m from y=0.35 to y=14.4
    y = 0.35
    idx = 0
    while y <= 14.45:
        mat_r = p["helm_yellow"] if (idx % 4 == 0) else p["steel"]
        add_cylinder(f"Rung_{idx}", 0.042, 0.042, 1.72, (0.0, y, 0.04), (0, math.pi / 2, 0), segments=8, mat=mat_r)
        y += 0.42
        idx += 1
    # Top arched safety grab-rails curving back onto the deck
    for sx in (-0.88, 0.88):
        add_box(f"TopRailHoriz_{sx:.2f}", (0.12, 0.12, 1.25), (sx, 15.85, 0.58), mat=p["helm_yellow"], bevel=0.02)
        add_box(f"TopRailDown_{sx:.2f}", (0.12, 1.45, 0.12), (sx, 15.12, 1.15), mat=p["gunmetal"], bevel=0.02)
    export_glb("crawler/boarding_ladder.glb")

    # B. Retract / Release Winch Lever Station
    reset_scene()
    p = get_v2_palette()
    add_box("WinchPlinth", (1.25, 0.24, 1.10), (0, 0.12, 0), mat=p["dark_iron"], bevel=0.03)
    add_box("WinchCabinet", (0.95, 1.18, 0.78), (0, 0.82, 0), mat=p["gunmetal"], bevel=0.05)
    add_box("WinchBand", (0.98, 0.22, 0.82), (0, 1.24, 0), mat=p["helm_yellow"])
    add_cylinder("CableDrum", 0.34, 0.34, 0.72, (0, 0.82, -0.45), (0, math.pi / 2, 0), segments=14, mat=p["rust_heavy"])
    add_box("LeverSlot", (0.14, 0.32, 0.62), (0.54, 1.15, 0), mat=p["dark_iron"])
    add_cylinder("LeverArm", 0.036, 0.036, 0.82, (0.58, 1.52, -0.14), (-0.36, 0, 0), segments=8, mat=p["chrome"])
    add_sphere("LeverGrip", 0.095, (0.58, 1.88, -0.28), mat=p["med_red"])
    export_glb("crawler/ladder_lever.glb")
    print("  [GLB] crawler/boarding_ladder.glb & crawler/ladder_lever.glb")


def build_engine_room_machinery():
    """Sea-of-Thieves Belly Engine Room Interactive Machinery Props."""
    # A. Colossal V16 Supercharged Wasteland Diesel Engine (5.2m x 3.6m x 7.2m)
    reset_scene()
    p = get_v2_palette()
    add_box("EngineSump", (3.6, 0.95, 6.8), (0, 0.48, 0), mat=p["dark_iron"], bevel=0.08)
    add_box("EngineBlock", (2.8, 1.65, 6.0), (0, 1.65, 0), mat=p["gunmetal"], bevel=0.10)
    # Twin angled V16 cylinder banks with 6 exhaust headers each side
    for side in (-1, 1):
        add_box(f"CylBank_{side}", (1.15, 1.45, 5.6), (side * 1.35, 2.35, 0), (0, 0, side * -0.42), mat=p["rust_heavy"], bevel=0.06)
        for ci in range(6):
            cz = -2.2 + ci * 0.88
            add_cylinder(f"Header_{side}_{ci}", 0.14, 0.16, 1.45, (side * 2.15, 2.65, cz), (0, 0, side * 0.95), segments=8, mat=p["copper"])
            add_cylinder(f"ValveCap_{side}_{ci}", 0.22, 0.24, 0.28, (side * 1.52, 3.05, cz), (0, 0, side * -0.42), segments=8, mat=p["brass"])
    # Overhead supercharger blower + twin copper intake pipes
    add_box("Supercharger", (1.35, 0.85, 3.4), (0, 3.25, -0.4), mat=p["steel"], bevel=0.08)
    add_cylinder("Flywheel", 1.35, 1.35, 0.45, (0, 1.55, 3.45), (math.pi / 2, 0, 0), segments=18, mat=p["brass"], bevel=0.05)
    add_box("StatusGaugeBox", (0.75, 0.55, 0.35), (0, 2.35, -3.15), mat=p["dark_iron"], bevel=0.03)
    add_box("StatusGaugeGlow", (0.58, 0.34, 0.08), (0, 2.35, -3.34), mat=p["glow_amber"])
    export_glb("crawler/engine_v16.glb")

    # B. High-Pressure Fuel/Steam Manifold & Hydraulic Track Gearbox Station
    reset_scene()
    p = get_v2_palette()
    add_box("ManifoldSkid", (4.6, 0.38, 3.8), (0, 0.19, 0), mat=p["dark_iron"], bevel=0.04)
    for sx in (-1.35, 1.35):
        add_cylinder(f"PressureTank_{sx:.1f}", 0.92, 0.92, 3.2, (sx, 1.95, -0.35), segments=16, mat=p["copper" if sx < 0 else "rust_plate"], bevel=0.10)
        add_torus(f"TankBand1_{sx:.1f}", 0.95, 0.07, (sx, 1.25, -0.35), major_seg=16, minor_seg=6, mat=p["steel"])
        add_torus(f"TankBand2_{sx:.1f}", 0.95, 0.07, (sx, 2.65, -0.35), major_seg=16, minor_seg=6, mat=p["steel"])
    # Overhead bridge pipe + twin crimson shutoff handwheels
    add_cylinder("CrossPipe", 0.22, 0.22, 3.6, (0, 2.85, 0.85), (0, math.pi / 2, 0), segments=10, mat=p["brass"])
    for vx in (-0.85, 0.85):
        add_cylinder(f"ValveStem_{vx:.1f}", 0.08, 0.08, 0.45, (vx, 2.45, 1.15), (math.pi / 2, 0, 0), segments=8, mat=p["steel"])
        add_torus(f"ValveWheel_{vx:.1f}", 0.36, 0.055, (vx, 2.45, 1.40), (math.pi / 2, 0, 0), major_seg=14, minor_seg=6, mat=p["med_red"])
    add_box("PressureConsole", (1.25, 1.35, 0.65), (0, 1.05, 1.05), mat=p["gunmetal"], bevel=0.04)
    add_box("PressureDial", (0.92, 0.45, 0.08), (0, 1.35, 1.40), mat=p["glow_cyan"])
    export_glb("crawler/engine_manifold.glb")

    # C. Underbelly Keel Armor Maintenance & Breach Repair Bay
    reset_scene()
    p = get_v2_palette()
    add_box("KeelFrame", (4.8, 0.35, 4.4), (0, 0.18, 0), mat=p["dark_iron"], bevel=0.04)
    for sx in (-2.1, 2.1):
        add_box(f"KeelRib_{sx:.1f}", (0.48, 3.4, 4.2), (sx, 1.85, 0), mat=p["gunmetal"], bevel=0.05)
    add_box("KeelCrossBeam", (4.6, 0.55, 0.62), (0, 3.45, 0), mat=p["helm_yellow"], bevel=0.04)
    add_box("PatchPlate", (3.6, 0.22, 3.4), (0, 0.36, 0), mat=p["rust_plate"], bevel=0.03)
    add_box("RepairToolbox", (1.35, 0.72, 0.78), (0, 0.74, -1.45), mat=p["med_red"], bevel=0.04)
    export_glb("crawler/keel_breach_frame.glb")
    print("  [GLB] crawler/engine_v16.glb, engine_manifold.glb & keel_breach_frame.glb")


if __name__ == "__main__":
    print("=== Building CRAWL v2.0.0 Blender 4.0.2 Hero Assets ===")
    build_helm_cockpit()
    build_blue_siege_cannon()
    build_massive_rear_exhaust()
    build_boarding_ladder_and_lever()
    build_engine_room_machinery()
    print("=== CRAWL v2.0.0 BLENDER ASSETS COMPLETE ===")
