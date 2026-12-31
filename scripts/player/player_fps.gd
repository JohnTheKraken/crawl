class_name PlayerFPS
extends Node3D

## First-person moving-platform controller for CRAWL (Godot 4.8).
## Implements exact deck/ramp riding math, Crawler rotation carry, slope sticking,
## interact movement-halt, 4 Blender weapon viewmodels + recoil/muzzle flash,
## priority-ordered interact scanner, and foot/helm/cannon/build/title cameras.

var sim: GameSim
var assets: AssetLibrary

var camera: Camera3D
var viewmodel_root: Node3D
var muzzle_flash_mesh: MeshInstance3D
var muzzle_light: OmniLight3D
var _weapon_models: Dictionary = {}
var _active_weapon_id: String = ""

# Movement & Input State
var keys_held: Dictionary = {}
var firing_held: bool = false
var pointer_locked: bool = false
var bob_clock: float = 0.0
var bob_amp: float = 0.0
var sprint_blend: float = 0.0
var step_timer: float = 0.48
var recoil: float = 0.0
var muzzle_flash_timer: float = 0.0
var cannon_yaw: float = 0.0
var cannon_pitch: float = 0.06
var current_interact: Dictionary = {}

func setup(p_sim: GameSim, p_assets: AssetLibrary) -> void:
	sim = p_sim
	assets = p_assets

	camera = Camera3D.new()
	camera.name = "PlayerCamera"
	camera.fov = 72.0
	camera.near = 0.12
	camera.far = 4500.0
	camera.current = true
	add_child(camera)

	viewmodel_root = Node3D.new()
	viewmodel_root.name = "WeaponViewmodel"
	viewmodel_root.position = Vector3(0.28, -0.24, -0.46)
	camera.add_child(viewmodel_root)

	for wid in GameData.WEAPON_ORDER:
		var wm: Node3D = assets.instantiate_model("weapon_" + wid, Vector3.ONE * 0.95)
		wm.visible = false
		viewmodel_root.add_child(wm)
		_weapon_models[wid] = wm

	# Cycles Starburst Muzzle Flash Billboard + Dynamic Point Light
	muzzle_flash_mesh = MeshInstance3D.new()
	var qm := QuadMesh.new()
	qm.size = Vector2(0.42, 0.42)
	muzzle_flash_mesh.mesh = qm
	muzzle_flash_mesh.position = Vector3(0.0, 0.04, -0.68)
	muzzle_flash_mesh.visible = false
	muzzle_flash_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var fm := StandardMaterial3D.new()
	fm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	fm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	fm.cull_mode = BaseMaterial3D.CULL_DISABLED
	fm.albedo_color = Color(1.0, 0.90, 0.65)
	if assets.vfx_textures.get("muzzle_flash") != null:
		fm.albedo_texture = assets.vfx_textures["muzzle_flash"]
	muzzle_flash_mesh.material_override = fm
	viewmodel_root.add_child(muzzle_flash_mesh)

	muzzle_light = OmniLight3D.new()
	muzzle_light.light_color = Color(1.0, 0.72, 0.28)
	muzzle_light.light_energy = 0.0
	muzzle_light.omni_range = 14.0
	muzzle_light.position = Vector3(0.0, 0.05, -0.75)
	viewmodel_root.add_child(muzzle_light)

	sync_weapon_model()

func halt_movement() -> void:
	keys_held.clear()
	firing_held = false
	sim.player["vx"] = 0.0
	sim.player["vz"] = 0.0
	sim.crawler["turn_input"] = 0.0
	bob_amp = 0.0
	sprint_blend = 0.0

func set_pointer_lock(locked: bool) -> void:
	pointer_locked = locked
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if locked else Input.MOUSE_MODE_VISIBLE
	if not locked:
		halt_movement()

func handle_mouse_motion(rel: Vector2) -> void:
	if not pointer_locked:
		return
	if sim.mode == "foot" or sim.mode == "helm":
		sim.player["yaw"] = float(sim.player["yaw"]) - rel.x * 0.0022
		sim.player["pitch"] = clampf(float(sim.player["pitch"]) - rel.y * 0.0022, -1.42, 1.42)
	elif sim.mode == "cannon":
		cannon_yaw -= rel.x * 0.00187
		cannon_pitch = clampf(cannon_pitch - rel.y * 0.00187, -0.24, 0.42)

