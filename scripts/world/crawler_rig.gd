class_name CrawlerRig
extends Node3D

## Articulated Terrain-Conforming Crawler Rig (v1.1.0).
## Every (col, row) platform bay and the forward Bow Apron independently bend, pitch,
## and roll over desert dunes across mechanical accordion flex seams & hydraulic hinges.
## Port & Starboard multi-bogie tank tracks feature live telescoping hydraulic suspension
## struts, spinning toothed drive/idler sprockets, and continuous bowing caterpillar track
## belts that curve smoothly over every dune crest and trough.

const SEAM_GAP: float = 3.2
const TRACK_WIDTH: float = 5.4
const TRACK_THICKNESS: float = 0.62

var assets: AssetLibrary
var sim: GameSim

var chassis_root: Node3D
var _bay_nodes: Dictionary = {} # Vector2i(col, row) -> {"node", "module_holder", "cx", "cz", "w", "l"}
var _bow_node: Node3D
var _flex_seams: Array[Dictionary] = [] # {"node", "axis", "lx", "lz", "c0", "r0", "c1", "r1", "is_bow"}
var _flex_hubs: Array[Dictionary] = [] # Center & bow T-junction steel universal-joint deck patches
var _track_sides: Array[Dictionary] = [] # 0=Port(-1), 1=Starboard(+1)
var ramp_pivot: Node3D
var beacon_spinner: Node3D
var _tread_shader_mat_left: ShaderMaterial
var _tread_shader_mat_right: ShaderMaterial
var _module_nodes: Dictionary = {}
var _exhaust_refs: Array[Node3D] = []

func setup(p_assets: AssetLibrary, p_sim: GameSim) -> void:
	assets = p_assets
	sim = p_sim
	chassis_root = Node3D.new()
	chassis_root.name = "ArticulatedChassisRoot"
	add_child(chassis_root)

	var sh := load("res://shaders/scrolling_tread.gdshader") as Shader
	_tread_shader_mat_left = _make_tread_material(sh)
	_tread_shader_mat_right = _make_tread_material(sh)

	rebuild_chassis()
	rebuild_modules()

func _make_tread_material(sh: Shader) -> ShaderMaterial:
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mat.set_shader_parameter("uv_scale", Vector2(1.0, 1.0))
	if assets.pbr_textures.has("metal_tread"):
		mat.set_shader_parameter("tread_albedo", assets.pbr_textures["metal_tread"]["albedo"])
		mat.set_shader_parameter("tread_normal", assets.pbr_textures["metal_tread"]["normal"])
		mat.set_shader_parameter("tread_orm", assets.pbr_textures["metal_tread"]["orm"])
	return mat

