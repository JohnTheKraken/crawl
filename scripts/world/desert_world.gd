class_name DesertWorld
extends Node3D

## Builds the 7.2km rolling-dune Forward+ desert basin, 7 scenic mesas, 75 props,
## all 9 named POI architectures, glowing trade beacons, haboob GPU dust storm,
## and drives Forward+ WorldEnvironment (Nishita HDRI, SDFGI, VolumetricFog, SSAO/SSIL/SSR, Glow)
## + 4-cascade soft directional sunlight across day/dusk/night and storms.

var assets: AssetLibrary
var sim: GameSim
var settings: GameSettings

var world_env: WorldEnvironment
var env: Environment
var sky_mat: PanoramaSkyMaterial
var sun_light: DirectionalLight3D
var haboob_particles: GPUParticles3D
var _terrain_shader_mat: ShaderMaterial

func setup(p_assets: AssetLibrary, p_sim: GameSim, p_settings: GameSettings = null) -> void:
	assets = p_assets
	sim = p_sim
	settings = p_settings
	_setup_forward_plus_environment()
	_build_terrain_mesh()
	_build_mesas_and_props()
	_build_all_pois()
	_build_haboob_particles()
	apply_graphics_settings()

func _setup_forward_plus_environment() -> void:
	world_env = WorldEnvironment.new()
	world_env.name = "ForwardPlusEnvironment"
	env = Environment.new()

	# 32-bit Cycles Dark Arrakis x S.T.A.L.K.E.R. Nishita HDRI Sky!
	var sky := Sky.new()
	if assets.hdri_texture != null:
		sky_mat = PanoramaSkyMaterial.new()
		sky_mat.panorama = assets.hdri_texture
		sky_mat.energy_multiplier = 0.96
		sky.sky_material = sky_mat
	else:
		var proc := ProceduralSkyMaterial.new()
		proc.sky_top_color = Color(0.18, 0.20, 0.22)
		proc.sky_horizon_color = Color(0.54, 0.42, 0.30)
		proc.ground_bottom_color = Color(0.16, 0.12, 0.08)
		proc.ground_horizon_color = Color(0.44, 0.33, 0.22)
		sky.sky_material = proc

	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_sky_contribution = 0.76
	env.ambient_light_color = Color(0.22, 0.20, 0.17)
	env.ambient_light_energy = 0.95
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY

	# ACES Filmic Tonemapping + Tunable Brightness (clearer shadow readability!)
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.02
	env.tonemap_white = 5.5
	env.adjustment_enabled = true
	env.adjustment_brightness = 1.02
	env.adjustment_contrast = 1.12
	env.adjustment_saturation = 0.82

	# Forward+ Next-Gen Visual Features
	env.sdfgi_enabled = true
	env.sdfgi_use_occlusion = true
	env.sdfgi_bounce_feedback = 0.48
	env.sdfgi_cascades = 4
	env.sdfgi_min_cell_size = 0.5
	env.sdfgi_energy = 0.88

	env.ssao_enabled = true
	env.ssao_radius = 2.0
	env.ssao_intensity = 1.55
	env.ssao_power = 1.65

	env.ssil_enabled = true
	env.ssil_radius = 4.2
	env.ssil_intensity = 0.65

	env.ssr_enabled = true
	env.ssr_max_steps = 48

	env.glow_enabled = true
	env.glow_normalized = true
	env.glow_intensity = 0.68
	env.glow_strength = 0.95
	env.glow_bloom = 0.20
	env.glow_hdr_threshold = 1.08

	env.fog_enabled = true
	env.fog_light_color = Color(0.52, 0.43, 0.32)
	env.fog_sun_scatter = 0.44
	env.fog_density = 0.00046
	env.fog_aerial_perspective = 0.68

	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = 0.0032
	env.volumetric_fog_albedo = Color(0.56, 0.46, 0.35)
	env.volumetric_fog_anisotropy = 0.64
	env.volumetric_fog_length = 240.0

	world_env.environment = env
	add_child(world_env)

	# 4-Cascade Soft PCF Directional Sun Light
	sun_light = DirectionalLight3D.new()
	sun_light.name = "DesertSun"
	sun_light.light_color = Color(0.95, 0.83, 0.66)
	sun_light.light_energy = 2.05
	sun_light.shadow_enabled = true
	sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun_light.directional_shadow_max_distance = 380.0
	sun_light.directional_shadow_blend_splits = true
	sun_light.shadow_blur = 1.8
	sun_light.shadow_bias = 0.04
	sun_light.shadow_normal_bias = 1.2
	add_child(sun_light)

