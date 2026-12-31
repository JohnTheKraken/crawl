class_name CrawlerRig
extends Node3D

## Visual 3D rig for the colossal 2x2 -> 4x4 tracked Crawler platform.
## Builds diamond-plate steel decks, scrolling caterpillar treads, Blender hero props
## (Helm Bridge, Exhaust Stacks, Beacon Mast, Cargo Locker, Track Bogies),
## dune-adapting rear boarding ramp, all 10 Blender deck modules, and rising 3D scaffolds.

var assets: AssetLibrary
var sim: GameSim

var chassis_root: Node3D
var modules_root: Node3D
var ramp_pivot: Node3D
var beacon_spinner: Node3D
var _tread_shader_mat: ShaderMaterial
var _module_nodes: Dictionary = {} # mod_id -> Dictionary of refs (root, turret, barrels, sails, scaffold, progress_lbl, structure_holder)
var _exhaust_world_points: Array[Vector3] = []

func setup(p_assets: AssetLibrary, p_sim: GameSim) -> void:
	assets = p_assets
	sim = p_sim
	chassis_root = Node3D.new()
	chassis_root.name = "ChassisRoot"
	add_child(chassis_root)

	modules_root = Node3D.new()
	modules_root.name = "ModulesRoot"
	add_child(modules_root)

	var sh := load("res://shaders/scrolling_tread.gdshader") as Shader
	_tread_shader_mat = ShaderMaterial.new()
	_tread_shader_mat.shader = sh
	if assets.pbr_textures.has("metal_tread"):
		_tread_shader_mat.set_shader_parameter("tread_albedo", assets.pbr_textures["metal_tread"]["albedo"])
		_tread_shader_mat.set_shader_parameter("tread_normal", assets.pbr_textures["metal_tread"]["normal"])
		_tread_shader_mat.set_shader_parameter("tread_orm", assets.pbr_textures["metal_tread"]["orm"])

	rebuild_chassis()
	rebuild_modules()