func rebuild_chassis() -> void:
	for c in chassis_root.get_children():
		c.queue_free()
	_bay_nodes.clear()
	_flex_seams.clear()
	_flex_hubs.clear()
	_track_sides.clear()
	_exhaust_refs.clear()
	_bow_node = null
	ramp_pivot = null
	beacon_spinner = null

	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	var half_w: float = GameData.get_deck_half_w(cols)
	var half_l: float = GameData.get_deck_half_l(rows)
	var deck_w: float = half_w * 2.0

	var deck_mat := assets.make_pbr_material("metal_deck", Vector3(6.0, 6.0, 1.0), Color(0.92, 0.90, 0.88), 1.25)
	var hull_mat := assets.make_pbr_material("metal_painted_hull", Vector3(4.0, 2.0, 1.0), Color(0.96, 0.94, 0.90), 1.2)
	var rust_mat := assets.make_pbr_material("metal_rust", Vector3(3.0, 2.0, 1.0), Color(0.92, 0.88, 0.84), 1.25)
	var hazard_mat := assets.make_pbr_material("metal_hazard", Vector3(5.0, 0.5, 1.0), Color.WHITE, 1.0)
	var pad_mat := assets.make_pbr_material("concrete_bunker", Vector3(3.5, 3.5, 1.0), Color(0.76, 0.72, 0.66), 1.1)
	var rail_mat := assets.make_pbr_material("metal_gunmetal", Vector3(2.0, 1.0, 1.0), Color(0.78, 0.80, 0.84), 0.95)
	var chrome_mat := assets.make_pbr_material("metal_gunmetal", Vector3(1.0, 3.0, 1.0), Color(0.92, 0.95, 0.98), 0.4)
	chrome_mat.metallic = 0.92
	chrome_mat.roughness = 0.22
	var hydro_jacket_mat := assets.make_pbr_material("metal_hazard", Vector3(1.0, 2.0, 1.0), Color(0.92, 0.78, 0.45), 1.0)

	# 1. Articulated (col, row) Platform Bays — each bends independently over dunes!
	for r in range(rows):
		for c in range(cols):
			var pose: Dictionary = sim.get_bay_pose(c, r)
			var bw: float = float(pose["w"])
			var bl: float = float(pose["l"])
			var slab_w: float = bw - (SEAM_GAP if cols > 1 else 0.0) * (1.0 if (c > 0 and c < cols - 1) else 0.5)
			var slab_l: float = bl - (SEAM_GAP if rows > 1 else 0.0) * (1.0 if (r > 0 and r < rows - 1) else 0.5)
			var off_x: float = 0.0
			if cols > 1:
				if c == 0: off_x = -SEAM_GAP * 0.25
				elif c == cols - 1: off_x = SEAM_GAP * 0.25
			var off_z: float = 0.0
			if rows > 1:
				if r == 0: off_z = -SEAM_GAP * 0.25
				elif r == rows - 1: off_z = SEAM_GAP * 0.25
			# Also trim front edge slightly on front row for the Bow Apron flex seam
			if r == 0:
				slab_l -= SEAM_GAP * 0.5
				off_z += SEAM_GAP * 0.25

			var bay := Node3D.new()
			bay.name = "Bay_%d_%d" % [c, r]
			chassis_root.add_child(bay)

			# Upper diamond-plate steel bay slab & armored lower pontoon belly
			_add_box(bay, Vector3(slab_w, 3.0, slab_l), Vector3(off_x, -1.5, off_z), deck_mat)
			_add_body_collider(bay, Vector3(slab_w, 3.0, slab_l), Vector3(off_x, -1.5, off_z))
			_add_box(bay, Vector3(slab_w - 2.6, 7.6, slab_l - 2.6), Vector3(off_x, -6.8, off_z), hull_mat)
			_add_box(bay, Vector3(slab_w - 1.2, 1.1, slab_l - 1.2), Vector3(off_x, -3.5, off_z), rust_mat)

			# Centered buildable Plot Pad (exact GameData.get_tile_center offset relative to bay center)
			var tc: Vector2 = GameData.get_tile_center(c, r, cols, rows)
			var pad_x: float = tc.x - float(pose["cx"])
			var pad_z: float = tc.y - float(pose["cz"])
			var pad_sz: float = GameData.PLOT_PAD_HALF * 2.0
			_add_box(bay, Vector3(pad_sz, 0.14, pad_sz), Vector3(pad_x, 0.07, pad_z), pad_mat)
			_add_box(bay, Vector3(pad_sz + 0.8, 0.10, 0.45), Vector3(pad_x, 0.08, pad_z - GameData.PLOT_PAD_HALF - 0.2), hazard_mat)
			_add_box(bay, Vector3(pad_sz + 0.8, 0.10, 0.45), Vector3(pad_x, 0.08, pad_z + GameData.PLOT_PAD_HALF + 0.2), hazard_mat)

			# Outer perimeter railings & hazard bumpers ONLY on exterior bay edges
			if c == 0:
				_add_box(bay, Vector3(0.32, 1.15, slab_l), Vector3(-bw * 0.5 + 0.25, 0.58, off_z), rail_mat)
				_add_box(bay, Vector3(0.9, 1.0, slab_l), Vector3(-bw * 0.5 - 0.1, -0.5, off_z), hazard_mat)
			if c == cols - 1:
				_add_box(bay, Vector3(0.32, 1.15, slab_l), Vector3(bw * 0.5 - 0.25, 0.58, off_z), rail_mat)
				_add_box(bay, Vector3(0.9, 1.0, slab_l), Vector3(bw * 0.5 + 0.1, -0.5, off_z), hazard_mat)
			if r == 0:
				_add_box(bay, Vector3(slab_w, 1.0, 0.9), Vector3(off_x, -0.5, -bl * 0.5 + SEAM_GAP * 0.5), hazard_mat)
			if r == rows - 1:
				_add_box(bay, Vector3(slab_w, 1.0, 0.9), Vector3(off_x, -0.5, bl * 0.5 - 0.1), hazard_mat)
				# Rear outer railings leaving central rear ramp mouth clear
				var x_min: float = float(pose["cx"]) - bw * 0.5
				var x_max: float = float(pose["cx"]) + bw * 0.5
				if x_min < -GameData.RAMP_HALF_WIDTH:
					var seg_end: float = minf(x_max, -GameData.RAMP_HALF_WIDTH)
					var seg_w: float = seg_end - x_min
					if seg_w > 1.0:
						var seg_cx: float = (x_min + seg_end) * 0.5 - float(pose["cx"])
						_add_box(bay, Vector3(seg_w, 1.15, 0.32), Vector3(seg_cx, 0.58, bl * 0.5 - 0.2), rail_mat)
				if x_max > GameData.RAMP_HALF_WIDTH:
					var seg_start: float = maxf(x_min, GameData.RAMP_HALF_WIDTH)
					var seg_w: float = x_max - seg_start
					if seg_w > 1.0:
						var seg_cx: float = (seg_start + x_max) * 0.5 - float(pose["cx"])
						_add_box(bay, Vector3(seg_w, 1.15, 0.32), Vector3(seg_cx, 0.58, bl * 0.5 - 0.2), rail_mat)

				# Twin Diesel Exhaust Stacks & Moody Amber Sodium Work-Lamps on rear outer corners
				if c == 0:
					var ex_l: Node3D = assets.instantiate_model("crawler_exhaust_stack", Vector3.ONE * 1.75)
					ex_l.position = Vector3(-bw * 0.5 + 2.4, 0.0, bl * 0.5 - 5.0)
					bay.add_child(ex_l)
					var tip_l := Node3D.new()
					tip_l.position = Vector3(0.0, 7.6, 0.0)
					ex_l.add_child(tip_l)
					_exhaust_refs.append(tip_l)
					_add_sodium_worklamp(bay, Vector3(-bw * 0.5 + 1.8, 3.6, bl * 0.5 - 1.6), 2.6, 20.0)
				if c == cols - 1:
					var ex_r: Node3D = assets.instantiate_model("crawler_exhaust_stack", Vector3.ONE * 1.75)
					ex_r.position = Vector3(bw * 0.5 - 2.4, 0.0, bl * 0.5 - 5.0)
					bay.add_child(ex_r)
					var tip_r := Node3D.new()
					tip_r.position = Vector3(0.0, 7.6, 0.0)
					ex_r.add_child(tip_r)
					_exhaust_refs.append(tip_r)
					_add_sodium_worklamp(bay, Vector3(bw * 0.5 - 1.8, 3.6, bl * 0.5 - 1.6), 2.6, 20.0)

				# Cargo Locker mounted cleanly onto whichever rear bay contains its X coordinate
				var lock_loc: Vector3 = sim.get_cargo_locker_local_pos()
				if lock_loc.x >= x_min and lock_loc.x <= x_max:
					var locker: Node3D = assets.instantiate_model("crawler_cargo_locker", Vector3.ONE * 1.45)
					locker.position = Vector3(lock_loc.x - float(pose["cx"]), 0.0, lock_loc.z - float(pose["cz"]))
					bay.add_child(locker)

			# Front outer deck corner sodium lamps (illuminates bow tracks & flex seams in gloom!)
			if r == 0 and c == 0:
				_add_sodium_worklamp(bay, Vector3(-bw * 0.5 + 1.8, 3.4, -bl * 0.5 + 2.8), 2.4, 22.0)
			if r == 0 and c == cols - 1:
				_add_sodium_worklamp(bay, Vector3(bw * 0.5 - 1.8, 3.4, -bl * 0.5 + 2.8), 2.4, 22.0)

			var mod_holder := Node3D.new()
			mod_holder.name = "BayModules"
			mod_holder.position = Vector3(pad_x, 0.0, pad_z)
			bay.add_child(mod_holder)

			_bay_nodes[Vector2i(c, r)] = {
				"node": bay, "module_holder": mod_holder,
				"cx": float(pose["cx"]), "cz": float(pose["cz"]), "w": bw, "l": bl,
			}

	# 2. Articulated Forward Bow Apron (Helm Bridge + Beacon Mast)
	var apron_w: float = minf(deck_w, 44.0)
	_bow_node = Node3D.new()
	_bow_node.name = "ArticulatedBowApron"
	chassis_root.add_child(_bow_node)
	var bow_l: float = GameData.BOW_APRON - SEAM_GAP * 0.5
	_add_box(_bow_node, Vector3(apron_w, 2.8, bow_l), Vector3(0.0, -1.4, -SEAM_GAP * 0.25), deck_mat)
	_add_body_collider(_bow_node, Vector3(apron_w, 2.8, bow_l), Vector3(0.0, -1.4, -SEAM_GAP * 0.25))
	_add_box(_bow_node, Vector3(apron_w - 3.0, 6.8, bow_l - 1.6), Vector3(0.0, -6.2, -SEAM_GAP * 0.25), rust_mat)
	_add_box(_bow_node, Vector3(apron_w, 1.15, 0.32), Vector3(0.0, 0.58, -GameData.BOW_APRON * 0.5 + 0.2), rail_mat)
	_add_box(_bow_node, Vector3(apron_w + 0.6, 1.0, 0.9), Vector3(0.0, -0.5, -GameData.BOW_APRON * 0.5), hazard_mat)

	var helm_loc: Vector3 = sim.get_helm_local_pos()
	var bow_cz: float = -half_l - GameData.BOW_APRON * 0.5
	var helm: Node3D = assets.instantiate_model("crawler_helm_bridge", Vector3.ONE * 1.45)
	helm.position = Vector3(helm_loc.x, 0.0, helm_loc.z - bow_cz)
	_bow_node.add_child(helm)

	_add_sodium_worklamp(_bow_node, helm.position + Vector3(0.0, 3.2, 0.6), 3.4, 24.0)

	var mast: Node3D = assets.instantiate_model("crawler_beacon_mast", Vector3.ONE * 1.7)
	mast.position = Vector3(-apron_w * 0.42, 0.0, -GameData.BOW_APRON * 0.5 + 3.0)
	_bow_node.add_child(mast)
	beacon_spinner = mast

	# 3. Mechanical Accordion Flex Seams & Hydraulic Hinge Joints between EVERY adjacent bay!
	# 3a. Bow-to-Front-Deck Flex Seam
	_create_flex_seam(0.0, -half_l, apron_w - 1.2, SEAM_GAP + 1.1, false, true, 0, 0, 0, 0, deck_mat)

	# 3b. Transverse Flex Seams between row r and r+1 (across every column c)
	for r in range(rows - 1):
		var z_seam: float = sim.flex_lattice_z[r + 2]
		for c in range(cols):
			var x0: float = sim.flex_lattice_x[c]
			var x1: float = sim.flex_lattice_x[c + 1]
			_create_flex_seam((x0 + x1) * 0.5, z_seam, (x1 - x0) - 1.2, SEAM_GAP + 1.1, false, false, c, r, c, r + 1, deck_mat)

	# 3c. Longitudinal Flex Seams between col c and c+1 (across every row r)
	for c in range(cols - 1):
		var x_seam: float = sim.flex_lattice_x[c + 1]
		for r in range(rows):
			var z0: float = sim.flex_lattice_z[r + 1]
			var z1: float = sim.flex_lattice_z[r + 2]
			_create_flex_seam(x_seam, (z0 + z1) * 0.5, (z1 - z0) - 1.2, SEAM_GAP + 1.1, true, false, c, r, c + 1, r, deck_mat)

	# 3d. Articulated Center & Bow-Junction Flex-Hub Mesh Patches (seals every flex-crease crossing!)
	for c in range(cols - 1):
		var hx: float = sim.flex_lattice_x[c + 1]
		# Interior 4-way center seam crossings (e.g. (0, 0) center of 2x2 Mk I Crawler)
		for r in range(rows - 1):
			var hz: float = sim.flex_lattice_z[r + 2]
			_create_flex_hub(hx, hz, "FlexHub_Center_%d_%d" % [c, r], deck_mat, hull_mat, rail_mat, hazard_mat)
		# Forward Bow T-junction crossing where longitudinal seam meets bow apron seam
		_create_flex_hub(hx, -half_l, "FlexHub_Bow_%d" % c, deck_mat, hull_mat, rail_mat, hazard_mat)

	# 4. Dune-Adapting Rear Hydraulic Boarding Ramp (hinged to rear flexing edge)
	ramp_pivot = Node3D.new()
	ramp_pivot.name = "RearRampPivot"
	chassis_root.add_child(ramp_pivot)
	var dh: float = GameData.DECK_HEIGHT
	var ramp_len: float = sqrt(GameData.RAMP_LENGTH * GameData.RAMP_LENGTH + dh * dh)
	_add_box(ramp_pivot, Vector3(GameData.RAMP_HALF_WIDTH * 1.92, 0.85, ramp_len), Vector3(0.0, -0.42, ramp_len * 0.5), deck_mat)
	_add_body_collider(ramp_pivot, Vector3(GameData.RAMP_HALF_WIDTH * 1.92, 0.85, ramp_len), Vector3(0.0, -0.42, ramp_len * 0.5))
	_add_box(ramp_pivot, Vector3(0.45, 1.1, ramp_len), Vector3(-GameData.RAMP_HALF_WIDTH * 0.94, 0.5, ramp_len * 0.5), hazard_mat)
	_add_box(ramp_pivot, Vector3(0.45, 1.1, ramp_len), Vector3(GameData.RAMP_HALF_WIDTH * 0.94, 0.5, ramp_len * 0.5), hazard_mat)
	_add_sodium_worklamp(ramp_pivot, Vector3(0.0, 2.8, 2.5), 2.8, 18.0)

	# 5. Articulated Multi-Bogie Hydraulic Suspension Tank Tracks (Port & Starboard)
	for side_idx in [0, 1]:
		var side_sign: float = -1.0 if side_idx == 0 else 1.0
		var track_x: float = side_sign * (half_w + 2.5)
		var bogie_list: Array[Dictionary] = sim.track_bogies_left if side_idx == 0 else sim.track_bogies_right

		var side_root := Node3D.new()
		side_root.name = "TrackSide_%s" % ("Port" if side_idx == 0 else "Starboard")
		chassis_root.add_child(side_root)

		# Live-deforming curved caterpillar belt MeshInstance3D (independent Port/Starboard scroll)
		var belt_mi := MeshInstance3D.new()
		belt_mi.name = "CurvedTrackBelt"
		belt_mi.material_override = _tread_shader_mat_left if side_idx == 0 else _tread_shader_mat_right
		belt_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		side_root.add_child(belt_mi)

		# Front Toothed Drive Sprocket & Rear Toothed Idler Sprocket
		var front_sp: Node3D = assets.instantiate_model("crawler_drive_sprocket", Vector3.ONE)
		side_root.add_child(front_sp)
		var rear_sp: Node3D = assets.instantiate_model("crawler_drive_sprocket", Vector3.ONE)
		side_root.add_child(rear_sp)

		var bogie_visuals: Array[Dictionary] = []
		for k in range(bogie_list.size()):
			var b_root := Node3D.new()
			b_root.name = "Bogie_%d" % k
			side_root.add_child(b_root)

			var rocker: Node3D = assets.instantiate_model("crawler_track_bogie", Vector3(1.9, 1.85, 1.75))
			rocker.rotation.y = 0.0 if side_sign > 0 else PI
			b_root.add_child(rocker)
			# Solid track bogie physics collider moving with ground contact
			_add_body_collider(b_root, Vector3(TRACK_WIDTH, 2.4, 4.6), Vector3(0.0, -0.25, 0.0))

			# Upper hydraulic suspension saddle + telescoping cylinder jacket + gleaming chrome piston rod
			var saddle := _add_box(side_root, Vector3(2.8, 1.4, 2.4), Vector3.ZERO, rust_mat)
			var jacket := _add_cyl(side_root, 0.56, 0.56, 1.0, hydro_jacket_mat)
			var piston := _add_cyl(side_root, 0.34, 0.34, 1.0, chrome_mat)
			# Diagonal trailing swing-arm linkage
			var arm := _add_box(side_root, Vector3(0.45, 0.55, 4.2), Vector3.ZERO, rail_mat)

			bogie_visuals.append({
				"rocker": b_root,
				"saddle": saddle,
				"jacket": jacket,
				"piston": piston,
				"arm": arm,
			})

		_track_sides.append({
			"side_sign": side_sign,
			"track_x": track_x,
			"root": side_root,
			"belt_mi": belt_mi,
			"front_sprocket": front_sp,
			"rear_sprocket": rear_sp,
			"bogies": bogie_visuals,
		})

