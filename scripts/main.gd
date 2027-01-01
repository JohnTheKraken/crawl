extends Node3D

## Root orchestrator for CRAWL v2.1.0 (Blender 4.0.2 + Godot 4.8 Forward+).
## Wires GameSettings, AssetLibrary, GameSim, DesertWorld, CrawlerRig, EntitiesManager, VfxManager,
## PlayerFPS, SoundManager, and HudUI with v2.1.0 Tactical Flashlight [F], 4-Tab Options Menu,
## Airtight Multi-Level Helm/Stairs/Belly Traversal, Old-Tank Cannon Cockpit, and Visible Moving Tracks.

var settings: GameSettings
var assets: AssetLibrary
var sim: GameSim
var desert_world: DesertWorld
var crawler_rig: CrawlerRig
var entities_mgr: EntitiesManager
var vfx_mgr: VfxManager
var player_fps: PlayerFPS
var sound_mgr: SoundManager
var hud_ui: HudUI

var _settings_return_mode: String = "paused"

func _ready() -> void:
	if sim != null:
		return
	settings = GameSettings.new()

	assets = AssetLibrary.new()
	assets.load_all()

	sim = GameSim.new()

	desert_world = DesertWorld.new()
	desert_world.name = "DesertWorld"
	add_child(desert_world)
	desert_world.setup(assets, sim, settings)

	crawler_rig = CrawlerRig.new()
	crawler_rig.name = "CrawlerRig"
	add_child(crawler_rig)
	crawler_rig.setup(assets, sim)

	entities_mgr = EntitiesManager.new()
	entities_mgr.name = "EntitiesManager"
	add_child(entities_mgr)
	entities_mgr.setup(assets, sim)

	vfx_mgr = VfxManager.new()
	vfx_mgr.name = "VfxManager"
	add_child(vfx_mgr)
	vfx_mgr.setup(assets)

	player_fps = PlayerFPS.new()
	player_fps.name = "PlayerFPS"
	add_child(player_fps)
	player_fps.setup(sim, assets, settings, crawler_rig)

	sound_mgr = SoundManager.new()
	sound_mgr.name = "SoundManager"
	add_child(sound_mgr)
	sound_mgr.setup(settings)
	sim.audio_event.connect(sound_mgr.handle_sim_event)

	hud_ui = HudUI.new()
	hud_ui.name = "HudUI"
	add_child(hud_ui)
	hud_ui.setup(sim, player_fps, settings, sound_mgr)

	settings.settings_changed.connect(_on_settings_changed)

	hud_ui.request_start_game.connect(_on_start_game)
	hud_ui.request_resume.connect(_on_resume)
	hud_ui.request_new_expedition.connect(_on_new_expedition)
	hud_ui.request_close_modal.connect(_close_modal_to_foot)
	hud_ui.request_open_settings.connect(_on_open_settings)
	hud_ui.request_close_settings.connect(_on_close_settings)
	hud_ui.request_toggle_mute.connect(func(): sound_mgr.toggle_mute())
	hud_ui.request_save_game.connect(func(): sim.save_to_disk())
	hud_ui.request_quit_game.connect(func(): get_tree().quit())

	crawler_rig.sync_from_sim(0.0)
	player_fps.sync_camera_and_viewmodel(0.0)
	entities_mgr.sync_all(0.0)
	desert_world.update_atmosphere(Vector3(0.0, GameData.DECK_HEIGHT, 0.0))

func _on_settings_changed() -> void:
	if desert_world != null:
		desert_world.apply_graphics_settings()
	if sound_mgr != null:
		sound_mgr.apply_settings()
	if player_fps != null:
		player_fps.apply_settings()

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		if player_fps != null:
			player_fps.halt_movement()

func _on_start_game(load_save: bool) -> void:
	if load_save:
		sim.load_from_disk()
		crawler_rig.rebuild_chassis()
		crawler_rig.rebuild_modules()
		crawler_rig.sync_from_sim(0.0)
		entities_mgr.rebuild_all()
		player_fps.reset_riding_anchor()
	sim.mode = "foot"
	player_fps.set_pointer_lock(true)
	sound_mgr.play_sfx("horn", -5.0, 0.02)

func _on_resume() -> void:
	sim.mode = "foot"
	player_fps.set_pointer_lock(true)