func rebuild_chassis() -> void:
	for c in chassis_root.get_children():
		c.queue_free()
	beacon_spinner = null
	_exhaust_world_points.clear()

	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	var half_w: float = GameData.get_deck_half_w(cols)
	var half_l: float = GameData.get_deck_half_l(rows)
	var deck_w: float = half_w * 2.0
	var deck_l: float = half_l * 2.0
	var dh: float = GameData.DECK_HEIGHT

	var deck_mat := assets.make_pbr_material("metal_deck", Vector3(deck_w * 0.25, deck_l * 0.25, 1.0), Color(0.92, 0.90, 0.88), 1.25)
	var hull_mat := assets.make_pbr_material("metal_painted_hull", Vector3(deck_w * 0.14, 2.2, 1.0), Color(0.96, 0.94, 0.90), 1.2)
	var rust_mat := assets.make_pbr_material("metal_rust", Vector3(4.0, 2.0, 1.0), Color(0.92, 0.88, 0.84), 1.25)
	var hazard_mat := assets.make_pbr_material("metal_hazard", Vector3(6.0, 0.5, 1.0), Color.WHITE, 1.0)
	var pad_mat := assets.make_pbr_material("concrete_bunker", Vector3(3.5, 3.5, 1.0), Color(0.76, 0.72, 0.66), 1.1)
	var rail_mat := assets.make_pbr_material("metal_gunmetal", Vector3(2.0, 1.0, 1.0), Color(0.78, 0.80, 0.84), 0.95)

	# 1. Main Megalithic Hull Belly & Upper Deck Slab
	_add_box(chassis_root, Vector3(deck_w, 3.2, deck_l), Vector3(0.0, dh - 1.6, 0.0), deck_mat)
	_add_box(chassis_root, Vector3(deck_w - 4.0, dh - 6.0, deck_l - 6.0), Vector3(0.0, dh * 0.5 - 0.8, 0.0), hull_mat)
	# Hazard bumper bands around perimeter
	_add_box(chassis_root, Vector3(deck_w + 0.6, 1.0, 1.0), Vector3(0.0, dh - 0.5, -half_l), hazard_mat)
	_add_box(chassis_root, Vector3(deck_w + 0.6, 1.0, 1.0), Vector3(0.0, dh - 0.5, half_l), hazard_mat)

	# 2. Forward Bow Apron (Helm Bridge deck)
	var apron_w: float = minf(deck_w, 44.0)
	_add_box(chassis_root, Vector3(apron_w, 2.8, GameData.BOW_APRON), Vector3(0.0, dh - 1.4, -half_l - GameData.BOW_APRON * 0.5), deck_mat)
	_add_box(chassis_root, Vector3(apron_w - 3.0, dh - 6.5, GameData.BOW_APRON - 2.0), Vector3(0.0, dh * 0.5 - 1.0, -half_l - GameData.BOW_APRON * 0.5), rust_mat)

	# 3. Buildable Plot Pads with Recessed Trim & Corner Hazard Bollards
	for r in range(rows):
		for c in range(cols):
			var tc: Vector2 = GameData.get_tile_center(c, r, cols, rows)
			var pad_sz: float = GameData.PLOT_PAD_HALF * 2.0
			_add_box(chassis_root, Vector3(pad_sz, 0.14, pad_sz), Vector3(tc.x, dh + 0.07, tc.y), pad_mat)
			_add_box(chassis_root, Vector3(pad_sz + 0.8, 0.10, 0.45), Vector3(tc.x, dh + 0.08, tc.y - GameData.PLOT_PAD_HALF - 0.2), hazard_mat)
			_add_box(chassis_root, Vector3(pad_sz + 0.8, 0.10, 0.45), Vector3(tc.x, dh + 0.08, tc.y + GameData.PLOT_PAD_HALF + 0.2), hazard_mat)

	# 4. Perimeter Safety Railings (open at central rear ramp mouth)
	_add_box(chassis_root, Vector3(0.32, 1.15, deck_l), Vector3(-half_w + 0.2, dh + 0.58, 0.0), rail_mat)
	_add_box(chassis_root, Vector3(0.32, 1.15, deck_l), Vector3(half_w - 0.2, dh + 0.58, 0.0), rail_mat)
	var rear_seg: float = maxf(2.0, half_w - GameData.RAMP_HALF_WIDTH)
	_add_box(chassis_root, Vector3(rear_seg, 1.15, 0.32), Vector3(-(GameData.RAMP_HALF_WIDTH + rear_seg * 0.5), dh + 0.58, half_l - 0.2), rail_mat)
	_add_box(chassis_root, Vector3(rear_seg, 1.15, 0.32), Vector3(GameData.RAMP_HALF_WIDTH + rear_seg * 0.5, dh + 0.58, half_l - 0.2), rail_mat)
	_add_box(chassis_root, Vector3(apron_w, 1.15, 0.32), Vector3(0.0, dh + 0.58, -half_l - GameData.BOW_APRON + 0.2), rail_mat)

	# 5. Twin Colossal Scrolling Caterpillar Track Pods + Blender Track Bogies
	for side in [-1.0, 1.0]:
		var tx: float = side * (half_w + 1.8)
		var tread := _add_box(chassis_root, Vector3(6.8, 6.2, deck_l + 8.0), Vector3(tx, 3.1, 0.0), _tread_shader_mat)
		tread.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		var bogie_count: int = maxi(3, rows + 1)
		for b in range(bogie_count):
			var tz: float = lerpf(-half_l + 10.0, half_l - 10.0, float(b) / maxf(1.0, float(bogie_count - 1)))
			var bogie: Node3D = assets.instantiate_model("crawler_track_bogie", Vector3(2.2, 2.2, 2.2))
			bogie.position = Vector3(tx + side * 2.8, 2.8, tz)
			bogie.rotation.y = 0.0 if side > 0 else PI
			chassis_root.add_child(bogie)

	# 6. Blender Hero Props: Helm Bridge, Cargo Locker, Twin Exhaust Stacks, Beacon Mast
	var helm: Node3D = assets.instantiate_model("crawler_helm_bridge", Vector3.ONE * 1.45)
	helm.position = sim.get_helm_local_pos()
	chassis_root.add_child(helm)

	var helm_light := OmniLight3D.new()
	helm_light.light_color = Color(1.0, 0.72, 0.30)
	helm_light.light_energy = 2.4
	helm_light.omni_range = 16.0
	helm_light.position = sim.get_helm_local_pos() + Vector3(0.0, 2.8, 0.0)
	chassis_root.add_child(helm_light)

	var locker: Node3D = assets.instantiate_model("crawler_cargo_locker", Vector3.ONE * 1.45)
	locker.position = sim.get_cargo_locker_local_pos()
	chassis_root.add_child(locker)

	for side in [-1.0, 1.0]:
		var ex_stack: Node3D = assets.instantiate_model("crawler_exhaust_stack", Vector3.ONE * 1.75)
		var ex_pos := Vector3(side * (half_w - 2.4), dh, half_l - 5.0)
		ex_stack.position = ex_pos
		chassis_root.add_child(ex_stack)
		_exhaust_world_points.append(ex_pos + Vector3(0.0, 7.6, 0.0))

	var mast: Node3D = assets.instantiate_model("crawler_beacon_mast", Vector3.ONE * 1.7)
	mast.position = Vector3(-apron_w * 0.42, dh, -half_l - GameData.BOW_APRON + 3.0)
	chassis_root.add_child(mast)
	beacon_spinner = mast

	# 7. Dune-Adapting Rear Hydraulic Boarding Ramp
	ramp_pivot = Node3D.new()
	ramp_pivot.name = "RearRampPivot"
	ramp_pivot.position = Vector3(0.0, dh, half_l)
	chassis_root.add_child(ramp_pivot)

	var ramp_len: float = sqrt(GameData.RAMP_LENGTH * GameData.RAMP_LENGTH + dh * dh)
	var ramp_mesh := _add_box(ramp_pivot, Vector3(GameData.RAMP_HALF_WIDTH * 1.92, 0.85, ramp_len), Vector3(0.0, -0.42, ramp_len * 0.5), deck_mat)
	ramp_mesh.name = "RampSlab"
	_add_box(ramp_pivot, Vector3(0.45, 1.1, ramp_len), Vector3(-GameData.RAMP_HALF_WIDTH * 0.94, 0.5, ramp_len * 0.5), hazard_mat)
	_add_box(ramp_pivot, Vector3(0.45, 1.1, ramp_len), Vector3(GameData.RAMP_HALF_WIDTH * 0.94, 0.5, ramp_len * 0.5), hazard_mat)