func _create_flex_seam(
	lx: float, lz: float, span_len: float, gap_w: float,
	longitudinal: bool, is_bow: bool,
	c0: int, r0: int, c1: int, r1: int,
	deck_mat: Material
) -> void:
	var seam := Node3D.new()
	seam.name = "FlexSeam_%s_%d_%d" % ["X" if longitudinal else "Z", c0, r0]
	chassis_root.add_child(seam)

	# Flush armored steel expansion bridge plate over the flex crease (prevents visual gaps!)
	var plate_sz: Vector3 = Vector3(gap_w + 0.35, 0.44, span_len) if longitudinal else Vector3(span_len, 0.44, gap_w + 0.35)
	_add_box(seam, plate_sz, Vector3(0.0, -0.24, 0.0), deck_mat)
	_add_body_collider(seam, plate_sz, Vector3(0.0, -0.24, 0.0))

	# Tile 3-5 Blender flex_hinge.glb accordion bellows + hydraulic ram assemblies across the seam!
	var seg_count: int = maxi(3, int(round(span_len / 7.5)))
	var seg_w: float = span_len / float(seg_count)
	for i in range(seg_count):
		var offset: float = -span_len * 0.5 + (float(i) + 0.5) * seg_w
		var hinge: Node3D = assets.instantiate_model("crawler_flex_hinge", Vector3(seg_w * 0.96, 1.85, gap_w))
		if longitudinal:
			hinge.rotation.y = PI * 0.5
			hinge.position = Vector3(0.0, -0.42, offset)
		else:
			hinge.position = Vector3(offset, -0.42, 0.0)
		seam.add_child(hinge)

	_flex_seams.append({
		"node": seam, "longitudinal": longitudinal, "is_bow": is_bow,
		"lx": lx, "lz": lz, "c0": c0, "r0": r0, "c1": c1, "r1": r1,
	})