func _on_new_expedition() -> void:
	sim.reset_world()
	sim.mode = "foot"
	crawler_rig.rebuild_chassis()
	crawler_rig.rebuild_modules()
	crawler_rig.sync_from_sim(0.0)
	entities_mgr.rebuild_all()
	player_fps.reset_riding_anchor()
	player_fps.halt_movement()
	player_fps.set_pointer_lock(true)
	sound_mgr.play_sfx("horn", -5.0, 0.02)

func _on_open_settings() -> void:
	_settings_return_mode = "title" if sim.mode == "title" else "paused"
	_open_modal("settings")

func _on_close_settings() -> void:
	if _settings_return_mode == "title":
		sim.mode = "title"
		player_fps.set_pointer_lock(false)
		hud_ui.force_refresh_modal()
	else:
		_open_modal("paused")

func _open_modal(target_mode: String) -> void:
	sim.mode = target_mode
	sim.crawler["turn_input"] = 0.0
	player_fps.set_pointer_lock(false)
	hud_ui.force_refresh_modal()

func _close_modal_to_foot() -> void:
	sim.mode = "foot"
	sim.active_cache_node_id = ""
	sim.active_corpse_id = ""
	sim.cargo_locker_open = false
	hud_ui.held_item_id = ""
	hud_ui.held_src_id = ""
	player_fps.set_pointer_lock(true)

func _suggest_corner_wall_rotation(plot: Vector2i) -> void:
	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	if plot.x == 0 and plot.y == 0:
		sim.selected_rotation = 0
	elif plot.x == 0 and plot.y == rows - 1:
		sim.selected_rotation = 1
	elif plot.x == cols - 1 and plot.y == rows - 1:
		sim.selected_rotation = 2
	elif plot.x == cols - 1 and plot.y == 0:
		sim.selected_rotation = 3