func rebuild_modules() -> void:
	for c in modules_root.get_children():
		c.queue_free()
	_module_nodes.clear()

	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	var s: float = GameData.MODULE_SCALE
	var scaf_mat := assets.make_pbr_material("metal_hazard", Vector3(1.0, 4.0, 1.0), Color.WHITE, 1.0)

	for mod in sim.modules:
		var mid: String = mod["id"]
		var mtype: String = mod["type"]
		var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)

		var root := Node3D.new()
		root.name = mid
		root.position = Vector3(tc.x, GameData.DECK_HEIGHT, tc.y)
		root.rotation.y = -float(int(mod["rotation"])) * PI * 0.5
		modules_root.add_child(root)

		var holder := Node3D.new()
		holder.name = "StructureHolder"
		root.add_child(holder)

		var refs := {
			"root": root, "holder": holder, "type": mtype,
			"turret": null, "barrels": null, "sails": null,
			"scaffold": null, "progress_lbl": null,
		}

		if mtype == "cannon":
			holder.add_child(assets.instantiate_model("mod_cannon_base", Vector3.ONE * s))
			var turret := Node3D.new()
			turret.position = Vector3(0.0, 2.05 * s, 0.0)
			turret.add_child(assets.instantiate_model("mod_cannon_turret", Vector3.ONE * s))
			var barrels := Node3D.new()
			barrels.position = Vector3(0.0, 0.45 * s, -0.4 * s)
			barrels.add_child(assets.instantiate_model("mod_cannon_barrels", Vector3.ONE * s))
			turret.add_child(barrels)
			holder.add_child(turret)
			refs["turret"] = turret
			refs["barrels"] = barrels
		elif mtype == "condenser":
			holder.add_child(assets.instantiate_model("mod_condenser", Vector3.ONE * s))
			var sails := Node3D.new()
			sails.position = Vector3(0.0, 7.6 * s, 0.0)
			sails.add_child(assets.instantiate_model("mod_condenser_sails", Vector3.ONE * s))
			holder.add_child(sails)
			refs["sails"] = sails
		else:
			holder.add_child(assets.instantiate_model("mod_" + mtype, Vector3.ONE * s))
			if mtype == "smithy":
				var forge_l := OmniLight3D.new()
				forge_l.light_color = Color(1.0, 0.42, 0.10)
				forge_l.light_energy = 3.2
				forge_l.omni_range = 18.0
				forge_l.position = Vector3(-1.8 * s, 1.8 * s, -1.8 * s)
				holder.add_child(forge_l)

		# Under-construction 3D scaffold & world-space progress gauge
		if not bool(mod["completed"]):
			var scaf := Node3D.new()
			scaf.name = "Scaffold"
			for sx in [-5.8, 5.8]:
				for sz in [-5.8, 5.8]:
					_add_box(scaf, Vector3(0.45, 7.5, 0.45), Vector3(sx, 3.75, sz), scaf_mat)
			_add_box(scaf, Vector3(12.0, 0.35, 0.35), Vector3(0.0, 7.4, -5.8), scaf_mat)
			_add_box(scaf, Vector3(12.0, 0.35, 0.35), Vector3(0.0, 7.4, 5.8), scaf_mat)
			var strobe := OmniLight3D.new()
			strobe.light_color = Color(1.0, 0.66, 0.12)
			strobe.light_energy = 2.8
			strobe.omni_range = 20.0
			strobe.position = Vector3(0.0, 8.2, 0.0)
			scaf.add_child(strobe)

			var lbl := Label3D.new()
			lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			lbl.font_size = 48
			lbl.pixel_size = 0.018
			lbl.modulate = Color(1.0, 0.78, 0.25)
			lbl.outline_modulate = Color(0.06, 0.05, 0.04)
			lbl.outline_size = 10
			lbl.position = Vector3(0.0, 9.6, 0.0)
			scaf.add_child(lbl)

			root.add_child(scaf)
			refs["scaffold"] = scaf
			refs["progress_lbl"] = lbl
			_apply_holo_override(holder, assets.scaffold_material)

		_module_nodes[mid] = refs