func sync_weapon_model() -> void:
	var wid: String = String(sim.player["weapon"])
	if wid == _active_weapon_id:
		return
	_active_weapon_id = wid
	for k in _weapon_models.keys():
		(_weapon_models[k] as Node3D).visible = (k == wid)

func trigger_muzzle_vfx() -> void:
	recoil = minf(1.0, recoil + 0.55)
	muzzle_flash_timer = 0.06
	muzzle_flash_mesh.rotation.z = randf() * TAU

func is_wants_sprint() -> bool:
	return sim.mode == "foot" and bool(keys_held.get(KEY_SHIFT, false))

func is_move_input_active() -> bool:
	if sim.mode != "foot":
		return false
	return bool(keys_held.get(KEY_W, false)) or bool(keys_held.get(KEY_S, false)) \
		or bool(keys_held.get(KEY_A, false)) or bool(keys_held.get(KEY_D, false)) \
		or bool(keys_held.get(KEY_UP, false)) or bool(keys_held.get(KEY_DOWN, false)) \
		or bool(keys_held.get(KEY_LEFT, false)) or bool(keys_held.get(KEY_RIGHT, false))

func try_fire_immediate() -> void:
	if not pointer_locked or camera == null:
		return
	if sim.mode == "foot":
		var orig: Vector3 = camera.global_position + (-camera.global_transform.basis.z) * 0.65
		var fwd: Vector3 = -camera.global_transform.basis.z
		if sim.fire_player_weapon(orig, fwd):
			trigger_muzzle_vfx()
	elif sim.mode == "cannon":
		var mod: Dictionary = sim.get_module_by_id(sim.active_cannon_module_id)
		if not mod.is_empty():
			var fwd_c: Vector3 = -camera.global_transform.basis.z
			var orig_c: Vector3 = camera.global_position + fwd_c * 2.8
			if sim.fire_manual_cannon(orig_c, fwd_c):
				recoil = 0.9

func update_controller(dt: float, delta_crawler: Dictionary) -> void:
	var safe_dt: float = minf(0.05, maxf(0.0, dt))
	sync_weapon_model()

	# Decay recoil & muzzle flash
	recoil = maxf(0.0, recoil - 7.5 * safe_dt)
	if muzzle_flash_timer > 0.0:
		muzzle_flash_timer = maxf(0.0, muzzle_flash_timer - safe_dt)
		muzzle_flash_mesh.visible = muzzle_flash_timer > 0.0
		muzzle_light.light_energy = 6.5 * (muzzle_flash_timer / 0.06)
	else:
		muzzle_flash_mesh.visible = false
		muzzle_light.light_energy = 0.0

	# Moving-platform Crawler motion & rotation carry!
	var carry_modes := ["helm", "cannon", "build", "armory", "smithy", "inventory"]
	if bool(sim.player["on_crawler"]) or (sim.mode in carry_modes):
		var c_dx: float = float(delta_crawler["crawler_dx"])
		var c_dy: float = float(delta_crawler["crawler_dy"])
		var c_dz: float = float(delta_crawler["crawler_dz"])
		var c_dyaw: float = float(delta_crawler["crawler_dyaw"])
		var prev_cx: float = float(sim.crawler["x"]) - c_dx
		var prev_cz: float = float(sim.crawler["z"]) - c_dz
		var rx: float = float(sim.player["x"]) - prev_cx
		var rz: float = float(sim.player["z"]) - prev_cz
		var rot_x: float = rx * cos(c_dyaw) + rz * sin(c_dyaw)
		var rot_z: float = -rx * sin(c_dyaw) + rz * cos(c_dyaw)
		sim.player["x"] = float(sim.crawler["x"]) + rot_x
		sim.player["z"] = float(sim.crawler["z"]) + rot_z
		sim.player["y"] = float(sim.player["y"]) + c_dy
		sim.player["yaw"] = float(sim.player["yaw"]) + c_dyaw

	if sim.mode == "foot":
		_update_foot_movement(safe_dt)
		current_interact = find_interact_target()
		if firing_held and pointer_locked:
			try_fire_immediate()
	elif sim.mode == "helm":
		sim.player["vx"] = 0.0; sim.player["vz"] = 0.0
		var turn_l: float = 1.0 if (bool(keys_held.get(KEY_A, false)) or bool(keys_held.get(KEY_LEFT, false))) else 0.0
		var turn_r: float = 1.0 if (bool(keys_held.get(KEY_D, false)) or bool(keys_held.get(KEY_RIGHT, false))) else 0.0
		sim.crawler["turn_input"] = turn_l - turn_r
		var hp: Vector3 = sim.get_deck_world_pos(0.0, 0.0, -GameData.get_deck_half_l(int(sim.crawler["rows"])) - GameData.BOW_APRON * 0.56 + 1.8)
		sim.player["x"] = hp.x; sim.player["y"] = hp.y; sim.player["z"] = hp.z
		sim.player["on_crawler"] = true
		current_interact = {}
	elif sim.mode == "cannon":
		sim.player["vx"] = 0.0; sim.player["vz"] = 0.0
		var mod: Dictionary = sim.get_module_by_id(sim.active_cannon_module_id)
		if mod.is_empty():
			sim.mode = "foot"
		else:
			mod["turret_yaw"] = cannon_yaw
			mod["turret_pitch"] = cannon_pitch
			if firing_held and pointer_locked:
				try_fire_immediate()
		current_interact = {}
	else:
		sim.player["vx"] = 0.0; sim.player["vz"] = 0.0
		bob_amp = 0.0; sprint_blend = 0.0
		current_interact = {}

	_update_camera_and_viewmodel(safe_dt)