func _input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		player_fps.handle_mouse_motion((event as InputEventMouseMotion).relative)
		return

	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed and (sim.mode in ["foot", "helm", "cannon"]) and not player_fps.pointer_locked:
				player_fps.set_pointer_lock(true)
				return
			player_fps.firing_held = mb.pressed
			if mb.pressed and player_fps.pointer_locked and (sim.mode == "foot" or sim.mode == "cannon"):
				player_fps.try_fire_immediate()
		elif mb.button_index == MOUSE_BUTTON_RIGHT and mb.pressed and sim.mode == "inventory":
			hud_ui.held_item_id = ""
			hud_ui.held_src_id = ""
			hud_ui.force_refresh_modal()
		return

	if event is InputEventKey:
		var ke := event as InputEventKey
		var code: Key = ke.physical_keycode
		if ke.echo:
			return # Ignore OS key-repeat so held WASD never restarts movement after interact halt!

		if not ke.pressed:
			player_fps.keys_held.erase(code)
			return

		# ESC handling
		if code == KEY_ESCAPE:
			if sim.mode == "settings":
				_on_close_settings()
			elif sim.mode in ["build", "armory", "smithy", "inventory", "trade", "ledger"]:
				_close_modal_to_foot()
			elif sim.mode == "helm":
				player_fps.exit_helm_seat()
				player_fps.set_pointer_lock(true)
			elif sim.mode == "cannon":
				sim.mode = "foot"
				sim.active_cannon_module_id = ""
				player_fps.halt_movement()
				player_fps.set_pointer_lock(true)
			elif sim.mode == "foot":
				_open_modal("paused")
			elif sim.mode == "paused":
				_on_resume()
			return

		if sim.mode in ["title", "gameover", "paused", "settings"]:
			return

		# Tactical Flashlight [F] works seamlessly across On-Foot, Helm Seat, and Siege Cannon!
		if code == KEY_F and sim.mode in ["foot", "helm", "cannon"]:
			var on_now: bool = player_fps.toggle_flashlight()
			sound_mgr.play_sfx("ui_hit", -5.5, 0.03)
			sim.push_notification("Tactical Flashlight: ON" if on_now else "Tactical Flashlight: OFF", "info")
			return

		# Modal toggle shortcuts
		if code == KEY_TAB and sim.mode in ["foot", "helm", "ledger"]:
			if sim.mode == "ledger":
				_close_modal_to_foot()
			else:
				_open_modal("ledger")
			get_viewport().set_input_as_handled()
			return

		if code == KEY_B and sim.mode in ["foot", "helm", "build"]:
			if sim.mode == "build":
				_close_modal_to_foot()
			elif bool(sim.player["on_crawler"]):
				var loc: Vector3 = sim.world_to_local(float(sim.player["x"]), float(sim.player["y"]), float(sim.player["z"]))
				var tile: Vector2i = sim.get_tile_at_local(loc.x, loc.z)
				if tile.x >= 0:
					sim.selected_plot = tile
					_suggest_corner_wall_rotation(tile)
				_open_modal("build")
			else:
				sim.push_notification("Board your Crawler deck to open the Deck Architect.", "warn")
			return

		if code == KEY_I and sim.mode in ["foot", "helm", "inventory"]:
			if sim.mode == "inventory":
				_close_modal_to_foot()
			else:
				sim.active_cache_node_id = ""
				sim.active_corpse_id = ""
				sim.cargo_locker_open = bool(sim.player["on_crawler"])
				_open_modal("inventory")
			return

		if code == KEY_R and sim.mode == "inventory":
			if hud_ui.held_item_id != "":
				hud_ui.held_rotated = not hud_ui.held_rotated
				sound_mgr.play_sfx("ui_hit", -6.0)
				hud_ui.force_refresh_modal()
			return

		if code == KEY_G and sim.mode in ["foot", "inventory"]:
			sim.deploy_worn_backpack()
			if sim.mode == "inventory":
				hud_ui.force_refresh_modal()
			return

		# Helm Seat Controls (Throttle + Steer + Above/Underbelly Glass Perspective Toggle [C]!)
		if sim.mode == "helm":
			if code == KEY_W or code == KEY_UP:
				if float(sim.crawler["hull"]) <= 0.0:
					sim.push_notification("DRIVE LOCKED: Crawler Hull is at 0 HP! Weld Hull [T] or repair Belly Keel Bulkheads.", "danger")
					sound_mgr.play_sfx("ui_warn", -6.0)
				elif sim.are_both_engines_broken():
					sim.push_notification("DRIVE LOCKED: Both V16 Diesel Engines are BROKEN (0 HP)! Overhaul an engine in the Belly Engine Room.", "danger")
					sound_mgr.play_sfx("ui_warn", -6.0)
				else:
					var mx: int = sim.get_max_throttle_for_mode()
					sim.crawler["throttle"] = mini(mx, int(sim.crawler["throttle"]) + 1)
					sound_mgr.play_sfx("ui_hit", -6.0)
			elif code == KEY_S or code == KEY_DOWN:
				if float(sim.crawler["hull"]) <= 0.0 or sim.are_both_engines_broken():
					sim.crawler["throttle"] = 0
					sound_mgr.play_sfx("ui_warn", -6.0)
				else:
					sim.crawler["throttle"] = maxi(-1, int(sim.crawler["throttle"]) - 1)
					sound_mgr.play_sfx("ui_hit", -6.0)
			elif code == KEY_C:
				var cur_v: String = String(sim.player.get("helm_view_mode", "upper"))
				var nxt_v: String = "lower" if cur_v == "upper" else "upper"
				sim.player["helm_view_mode"] = nxt_v
				sound_mgr.play_sfx("ui_hit", -5.0)
				sim.push_notification(
					"Helm Optics: UNDERBELLY GLASS CUPOLA (Watch for large boulders!)" if nxt_v == "lower" else "Helm Optics: UPPER PANORAMIC BRIDGE",
					"info"
				)
			elif code == KEY_E:
				player_fps.exit_helm_seat()
			elif code == KEY_V:
				sim.cycle_fuel_mode()
			elif code == KEY_H:
				sound_mgr.play_sfx("horn", -4.0, 0.02)
			elif code == KEY_M:
				sound_mgr.toggle_mute()
			elif code in [KEY_A, KEY_D, KEY_LEFT, KEY_RIGHT]:
				player_fps.keys_held[code] = true
			return

		if sim.mode == "cannon":
			if code == KEY_E:
				sim.mode = "foot"
				sim.active_cannon_module_id = ""
				player_fps.halt_movement()
			elif code == KEY_M:
				sound_mgr.toggle_mute()
			return

		if sim.mode != "foot":
			return

		# Foot mode actions
		match code:
			KEY_E:
				_handle_interact()
				return
			KEY_T:
				var cur_t: Dictionary = player_fps.current_interact
				if cur_t.get("kind", "") == "module" and bool(cur_t.get("damaged", false)):
					player_fps.halt_movement()
					sim.start_or_toggle_module_repair(String(cur_t["id"]))
				else:
					sim.weld_hull_field()
				return
			KEY_V: sim.cycle_fuel_mode(); return
			KEY_Q: sim.drink_water(); return
			KEY_C: sim.eat_food(); return
			KEY_X: sim.use_medkit(); return
			KEY_H: sound_mgr.play_sfx("horn", -4.0, 0.02); return
			KEY_R: sim.start_reload(); return
			KEY_M: sound_mgr.toggle_mute(); return
			KEY_1: _select_weapon_slot(0); return
			KEY_2: _select_weapon_slot(1); return
			KEY_3: _select_weapon_slot(2); return
			KEY_4: _select_weapon_slot(3); return
			KEY_F5: sim.save_to_disk(); return

		player_fps.keys_held[code] = true

