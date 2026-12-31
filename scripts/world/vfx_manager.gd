class_name VfxManager
extends Node3D

## Cycles 3D Volumetric VFX Manager for Godot 4.8 Forward+.
## Drives animated 4x4 fireball explosions, expanding shockwaves, welding/impact sparks,
## diesel exhaust plumes, tread sand wakes, and pooled OmniLight3D impact flashes.

var assets: AssetLibrary

var _active_billboards: Array[Dictionary] = []
var _active_lights: Array[Dictionary] = []
var _exhaust_timer: float = 0.0
var _dust_timer: float = 0.0
var _quad_mesh: QuadMesh

func setup(p_assets: AssetLibrary) -> void:
	assets = p_assets
	_quad_mesh = QuadMesh.new()
	_quad_mesh.size = Vector2(1.0, 1.0)

func spawn_explosion(pos: Vector3, scale_f: float = 1.0) -> void:
	# 1. Animated 4x4 Cycles Explosion Flipbook
	var mi := MeshInstance3D.new()
	mi.mesh = _quad_mesh
	mi.global_position = pos + Vector3(0.0, 0.8 * scale_f, 0.0)
	mi.scale = Vector3.ONE * (4.5 * scale_f)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var mat := StandardMaterial3D.new()
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.92, 0.78, 1.0)
	if assets.vfx_textures.get("explosion_flipbook") != null:
		mat.albedo_texture = assets.vfx_textures["explosion_flipbook"]
	mat.uv1_scale = Vector3(0.25, 0.25, 1.0)
	mi.material_override = mat
	add_child(mi)

	_active_billboards.append({
		"node": mi, "mat": mat, "kind": "flipbook",
		"age": 0.0, "life": 0.72, "vel": Vector3(0.0, 1.6, 0.0),
		"start_scale": 3.8 * scale_f, "end_scale": 7.5 * scale_f,
	})

	# 2. Ground Shockwave Ring
	var ring := MeshInstance3D.new()
	ring.mesh = _quad_mesh
	ring.global_position = pos + Vector3(0.0, 0.35, 0.0)
	ring.rotation.x = -PI * 0.5
	ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var rmat := StandardMaterial3D.new()
	rmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	rmat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	rmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rmat.cull_mode = BaseMaterial3D.CULL_DISABLED
	rmat.albedo_color = Color(1.0, 0.76, 0.36, 0.95)
	if assets.vfx_textures.get("shockwave_ring") != null:
		rmat.albedo_texture = assets.vfx_textures["shockwave_ring"]
	ring.material_override = rmat
	add_child(ring)

	_active_billboards.append({
		"node": ring, "mat": rmat, "kind": "ring",
		"age": 0.0, "life": 0.45, "vel": Vector3.ZERO,
		"start_scale": 1.5 * scale_f, "end_scale": 14.0 * scale_f,
	})

	# 3. Rising Volumetric Smoke Plume
	for _i in range(3):
		spawn_smoke(
			pos + Vector3(randf_range(-1.2, 1.2), randf_range(0.5, 1.8), randf_range(-1.2, 1.2)),
			Vector3(randf_range(-1.2, 1.2), randf_range(2.2, 4.2), randf_range(-1.2, 1.2)),
			3.2 * scale_f, 1.8, Color(0.28, 0.24, 0.20, 0.78)
		)

	# 4. Spark shower + Flash Light
	spawn_sparks(pos, 10, scale_f)
	spawn_flash_light(pos + Vector3(0.0, 1.5, 0.0), Color(1.0, 0.56, 0.16), 9.0 * scale_f, 24.0 * scale_f, 0.36)

func spawn_sparks(pos: Vector3, count: int = 6, scale_f: float = 1.0) -> void:
	for _i in range(count):
		var mi := MeshInstance3D.new()
		mi.mesh = _quad_mesh
		mi.global_position = pos
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var mat := StandardMaterial3D.new()
		mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color(1.0, 0.80, 0.32, 1.0)
		if assets.vfx_textures.get("spark_streak") != null:
			mat.albedo_texture = assets.vfx_textures["spark_streak"]
		mi.material_override = mat
		add_child(mi)
		var v := Vector3(randf_range(-7.5, 7.5), randf_range(2.5, 9.5), randf_range(-7.5, 7.5)) * scale_f
		_active_billboards.append({
			"node": mi, "mat": mat, "kind": "spark",
			"age": 0.0, "life": randf_range(0.22, 0.48), "vel": v,
			"start_scale": 0.55 * scale_f, "end_scale": 0.12 * scale_f,
		})

func spawn_smoke(pos: Vector3, vel: Vector3, base_scale: float = 2.6, life: float = 2.2, col: Color = Color(0.32, 0.29, 0.26, 0.55)) -> void:
	if _active_billboards.size() > 140:
		return
	var mi := MeshInstance3D.new()
	mi.mesh = _quad_mesh
	mi.global_position = pos
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var mat := StandardMaterial3D.new()
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = col
	if assets.vfx_textures.get("smoke_puff") != null:
		mat.albedo_texture = assets.vfx_textures["smoke_puff"]
	mi.material_override = mat
	add_child(mi)
	_active_billboards.append({
		"node": mi, "mat": mat, "kind": "smoke",
		"age": 0.0, "life": life, "vel": vel,
		"start_scale": base_scale, "end_scale": base_scale * 2.8,
		"base_alpha": col.a,
	})