func _update_foot_movement(dt: float) -> void:
	var in_fwd: float = (1.0 if (bool(keys_held.get(KEY_W, false)) or bool(keys_held.get(KEY_UP, false))) else 0.0) \
		- (1.0 if (bool(keys_held.get(KEY_S, false)) or bool(keys_held.get(KEY_DOWN, false))) else 0.0)
	var in_right: float = (1.0 if (bool(keys_held.get(KEY_D, false)) or bool(keys_held.get(KEY_RIGHT, false))) else 0.0) \
		- (1.0 if (bool(keys_held.get(KEY_A, false)) or bool(keys_held.get(KEY_LEFT, false))) else 0.0)

	var move_vec := Vector2(in_right, in_fwd)
	if move_vec.length() > 1.0:
		move_vec = move_vec.normalized()

	var yaw: float = float(sim.player["yaw"])
	# Camera forward is (-sin(yaw), -cos(yaw)); right is (cos(yaw), -sin(yaw))
	var world_dir_x: float = -sin(yaw) * move_vec.y + cos(yaw) * move_vec.x
	var world_dir_z: float = -cos(yaw) * move_vec.y - sin(yaw) * move_vec.x

	var base_spd: float = (9.6 if bool(sim.player["is_sprinting"]) else 5.6) * sim.get_carry_speed_multiplier()
	var target_vx: float = world_dir_x * base_spd
	var target_vz: float = world_dir_z * base_spd

	var was_grounded: bool = bool(sim.player["grounded"])
	var control: float = 14.0 if was_grounded else 4.0
	var vx: float = lerpf(float(sim.player["vx"]), target_vx, minf(1.0, dt * control))
	var vz: float = lerpf(float(sim.player["vz"]), target_vz, minf(1.0, dt * control))
	var vy: float = float(sim.player["vy"])

	var jumped_this_frame: bool = false
	if bool(keys_held.get(KEY_SPACE, false)) and was_grounded:
		vy = 7.4
		was_grounded = false
		jumped_this_frame = true

	vy -= 20.5 * dt

	var px: float = float(sim.player["x"]) + vx * dt
	var py: float = float(sim.player["y"]) + vy * dt
	var pz: float = float(sim.player["z"]) + vz * dt

	# World circular boundary clamp
	var r_dist: float = sqrt(px * px + pz * pz)
	var max_r: float = GameData.WORLD_RADIUS - 25.0
	if r_dist > max_r:
		px = (px / r_dist) * max_r
		pz = (pz / r_dist) * max_r

	# Support surface (Crawler deck/ramp vs Terrain) with slope sticking
	var support: Dictionary = sim.get_crawler_support_y(px, pz)
	var terrain_y: float = TerrainMath.get_height(px, pz)
	var slope_stick_rig: float = 0.45 if (was_grounded and not jumped_this_frame) else 0.15
	var slope_stick_gnd: float = 0.45 if (was_grounded and not jumped_this_frame) else 0.0
	var can_stand_rig: bool = bool(support["on_surface"]) and py >= float(support["surface_y"]) - 1.35 and vy <= 0.6

	var grounded: bool = false
	var on_rig: bool = false
	if can_stand_rig and float(support["surface_y"]) >= terrain_y - 0.5:
		if py <= float(support["surface_y"]) + slope_stick_rig:
			py = float(support["surface_y"])
			vy = 0.0
			grounded = true
			on_rig = true
	else:
		if py <= terrain_y + slope_stick_gnd:
			py = terrain_y
			vy = 0.0
			grounded = true
			on_rig = false

	# Resolve collisions (Deck modules & railings vs Ground underbelly, world obstacles & enemies)
	if on_rig:
		var loc: Vector3 = sim.world_to_local(px, py, pz)
		var flex_ly: float = py - sim.sample_flex_ground_y(loc.x, loc.z)
		var res_d: Vector2 = CollisionMath.resolve_deck_collisions(
			loc.x, flex_ly, loc.z, GameData.PLAYER_RADIUS,
			int(sim.crawler["cols"]), int(sim.crawler["rows"]), sim.modules
		)
		var wp: Vector3 = sim.local_to_world(res_d.x, loc.y, res_d.y)
		px = wp.x; pz = wp.z
	else:
		# Crawler ground underbelly AABB
		var loc_u: Vector3 = sim.world_to_local(px, py, pz)
		var flex_deck_y: float = sim.sample_flex_ground_y(loc_u.x, loc_u.z) + GameData.DECK_HEIGHT
		if py < flex_deck_y - 2.0:
			var hw: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
			var hl: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
			var p_u: Vector2 = CollisionMath.push_circle_out_of_aabb(loc_u.x, loc_u.z, GameData.PLAYER_RADIUS, -hw - 3.8, hw + 3.8, -hl - GameData.BOW_APRON - 1.2, hl)
			if p_u.x != loc_u.x or p_u.y != loc_u.z:
				var wp: Vector3 = sim.local_to_world(p_u.x, loc_u.y, p_u.y)
				px = wp.x; pz = wp.z
		# Static world colliders
		var p_w: Vector2 = CollisionMath.resolve_world_colliders(px, py, pz, GameData.PLAYER_RADIUS, GameData.PLAYER_EYE_HEIGHT, sim.world_colliders)
		px = p_w.x; pz = p_w.y
		# Player vs Enemy solid separation
		for e in sim.enemies:
			if e["state"] == "dead" or abs(py - float(e["y"])) > 3.2:
				continue
			var er: float = float(GameData.ENEMY_SPECS[e["kind"]]["radius"])
			var dx: float = px - float(e["x"])
			var dz: float = pz - float(e["z"])
			var min_d: float = GameData.PLAYER_RADIUS + er
			var d2: float = dx * dx + dz * dz
			if d2 < min_d * min_d and d2 > 1e-6:
				var d: float = sqrt(d2)
				var overlap: float = min_d - d
				var share: float = 0.65 if e["kind"] == "raider" else 0.90
				px += (dx / d) * overlap * share
				pz += (dz / d) * overlap * share

	sim.player["x"] = px; sim.player["y"] = py; sim.player["z"] = pz
	sim.player["vx"] = vx; sim.player["vy"] = vy; sim.player["vz"] = vz
	sim.player["grounded"] = grounded
	sim.player["on_crawler"] = on_rig

	# Head bob & footsteps
	var speed_h: float = sqrt(vx * vx + vz * vz)
	sprint_blend = lerpf(sprint_blend, 1.0 if bool(sim.player["is_sprinting"]) else 0.0, minf(1.0, dt * 10.0))
	if grounded and speed_h > 0.6:
		bob_amp = lerpf(bob_amp, 0.045 + sprint_blend * 0.035, minf(1.0, dt * 12.0))
		bob_clock += dt * (8.5 + sprint_blend * 4.5)
		step_timer -= dt * (1.0 + sprint_blend * 0.55)
		if step_timer <= 0.0:
			step_timer = 0.46
			sim.emit_event("footstep", {"on_metal": on_rig})
	else:
		bob_amp = lerpf(bob_amp, 0.0, minf(1.0, dt * 12.0))
		step_timer = minf(step_timer, 0.08)

func _update_camera_and_viewmodel(dt: float) -> void:
	match sim.mode:
		"title":
			var ang: float = Time.get_ticks_msec() * 0.00018
			var cx: float = float(sim.crawler["x"])
			var cy: float = float(sim.crawler["y"])
			var cz: float = float(sim.crawler["z"])
			var cam_p := Vector3(cx + cos(ang) * 115.0, cy + 52.0, cz + sin(ang) * 115.0)
			camera.look_at_from_position(cam_p, Vector3(cx, cy + 18.0, cz), Vector3.UP)
			viewmodel_root.visible = false
		"build":
			var hw: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
			var hl: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
			var dist_back: float = maxf(hw, hl) * 2.0 * 0.92 + 18.0
			var eye: Vector3 = sim.local_to_world(0.0, GameData.DECK_HEIGHT + dist_back * 0.92, dist_back * 0.66)
			var look_t: Vector3 = sim.local_to_world(0.0, GameData.DECK_HEIGHT + 2.0, 0.0)
			camera.look_at_from_position(eye, look_t, Vector3.UP)
			viewmodel_root.visible = false
		"cannon":
			var mod: Dictionary = sim.get_module_by_id(sim.active_cannon_module_id)
			if not mod.is_empty():
				var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), int(sim.crawler["cols"]), int(sim.crawler["rows"]))
				var seat: Vector3 = sim.get_deck_world_pos(tc.x, 6.4, tc.y)
				camera.global_position = seat
				var world_yaw: float = float(sim.crawler["yaw"]) + float(int(mod["rotation"])) * PI * 0.5 + cannon_yaw
				camera.rotation = Vector3(cannon_pitch, world_yaw, 0.0)
			viewmodel_root.visible = false
		_:
			var eye_h: float = GameData.PLAYER_EYE_HEIGHT + (0.35 if sim.mode == "helm" else 0.0)
			var bob_y: float = sin(bob_clock) * bob_amp if sim.mode == "foot" else 0.0
			camera.global_position = Vector3(float(sim.player["x"]), float(sim.player["y"]) + eye_h + bob_y, float(sim.player["z"]))
			camera.rotation = Vector3(float(sim.player["pitch"]), float(sim.player["yaw"]), 0.0)
			viewmodel_root.visible = (sim.mode == "foot")
			if viewmodel_root.visible:
				var sway_x: float = cos(bob_clock * 0.5) * bob_amp * 0.45
				var sway_y: float = abs(sin(bob_clock)) * bob_amp * 0.4
				var rel_drop: float = -0.18 if float(sim.player["reload_timer"]) > 0.0 else 0.0
				viewmodel_root.position = Vector3(0.28 + sway_x, -0.24 - sway_y + rel_drop, -0.46 + recoil * 0.08)
				viewmodel_root.rotation = Vector3(recoil * 0.16, 0.0, 0.0)