func _create_flex_hub(
	lx: float, lz: float, hub_name: String,
	deck_mat: Material, hull_mat: Material, rail_mat: Material, hazard_mat: Material
) -> void:
	# Rugged overlapping steel universal-joint deck patch sealing the center flex-seam hole!
	var hub := Node3D.new()
	hub.name = hub_name
	chassis_root.add_child(hub)

	var hub_sz: float = SEAM_GAP + 2.4 # 5.6m x 5.6m overlaps all 4 meeting bay corners cleanly!
	# Flush top diamond-plate steel deck patch (top at y = 0.0, seamless with surrounding bays)
	_add_box(hub, Vector3(hub_sz, 0.80, hub_sz), Vector3(0.0, -0.40, 0.0), deck_mat)
	_add_body_collider(hub, Vector3(hub_sz, 1.20, hub_sz), Vector3(0.0, -0.60, 0.0))

	# Low-profile bolted octagonal turntable ring & center universal-joint kingpin cap
	var ring := _add_cyl(hub, 1.85, 2.05, 0.14, rail_mat)
	ring.position = Vector3(0.0, 0.04, 0.0)
	var cap := _add_cyl(hub, 0.82, 0.96, 0.16, hull_mat)
	cap.position = Vector3(0.0, 0.09, 0.0)

	# 4 corner hazard-stripe expansion gusset plates
	var corner_off: float = hub_sz * 0.5 - 0.55
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			_add_box(hub, Vector3(0.85, 0.08, 0.85), Vector3(sx * corner_off, 0.02, sz * corner_off), hazard_mat)

	# Deep armored underbelly gimbal housing so no daylight ever shows underneath
	_add_box(hub, Vector3(hub_sz - 0.7, 6.2, hub_sz - 0.7), Vector3(0.0, -3.9, 0.0), hull_mat)

	_flex_hubs.append({
		"node": hub, "lx": lx, "lz": lz,
	})

