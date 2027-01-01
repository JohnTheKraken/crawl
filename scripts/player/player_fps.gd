class_name PlayerFPS
extends Node3D

## First-person moving-platform controller for CRAWL v2.1.0 (Godot 4.8 Forward+).
## - Airtight multi-level walking: 4-acre Top Deck, Reconfigured Yellow Bow Helm, Companionway Stairs, Belly Engine Room
## - Toggleable Tactical Halogen Flashlight on [F] (SpotLight3D + close peripheral fill OmniLight3D)
## - Climbable 4 Boarding Ladders (front 2 retractable via deck winch levers!)
## - Fitted Captain's Helm Seat with Above-Deck Panoramic & Underbelly Chin Glass View Toggle ([C])
## - Colossal Blue Siege Cannon with 3D Old-Tank Vision-Slit Gunner Compartment (zero camera clipping!)
## - Live Gameplay Settings integration (FOV, Mouse/Cannon Sensitivity, Invert-Y, Camera Shake, Head Bob, Flashlight Power)

var sim: GameSim
var assets: AssetLibrary
var settings: GameSettings
var crawler_rig: CrawlerRig

var camera: Camera3D
var flashlight: SpotLight3D
var flashlight_fill: OmniLight3D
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

# v2.3.0 6-DOF Moving-Platform Carry & Tight 3D Mesh Collision State
var _riding_body: CollisionObject3D = null
var _riding_local_pos: Vector3 = Vector3.ZERO
var _body_capsule: CapsuleShape3D = null
var use_3d_physics_collision: bool = true
var last_floor_hit_body: CollisionObject3D = null
var last_floor_normal: Vector3 = Vector3.UP

func setup(p_sim: GameSim, p_assets: AssetLibrary, p_settings: GameSettings = null, p_crawler_rig: CrawlerRig = null) -> void:
	sim = p_sim
	assets = p_assets
	settings = p_settings
	crawler_rig = p_crawler_rig

	_body_capsule = CapsuleShape3D.new()
	_body_capsule.radius = 0.36
	_body_capsule.height = 1.24

	camera = Camera3D.new()
	camera.name = "PlayerCamera"
	camera.fov = 76.0
	camera.near = 0.06
	camera.far = 4800.0
	camera.current = true
	add_child(camera)

	# Shoulder/Weapon-Mounted Tactical Halogen Flashlight ([F] Toggle)
	flashlight = SpotLight3D.new()
	flashlight.name = "PlayerFlashlight"
	flashlight.position = Vector3(0.18, -0.14, -0.20)
	flashlight.light_color = Color(1.0, 0.95, 0.84)
	flashlight.light_energy = 0.0
	flashlight.spot_range = 115.0
	flashlight.spot_angle = 38.0
	flashlight.spot_angle_attenuation = 0.62
	flashlight.spot_attenuation = 1.05
	flashlight.light_volumetric_fog_energy = 0.55
	flashlight.shadow_enabled = true
	flashlight.visible = false
	camera.add_child(flashlight)

	flashlight_fill = OmniLight3D.new()
	flashlight_fill.name = "PlayerFlashlightFill"
	flashlight_fill.position = Vector3(0.0, -0.05, -0.24)
	flashlight_fill.light_color = Color(1.0, 0.93, 0.82)
	flashlight_fill.light_energy = 0.0
	flashlight_fill.omni_range = 9.5
	flashlight_fill.omni_attenuation = 1.4
	flashlight_fill.light_volumetric_fog_energy = 0.25
	flashlight_fill.shadow_enabled = false
	flashlight_fill.visible = false
	camera.add_child(flashlight_fill)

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
	apply_settings()

func apply_settings() -> void:
	if camera != null:
		var target_fov: float = float(settings.get_val("fov", 76.0)) if settings != null else 76.0
		camera.fov = clampf(target_fov, 60.0, 110.0)
	_sync_flashlight()

func toggle_flashlight() -> bool:
	var next_on: bool = not bool(sim.player.get("flashlight_on", false))
	sim.player["flashlight_on"] = next_on
	_sync_flashlight()
	return next_on

func _sync_flashlight() -> void:
	if flashlight == null or flashlight_fill == null or sim == null:
		return
	var on: bool = bool(sim.player.get("flashlight_on", false)) and sim.mode != "title"
	var pwr: float = clampf(float(settings.get_val("flashlight_power", 1.0)) if settings != null else 1.0, 0.35, 2.0)
	flashlight.visible = on
	flashlight.light_energy = (5.4 * pwr) if on else 0.0
	flashlight_fill.visible = on
	flashlight_fill.light_energy = (0.85 * pwr) if on else 0.0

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
	var look_sens: float = float(settings.get_val("mouse_sensitivity", 1.0)) if settings != null else 1.0
	var can_sens: float = float(settings.get_val("cannon_sensitivity", 1.0)) if settings != null else 1.0
	var inv_sign: float = -1.0 if (settings != null and bool(settings.get_val("invert_y", false))) else 1.0
	if sim.mode == "foot" or sim.mode == "helm":
		sim.player["yaw"] = float(sim.player["yaw"]) - rel.x * 0.0022 * look_sens
		sim.player["pitch"] = clampf(float(sim.player["pitch"]) - rel.y * 0.0022 * look_sens * inv_sign, -1.42, 1.42)
	elif sim.mode == "cannon":
		cannon_yaw = GameSim.clamp_cannon_yaw(cannon_yaw - rel.x * 0.00187 * can_sens)
		cannon_pitch = GameSim.clamp_cannon_pitch(cannon_pitch - rel.y * 0.00187 * can_sens * inv_sign)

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
	return sim.mode == "foot" and String(sim.player.get("on_ladder_id", "")) == "" and bool(keys_held.get(KEY_SHIFT, false))

func is_move_input_active() -> bool:
	if sim.mode != "foot":
		return false
	return bool(keys_held.get(KEY_W, false)) or bool(keys_held.get(KEY_S, false)) \
		or bool(keys_held.get(KEY_A, false)) or bool(keys_held.get(KEY_D, false)) \
		or bool(keys_held.get(KEY_UP, false)) or bool(keys_held.get(KEY_DOWN, false)) \
		or bool(keys_held.get(KEY_LEFT, false)) or bool(keys_held.get(KEY_RIGHT, false))

func mount_ladder(lid: String, from_top: bool) -> bool:
	var ld: Dictionary = sim.get_ladder_by_id(lid)
	if ld.is_empty():
		return false
	if bool(ld["retracted"]):
		sim.push_notification("%s is retracted! Use the deck winch lever to lower it." % String(ld["name"]), "warn")
		return false
	var lx: float = float(ld["lx"])
	var lz: float = float(ld["lz"])
	var out_dir: Vector2 = ld["out_dir"]
	var climb_lx: float = lx + out_dir.x * 1.05
	var climb_lz: float = lz + out_dir.y * 1.05
	var flex_g: float = sim.sample_flex_ground_y(climb_lx, climb_lz)
	var wp: Vector3 = sim.local_to_world(climb_lx, 0.0, climb_lz)
	var ground_y: float = TerrainMath.get_height(wp.x, wp.z)
	var start_rel_y: float = (GameData.DECK_HEIGHT - 1.1) if from_top else maxf(ground_y - flex_g + 0.65, 0.65)

	reset_riding_anchor()
	sim.player["on_ladder_id"] = lid
	sim.player["ladder_y"] = start_rel_y
	sim.player["on_crawler"] = true
	sim.player["in_belly"] = false
	sim.player["grounded"] = true
	sim.player["x"] = wp.x
	sim.player["y"] = flex_g + start_rel_y
	sim.player["z"] = wp.z
	sim.player["vx"] = 0.0
	sim.player["vy"] = 0.0
	sim.player["vz"] = 0.0
	var face_yaw: float = float(sim.crawler["yaw"]) + (0.0 if String(ld["side"]) == "rear" else PI)
	sim.player["yaw"] = face_yaw
	sim.emit_event("footstep", {"on_metal": true})
	return true