func find_interact_target() -> Dictionary:
	var px: float = float(sim.player["x"])
	var py: float = float(sim.player["y"])
	var pz: float = float(sim.player["z"])
	var on_rig: bool = bool(sim.player["on_crawler"])

	# Priority 0: Deployed 3D Backpacks
	var best_dp: Dictionary = {}
	var best_dp_d: float = 3.8
	for dp in sim.deployed_backpacks:
		if abs(py - float(dp["y"])) < 2.6:
			var d: float = Vector2(px - float(dp["x"]), pz - float(dp["z"])).length()
			if d < best_dp_d:
				best_dp_d = d
				best_dp = dp
	if not best_dp.is_empty():
		return {"kind": "backpack", "id": best_dp["id"], "prompt": "[E] Open / Equip %s" % String(best_dp["container"]["name"])}

	if on_rig:
		var loc: Vector3 = sim.world_to_local(px, py, pz)
		var flex_loc := Vector3(loc.x, py - sim.sample_flex_ground_y(loc.x, loc.z), loc.z)
		# Priority 1: Helm Console
		if flex_loc.distance_to(sim.get_helm_local_pos() + Vector3(0.0, 1.2, 0.0)) < 4.6:
			return {"kind": "helm", "prompt": "[E] Take Crawler Helm (Throttle & Steer)"}
		# Priority 1b: Deck Cargo Intake Locker
		if flex_loc.distance_to(sim.get_cargo_locker_local_pos() + Vector3(0.0, 0.8, 0.0)) < 4.4:
			return {"kind": "cargo_locker", "prompt": "[E] Open Deck Cargo Intake Locker"}

		var cols: int = int(sim.crawler["cols"])
		var rows: int = int(sim.crawler["rows"])
		# Priority 2a: Under-Construction Scaffolding
		var best_scaf: Dictionary = {}
		var best_scaf_d: float = 16.5
		for mod in sim.modules:
			if not bool(mod["completed"]):
				var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)
				var d: float = Vector2(loc.x, loc.z).distance_to(tc)
				if d < best_scaf_d:
					best_scaf_d = d
					best_scaf = mod
		if not best_scaf.is_empty():
			var def: Dictionary = GameData.MODULE_DEFS[best_scaf["type"]]
			var active: bool = (sim.active_build_module_id == best_scaf["id"])
			return {
				"kind": "scaffold", "id": best_scaf["id"],
				"prompt": ("[E] Pause Welding %s" if active else "[E / F] Weld & Construct %s") % String(def["name"]),
			}

		# Priority 2b: Completed Interactive Deck Modules
		var best_mod: Dictionary = {}
		var best_mod_d: float = 14.5
		for mod in sim.modules:
			if not bool(mod["completed"]):
				continue
			var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
			if String(def["interact_prompt"]) == "" and mod["type"] != "cargo":
				continue
			var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)
			var d: float = Vector2(loc.x, loc.z).distance_to(tc)
			if d < best_mod_d:
				best_mod_d = d
				best_mod = mod
		if not best_mod.is_empty():
			var def: Dictionary = GameData.MODULE_DEFS[best_mod["type"]]
			return {"kind": "module", "id": best_mod["id"], "mod_type": best_mod["type"], "prompt": String(def["interact_prompt"])}

		# Priority 3: Empty Buildable Deck Plot Pad
		var plot: Vector2i = sim.get_tile_at_local(loc.x, loc.z)
		if plot.x >= 0 and sim.get_module_at(plot.x, plot.y).is_empty():
			return {"kind": "empty_plot", "plot": plot, "prompt": "[E] Build on Deck Plot (%d, %d)" % [plot.x + 1, plot.y + 1]}

	# Priority 4: Searchable Desert Caches
	var best_n: Dictionary = {}
	var best_nd: float = 5.2
	for n in sim.nodes:
		if bool(n["harvested"]):
			continue
		var d: float = Vector2(px - float(n["x"]), pz - float(n["z"])).length()
		if d < best_nd:
			best_nd = d
			best_n = n
	if not best_n.is_empty():
		return {"kind": "node", "id": best_n["id"], "prompt": "[E] Search %s Supply Cache" % String(best_n["kind"]).to_upper()}

	# Priority 5: Town / Outpost Trade Brokers
	for poi in sim.pois:
		if poi["kind"] == "town" or poi["kind"] == "outpost":
			var tr: float = 42.0 if poi["kind"] == "town" else 24.0
			var d: float = Vector2(px - float(poi["x"]), pz - float(poi["z"])).length()
			if d < tr:
				return {"kind": "trade", "id": poi["id"], "prompt": "[E] Trade with %s Broker" % String(poi["name"])}

	return {}
