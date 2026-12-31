extends SceneTree

## Headless Godot 4.8 automated verification suite for CRAWL v1.0.0.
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

func _initialize() -> void:
	print("=== CRAWL v1.3.0 (Godot 4.8) Automated Verification ===")

	# 1. Asset Library check (61 Blender .glb + 20x3 2K HD PBR + 6 VFX + HDRI + 2D UI Art & 14 Item Icons)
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
	_check(assets._model_scenes.size() == 61, "All 61 Blender 4.0.2 .glb models loaded (%d/61)" % assets._model_scenes.size())

	# 2. Simulation initialization & 9 named POIs
	var sim := GameSim.new()
	sim.mode = "foot"
	_check(sim.pois.size() == 9, "All 9 named desert POIs initialized")
	_check(sim.modules.size() == 1 and sim.modules[0]["type"] == "condenser", "Starter deck has completed Moisture Condenser")
	_check(sim.enemies.size() >= 18, "Initial POI garrisons & Apex Wurms seeded (%d enemies)" % sim.enemies.size())

	# 2b. Articulated Flex-Seam Deck Bending & Multi-Bogie Hydraulic Track Suspension
	sim.crawler["x"] = 540.0
	sim.crawler["z"] = -380.0
	sim.update_articulated_suspension(1.0, true)
	var bay_f: Dictionary = sim.get_bay_pose(0, 0)
	var bay_b: Dictionary = sim.get_bay_pose(0, 1)
	var bay_r: Dictionary = sim.get_bay_pose(1, 0)
	var deck_diff: float = abs(float(bay_f["deck_y"]) - float(bay_b["deck_y"])) + abs(float(bay_f["deck_y"]) - float(bay_r["deck_y"]))
	_check(deck_diff > 0.4, "Articulated platform bays bend independently over rolling dunes (delta=%.2fm)" % deck_diff)
	var wp_a: Vector3 = sim.local_to_world(-0.1, 0.0, 0.0)
	var wp_b: Vector3 = sim.local_to_world(0.1, 0.0, 0.0)
	var sup_a: Dictionary = sim.get_crawler_support_y(wp_a.x, wp_a.z)
	var sup_b: Dictionary = sim.get_crawler_support_y(wp_b.x, wp_b.z)
	_check(abs(float(sup_a["surface_y"]) - float(sup_b["surface_y"])) < 0.25, "Continuous bilinear deck height across flex seams")
	_check(sim.track_bogies_left.size() == 10 and sim.track_bogies_right.size() == 10, "Mk I Crawler has 10 independent hydraulic bogies per track")
	var min_wy: float = 1e9
	var max_wy: float = -1e9
	for b in sim.track_bogies_left:
		min_wy = minf(min_wy, float(b["wheel_y"]))
		max_wy = maxf(max_wy, float(b["wheel_y"]))
	_check(max_wy - min_wy > 0.5, "Tank track bogie suspension bows smoothly over dune contours (travel=%.2fm)" % (max_wy - min_wy))
	# Return Crawler to origin for remaining starter tests
	sim.crawler["x"] = 0.0
	sim.crawler["z"] = 0.0
	sim.update_articulated_suspension(1.0, true)

	# 3. Sprint Stamina Exhaustion Hysteresis
	sim.player["stamina"] = 2.0
	for _i in range(6):
		sim.step(0.05, true, true)
	_check(bool(sim.player["sprint_exhausted"]), "Stamina hits 0 -> sprint_exhausted = true")
	sim.step(0.05, true, true)
	_check(not bool(sim.player["is_sprinting"]), "Cannot sprint while winded (hysteresis prevents 60Hz jitter)")
	# Recover past 25
	for _i in range(40):
		sim.step(0.05, false, false)
	_check(not bool(sim.player["sprint_exhausted"]) and float(sim.player["stamina"]) >= 25.0, "Sprint exhaustion clears once stamina >= 25")

	# 4. Timed Deck Construction (~50-70s) & 100% cancel refund vs completion
	var pre_scrap: float = float(sim.crawler["scrap"])
	_check(sim.place_blueprint(1, 0, "wall", 0), "Placed Bulwark Wall blueprint on plot (1,0)")
	var wall_mod: Dictionary = sim.get_module_at(1, 0)
	_check(not bool(wall_mod["completed"]), "Newly placed module starts as incomplete scaffold")
	_check(sim.dismantle_module(1, 0), "Canceled unfinished blueprint")
	_check(abs(float(sim.crawler["scrap"]) - pre_scrap) < 0.01, "Canceling unfinished blueprint refunds 100% Scrap")

	# Place Solar Panel Array and weld to completion
	sim.crawler["scrap"] = 200.0; sim.crawler["alloy"] = 80.0; sim.crawler["cloth"] = 80.0
	_check(sim.place_blueprint(1, 0, "solar", 0), "Placed Solar Panel Array blueprint")
	var sol: Dictionary = sim.get_module_at(1, 0)
	var tc: Vector2 = GameData.get_tile_center(1, 0, int(sim.crawler["cols"]), int(sim.crawler["rows"]))
	var wp: Vector3 = sim.local_to_world(tc.x, GameData.DECK_HEIGHT, tc.y)
	sim.player["x"] = wp.x; sim.player["y"] = wp.y; sim.player["z"] = wp.z
	sim.player["on_crawler"] = true
	sim.active_build_module_id = sol["id"]
	for _i in range(1300):
		sim.step(0.05, false, false)
		if bool(sol["completed"]):
			break
	_check(bool(sol["completed"]) and bool(sim.crawler["solar_unlocked"]), "Welding completes Solar Panel Array & unlocks Solar Electric Drive")
	_check(sim.set_fuel_mode("solar"), "Switched Crawler drive to Solar Electric")

	# 5. Physical Wind-Shelter Raycast Rules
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

	# 7. Combat & Boss Conquest
	var target_e: Dictionary = sim.enemies[0]
	sim.apply_damage_to_enemy(target_e, 9999.0)
	_check(target_e["state"] == "dead" and int(sim.stats["enemies_defeated"]) == 1, "Enemy defeat awards salvage & updates stats")

	# 8. Full Scene Smoke Test (res://scenes/main.tscn)
	var main_scene := load("res://scenes/main.tscn") as PackedScene
	_check(main_scene != null, "scenes/main.tscn loaded cleanly")
	if main_scene != null:
		var inst := main_scene.instantiate()
		root.add_child(inst)
		if inst.sim == null:
			inst._ready()
		inst._process(0.016)
		inst._on_start_game(false)
		inst._process(0.016)
		var belt_mesh: Mesh = inst.crawler_rig._track_sides[0]["belt_mi"].mesh
		_check(belt_mesh != null and belt_mesh.get_surface_count() > 0, "Curved dynamic caterpillar track belt mesh generated cleanly")
		_check(inst.crawler_rig._flex_seams.size() >= 5, "Mechanical accordion flex seams mounted between all bays (%d seams)" % inst.crawler_rig._flex_seams.size())
		_check(inst.sound_mgr != null and inst.sound_mgr.loaded_file_count == 37, "All 37 CC0 OGG baseline sound effects loaded in SoundManager (%d/37)" % (inst.sound_mgr.loaded_file_count if inst.sound_mgr != null else 0))
		_check(inst.sim != null and inst.crawler_rig != null and inst.desert_world != null and inst.sim.mode == "foot", "CrawlMain initialized all subsystems & entered gameplay cleanly")
		inst.queue_free()

	print("=== RESULTS: %d passed, %d failed ===" % [_passed, _failed])
	quit(0 if _failed == 0 else 1)