func dismount_ladder() -> void:
	var lid: String = String(sim.player.get("on_ladder_id", ""))
	if lid == "":
		return
	var ld: Dictionary = sim.get_ladder_by_id(lid)
	sim.player["on_ladder_id"] = ""
	reset_riding_anchor()
	if ld.is_empty():
		return
	var lx: float = float(ld["lx"])
	var lz: float = float(ld["lz"])
	var out_dir: Vector2 = ld["out_dir"]
	var rel_y: float = float(sim.player.get("ladder_y", GameData.DECK_HEIGHT))
	if rel_y >= GameData.DECK_HEIGHT - 2.8:
		var top_wp: Vector3 = sim.get_deck_world_pos(lx, 0.25, lz - out_dir.y * 2.2)
		sim.player["x"] = top_wp.x
		sim.player["y"] = top_wp.y
		sim.player["z"] = top_wp.z
		sim.player["on_crawler"] = true
		sim.player["grounded"] = true
	else:
		var bot_wp: Vector3 = sim.local_to_world(lx + out_dir.x * 2.3, 0.0, lz + out_dir.y * 2.3)
		var gy: float = TerrainMath.get_height(bot_wp.x, bot_wp.z)
		sim.player["x"] = bot_wp.x
		sim.player["y"] = maxf(gy, float(sim.player["y"]))
		sim.player["z"] = bot_wp.z
		sim.player["on_crawler"] = false
		sim.player["grounded"] = (float(sim.player["y"]) <= gy + 0.35)
	sim.player["vx"] = 0.0
	sim.player["vy"] = 0.0
	sim.player["vz"] = 0.0

func exit_helm_seat() -> void:
	sim.mode = "foot"
	sim.player["helm_view_mode"] = "upper"
	reset_riding_anchor()
	# Stand squarely on the recessed forward cockpit deck right behind the Captain's Seat in exact 6-DOF!
	var stand_wp: Vector3 = crawler_rig.get_helm_exit_world_pos() if crawler_rig != null else sim.get_deck_world_pos(0.0, -0.85, -GameData.get_deck_half_l(int(sim.crawler["rows"])) - 5.6)
	sim.player["x"] = stand_wp.x
	sim.player["y"] = stand_wp.y + 0.08
	sim.player["z"] = stand_wp.z
	sim.player["vy"] = 0.0
	sim.player["on_crawler"] = true
	sim.player["in_belly"] = false
	sim.player["grounded"] = true
	halt_movement()

func reset_riding_anchor() -> void:
	_riding_body = null
	_riding_local_pos = Vector3.ZERO
	last_floor_hit_body = null

func _get_physics_space() -> PhysicsDirectSpaceState3D:
	if not use_3d_physics_collision or not is_inside_tree():
		return null
	var vp: Viewport = get_viewport()
	if vp == null:
		return null
	var w3: World3D = vp.find_world_3d()
	if w3 == null:
		return null
	return w3.direct_space_state

func _apply_legacy_crawler_carry(delta_crawler: Dictionary) -> void:
	var c_dx: float = float(delta_crawler.get("crawler_dx", 0.0))
	var c_dy: float = float(delta_crawler.get("crawler_dy", 0.0))
	var c_dz: float = float(delta_crawler.get("crawler_dz", 0.0))
	var c_dyaw: float = float(delta_crawler.get("crawler_dyaw", 0.0))
	if abs(c_dx) < 1e-7 and abs(c_dy) < 1e-7 and abs(c_dz) < 1e-7 and abs(c_dyaw) < 1e-7:
		return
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

func apply_post_rig_carry(delta_crawler: Dictionary) -> void:
	if sim == null:
		return
	if sim.mode == "helm":
		var hp: Vector3 = crawler_rig.get_helm_seat_world_pos() if crawler_rig != null else sim.get_deck_world_pos(0.0, -0.85, -GameData.get_deck_half_l(int(sim.crawler["rows"])) - 7.8)
		sim.player["x"] = hp.x
		sim.player["y"] = hp.y
		sim.player["z"] = hp.z
		sim.player["yaw"] = float(sim.player["yaw"]) + float(delta_crawler.get("crawler_dyaw", 0.0))
		sim.player["on_crawler"] = true
		sim.player["in_belly"] = false
		return

	if not bool(sim.player["on_crawler"]):
		return

	if String(sim.player.get("on_ladder_id", "")) != "":
		sim.player["yaw"] = float(sim.player["yaw"]) + float(delta_crawler.get("crawler_dyaw", 0.0))
		return

	# True 6-DOF Moving-Platform Carry: transform local boot anchor on the exact articulated
	# bay/Helm/Stair/Belly/Module AnimatableBody3D to the new frame's tilted/flexed world pose!
	if _riding_body != null and is_instance_valid(_riding_body) and _riding_body.is_inside_tree():
		var carried_wp: Vector3 = _riding_body.global_transform * _riding_local_pos
		sim.player["x"] = carried_wp.x
		sim.player["y"] = carried_wp.y
		sim.player["z"] = carried_wp.z
		sim.player["yaw"] = float(sim.player["yaw"]) + float(delta_crawler.get("crawler_dyaw", 0.0))
	else:
		_apply_legacy_crawler_carry(delta_crawler)

func try_fire_immediate() -> void:
	if not pointer_locked or camera == null:
		return
	if sim.mode == "foot":
		if String(sim.player.get("on_ladder_id", "")) != "":
			return
		var orig: Vector3 = camera.global_position + (-camera.global_transform.basis.z) * 0.65
		var fwd: Vector3 = -camera.global_transform.basis.z
		if sim.fire_player_weapon(orig, fwd):
			trigger_muzzle_vfx()
	elif sim.mode == "cannon":
		var mod: Dictionary = sim.get_module_by_id(sim.active_cannon_module_id)
		if not mod.is_empty():
			# Spawn siege shell right at the massive external barrel muzzle (lower-right of the tank vision slit)
			# aimed directly onto the gunner's tank-sight reticle!
			var cam_xf: Transform3D = camera.global_transform
			var aim_pt: Vector3 = cam_xf.origin + (-cam_xf.basis.z) * 320.0
			var cs: float = GameData.CANNON_SCALE
			var orig_c: Vector3 = cam_xf.origin + cam_xf.basis * Vector3(1.38 * cs, -1.20 * cs, -18.5)
			var fwd_c: Vector3 = (aim_pt - orig_c).normalized()
			if sim.fire_manual_cannon(orig_c, fwd_c):
				recoil = 1.0

