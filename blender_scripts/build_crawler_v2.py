"""Build CRAWL v2.1.0 Blender 4.0.2 Hero Assets.

Generates / Upgrades:
  - crawler/helm_cockpit.glb        : Reconfigured Yellow Split-Level Panoramic Bow Helm
                                      (rear gallery sits solidly on top deck so both opposite side
                                       doors open directly onto wide deck walkways; seamless 3-step
                                       descent to Driver's Seat; above + underbelly chin glass;
                                       live 3D radar stand; rear interior Engine Room doorway)
  - crawler/track_bogie.glb         : True 1:1 scale Dual-Rim Spoked Tank Road-Wheel (R=1.55m, W=5.6m,
                                      fits INSIDE 6.8m caterpillar belt with high-contrast spokes/lugs!)
  - crawler/drive_sprocket.glb      : Open-Spoked Toothed Tank Drive/Idler Sprocket (R=1.95m, W=5.8m)
  - crawler/massive_rear_exhaust.glb: Massive horizontal/angled stern exhaust turbine nozzle
  - crawler/boarding_ladder.glb     : Heavy 15.8m industrial steel boarding ladder with grab rails
  - crawler/ladder_lever.glb        : Retract/release winch cabinet + lever base for front ladders
  - crawler/engine_v16.glb          : Colossal V16 supercharged belly engine room diesel unit
  - crawler/engine_manifold.glb     : High-pressure fuel/steam manifold & hydraulic drive unit
  - crawler/keel_breach_frame.glb   : Underbelly keel armor maintenance & breach repair station
  - modules/wall.glb                : Quarter-Crawler Wall Node — Orange Reinforced Blast-Steel Floor
                                      + Massive Red L-Shaped Perimeter Steel Bastion Walls & Catwalks
  - modules/cannon_base.glb         : Reinforced 90-degree arc-bounded siege barbette base
  - modules/cannon_turret.glb       : Colossal weathered-blue armored naval siege dome turret with
                                      sculpted exterior old-tank gunner vision-slit casemate
  - modules/cannon_barrels.glb      : Massive siege-blue rifled artillery barrel & recoil cradle
  - modules/cannon_cockpit.glb      : True 3D Old-Tank Interior Gunner Cabin with bolted steel
                                      rectangular vision-slit window, brass elevation ticks & gauges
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
    p["helm_yellow"] = _make_pbr_mat("HelmYellow", (0.88, 0.66, 0.12), metallic=0.28, roughness=0.48)
    p["siege_blue"] = _make_pbr_mat("SiegeBlue", (0.14, 0.44, 0.68), metallic=0.56, roughness=0.40)
    p["siege_blue_dark"] = _make_pbr_mat("SiegeBlueDark", (0.09, 0.25, 0.42), metallic=0.68, roughness=0.46)
    p["armored_glass"] = _make_pbr_mat("ArmoredGlass", (0.52, 0.78, 0.88), metallic=0.12, roughness=0.07, alpha=0.20)
    p["bastion_orange"] = _make_pbr_mat("BastionOrange", (0.86, 0.42, 0.11), metallic=0.38, roughness=0.56)
    p["bastion_red"] = _make_pbr_mat("BastionRed", (0.76, 0.14, 0.11), metallic=0.44, roughness=0.50)
    p["arc_purple"] = _make_pbr_mat(
        "ArcPurple", (0.54, 0.24, 0.88), metallic=0.20, roughness=0.38,
        emission=(0.46, 0.18, 0.82), emission_strength=1.4,
    )
    return p


def build_helm_cockpit():
    """Reconfigured Yellow Panoramic Split-Level Bow Helm.

    Origin (0, 0, 0) sits on the upper deck surface at the front bow edge (lz = -half_l).
    - Solid Rear Deck Gallery: y = 0.0, z = -2.6 .. +7.5, x = -7.8 .. +7.8
      (sits 7.5m back onto the main top deck so BOTH opposite side doors open 100% onto wide solid deck!)
    - Opposite Top Side Doors: x = -7.65 and x = +7.65, z = +0.8 .. +5.0 (4.2m wide x 3.4m tall OPEN!)
    - Rear Engine-Room Bulkhead Door: z = +7.5, x = -2.3 .. +2.3 (4.6m wide x 3.5m tall OPEN!)
    - Seamless 4-Step Gentle Ramp (z = -2.6 .. -4.6) descending from y = 0.0 down to y = -0.85
    - Recessed Forward Panoramic Cockpit: y = -0.85, z = -11.8 .. -4.6
    - Fitted Captain's Driver Seat at (0, -0.85, -7.8) facing -Z
    - Live Radar Console Stand right beside seat at (+1.72, -0.85, -8.82)
    - Cantilevered Lower Underbelly Chin Glass Observation Bay: y = -3.85 .. -0.95 (z = -12.0 .. -3.5)
    """
    reset_scene()
    p = get_v2_palette()

    # ── 1. SOLID REAR GALLERY FLOOR, EXTERIOR SIDE APRONS & GENTLE COCKPIT STEPS ─
    # Main upper gallery floor (z = -2.6 .. +7.5) overlapping deck seamlessly with zero gaps!
    add_box("UpperFloorMain", (15.8, 0.36, 10.2), (0.0, -0.16, 2.5), mat=p["dark_iron"], bevel=0.04)
    # Wide exterior side welcome plates outside both side doors (z = +0.4 .. +5.4)
    for side in (-1, 1):
        add_box(f"SideDoorWelcomePlate_{side}", (1.8, 0.14, 5.0), (side * 8.4, 0.04, 2.9), mat=p["steel"], bevel=0.03)
        add_box(f"SideDoorHazardEdge_{side}", (0.28, 0.16, 5.0), (side * 9.25, 0.04, 2.9), mat=p["helm_yellow"])
        # Side raised catwalk wings flanking the recessed cockpit (z = -6.8 .. -2.6)
        add_box(f"SideGalleryWing_{side}", (3.6, 0.36, 4.4), (side * 5.9, -0.16, -4.7), mat=p["dark_iron"], bevel=0.03)

    # 4 wide gentle steps descending from upper gallery (y=0.0, z=-2.6) to cockpit floor (y=-0.85, z=-4.6)
    for si in range(4):
        sy = -0.2125 * (si + 1)
        sz = -2.85 - si * 0.50
        add_box(f"CockpitStep_{si}", (8.2, 0.24, 0.56), (0.0, sy - 0.10, sz), mat=p["steel"], bevel=0.02)
        add_box(f"CockpitStepLip_{si}", (8.2, 0.05, 0.09), (0.0, sy + 0.02, sz - 0.24), mat=p["helm_yellow"])

    # Driver cockpit solid floor plate (y = -0.85) + Armored Glass Floor Viewport ahead of pilot's boots!
    add_box("CockpitFloorMain", (10.4, 0.28, 4.6), (0.0, -0.99, -6.8), mat=p["dark_iron"], bevel=0.03)
    for side in (-1, 1):
        add_box(f"CockpitFloorFwdSide_{side}", (2.4, 0.28, 3.2), (side * 3.6, -0.99, -10.5), mat=p["gunmetal"], bevel=0.03)
    add_box("FloorGlassPane", (4.8, 0.10, 3.0), (0.0, -0.91, -10.45), mat=p["armored_glass"])
    add_box("FloorGlassCrossbar", (4.8, 0.14, 0.18), (0.0, -0.91, -10.45), mat=p["gunmetal"])

    # ── 2. YELLOW ARMORED EXTERIOR WALLS WITH TWO OPPOSITE TOP SIDE DOORS ────
    for side in (-1, 1):
        wx = side * 7.65
        # Forward side wall segment (z = -5.8 .. +0.8) with panoramic side window
        add_box(f"SideWallFwdLower_{side}", (0.50, 1.35, 6.6), (wx, 0.68, -2.5), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"SideWallFwdUpper_{side}", (0.50, 0.75, 6.6), (wx, 4.02, -2.5), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"SideWindowFwd_{side}", (0.10, 2.35, 6.1), (wx, 2.50, -2.5), mat=p["armored_glass"])

        # OPEN OPPOSITE SIDE DOORWAY right on top deck at z = +0.8 .. +5.0 (4.2m wide x 3.4m tall!)
        add_box(f"DoorLintel_{side}", (0.66, 0.96, 4.6), (wx, 3.92, 2.9), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"DoorHazardTrim_{side}", (0.70, 0.22, 4.6), (wx, 3.42, 2.9), mat=p["hazard_black"])
        add_box(f"DoorFrameF_{side}", (0.64, 3.50, 0.36), (wx, 1.75, 0.78), mat=p["gunmetal"], bevel=0.03)
        add_box(f"DoorFrameB_{side}", (0.64, 3.50, 0.36), (wx, 1.75, 5.02), mat=p["gunmetal"], bevel=0.03)
        add_box(f"DoorLamp_{side}", (0.30, 0.20, 1.10), (wx + side * 0.42, 3.62, 2.9), mat=p["glow_amber"])

        # Rear side wall segment (z = +5.0 .. +7.5)
        add_box(f"SideWallRear_{side}", (0.52, 4.40, 2.6), (wx, 2.20, 6.25), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"SideArmorRib_{side}", (0.64, 4.20, 0.44), (wx, 2.20, 7.35), mat=p["gunmetal"], bevel=0.04)

    # ── 3. REAR WALL WITH INTERIOR ENGINE-ROOM BULKHEAD DOORWAY (z = +7.5) ──
    for side in (-1, 1):
        # Solid rear wall wings left & right of open x = [-2.3 .. +2.3] center doorway
        add_box(f"RearWallWing_{side}", (5.45, 4.40, 0.56), (side * 5.05, 2.20, 7.45), mat=p["helm_yellow"], bevel=0.05)
        add_box(f"RearBulkheadJamb_{side}", (0.40, 3.65, 0.76), (side * 2.35, 1.82, 7.45), mat=p["gunmetal"], bevel=0.04)
    add_box("RearDoorLintel", (5.10, 0.92, 0.72), (0.0, 3.96, 7.45), mat=p["helm_yellow"], bevel=0.05)
    add_box("RearDoorSign", (3.20, 0.36, 0.14), (0.0, 3.60, 7.05), mat=p["glow_amber"])

    # ── 4. ARMORED YELLOW ROOF & PANORAMIC UPPER GLASS NOSE ──────────────────
    add_box("HelmRoofMain", (16.2, 0.58, 15.6), (0.0, 4.62, -0.1), mat=p["helm_yellow"], bevel=0.10)
    add_box("HelmRoofBrow", (14.4, 0.48, 5.4), (0.0, 4.22, -9.8), (0.14, 0, 0), mat=p["helm_yellow"], bevel=0.08)
    add_box("HelmRoofRidge", (11.2, 0.62, 8.8), (0.0, 5.12, 1.5), mat=p["gunmetal"], bevel=0.08)
    for lx in (-4.4, 0.0, 4.4):
        add_box(f"BowFloodBox_{lx}", (0.95, 0.42, 0.55), (lx, 4.46, -12.1), mat=p["dark_iron"], bevel=0.04)
        add_box(f"BowFloodGlow_{lx}", (0.78, 0.28, 0.10), (lx, 4.46, -12.40), mat=p["glow_amber"])

    for mx, mz_top, mz_bot in (
        (-7.5, -5.8, -5.8), (7.5, -5.8, -5.8),
        (-5.6, -11.4, -12.2), (5.6, -11.4, -12.2),
        (-2.6, -12.1, -12.8), (2.6, -12.1, -12.8),
    ):
        add_tube_along_points(
            f"NoseMullion_{mx:.1f}",
            [(mx, -1.0, mz_bot), (mx, 1.5, (mz_bot + mz_top) * 0.5), (mx, 3.90, mz_top)],
            [0.18, 0.16, 0.18],
            segments=8,
            mat=p["gunmetal"],
        )
    add_box("FrontGlassCenter", (5.1, 4.68, 0.08), (0.0, 1.48, -12.42), (-0.12, 0, 0), mat=p["armored_glass"])
    for side in (-1, 1):
        add_box(f"FrontGlassCheek_{side}", (3.25, 4.68, 0.08), (side * 4.10, 1.48, -11.95), (-0.12, side * 0.24, 0), mat=p["armored_glass"])
        add_box(f"FrontGlassSide_{side}", (0.08, 4.68, 6.2), (side * 6.60, 1.48, -8.80), (0, side * 0.30, 0), mat=p["armored_glass"])

    # ── 5. CANTILEVERED LOWER UNDERBELLY CHIN GLASS BAY (VIEW UNDERNEATH!) ──
    add_box("ChinFrameBottom", (9.2, 0.42, 8.2), (0.0, -3.95, -7.9), mat=p["helm_yellow"], bevel=0.06)
    add_box("ChinBellyGlass", (6.8, 0.08, 5.2), (0.0, -3.72, -9.0), mat=p["armored_glass"])
    add_box("ChinFrontGlass", (8.2, 2.85, 0.08), (0.0, -2.42, -12.15), (0.22, 0, 0), mat=p["armored_glass"])
    for side in (-1, 1):
        add_box(f"ChinSideGlass_{side}", (0.08, 2.85, 7.2), (side * 4.65, -2.42, -8.3), (0, 0, side * -0.10), mat=p["armored_glass"])
        add_box(f"ChinArmorSkirt_{side}", (0.42, 3.25, 8.2), (side * 5.25, -2.45, -8.0), mat=p["helm_yellow"], bevel=0.05)
        add_tube_along_points(
            f"ChinStrut_{side}",
            [(side * 4.5, -3.85, -11.7), (side * 5.5, -1.0, -12.1)],
            [0.20, 0.20],
            segments=8,
            mat=p["gunmetal"],
        )
    add_box("ChinNoseBar", (11.2, 0.48, 0.65), (0.0, -1.0, -12.65), mat=p["helm_yellow"], bevel=0.06)
    add_box("ChinLowerBar", (9.4, 0.46, 0.65), (0.0, -3.88, -11.95), mat=p["helm_yellow"], bevel=0.06)

    # ── 6. ERGONOMIC FITTED CAPTAIN'S DRIVER SEAT (x=0, y=-0.85, z=-7.8) ────
    seat_z = -7.8
    seat_y = -0.85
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
    dash_z = -9.15
    add_box("HelmPedestal", (1.85, 0.92, 0.72), (0.0, seat_y + 0.46, dash_z), mat=p["gunmetal"], bevel=0.05)
    add_box("HelmDashSlant", (1.76, 0.28, 0.62), (0.0, seat_y + 0.96, dash_z + 0.06), (0.45, 0, 0), mat=p["dark_iron"], bevel=0.03)
    add_box("GaugePanelCenter", (0.76, 0.22, 0.05), (0.0, seat_y + 1.05, dash_z + 0.26), (0.45, 0, 0), mat=p["glow_amber"])
    w_y = seat_y + 1.06
    w_z = dash_z + 0.46
    add_torus("HelmWheel", 0.38, 0.042, (0.0, w_y, w_z), (math.pi / 2 - 0.52, 0, 0), major_seg=20, minor_seg=8, mat=p["brass"])
    add_cylinder("HelmHub", 0.09, 0.11, 0.18, (0.0, w_y, w_z - 0.04), (math.pi / 2 - 0.52, 0, 0), segments=10, mat=p["brass"])
    for sp in range(6):
        ang = (sp / 6.0) * math.tau
        add_cylinder(f"WheelSpoke_{sp}", 0.022, 0.022, 0.76, (0.0, w_y, w_z), (-0.52, ang, 0), segments=6, mat=p["wood_warm"])
    add_box("ThrottleBox", (0.44, 0.78, 0.66), (-0.98, seat_y + 0.42, seat_z - 0.58), mat=p["dark_iron"], bevel=0.03)
    for tx, col in ((-1.08, "med_red"), (-0.88, "brass")):
        add_cylinder(f"ThrStick_{tx:.2f}", 0.026, 0.026, 0.44, (tx, seat_y + 0.98, seat_z - 0.58), (-0.25, 0, 0), segments=8, mat=p["chrome"])
        add_sphere(f"ThrKnob_{tx:.2f}", 0.068, (tx, seat_y + 1.18, seat_z - 0.66), mat=p[col])

    add_box("RadarStandBase", (1.28, 0.96, 0.78), (1.72, seat_y + 0.48, -8.78), (0, -0.45, 0), mat=p["gunmetal"], bevel=0.05)
    add_box("RadarHousing", (1.36, 1.18, 0.34), (1.72, seat_y + 1.48, -8.82), (0.18, -0.45, 0), mat=p["brass"], bevel=0.04)
    add_box("RadarBackCap", (1.24, 1.06, 0.26), (1.78, seat_y + 1.48, -8.94), (0.18, -0.45, 0), mat=p["dark_iron"], bevel=0.03)

    export_glb("crawler/helm_cockpit.glb")
    print("  [GLB] crawler/helm_cockpit.glb (Reconfigured seamless doors & stairs)")


def build_quarter_wall_node():
    """Quarter-Crawler Wall Node (matching crawler1.png orange floor + red L-shaped walls!).

    Built in base module coordinates (scaled by MODULE_SCALE = 2.6 in Godot -> 1 unit = 2.6m):
    - Orange Reinforced Floor Area: [-7.8 .. +7.8] x [-7.8 .. +7.8] -> 40.5m x 40.5m reinforced
      blast-proof orange steel deck pad with beveled ramp lips so players walk effortlessly onto it!
    - Red Armored Outer Apron Deck: extends from [-13.6 .. -7.8] along -X and [-13.6 .. -7.8] along -Z
      (35.4m out from plot center = reaches right to the Crawler's outer perimeter!)
    - Massive Red Steel Quarter-Crawler L-Walls:
      1) Front Red Steel Wall Arm (z = -13.5 .. -12.1, x = -13.6 .. +4.6 -> 47.3m long! Stops cleanly
         before the front boarding ladder & Yellow Helm!)
      2) Side Red Steel Wall Arm (x = -13.5 .. -12.1, z = -13.6 .. +9.2 -> 59.3m long! Shields the
         entire quarter flank of the Crawler!)
      Height = 4.15 base units -> 10.8m tall towering riveted red steel ramparts with sloped outer glacis,
      elevated firing catwalk + stairs, and floodlights!
    """
    reset_scene()
    p = get_v2_palette()

    # ── 1. ORANGE REINFORCED BLAST-STEEL FLOOR PAD ([-7.8..+7.8] x [-7.8..+7.8]) ─
    add_box("OrangeReinforcedFloor", (15.6, 0.11, 15.6), (0.0, 0.055, 0.0), mat=p["bastion_orange"], bevel=0.04)
    # Recessed structural gunmetal grid ribs flush inside the orange floor
    for g in (-5.2, 0.0, 5.2):
        add_box(f"OrangeGridX_{g}", (15.4, 0.125, 0.24), (0.0, 0.062, g), mat=p["gunmetal"])
        add_box(f"OrangeGridZ_{g}", (0.24, 0.125, 15.4), (g, 0.062, 0.0), mat=p["gunmetal"])
    for cx in (-7.4, 7.4):
        for cz in (-7.4, 7.4):
            add_cylinder(f"FloorAnchorBolt_{cx}_{cz}", 0.28, 0.34, 0.15, (cx, 0.075, cz), segments=8, mat=p["brass"])

    # ── 2. RED QUARTER-CRAWLER OUTER ARMORED APRON DECKING (L-shape!) ────────
    # Front red apron strip (x = -13.6 .. +4.6, z = -13.5 .. -7.8 -> width 18.2, depth 5.7)
    add_box("RedApronFront", (18.2, 0.09, 5.7), (-4.5, 0.045, -10.65), mat=p["bastion_red"], bevel=0.03)
    # Side red apron strip (x = -13.5 .. -7.8, z = -7.8 .. +9.2 -> width 5.7, depth 17.0)
    add_box("RedApronSide", (5.7, 0.09, 17.0), (-10.65, 0.045, 0.70), mat=p["bastion_red"], bevel=0.03)

    # ── 3. MASSIVE RED L-SHAPED STEEL BASTION WALLS (10.8m tall in world!) ───
    # Arm A: Front Red Bastion Wall (x = -13.6 .. +4.6 -> len 18.2, centered at x = -4.5, z = -12.85)
    add_box("RedWallFrontCore", (18.2, 4.05, 1.32), (-4.5, 2.025, -12.85), mat=p["bastion_red"], bevel=0.08)
    add_wedge("RedWallFrontGlacis", 18.3, 1.75, 0.75, 0.15, (-4.5, 0.88, -13.65), mat=p["dark_iron"])
    add_box("RedWallFrontCrown", (18.4, 0.34, 1.72), (-4.5, 4.12, -12.85), mat=p["hazard_yellow"], bevel=0.04)
    add_box("RedWallFrontVisor", (18.4, 0.24, 2.45), (-4.5, 4.28, -12.10), (-0.12, 0, 0), mat=p["bastion_red"], bevel=0.04)
    for bx in (-11.5, -8.0, -4.5, -1.0, 2.5):
        add_box(f"FrontButtress_{bx}", (0.58, 3.85, 1.85), (bx, 1.92, -11.85), mat=p["gunmetal"], bevel=0.05)

    # Arm B: Side Flank Red Bastion Wall (z = -13.6 .. +9.2 -> len 22.8, centered at x = -12.85, z = -2.2)
    add_box("RedWallSideCore", (1.32, 4.05, 22.8), (-12.85, 2.025, -2.2), mat=p["bastion_red"], bevel=0.08)
    add_box("RedWallSideGlacis", (0.72, 1.65, 22.9), (-13.60, 0.82, -2.2), mat=p["dark_iron"], bevel=0.05)
    add_box("RedWallSideCrown", (1.72, 0.34, 23.0), (-12.85, 4.12, -2.2), mat=p["hazard_yellow"], bevel=0.04)
    add_box("RedWallSideVisor", (2.45, 0.24, 23.0), (-12.10, 4.28, -2.2), (0, 0, 0.12), mat=p["bastion_red"], bevel=0.04)
    for bz in (-10.0, -5.5, -1.0, 3.5, 7.8):
        add_box(f"SideButtress_{bz}", (1.85, 3.85, 0.58), (-11.85, 1.92, bz), mat=p["gunmetal"], bevel=0.05)

    # Reinforced Corner Bastion Turret Post where the two Red Walls meet (-12.95, -12.95)
    add_cylinder("CornerBastionDrum", 1.35, 1.55, 4.55, (-12.95, 2.28, -12.95), segments=12, mat=p["bastion_red"], bevel=0.08)
    add_cylinder("CornerBastionCap", 1.50, 1.42, 0.38, (-12.95, 4.62, -12.95), segments=12, mat=p["gunmetal"], bevel=0.04)

    # Interior firing catwalk ledge along the L-wall + floodlights
    add_box("FrontFiringStep", (16.4, 0.24, 1.65), (-3.8, 1.35, -11.45), mat=p["steel"], bevel=0.03)
    add_box("SideFiringStep", (1.65, 0.24, 20.6), (-11.45, 1.35, -1.3), mat=p["steel"], bevel=0.03)
    for lx in (-9.5, -1.5):
        add_box(f"WallFloodF_{lx}", (0.65, 0.34, 0.42), (lx, 4.46, -13.35), mat=p["dark_iron"], bevel=0.04)
        add_box(f"WallFloodLensF_{lx}", (0.52, 0.22, 0.08), (lx, 4.46, -13.58), mat=p["glow_amber"])
    for lz in (-7.5, 2.5):
        add_box(f"WallFloodS_{lz}", (0.42, 0.34, 0.65), (-13.35, 4.46, lz), mat=p["dark_iron"], bevel=0.04)
        add_box(f"WallFloodLensS_{lz}", (0.08, 0.22, 0.52), (-13.58, 4.46, lz), mat=p["glow_amber"])

    export_glb("modules/wall.glb")
    print("  [GLB] modules/wall.glb (Orange Reinforced Floor + Red Quarter-Crawler L-Walls)")


def build_blue_siege_cannon():
    """Colossal Weathered-Blue Siege Dome Cannon + Old-Tank Gunner Vision-Slit Cockpit!"""
    # Part A: Reinforced barbette plinth with purple 90-deg traverse stop lugs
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
    for side in (-1, 1):
        ang = side * (math.pi * 0.25)
        sx = math.sin(ang) * 4.65
        sz = -math.cos(ang) * 4.65
        add_box(f"ArcStop_{side}", (0.58, 0.95, 1.15), (sx, 2.18, sz), (0, -ang, 0), mat=p["arc_purple"], bevel=0.05)
    export_glb("modules/cannon_base.glb")

    # Part B: Exterior Blue Dome Turret with Sculpted Old-Tank Gunner Vision-Slit Pillbox
    reset_scene()
    p = get_v2_palette()
    add_sphere("BlueDomeCore", 4.45, (0, 1.15, 0.25), (1.02, 0.72, 1.08), mat=p["siege_blue"])
    add_cylinder("BlueDomeSkirt", 4.45, 4.60, 1.15, (0, 0.58, 0.20), segments=20, mat=p["siege_blue_dark"], bevel=0.08)
    for rx in (-2.1, 0.0, 2.1):
        add_torus(f"DomeRib_{rx:.1f}", 4.32 - abs(rx) * 0.22, 0.15, (rx, 1.20, 0.25), (0, math.pi / 2, 0), major_seg=20, minor_seg=8, mat=p["gunmetal"], arc_angle=math.pi)
    add_box("MantletHousing", (2.65, 2.25, 1.55), (0, 1.48, -3.85), mat=p["siege_blue_dark"], bevel=0.14, bevel_segments=2)
    # Sculpted Old-Tank Armored Gunner Vision-Slit Casemate atop front-left brow!
    add_box("TankGunnerHood", (1.95, 1.15, 2.15), (-1.45, 3.35, -1.85), mat=p["siege_blue_dark"], bevel=0.10)
    add_box("TankVisionVisor", (2.10, 0.22, 0.75), (-1.45, 3.82, -2.85), (0.18, 0, 0), mat=p["siege_blue"], bevel=0.04)
    add_box("TankVisionGlassExt", (1.42, 0.36, 0.12), (-1.45, 3.42, -2.92), mat=p["glow_amber"])
    for side in (-1, 1):
        add_box(f"TrunnionGuard_{side}", (0.45, 1.65, 2.65), (side * 4.58, 1.42, 0.15), mat=p["gunmetal"], bevel=0.06)
        add_box(f"RangePod_{side}", (0.95, 0.62, 1.35), (side * 3.10, 3.15, -0.85), mat=p["brass"], bevel=0.05)
        add_cylinder(f"OpticLens_{side}", 0.24, 0.24, 0.16, (side * 3.10, 3.15, -1.56), (math.pi / 2, 0, 0), segments=12, mat=p["glow_cyan"])
    add_cylinder("CommanderCupola", 1.10, 1.22, 0.68, (1.25, 3.95, 0.85), segments=14, mat=p["siege_blue_dark"], bevel=0.06)
    add_box("RearBustle", (3.85, 1.85, 1.95), (0, 1.55, 4.45), mat=p["siege_blue_dark"], bevel=0.10)
    add_box("BustleHazard", (3.92, 0.32, 2.02), (0, 0.78, 4.45), mat=p["hazard_yellow"])
    export_glb("modules/cannon_turret.glb")

    # Part C: Colossal rifled blue siege barrel (visible right outside the tank slit window!)
    reset_scene()
    p = get_v2_palette()
    add_box("MantletShield", (2.35, 1.75, 1.25), (0, 0.0, -0.25), mat=p["siege_blue_dark"], bevel=0.12, bevel_segments=2)
    add_cylinder("BlueBarrelJacket", 0.92, 1.06, 3.65, (0, 0.0, -2.15), (math.pi / 2, 0, 0), segments=18, mat=p["siege_blue"], bevel=0.06)
    add_cylinder("MainSiegeTube", 0.68, 0.82, 5.45, (0, 0.0, -6.35), (math.pi / 2, 0, 0), segments=18, mat=p["siege_blue"], bevel=0.05)
    add_torus("BarrelCollar1", 0.88, 0.11, (0, 0.0, -3.90), (math.pi / 2, 0, 0), major_seg=18, minor_seg=8, mat=p["gunmetal"])
    add_torus("BarrelCollar2", 0.76, 0.10, (0, 0.0, -6.85), (math.pi / 2, 0, 0), major_seg=18, minor_seg=8, mat=p["brass"])
    for rx in (-0.52, 0.52):
        add_cylinder(f"RecoilCyl_{rx:.2f}", 0.24, 0.24, 4.2, (rx, -0.82, -2.45), (math.pi / 2, 0, 0), segments=10, mat=p["brass"])
    add_cylinder("MuzzleBrake", 0.94, 0.84, 1.25, (0, 0.0, -9.25), (math.pi / 2, 0, 0), segments=14, mat=p["gunmetal"], bevel=0.08)
    add_cylinder("MuzzleBore", 0.56, 0.56, 1.32, (0, 0.0, -9.30), (math.pi / 2, 0, 0), segments=14, mat=p["charred"])
    export_glb("modules/cannon_barrels.glb")

    # Part D: True 3D Old-Tank Gunner Interior Compartment (origin = exact Gunner Eye Position (0,0,0)!)
    # Built at 1:1 human meters so camera at (0,0,0) sits comfortably inside an armored steel tank
    # pillbox looking out a wide beveled tank vision-slit window (1.16m x 0.52m at z = -0.62m) with
    # ZERO geometry anywhere near the camera near-plane!
    reset_scene()
    p = get_v2_palette()
    vz = -0.64
    win_hw = 0.58 # 1.16m wide clear viewport opening
    win_hh = 0.26 # 0.52m tall clear viewport opening (classic wide tank vision port!)

    # Front riveted steel armor bulkhead surrounding the rectangular tank vision window
    add_box("TankFrontTop", (2.6, 0.72, 0.16), (0.0, win_hh + 0.36, vz), mat=p["dark_iron"], bevel=0.03)
    add_box("TankFrontBot", (2.6, 0.85, 0.18), (0.0, -win_hh - 0.425, vz), mat=p["dark_iron"], bevel=0.03)
    for side in (-1, 1):
        add_box(f"TankFrontCheek_{side}", (0.72, 0.62, 0.18), (side * (win_hw + 0.36), 0.0, vz), mat=p["gunmetal"], bevel=0.03)
        # Splayed armored vision-slit embrasure cheeks & heavy brass bolts
        add_box(f"SlitBevelSide_{side}", (0.10, 0.56, 0.26), (side * (win_hw + 0.04), 0.0, vz - 0.06), (0, side * -0.28, 0), mat=p["siege_blue_dark"], bevel=0.02)
        for by in (-0.20, 0.0, 0.20):
            add_cylinder(f"SlitBolt_{side}_{by:.2f}", 0.022, 0.022, 0.05, (side * (win_hw + 0.11), by, vz + 0.09), (math.pi / 2, 0, 0), segments=6, mat=p["brass"])

    # Heavy top & bottom vision-slit armored brow & sill with rubber brow cushion & brass elevation ticks
    add_box("SlitBrowBar", (1.36, 0.08, 0.24), (0.0, win_hh + 0.03, vz - 0.04), mat=p["rubber"], bevel=0.02)
    add_box("SlitExteriorVisor", (1.52, 0.09, 0.42), (0.0, win_hh + 0.08, vz - 0.24), (0.16, 0, 0), mat=p["siege_blue"], bevel=0.02)
    add_box("SlitSillPlate", (1.36, 0.07, 0.28), (0.0, -win_hh - 0.025, vz - 0.05), mat=p["siege_blue_dark"], bevel=0.02)
    for ti in range(-3, 4):
        add_box(f"ElevTick_{ti}", (0.045, 0.012, 0.02), (-win_hw + 0.03, ti * 0.065, vz + 0.08), mat=p["glow_amber" if ti == 0 else "brass"])

    # Surrounding tank cabin side walls, curved steel roof, floor & gunner controls (all >0.85m from eye!)
    for side in (-1, 1):
        add_box(f"CabinSideWall_{side}", (0.14, 1.85, 2.2), (side * 1.18, -0.10, -0.10), mat=p["siege_blue_dark"], bevel=0.03)
        add_box(f"CabinRib_{side}", (0.18, 1.75, 0.14), (side * 1.10, -0.10, -0.32), mat=p["gunmetal"], bevel=0.02)
    add_box("CabinRoof", (2.5, 0.14, 2.2), (0.0, 0.78, -0.10), mat=p["dark_iron"], bevel=0.03)
    add_box("CabinFloor", (2.5, 0.14, 2.2), (0.0, -0.96, -0.10), mat=p["dark_iron"])
    add_box("CabinBackWall", (2.5, 1.85, 0.14), (0.0, -0.10, 0.96), mat=p["dark_iron"])

    # Below-sill tank gunner traverse handwheel, range dial & shell ready-rack
    add_torus("TraverseHandwheel", 0.16, 0.022, (-0.42, -0.44, -0.46), (0.35, 0.35, 0), major_seg=16, minor_seg=6, mat=p["brass"])
    add_box("FireControlBox", (0.38, 0.24, 0.16), (0.44, -0.44, -0.50), (0.22, -0.25, 0), mat=p["gunmetal"], bevel=0.02)
    add_box("FireControlDial", (0.26, 0.12, 0.03), (0.43, -0.41, -0.42), (0.22, -0.25, 0), mat=p["glow_amber"])

    export_glb("modules/cannon_cockpit.glb")
    print("  [GLB] modules/cannon_{base,turret,barrels,cockpit}.glb (Old-Tank Vision Slit Cockpit!)")


def build_spoked_tank_wheels_and_sprockets():
    """True 1:1 Scale Spoked Tank Road-Wheels & Toothed Drive Sprockets!

    Fits cleanly INSIDE the 6.8m-wide Caterpillar Track Belt (never swallowing or hiding the tracks!):
    - track_bogie.glb    : Dual-rim spoked steel road-wheel pair (radius = 1.55m, width = 5.60m),
                           centered on X axle at (0, 0, 0) so rotation.x spins it smoothly!
    - drive_sprocket.glb : Open-spoked 14-tooth tank drive/idler sprocket (radius = 1.95m, width = 5.80m),
                           centered on X axle at (0, 0, 0) with bold high-contrast spokes & teeth!
    """
    # A. Dual-Rim Spoked Tank Road-Wheel (radius = 1.55m, total width = 5.60m < 6.80m belt!)
    reset_scene()
    p = get_v2_palette()
    # Central forged axle barrel
    add_cylinder("WheelAxle", 0.42, 0.42, 5.85, (0, 0, 0), (0, math.pi / 2, 0), segments=16, mat=p["steel"])
    # Twin left/right road-wheel discs separated by center track-guide channel
    for wx in (-1.65, 1.65):
        # Rubber-shod outer steel tire rim (radius 1.55m, width 2.15m)
        add_cylinder(f"TireBand_{wx:.2f}", 1.55, 1.55, 2.10, (wx, 0, 0), (0, math.pi / 2, 0), segments=24, mat=p["rubber"], bevel=0.05)
        add_cylinder(f"SteelRim_{wx:.2f}", 1.36, 1.36, 2.18, (wx, 0, 0), (0, math.pi / 2, 0), segments=24, mat=p["steel"], bevel=0.04)
        add_cylinder(f"RecessedDish_{wx:.2f}", 1.08, 1.08, 1.72, (wx, 0, 0), (0, math.pi / 2, 0), segments=20, mat=p["dark_iron"])
        # 6 High-Contrast Radial Spokes + Bolted Rim Lugs so rotation is unmistakably visible!
        for s_i in range(6):
            ang = (s_i / 6.0) * math.tau
            sy = math.sin(ang) * 0.86
            sz = math.cos(ang) * 0.86
            spoke_mat = p["helm_yellow"] if (s_i == 0 or s_i == 3) else p["gunmetal"]
            add_box(
                f"RoadSpoke_{wx:.2f}_{s_i}", (2.26, 0.24, 0.88), (wx, sy * 0.65, sz * 0.65),
                (ang, 0, 0), mat=spoke_mat, bevel=0.02,
            )
            for side in (-1, 1):
                add_cylinder(
                    f"RimBolt_{wx:.2f}_{s_i}_{side}", 0.11, 0.11, 0.16,
                    (wx + side * 1.12, math.sin(ang) * 1.22, math.cos(ang) * 1.22),
                    (0, math.pi / 2, 0), segments=6, mat=p["brass"],
                )
    # Outer brass armored hubcaps with asymmetrical grease-bar so spinning jumps out visually
    add_cylinder("HubCapCore", 0.58, 0.64, 6.05, (0, 0, 0), (0, math.pi / 2, 0), segments=14, mat=p["brass"], bevel=0.04)
    add_box("HubSpinBar", (6.16, 0.22, 1.05), (0, 0, 0), mat=p["helm_yellow"], bevel=0.02)
    export_glb("crawler/track_bogie.glb")

    # B. Open-Spoked Toothed Drive / Idler Sprocket (radius = 1.95m, width = 5.80m)
    reset_scene()
    p = get_v2_palette()
    add_cylinder("SprocketAxle", 0.56, 0.56, 6.05, (0, 0, 0), (0, math.pi / 2, 0), segments=18, mat=p["dark_iron"])
    add_cylinder("PlanetaryHub", 0.88, 0.96, 6.25, (0, 0, 0), (0, math.pi / 2, 0), segments=16, mat=p["brass"], bevel=0.05)
    add_box("SprocketHubBar", (6.36, 0.28, 1.52), (0, 0, 0), mat=p["helm_yellow"], bevel=0.03)
    for sx in (-2.35, 2.35):
        add_torus(f"SprocketRim_{sx:.2f}", 1.72, 0.20, (sx, 0, 0), (0, math.pi / 2, 0), major_seg=24, minor_seg=8, mat=p["gunmetal"])
        # 5 heavy spokes connecting hub to outer toothed ring
        for sp in range(5):
            ang = (sp / 5.0) * math.tau
            spoke_mat = p["helm_yellow"] if sp == 0 else p["rust_plate"]
            add_box(f"SprocketSpoke_{sx:.2f}_{sp}", (0.32, 0.28, 3.30), (sx, 0, 0), (ang, 0, 0), mat=spoke_mat, bevel=0.02)
        # 14 radial steel drive teeth engaging the caterpillar track belt!
        for t in range(14):
            ang = (t / 14.0) * math.tau
            ty = math.sin(ang) * 1.96
            tz = math.cos(ang) * 1.96
            add_box(f"SprocketTooth_{sx:.2f}_{t}", (0.38, 0.34, 0.28), (sx, ty, tz), (ang, 0, 0), mat=p["steel"], bevel=0.02)
    export_glb("crawler/drive_sprocket.glb")
    print("  [GLB] crawler/track_bogie.glb & crawler/drive_sprocket.glb (1:1 Spoked Spinning Track Wheels!)")


def build_massive_rear_exhaust():
    """Colossal Horizontal/Angled Rear Stern Exhaust Turbine Pipe."""
    reset_scene()
    p = get_v2_palette()
    add_cylinder("SternFlange", 2.55, 2.75, 1.2, (0, 0.0, 0.6), (math.pi / 2, 0, 0), segments=16, mat=p["dark_iron"], bevel=0.10)
    tilt = -0.24
    add_cylinder("ExhaustBarrel", 1.72, 2.15, 8.8, (0, 1.15, 4.8), (math.pi / 2 + tilt, 0, 0), segments=18, mat=p["gunmetal"], bevel=0.08)
    add_cylinder("HeatShroud", 2.24, 2.38, 4.6, (0, 0.68, 2.9), (math.pi / 2 + tilt, 0, 0), segments=16, mat=p["rust_heavy"], bevel=0.06)
    for k, dist in enumerate((2.2, 5.2, 7.6, 8.9)):
        cy = math.sin(-tilt) * dist
        cz = math.cos(-tilt) * dist + 0.4
        rad = 2.25 - k * 0.14
        add_torus(f"ExhaustRing_{k}", rad, 0.16, (0, cy, cz), (math.pi / 2 + tilt, 0, 0), major_seg=18, minor_seg=8, mat=p["steel"])
    mouth_y = math.sin(-tilt) * 9.0
    mouth_z = math.cos(-tilt) * 9.0 + 0.4
    add_cylinder("NozzleLip", 1.92, 1.72, 0.95, (0, mouth_y, mouth_z), (math.pi / 2 + tilt, 0, 0), segments=16, mat=p["dark_iron"], bevel=0.06)
    add_cylinder("NozzleCoreDark", 1.48, 1.48, 1.02, (0, mouth_y + 0.04, mouth_z + 0.06), (math.pi / 2 + tilt, 0, 0), segments=16, mat=p["charred"])
    export_glb("crawler/massive_rear_exhaust.glb")


def build_boarding_ladder_and_lever():
    """15.8m Industrial Steel Boarding Ladder + Front Retract/Release Winch Lever."""
    reset_scene()
    p = get_v2_palette()
    ladder_h = 15.8
    for sx in (-0.88, 0.88):
        add_box(f"Stile_{sx:.2f}", (0.14, ladder_h, 0.24), (sx, ladder_h * 0.5, 0.0), mat=p["gunmetal"], bevel=0.02)
        add_box(f"StileTrim_{sx:.2f}", (0.06, ladder_h, 0.32), (sx + (0.08 if sx > 0 else -0.08), ladder_h * 0.5, 0.0), mat=p["rust_plate"])
    y = 0.35
    idx = 0
    while y <= 14.45:
        mat_r = p["helm_yellow"] if (idx % 4 == 0) else p["steel"]
        add_cylinder(f"Rung_{idx}", 0.042, 0.042, 1.72, (0.0, y, 0.04), (0, math.pi / 2, 0), segments=8, mat=mat_r)
        y += 0.42
        idx += 1
    for sx in (-0.88, 0.88):
        add_box(f"TopRailHoriz_{sx:.2f}", (0.12, 0.12, 1.25), (sx, 15.85, 0.58), mat=p["helm_yellow"], bevel=0.02)
        add_box(f"TopRailDown_{sx:.2f}", (0.12, 1.45, 0.12), (sx, 15.12, 1.15), mat=p["gunmetal"], bevel=0.02)
    export_glb("crawler/boarding_ladder.glb")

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


def build_engine_room_machinery():
    """Sea-of-Thieves Belly Engine Room Interactive Machinery Props."""
    reset_scene()
    p = get_v2_palette()
    add_box("EngineSump", (3.6, 0.95, 6.8), (0, 0.48, 0), mat=p["dark_iron"], bevel=0.08)
    add_box("EngineBlock", (2.8, 1.65, 6.0), (0, 1.65, 0), mat=p["gunmetal"], bevel=0.10)
    for side in (-1, 1):
        add_box(f"CylBank_{side}", (1.15, 1.45, 5.6), (side * 1.35, 2.35, 0), (0, 0, side * -0.42), mat=p["rust_heavy"], bevel=0.06)
        for ci in range(6):
            cz = -2.2 + ci * 0.88
            add_cylinder(f"Header_{side}_{ci}", 0.14, 0.16, 1.45, (side * 2.15, 2.65, cz), (0, 0, side * 0.95), segments=8, mat=p["copper"])
            add_cylinder(f"ValveCap_{side}_{ci}", 0.22, 0.24, 0.28, (side * 1.52, 3.05, cz), (0, 0, side * -0.42), segments=8, mat=p["brass"])
    add_box("Supercharger", (1.35, 0.85, 3.4), (0, 3.25, -0.4), mat=p["steel"], bevel=0.08)
    add_cylinder("Flywheel", 1.35, 1.35, 0.45, (0, 1.55, 3.45), (math.pi / 2, 0, 0), segments=18, mat=p["brass"], bevel=0.05)
    add_box("StatusGaugeBox", (0.75, 0.55, 0.35), (0, 2.35, -3.15), mat=p["dark_iron"], bevel=0.03)
    add_box("StatusGaugeGlow", (0.58, 0.34, 0.08), (0, 2.35, -3.34), mat=p["glow_amber"])
    export_glb("crawler/engine_v16.glb")

    reset_scene()
    p = get_v2_palette()
    add_box("ManifoldSkid", (4.6, 0.38, 3.8), (0, 0.19, 0), mat=p["dark_iron"], bevel=0.04)
    for sx in (-1.35, 1.35):
        add_cylinder(f"PressureTank_{sx:.1f}", 0.92, 0.92, 3.2, (sx, 1.95, -0.35), segments=16, mat=p["copper" if sx < 0 else "rust_plate"], bevel=0.10)
        add_torus(f"TankBand1_{sx:.1f}", 0.95, 0.07, (sx, 1.25, -0.35), major_seg=16, minor_seg=6, mat=p["steel"])
        add_torus(f"TankBand2_{sx:.1f}", 0.95, 0.07, (sx, 2.65, -0.35), major_seg=16, minor_seg=6, mat=p["steel"])
    add_cylinder("CrossPipe", 0.22, 0.22, 3.6, (0, 2.85, 0.85), (0, math.pi / 2, 0), segments=10, mat=p["brass"])
    for vx in (-0.85, 0.85):
        add_cylinder(f"ValveStem_{vx:.1f}", 0.08, 0.08, 0.45, (vx, 2.45, 1.15), (math.pi / 2, 0, 0), segments=8, mat=p["steel"])
        add_torus(f"ValveWheel_{vx:.1f}", 0.36, 0.055, (vx, 2.45, 1.40), (math.pi / 2, 0, 0), major_seg=14, minor_seg=6, mat=p["med_red"])
    add_box("PressureConsole", (1.25, 1.35, 0.65), (0, 1.05, 1.05), mat=p["gunmetal"], bevel=0.04)
    add_box("PressureDial", (0.92, 0.45, 0.08), (0, 1.35, 1.40), mat=p["glow_cyan"])
    export_glb("crawler/engine_manifold.glb")

    reset_scene()
    p = get_v2_palette()
    add_box("KeelFrame", (4.8, 0.35, 4.4), (0, 0.18, 0), mat=p["dark_iron"], bevel=0.04)
    for sx in (-2.1, 2.1):
        add_box(f"KeelRib_{sx:.1f}", (0.48, 3.4, 4.2), (sx, 1.85, 0), mat=p["gunmetal"], bevel=0.05)
    add_box("KeelCrossBeam", (4.6, 0.55, 0.62), (0, 3.45, 0), mat=p["helm_yellow"], bevel=0.04)
    add_box("PatchPlate", (3.6, 0.22, 3.4), (0, 0.36, 0), mat=p["rust_plate"], bevel=0.03)
    add_box("RepairToolbox", (1.35, 0.72, 0.78), (0, 0.74, -1.45), mat=p["med_red"], bevel=0.04)
    export_glb("crawler/keel_breach_frame.glb")


if __name__ == "__main__":
    print("=== Building CRAWL v2.1.0 Blender 4.0.2 Hero Assets ===")
    build_helm_cockpit()
    build_quarter_wall_node()
    build_blue_siege_cannon()
    build_spoked_tank_wheels_and_sprockets()
    build_massive_rear_exhaust()
    build_boarding_ladder_and_lever()
    build_engine_room_machinery()
    print("=== CRAWL v2.1.0 BLENDER ASSETS COMPLETE ===")