func rebuild_modules() -> void:
	for bay_info in _bay_nodes.values():
		var mh: Node3D = bay_info["module_holder"]
		for ch in mh.get_children():
			ch.queue_free()
	_module_nodes.clear()

	var s: float = GameData.MODULE_SCALE
	var scaf_mat := assets.make_pbr_material("metal_hazard", Vector3(1.0, 4.0, 1.0), Color.WHITE, 1.0)

	for mod in sim.modules:
		var mid: String = mod["id"]
		var mtype: String = mod["type"]
		var key := Vector2i(int(mod["col"]), int(mod["row"]))
		if not _bay_nodes.has(key):
			continue
		var parent_holder: Node3D = _bay_nodes[key]["module_holder"]

		var root := Node3D.new()
		root.name = mid
		root.position = Vector3.ZERO
		root.rotation.y = -float(int(mod["rotation"])) * PI * 0.5
		parent_holder.add_child(root)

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
	var base_y: float = float(sim.crawler["y"])
	position = Vector3(float(sim.crawler["x"]), base_y, float(sim.crawler["z"]))
	# Root stays horizontal yaw-only; every bay, seam, and track articulates freely in local space!
	rotation = Vector3(0.0, float(sim.crawler["yaw"]), 0.0)

	if _tread_shader_mat_left != null:
		_tread_shader_mat_left.set_shader_parameter("scroll_offset", float(sim.crawler.get("tread_scroll_left", sim.crawler["tread_scroll"])) * 2.2)
	if _tread_shader_mat_right != null:
		_tread_shader_mat_right.set_shader_parameter("scroll_offset", float(sim.crawler.get("tread_scroll_right", sim.crawler["tread_scroll"])) * 2.2)

	if beacon_spinner != null:
		beacon_spinner.rotation.y += dt * 1.4

	# 1. Pose every articulated (col, row) platform bay!
	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	for r in range(rows):
		for c in range(cols):
			var key := Vector2i(c, r)
			if not _bay_nodes.has(key):
				continue
			var pose: Dictionary = sim.get_bay_pose(c, r)
			var bnode: Node3D = _bay_nodes[key]["node"]
			bnode.position = Vector3(float(pose["cx"]), float(pose["deck_y"]) - base_y, float(pose["cz"]))
			bnode.rotation = Vector3(float(pose["pitch"]), 0.0, float(pose["roll"]))

	# 2. Pose articulated Bow Apron!
	if _bow_node != null:
		var bpose: Dictionary = sim.get_bow_pose()
		_bow_node.position = Vector3(float(bpose["cx"]), float(bpose["deck_y"]) - base_y, float(bpose["cz"]))
		_bow_node.rotation = Vector3(float(bpose["pitch"]), 0.0, float(bpose["roll"]))

	# 3. Pose every accordion Flex Seam cleanly between its two articulated neighbor bays!
	for seam in _flex_seams:
		var snode: Node3D = seam["node"]
		var lx: float = float(seam["lx"])
		var lz: float = float(seam["lz"])
		var sy: float = sim.sample_flex_ground_y(lx, lz) + GameData.DECK_HEIGHT - base_y
		var p0: Dictionary = sim.get_bow_pose() if bool(seam["is_bow"]) else sim.get_bay_pose(int(seam["c0"]), int(seam["r0"]))
		var p1: Dictionary = sim.get_bay_pose(int(seam["c1"]), int(seam["r1"]))
		var avg_pitch: float = (float(p0["pitch"]) + float(p1["pitch"])) * 0.5
		var avg_roll: float = (float(p0["roll"]) + float(p1["roll"])) * 0.5
		snode.position = Vector3(lx, sy, lz)
		snode.rotation = Vector3(avg_pitch, 0.0, avg_roll)

	# 3b. Pose every Center & Bow-Junction Flex-Hub Patch cleanly across the meeting flex creases!
	for hub in _flex_hubs:
		var hnode: Node3D = hub["node"]
		var lx: float = float(hub["lx"])
		var lz: float = float(hub["lz"])
		var hy: float = sim.sample_flex_ground_y(lx, lz) + GameData.DECK_HEIGHT - base_y
		var h_f: float = sim.sample_flex_ground_y(lx, lz - 3.2)
		var h_b: float = sim.sample_flex_ground_y(lx, lz + 3.2)
		var h_l: float = sim.sample_flex_ground_y(lx - 3.2, lz)
		var h_r: float = sim.sample_flex_ground_y(lx + 3.2, lz)
		var hpitch: float = clampf(atan2(h_f - h_b, 6.4), -0.40, 0.40)
		var hroll: float = clampf(atan2(h_r - h_l, 6.4), -0.35, 0.35)
		hnode.position = Vector3(lx, hy, lz)
		hnode.rotation = Vector3(hpitch, 0.0, hroll)

	# 4. Hinge Rear Boarding Ramp cleanly to the flexing rear deck edge!
	if ramp_pivot != null:
		var half_l: float = GameData.get_deck_half_l(rows)
		var rear_deck_y: float = sim.sample_flex_ground_y(0.0, half_l) + GameData.DECK_HEIGHT
		ramp_pivot.position = Vector3(0.0, rear_deck_y - base_y, half_l)
		var tip_world: Vector3 = sim.local_to_world(0.0, 0.0, half_l + GameData.RAMP_LENGTH)
		var ground_y: float = TerrainMath.get_height(tip_world.x, tip_world.z)
		var drop: float = clampf(rear_deck_y - ground_y, 2.0, 30.0)
		ramp_pivot.rotation.x = atan2(drop, GameData.RAMP_LENGTH)

	# 5. Update Multi-Bogie Hydraulic Suspension & Bowing Continuous Caterpillar Track Belts!
	_update_articulated_tracks(base_y)

	# 6. Animate Deck Modules (Cannons, Condenser Wind Sails, Rising Scaffolds)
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