func _select_weapon_slot(idx: int) -> void:
	if idx < 0 or idx >= GameData.WEAPON_ORDER.size():
		return
	var wid: String = GameData.WEAPON_ORDER[idx]
	if wid in sim.player["unlocked_weapons"]:
		sim.craft_or_equip_weapon(wid)

func _handle_interact() -> void:
	var target: Dictionary = player_fps.current_interact
	if target.is_empty():
		return
	# Always halt player movement immediately on interaction!
	player_fps.halt_movement()

	match String(target["kind"]):
		"ladder_dismount":
			player_fps.dismount_ladder()
		"ladder":
			player_fps.mount_ladder(String(target["id"]), bool(target.get("from_top", false)))
		"ladder_retracted":
			sim.push_notification("Ladder is retracted up! Flip the deck-side winch lever to lower it.", "warn")
			sound_mgr.play_sfx("ui_warn", -6.0)
		"ladder_lever":
			sim.toggle_ladder(String(target["id"]))
		"corpse":
			var cp: Dictionary = sim.get_corpse_by_id(String(target["id"]))
			if not cp.is_empty():
				sim.open_corpse_loot(cp)
				player_fps.set_pointer_lock(false)
				hud_ui.force_refresh_modal()
		"engine_station":
			sim.start_or_toggle_engine_repair(String(target["id"]))
		"backpack":
			sim.active_ground_pack_id = String(target["id"])
			sim.active_cache_node_id = ""
			sim.active_corpse_id = ""
			sim.cargo_locker_open = bool(sim.player["on_crawler"])
			_open_modal("inventory")
		"helm":
			sim.mode = "helm"
			sim.player["helm_view_mode"] = "upper"
			sim.player["yaw"] = float(sim.crawler["yaw"])
			sim.player["pitch"] = -0.06
			sim.push_notification("Seated at Helm. [W/S] Throttle · [A/D] Steer · [C] Underbelly View · [F] Flashlight · [E] Stand Up.", "info")
		"radar":
			_open_modal("ledger")
		"cargo_locker":
			sim.active_cache_node_id = ""
			sim.active_corpse_id = ""
			sim.cargo_locker_open = true
			_open_modal("inventory")
		"scaffold":
			var mid: String = String(target["id"])
			if sim.active_build_module_id == mid:
				sim.active_build_module_id = ""
				sim.push_notification("Paused construction (progress saved).", "info")
			else:
				sim.active_build_module_id = mid
				sim.active_repair_module_id = ""
				sim.active_repair_station_id = ""
				sim._construct_tick_timer = 0.0
				sim.push_notification("Welding deck structure...", "info")
		"module":
			var mod: Dictionary = sim.get_module_by_id(String(target["id"]))
			if mod.is_empty():
				return
			if bool(mod.get("broken", false)) or bool(target.get("repair_only", false)):
				sim.start_or_toggle_module_repair(String(mod["id"]))
				return
			match String(mod["type"]):
				"cannon":
					sim.active_cannon_module_id = mod["id"]
					player_fps.cannon_yaw = GameSim.clamp_cannon_yaw(float(mod["turret_yaw"]))
					player_fps.cannon_pitch = GameSim.clamp_cannon_pitch(float(mod["turret_pitch"]))
					sim.mode = "cannon"
					sim.push_notification("Inside Blue Siege Cannon Turret (90 deg Sector). [LMB] Fire · [F] Flashlight · [E] Exit.", "info")
				"armory": _open_modal("armory")
				"smithy": _open_modal("smithy")
				"cargo":
					sim.active_cache_node_id = ""
					sim.active_corpse_id = ""
					sim.cargo_locker_open = true
					_open_modal("inventory")
				_:
					sim.interact_with_module(mod)
		"empty_plot":
			var pt: Vector2i = target["plot"]
			sim.selected_plot = pt
			_suggest_corner_wall_rotation(pt)
			_open_modal("build")
		"node":
			for n in sim.nodes:
				if n["id"] == String(target["id"]):
					sim.open_cache_node(n)
					player_fps.set_pointer_lock(false)
					hud_ui.force_refresh_modal()
					break
		"trade":
			_open_modal("trade")

func _physics_process(dt: float) -> void:
	if sim == null or player_fps == null:
		return

	# Phase A: Query live 3D trimesh BVH (guaranteed synced to CrawlerRig's current pose!)
	# Player walks, jumps, raycasts exact floor triangles & sweeps tight 3D capsule, then records 6-DOF anchor.
	var w3: World3D = get_viewport().find_world_3d() if (is_inside_tree() and get_viewport() != null) else null
	sim.physics_space = w3.direct_space_state if w3 != null else null
	player_fps.update_controller(dt, {"crawler_dx": 0.0, "crawler_dy": 0.0, "crawler_dz": 0.0, "crawler_dyaw": 0.0}, false)

	# Phase B: Step simulation (projectiles raycast against exact current BVH; Crawler advances to new pose)
	var delta_crawler: Dictionary = sim.step(dt, player_fps.is_wants_sprint(), player_fps.is_move_input_active())

	# Consume simulation events for VFX, RigidBody3D debris & structural rebuilds
	for evt in sim.frame_events:
		match String(evt["type"]):
			"modules_changed":
				crawler_rig.rebuild_modules()
			"chassis_upgraded":
				player_fps.reset_riding_anchor()
				crawler_rig.rebuild_chassis()
				crawler_rig.rebuild_modules()
			"cannon_shot":
				vfx_mgr.spawn_flash_light(evt["origin"], Color(1.0, 0.65, 0.2), 11.0, 32.0, 0.20)
			"explosion":
				vfx_mgr.spawn_explosion(evt["pos"], float(evt.get("scale", 1.0)))
			"debris_burst":
				vfx_mgr.spawn_debris_burst(
					evt["pos"],
					int(evt.get("count", 6)),
					float(evt.get("force", 10.0)),
					String(evt.get("kind", "metal"))
				)
			"spark_hit":
				vfx_mgr.spawn_sparks(evt["pos"], 6, 0.85)
			"weld_spark":
				vfx_mgr.spawn_sparks(evt["pos"], 7, 0.75)
	sim.frame_events.clear()

	# Sync articulated 3D Crawler & entities to the new pose (queuing transforms into PhysicsServer3D for next tick)
	crawler_rig.sync_from_sim(dt)
	entities_mgr.sync_all(dt)

	# Phase C: Immediate 6-DOF Carry onto the new Crawler pose (0-frame lag & 0mm hitbox shift on hills/dips!)
	player_fps.apply_post_rig_carry(delta_crawler)
	player_fps.sync_camera_and_viewmodel(0.0)

func _process(dt: float) -> void:
	if sim == null or player_fps == null:
		return
	# Keep camera look, VFX, atmosphere, ambience, and HUD silky-smooth at full monitor refresh rate!
	player_fps.sync_camera_and_viewmodel(0.0)
	vfx_mgr.update_vfx(dt, sim, crawler_rig)
	desert_world.update_atmosphere(Vector3(float(sim.player["x"]), float(sim.player["y"]), float(sim.player["z"])))
	sound_mgr.update_ambience(sim)
	hud_ui.update_ui(dt)