func spawn_flash_light(pos: Vector3, col: Color, energy: float, rng: float, life: float) -> void:
	if _active_lights.size() >= 6:
		return
	var l := OmniLight3D.new()
	l.global_position = pos
	l.light_color = col
	l.light_energy = energy
	l.omni_range = rng
	add_child(l)
	_active_lights.append({"light": l, "age": 0.0, "life": life, "energy": energy})

func update_vfx(dt: float, sim: GameSim, crawler_rig: CrawlerRig) -> void:
	var spd: float = abs(float(sim.crawler["speed"]))
	var yaw_rate: float = abs(float(sim.crawler.get("yaw_rate", 0.0)))
	var wa: float = float(sim.weather["wind_angle"])
	var wind := Vector3(cos(wa), 0.0, sin(wa)) * (1.8 + float(sim.weather["intensity"]) * 8.0)

	# 1. Rear Smoke Stacks — ONLY plume when burning gasoline/biofuel AND engine is running!
	# Completely turned off when driving on solar/fusion energy or when the engine is off.
	if sim.is_exhaust_smoke_active():
		_exhaust_timer -= dt
		if _exhaust_timer <= 0.0:
			var strength: float = sim.get_exhaust_plume_strength()
			var load_t: float = clampf((strength - 0.45) / 0.80, 0.0, 1.0)
			_exhaust_timer = lerpf(0.24, 0.11, load_t)
			var is_bio: bool = String(sim.crawler["fuel_mode"]) == "biofuel"
			var smoke_col: Color = Color(0.28, 0.23, 0.17, clampf(0.42 + strength * 0.18, 0.40, 0.66)) if is_bio \
				else Color(0.13, 0.12, 0.11, clampf(0.48 + strength * 0.22, 0.46, 0.76))
			for ep in crawler_rig.get_exhaust_world_positions():
				var rise: float = 3.8 + strength * 2.4 + spd * 0.35
				var jitter := Vector3(randf_range(-0.45, 0.45), randf_range(-0.2, 0.4), randf_range(-0.45, 0.45))
				spawn_smoke(ep, Vector3(0.0, rise, 0.0) + wind * 0.48 + jitter, 1.9 + strength * 1.15, 2.7 + strength * 0.6, smoke_col)
				if not is_bio and strength >= 1.15 and randf() < 0.22:
					spawn_sparks(ep, 1, 0.45)
	else:
		# Reset so combustion stacks fire immediately the instant gas/biofuel throttle engages
		_exhaust_timer = 0.04

	# 2. Ground-Colliding Tank Track Sand Wakes & Heavy Dune-Impact Dust Bursts
	for imp in crawler_rig.consume_bogie_impact_dust():
		var s: float = float(imp["strength"])
		spawn_smoke(imp["pos"], Vector3(randf_range(-2.2, 2.2), 2.2 + s * 1.4, randf_range(-2.2, 2.2)) + wind * 0.25, 3.2 + s * 1.5, 1.7, Color(0.74, 0.54, 0.32, 0.46))

	_dust_timer -= dt
	if _dust_timer <= 0.0:
		_dust_timer = 0.22 if spd > 2.0 else 0.34
		if spd > 0.35 or yaw_rate > 0.03:
			for dp in crawler_rig.get_bogie_dust_world_positions():
				spawn_smoke(dp, Vector3(randf_range(-1.8, 1.8), 1.8 + spd * 0.12, randf_range(-1.8, 1.8)) + wind * 0.22, 3.4 + spd * 0.18, 1.7, Color(0.76, 0.56, 0.34, 0.38))

	# Update billboards
	for i in range(_active_billboards.size() - 1, -1, -1):
		var b: Dictionary = _active_billboards[i]
		b["age"] = float(b["age"]) + dt
		var t: float = float(b["age"]) / maxf(0.01, float(b["life"]))
		var node: MeshInstance3D = b["node"]
		var mat: StandardMaterial3D = b["mat"]
		if t >= 1.0:
			node.queue_free()
			_active_billboards.remove_at(i)
			continue
		var vel: Vector3 = b["vel"]
		if b["kind"] == "spark":
			vel.y -= 18.0 * dt
			b["vel"] = vel
		node.global_position += vel * dt
		var sc: float = lerpf(float(b["start_scale"]), float(b["end_scale"]), t)
		node.scale = Vector3.ONE * sc
		match String(b["kind"]):
			"flipbook":
				var frame: int = clampi(int(floor(t * 16.0)), 0, 15)
				var col_i: int = frame % 4
				var row_i: int = frame / 4
				mat.uv1_offset = Vector3(float(col_i) * 0.25, float(row_i) * 0.25, 0.0)
				mat.albedo_color.a = clampf(1.0 - maxf(0.0, t - 0.65) / 0.35, 0.0, 1.0)
			"ring", "spark":
				mat.albedo_color.a = 1.0 - t
			"smoke":
				mat.albedo_color.a = float(b.get("base_alpha", 0.5)) * (1.0 - t)

	# Update pooled lights
	for i in range(_active_lights.size() - 1, -1, -1):
		var item: Dictionary = _active_lights[i]
		item["age"] = float(item["age"]) + dt
		var t: float = float(item["age"]) / maxf(0.01, float(item["life"]))
		var l: OmniLight3D = item["light"]
		if t >= 1.0:
			l.queue_free()
			_active_lights.remove_at(i)
		else:
			l.light_energy = float(item["energy"]) * (1.0 - t)