func _update_articulated_tracks(base_y: float) -> void:
	var half_l: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
	var scroll_l: float = float(sim.crawler.get("tread_scroll_left", sim.crawler["tread_scroll"]))
	var scroll_r: float = float(sim.crawler.get("tread_scroll_right", sim.crawler["tread_scroll"]))

	for side_idx in range(_track_sides.size()):
		var side_data: Dictionary = _track_sides[side_idx]
		var bogie_states: Array[Dictionary] = sim.track_bogies_left if side_idx == 0 else sim.track_bogies_right
		var sprocket_spin: float = -(scroll_l if side_idx == 0 else scroll_r) * 2.4
		var bogie_vis: Array = side_data["bogies"]
		var track_x: float = float(side_data["track_x"])
		var side_sign: float = float(side_data["side_sign"])
		var count: int = mini(bogie_states.size(), bogie_vis.size())
		if count < 2:
			continue

		# Position front Drive Sprocket & rear Idler Sprocket (raised ~3.4m above first/last bogie!)
		var first_b: Dictionary = bogie_states[0]
		var last_b: Dictionary = bogie_states[count - 1]
		var front_z: float = -half_l - 4.8
		var rear_z: float = half_l + 4.8
		var front_sp_y: float = float(first_b["wheel_y"]) + 3.2 - base_y
		var rear_sp_y: float = float(last_b["wheel_y"]) + 3.0 - base_y

		var fsp: Node3D = side_data["front_sprocket"]
		fsp.position = Vector3(track_x, front_sp_y, front_z)
		fsp.rotation = Vector3(sprocket_spin, 0.0, 0.0)

		var rsp: Node3D = side_data["rear_sprocket"]
		rsp.position = Vector3(track_x, rear_sp_y, rear_z)
		rsp.rotation = Vector3(sprocket_spin, 0.0, 0.0)

		# Position every sprung bogie carriage & dynamically stretch its telescoping hydraulic suspension strut!
		var bottom_pts: Array[Vector2] = [] # Vector2(z, y)
		var top_pts: Array[Vector2] = []

		for k in range(count):
			var st: Dictionary = bogie_states[k]
			var vis: Dictionary = bogie_vis[k]
			var lz: float = float(st["lz"])
			var wheel_y_local: float = float(st["wheel_y"]) - base_y
			var mount_y_local: float = float(st["mount_y"]) - base_y
			var bpitch: float = float(st["pitch"])

			# Bogie rocker carriage sits right above ground-contact belt & pitches with local sand dune!
			var rocker: Node3D = vis["rocker"]
			rocker.position = Vector3(track_x + side_sign * 0.35, wheel_y_local + 1.55, lz)
			rocker.rotation = Vector3(bpitch, 0.0, 0.0)

			# Upper saddle bolted to flexing outer hull
			var saddle: MeshInstance3D = vis["saddle"]
			saddle.position = Vector3(track_x - side_sign * 0.9, mount_y_local, lz)

			# Telescoping Hydraulic Suspension Strut (upper jacket + lower chrome piston rod)
			var axle_y: float = wheel_y_local + 1.85
			var strut_len: float = maxf(1.8, mount_y_local - axle_y)
			var jacket_h: float = minf(strut_len * 0.58, 5.2)
			var piston_h: float = maxf(0.8, strut_len - jacket_h * 0.45)

			var jacket: MeshInstance3D = vis["jacket"]
			jacket.position = Vector3(track_x - side_sign * 0.4, mount_y_local - jacket_h * 0.5, lz)
			jacket.scale = Vector3(1.0, jacket_h, 1.0)

			var piston: MeshInstance3D = vis["piston"]
			piston.position = Vector3(track_x - side_sign * 0.4, axle_y + piston_h * 0.5, lz)
			piston.scale = Vector3(1.0, piston_h, 1.0)

			# Trailing swing-arm connecting hull strut bracket to bogie axle
			var arm: MeshInstance3D = vis["arm"]
			var arm_mid_y: float = (mount_y_local - 1.4 + axle_y) * 0.5
			arm.position = Vector3(track_x - side_sign * 1.45, arm_mid_y, lz - 1.2)
			arm.rotation = Vector3(atan2((mount_y_local - 1.4) - axle_y, 3.2), 0.0, 0.0)

			# Bottom grouser cleats press cleanly right onto the physics-collided desert floor!
			bottom_pts.append(Vector2(lz, wheel_y_local + 0.06))
			top_pts.append(Vector2(lz, maxf(wheel_y_local + 4.9, mount_y_local - 3.6)))

		# Build continuous closed curved caterpillar track belt loop (bows & curves with terrain!)
		var belt_loop: Array[Vector2] = [] # Closed loop of (z, y) points in CW order around track
		var sp_r: float = 2.35

		# 1. Bottom ground-hugging run (rear -> front so outward normal faces down/out!)
		for k in range(count - 1, -1, -1):
			belt_loop.append(bottom_pts[k])

		# 2. Front drive sprocket wrap arc (from bottom -90 deg around front -Z to top +90 deg)
		for a_i in range(1, 7):
			var ang: float = lerpf(-PI * 0.5, PI * 0.5, float(a_i) / 6.0)
			belt_loop.append(Vector2(front_z - cos(ang) * sp_r, front_sp_y + sin(ang) * sp_r))

		# 3. Upper return run (front -> rear following flexing hull rollers)
		for k in range(count):
			belt_loop.append(top_pts[k])

		# 4. Rear idler sprocket wrap arc (from top +90 deg around rear +Z to bottom -90 deg)
		for a_i in range(1, 6):
			var ang: float = lerpf(PI * 0.5, -PI * 0.5, float(a_i) / 6.0)
			belt_loop.append(Vector2(rear_z + cos(ang) * sp_r, rear_sp_y + sin(ang) * sp_r))

		var belt_mi: MeshInstance3D = side_data["belt_mi"]
		belt_mi.mesh = _build_curved_belt_mesh(belt_loop, track_x, TRACK_WIDTH, TRACK_THICKNESS)

