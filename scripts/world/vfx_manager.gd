class_name VfxManager
extends Node3D

## Cycles 3D Volumetric VFX + Real RigidBody3D Physics Debris Manager for Godot 4.8 Forward+.
## - Real Godot RigidBody3D tumbling iron & sandstone chunks colliding with dunes & Crawler deck
## - Twin massive rear stern turbine exhaust plumes (horizontal aft jet, strictly burnable fuel only!)
## - Damaged Belly Engine Room fire/smoke/spark hazard VFX
## - Animated 4x4 fireball explosions, expanding shockwaves, sparks, track sand wakes & dynamic lights

const MAX_RIGID_DEBRIS: int = 32
const MAX_EXHAUST_CLOUDS: int = 140

var assets: AssetLibrary

var _active_billboards: Array[Dictionary] = []
var _active_exhaust_clouds: Array[Dictionary] = []
var _active_lights: Array[Dictionary] = []
var _active_debris: Array[Dictionary] = []
var _exhaust_timer: float = 0.0
var _dust_timer: float = 0.0
var _engine_fx_timer: float = 0.0
var _quad_mesh: QuadMesh
var _cloud_mesh: ArrayMesh
var _exhaust_cloud_shader: Shader
var _debris_box_mesh: BoxMesh
var _debris_metal_mat: StandardMaterial3D
var _debris_rock_mat: StandardMaterial3D

func setup(p_assets: AssetLibrary) -> void:
	assets = p_assets
	_quad_mesh = QuadMesh.new()
	_quad_mesh.size = Vector2(1.0, 1.0)
	_cloud_mesh = _build_volumetric_cloud_mesh()
	_exhaust_cloud_shader = load("res://shaders/exhaust_cloud.gdshader") as Shader

	_debris_box_mesh = BoxMesh.new()
	_debris_box_mesh.size = Vector3.ONE
	_debris_metal_mat = assets.make_pbr_material("metal_rust", Vector3.ONE, Color(0.58, 0.42, 0.34), 1.15)
	_debris_rock_mat = assets.make_pbr_material("rock_sandstone", Vector3.ONE, Color(0.76, 0.62, 0.46), 1.2)

func _build_volumetric_cloud_mesh() -> ArrayMesh:
	# Sculpt a 5-lobe cauliflower-style 3D volumetric cloud volume (NOT a flat 2D sprite!)
	# so exhaust clouds look dense, organic, and 3D-shaded from every angle & distance!
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var lobes: Array[Array] = [
		[Vector3(0.0, 0.0, 0.0), Vector3(0.62, 0.56, 0.62)],
		[Vector3(0.36, 0.16, 0.18), Vector3(0.46, 0.42, 0.44)],
		[Vector3(-0.34, 0.12, -0.20), Vector3(0.48, 0.44, 0.46)],
		[Vector3(0.08, 0.34, -0.24), Vector3(0.44, 0.42, 0.42)],
		[Vector3(-0.14, -0.20, 0.32), Vector3(0.44, 0.38, 0.44)],
	]
	var base_sph := SphereMesh.new()
	base_sph.radius = 1.0
	base_sph.height = 2.0
	base_sph.radial_segments = 10
	base_sph.rings = 6
	var sph_arrays: Array = base_sph.get_mesh_arrays()
	var verts: PackedVector3Array = sph_arrays[Mesh.ARRAY_VERTEX]
	var norms: PackedVector3Array = sph_arrays[Mesh.ARRAY_NORMAL]
	var indices: PackedInt32Array = sph_arrays[Mesh.ARRAY_INDEX]
	for lobe in lobes:
		var offset: Vector3 = lobe[0]
		var scl: Vector3 = lobe[1]
		for idx in indices:
			var v: Vector3 = verts[idx] * scl + offset
			var n: Vector3 = (norms[idx] / scl).normalized()
			st.set_normal(n)
			st.add_vertex(v)
	return st.commit()