func apply_graphics_settings() -> void:
	if env == null or sun_light == null or settings == null:
		return
	var bright: float = clampf(float(settings.get_val("brightness", 1.08)), 0.55, 1.80)
	env.tonemap_exposure = 0.96 * bright
	env.adjustment_brightness = 0.94 + (bright - 1.0) * 0.45
	env.sdfgi_enabled = bool(settings.get_val("sdfgi", true))
	env.volumetric_fog_enabled = bool(settings.get_val("volumetric_fog", true))
	env.ssao_enabled = bool(settings.get_val("ssao", true))
	env.ssil_enabled = bool(settings.get_val("ssil", true))
	env.ssr_enabled = bool(settings.get_val("ssr", true))
	env.glow_enabled = bool(settings.get_val("bloom", true))
	sun_light.directional_shadow_max_distance = clampf(float(settings.get_val("shadow_distance", 380.0)), 120.0, 600.0)

	if is_inside_tree():
		var vp: Viewport = get_viewport()
		if vp != null:
			vp.scaling_3d_scale = clampf(float(settings.get_val("render_scale", 1.0)), 0.50, 1.00)
			var msaa_i: int = clampi(int(settings.get_val("msaa", 1)), 0, 2)
			vp.msaa_3d = Viewport.MSAA_DISABLED if msaa_i == 0 else (Viewport.MSAA_2X if msaa_i == 1 else Viewport.MSAA_4X)
			vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if bool(settings.get_val("fxaa", true)) else Viewport.SCREEN_SPACE_AA_DISABLED

	if DisplayServer.get_name() != "headless":
		var vs: bool = bool(settings.get_val("vsync", true))
		DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_ENABLED if vs else DisplayServer.VSYNC_DISABLED)
		var wm: int = clampi(int(settings.get_val("window_mode", 0)), 0, 2)
		if wm == 0:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED)
		elif wm == 1:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)
		else:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_EXCLUSIVE_FULLSCREEN)