func update_controller(dt: float, delta_crawler: Dictionary, apply_legacy_carry: bool = true) -> void:
	var safe_dt: float = minf(0.05, maxf(0.0, dt))
	sync_weapon_model()
	_sync_flashlight()

	# Decay recoil & muzzle flash
	recoil = maxf(0.0, recoil - 7.5 * safe_dt)
	if muzzle_flash_timer > 0.0:
		muzzle_flash_timer = maxf(0.0, muzzle_flash_timer - safe_dt)
		muzzle_flash_mesh.visible = muzzle_flash_timer > 0.0
		muzzle_light.light_energy = 6.5 * (muzzle_flash_timer / 0.06)
	else:
		muzzle_flash_mesh.visible = false
		muzzle_light.light_energy = 0.0

	# Moving-platform Crawler motion & rotation carry (used in standalone/unit-test calls;
	# main.gd uses zero-lag 6-DOF apply_post_rig_carry right after crawler_rig.sync_from_sim!)
	if apply_legacy_carry and bool(sim.player["on_crawler"]):
		_apply_legacy_crawler_carry(delta_crawler)

	if sim.mode == "foot":
		if String(sim.player.get("on_ladder_id", "")) != "":
			_update_ladder_climbing(safe_dt)
		else:
			_update_foot_movement(safe_dt)
		current_interact = find_interact_target()
		if firing_held and pointer_locked:
			try_fire_immediate()
	elif sim.mode == "helm":
		sim.player["vx"] = 0.0
		sim.player["vz"] = 0.0
		var turn_l: float = 1.0 if (bool(keys_held.get(KEY_A, false)) or bool(keys_held.get(KEY_LEFT, false))) else 0.0
		var turn_r: float = 1.0 if (bool(keys_held.get(KEY_D, false)) or bool(keys_held.get(KEY_RIGHT, false))) else 0.0
		sim.crawler["turn_input"] = turn_l - turn_r
		# Snap Captain squarely into the fitted ergonomic Driver's Seat (exact 6-DOF Bow Helm pose)!
		var hp: Vector3 = crawler_rig.get_helm_seat_world_pos() if crawler_rig != null else sim.get_deck_world_pos(0.0, -0.85, -GameData.get_deck_half_l(int(sim.crawler["rows"])) - 7.8)
		sim.player["x"] = hp.x
		sim.player["y"] = hp.y
		sim.player["z"] = hp.z
		sim.player["on_crawler"] = true
		sim.player["in_belly"] = false
		current_interact = {}
	elif sim.mode == "cannon":
		sim.player["vx"] = 0.0
		sim.player["vz"] = 0.0
		var mod: Dictionary = sim.get_module_by_id(sim.active_cannon_module_id)
		if mod.is_empty():
			sim.mode = "foot"
		else:
			cannon_yaw = GameSim.clamp_cannon_yaw(cannon_yaw)
			cannon_pitch = GameSim.clamp_cannon_pitch(cannon_pitch)
			mod["turret_yaw"] = cannon_yaw
			mod["turret_pitch"] = cannon_pitch
			if firing_held and pointer_locked:
				try_fire_immediate()
		current_interact = {}
	else:
		sim.player["vx"] = 0.0
		sim.player["vz"] = 0.0
		bob_amp = 0.0
		sprint_blend = 0.0
		current_interact = {}

	sync_camera_and_viewmodel(safe_dt)

func _update_ladder_climbing(dt: float) -> void:
	var lid: String = String(sim.player.get("on_ladder_id", ""))
	var ld: Dictionary = sim.get_ladder_by_id(lid)
	if ld.is_empty() or bool(ld["retracted"]):
		dismount_ladder()
		return

	var climb_in: float = (1.0 if (bool(keys_held.get(KEY_W, false)) or bool(keys_held.get(KEY_UP, false)) or bool(keys_held.get(KEY_SPACE, false))) else 0.0) \
		- (1.0 if (bool(keys_held.get(KEY_S, false)) or bool(keys_held.get(KEY_DOWN, false))) else 0.0)
	var lx: float = float(ld["lx"])
	var lz: float = float(ld["lz"])
	var out_dir: Vector2 = ld["out_dir"]
	var climb_lx: float = lx + out_dir.x * 1.05
	var climb_lz: float = lz + out_dir.y * 1.05
	var flex_g: float = sim.sample_flex_ground_y(climb_lx, climb_lz)
	var wp: Vector3 = sim.local_to_world(climb_lx, 0.0, climb_lz)
	var ground_y: float = TerrainMath.get_height(wp.x, wp.z)

	var rel_y: float = float(sim.player.get("ladder_y", GameData.DECK_HEIGHT - 1.0)) + climb_in * 7.8 * dt
	var world_y: float = flex_g + rel_y

	# Reached top railing -> step smoothly onto 4-acre top deck!
	if rel_y >= GameData.DECK_HEIGHT + 0.08 and climb_in > 0.0:
		var top_wp: Vector3 = sim.get_deck_world_pos(lx, 0.08, lz - out_dir.y * 2.2)
		sim.player["x"] = top_wp.x
		sim.player["y"] = top_wp.y
		sim.player["z"] = top_wp.z
		sim.player["on_ladder_id"] = ""
		sim.player["on_crawler"] = true
		sim.player["in_belly"] = false
		sim.player["grounded"] = true
		sim.player["vy"] = 0.0
		sim.emit_event("footstep", {"on_metal": true})
		return

	# Reached desert floor -> step onto sand!
	if world_y <= ground_y + 0.25 and climb_in < 0.0:
		var bot_wp: Vector3 = sim.local_to_world(lx + out_dir.x * 2.4, 0.0, lz + out_dir.y * 2.4)
		sim.player["x"] = bot_wp.x
		sim.player["y"] = TerrainMath.get_height(bot_wp.x, bot_wp.z)
		sim.player["z"] = bot_wp.z
		sim.player["on_ladder_id"] = ""
		sim.player["on_crawler"] = false
		sim.player["in_belly"] = false
		sim.player["grounded"] = true
		sim.player["vy"] = 0.0
		sim.emit_event("footstep", {"on_metal": false})
		return

	world_y = maxf(ground_y + 0.20, world_y)
	sim.player["ladder_y"] = world_y - flex_g
	sim.player["x"] = wp.x
	sim.player["y"] = world_y
	sim.player["z"] = wp.z
	sim.player["vx"] = 0.0
	sim.player["vy"] = 0.0
	sim.player["vz"] = 0.0
	sim.player["on_crawler"] = true
	sim.player["in_belly"] = false
	sim.player["grounded"] = true

	var hb_scale: float = float(settings.get_val("head_bob", 1.0)) if settings != null else 1.0
	if abs(climb_in) > 0.1:
		bob_amp = lerpf(bob_amp, 0.032 * hb_scale, minf(1.0, dt * 10.0))
		bob_clock += dt * 11.0
		step_timer -= dt * 1.45
		if step_timer <= 0.0:
			step_timer = 0.42
			sim.emit_event("footstep", {"on_metal": true})
	else:
		bob_amp = lerpf(bob_amp, 0.0, minf(1.0, dt * 10.0))