func _build_curved_belt_mesh(loop: Array[Vector2], center_x: float, width: float, thickness: float) -> ArrayMesh:
	var n: int = loop.size()
	var hw: float = width * 0.5
	var x_l: float = center_x - hw
	var x_r: float = center_x + hw

	# Compute outward 2D normals (nz, ny) for each loop vertex so belt has crisp solid thickness
	var out_pts: Array[Vector2] = []
	var in_pts: Array[Vector2] = []
	var arc_v: PackedFloat32Array = PackedFloat32Array()
	out_pts.resize(n)
	in_pts.resize(n)
	arc_v.resize(n + 1)
	arc_v[0] = 0.0

	for i in range(n):
		var prev: Vector2 = loop[(i - 1 + n) % n]
		var curr: Vector2 = loop[i]
		var next: Vector2 = loop[(i + 1) % n]
		var tang: Vector2 = (next - prev).normalized()
		# Outward normal for CW loop in (z, y): (-tang.y, tang.x) points outward (down on bottom, up on top)
		var norm2 := Vector2(tang.y, -tang.x).normalized()
		out_pts[i] = curr + norm2 * (thickness * 0.5)
		in_pts[i] = curr - norm2 * (thickness * 0.5)
		arc_v[i + 1] = arc_v[i] + curr.distance_to(next)

	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var uvs := PackedVector2Array()
	var indices := PackedInt32Array()

	var add_quad := func(a: Vector3, b: Vector3, c: Vector3, d: Vector3, nrm: Vector3, u0: float, u1: float, v0: float, v1: float):
		var base: int = verts.size()
		verts.append(a); verts.append(b); verts.append(c); verts.append(d)
		norms.append(nrm); norms.append(nrm); norms.append(nrm); norms.append(nrm)
		uvs.append(Vector2(u0, v0)); uvs.append(Vector2(u1, v0))
		uvs.append(Vector2(u1, v1)); uvs.append(Vector2(u0, v1))
		indices.append(base); indices.append(base + 1); indices.append(base + 2)
		indices.append(base); indices.append(base + 2); indices.append(base + 3)

	var uv_meter_v: float = 0.28 # 1 full tile every ~3.5m of caterpillar cleats
	for i in range(n):
		var j: int = (i + 1) % n
		var v0: float = arc_v[i] * uv_meter_v
		var v1: float = arc_v[i + 1] * uv_meter_v

		var o0_l := Vector3(x_l, out_pts[i].y, out_pts[i].x)
		var o0_r := Vector3(x_r, out_pts[i].y, out_pts[i].x)
		var o1_r := Vector3(x_r, out_pts[j].y, out_pts[j].x)
		var o1_l := Vector3(x_l, out_pts[j].y, out_pts[j].x)

		var i0_l := Vector3(x_l, in_pts[i].y, in_pts[i].x)
		var i0_r := Vector3(x_r, in_pts[i].y, in_pts[i].x)
		var i1_r := Vector3(x_r, in_pts[j].y, in_pts[j].x)
		var i1_l := Vector3(x_l, in_pts[j].y, in_pts[j].x)

		var seg_d: Vector2 = loop[j] - loop[i]
		var out_n2 := Vector2(seg_d.y, -seg_d.x).normalized()
		var out_n3 := Vector3(0.0, out_n2.y, out_n2.x)

		# Outer grouser tread face
		add_quad.call(o0_l, o0_r, o1_r, o1_l, out_n3, 0.0, 1.5, v0, v1)
		# Inner belt face
		add_quad.call(i0_r, i0_l, i1_l, i1_r, -out_n3, 0.0, 1.5, v0, v1)
		# Left & right armored track sidewalls
		add_quad.call(i0_l, o0_l, o1_l, i1_l, Vector3(-1.0, 0.0, 0.0), 0.0, 0.25, v0, v1)
		add_quad.call(o0_r, i0_r, i1_r, o1_r, Vector3(1.0, 0.0, 0.0), 0.0, 0.25, v0, v1)

	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = norms
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	arrays[Mesh.ARRAY_INDEX] = indices

	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh

func get_exhaust_world_positions() -> Array[Vector3]:
	var out: Array[Vector3] = []
	for tip in _exhaust_refs:
		if is_instance_valid(tip) and tip.is_inside_tree():
			out.append(tip.global_position)
	if out.is_empty():
		var half_w: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
		var half_l: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
		for side in [-1.0, 1.0]:
			out.append(sim.get_deck_world_pos(side * (half_w - 2.4), 7.6, half_l - 5.0))
	return out

func get_bogie_dust_world_positions() -> Array[Vector3]:
	var out: Array[Vector3] = []
	var half_w: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
	for side_idx in [0, 1]:
		var side_sign: float = -1.0 if side_idx == 0 else 1.0
		var list: Array[Dictionary] = sim.track_bogies_left if side_idx == 0 else sim.track_bogies_right
		if list.is_empty():
			continue
		# Emit sand dust wakes only from bogies currently colliding with the desert floor!
		for idx in [list.size() - 1, list.size() / 2, 1]:
			if idx < 0 or idx >= list.size():
				continue
			var b: Dictionary = list[idx]
			if not bool(b.get("in_contact", true)):
				continue
			var wp: Vector3 = sim.local_to_world(side_sign * (half_w + 2.5), 0.0, float(b["lz"]))
			wp.y = float(b["wheel_y"]) + 0.45
			out.append(wp)
	return out

func consume_bogie_impact_dust() -> Array[Dictionary]:
	# Returns heavy dune-impact sand bursts whenever a falling bogie slams back onto the desert floor
	var out: Array[Dictionary] = []
	var half_w: float = GameData.get_deck_half_w(int(sim.crawler["cols"]))
	for side_idx in [0, 1]:
		var side_sign: float = -1.0 if side_idx == 0 else 1.0
		var list: Array[Dictionary] = sim.track_bogies_left if side_idx == 0 else sim.track_bogies_right
		for b in list:
			var imp: float = float(b.get("impact_dust", 0.0))
			if imp > 0.05:
				b["impact_dust"] = 0.0
				var wp: Vector3 = sim.local_to_world(side_sign * (half_w + 2.5), 0.0, float(b["lz"]))
				wp.y = float(b["wheel_y"]) + 0.4
				out.append({"pos": wp, "strength": imp})
	return out

func _add_body_collider(parent: Node3D, size: Vector3, pos: Vector3) -> AnimatableBody3D:
	var body := AnimatableBody3D.new()
	body.sync_to_physics = false
	body.position = pos
	var col := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = size
	col.shape = shape
	body.add_child(col)
	parent.add_child(body)
	return body

func _add_box(parent: Node3D, size: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi

func _add_cyl(parent: Node3D, r_top: float, r_bot: float, height: float, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = r_top
	cm.bottom_radius = r_bot
	cm.height = height
	cm.radial_segments = 16
	mi.mesh = cm
	mi.material_override = mat
	parent.add_child(mi)
	return mi

func _add_sodium_worklamp(parent: Node3D, pos: Vector3, energy: float = 2.6, light_range: float = 20.0) -> void:
	# Rugged industrial sodium-vapor floodlight fixture + warm glow bulb (cuts through dark Arrakis dust haze!)
	var mount := Node3D.new()
	mount.position = pos
	parent.add_child(mount)

	var post_h: float = maxf(0.4, pos.y)
	var post_mat := StandardMaterial3D.new()
	post_mat.albedo_color = Color(0.11, 0.11, 0.10)
	post_mat.metallic = 0.78
	post_mat.roughness = 0.65
	var post := _add_cyl(mount, 0.08, 0.10, post_h, post_mat)
	post.position = Vector3(0.0, -post_h * 0.5, 0.0)

	var bulb := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.22
	sm.height = 0.34
	bulb.mesh = sm
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = Color(1.0, 0.74, 0.32)
	bmat.emission_enabled = true
	bmat.emission = Color(1.0, 0.66, 0.22)
	bmat.emission_energy_multiplier = 4.2
	bulb.material_override = bmat
	bulb.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mount.add_child(bulb)

	var light := OmniLight3D.new()
	light.light_color = Color(1.0, 0.68, 0.28)
	light.light_energy = energy
	light.omni_range = light_range
	light.omni_attenuation = 1.45
	light.light_volumetric_fog_energy = 1.85
	light.shadow_enabled = false
	mount.add_child(light)