func _build_terrain_mesh() -> void:
	# High-resolution 220x220 rolling dune heightfield spanning 7400m x 7400m
	var shader := load("res://shaders/desert_terrain.gdshader") as Shader
	_terrain_shader_mat = ShaderMaterial.new()
	_terrain_shader_mat.shader = shader
	if assets.pbr_textures.has("sand_dunes"):
		_terrain_shader_mat.set_shader_parameter("sand_albedo", assets.pbr_textures["sand_dunes"]["albedo"])
		_terrain_shader_mat.set_shader_parameter("sand_normal", assets.pbr_textures["sand_dunes"]["normal"])
		_terrain_shader_mat.set_shader_parameter("sand_orm", assets.pbr_textures["sand_dunes"]["orm"])
	if assets.pbr_textures.has("sand_cracked_salt"):
		_terrain_shader_mat.set_shader_parameter("salt_albedo", assets.pbr_textures["sand_cracked_salt"]["albedo"])
		_terrain_shader_mat.set_shader_parameter("salt_normal", assets.pbr_textures["sand_cracked_salt"]["normal"])
		_terrain_shader_mat.set_shader_parameter("salt_orm", assets.pbr_textures["sand_cracked_salt"]["orm"])
	if assets.pbr_textures.has("rock_sandstone"):
		_terrain_shader_mat.set_shader_parameter("rock_albedo", assets.pbr_textures["rock_sandstone"]["albedo"])
		_terrain_shader_mat.set_shader_parameter("rock_normal", assets.pbr_textures["rock_sandstone"]["normal"])
		_terrain_shader_mat.set_shader_parameter("rock_orm", assets.pbr_textures["rock_sandstone"]["orm"])

	var grid_n: int = 210
	var span: float = GameData.WORLD_RADIUS * 2.06
	var half: float = span * 0.5
	var step: float = span / float(grid_n)

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var uvs := PackedVector2Array()
	verts.resize((grid_n + 1) * (grid_n + 1))
	norms.resize((grid_n + 1) * (grid_n + 1))
	uvs.resize((grid_n + 1) * (grid_n + 1))

	for iz in range(grid_n + 1):
		var wz: float = -half + float(iz) * step
		for ix in range(grid_n + 1):
			var wx: float = -half + float(ix) * step
			var idx: int = iz * (grid_n + 1) + ix
			var wy: float = TerrainMath.get_height(wx, wz)
			verts[idx] = Vector3(wx, wy, wz)
			norms[idx] = TerrainMath.get_normal(wx, wz, 4.0)
			uvs[idx] = Vector2(wx * 0.05, wz * 0.05)

	var indices := PackedInt32Array()
	indices.resize(grid_n * grid_n * 6)
	var p: int = 0
	for iz in range(grid_n):
		for ix in range(grid_n):
			var a: int = iz * (grid_n + 1) + ix
			var b: int = a + 1
			var c: int = a + (grid_n + 1)
			var d: int = c + 1
			indices[p] = a; indices[p + 1] = b; indices[p + 2] = c
			indices[p + 3] = b; indices[p + 4] = d; indices[p + 5] = c
			p += 6

	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = norms
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	arrays[Mesh.ARRAY_INDEX] = indices

	var arr_mesh := ArrayMesh.new()
	arr_mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	arr_mesh.surface_set_material(0, _terrain_shader_mat)

	var mi := MeshInstance3D.new()
	mi.name = "DesertTerrain"
	mi.mesh = arr_mesh
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

	# Physics HeightMapShape3D ground collider matching the 7.2km desert heightfield
	var hdata := PackedFloat32Array()
	hdata.resize((grid_n + 1) * (grid_n + 1))
	for i in range(verts.size()):
		hdata[i] = verts[i].y
	var hshape := HeightMapShape3D.new()
	hshape.map_width = grid_n + 1
	hshape.map_depth = grid_n + 1
	hshape.map_data = hdata
	var terrain_body := StaticBody3D.new()
	terrain_body.name = "DesertTerrainCollider"
	terrain_body.collision_layer = AssetLibrary.LAYER_WORLD
	terrain_body.collision_mask = 0
	terrain_body.scale = Vector3(step, 1.0, step)
	var tcol := CollisionShape3D.new()
	tcol.shape = hshape
	terrain_body.add_child(tcol)
	add_child(terrain_body)