func spawn_exhaust_cloud(
	pos: Vector3, vel: Vector3, start_scale: float, end_scale: float,
	life: float, is_bio: bool, ember_strength: float
) -> void:
	while _active_exhaust_clouds.size() >= MAX_EXHAUST_CLOUDS:
		var old: Dictionary = _active_exhaust_clouds.pop_front()
		if is_instance_valid(old["node"]):
			(old["node"] as Node).queue_free()

	var mi := MeshInstance3D.new()
	mi.mesh = _cloud_mesh
	mi.position = pos
	mi.rotation = Vector3(randf() * TAU, randf() * TAU, randf() * TAU)
	mi.scale = Vector3.ONE * start_scale
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.extra_cull_margin = 120.0

	var seed_v: float = randf() * 100.0
	var base_op: float = randf_range(0.76, 0.90) if not is_bio else randf_range(0.68, 0.82)
	var mat: Material
	if _exhaust_cloud_shader != null:
		var sm := ShaderMaterial.new()
		sm.shader = _exhaust_cloud_shader
		if is_bio:
			sm.set_shader_parameter("core_color", Color(0.20, 0.16, 0.11, 1.0))
			sm.set_shader_parameter("sunlit_color", Color(0.48, 0.39, 0.27, 1.0))
			sm.set_shader_parameter("ember_color", Color(0.96, 0.52, 0.14, 1.0))
		else:
			sm.set_shader_parameter("core_color", Color(0.05, 0.048, 0.046, 1.0))
			sm.set_shader_parameter("sunlit_color", Color(0.26, 0.21, 0.17, 1.0))
			sm.set_shader_parameter("ember_color", Color(1.0, 0.34, 0.07, 1.0))
		sm.set_shader_parameter("cloud_opacity", 0.05)
		sm.set_shader_parameter("ember_glow", ember_strength)
		sm.set_shader_parameter("billow_amp", randf_range(0.24, 0.34))
		sm.set_shader_parameter("cloud_seed", seed_v)
		mat = sm
	else:
		var fm := StandardMaterial3D.new()
		fm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		fm.albedo_color = Color(0.10, 0.09, 0.09, base_op) if not is_bio else Color(0.28, 0.22, 0.16, base_op)
		fm.roughness = 0.98
		mat = fm
	mi.material_override = mat
	add_child(mi)

	_active_exhaust_clouds.append({
		"node": mi, "mat": mat,
		"age": 0.0, "life": life,
		"vel": vel,
		"rot_vel": Vector3(randf_range(-0.32, 0.32), randf_range(-0.28, 0.28), randf_range(-0.32, 0.32)),
		"start_scale": start_scale, "end_scale": end_scale,
		"base_opacity": base_op,
		"ember_init": ember_strength,
		"buoyancy": randf_range(5.2, 8.2),
		"swirl_phase": randf() * TAU,
	})

func spawn_debris_burst(pos: Vector3, count: int = 6, force: float = 10.0, kind: String = "metal") -> void:
	var n_spawn: int = clampi(count, 1, 14)
	for _i in range(n_spawn):
		while _active_debris.size() >= MAX_RIGID_DEBRIS:
			var old: Dictionary = _active_debris.pop_front()
			if is_instance_valid(old["body"]):
				(old["body"] as Node).queue_free()

		var rb := RigidBody3D.new()
		rb.mass = 3.2 if kind == "metal" else 4.5
		rb.gravity_scale = 1.65
		rb.linear_damp = 0.22
		rb.angular_damp = 0.18
		rb.position = pos + Vector3(randf_range(-0.8, 0.8), randf_range(0.4, 1.4), randf_range(-0.8, 0.8))

		var dims := Vector3(randf_range(0.35, 0.95), randf_range(0.14, 0.38), randf_range(0.35, 0.88)) if kind == "metal" \
			else Vector3(randf_range(0.42, 0.92), randf_range(0.38, 0.78), randf_range(0.40, 0.86))

		var col := CollisionShape3D.new()
		var shape := BoxShape3D.new()
		shape.size = dims
		col.shape = shape
		rb.add_child(col)

		var mi := MeshInstance3D.new()
		mi.mesh = _debris_box_mesh
		mi.scale = dims
		mi.material_override = _debris_metal_mat if kind == "metal" else _debris_rock_mat
		rb.add_child(mi)

		add_child(rb)

		var ang: float = randf() * TAU
		var spd_h: float = force * randf_range(0.55, 1.25)
		var spd_v: float = force * randf_range(0.65, 1.30)
		rb.linear_velocity = Vector3(cos(ang) * spd_h, spd_v, sin(ang) * spd_h)
		rb.angular_velocity = Vector3(randf_range(-9.5, 9.5), randf_range(-9.5, 9.5), randf_range(-9.5, 9.5))

		_active_debris.append({"body": rb, "mesh": mi, "base_scale": dims, "age": 0.0, "life": randf_range(4.2, 6.2)})

func spawn_explosion(pos: Vector3, scale_f: float = 1.0) -> void:
	# 1. Animated 4x4 Cycles Explosion Flipbook
	var mi := MeshInstance3D.new()
	mi.mesh = _quad_mesh
	mi.position = pos + Vector3(0.0, 0.8 * scale_f, 0.0)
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
	ring.position = pos + Vector3(0.0, 0.35, 0.0)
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

	# 3. Rising Volumetric Smoke Plume + Real RigidBody3D Shrapnel
	for _i in range(3):
		spawn_smoke(
			pos + Vector3(randf_range(-1.2, 1.2), randf_range(0.5, 1.8), randf_range(-1.2, 1.2)),
			Vector3(randf_range(-1.2, 1.2), randf_range(2.2, 4.2), randf_range(-1.2, 1.2)),
			3.2 * scale_f, 1.8, Color(0.28, 0.24, 0.20, 0.78)
		)
	if scale_f >= 0.9:
		spawn_debris_burst(pos, clampi(int(round(4.0 * scale_f)), 3, 8), 11.0 * scale_f, "metal")

	# 4. Spark shower + Flash Light
	spawn_sparks(pos, 10, scale_f)
	spawn_flash_light(pos + Vector3(0.0, 1.5, 0.0), Color(1.0, 0.56, 0.16), 9.0 * scale_f, 24.0 * scale_f, 0.36)

func spawn_sparks(pos: Vector3, count: int = 6, scale_f: float = 1.0) -> void:
	for _i in range(count):
		var mi := MeshInstance3D.new()
		mi.mesh = _quad_mesh
		mi.position = pos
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
	if _active_billboards.size() > 160:
		return
	var mi := MeshInstance3D.new()
	mi.mesh = _quad_mesh
	mi.position = pos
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
		"start_scale": base_scale, "end_scale": base_scale * 2.9,
		"base_alpha": col.a,
	})