func _apply_holo_override(node: Node, mat: Material) -> void:
	if node is MeshInstance3D:
		(node as MeshInstance3D).material_override = mat
	for c in node.get_children():
		_apply_holo_override(c, mat)

func sync_from_sim(dt: float) -> void:
	position = Vector3(float(sim.crawler["x"]), float(sim.crawler["y"]), float(sim.crawler["z"]))
	# Match localToWorld(lx, ly, lz) rotation around Y, then pitch/roll
	rotation = Vector3(float(sim.crawler["pitch"]), float(sim.crawler["yaw"]), float(sim.crawler["roll"]))

	if _tread_shader_mat != null:
		_tread_shader_mat.set_shader_parameter("scroll_offset", float(sim.crawler["tread_scroll"]))

	if beacon_spinner != null:
		beacon_spinner.rotation.y += dt * 1.4

	# Adapt rear ramp angle dynamically to desert dune beneath ramp tip!
	if ramp_pivot != null:
		var half_l: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
		var tip_world: Vector3 = sim.local_to_world(0.0, 0.0, half_l + GameData.RAMP_LENGTH)
		var ground_y: float = TerrainMath.get_height(tip_world.x, tip_world.z)
		var top_y: float = float(sim.crawler["y"]) + GameData.DECK_HEIGHT - half_l * sin(float(sim.crawler["pitch"]))
		var drop: float = clampf(top_y - ground_y, 2.0, 28.0)
		ramp_pivot.rotation.x = atan2(drop, GameData.RAMP_LENGTH)

	# Animate deck modules (cannon turrets, condenser sails, rising scaffolds)
	var wind_speed: float = 1.4 + float(sim.weather["intensity"]) * 4.5
	for mod in sim.modules:
		var mid: String = mod["id"]
		if not _module_nodes.has(mid):
			continue
		var refs: Dictionary = _module_nodes[mid]
		if refs["turret"] != null:
			(refs["turret"] as Node3D).rotation.y = float(mod["turret_yaw"])
		if refs["barrels"] != null:
			(refs["barrels"] as Node3D).rotation.x = float(mod["turret_pitch"])
		if refs["sails"] != null:
			(refs["sails"] as Node3D).rotation.y += dt * wind_speed
		if not bool(mod["completed"]) and refs["holder"] != null:
			var frac: float = clampf(float(mod["build_progress"]) / maxf(1.0, float(mod["build_duration"])), 0.08, 1.0)
			(refs["holder"] as Node3D).scale.y = frac
			if refs["progress_lbl"] != null:
				var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
				var pct: int = int(round(frac * 100.0))
				var rem: int = int(ceil(float(mod["build_duration"]) - float(mod["build_progress"])))
				(refs["progress_lbl"] as Label3D).text = "%s\n%d%% (%ds)\n[E/F] WELD" % [String(def["name"]).to_upper(), pct, rem]

func get_exhaust_world_positions() -> Array[Vector3]:
	var out: Array[Vector3] = []
	for lp in _exhaust_world_points:
		out.append(sim.local_to_world(lp.x, lp.y, lp.z))
	return out

func _add_box(parent: Node3D, size: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi
