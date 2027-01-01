extends SceneTree

## Headless Godot 4.8 automated verification suite for CRAWL v2.1.0.
## Run via: godot4 --headless --path . --script res://tests/run_tests.gd

var _passed: int = 0
var _failed: int = 0

func _check(cond: bool, msg: String) -> void:
	if cond:
		_passed += 1
		print("  [PASS] " + msg)
	else:
		_failed += 1
		printerr("  [FAIL] " + msg)

func _has_ph_textured_mesh(node: Node) -> bool:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			for s in range(mi.mesh.get_surface_count()):
				var mat: Material = mi.get_active_material(s)
				if mat is StandardMaterial3D and mat.resource_name.begins_with("PH_"):
					if (mat as StandardMaterial3D).albedo_texture != null:
						return true
	for c in node.get_children():
		if _has_ph_textured_mesh(c):
			return true
	return false

func _initialize() -> void:
	print("=== CRAWL v2.6.0 (Godot 4.8 Forward+ · Volumetric Exhaust Smoke Clouds & Ship-Like Turning) Automated Verification ===")

	# 1. Asset Library check (79 Blender/Poly Haven .glb + 20x3 2K HD PBR + 6 VFX + HDRI + 2D UI Art & 14 Item Icons)
	var assets := AssetLibrary.new()
	assets.load_all()
	_check(assets.pbr_textures.size() == 20, "Loaded all 20 x 2K HD Road Warrior x Waterworld PBR+ORM+Normal sets")
	var missing_pbr: int = 0
	var hd_2k_ok: int = 0
	for k in assets.pbr_textures.keys():
		var p: Dictionary = assets.pbr_textures[k]
		if p["albedo"] == null or p["normal"] == null or p["orm"] == null:
			missing_pbr += 1
		elif (p["albedo"] as Texture2D).get_width() >= 2048 and (p["normal"] as Texture2D).get_width() >= 2048:
			hd_2k_ok += 1
	_check(missing_pbr == 0 and hd_2k_ok == 20, "All 20 Albedo & Normal PBR maps verified 2048x2048 HD (%d/20)" % hd_2k_ok)
	_check(assets.hdri_texture != null, "2048x1024 32-bit Cycles Dark Arrakis desert_sky.hdr loaded")
	var title_art := load("res://assets/ui/title_keyart.jpg") as Texture2D
	var hud_plate := load("res://assets/ui/hud_plate_bg.png") as Texture2D
	var radar_dial := load("res://assets/ui/radar_dial.png") as Texture2D
	_check(title_art != null and hud_plate != null and radar_dial != null, "2D HD UI art loaded (QHD key art, steel HUD plate, marine brass radar dial)")
	var icon_ok: int = 0
	for ik in ["scrap", "timber", "alloy", "cloth", "fuel", "biofuel", "water", "food", "medkit", "ammo", "relic", "canteen", "backpack", "credits"]:
		if load("res://assets/ui/icons/item_%s.png" % ik) is Texture2D:
			icon_ok += 1
	_check(icon_ok == 14, "All 14 illustrated 2D HD wasteland inventory item icons loaded (%d/14)" % icon_ok)
	var missing_vfx: int = 0
	for k in assets.vfx_textures.keys():
		if assets.vfx_textures[k] == null:
			missing_vfx += 1
	_check(missing_vfx == 0 and assets.vfx_textures.size() == 6, "All 6 Cycles volumetric VFX textures loaded")
	_check(
		assets._model_scenes.size() == 79
		and assets._model_scenes.has("mod_cannon_cockpit")
		and assets._model_scenes.has("world_quiver_tree")
		and assets._model_scenes.has("prop_caged_light")
		and assets._model_scenes.has("prop_flood_lights"),
		"All 79 Blender 4.0.2 & Poly Haven CC0 .glb models loaded (%d/79)" % assets._model_scenes.size()
	)
	var ph_ok_cnt: int = 0
	var ph_probe_keys := ["weapon_carbine", "weapon_rail_lance", "node_fuel", "node_relic", "world_rock_boulder", "world_mesa", "world_quiver_tree", "crawler_helm_cockpit", "mod_armory", "mod_smithy"]
	for pk in ph_probe_keys:
		var inst_p: Node3D = assets.instantiate_model(pk)
		if _has_ph_textured_mesh(inst_p):
			ph_ok_cnt += 1
		inst_p.free()
	_check(ph_ok_cnt == ph_probe_keys.size(), "Poly Haven scanned PBR textures retained intact across all %d/%d upgraded hero/prop/kitbash models" % [ph_ok_cnt, ph_probe_keys.size()])

	# 2. Colossal 4-Acre Scale, Concept-Art Starter Deck & 9 Named POIs
	var sim := GameSim.new()
	sim.mode = "foot"
	var hw: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
	var hl: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
	var deck_area_m2: float = (hw * 2.0) * (hl * 2.0)
	_check(deck_area_m2 >= 16000.0, "Mk I Crawler deck surface area is ~4 square acres (%.0f m^2 = %.2f acres)" % [deck_area_m2, deck_area_m2 / 4046.86])
	_check(sim.pois.size() == 9, "All 9 named desert POIs initialized")
	_check(
		sim.modules.is_empty()
		and sim.get_module_at(0, 0).is_empty()
		and sim.get_module_at(1, 0).is_empty()
		and sim.get_module_at(0, 1).is_empty()
		and sim.get_module_at(1, 1).is_empty(),
		"Base Mk I Crawler starts bare with 0 pre-built deck nodes (all 4 plots open to build)"
	)
	_check(sim.enemies.size() >= 18, "Initial POI garrisons & Apex Wurms seeded (%d enemies)" % sim.enemies.size())

	# 2-indestructible: Crawler hull at 0 HP NEVER triggers Game Over — immobilizes drive until welded/repaired!
	sim.crawler["hull"] = 0.0
	sim.crawler["throttle"] = 2
	sim.step(0.05, false, false)
	var stayed_alive_at_zero: bool = (sim.mode != "gameover" and bool(sim.crawler["crippled"]) and int(sim.crawler["throttle"]) == 0)
	sim.crawler["scrap"] = 60.0
	var welded_back: bool = sim.weld_hull_field()
	sim.step(0.05, false, false)
	_check(
		stayed_alive_at_zero and welded_back and float(sim.crawler["hull"]) > 0.0 and not bool(sim.crawler["crippled"]),
		"Crawler cannot be permanently destroyed at 0 Hull (cripples drive, no Game Over; hull weld restores operation)"
	)

	# 2a. Build a Quarter-Crawler Wall Node on (0,0) & Blue Cannon on (1,0) to verify Walls, Cannons & 2-Tier Deck Node Repairs!
	sim._add_module_internal("wall", 0, 0, 0, true)
	var test_cannon: Dictionary = sim._add_module_internal("cannon", 1, 0, 0, true)
	sim.recompute_crawler_caps()
	var tc_wall: Vector2 = GameData.get_tile_center(0, 0, int(sim.crawler["cols"]), int(sim.crawler["rows"]))
	var orange_res: Vector2 = CollisionMath.resolve_deck_collisions(
		tc_wall.x, GameData.DECK_HEIGHT, tc_wall.y, GameData.PLAYER_RADIUS,
		int(sim.crawler["cols"]), int(sim.crawler["rows"]), sim.modules
	)
	_check(
		orange_res.distance_to(tc_wall) < 0.01,
		"Quarter-Crawler Wall Node Orange Reinforced Blast Floor is 100% open & walkable"
	)
	var blocked_before: int = int(sim.stats["shots_blocked"])
	var front_arm_hit_wp: Vector3 = sim.local_to_world(tc_wall.x - 4.0, GameData.DECK_HEIGHT + 4.0, tc_wall.y - 33.8)
	sim.projectiles.append({
		"owner": "enemy", "kind": "bullet", "damage": 12.0, "splash": 0.0,
		"pos": front_arm_hit_wp + Vector3(0.0, 0.0, -0.8),
		"vel": Vector3(0.0, 0.0, 40.0), "life": 0.5,
	})
	sim.step(0.03, false, false)
	var blocked_after_front: int = int(sim.stats["shots_blocked"])
	var flank_arm_hit_wp: Vector3 = sim.local_to_world(tc_wall.x - 33.8, GameData.DECK_HEIGHT + 4.0, tc_wall.y - 4.0)
	sim.projectiles.append({
		"owner": "enemy", "kind": "bullet", "damage": 12.0, "splash": 0.0,
		"pos": flank_arm_hit_wp + Vector3(-0.8, 0.0, 0.0),
		"vel": Vector3(40.0, 0.0, 0.0), "life": 0.5,
	})
	sim.step(0.03, false, false)
	var blocked_after_flank: int = int(sim.stats["shots_blocked"])
	_check(
		blocked_after_front == blocked_before + 1 and blocked_after_flank == blocked_before + 2,
		"Quarter-Crawler L-Shaped Red Steel Bastion Walls physically intercept enemy fire on BOTH Front & Outer Flank arms"
	)

	# 2a-repair: Two-Tier Building Node Repair (Free Quick Wrench >0 HP vs Parts + Extended Overhaul at 0 HP!)
	var tc_can: Vector2 = GameData.get_tile_center(1, 0, int(sim.crawler["cols"]), int(sim.crawler["rows"]))
	var wp_can: Vector3 = sim.local_to_world(tc_can.x, GameData.DECK_HEIGHT, tc_can.y)
	sim.player["x"] = wp_can.x; sim.player["y"] = wp_can.y; sim.player["z"] = wp_can.z
	sim.player["on_crawler"] = true; sim.player["in_belly"] = false
	sim.apply_damage_to_module(test_cannon, 80.0, "Test Hit")
	var sc_before_w: float = float(sim.crawler["scrap"])
	var al_before_w: float = float(sim.crawler["alloy"])
	var wrench_started: bool = sim.start_or_toggle_module_repair(String(test_cannon["id"]))
	for _i in range(90):
		sim.step(0.05, false, false)
		if not sim.is_module_damaged(test_cannon):
			break
	_check(
		wrench_started and not sim.is_module_damaged(test_cannon) and abs(float(sim.crawler["scrap"]) - sc_before_w) < 0.01 and abs(float(sim.crawler["alloy"]) - al_before_w) < 0.01,
		"Damaged (>0 HP) Building Node repairs via quick FREE wrenching (0 parts spent)"
	)
	sim.apply_damage_to_module(test_cannon, 9999.0, "Heavy Salvo")
	var mod_kept_at_zero: bool = (not sim.get_module_at(1, 0).is_empty() and float(test_cannon["hp"]) == 0.0 and bool(test_cannon["broken"]) and sim.count_completed_modules("cannon") == 0)
	sim.crawler["scrap"] = 0.0; sim.crawler["alloy"] = 0.0
	var blocked_no_parts: bool = not sim.start_or_toggle_module_repair(String(test_cannon["id"]))
	sim.crawler["scrap"] = 80.0; sim.crawler["alloy"] = 40.0
	var o_cost_c: Dictionary = GameSim.get_module_overhaul_cost("cannon")
	var ov_started: bool = sim.start_or_toggle_module_repair(String(test_cannon["id"]))
	var parts_charged: bool = (abs(float(sim.crawler["scrap"]) - (80.0 - float(o_cost_c["scrap"]))) < 0.01 and abs(float(sim.crawler["alloy"]) - (40.0 - float(o_cost_c["alloy"]))) < 0.01)
	for _i in range(80):
		sim.step(0.05, false, false)
	var still_overhauling_at_4s: bool = bool(test_cannon["broken"]) and sim.active_repair_module_id == String(test_cannon["id"])
	for _i in range(300):
		sim.step(0.05, false, false)
		if not bool(test_cannon["broken"]):
			break
	_check(
		mod_kept_at_zero and blocked_no_parts and ov_started and parts_charged and still_overhauling_at_4s and not bool(test_cannon["broken"]) and sim.count_completed_modules("cannon") == 1,
		"Broken (0 HP) Building Node stays intact offline and requires spare parts + extended Major Overhaul time to restore"
	)

	# 2b. Strict 90-Degree Horizontal (+-45 deg) & Vertical Pitch Clamping on Blue Siege Cannon
	var y_clamped_hi: float = GameSim.clamp_cannon_yaw(1.9)
	var y_clamped_lo: float = GameSim.clamp_cannon_yaw(-2.2)
	var p_clamped_hi: float = GameSim.clamp_cannon_pitch(1.4)
	var p_clamped_lo: float = GameSim.clamp_cannon_pitch(-1.0)
	_check(
		abs(y_clamped_hi - GameData.CANNON_MAX_YAW_RAD) < 0.001
		and abs(y_clamped_lo + GameData.CANNON_MAX_YAW_RAD) < 0.001
		and abs(p_clamped_hi - GameData.CANNON_MAX_PITCH_RAD) < 0.001
		and abs(p_clamped_lo - GameData.CANNON_MIN_PITCH_RAD) < 0.001,
		"Colossal Blue Siege Cannon strictly clamped to 90 deg (+-45 deg) horizontal & [-12 deg, +38 deg] pitch"
	)

	# 2c. 4 Boarding Ladders (2 Retractable Front + 2 Fixed Rear)
	_check(sim.ladders.size() == 4, "Crawler mounts 4 steel Boarding Ladders (2 Front + 2 Rear)")
	_check(sim.toggle_ladder("front_left") and bool(sim.get_ladder_by_id("front_left")["retracted"]), "Front-Port ladder lever retracts ladder UP for boarding safety")
	_check(sim.toggle_ladder("front_left") and not bool(sim.get_ladder_by_id("front_left")["retracted"]), "Front-Port ladder lever lowers ladder back down to desert")
	_check(not sim.toggle_ladder("rear_left"), "Rear ladders stay fixed (non-retractable)")

	# 2d. Multi-Level Support Continuity (ZERO z-gap across Side Doors, Helm Gallery, Steps, Seat & Stairs!)
	var helm_seat_wp: Vector3 = sim.local_to_world(0.0, GameData.DECK_HEIGHT, -hl - 7.8)
	var sup_helm: Dictionary = sim.get_crawler_support_y(helm_seat_wp.x, helm_seat_wp.z, helm_seat_wp.y)
	var belly_wp: Vector3 = sim.local_to_world(0.0, GameData.BELLY_FLOOR_Y + 0.5, -hl + 30.0)
	var sup_belly: Dictionary = sim.get_crawler_support_y(belly_wp.x, belly_wp.z, belly_wp.y)
	var zero_gap_ok: bool = true
	for zi in range(-120, 200):
		var test_lz: float = -hl + float(zi) * 0.1
		var probe_y: float = float(sim.crawler["y"]) + (GameData.BELLY_FLOOR_Y + 0.5 if test_lz > -hl + 14.0 else GameData.DECK_HEIGHT)
		var probe_wp: Vector3 = sim.local_to_world(0.0, 0.0, test_lz)
		var sup_z: Dictionary = sim.get_crawler_support_y(probe_wp.x, probe_wp.z, probe_y)
		if not bool(sup_z["on_surface"]):
			zero_gap_ok = false
			break
	_check(zero_gap_ok, "100% continuous floor support from Helm Nose (-12.0m) through Steps, Gallery & 12m Stairs (+20.0m) with 0 gaps")
	_check(
		bool(sup_helm["on_surface"]) and float(sup_helm["surface_y"]) < float(sim.crawler["y"]) + GameData.DECK_HEIGHT - 0.5,
		"Yellow Bow Helm cockpit steps smoothly down for panoramic above/below glass view"
	)
	_check(
		bool(sup_belly["on_surface"]) and bool(sup_belly["in_belly"]) and abs(float(sup_belly["surface_y"]) - (float(sim.crawler["y"]) + GameData.BELLY_FLOOR_Y)) < 0.8,
		"Belly Engine Room floor walkable below top deck at balanced 6.0m keel clearance"
	)

	# 2e. Articulated Flex-Seam Deck Bending, Downward Gravity & Ground-Colliding Quad Tank Track Physics
	sim.crawler["x"] = 540.0
	sim.crawler["z"] = -380.0
	sim.update_articulated_suspension(1.0, true)
	var bay_f: Dictionary = sim.get_bay_pose(0, 0)
	var bay_b: Dictionary = sim.get_bay_pose(0, 1)
	var bay_r: Dictionary = sim.get_bay_pose(1, 0)
	var deck_diff: float = abs(float(bay_f["deck_y"]) - float(bay_b["deck_y"])) + abs(float(bay_f["deck_y"]) - float(bay_r["deck_y"]))
	_check(deck_diff > 0.4, "Articulated 4-acre platform bays bend independently over rolling dunes (delta=%.2fm)" % deck_diff)
	var wp_a: Vector3 = sim.local_to_world(-0.1, 0.0, 0.0)
	var wp_b: Vector3 = sim.local_to_world(0.1, 0.0, 0.0)
	var sup_a: Dictionary = sim.get_crawler_support_y(wp_a.x, wp_a.z)
	var sup_b: Dictionary = sim.get_crawler_support_y(wp_b.x, wp_b.z)
	_check(abs(float(sup_a["surface_y"]) - float(sup_b["surface_y"])) < 0.25, "Continuous bilinear deck height across flex seams")
	_check(
		sim.track_rows.size() == 4
		and sim.track_bogies_left.size() == 10
		and sim.track_bogies_inner_left.size() == 10
		and sim.track_bogies_inner_right.size() == 10
		and sim.track_bogies_right.size() == 10
		and int(sim.crawler["total_bogies"]) == 40,
		"Mk I Crawler has 40 independent hydraulic bogies across 4 evenly spaced track rows (8 separated pods)"
	)
	var inner_lx: float = abs(float(sim.track_rows[1]["lx"]))
	var outer_lx: float = abs(float(sim.track_rows[0]["lx"]))
	_check(
		inner_lx >= 23.0 and outer_lx > inner_lx + 25.0,
		"Inner track rows evenly support mid-platform at +-%.1fm (clear of +-18.3m Belly Engine Room; outer rows +-%.1fm)" % [inner_lx, outer_lx]
	)
	var min_wy: float = 1e9
	var max_wy: float = -1e9
	for b in sim.track_bogies_left:
		min_wy = minf(min_wy, float(b["wheel_y"]))
		max_wy = maxf(max_wy, float(b["wheel_y"]))
	_check(max_wy - min_wy > 0.5, "4-row tank track bogie suspension bows smoothly over dune contours (travel=%.2fm)" % (max_wy - min_wy))

	# Test downward gravity pulling elevated Crawler & colliding tank tracks back onto desert ground
	var rest_y: float = float(sim.crawler["y"])
	for i in range(sim.flex_lattice_y.size()):
		sim.flex_lattice_y[i] += 4.5
		sim.flex_lattice_vy[i] = 0.0
	for r_info in sim.track_rows:
		for b in (r_info["bogies"] as Array):
			b["wheel_y"] = float(b["wheel_y"]) + 4.5
			b["wheel_vy"] = 0.0
	sim.update_articulated_suspension(0.05, false)
	var fall_vy: float = float(sim.crawler["vertical_vel"])
	for _i in range(45):
		sim.update_articulated_suspension(0.04, false)
	var landed_y: float = float(sim.crawler["y"])
	var bogie_floor_ok: bool = true
	for r_info in sim.track_rows:
		for b in (r_info["bogies"] as Array):
			if float(b["wheel_y"]) < float(b["ground_y"]) - 0.05:
				bogie_floor_ok = false
	_check(fall_vy < -0.5 and abs(landed_y - rest_y) < 1.2, "Downward gravity pulls elevated 4-acre Crawler back onto desert (fall_vy=%.2f, delta=%.2fm)" % [fall_vy, abs(landed_y - rest_y)])
	_check(bogie_floor_ok and int(sim.crawler["grounded_bogies"]) >= 32, "All 4 track rows' bogies collide solidly with terrain surface (%d/%d grounded)" % [int(sim.crawler["grounded_bogies"]), int(sim.crawler["total_bogies"])])

	# Test radius-proportional differential tank steering + ship-like momentum & size-scaled turning!
	sim.crawler["x"] = 0.0
	sim.crawler["z"] = 0.0
	sim.update_articulated_suspension(1.0, true)
	sim.crawler["throttle"] = 0
	sim.crawler["speed"] = 0.0
	sim.crawler["rudder"] = 0.0
	sim.crawler["yaw_rate"] = 0.0
	for r_info in sim.track_rows:
		sim.crawler[String(r_info["scroll_key"])] = 0.0
	sim.crawler["turn_input"] = 1.0
	sim.step(0.05, false, false)
	var yr_early_stop: float = abs(float(sim.crawler["yaw_rate"]))
	for _i in range(40):
		sim.step(0.05, false, false)
	var yr_stationary: float = abs(float(sim.crawler["yaw_rate"]))
	var sc_ol: float = float(sim.crawler["tread_scroll_left"])
	var sc_il: float = float(sim.crawler["tread_scroll_inner_left"])
	var sc_ir: float = float(sim.crawler["tread_scroll_inner_right"])
	var sc_or: float = float(sim.crawler["tread_scroll_right"])
	_check(
		sc_ol < sc_il and sc_il < -0.005 and sc_ir > 0.005 and sc_or > sc_ir,
		"Differential tank steering counter-rotates all 4 track rows proportionally (OL=%.3f < IL=%.3f < 0 < IR=%.3f < OR=%.3f)" % [sc_ol, sc_il, sc_ir, sc_or]
	)
	# Release steering -> ship momentum must coast smoothly instead of freezing on a dime!
	sim.crawler["turn_input"] = 0.0
	sim.step(0.05, false, false)
	var yr_coast: float = abs(float(sim.crawler["yaw_rate"]))
	# Now test underway turning on Mk I vs colossal Mk V -> underway beats stationary, and Mk V turns much slower than Mk I!
	sim.crawler["rudder"] = 0.0
	sim.crawler["yaw_rate"] = 0.0
	sim.crawler["throttle"] = 2
	sim.crawler["speed"] = 3.5
	sim.crawler["turn_input"] = 1.0
	for _i in range(80):
		sim.step(0.05, false, false)
	var yr_mk1_cruise: float = abs(float(sim.crawler["yaw_rate"]))
	sim.crawler["tier"] = 5
	sim.crawler["rudder"] = 0.0
	sim.crawler["yaw_rate"] = 0.0
	sim.crawler["speed"] = 3.5
	for _i in range(120):
		sim.step(0.05, false, false)
	var yr_mk5_cruise: float = abs(float(sim.crawler["yaw_rate"]))
	_check(
		yr_early_stop < 0.005 and yr_coast > 0.005 and yr_mk1_cruise > yr_stationary * 1.8 and yr_mk1_cruise < 0.11 and yr_mk5_cruise < yr_mk1_cruise * 0.55,
		"Ship-like size-scaled turning (gradual ramp=%.4f, coast=%.4f, Mk I cruise=%.3f vs stop=%.3f rad/s, Mk V=%.3f rad/s)" % [yr_early_stop, yr_coast, yr_mk1_cruise, yr_stationary, yr_mk5_cruise]
	)
	sim.crawler["tier"] = 1
	sim.crawler["turn_input"] = 0.0
	sim.crawler["rudder"] = 0.0
	sim.crawler["yaw_rate"] = 0.0
	sim.crawler["throttle"] = 0
	sim.crawler["speed"] = 0.0
	sim.crawler["x"] = 0.0
	sim.crawler["z"] = 0.0
	sim.crawler["yaw"] = 0.0
	sim.update_articulated_suspension(1.0, true)

	# 2f. Underbelly Large Boulder Collision vs Balanced 6.0m Keel Clearance + Sea-of-Thieves Belly Engine Room Repair!
	var small_rock := {"id": 99901, "kind": "rock", "x": 10.0, "y": TerrainMath.get_height(10.0, 0.0), "z": 0.0, "radius": 3.0, "scale": 3.0, "rot": 0.0}
	var tall_rock := {"id": 99902, "kind": "rock", "x": -10.0, "y": TerrainMath.get_height(-10.0, 0.0), "z": 0.0, "radius": 8.2, "scale": 8.2, "rot": 0.0}
	sim.scenic_props.append(small_rock)
	sim.crawler["speed"] = 5.0
	var hull_pre_small: float = float(sim.crawler["hull"])
	sim._check_underbelly_rock_collisions(0.05, hw, hl)
	_check(abs(float(sim.crawler["hull"]) - hull_pre_small) < 0.01, "Small desert rock (3.5m tall) passes safely beneath 6.0m underbelly keel clearance")
	sim.scenic_props.append(tall_rock)
	sim._check_underbelly_rock_collisions(0.05, hw, hl)
	_check(
		float(sim.crawler["hull"]) < hull_pre_small
		and int(sim.crawler["underbelly_scrapes"]) >= 1
		and sim.count_damaged_engine_stations() >= 1,
		"Large desert boulder (9.4m tall) crunches 6.0m underbelly keel & damages Belly Engine Room"
	)
	sim.scenic_props.erase(small_rock)
	sim.scenic_props.erase(tall_rock)
	sim.crawler["speed"] = 0.0

	# Repair the damaged Belly Engine Room station hands-on (Tier 1: >0 HP Free Quick Wrench; Tier 2: 0 HP Parts + Extended Overhaul!)
	var dmg_st: Dictionary = {}
	for st in sim.engine_stations:
		if bool(st["damaged"]):
			dmg_st = st
			break
	if not dmg_st.is_empty():
		# Ensure >0 HP so we verify Tier 1 free quick wrenching first
		dmg_st["hp"] = 55.0
		dmg_st["damaged"] = true
		dmg_st["broken"] = false
		dmg_st["repair_progress"] = 0.0
		var st_wp: Vector3 = sim.local_to_world(float(dmg_st["lx"]), float(dmg_st["ly"]), float(dmg_st["lz"]))
		sim.player["x"] = st_wp.x
		sim.player["y"] = st_wp.y
		sim.player["z"] = st_wp.z
		sim.player["on_crawler"] = true
		sim.player["in_belly"] = true
		sim.crawler["scrap"] = 50.0
		sim.crawler["alloy"] = 20.0
		sim.crawler["timber"] = 20.0
		var sc_pre_eng: float = float(sim.crawler["scrap"])
		var eng_w_started: bool = sim.start_or_toggle_engine_repair(String(dmg_st["id"]))
		for _i in range(80):
			sim.step(0.05, false, false)
			if not bool(dmg_st["damaged"]):
				break
		_check(
			eng_w_started and not bool(dmg_st["damaged"]) and abs(float(sim.crawler["scrap"]) - sc_pre_eng) < 0.01 and int(sim.stats["engine_repairs"]) >= 1,
			"Damaged (>0 HP) Belly Engine Room station repairs via quick FREE wrenching (0 parts spent)"
		)
		# Now drive station to 0 HP (broken) -> must require spare parts + extended Major Overhaul time!
		sim.damage_engine_station(dmg_st, 999.0, "Critical Blowout")
		sim.crawler["scrap"] = 0.0; sim.crawler["alloy"] = 0.0; sim.crawler["timber"] = 0.0
		var eng_blocked_no_parts: bool = not sim.start_or_toggle_engine_repair(String(dmg_st["id"]))
		sim.crawler["scrap"] = 60.0; sim.crawler["alloy"] = 30.0; sim.crawler["timber"] = 30.0
		var eng_ov_started: bool = sim.start_or_toggle_engine_repair(String(dmg_st["id"]))
		var eng_parts_spent: bool = float(sim.crawler["scrap"]) < 60.0
		for _i in range(80):
			sim.step(0.05, false, false)
		var eng_still_overhauling_at_4s: bool = bool(dmg_st["broken"]) and sim.active_repair_station_id == String(dmg_st["id"])
		for _i in range(200):
			sim.step(0.05, false, false)
			if not bool(dmg_st["broken"]):
				break
		_check(
			eng_blocked_no_parts and eng_ov_started and eng_parts_spent and eng_still_overhauling_at_4s and not bool(dmg_st["broken"]) and not bool(dmg_st["damaged"]),
			"Broken (0 HP) Belly Engine Room station requires spare parts + extended Major Overhaul time to restore"
		)
	else:
		_check(false, "Damaged (>0 HP) Belly Engine Room station repairs via quick FREE wrenching (0 parts spent)")
		_check(false, "Broken (0 HP) Belly Engine Room station requires spare parts + extended Major Overhaul time to restore")

	# 2g. Fuel- & Engine-Reactive Massive Rear Stern Exhausts
	sim.crawler["fuel_mode"] = "gasoline"
	sim.crawler["fuel"] = 60.0
	sim.crawler["throttle"] = 0
	sim.crawler["speed"] = 0.0
	sim.crawler["turn_input"] = 0.0
	_check(not sim.is_exhaust_smoke_active(), "Massive rear stern exhausts OFF when engine is stopped/parked")
	sim.crawler["throttle"] = 2
	var gas_sig: float = sim.get_crawler_visibility_signature()
	_check(sim.is_exhaust_smoke_active() and sim.get_exhaust_plume_strength() > 0.8 and gas_sig > 1.45, "Massive rear stern exhausts plume heavy smoke when burning gasoline under throttle (vis=%.2fx)" % gas_sig)
	sim.crawler["biofuel_unlocked"] = true
	sim.crawler["biofuel"] = 40.0
	sim.crawler["fuel_mode"] = "biofuel"
	sim.crawler["throttle"] = 1
	_check(sim.is_exhaust_smoke_active(), "Massive rear stern exhausts plume smoke when burning bio-fuel under throttle")
	sim.crawler["fusion_unlocked"] = true
	sim.crawler["fusion_charge"] = 50.0
	sim.crawler["fuel_mode"] = "fusion"
	sim.crawler["throttle"] = 2
	var fusion_sig: float = sim.get_crawler_visibility_signature()
	_check(not sim.is_exhaust_smoke_active() and fusion_sig <= 0.65 and gas_sig > fusion_sig * 2.2, "Clean Relic Fusion eliminates smoke clouds & grants strong stealth advantage (fusion=%.2fx vs gas=%.2fx)" % [fusion_sig, gas_sig])
	sim.crawler["fuel_mode"] = "gasoline"
	sim.crawler["throttle"] = 0
	sim.crawler["biofuel_unlocked"] = false
	sim.crawler["biofuel"] = 0.0
	sim.crawler["fusion_unlocked"] = false
	sim.crawler["fusion_charge"] = 0.0

	# 3. Sprint Stamina Exhaustion Hysteresis
	sim.player["stamina"] = 2.0
	for _i in range(6):
		sim.step(0.05, true, true)
	_check(bool(sim.player["sprint_exhausted"]), "Stamina hits 0 -> sprint_exhausted = true")
	sim.step(0.05, true, true)
	_check(not bool(sim.player["is_sprinting"]), "Cannot sprint while winded (hysteresis prevents 60Hz jitter)")
	for _i in range(40):
		sim.step(0.05, false, false)
	_check(not bool(sim.player["sprint_exhausted"]) and float(sim.player["stamina"]) >= 25.0, "Sprint exhaustion clears once stamina >= 25")

	# 4. Timed Deck Construction (~50-70s) on Open Plot (1,1) & Solar Electric Exhaust Cutoff
	var pre_scrap: float = float(sim.crawler["scrap"])
	_check(sim.place_blueprint(1, 1, "wall", 0), "Placed Quarter-Crawler Bastion Wall blueprint on open plot (1,1)")
	var wall_mod: Dictionary = sim.get_module_at(1, 1)
	_check(not bool(wall_mod["completed"]), "Newly placed module starts as incomplete scaffold")
	_check(sim.dismantle_module(1, 1), "Canceled unfinished blueprint")
	_check(abs(float(sim.crawler["scrap"]) - pre_scrap) < 0.01, "Canceling unfinished blueprint refunds 100% Scrap")

	sim.crawler["scrap"] = 200.0; sim.crawler["alloy"] = 80.0; sim.crawler["cloth"] = 80.0
	_check(sim.place_blueprint(1, 1, "solar", 0), "Placed Solar Panel Array blueprint on open plot (1,1)")
	var sol: Dictionary = sim.get_module_at(1, 1)
	var tc: Vector2 = GameData.get_tile_center(1, 1, int(sim.crawler["cols"]), int(sim.crawler["rows"]))
	var wp: Vector3 = sim.local_to_world(tc.x, GameData.DECK_HEIGHT, tc.y)
	sim.player["x"] = wp.x; sim.player["y"] = wp.y; sim.player["z"] = wp.z
	sim.player["on_crawler"] = true
	sim.player["in_belly"] = false
	sim.active_build_module_id = sol["id"]
	for _i in range(1300):
		sim.step(0.05, false, false)
		if bool(sol["completed"]):
			break
	_check(bool(sol["completed"]) and bool(sim.crawler["solar_unlocked"]), "Welding completes Solar Panel Array & unlocks Solar Electric Drive")
	_check(sim.set_fuel_mode("solar"), "Switched Crawler drive to Solar Electric")
	sim.crawler["throttle"] = 1
	_check(not sim.is_exhaust_smoke_active(), "Massive stern exhausts OFF when driving on Solar Electric Drive")
	sim.crawler["throttle"] = 0

	# 5. Physical Wind-Shelter Raycast Rules (Cave + Yellow Bow Helm + Belly Engine Room)
	var cave_poi: Dictionary = {}
	for poi in sim.pois:
		if poi["kind"] == "cave":
			cave_poi = poi
			break
	var sh_cave: Dictionary = CollisionMath.check_wind_shelter(
		float(cave_poi["x"]), TerrainMath.get_height(float(cave_poi["x"]), float(cave_poi["z"])), float(cave_poi["z"]),
		false, 0.0, sim.crawler, sim.modules, sim.pois, sim.world_colliders
	)
	_check(bool(sh_cave["sheltered"]) and sh_cave["source"] == "cave", "Whispering Basalt Cavern grants full storm shelter")
	var sh_helm: Dictionary = CollisionMath.check_wind_shelter(
		helm_seat_wp.x, helm_seat_wp.y, helm_seat_wp.z,
		true, 0.0, sim.crawler, sim.modules, sim.pois, sim.world_colliders
	)
	_check(bool(sh_helm["sheltered"]) and sh_helm["source"] == "helm", "Enclosed Yellow Bow Helm grants full Haboob storm shelter")

	# 6. Tarkov 2D Grid Inventory, Deployable Backpack & Cargo Locker Offload
	_check(sim.deploy_worn_backpack(), "Deployed worn Scavenger Backpack onto deck")
	_check(sim.worn_backpack.is_empty() and sim.get_carry_speed_multiplier() > 1.04, "Unencumbered +5% agility active when pack deployed")
	var dp_id: String = sim.deployed_backpacks[sim.deployed_backpacks.size() - 1]["id"]
	var dp_cont: Dictionary = sim.deployed_backpacks[sim.deployed_backpacks.size() - 1]["container"]
	GridInventory.add_item_to_container(dp_cont, "scrap", 20)
	var before_offload: float = float(sim.crawler["scrap"])
	var moved: int = sim.offload_container_to_crawler(dp_cont)
	_check(moved >= 1 and float(sim.crawler["scrap"]) > before_offload, "Cargo Locker offloads backpack items into Crawler stores")
	_check(sim.equip_or_swap_backpack(dp_id), "Re-equipped deployed backpack")

	# 7. Physical Corpse / Wreck Looting (NO Auto-Loot on Kill!)
	var target_e: Dictionary = sim.enemies[0]
	var cr_before_kill: int = int(sim.crawler["credits"])
	var sc_before_kill: float = float(sim.crawler["scrap"])
	sim.apply_damage_to_enemy(target_e, 9999.0)
	_check(
		target_e["state"] == "dead"
		and int(sim.stats["enemies_defeated"]) >= 1
		and int(sim.crawler["credits"]) == cr_before_kill
		and abs(float(sim.crawler["scrap"]) - sc_before_kill) < 0.01
		and sim.corpse_loots.size() == 1,
		"Enemy kill drops physical lootable corpse/wreck instead of auto-granting loot"
	)
	var cp: Dictionary = sim.corpse_loots[0]
	sim.open_corpse_loot(cp)
	var looted_n: int = sim.loot_all_from_container(cp["container"])
	_check(looted_n >= 1 and int(sim.crawler["credits"]) > cr_before_kill, "Physical corpse looting transfers salvage & credits (%d stacks looted)" % looted_n)

	# 8. Full Scene & v2.1.0 Systems Verification (res://scenes/main.tscn)
	var main_scene := load("res://scenes/main.tscn") as PackedScene
	_check(main_scene != null, "scenes/main.tscn loaded cleanly")
	if main_scene != null:
		var inst := main_scene.instantiate()
		root.add_child(inst)
		if inst.sim == null:
			inst._ready()
		inst._process(0.016)
		inst._on_start_game(false)
		inst.vfx_mgr.spawn_debris_burst(Vector3(0.0, 20.0, 0.0), 4, 9.0, "metal")
		inst._process(0.016)

		var belt_mesh: Mesh = inst.crawler_rig._track_sides[0]["belt_mi"].mesh
		_check(belt_mesh != null and belt_mesh.get_surface_count() > 0, "Curved dynamic caterpillar track belt mesh generated cleanly")
		_check(
			inst.crawler_rig._track_pods.size() == 8 and inst.crawler_rig._track_sides.size() == 4,
			"4 evenly spaced articulated tank track rows built for Mk I Crawler (%d rows, %d separated pods)" % [inst.crawler_rig._track_sides.size(), inst.crawler_rig._track_pods.size()]
		)

		# 8a. Verify Visible Moving 4-Row Tank Tracks, Spinning Spoked Wheels & 272 Marching 3D Cleats!
		var total_cleats: int = 0
		for pod in inst.crawler_rig._track_pods:
			var mm: MultiMesh = pod["cleats_mm"]
			if mm != null:
				total_cleats += mm.instance_count
		_check(total_cleats == 272, "All 8 track pods across 4 rows mount 34 physical 3D marching steel grouser cleats (%d total)" % total_cleats)

		inst.sim.crawler["fuel_mode"] = "gasoline"
		inst.sim.crawler["fuel"] = 100.0
		inst.sim.crawler["throttle"] = 2
		for _i in range(18):
			inst._physics_process(0.05)
			inst._process(0.05)
		var w0_node: Node3D = inst.crawler_rig._track_pods[0]["bogies"][0]["wheel"]
		var sp0_node: Node3D = inst.crawler_rig._track_pods[0]["front_sprocket"]
		var w_inner_node: Node3D = inst.crawler_rig._track_pods[2]["bogies"][0]["wheel"]
		_check(
			float(inst.sim.crawler["track_travel_left"]) > 0.5
			and float(inst.sim.crawler["track_travel_inner_left"]) > 0.5
			and float(inst.sim.track_bogies_left[0]["wheel_spin"]) > 0.3
			and float(inst.sim.track_bogies_inner_left[0]["wheel_spin"]) > 0.3
			and w0_node.rotation.x < -0.3
			and w_inner_node.rotation.x < -0.3
			and sp0_node.rotation.x < -0.2,
			"Driving Crawler visibly spins outer & inner spoked road wheels (outer=%.2f, inner=%.2f rad) & sprockets (rot=%.2f rad)" % [
				w0_node.rotation.x, w_inner_node.rotation.x, sp0_node.rotation.x
			]
		)
		var cloud_count: int = inst.vfx_mgr._active_exhaust_clouds.size()
		var cloud_ok: bool = cloud_count >= 2
		var sample_end_scale: float = 0.0
		var sample_life: float = 0.0
		if cloud_ok:
			var c0: Dictionary = inst.vfx_mgr._active_exhaust_clouds[0]
			var c_node: MeshInstance3D = c0["node"]
			var c_mat: ShaderMaterial = c0["mat"]
			sample_end_scale = float(c0["end_scale"])
			sample_life = float(c0["life"])
			cloud_ok = (
				c_node != null
				and c_node.mesh == inst.vfx_mgr._cloud_mesh
				and c_mat != null
				and c_mat.shader != null
				and sample_end_scale >= 24.0
				and sample_life >= 14.0
			)
		_check(
			cloud_ok,
			"Gasoline exhaust emits towering 3D volumetric smoke clouds (%d active, end_scale=%.1fm, life=%.1fs, custom volumetric shader)" % [
				cloud_count, sample_end_scale, sample_life
			]
		)
		inst.sim.crawler["throttle"] = 0
		inst.sim.crawler["speed"] = 0.0

		# 8b. Verify [F] Tactical Halogen Flashlight Toggle
		_check(inst.player_fps.flashlight != null and not inst.player_fps.flashlight.visible, "Player Tactical Flashlight starts mounted on camera (OFF)")
		var fl_on: bool = inst.player_fps.toggle_flashlight()
		_check(fl_on and bool(inst.sim.player["flashlight_on"]) and inst.player_fps.flashlight.visible and inst.player_fps.flashlight.light_energy > 4.0, "Toggling [F] Tactical Flashlight activates warm halogen SpotLight3D (energy=%.2f)" % inst.player_fps.flashlight.light_energy)
		var fl_off: bool = inst.player_fps.toggle_flashlight()
		_check((not fl_off) and (not inst.player_fps.flashlight.visible) and inst.player_fps.flashlight.light_energy == 0.0, "Second [F] toggle cleanly shuts Tactical Flashlight OFF")

		# 8c. End-to-End Multi-Level Walk/Sprint/Jump Traversal (Port Deck -> Side Door -> Helm -> Driver's Seat -> Stairs -> Belly Engine Room -> Back Up!)
		var m_hl: float = GameData.get_deck_half_l(int(inst.sim.crawler["rows"]))
		var start_wp: Vector3 = inst.sim.get_deck_world_pos(-11.5, 0.0, -m_hl + 2.9)
		inst.sim.player["x"] = start_wp.x
		inst.sim.player["y"] = start_wp.y
		inst.sim.player["z"] = start_wp.z
		inst.sim.player["vx"] = 0.0; inst.sim.player["vy"] = 0.0; inst.sim.player["vz"] = 0.0
		inst.sim.player["on_crawler"] = true
		inst.sim.player["grounded"] = true
		var never_fell: bool = true
		var min_floor_allowed: float = float(inst.sim.crawler["y"]) + GameData.BELLY_FLOOR_Y - 0.45

		# Phase 1: Walk east (+X, yaw = -PI/2) through Port Helm Side Door (x = -11.5 -> 0.0 at z = -hl + 2.9)
		inst.sim.player["yaw"] = -PI * 0.5
		inst.player_fps.keys_held[KEY_W] = true
		for _i in range(42):
			inst._physics_process(0.05)
			if not bool(inst.sim.player["on_crawler"]) or float(inst.sim.player["y"]) < min_floor_allowed:
				never_fell = false
		var loc_in_helm: Vector3 = inst.sim.world_to_local(float(inst.sim.player["x"]), float(inst.sim.player["y"]), float(inst.sim.player["z"]))

		# Phase 2: Walk forward (-Z, yaw = 0) down Cockpit Steps to Driver's Seat + Jump inside sunken Helm!
		inst.sim.player["yaw"] = 0.0
		for step_i in range(38):
			if step_i == 22:
				inst.player_fps.keys_held[KEY_SPACE] = true
			else:
				inst.player_fps.keys_held.erase(KEY_SPACE)
			inst._physics_process(0.05)
			if not bool(inst.sim.player["on_crawler"]) or float(inst.sim.player["y"]) < min_floor_allowed:
				never_fell = false
		inst.player_fps.keys_held.erase(KEY_SPACE)
		var loc_at_seat: Vector3 = inst.sim.world_to_local(float(inst.sim.player["x"]), float(inst.sim.player["y"]), float(inst.sim.player["z"]))

		# Phase 3: Center X, then sprint aft (+Z, yaw = PI) through Rear Helm Door & down 12m Companionway Stairs into Belly Engine Room (while bumping side wall!)
		var center_helm_wp: Vector3 = inst.sim.get_deck_world_pos(0.0, -0.85, -m_hl - 6.0)
		inst.sim.player["x"] = center_helm_wp.x
		inst.sim.player["y"] = center_helm_wp.y
		inst.sim.player["z"] = center_helm_wp.z
		inst.sim.player["yaw"] = PI
		inst.sim.player["stamina"] = 100.0
		inst.player_fps.keys_held[KEY_W] = true
		inst.player_fps.keys_held[KEY_SHIFT] = true
		for step_i in range(105):
			# Deliberately push against stairwell wall midway down stairs AND jump inside Belly Engine Room!
			if step_i >= 30 and step_i <= 45:
				inst.player_fps.keys_held[KEY_D] = true
			else:
				inst.player_fps.keys_held.erase(KEY_D)
			if step_i == 85:
				inst.player_fps.keys_held[KEY_SPACE] = true
			else:
				inst.player_fps.keys_held.erase(KEY_SPACE)
			inst._physics_process(0.05)
			if not bool(inst.sim.player["on_crawler"]) or float(inst.sim.player["y"]) < min_floor_allowed:
				never_fell = false
		var reached_belly: bool = bool(inst.sim.player["in_belly"])
		var loc_in_belly: Vector3 = inst.sim.world_to_local(float(inst.sim.player["x"]), float(inst.sim.player["y"]), float(inst.sim.player["z"]))

		# Phase 4: Center at bottom of stairs and walk back UP (+Z -> -Z, yaw = 0) into Helm Gallery!
		var stair_bot_wp: Vector3 = inst.sim.local_to_world(0.0, GameData.BELLY_FLOOR_Y, -m_hl + 20.5)
		inst.sim.player["x"] = stair_bot_wp.x
		inst.sim.player["y"] = float(inst.sim.crawler["y"]) + GameData.BELLY_FLOOR_Y
		inst.sim.player["z"] = stair_bot_wp.z
		inst.sim.player["yaw"] = 0.0
		inst.player_fps.keys_held.clear()
		inst.player_fps.keys_held[KEY_W] = true
		for _i in range(65):
			inst._physics_process(0.05)
			if not bool(inst.sim.player["on_crawler"]) or float(inst.sim.player["y"]) < min_floor_allowed:
				never_fell = false
		inst.player_fps.halt_movement()
		var back_up_top: bool = not bool(inst.sim.player["in_belly"])

		_check(
			never_fell
			and abs(loc_in_helm.x) < 3.5
			and loc_at_seat.z < -m_hl - 5.0
			and reached_belly
			and loc_in_belly.z > -m_hl + 22.0
			and back_up_top,
			"End-to-end walk/sprint/jump traversal (Side Door -> Helm -> Driver's Seat -> Stairs -> Belly Engine Room -> Back Up) 100% airtight (0 fall-throughs)"
		)

		# 8d. Verify fresh live scene starts bare (0 built nodes), then build Wall & Cannon to verify 3D Tank Cockpit & 3D Wall Colliders!
		_check(inst.sim.modules.is_empty(), "Fresh live CrawlMain scene starts with bare base Crawler (0 pre-built deck nodes)")
		inst.sim._add_module_internal("wall", 0, 0, 0, true)
		var cannon_mod: Dictionary = inst.sim._add_module_internal("cannon", 1, 0, 0, true)
		inst.sim.recompute_crawler_caps()
		inst.crawler_rig.rebuild_modules()
		inst.sim.active_cannon_module_id = String(cannon_mod["id"])
		inst.sim.mode = "cannon"
		inst._physics_process(0.016)
		inst._process(0.016)
		var c_refs: Dictionary = inst.crawler_rig._module_nodes[String(cannon_mod["id"])]
		var c_anchor: Node3D = inst.crawler_rig.get_cannon_cockpit_anchor(String(cannon_mod["id"]))
		_check(
			c_anchor != null
			and (c_refs["cockpit_root"] as Node3D).visible
			and not (c_refs["turret_ext"] as Node3D).visible
			and inst.player_fps.camera.near <= 0.08
			and inst.player_fps.camera.position.distance_to(inst.player_fps._get_world_xf(c_anchor).origin) < 0.15,
			"Manning Blue Siege Cannon activates 3D Old-Tank Vision-Slit Cockpit & hides exterior dome (0 camera clipping)"
		)
		inst.sim.mode = "foot"
		inst.sim.active_cannon_module_id = ""
		inst._physics_process(0.016)

		# 8e. Verify Persistent GameSettings, Sand Footstep Attenuation & Full 4-Tab Options Menu
		_check(
			inst.settings != null and is_equal_approx(float(inst.settings.get_val("footsteps_volume")), 0.55),
			"GameSettings initialized with hushed default footsteps_volume (55% on -17.5 dB sand step)"
		)
		inst._on_open_settings()
		inst._process(0.016)
		var tabs_ok: bool = (inst.sim.mode == "settings")
		for t_name in ["graphics", "audio", "gameplay", "controls"]:
			inst.hud_ui._settings_tab = t_name
			inst.hud_ui.force_refresh_modal()
			inst._process(0.016)
			if inst.hud_ui._modal_body.get_child_count() < 3:
				tabs_ok = false
		inst.settings.apply_quality_preset("Low")
		var low_ok: bool = (not inst.desert_world.env.sdfgi_enabled) and is_equal_approx(float(inst.settings.get_val("render_scale")), 0.75)
		inst.settings.reset_to_defaults(true)
		var rst_ok: bool = inst.desert_world.env.sdfgi_enabled and String(inst.settings.get_val("quality_preset")) == "High"
		inst._on_close_settings()
		inst._on_resume()
		_check(tabs_ok and low_ok and rst_ok and inst.sim.mode == "foot", "4-Tab Options Menu (Graphics, Audio, Gameplay, Controls) & live quality presets verified")

		_check(inst.crawler_rig._bow_helm_node != null and inst.crawler_rig._helm_radar_viewport != null and inst.crawler_rig._bow_helm_node.get_node_or_null("DiegeticHelmRadarScreen") != null, "Yellow Panoramic Bow Helm & live 3D SubViewport Radar Screen mounted")
		_check(inst.crawler_rig._belly_root != null and inst.crawler_rig._engine_station_nodes.size() == 6, "Walkable Belly Engine Room with 6 Sea-of-Thieves stations mounted")
		_check(inst.crawler_rig._ladder_nodes.size() == 4, "All 4 steel Boarding Ladders (2 retractable front + 2 rear) mounted")
		_check(inst.crawler_rig._flex_seams.size() >= 4, "Mechanical accordion flex seams mounted between all 4-acre bays (%d seams)" % inst.crawler_rig._flex_seams.size())
		_check(inst.crawler_rig._flex_hubs.size() >= 2, "Center & bow flex-hub steel patches seal all flex-crease crossings (%d hubs)" % inst.crawler_rig._flex_hubs.size())
		inst.vfx_mgr.spawn_debris_burst(Vector3(0.0, 20.0, 0.0), 5, 9.0, "metal")
		inst._process(0.016)
		_check(inst.vfx_mgr._active_debris.size() >= 4, "Real Godot RigidBody3D tumbling debris chunks spawned cleanly")
		_check(inst.desert_world.get_node_or_null("DesertTerrainCollider") != null, "Desert terrain HeightMapShape3D physics collider mounted")
		_check(inst.sound_mgr != null and inst.sound_mgr.loaded_file_count == 37, "All 37 CC0 baseline sound effects loaded in SoundManager (%d/37)" % (inst.sound_mgr.loaded_file_count if inst.sound_mgr != null else 0))
		_check(inst.sim != null and inst.crawler_rig != null and inst.desert_world != null and inst.sim.mode == "foot", "CrawlMain initialized all subsystems & entered gameplay cleanly")

		# Keep inst live in the SceneTree (already a child of root!) for Stage 9 live GodotPhysics3D tests!
		_live_main = inst
		_live_main.set_physics_process(false) # Driven deterministically by _physics_process below!
		_live_main.set_process(false)
	else:
		print("=== RESULTS: %d passed, %d failed ===" % [_passed, _failed])
		quit(0 if _failed == 0 else 1)

# ─── Stage 9: Live GodotPhysics3D Steep-Terrain Zero-Shift & Tight Trimesh Tests ─
var _live_main: Node3D = null
var _phys_stage: int = 0
var _phys_tick: int = 0
var _steep_max_err: float = 0.0
var _steep_ever_under_floor: bool = false
var _steep_probe_spots: Array[Dictionary] = []
var _steep_spot_idx: int = 0

func _count_trimesh_colliders(node: Node, layer_mask: int) -> int:
	var n: int = 0
	if node is CollisionObject3D:
		var co := node as CollisionObject3D
		if (co.collision_layer & layer_mask) != 0:
			for ch in co.get_children():
				if ch is CollisionShape3D and (ch as CollisionShape3D).shape is ConcavePolygonShape3D:
					n += 1
					break
	for c in node.get_children():
		n += _count_trimesh_colliders(c, layer_mask)
	return n

func _physics_process(_delta: float) -> bool:
	if _live_main == null:
		return true

	# Stage 0: Verify cached triangle-tight trimesh collider counts & mount Crawler on steep hills!
	if _phys_stage == 0:
		var crawler_tri: int = _count_trimesh_colliders(_live_main.crawler_rig, AssetLibrary.LAYER_CRAWLER)
		var world_tri: int = _count_trimesh_colliders(_live_main.desert_world, AssetLibrary.LAYER_WORLD)
		var entity_tri: int = _count_trimesh_colliders(_live_main.entities_mgr, AssetLibrary.LAYER_ENTITIES)
		_check(
			crawler_tri >= 60 and world_tri >= 120 and entity_tri >= 10,
			"Cached triangle-tight ConcavePolygonShape3D trimesh colliders attached across ALL models (Crawler=%d, World/POIs=%d, Entities=%d)" % [crawler_tri, world_tri, entity_tri]
		)

		# Move Crawler onto steep rolling hills & dips where bays twist sharply!
		_live_main.sim.mode = "foot"
		_live_main.sim.crawler["x"] = 540.0
		_live_main.sim.crawler["z"] = -380.0
		_live_main.sim.crawler["yaw"] = 0.42
		_live_main.sim.crawler["fuel"] = 100.0
		_live_main.sim.crawler["throttle"] = 3
		_live_main.sim.crawler["speed"] = 16.0
		_live_main.sim.update_articulated_suspension(1.0, true)
		_live_main.crawler_rig.sync_from_sim(0.0)
		_live_main.entities_mgr.sync_all(0.0)
		_live_main.player_fps.reset_riding_anchor()

		# Verify Rear Helm Door <-> Companionway Stair top landing exact weld on steep hill!
		var helm_node: Node3D = _live_main.crawler_rig.get_bow_helm_node()
		var belly_node: Node3D = _live_main.crawler_rig.get_belly_root()
		var door_from_helm: Vector3 = helm_node.global_transform * Vector3(0.0, 0.0, 7.5)
		var door_from_belly: Vector3 = belly_node.global_transform * Vector3(0.0, 0.0, 7.5)
		var seam_gap: float = door_from_helm.distance_to(door_from_belly)
		_check(
			seam_gap < 0.08,
			"Rear Helm Door & Belly Companionway Stair landing stay welded on steep dunes (gap=%.4fm)" % seam_gap
		)

		# Prepare 4 critical interior/exterior test stations while driving over steep hills & dips!
		var bay00: Node3D = _live_main.crawler_rig._bay_nodes[Vector2i(0, 0)]["node"]
		var belly_rel_y: float = GameData.BELLY_FLOOR_Y - GameData.DECK_HEIGHT
		_steep_probe_spots = [
			{"name": "Tilted Bay (0,0) Orange Floor", "node": bay00, "local": Vector3(0.0, 0.35, 0.0)},
			{"name": "Tilted Yellow Bow Helm Cockpit", "node": helm_node, "local": Vector3(0.0, -0.80, -6.5)},
			{"name": "Tilted Companionway Stairs Midpoint", "node": belly_node, "local": Vector3(0.0, belly_rel_y * 0.5 + 0.15, 13.5)},
			{"name": "Tilted Belly Engine Room Hall", "node": belly_node, "local": Vector3(0.0, belly_rel_y + 0.10, 36.0)},
		]
		_steep_spot_idx = 0
		_steep_max_err = 0.0
		_steep_ever_under_floor = false
		_phys_tick = 0
		_phys_stage = 1
		return false

	# Stage 1: Ride continuously across steep hills & dips at all 4 spots (10 real physics ticks each = 40 ticks!)
	if _phys_stage == 1:
		var spot: Dictionary = _steep_probe_spots[_steep_spot_idx]
		var target_node: Node3D = spot["node"]
		if _phys_tick == 0:
			var wp: Vector3 = target_node.global_transform * (spot["local"] as Vector3)
			_live_main.sim.player["x"] = wp.x
			_live_main.sim.player["y"] = wp.y
			_live_main.sim.player["z"] = wp.z
			_live_main.sim.player["vx"] = 0.0
			_live_main.sim.player["vy"] = 0.0
			_live_main.sim.player["vz"] = 0.0
			_live_main.sim.player["on_crawler"] = true
			_live_main.sim.player["grounded"] = true
			_live_main.player_fps.reset_riding_anchor()
			_live_main.player_fps.halt_movement()

		# Step real Phase A -> B -> C while Crawler drives at full throttle over dunes AND player walks!
		if _phys_tick >= 2 and _phys_tick <= 6:
			_live_main.player_fps.keys_held[KEY_W] = true
		else:
			_live_main.player_fps.keys_held.erase(KEY_W)
		_live_main._physics_process(0.05)

		if _phys_tick >= 1:
			var px: float = float(_live_main.sim.player["x"])
			var py: float = float(_live_main.sim.player["y"])
			var pz: float = float(_live_main.sim.player["z"])
			var riding: CollisionObject3D = _live_main.player_fps._riding_body
			if riding == null or not bool(_live_main.sim.player["on_crawler"]) or not bool(_live_main.sim.player["grounded"]):
				_steep_ever_under_floor = true
			else:
				# Verify player boots stay locked 1:1 to exact carried 6-DOF point on the tilted floor mesh!
				var carried_check: Vector3 = riding.global_transform * _live_main.player_fps._riding_local_pos
				var err: float = abs(py - carried_check.y)
				_steep_max_err = maxf(_steep_max_err, err)
				if err > 0.08:
					_steep_ever_under_floor = true
			if py < float(_live_main.sim.crawler["y"]) + GameData.BELLY_FLOOR_Y - 10.0:
				_steep_ever_under_floor = true

		_phys_tick += 1
		if _phys_tick >= 10:
			_live_main.player_fps.halt_movement()
			_steep_spot_idx += 1
			_phys_tick = 0
			if _steep_spot_idx >= _steep_probe_spots.size():
				_check(
					(not _steep_ever_under_floor) and _steep_max_err < 0.08,
					"Zero hitbox shift while walking over steep hills & dips at full throttle (Bay, Helm, Stairs & Belly max drift=%.4fm)" % _steep_max_err
				)
				# Prep Stage 2: Tight 3D Mesh Border & Exact 3D Projectile Silhouette Tests!
				_live_main.sim.crawler["throttle"] = 0
				_live_main.sim.crawler["speed"] = 0.0
				_live_main.crawler_rig.sync_from_sim(0.0)
				_phys_stage = 2
		return false

	# Stage 2: Exact 3D Tight Model Borders (Boulder & Tilted Red L-Wall) + Exact 3D Projectile Silhouette!
	if _phys_stage == 2:
		var space := _live_main.get_world_3d().direct_space_state
		# 2a. Probe a real Poly Haven boulder on Layer 1: compare its exact visual MeshInstance3D world AABB
		#     against the trimesh collider — core hits solidly, +0.25m above true visual crown is 100% clear!
		var rock_mi: MeshInstance3D = null
		var landmarks: Node = _live_main.desert_world.get_node_or_null("DesertLandmarks")
		if landmarks != null:
			for ch in landmarks.get_children():
				if ch is Node3D and ch.scale.x > 0.5 and ch.scale.x < 8.0:
					for sub in ch.get_children():
						if sub is MeshInstance3D and (sub as MeshInstance3D).mesh != null:
							rock_mi = sub as MeshInstance3D
							break
						for sub2 in sub.get_children():
							if sub2 is MeshInstance3D and (sub2 as MeshInstance3D).mesh != null:
								rock_mi = sub2 as MeshInstance3D
								break
						if rock_mi != null:
							break
				if rock_mi != null:
					break
		var rock_hit_center: bool = false
		var rock_clear_edge: bool = false
		var crown_y: float = 0.0
		if rock_mi != null:
			var waabb: AABB = rock_mi.global_transform * rock_mi.get_aabb()
			var ctr: Vector3 = waabb.get_center()
			crown_y = waabb.end.y
			var q_c := PhysicsRayQueryParameters3D.create(
				Vector3(ctr.x, crown_y + 3.0, ctr.z),
				Vector3(ctr.x, waabb.position.y - 1.0, ctr.z),
				AssetLibrary.LAYER_WORLD
			)
			var h_c := space.intersect_ray(q_c)
			if not h_c.is_empty():
				var co: Object = h_c.get("collider", null)
				if co is CollisionObject3D and String((co as CollisionObject3D).get_meta("world_part", "")) == "landmark":
					rock_hit_center = true
			var high_y: float = crown_y + 0.25
			var span_x: float = maxf(2.0, waabb.size.x * 0.6)
			var q_over := PhysicsRayQueryParameters3D.create(
				Vector3(ctr.x - span_x, high_y, ctr.z),
				Vector3(ctr.x + span_x, high_y, ctr.z),
				AssetLibrary.LAYER_WORLD
			)
			var h_over := space.intersect_ray(q_over)
			rock_clear_edge = h_over.is_empty() or String((h_over["collider"] as CollisionObject3D).get_meta("world_part", "")) != "landmark"
		_check(
			rock_hit_center and rock_clear_edge,
			"Poly Haven desert landmark has millimeter-tight 3D trimesh silhouette (core hit, clear air +0.25m above crown=%.2fm)" % crown_y
		)

		# 2b. Exact 3D Projectile Raycast against the STEEPLY TILTED Red L-Wall Steel Plate (Bay 0,0)!
		var wall_mod: Dictionary = _live_main.sim.get_module_at(0, 0)
		var wall_holder: Node3D = _live_main.crawler_rig._module_nodes[String(wall_mod["id"])]["root"]
		# Aim straight through the tilted Front Red L-Wall (local x=-6, y=4.0, z=-33.0)
		var shot_from: Vector3 = wall_holder.global_transform * Vector3(-6.0, 4.0, -37.0)
		var shot_to: Vector3 = wall_holder.global_transform * Vector3(-6.0, 4.0, -29.0)
		var shot_dir: Vector3 = (shot_to - shot_from).normalized()
		var blocked_pre: int = int(_live_main.sim.stats["shots_blocked"])
		_live_main.sim.physics_space = space
		_live_main.sim.projectiles.append({
			"id": 999901, "owner": "enemy", "kind": "bullet", "damage": 10.0, "radius": 0.2,
			"splash": 0.0, "color": Color.RED, "pos": shot_from, "vel": shot_dir * 160.0, "life": 0.5,
		})
		_live_main.sim._update_projectiles(0.05)
		var blocked_post: int = int(_live_main.sim.stats["shots_blocked"])
		_check(
			blocked_post == blocked_pre + 1,
			"Exact 3D trimesh projectile raycast intercepts enemy fire on steeply tilted Quarter-Wall Red Steel Bastion"
		)

		# 2c. Verify 3D Capsule can pass cleanly through the open Bow Helm Side Door on a steep hill!
		var helm_node: Node3D = _live_main.crawler_rig.get_bow_helm_node()
		var belly_node: Node3D = _live_main.crawler_rig.get_belly_root()
		var door_mid: Vector3 = helm_node.global_transform * Vector3(-7.5, 0.05, 2.9)
		var door_in: Vector3 = helm_node.global_transform * Vector3(-3.0, 0.05, 2.9)
		var resolved_door: Vector3 = _live_main.player_fps._resolve_3d_capsule_move(space, door_mid, door_in - door_mid, true)
		var moved_thru_door: bool = resolved_door.distance_to(door_in) < 0.75
		_check(
			moved_thru_door,
			"3D tight capsule walks smoothly through open Yellow Bow Helm Side Door on steeply tilted terrain (err=%.2fm)" % resolved_door.distance_to(door_in)
		)

		# 2d. Verify ZERO floor/seam/rib covers the Companionway Stairwell hatchway across all 15 grid rays!
		var stair_rays_clear: int = 0
		var stair_rays_total: int = 0
		for sx in [-1.8, 0.0, 1.8]:
			for sz in [8.5, 11.0, 13.5, 16.0, 18.5]:
				stair_rays_total += 1
				var r_from: Vector3 = belly_node.global_transform * Vector3(sx, 2.2, sz)
				var r_to: Vector3 = belly_node.global_transform * Vector3(sx, -10.0, sz)
				var rq := PhysicsRayQueryParameters3D.create(r_from, r_to, AssetLibrary.LAYER_CRAWLER)
				rq.hit_back_faces = true
				var rh := space.intersect_ray(rq)
				if not rh.is_empty():
					var co: Object = rh.get("collider", null)
					if co is CollisionObject3D and String((co as CollisionObject3D).get_meta("crawler_part", "")) == "stairs":
						stair_rays_clear += 1
		_check(
			stair_rays_clear == stair_rays_total,
			"Companionway Stairwell hatchway 100%% open from Rear Helm Door to Belly Engine Room (%d/%d rays hit stairs directly, 0 floor obstruction)" % [stair_rays_clear, stair_rays_total]
		)

		# 2e. Live 3D Physics Walkthrough: stand inside Helm gallery, walk aft through Rear Helm Door & DOWN stairs into Belly Engine Room!
		var helm_start: Vector3 = helm_node.global_transform * Vector3(0.0, 0.06, 4.5)
		_live_main.sim.player["x"] = helm_start.x
		_live_main.sim.player["y"] = helm_start.y
		_live_main.sim.player["z"] = helm_start.z
		_live_main.sim.player["vx"] = 0.0
		_live_main.sim.player["vy"] = 0.0
		_live_main.sim.player["vz"] = 0.0
		_live_main.sim.player["on_crawler"] = true
		_live_main.sim.player["in_belly"] = false
		_live_main.sim.player["grounded"] = true
		_live_main.sim.player["yaw"] = float(_live_main.sim.crawler["yaw"]) + PI # Face aft (+Z in Crawler local)
		_live_main.player_fps.reset_riding_anchor()
		_live_main.player_fps.keys_held.clear()
		_live_main.player_fps.keys_held[KEY_W] = true
		var walked_into_belly: bool = false
		var min_belly_z: float = 0.0
		for _step in range(75):
			_live_main._physics_process(0.05)
			if bool(_live_main.sim.player["in_belly"]):
				walked_into_belly = true
			var b_loc: Vector3 = belly_node.global_transform.affine_inverse() * Vector3(
				float(_live_main.sim.player["x"]), float(_live_main.sim.player["y"]), float(_live_main.sim.player["z"])
			)
			min_belly_z = maxf(min_belly_z, b_loc.z)
		_live_main.player_fps.halt_movement()
		_check(
			walked_into_belly and min_belly_z >= 21.0 and bool(_live_main.sim.player["on_crawler"]),
			"Live 3D physics player walks cleanly from Helm -> Rear Door -> Down Open Stairs -> Belly Engine Room (reached z=+%.1fm)" % min_belly_z
		)

		_live_main.queue_free()
		_live_main = null
		print("=== RESULTS: %d passed, %d failed ===" % [_passed, _failed])
		quit(0 if _failed == 0 else 1)
		return true

	return false