func _update_foot_movement(dt: float) -> void:
	var in_fwd: float = (1.0 if (bool(keys_held.get(KEY_W, false)) or bool(keys_held.get(KEY_UP, false))) else 0.0) \
		- (1.0 if (bool(keys_held.get(KEY_S, false)) or bool(keys_held.get(KEY_DOWN, false))) else 0.0)
	var in_right: float = (1.0 if (bool(keys_held.get(KEY_D, false)) or bool(keys_held.get(KEY_RIGHT, false))) else 0.0) \
		- (1.0 if (bool(keys_held.get(KEY_A, false)) or bool(keys_held.get(KEY_LEFT, false))) else 0.0)

	var move_vec := Vector2(in_right, in_fwd)
	if move_vec.length() > 1.0:
		move_vec = move_vec.normalized()

	var yaw: float = float(sim.player["yaw"])
	var world_dir_x: float = -sin(yaw) * move_vec.y + cos(yaw) * move_vec.x
	var world_dir_z: float = -cos(yaw) * move_vec.y - sin(yaw) * move_vec.x

	var base_spd: float = (10.4 if bool(sim.player["is_sprinting"]) else 6.0) * sim.get_carry_speed_multiplier()
	var target_vx: float = world_dir_x * base_spd
	var target_vz: float = world_dir_z * base_spd

	var was_grounded: bool = bool(sim.player["grounded"])
	var was_on_rig: bool = bool(sim.player["on_crawler"])
	var was_in_belly: bool = bool(sim.player.get("in_belly", false))
	var prev_px: float = float(sim.player["x"])
	var prev_py: float = float(sim.player["y"])
	var prev_pz: float = float(sim.player["z"])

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

	# Prefer real 3D triangle-tight trimesh physics when inside the SceneTree with populated BVH!
	var space: PhysicsDirectSpaceState3D = _get_physics_space()
	if space != null and _body_capsule != null:
		var probe_q := PhysicsRayQueryParameters3D.create(
			Vector3(prev_px, prev_py + 28.0, prev_pz),
			Vector3(prev_px, prev_py - 80.0, prev_pz),
			AssetLibrary.LAYER_WORLD | AssetLibrary.LAYER_CRAWLER
		)
		probe_q.hit_back_faces = true
		if not space.intersect_ray(probe_q).is_empty():
			_update_foot_movement_3d(space, dt, prev_px, prev_py, prev_pz, vx, vy, vz, was_grounded, was_on_rig, was_in_belly, jumped_this_frame)
			return

	# Analytical fallback for headless synchronous unit tests without an active physics step
	var px: float = prev_px + vx * dt
	var py: float = prev_py + vy * dt
	var pz: float = prev_pz + vz * dt

	# World circular boundary clamp
	var r_dist: float = sqrt(px * px + pz * pz)
	var max_r: float = GameData.WORLD_RADIUS - 25.0
	if r_dist > max_r:
		px = (px / r_dist) * max_r
		pz = (pz / r_dist) * max_r

	if was_on_rig:
		var pre_loc: Vector3 = sim.world_to_local(px, prev_py, pz)
		var pre_flex_ly: float = prev_py - sim.sample_flex_ground_y(pre_loc.x, pre_loc.z)
		var pre_res: Vector2 = CollisionMath.resolve_deck_collisions(
			pre_loc.x, pre_flex_ly, pre_loc.z, GameData.PLAYER_RADIUS,
			int(sim.crawler["cols"]), int(sim.crawler["rows"]), sim.modules
		)
		var pre_wp: Vector3 = sim.local_to_world(pre_res.x, pre_loc.y, pre_res.y)
		px = pre_wp.x
		pz = pre_wp.z

	var support: Dictionary = sim.get_crawler_support_y(px, pz, prev_py)
	var terrain_y: float = TerrainMath.get_height(px, pz)
	var surf_y: float = float(support["surface_y"])
	var on_surface: bool = bool(support["on_surface"])
	var is_ramp_surf: bool = bool(support.get("is_ramp", false))
	var in_belly_surf: bool = bool(support.get("in_belly", false))
	var in_interior_surf: bool = bool(support.get("in_interior", false))

	var slope_stick_rig: float = (1.35 if is_ramp_surf else 0.65) if (was_grounded and not jumped_this_frame) else 0.22
	var slope_stick_gnd: float = 0.45 if (was_grounded and not jumped_this_frame) else 0.0
	var capture_below: float = 2.40 if (was_on_rig and in_interior_surf) else 1.75

	if (was_in_belly or in_belly_surf) and was_on_rig:
		var loc_c: Vector3 = sim.world_to_local(px, py, pz)
		var belly_ceil: float = sim.sample_flex_ground_y(loc_c.x, loc_c.z) + GameData.DECK_HEIGHT - 2.25
		if py > belly_ceil:
			py = belly_ceil
			vy = minf(0.0, vy)

	var grounded: bool = false
	var on_rig: bool = false
	var in_belly: bool = false

	if on_surface and surf_y >= terrain_y - 0.5 and py >= surf_y - capture_below:
		on_rig = true
		in_belly = in_belly_surf
		if py <= surf_y + slope_stick_rig and vy <= 0.85:
			py = surf_y
			vy = 0.0
			grounded = true
		elif was_on_rig and in_interior_surf and py < surf_y:
			py = surf_y
			vy = maxf(0.0, vy)
			grounded = true
	else:
		if py <= terrain_y + slope_stick_gnd:
			py = terrain_y
			vy = 0.0
			grounded = true
		on_rig = false
		in_belly = false

	if on_rig:
		var loc: Vector3 = sim.world_to_local(px, py, pz)
		var flex_ly: float = py - sim.sample_flex_ground_y(loc.x, loc.z)
		var res_d: Vector2 = CollisionMath.resolve_deck_collisions(
			loc.x, flex_ly, loc.z, GameData.PLAYER_RADIUS,
			int(sim.crawler["cols"]), int(sim.crawler["rows"]), sim.modules
		)
		if res_d.x != loc.x or res_d.y != loc.z:
			var wp: Vector3 = sim.local_to_world(res_d.x, loc.y, res_d.y)
			px = wp.x
			pz = wp.z
			if grounded:
				var sup_after: Dictionary = sim.get_crawler_support_y(px, pz, py)
				if bool(sup_after["on_surface"]):
					py = float(sup_after["surface_y"])
					in_belly = bool(sup_after.get("in_belly", false))
	else:
		var loc_u: Vector3 = sim.world_to_local(px, py, pz)
		var flex_g_u: float = sim.sample_flex_ground_y(loc_u.x, loc_u.z)
		var flex_keel_y: float = flex_g_u + GameData.BELLY_KEEL_Y
		if py < flex_g_u + GameData.DECK_HEIGHT - 1.5:
			var hw: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
			var hl: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
			var ux: float = loc_u.x
			var uz: float = loc_u.z
			for tr_spec in GameData.get_track_row_specs(int(sim.crawler["cols"])):
				var tlx: float = float(tr_spec["lx"])
				var p_tr: Vector2 = CollisionMath.push_circle_out_of_aabb(ux, uz, GameData.PLAYER_RADIUS, tlx - 3.6, tlx + 3.6, -hl + 1.5, hl - 1.5)
				ux = p_tr.x; uz = p_tr.y
			if prev_py + GameData.PLAYER_EYE_HEIGHT <= flex_keel_y + 0.45:
				if abs(ux) < hw - 1.0 and abs(uz) < hl and py + GameData.PLAYER_EYE_HEIGHT > flex_keel_y - 0.15:
					py = minf(py, flex_keel_y - GameData.PLAYER_EYE_HEIGHT - 0.15)
					vy = minf(0.0, vy)
			if ux != loc_u.x or uz != loc_u.z:
				var wp: Vector3 = sim.local_to_world(ux, loc_u.y, uz)
				px = wp.x
				pz = wp.z

		var p_w: Vector2 = CollisionMath.resolve_world_colliders(px, py, pz, GameData.PLAYER_RADIUS, GameData.PLAYER_EYE_HEIGHT, sim.world_colliders)
		px = p_w.x
		pz = p_w.y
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

	_finalize_foot_state(dt, px, py, pz, vx, vy, vz, grounded, on_rig, in_belly)

func _update_foot_movement_3d(
	space: PhysicsDirectSpaceState3D, dt: float,
	prev_px: float, prev_py: float, prev_pz: float,
	vx: float, vy: float, vz: float,
	was_grounded: bool, was_on_rig: bool, was_in_belly: bool, jumped_this_frame: bool
) -> void:
	# 1. Sub-stepped 3D triangle-tight horizontal capsule movement & smooth wall-sliding
	var moved: Vector3 = _resolve_3d_capsule_move(
		space, Vector3(prev_px, prev_py, prev_pz), Vector3(vx * dt, 0.0, vz * dt),
		was_grounded and not jumped_this_frame
	)
	var px: float = moved.x
	var cur_y: float = moved.y
	var pz: float = moved.z

	# World circular boundary clamp
	var r_dist: float = sqrt(px * px + pz * pz)
	var max_r: float = GameData.WORLD_RADIUS - 25.0
	if r_dist > max_r:
		px = (px / r_dist) * max_r
		pz = (pz / r_dist) * max_r

	# 2. Multi-ray 3D floor support directly against the live tilted/flexed 3D meshes!
	var next_y: float = cur_y + vy * dt
	var probe_down: float = (2.40 if _riding_body == null else 1.85) if (was_grounded and not jumped_this_frame) else 0.55
	var floor_res: Dictionary = _query_3d_floor(space, px, cur_y, pz, 0.68, maxf(probe_down, cur_y - next_y + 0.45))
	var terrain_y: float = TerrainMath.get_height(px, pz)

	var grounded: bool = false
	var on_rig: bool = false
	var in_belly: bool = false
	var py: float = next_y
	var hit_body: CollisionObject3D = floor_res.get("body", null) as CollisionObject3D
	var hit_y: float = float(floor_res.get("y", -1e9))
	var hit_norm: Vector3 = floor_res.get("normal", Vector3.UP)
	var stick_margin: float = (1.15 if was_on_rig else 0.55) if (was_grounded and not jumped_this_frame) else 0.16

	# Upward headroom / ceiling check against exact tilted 3D roofs, ceilings, and Crawler keel!
	if vy > 0.0 or was_in_belly or not was_on_rig:
		var ceil_res: Dictionary = _query_3d_ceiling(space, px, cur_y, pz)
		if bool(ceil_res.get("hit", false)):
			var max_foot_y: float = float(ceil_res["y"]) - GameData.PLAYER_EYE_HEIGHT - 0.10
			if py > max_foot_y:
				py = max_foot_y
				vy = minf(0.0, vy)

	if hit_body != null and py <= hit_y + stick_margin and vy <= 0.85:
		py = hit_y
		vy = 0.0
		grounded = true
		last_floor_hit_body = hit_body
		last_floor_normal = hit_norm
		var is_crawler_hit: bool = (hit_body.collision_layer & AssetLibrary.LAYER_CRAWLER) != 0
		on_rig = is_crawler_hit
		if is_crawler_hit:
			var cpart: String = String(hit_body.get_meta("crawler_part", "deck"))
			if cpart == "belly":
				in_belly = true
			elif cpart == "stairs":
				var loc_s: Vector3 = sim.world_to_local(px, py, pz)
				in_belly = (py < sim.sample_flex_ground_y(loc_s.x, loc_s.z) + GameData.DECK_HEIGHT - 2.0)
			else:
				in_belly = false
			_riding_body = hit_body
		else:
			in_belly = false
			_riding_body = null
	else:
		# Airborne or falling below desert terrain bedrock
		if py <= terrain_y + (0.35 if (was_grounded and not jumped_this_frame) else 0.0):
			py = terrain_y
			vy = 0.0
			grounded = true
			on_rig = false
			in_belly = false
			_riding_body = null
			last_floor_hit_body = null
			last_floor_normal = TerrainMath.get_normal(px, pz)
		else:
			# Keep riding anchor while jumping cleanly above/inside the moving Crawler!
			if was_on_rig and _riding_body != null and is_instance_valid(_riding_body):
				var loc_air: Vector3 = sim.world_to_local(px, py, pz)
				var hw: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
				var hl: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
				var over_rig: bool = abs(loc_air.x) <= hw + 2.5 and loc_air.z >= -hl - 14.0 and loc_air.z <= hl + 2.5
				var above_keel: bool = py >= sim.sample_flex_ground_y(loc_air.x, loc_air.z) + GameData.BELLY_FLOOR_Y - 1.5
				if over_rig and above_keel:
					on_rig = true
					in_belly = was_in_belly
				else:
					on_rig = false
					in_belly = false
					_riding_body = null
			else:
				on_rig = false
				in_belly = false
				_riding_body = null

	# 3. Final tight 3D capsule depenetration at settled elevation py (eliminates slope-edge wall clips!)
	var final_pos: Vector3 = _depenetrate_3d_capsule(space, Vector3(px, py, pz), 3)
	px = final_pos.x
	pz = final_pos.z

	# Update 6-DOF local boot anchor on the exact articulated Crawler body we are standing/jumping on!
	if on_rig and _riding_body != null and is_instance_valid(_riding_body) and _riding_body.is_inside_tree():
		_riding_local_pos = _riding_body.global_transform.affine_inverse() * Vector3(px, py, pz)
	elif not on_rig:
		_riding_body = null

	_finalize_foot_state(dt, px, py, pz, vx, vy, vz, grounded, on_rig, in_belly)

func _query_3d_floor(space: PhysicsDirectSpaceState3D, px: float, py: float, pz: float, step_up: float, probe_down: float) -> Dictionary:
	var best_y: float = -1e9
	var best_norm: Vector3 = Vector3.UP
	var best_body: CollisionObject3D = null
	var offsets := [
		Vector2(0.0, 0.0),
		Vector2(0.26, 0.0),
		Vector2(-0.26, 0.0),
		Vector2(0.0, 0.26),
		Vector2(0.0, -0.26),
	]
	for off in offsets:
		var from_p := Vector3(px + off.x, py + step_up, pz + off.y)
		var to_p := Vector3(px + off.x, py - probe_down, pz + off.y)
		var rq := PhysicsRayQueryParameters3D.create(from_p, to_p, AssetLibrary.LAYER_ALL_SOLID)
		rq.hit_from_inside = false
		rq.hit_back_faces = true
		var hit: Dictionary = space.intersect_ray(rq)
		if hit.is_empty():
			continue
		var col_obj: Object = hit.get("collider", null)
		if not (col_obj is CollisionObject3D):
			continue
		var body := col_obj as CollisionObject3D
		if String(body.get_meta("entity_part", "")) == "enemy":
			continue
		var nrm: Vector3 = hit["normal"]
		if nrm.y < 0.44:
			continue
		var hy: float = (hit["position"] as Vector3).y
		if hy > py + 0.64:
			continue
		if hy > best_y:
			best_y = hy
			best_norm = nrm
			best_body = body
	return {"body": best_body, "y": best_y, "normal": best_norm}

func _query_3d_ceiling(space: PhysicsDirectSpaceState3D, px: float, py: float, pz: float) -> Dictionary:
	var from_p := Vector3(px, py + 0.48, pz)
	var to_p := Vector3(px, py + GameData.PLAYER_EYE_HEIGHT + 0.22, pz)
	var rq := PhysicsRayQueryParameters3D.create(from_p, to_p, AssetLibrary.LAYER_WORLD | AssetLibrary.LAYER_CRAWLER)
	rq.hit_from_inside = false
	rq.hit_back_faces = true
	var hit: Dictionary = space.intersect_ray(rq)
	if hit.is_empty():
		return {"hit": false}
	var nrm: Vector3 = hit["normal"]
	if nrm.y < -0.30 or abs(nrm.y) > 0.45:
		return {"hit": true, "y": (hit["position"] as Vector3).y}
	return {"hit": false}

func _resolve_3d_capsule_move(space: PhysicsDirectSpaceState3D, start_pos: Vector3, horiz_delta: Vector3, follow_slope: bool) -> Vector3:
	var cur: Vector3 = start_pos
	var dist: float = Vector2(horiz_delta.x, horiz_delta.z).length()
	var n_sub: int = clampi(int(ceil(dist / 0.22)), 1, 4) if dist > 1e-5 else 1
	var step_v: Vector3 = horiz_delta / float(n_sub)
	for _si in range(n_sub):
		cur.x += step_v.x
		cur.z += step_v.z
		cur = _depenetrate_3d_capsule(space, cur, 5)
		if follow_slope and n_sub > 1:
			var rq := PhysicsRayQueryParameters3D.create(
				Vector3(cur.x, cur.y + 0.65, cur.z),
				Vector3(cur.x, cur.y - 0.65, cur.z),
				AssetLibrary.LAYER_WORLD | AssetLibrary.LAYER_CRAWLER
			)
			rq.hit_back_faces = true
			var hit: Dictionary = space.intersect_ray(rq)
			if not hit.is_empty() and (hit["normal"] as Vector3).y >= 0.44:
				var hy: float = (hit["position"] as Vector3).y
				if hy <= cur.y + 0.58 and hy >= cur.y - 0.58:
					cur.y = hy
	return cur

func _depenetrate_3d_capsule(space: PhysicsDirectSpaceState3D, foot_pos: Vector3, max_iters: int) -> Vector3:
	var cur: Vector3 = foot_pos
	var sq := PhysicsShapeQueryParameters3D.new()
	sq.shape = _body_capsule
	sq.collision_mask = AssetLibrary.LAYER_ALL_SOLID
	sq.margin = 0.004
	# Capsule radius=0.36, height=1.24 -> center at foot_y + 1.12 => bottom at +0.50m (clears steps/slopes!), top at +1.74m!
	for _it in range(max_iters):
		sq.transform = Transform3D(Basis.IDENTITY, Vector3(cur.x, cur.y + 1.12, cur.z))
		var pts: Array[Vector3] = space.collide_shape(sq, 16)
		if pts.size() < 2:
			break
		var best_push := Vector3.ZERO
		var best_len_sq: float = 0.0
		var i: int = 0
		while i + 1 < pts.size():
			var sep: Vector3 = pts[i + 1] - pts[i]
			var slen: float = sep.length()
			if slen > 1e-5:
				var dir: Vector3 = sep / slen
				# Ignore walkable floor contacts pushing mostly UP (>0.68) and flat overhead ceilings (<-0.68)
				if abs(dir.y) <= 0.68:
					var h_push := Vector3(sep.x, 0.0, sep.z)
					var hl2: float = h_push.length_squared()
					if hl2 > best_len_sq:
						best_len_sq = hl2
						best_push = h_push
			i += 2
		if best_len_sq < 1e-7:
			break
		var push_len: float = sqrt(best_len_sq)
		if push_len > 0.45:
			best_push = best_push * (0.45 / push_len)
		cur.x += best_push.x * 1.03
		cur.z += best_push.z * 1.03
	return cur

func _finalize_foot_state(dt: float, px: float, py: float, pz: float, vx: float, vy: float, vz: float, grounded: bool, on_rig: bool, in_belly: bool) -> void:
	sim.player["x"] = px
	sim.player["y"] = py
	sim.player["z"] = pz
	sim.player["vx"] = vx
	sim.player["vy"] = vy
	sim.player["vz"] = vz
	sim.player["grounded"] = grounded
	sim.player["on_crawler"] = on_rig
	sim.player["in_belly"] = in_belly

	# Head bob & footsteps
	var speed_h: float = sqrt(vx * vx + vz * vz)
	var hb_scale: float = float(settings.get_val("head_bob", 1.0)) if settings != null else 1.0
	sprint_blend = lerpf(sprint_blend, 1.0 if bool(sim.player["is_sprinting"]) else 0.0, minf(1.0, dt * 10.0))
	if grounded and speed_h > 0.6:
		bob_amp = lerpf(bob_amp, (0.045 + sprint_blend * 0.035) * hb_scale, minf(1.0, dt * 12.0))
		bob_clock += dt * (8.5 + sprint_blend * 4.5)
		step_timer -= dt * (1.0 + sprint_blend * 0.55)
		if step_timer <= 0.0:
			step_timer = 0.46
			sim.emit_event("footstep", {"on_metal": on_rig})
	else:
		bob_amp = lerpf(bob_amp, 0.0, minf(1.0, dt * 12.0))
		step_timer = minf(step_timer, 0.08)

func sync_camera_and_viewmodel(_dt: float) -> void:
	if camera == null or sim == null:
		return
	var shake_scale: float = float(settings.get_val("camera_shake", 0.85)) if settings != null else 0.85
	var trauma: float = clampf(float(sim.crawler.get("shake_trauma", 0.0)), 0.0, 1.0)
	var shake: float = trauma * trauma * shake_scale
	var t_s: float = sim.total_time
	var shake_off := Vector3(sin(t_s * 47.0), cos(t_s * 53.0), sin(t_s * 39.0)) * (0.24 * shake)
	var shake_rot := Vector3(cos(t_s * 43.0) * 0.028 * shake, sin(t_s * 51.0) * 0.024 * shake, sin(t_s * 61.0) * 0.032 * shake)

	match sim.mode:
		"title":
			var ang: float = Time.get_ticks_msec() * 0.00014
			var cx: float = float(sim.crawler["x"])
			var cy: float = float(sim.crawler["y"])
			var cz: float = float(sim.crawler["z"])
			var cam_p := Vector3(cx + cos(ang) * 195.0, cy + 84.0, cz + sin(ang) * 195.0)
			if camera.is_inside_tree():
				camera.look_at_from_position(cam_p, Vector3(cx, cy + 16.0, cz), Vector3.UP)
			else:
				camera.position = cam_p
			viewmodel_root.visible = false
		"build":
			var hw: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
			var hl: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
			var dist_back: float = maxf(hw, hl) * 2.0 * 0.92 + 24.0
			var eye: Vector3 = sim.local_to_world(0.0, GameData.DECK_HEIGHT + dist_back * 0.94, dist_back * 0.68)
			var look_t: Vector3 = sim.local_to_world(0.0, GameData.DECK_HEIGHT + 2.0, 0.0)
			if camera.is_inside_tree():
				camera.look_at_from_position(eye, look_t, Vector3.UP)
			else:
				camera.position = eye
			viewmodel_root.visible = false
		"cannon":
			var mod: Dictionary = sim.get_module_by_id(sim.active_cannon_module_id)
			var anchor: Node3D = crawler_rig.get_cannon_cockpit_anchor(sim.active_cannon_module_id) if crawler_rig != null else null
			if anchor != null:
				# Exact 1:1 Gunner Eye inside the 3D Riveted Old-Tank Vision-Slit Compartment (ZERO clipping!)
				var axf: Transform3D = _get_world_xf(anchor)
				var recoil_back: Vector3 = axf.basis * Vector3(0.0, recoil * 0.012, recoil * 0.065)
				var target_xf := Transform3D(axf.basis, axf.origin + recoil_back + shake_off * 0.09)
				if camera.is_inside_tree():
					camera.global_transform = target_xf
				else:
					camera.transform = target_xf
			elif not mod.is_empty():
				var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), int(sim.crawler["cols"]), int(sim.crawler["rows"]))
				var seat: Vector3 = sim.get_deck_world_pos(tc.x, 17.5, tc.y)
				camera.position = seat + shake_off * 0.25
				var world_yaw: float = float(sim.crawler["yaw"]) + float(int(mod["rotation"])) * PI * 0.5 + cannon_yaw
				camera.rotation = Vector3(cannon_pitch + recoil * 0.03, world_yaw, 0.0) + shake_rot * 0.35
			viewmodel_root.visible = false
		"helm":
			var vmode: String = String(sim.player.get("helm_view_mode", "upper"))
			if vmode == "lower":
				# Underbelly Chin Glass Cupola view locked 1:1 to exact 6-DOF Bow Helm pose!
				var low_wp: Vector3 = crawler_rig.get_helm_lower_view_world_pos() if crawler_rig != null else sim.get_deck_world_pos(0.0, -2.55, -GameData.get_deck_half_l(int(sim.crawler["rows"])) - 10.8)
				camera.position = low_wp + shake_off
			else:
				# Fitted Captain's Driver Seat panoramic above-deck & under-floor view!
				camera.position = Vector3(float(sim.player["x"]), float(sim.player["y"]) + 1.42, float(sim.player["z"])) + shake_off
			camera.rotation = Vector3(float(sim.player["pitch"]), float(sim.player["yaw"]), 0.0) + shake_rot
			viewmodel_root.visible = false
		_:
			var eye_h: float = GameData.PLAYER_EYE_HEIGHT
			var bob_y: float = sin(bob_clock) * bob_amp if sim.mode == "foot" else 0.0
			camera.position = Vector3(float(sim.player["x"]), float(sim.player["y"]) + eye_h + bob_y, float(sim.player["z"])) + shake_off
			camera.rotation = Vector3(float(sim.player["pitch"]), float(sim.player["yaw"]), 0.0) + shake_rot
			viewmodel_root.visible = (sim.mode == "foot" and String(sim.player.get("on_ladder_id", "")) == "")
			if viewmodel_root.visible:
				var sway_x: float = cos(bob_clock * 0.5) * bob_amp * 0.45
				var sway_y: float = abs(sin(bob_clock)) * bob_amp * 0.4
				var rel_drop: float = -0.18 if float(sim.player["reload_timer"]) > 0.0 else 0.0
				viewmodel_root.position = Vector3(0.28 + sway_x, -0.24 - sway_y + rel_drop, -0.46 + recoil * 0.08)
				viewmodel_root.rotation = Vector3(recoil * 0.16, 0.0, 0.0)

func _get_world_xf(n: Node3D) -> Transform3D:
	if n.is_inside_tree():
		return n.global_transform
	var xf: Transform3D = n.transform
	var p: Node = n.get_parent()
	while p != null and p is Node3D:
		xf = (p as Node3D).transform * xf
		p = p.get_parent()
	return xf