func spawn_flash_light(pos: Vector3, col: Color, energy: float, rng: float, life: float) -> void:
	if _active_lights.size() >= 6:
		return
	var l := OmniLight3D.new()
	l.position = pos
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

	# 1. Twin Massive Rear Stern Exhaust Turbines — COLOSSAL 3D VOLUMETRIC BILLOWING SMOKE CLOUDS!
	# Visible for kilometers across the desert when burning Gasoline/Bio-Fuel; ZERO smoke on Solar/Fusion or Engine Off!
	if sim.is_exhaust_smoke_active():
		_exhaust_timer -= dt
		if _exhaust_timer <= 0.0:
			var strength: float = sim.get_exhaust_plume_strength()
			var load_t: float = clampf((strength - 0.55) / 1.15, 0.0, 1.0)
			_exhaust_timer = lerpf(0.28, 0.14, load_t)
			var is_bio: bool = String(sim.crawler["fuel_mode"]) == "biofuel"
			var cyaw: float = float(sim.crawler["yaw"])
			# Crawler forward is (-sin(yaw), 0, -cos(yaw)), so stern exhaust jet blasts aft along (+sin(yaw), +cos(yaw))!
			var aft_dir := Vector3(sin(cyaw), 0.0, cos(cyaw))
			var side_dir := Vector3(cos(cyaw), 0.0, -sin(cyaw))
			var puffs_per_stack: int = 2 if strength >= 1.05 else 1
			for ep in crawler_rig.get_exhaust_world_positions():
				for pi in range(puffs_per_stack):
					var offset_pos: Vector3 = ep + aft_dir * (float(pi) * 2.2) + side_dir * randf_range(-1.6, 1.6) + Vector3(0.0, randf_range(-0.4, 1.2), 0.0)
					var jet_spd: float = (10.5 + strength * 6.2) * randf_range(0.86, 1.16)
					var up_spd: float = (5.2 + strength * 3.6) * randf_range(0.88, 1.18)
					var jet_vel: Vector3 = aft_dir * jet_spd + Vector3(0.0, up_spd, 0.0) + side_dir * randf_range(-2.2, 2.2) + wind * 0.45
					var s_start: float = (3.8 + strength * 1.9) * randf_range(0.88, 1.15)
					var s_end: float = (22.0 + strength * 16.5) * randf_range(0.88, 1.18)
					var life_sec: float = (14.5 + strength * 5.2) * randf_range(0.88, 1.14)
					var ember: float = clampf((strength - 0.50) * (0.45 if is_bio else 0.95), 0.15, 1.15)
					spawn_exhaust_cloud(offset_pos, jet_vel, s_start, s_end, life_sec, is_bio, ember)
				if not is_bio and strength >= 1.15 and randf() < 0.35:
					spawn_sparks(ep, 3, 0.85)
	else:
		_exhaust_timer = 0.04

	# 2. Sea-of-Thieves Belly Engine Room Damaged Station Smoke & Sparks!
	_engine_fx_timer -= dt
	if _engine_fx_timer <= 0.0:
		_engine_fx_timer = 0.22
		for fx in crawler_rig.get_damaged_engine_fx_positions():
			var fpos: Vector3 = fx["pos"]
			var is_fire: bool = bool(fx["fire"])
			var scol: Color = Color(0.16, 0.12, 0.10, 0.62) if is_fire else Color(0.54, 0.44, 0.32, 0.52)
			spawn_smoke(fpos, Vector3(randf_range(-0.4, 0.4), 1.4, randf_range(-0.4, 0.4)), 1.35, 1.3, scol)
			if is_fire or randf() < 0.45:
				spawn_sparks(fpos, 2, 0.42)

	# 3. Ground-Colliding Tank Track Sand Wakes & Heavy Dune-Impact Dust Bursts
	for imp in crawler_rig.consume_bogie_impact_dust():
		var s: float = float(imp["strength"])
		spawn_smoke(imp["pos"], Vector3(randf_range(-2.2, 2.2), 2.2 + s * 1.4, randf_range(-2.2, 2.2)) + wind * 0.25, 3.2 + s * 1.5, 1.7, Color(0.74, 0.54, 0.32, 0.46))

	_dust_timer -= dt
	if _dust_timer <= 0.0:
		_dust_timer = 0.22 if spd > 2.0 else 0.34
		if spd > 0.35 or yaw_rate > 0.015:
			for dp in crawler_rig.get_bogie_dust_world_positions():
				spawn_smoke(dp, Vector3(randf_range(-1.8, 1.8), 1.8 + spd * 0.12, randf_range(-1.8, 1.8)) + wind * 0.22, 3.4 + spd * 0.18, 1.7, Color(0.76, 0.56, 0.34, 0.38))

	# 4. Update Colossal 3D Volumetric Exhaust Smoke Clouds (thermal rise, wind trail, 3D billow expansion!)
	var sun_ang: float = sim.time_of_day * TAU
	var sun_dir := Vector3(cos(sun_ang) * 0.72, maxf(0.16, sin(sun_ang)), -0.48).normalized()
	for i in range(_active_exhaust_clouds.size() - 1, -1, -1):
		var cl: Dictionary = _active_exhaust_clouds[i]
		cl["age"] = float(cl["age"]) + dt
		var age_s: float = float(cl["age"])
		var t: float = age_s / maxf(0.1, float(cl["life"]))
		var node: MeshInstance3D = cl["node"]
		if t >= 1.0 or not is_instance_valid(node):
			if is_instance_valid(node):
				node.queue_free()
			_active_exhaust_clouds.remove_at(i)
			continue

		# Jet drag blends initial stern blast smoothly into desert wind while thermal buoyancy lifts clouds 100-170m+ high!
		var vel: Vector3 = cl["vel"]
		var target_wind: Vector3 = wind * 1.25
		var drag_k: float = minf(1.0, dt * 0.52)
		vel.x = lerpf(vel.x, target_wind.x, drag_k)
		vel.z = lerpf(vel.z, target_wind.z, drag_k)
		var buoy: float = float(cl["buoyancy"]) * lerpf(1.15, 0.28, t)
		vel.y = lerpf(vel.y, buoy, minf(1.0, dt * 0.85))
		cl["vel"] = vel

		var swirl_p: float = float(cl["swirl_phase"]) + age_s * 0.65
		var swirl_off := Vector3(cos(swirl_p) * 1.35, 0.0, sin(swirl_p) * 1.35) * t
		node.position += (vel + swirl_off) * dt
		node.rotation += (cl["rot_vel"] as Vector3) * dt

		# Fast early billow expansion into colossal sky-filling thunderhead clouds!
		var grow_t: float = pow(t, 0.68)
		var sc: float = lerpf(float(cl["start_scale"]), float(cl["end_scale"]), grow_t)
		node.scale = Vector3(sc * 1.18, sc * 0.88, sc * 1.18)

		# Smooth nozzle fade-in (0..6%), dense sustained body (6..68%), long atmospheric sky dispersion (68..100%)
		var fade_in: float = clampf(t / 0.06, 0.0, 1.0)
		var fade_out: float = clampf(1.0 - maxf(0.0, t - 0.64) / 0.36, 0.0, 1.0)
		var op: float = float(cl["base_opacity"]) * fade_in * (fade_out * fade_out)
		var ember_now: float = float(cl["ember_init"]) * clampf(1.0 - t / 0.14, 0.0, 1.0)
		var mat: Material = cl["mat"]
		if mat is ShaderMaterial:
			var sm := mat as ShaderMaterial
			sm.set_shader_parameter("cloud_opacity", op)
			sm.set_shader_parameter("ember_glow", ember_now)
			sm.set_shader_parameter("sun_dir", sun_dir)
		elif mat is StandardMaterial3D:
			(mat as StandardMaterial3D).albedo_color.a = op

	# 5. Update RigidBody3D Tumbling Debris lifetime & shrink-out
	for i in range(_active_debris.size() - 1, -1, -1):
		var d: Dictionary = _active_debris[i]
		d["age"] = float(d["age"]) + dt
		var t: float = float(d["age"]) / maxf(0.1, float(d["life"]))
		var body: RigidBody3D = d["body"]
		if t >= 1.0 or not is_instance_valid(body):
			if is_instance_valid(body):
				body.queue_free()
			_active_debris.remove_at(i)
		elif t > 0.78:
			var shrink: float = clampf(1.0 - (t - 0.78) / 0.22, 0.05, 1.0)
			(d["mesh"] as MeshInstance3D).scale = (d["base_scale"] as Vector3) * shrink

	# 6. Update billboards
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
		node.position += vel * dt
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

	# 7. Update pooled lights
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