func _build_mesas_and_props() -> void:
	var props_root := Node3D.new()
	props_root.name = "DesertLandmarks"
	add_child(props_root)

	# 7 Colossal Monument-Valley Sandstone Mesas (Poly Haven Namaqualand Cliff scans!) + arid Quiver Trees
	for mesa in TerrainMath.SCENIC_MESAS:
		var mx: float = float(mesa["x"])
		var mz: float = float(mesa["z"])
		var my: float = TerrainMath.get_height(mx, mz) - 5.0
		var r: float = float(mesa["radius"])
		var h: float = float(mesa["height"])
		var m_node: Node3D = assets.instantiate_model("world_mesa", Vector3(r * 0.048, h * 0.055, r * 0.048))
		m_node.position = Vector3(mx, my, mz)
		m_node.rotation.y = float(int(mesa["seed"])) * 0.7
		props_root.add_child(m_node)
		# Place 2 hardy Poly Haven Namibian Quiver Trees around each mesa skirt
		for qi in range(2):
			var qang: float = float(int(mesa["seed"])) * 1.3 + float(qi) * 2.6
			var qx: float = mx + cos(qang) * (r * 1.08 + 8.0)
			var qz: float = mz + sin(qang) * (r * 1.08 + 8.0)
			var qtree: Node3D = assets.instantiate_model("world_quiver_tree", Vector3.ONE * (0.95 + float(qi) * 0.25))
			qtree.position = Vector3(qx, TerrainMath.get_height(qx, qz) - 0.25, qz)
			qtree.rotation.y = qang
			props_root.add_child(qtree)

	# 75 Deterministic Scenic Desert Props (3 Poly Haven Photogrammetry Boulder Scans, Rusted Pylons, Leviathan Ribs)
	var rock_variants := ["world_rock_boulder", "world_rock_boulder_02", "world_rock_boulder_03"]
	for pi in range(sim.scenic_props.size()):
		var prop: Dictionary = sim.scenic_props[pi]
		var px: float = float(prop["x"])
		var py: float = float(prop["y"])
		var pz: float = float(prop["z"])
		var yaw: float = float(prop["yaw"])
		var rad: float = float(prop["radius"])
		var node: Node3D = null
		match String(prop["kind"]):
			"rock":
				var rkey: String = rock_variants[pi % rock_variants.size()]
				node = assets.instantiate_model(rkey, Vector3.ONE * (rad * 0.56))
				node.position = Vector3(px, py - 0.55, pz)
			"pylon":
				node = assets.instantiate_model("world_rusted_pylon", Vector3.ONE * 1.15)
				node.position = Vector3(px, py - 0.4, pz)
			"ribs":
				node = assets.instantiate_model("world_leviathan_ribs", Vector3.ONE * 1.35)
				node.position = Vector3(px, py - 0.3, pz)
		if node != null:
			node.rotation.y = yaw
			props_root.add_child(node)

	# Exact triangle-tight StaticBody3D colliders for every Mesa, Quiver Tree, Boulder, Pylon & Rib!
	assets.attach_tight_colliders(
		props_root,
		AssetLibrary.LAYER_WORLD,
		false,
		{"world_part": "landmark"}
	)

func _build_all_pois() -> void:
	var pois_root := Node3D.new()
	pois_root.name = "NamedPOIs"
	add_child(pois_root)

	var wall_mat := assets.make_pbr_material("adobe_stone", Vector3(3.0, 1.5, 1.0), Color(0.95, 0.88, 0.80), 1.3)
	var fort_mat := assets.make_pbr_material("metal_rust", Vector3(3.5, 1.8, 1.0), Color(0.85, 0.78, 0.72), 1.4)
	var basalt_mat := assets.make_pbr_material("rock_basalt", Vector3(2.2, 2.2, 1.0), Color(0.92, 0.90, 0.88), 1.5)
	var water_mat := StandardMaterial3D.new()
	water_mat.albedo_color = Color(0.10, 0.46, 0.56, 0.88)
	water_mat.roughness = 0.08
	water_mat.metallic = 0.15
	water_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA

	for poi in sim.pois:
		var px: float = float(poi["x"])
		var pz: float = float(poi["z"])
		var py: float = TerrainMath.get_height(px, pz)
		var grp := Node3D.new()
		grp.name = String(poi["id"])
		grp.position = Vector3(px, py, pz)
		pois_root.add_child(grp)

		# Tall subtle atmospheric landmark beacon beam for long-range horizon sightlines
		_add_landmark_beacon(grp, poi["color"], 90.0 if poi["kind"] == "town" else 55.0)

		match String(poi["kind"]):
			"town":
				# 120x120m Walled Free City perimeter walls + 4 corner bastions + 10 Blender buildings + trade kiosk
				for side in [-60.0, 60.0]:
					_add_box_mesh(grp, Vector3(52.0, 11.5, 4.4), Vector3(-34.0, 5.2, side), wall_mat)
					_add_box_mesh(grp, Vector3(52.0, 11.5, 4.4), Vector3(34.0, 5.2, side), wall_mat)
					_add_box_mesh(grp, Vector3(4.4, 11.5, 52.0), Vector3(side, 5.2, -34.0), wall_mat)
					_add_box_mesh(grp, Vector3(4.4, 11.5, 52.0), Vector3(side, 5.2, 34.0), wall_mat)
				for cx_off in [-60.0, 60.0]:
					for cz_off in [-60.0, 60.0]:
						var bast: Node3D = assets.instantiate_model("world_fortress_bastion", Vector3(1.15, 1.25, 1.15))
						bast.position = Vector3(cx_off, -1.0, cz_off)
						grp.add_child(bast)
				for b in TerrainMath.get_town_buildings():
					var bx: float = float(b["x"])
					var bz: float = float(b["z"])
					var by: float = TerrainMath.get_height(px + bx, pz + bz) - py
					var bnode: Node3D = assets.instantiate_model(String(b["model"]), Vector3.ONE * 1.15)
					bnode.position = Vector3(bx, by - 0.5, bz)
					bnode.rotation.y = float(b["rot"])
					grp.add_child(bnode)
				var kiosk: Node3D = assets.instantiate_model("world_trade_kiosk", Vector3.ONE * 1.2)
				kiosk.position = Vector3(11.0, TerrainMath.get_height(px + 11.0, pz - 12.0) - py, -12.0)
				grp.add_child(kiosk)
				# Poly Haven wasteland market dressing (warm barrel stoves + floodlight + portable generator)
				for sp_off in [Vector2(7.2, -10.5), Vector2(-14.0, 11.5)]:
					var stv: Node3D = assets.instantiate_model("prop_barrel_stove", Vector3.ONE * 1.15)
					stv.position = Vector3(sp_off.x, TerrainMath.get_height(px + sp_off.x, pz + sp_off.y) - py, sp_off.y)
					grp.add_child(stv)
				var tgen: Node3D = assets.instantiate_model("prop_generator", Vector3.ONE * 1.15)
				tgen.position = Vector3(14.8, TerrainMath.get_height(px + 14.8, pz - 13.0) - py, -13.0)
				tgen.rotation.y = 0.4
				grp.add_child(tgen)

			"outpost":
				var bunker: Node3D = assets.instantiate_model("world_outpost_bunker", Vector3.ONE * 1.15)
				bunker.position = Vector3(-4.0, -0.5, -3.0)
				grp.add_child(bunker)
				var okiosk: Node3D = assets.instantiate_model("world_trade_kiosk", Vector3.ONE * 1.15)
				okiosk.position = Vector3(4.0, -0.2, 3.5)
				grp.add_child(okiosk)
				var spire: Node3D = assets.instantiate_model("world_radio_spire", Vector3.ONE * 1.2)
				spire.position = Vector3(-9.0, -0.5, -7.0)
				grp.add_child(spire)
				var ogen: Node3D = assets.instantiate_model("prop_generator", Vector3.ONE * 1.15)
				ogen.position = Vector3(-11.0, 0.0, 2.5)
				ogen.rotation.y = 0.65
				grp.add_child(ogen)
				var oflood: Node3D = assets.instantiate_model("prop_flood_lights", Vector3.ONE * 1.1)
				oflood.position = Vector3(8.5, 0.0, -4.0)
				oflood.rotation.y = -0.8
				grp.add_child(oflood)

			"fortress":
				_add_box_mesh(grp, Vector3(5.6, 14.0, 68.0), Vector3(-34.0, 6.0, 0.0), fort_mat)
				_add_box_mesh(grp, Vector3(5.6, 14.0, 68.0), Vector3(34.0, 6.0, 0.0), fort_mat)
				for side in [-34.0, 34.0]:
					_add_box_mesh(grp, Vector3(29.0, 14.0, 5.6), Vector3(-19.5, 6.0, side), fort_mat)
					_add_box_mesh(grp, Vector3(29.0, 14.0, 5.6), Vector3(19.5, 6.0, side), fort_mat)
				var keep: Node3D = assets.instantiate_model("world_fortress_keep", Vector3.ONE * 1.25)
				keep.position = Vector3(0.0, -0.5, -10.0)
				grp.add_child(keep)
				var fgen: Node3D = assets.instantiate_model("prop_generator", Vector3.ONE * 1.25)
				fgen.position = Vector3(-14.0, 0.0, 12.0)
				grp.add_child(fgen)
				var fflood: Node3D = assets.instantiate_model("prop_flood_lights", Vector3.ONE * 1.25)
				fflood.position = Vector3(15.0, 0.0, 14.0)
				fflood.rotation.y = 2.4
				grp.add_child(fflood)

			"wreck":
				var hulk: Node3D = assets.instantiate_model("world_wreck_hulk", Vector3.ONE * 1.45)
				hulk.rotation.y = 0.5
				hulk.position = Vector3(0.0, -0.4, 0.0)
				grp.add_child(hulk)
				var ribs: Node3D = assets.instantiate_model("world_leviathan_ribs", Vector3.ONE * 1.4)
				ribs.position = Vector3(6.0, -0.3, -5.0)
				ribs.rotation.y = 0.8
				grp.add_child(ribs)

			"caravan":
				for w_off in [Vector3(-9.0, -4.0, 0.3), Vector3(7.0, -6.0, -0.45), Vector3(1.0, 9.0, 1.1)]:
					var wag: Node3D = assets.instantiate_model("world_caravan_wagon", Vector3.ONE * 1.15)
					wag.position = Vector3(w_off.x, TerrainMath.get_height(px + w_off.x, pz + w_off.y) - py - 0.2, w_off.y)
					wag.rotation.y = w_off.z
					grp.add_child(wag)

			"raid_site":
				for r_off in [Vector3(-6.0, -4.0, 0.6), Vector3(7.0, 5.0, -0.9)]:
					var rh: Node3D = assets.instantiate_model("world_raid_hulk", Vector3.ONE * 1.2)
					rh.position = Vector3(r_off.x, TerrainMath.get_height(px + r_off.x, pz + r_off.y) - py - 0.2, r_off.y)
					rh.rotation.y = r_off.z
					grp.add_child(rh)

			"cave":
				# Sculpted volcanic basalt cavern arch dressed with Poly Haven photogrammetry cliff faces!
				_add_box_mesh(grp, Vector3(23.0, 13.5, 7.0), Vector3(0.0, 6.2, -10.5), basalt_mat)
				_add_box_mesh(grp, Vector3(26.0, 4.5, 22.0), Vector3(0.0, 12.2, -2.5), basalt_mat)
				for sx in [-10.0, 10.0]:
					var cf: Node3D = assets.instantiate_model("world_cave_arch_rock", Vector3(1.1, 1.55, 1.2))
					cf.position = Vector3(sx, -0.6, 1.5)
					cf.rotation.y = (0.45 if sx < 0.0 else -0.45)
					grp.add_child(cf)
				var cf_back: Node3D = assets.instantiate_model("world_cave_arch_rock", Vector3(2.2, 1.65, 1.1))
				cf_back.position = Vector3(0.0, -0.6, -12.0)
				grp.add_child(cf_back)
				var cstove: Node3D = assets.instantiate_model("prop_barrel_stove", Vector3.ONE * 1.1)
				cstove.position = Vector3(-4.2, 0.0, -3.5)
				grp.add_child(cstove)

			"oasis":
				# Shimmering oasis spring pool + desert palms + Poly Haven Namibian Quiver Trees & boulders!
				var pool := MeshInstance3D.new()
				pool.name = "OasisWaterPool"
				var pm := CylinderMesh.new()
				pm.top_radius = 12.0; pm.bottom_radius = 12.0; pm.height = 0.25
				pool.mesh = pm
				pool.material_override = water_mat
				pool.position = Vector3(0.0, 0.15, 0.0)
				grp.add_child(pool)
				for k in range(6):
					var ang: float = float(k) * TAU / 6.0
					var key_t: String = "world_desert_palm" if (k % 2 == 0) else "world_quiver_tree"
					var sc_t: float = 1.35 if (k % 2 == 0) else 1.25
					var palm: Node3D = assets.instantiate_model(key_t, Vector3.ONE * sc_t)
					palm.position = Vector3(cos(ang) * 13.5, -0.3, sin(ang) * 13.5)
					palm.rotation.y = ang + 0.5
					grp.add_child(palm)
				for rk in range(4):
					var rang: float = float(rk) * TAU / 4.0 + 0.4
					var ob: Node3D = assets.instantiate_model("world_rock_boulder_02", Vector3.ONE * 1.1)
					ob.position = Vector3(cos(rang) * 11.2, -0.35, sin(rang) * 11.2)
					ob.rotation.y = rang
					grp.add_child(ob)

			"raider_camp":
				for s in range(10):
					if s == 0 or s == 5:
						continue
					var ang: float = float(s) * TAU / 10.0
					var w_mi := _add_box_mesh(grp, Vector3(6.6, 3.8, 1.1), Vector3(cos(ang) * 16.0, 1.7, sin(ang) * 16.0), fort_mat)
					w_mi.rotation.y = -(ang + PI * 0.5)
				var tower: Node3D = assets.instantiate_model("world_camp_tower", Vector3.ONE * 1.15)
				tower.position = Vector3(0.0, -0.4, 0.0)
				grp.add_child(tower)
				var rstove: Node3D = assets.instantiate_model("prop_barrel_stove", Vector3.ONE * 1.2)
				rstove.position = Vector3(6.2, 0.0, 4.8)
				grp.add_child(rstove)
				var rsearch: Node3D = assets.instantiate_model("prop_searchlight", Vector3.ONE * 1.25)
				rsearch.position = Vector3(-6.8, 0.0, 5.2)
				rsearch.rotation.y = 0.6
				grp.add_child(rsearch)

	# Exact triangle-tight StaticBody3D colliders for ALL 9 Named POIs (buildings, walls, wrecks, kiosks, cliffs, props)!
	assets.attach_tight_colliders(
		pois_root,
		AssetLibrary.LAYER_WORLD,
		false,
		{"world_part": "poi"},
		PackedStringArray(["LandmarkBeaconBeam", "OasisWaterPool"])
	)