func find_interact_target() -> Dictionary:
	if String(sim.player.get("on_ladder_id", "")) != "":
		return {"kind": "ladder_dismount", "id": String(sim.player["on_ladder_id"]), "prompt": "[W/S] Climb Ladder · [E] Step Off"}

	var px: float = float(sim.player["x"])
	var py: float = float(sim.player["y"])
	var pz: float = float(sim.player["z"])
	var on_rig: bool = bool(sim.player["on_crawler"])
	var in_belly: bool = bool(sim.player.get("in_belly", false))

	# Priority 0a: Physical Lootable Corpses & Wrecks (Enemies no longer auto-loot!)
	var best_cp: Dictionary = {}
	var best_cp_d: float = 6.2
	for cp in sim.corpse_loots:
		if bool(cp.get("looted", false)):
			continue
		if abs(py - float(cp["y"])) < 3.6:
			var d: float = Vector2(px - float(cp["x"]), pz - float(cp["z"])).length()
			if d < best_cp_d:
				best_cp_d = d
				best_cp = cp
	if not best_cp.is_empty():
		var cnt: int = (best_cp["container"]["items"] as Array).size() if best_cp.has("container") else 0
		return {"kind": "corpse", "id": String(best_cp["id"]), "prompt": "[E] Loot Fallen %s (%d items)" % [String(best_cp["name"]), cnt]}

	# Priority 0b: Deployed 3D Backpacks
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

		# Priority 1a: Belly Engine Room Sea-of-Thieves Repair Stations
		if in_belly or flex_loc.y < GameData.DECK_HEIGHT - 2.0:
			var best_st: Dictionary = {}
			var best_sd: float = 7.2
			for st in sim.engine_stations:
				var d: float = Vector2(loc.x - float(st["lx"]), loc.z - float(st["lz"])).length()
				if d < best_sd:
					best_sd = d
					best_st = st
			if not best_st.is_empty():
				var st_id: String = String(best_st["id"])
				var st_name: String = String(best_st["name"])
				var is_brk: bool = bool(best_st.get("broken", false))
				var is_dmg: bool = bool(best_st["damaged"]) or is_brk
				if is_dmg:
					var active_rep: bool = (sim.active_repair_station_id == st_id)
					if is_brk:
						var o_dur: int = int(round(float(best_st.get("overhaul_time", 9.0))))
						var p_txt: String = "PARTS FITTED · %ds" % o_dur if bool(best_st.get("parts_committed", false)) else "%s · %ds" % [GameSim.format_cost_short(best_st.get("overhaul_cost", {})), o_dur]
						return {
							"kind": "engine_station", "id": st_id, "damaged": true, "broken": true,
							"prompt": ("[E] Pause Overhaul on %s" % st_name) if active_rep else ("[E] Overhaul BROKEN %s (0%% HP · %s)" % [st_name, p_txt]),
						}
					var hp_pct: int = int(round(100.0 * float(best_st["hp"]) / maxf(1.0, float(best_st["max_hp"]))))
					return {
						"kind": "engine_station", "id": st_id, "damaged": true, "broken": false,
						"prompt": ("[E] Pause Wrenching %s" % st_name) if active_rep else ("[E] Wrench Repair %s (%d%% HP · Free · Fast)" % [st_name, hp_pct]),
					}
				else:
					return {
						"kind": "engine_station", "id": st_id, "damaged": false, "broken": false,
						"prompt": "[E] Inspect %s (ONLINE · 100%%)" % st_name,
					}
			return {}

		# Priority 1b: Fitted Captain's Helm Driver Seat
		if flex_loc.distance_to(sim.get_helm_seat_local_pos() + Vector3(0.0, 1.0, 0.0)) < 4.8:
			return {"kind": "helm", "prompt": "[E] Sit in Captain's Helm Seat (Throttle · Steer · [C] Underbelly View)"}

		# Priority 1c: Live Marine-Brass Radar Panel beside Driver's Seat
		if flex_loc.distance_to(sim.get_helm_radar_local_pos()) < 3.6:
			return {"kind": "radar", "prompt": "[E] Inspect Helm Basin Radar & Contracts [TAB]"}

		# Priority 1d: Front Boarding Ladder Retract/Release Winch Levers
		for ld in sim.ladders:
			if not bool(ld["retractable"]):
				continue
			var lv_pos := Vector3(float(ld["lever_lx"]), GameData.DECK_HEIGHT + 0.8, float(ld["lever_lz"]))
			if flex_loc.distance_to(lv_pos) < 4.2:
				var act: String = "Lower" if bool(ld["retracted"]) else "Retract"
				return {"kind": "ladder_lever", "id": String(ld["id"]), "prompt": "[E] %s %s (Boarding Safety Lever)" % [act, String(ld["name"])]}

		# Priority 1e: Top Entry of all 4 Boarding Ladders
		for ld in sim.ladders:
			var top_pos := Vector3(float(ld["lx"]), GameData.DECK_HEIGHT, float(ld["lz"]))
			if Vector2(loc.x - top_pos.x, loc.z - top_pos.z).length() < 4.0:
				if bool(ld["retracted"]):
					return {"kind": "ladder_retracted", "id": String(ld["id"]), "prompt": "%s is RETRACTED — Pull Deck Lever to Lower" % String(ld["name"])}
				return {"kind": "ladder", "id": String(ld["id"]), "from_top": true, "prompt": "[E] Climb Down %s" % String(ld["name"])}

		# Priority 1f: Deck Cargo Intake Locker
		if flex_loc.distance_to(sim.get_cargo_locker_local_pos() + Vector3(0.0, 0.8, 0.0)) < 4.6:
			return {"kind": "cargo_locker", "prompt": "[E] Open Deck Cargo Intake Locker"}

		var cols: int = int(sim.crawler["cols"])
		var rows: int = int(sim.crawler["rows"])
		# Priority 2a: Under-Construction Scaffolding
		var best_scaf: Dictionary = {}
		var best_scaf_d: float = 21.0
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
				"prompt": ("[E] Pause Welding %s" if active else "[E] Weld & Construct %s") % String(def["name"]),
			}

		# Priority 2b: Completed Deck Modules (Interactive OR Damaged/Broken for 2-Tier Repair!)
		var best_mod: Dictionary = {}
		var best_mod_d: float = 21.5
		for mod in sim.modules:
			if not bool(mod["completed"]):
				continue
			var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
			var is_dmg_m: bool = sim.is_module_damaged(mod)
			if String(def["interact_prompt"]) == "" and mod["type"] != "cargo" and not is_dmg_m:
				continue
			var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)
			var d: float = Vector2(loc.x, loc.z).distance_to(tc)
			if d < best_mod_d:
				best_mod_d = d
				best_mod = mod
		if not best_mod.is_empty():
			var def: Dictionary = GameData.MODULE_DEFS[best_mod["type"]]
			var mid: String = String(best_mod["id"])
			var mname: String = String(def["name"])
			var is_brk_m: bool = bool(best_mod.get("broken", false))
			var is_dmg_m: bool = sim.is_module_damaged(best_mod)
			var active_rm: bool = (sim.active_repair_module_id == mid)
			if is_brk_m:
				var o_dur: int = int(round(sim.get_module_repair_time(best_mod)))
				var o_cost: Dictionary = GameSim.get_module_overhaul_cost(String(best_mod["type"]))
				var p_txt: String = "PARTS FITTED · %ds" % o_dur if bool(best_mod.get("parts_committed", false)) else "%s · %ds" % [GameSim.format_cost_short(o_cost), o_dur]
				return {
					"kind": "module", "id": mid, "mod_type": best_mod["type"],
					"damaged": true, "broken": true, "repair_only": true,
					"prompt": ("[E] Pause Overhaul on %s" % mname) if active_rm else ("[E] Overhaul BROKEN %s (0%% HP · %s)" % [mname, p_txt]),
				}
			if is_dmg_m:
				var hp_pct: int = int(round(100.0 * float(best_mod["hp"]) / maxf(1.0, float(best_mod["max_hp"]))))
				var base_p: String = String(def["interact_prompt"])
				if base_p == "" and best_mod["type"] != "cargo":
					return {
						"kind": "module", "id": mid, "mod_type": best_mod["type"],
						"damaged": true, "broken": false, "repair_only": true,
						"prompt": ("[E] Pause Wrenching %s" % mname) if active_rm else ("[E] Wrench Repair %s (%d%% HP · Free · Fast)" % [mname, hp_pct]),
					}
				var w_tag: String = ("[T] Pause Wrenching" if active_rm else "[T] Wrench Repair (%d%% · Free)" % hp_pct)
				return {
					"kind": "module", "id": mid, "mod_type": best_mod["type"],
					"damaged": true, "broken": false, "repair_only": false,
					"prompt": "%s  |  %s" % [base_p, w_tag],
				}
			return {"kind": "module", "id": mid, "mod_type": best_mod["type"], "damaged": false, "broken": false, "repair_only": false, "prompt": String(def["interact_prompt"])}

		# Priority 3: Empty Buildable Deck Plot Pad
		var plot: Vector2i = sim.get_tile_at_local(loc.x, loc.z)
		if plot.x >= 0 and sim.get_module_at(plot.x, plot.y).is_empty():
			return {"kind": "empty_plot", "plot": plot, "prompt": "[E] Build on Deck Plot (%d, %d)" % [plot.x + 1, plot.y + 1]}
	else:
		# Priority 1-Ground: Bottom of all 4 Boarding Ladders!
		var loc_g: Vector3 = sim.world_to_local(px, py, pz)
		for ld in sim.ladders:
			var out_dir: Vector2 = ld["out_dir"]
			var bot_lx: float = float(ld["lx"]) + out_dir.x * 1.1
			var bot_lz: float = float(ld["lz"]) + out_dir.y * 1.1
			if Vector2(loc_g.x - bot_lx, loc_g.z - bot_lz).length() < 4.8:
				if bool(ld["retracted"]):
					return {"kind": "ladder_retracted", "id": String(ld["id"]), "prompt": "%s RETRACTED UP! (Boarding Blocked)" % String(ld["name"])}
				return {"kind": "ladder", "id": String(ld["id"]), "from_top": false, "prompt": "[E] Climb Up %s" % String(ld["name"])}

	# Priority 4: Searchable Desert Caches
	var best_n: Dictionary = {}
	var best_nd: float = 5.4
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