func _add_box_mesh(parent: Node3D, size: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi

func _add_landmark_beacon(parent: Node3D, col: Color, height: float) -> void:
	var mi := MeshInstance3D.new()
	mi.name = "LandmarkBeaconBeam"
	var cm := CylinderMesh.new()
	cm.top_radius = 0.25; cm.bottom_radius = 0.55; cm.height = height
	mi.mesh = cm
	mi.position = Vector3(0.0, height * 0.5, 0.0)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(col.r, col.g, col.b, 0.16)
	mat.emission_enabled = true
	mat.emission = col
	mat.emission_energy_multiplier = 2.4
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mi.material_override = mat
	parent.add_child(mi)

func _build_haboob_particles() -> void:
	haboob_particles = GPUParticles3D.new()
	haboob_particles.name = "HaboobSandstormGPU"
	haboob_particles.amount = 360
	haboob_particles.lifetime = 2.2
	haboob_particles.emitting = false
	haboob_particles.visibility_aabb = AABB(Vector3(-80, -30, -80), Vector3(160, 80, 160))

	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(55.0, 18.0, 55.0)
	pm.direction = Vector3(1.0, -0.06, 0.0)
	pm.spread = 14.0
	pm.initial_velocity_min = 24.0
	pm.initial_velocity_max = 42.0
	pm.gravity = Vector3(0.0, -0.8, 0.0)
	pm.scale_min = 3.5
	pm.scale_max = 9.0
	pm.color = Color(0.46, 0.34, 0.22, 0.36)
	haboob_particles.process_material = pm

	var quad := QuadMesh.new()
	quad.size = Vector2(2.6, 1.4)
	var qmat := StandardMaterial3D.new()
	qmat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	qmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	qmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	qmat.vertex_color_use_as_albedo = true
	qmat.albedo_color = Color(0.56, 0.42, 0.28, 0.46)
	if assets.vfx_textures.has("sand_wisp") and assets.vfx_textures["sand_wisp"] != null:
		qmat.albedo_texture = assets.vfx_textures["sand_wisp"]
	quad.material = qmat
	haboob_particles.draw_pass_1 = quad
	add_child(haboob_particles)

func update_atmosphere(player_pos: Vector3) -> void:
	# Dynamic Sun Arc + Dark Arrakis x S.T.A.L.K.E.R. Overcast Day/Dusk/Night & Haboob Modulation
	var sun_angle: float = sim.time_of_day * TAU
	var elev: float = sin(sun_angle) # -1..1
	var day_f: float = clampf((elev + 0.14) / 0.68, 0.0, 1.0)
	var storm_i: float = float(sim.weather["intensity"])

	# Keep sun lower on horizon for monumental long Dune shadows & dramatic rim light
	var sun_dir := Vector3(cos(sun_angle) * 0.78, maxf(0.11, elev * 0.68 + 0.14), sin(sun_angle) * 0.48).normalized()
	sun_light.transform = Transform3D(Basis.IDENTITY, player_pos + sun_dir * 120.0).looking_at(player_pos, Vector3.UP)

	var warm_dawn := Color(0.86, 0.54, 0.30)
	var noon_col := Color(0.90, 0.80, 0.64)
	var night_col := Color(0.18, 0.24, 0.34)
	var sun_col: Color = night_col.lerp(warm_dawn.lerp(noon_col, clampf(elev * 1.35, 0.0, 1.0)), day_f)
	sun_col = sun_col.lerp(Color(0.58, 0.38, 0.22), storm_i * 0.72)
	sun_light.light_color = sun_col
	sun_light.light_energy = lerpf(0.32, 2.08, day_f) * (1.0 - storm_i * 0.62)

	if sky_mat != null:
		sky_mat.energy_multiplier = lerpf(0.24, 0.96, day_f) * (1.0 - storm_i * 0.50)

	# Brooding Ash-Bronze Fog & Heavy Volumetric Haboob Dust
	var clear_fog := Color(0.48, 0.39, 0.29).lerp(Color(0.05, 0.06, 0.08), 1.0 - day_f)
	var storm_fog := Color(0.38, 0.26, 0.16)
	env.fog_light_color = clear_fog.lerp(storm_fog, storm_i)
	env.fog_density = lerpf(0.00052, 0.0155, storm_i * storm_i)
	env.volumetric_fog_density = lerpf(0.0036, 0.072, storm_i)
	env.volumetric_fog_albedo = env.fog_light_color

	if _terrain_shader_mat != null:
		_terrain_shader_mat.set_shader_parameter("storm_dust_tint", storm_i)

	# Haboob sand particles follow player & blow along wind_angle
	haboob_particles.position = player_pos + Vector3(0.0, 6.0, 0.0)
	haboob_particles.emitting = storm_i > 0.10
	if haboob_particles.emitting:
		var pm := haboob_particles.process_material as ParticleProcessMaterial
		var wa: float = float(sim.weather["wind_angle"])
		pm.direction = Vector3(cos(wa), -0.08, sin(wa))
		pm.initial_velocity_min = lerpf(16.0, 42.0, storm_i)
		pm.initial_velocity_max = lerpf(26.0, 62.0, storm_i)
