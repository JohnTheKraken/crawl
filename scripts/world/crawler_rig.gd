class_name CrawlerRig
extends Node3D

## CRAWL v2.1.0 Colossal 4-Acre Articulated War-Rig Chassis, Visible Track Physics & Interior Builder.
## - 128m x 128m (~4.05 sq acres) flexing platform bays + sealed center universal-joint hubs
## - Reconfigured Yellow Split-Level Panoramic Bow Helm (both opposite side doors open onto solid top deck;
##   zero-gap stairs to fitted Driver's Seat; above + underbelly glass; live 3D Radar; rear Engine Room door)
## - Enclosed Top-Deck Companionway Doghouse & Walkable Belly Engine Room (6 Sea-of-Thieves stations)
## - Open-silhouette Quad Articulated Tank Track Pods: 1:1 spoked spinning road wheels, spinning upper
##   return rollers, toothed spinning front/rear drive sprockets, live-bowing caterpillar belt, AND
##   34 physical 3D steel grouser cleats marching around each track loop in lockstep with sand wakes!
## - Colossal Blue 90-Degree Siege Dome Cannon with 3D Old-Tank Vision-Slit Gunner Cockpit (zero clipping!)
## - Quarter-Crawler Bastion Wall Node (Orange Reinforced Blast Floor + Red L-Shaped Perimeter Walls)

const SEAM_GAP: float = 3.6
const TRACK_WIDTH: float = 6.8
const TRACK_THICKNESS: float = 0.62
const WHEEL_RADIUS: float = 1.55
const SPROCKET_RADIUS: float = 1.95
const CLEATS_PER_POD: int = 34

var assets: AssetLibrary
var sim: GameSim

var chassis_root: Node3D
var _bay_nodes: Dictionary = {} # Vector2i(col, row) -> {"node", "module_holder", "cx", "cz", "w", "l"}
var _bow_helm_node: Node3D
var _belly_root: Node3D
var _flex_seams: Array[Dictionary] = []
var _flex_hubs: Array[Dictionary] = []
var _track_pods: Array[Dictionary] = [] # Independent front/rear track pods per side!
var _track_sides: Array[Dictionary] = [] # Alias view exposing belt_mi for tests/queries
var _ladder_nodes: Dictionary = {}
var _engine_station_nodes: Dictionary = {}
var _belly_alarm_lights: Array[OmniLight3D] = []
var _exhaust_refs: Array[Node3D] = []
var _exhaust_glow_lights: Array[OmniLight3D] = []
var _module_nodes: Dictionary = {}

var beacon_spinner: Node3D
var _tread_shader_mats: Array[ShaderMaterial] = [] # 4 independent per-row scrolling tread shaders!
var _cleat_mesh: BoxMesh
var _cleat_mat: StandardMaterial3D
var _helm_radar_viewport: SubViewport
var _helm_radar_canvas: RadarCanvas

func setup(p_assets: AssetLibrary, p_sim: GameSim) -> void:
	assets = p_assets
	sim = p_sim
	chassis_root = Node3D.new()
	chassis_root.name = "ArticulatedChassisRoot"
	add_child(chassis_root)

	var sh := load("res://shaders/scrolling_tread.gdshader") as Shader
	_tread_shader_mats.clear()
	for _ri in range(4):
		_tread_shader_mats.append(_make_tread_material(sh))

	_cleat_mesh = BoxMesh.new()
	_cleat_mesh.size = Vector3(TRACK_WIDTH + 0.32, 0.24, 0.52)
	_cleat_mat = assets.make_pbr_material("metal_gunmetal", Vector3(2.0, 0.5, 1.0), Color(0.84, 0.80, 0.74), 1.2)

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
	_track_pods.clear()
	_track_sides.clear()
	_ladder_nodes.clear()
	_engine_station_nodes.clear()
	_belly_alarm_lights.clear()
	_exhaust_refs.clear()
	_exhaust_glow_lights.clear()
	_bow_helm_node = null
	_belly_root = null
	beacon_spinner = null
	_helm_radar_viewport = null
	_helm_radar_canvas = null

	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	var half_w: float = GameData.get_deck_half_w(cols)
	var half_l: float = GameData.get_deck_half_l(rows)

	var deck_mat := assets.make_pbr_material("metal_deck", Vector3(8.0, 8.0, 1.0), Color(0.92, 0.90, 0.88), 1.25)
	var hull_mat := assets.make_pbr_material("metal_painted_hull", Vector3(5.0, 2.5, 1.0), Color(0.95, 0.92, 0.88), 1.2)
	var rust_mat := assets.make_pbr_material("metal_rust", Vector3(3.5, 2.5, 1.0), Color(0.92, 0.88, 0.84), 1.25)
	var hazard_mat := assets.make_pbr_material("metal_hazard", Vector3(6.0, 0.5, 1.0), Color.WHITE, 1.0)
	var pad_mat := assets.make_pbr_material("concrete_bunker", Vector3(5.0, 5.0, 1.0), Color(0.74, 0.70, 0.64), 1.15)
	var rail_mat := assets.make_pbr_material("metal_gunmetal", Vector3(2.5, 1.0, 1.0), Color(0.78, 0.80, 0.84), 0.95)
	var belly_wall_mat := assets.make_pbr_material("metal_corrugated", Vector3(5.0, 2.0, 1.0), Color(0.72, 0.70, 0.66), 1.25)
	var chrome_mat := assets.make_pbr_material("metal_gunmetal", Vector3(1.0, 3.0, 1.0), Color(0.92, 0.95, 0.98), 0.4)
	chrome_mat.metallic = 0.92
	chrome_mat.roughness = 0.22
	var hydro_jacket_mat := assets.make_pbr_material("metal_hazard", Vector3(1.0, 2.0, 1.0), Color(0.92, 0.78, 0.45), 1.0)

	# ── 1. COLOSSAL 4-ACRE ARTICULATED PLATFORM BAYS (128m x 128m Mk I) ──────
	# High-clearance side fascia (y = -4.2 .. 0.0) leaves 10.3m of open side daylight so all 4
	# tank track pods, hydraulic struts, spinning wheels & 6.0m recessed center keel are crystal clear!
	var hull_depth: float = GameData.DECK_HEIGHT - GameData.BELLY_KEEL_Y # 8.5m center keel depth (6.0m above flat sand)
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

			var bay := Node3D.new()
			bay.name = "Bay_%d_%d" % [c, r]
			chassis_root.add_child(bay)

			# Companionway Stairwell hatchway bounds in this bay's local coordinates (open from Rear Helm Door z=+7.45 to Belly landing z=+19.75!)
			var bay_cx: float = float(pose["cx"])
			var bay_cz: float = float(pose["cz"])
			var cut_x0: float = -2.62 - bay_cx
			var cut_x1: float = 2.62 - bay_cx
			var cut_z0: float = (-half_l + 7.45) - bay_cz
			var cut_z1: float = (-half_l + 19.75) - bay_cz

			# Upper diamond-plate steel deck slab (y = -1.9 .. 0.0) with clean stairwell hatch cutout!
			_add_box_with_cutout(
				bay, off_x - slab_w * 0.5, off_x + slab_w * 0.5,
				off_z - slab_l * 0.5, off_z + slab_l * 0.5,
				-0.95, 1.9, cut_x0, cut_x1, cut_z0, cut_z1, deck_mat
			)

			# Crisp upper side hull girder (2.3m deep -> bottom sits 10.3m above sand, exposing full track pods!)
			var fascia_h: float = 2.3
			if c == 0:
				_add_box(bay, Vector3(3.2, fascia_h, slab_l - 1.0), Vector3(-bw * 0.5 + 1.8, -1.9 - fascia_h * 0.5, off_z), hull_mat)
			if c == cols - 1:
				_add_box(bay, Vector3(3.2, fascia_h, slab_l - 1.0), Vector3(bw * 0.5 - 1.8, -1.9 - fascia_h * 0.5, off_z), hull_mat)
			if r == 0:
				_add_box(bay, Vector3(slab_w - 1.0, fascia_h, 3.2), Vector3(off_x, -1.9 - fascia_h * 0.5, -bl * 0.5 + 1.7), rust_mat)
			if r == rows - 1:
				_add_box(bay, Vector3(slab_w - 1.0, fascia_h + 1.6, 3.6), Vector3(off_x, -1.9 - (fascia_h + 1.6) * 0.5, bl * 0.5 - 1.9), hull_mat)

			# High-clearance under-deck steel suspension cross-girders (y = -2.6m -> 11.9m above sand!)
			# Leaves 5m+ of open hydraulic suspension daylight above the 2 inner track rows while keeping
			# the central Belly Engine Room's 6.0m armored keel wide open and unobstructed!
			var x_min_bay: float = bay_cx - bw * 0.5
			var x_max_bay: float = bay_cx + bw * 0.5
			for row_spec in GameData.get_track_row_specs(cols):
				if bool(row_spec["is_inner"]):
					var rlx: float = float(row_spec["lx"])
					if rlx >= x_min_bay - 2.0 and rlx <= x_max_bay + 2.0:
						var rel_beam_x: float = rlx - bay_cx
						_add_box(bay, Vector3(6.2, 1.25, slab_l - 6.0), Vector3(rel_beam_x, -2.55, off_z), rust_mat)
						_add_box(bay, Vector3(7.4, 0.38, slab_l - 6.0), Vector3(rel_beam_x, -3.20, off_z), hull_mat)
			for rib_z in [-slab_l * 0.30, 0.0, slab_l * 0.30]:
				_add_box_with_cutout(
					bay, off_x - (slab_w - 4.0) * 0.5, off_x + (slab_w - 4.0) * 0.5,
					off_z + rib_z - 0.925, off_z + rib_z + 0.925,
					-2.35, 0.95, cut_x0, cut_x1, cut_z0, cut_z1, rust_mat
				)

			# Centered 42m x 42m Buildable Node Pad (also notched cleanly around stairwell on odd-column Mk II/III!)
			var tc: Vector2 = GameData.get_tile_center(c, r, cols, rows)
			var pad_x: float = tc.x - bay_cx
			var pad_z: float = tc.y - bay_cz
			var pad_sz: float = GameData.PLOT_PAD_HALF * 2.0
			_add_box_with_cutout(
				bay, pad_x - GameData.PLOT_PAD_HALF, pad_x + GameData.PLOT_PAD_HALF,
				pad_z - GameData.PLOT_PAD_HALF, pad_z + GameData.PLOT_PAD_HALF,
				0.07, 0.14, cut_x0, cut_x1, cut_z0, cut_z1, pad_mat
			)
			_add_box_with_cutout(
				bay, pad_x - (pad_sz + 1.2) * 0.5, pad_x + (pad_sz + 1.2) * 0.5,
				pad_z - GameData.PLOT_PAD_HALF - 0.525, pad_z - GameData.PLOT_PAD_HALF + 0.025,
				0.08, 0.10, cut_x0, cut_x1, cut_z0, cut_z1, hazard_mat
			)
			_add_box_with_cutout(
				bay, pad_x - (pad_sz + 1.2) * 0.5, pad_x + (pad_sz + 1.2) * 0.5,
				pad_z + GameData.PLOT_PAD_HALF - 0.025, pad_z + GameData.PLOT_PAD_HALF + 0.525,
				0.08, 0.10, cut_x0, cut_x1, cut_z0, cut_z1, hazard_mat
			)

			# Exterior perimeter railings & hazard bumpers (with clean openings at Bow Helm & 4 Ladders!)
			var x_min: float = float(pose["cx"]) - bw * 0.5
			var x_max: float = float(pose["cx"]) + bw * 0.5
			if c == 0:
				_add_box(bay, Vector3(0.36, 1.2, slab_l), Vector3(-bw * 0.5 + 0.28, 0.60, off_z), rail_mat)
				_add_box(bay, Vector3(1.1, 1.1, slab_l), Vector3(-bw * 0.5 - 0.1, -0.5, off_z), hazard_mat)
			if c == cols - 1:
				_add_box(bay, Vector3(0.36, 1.2, slab_l), Vector3(bw * 0.5 - 0.28, 0.60, off_z), rail_mat)
				_add_box(bay, Vector3(1.1, 1.1, slab_l), Vector3(bw * 0.5 + 0.1, -0.5, off_z), hazard_mat)
			if r == 0:
				_add_segmented_edge_railing(bay, x_min, x_max, float(pose["cx"]), -bl * 0.5 + 0.25, [
					Vector2(-8.0, 8.0), # Bow Helm mouth
					Vector2(-GameData.LADDER_X_OFFSET - 2.0, -GameData.LADDER_X_OFFSET + 2.0),
					Vector2(GameData.LADDER_X_OFFSET - 2.0, GameData.LADDER_X_OFFSET + 2.0),
				], rail_mat)
				_add_box(bay, Vector3(slab_w, 1.1, 1.1), Vector3(off_x, -0.5, -bl * 0.5 + 0.1), hazard_mat)
			if r == rows - 1:
				_add_segmented_edge_railing(bay, x_min, x_max, float(pose["cx"]), bl * 0.5 - 0.25, [
					Vector2(-GameData.LADDER_X_OFFSET - 2.0, -GameData.LADDER_X_OFFSET + 2.0),
					Vector2(GameData.LADDER_X_OFFSET - 2.0, GameData.LADDER_X_OFFSET + 2.0),
				], rail_mat)
				_add_box(bay, Vector3(slab_w, 1.1, 1.1), Vector3(off_x, -0.5, bl * 0.5 - 0.1), hazard_mat)

				# ── TWIN MASSIVE STERN EXHAUST TURBINES (wide-set clear of rear ladders!) ──
				var ex_offset: float = 21.5
				if x_min <= -ex_offset and x_max >= -ex_offset:
					_mount_stern_exhaust(bay, -ex_offset - float(pose["cx"]), bl * 0.5 - 0.6)
				if x_min <= ex_offset and x_max >= ex_offset:
					_mount_stern_exhaust(bay, ex_offset - float(pose["cx"]), bl * 0.5 - 0.6)

				# Deck Cargo Locker at stern center
				var lock_loc: Vector3 = sim.get_cargo_locker_local_pos()
				if lock_loc.x >= x_min and lock_loc.x <= x_max:
					var locker: Node3D = assets.instantiate_model("crawler_cargo_locker", Vector3.ONE * 1.55)
					locker.position = Vector3(lock_loc.x - float(pose["cx"]), 0.0, lock_loc.z - float(pose["cz"]))
					bay.add_child(locker)

			# Corner Poly Haven Industrial Floodlights + sodium illumination across the 4-acre deck
			if r == 0 and c == 0:
				_add_sodium_worklamp(bay, Vector3(-bw * 0.5 + 2.8, 4.4, -bl * 0.5 + 3.2), 3.4, 36.0)
				var fl0: Node3D = assets.instantiate_model("prop_flood_lights", Vector3.ONE * 1.15)
				fl0.position = Vector3(-bw * 0.5 + 4.4, 0.0, -bl * 0.5 + 4.2)
				fl0.rotation.y = -PI * 0.25
				bay.add_child(fl0)
			if r == 0 and c == cols - 1:
				_add_sodium_worklamp(bay, Vector3(bw * 0.5 - 2.8, 4.4, -bl * 0.5 + 3.2), 3.4, 36.0)
				var fl1: Node3D = assets.instantiate_model("prop_flood_lights", Vector3.ONE * 1.15)
				fl1.position = Vector3(bw * 0.5 - 4.4, 0.0, -bl * 0.5 + 4.2)
				fl1.rotation.y = PI * 0.25
				bay.add_child(fl1)
			if r == rows - 1 and c == 0:
				_add_sodium_worklamp(bay, Vector3(-bw * 0.5 + 2.8, 4.4, bl * 0.5 - 2.8), 3.4, 36.0)
			if r == rows - 1 and c == cols - 1:
				_add_sodium_worklamp(bay, Vector3(bw * 0.5 - 2.8, 4.4, bl * 0.5 - 2.8), 3.4, 36.0)

			var mod_holder := Node3D.new()
			mod_holder.name = "BayModules"
			mod_holder.position = Vector3(pad_x, 0.0, pad_z)
			bay.add_child(mod_holder)

			_bay_nodes[Vector2i(c, r)] = {
				"node": bay, "module_holder": mod_holder,
				"cx": float(pose["cx"]), "cz": float(pose["cz"]), "w": bw, "l": bl,
			}

	# ── 2. PUSHED-FORWARD YELLOW SPLIT-LEVEL PANORAMIC BOW HELM ──────────────
	_bow_helm_node = Node3D.new()
	_bow_helm_node.name = "YellowPanoramicBowHelm"
	chassis_root.add_child(_bow_helm_node)

	var helm_mdl: Node3D = assets.instantiate_model("crawler_helm_cockpit", Vector3.ONE)
	helm_mdl.name = "HelmCockpitModel"
	_bow_helm_node.add_child(helm_mdl)

	# Poly Haven industrial searchlight mounted on the Bow Helm roof looking forward over the desert!
	var roof_sl: Node3D = assets.instantiate_model("prop_searchlight", Vector3.ONE * 1.45)
	roof_sl.position = Vector3(5.6, 4.92, -3.4)
	_bow_helm_node.add_child(roof_sl)

	# Bright warm interior bridge & cockpit worklights so the Helm is always clear & inviting!
	for lp in [Vector3(0.0, 3.6, 2.8), Vector3(0.0, 2.9, -7.2)]:
		var hl := OmniLight3D.new()
		hl.light_color = Color(1.0, 0.82, 0.52)
		hl.light_energy = 2.8
		hl.omni_range = 20.0
		hl.position = lp
		_bow_helm_node.add_child(hl)

	var belly_sign := _make_label3d("▼ ENGINE ROOM STAIRS ▼", 32, Color(1.0, 0.80, 0.26))
	belly_sign.position = Vector3(0.0, 3.55, 6.85)
	_bow_helm_node.add_child(belly_sign)

	_build_helm_3d_radar_screen(_bow_helm_node)

	var mast: Node3D = assets.instantiate_model("crawler_beacon_mast", Vector3.ONE * 1.45)
	mast.position = Vector3(-6.2, 4.68, 4.2)
	_bow_helm_node.add_child(mast)
	beacon_spinner = mast

	# ── 3. WALKABLE ENCLOSED COMPANIONWAY STAIRS & BELLY ENGINE ROOM ─────────
	_build_belly_engine_room(deck_mat, belly_wall_mat, hull_mat, rail_mat, hazard_mat)

	# ── 4. MECHANICAL ACCORDION FLEX SEAMS & SEALED CENTER UNIVERSAL-JOINT HUBS ─
	for r in range(rows - 1):
		var z_seam: float = sim.flex_lattice_z[r + 2]
		for c in range(cols):
			var x0: float = sim.flex_lattice_x[c]
			var x1: float = sim.flex_lattice_x[c + 1]
			_create_flex_seam((x0 + x1) * 0.5, z_seam, (x1 - x0) - 1.2, SEAM_GAP + 1.1, false, false, c, r, c, r + 1, deck_mat)

	for c in range(cols - 1):
		var x_seam: float = sim.flex_lattice_x[c + 1]
		for r in range(rows):
			var z0: float = sim.flex_lattice_z[r + 1]
			var z1: float = sim.flex_lattice_z[r + 2]
			var seg_z0: float = z0 + 0.6
			var seg_z1: float = z1 - 0.6
			if r == 0 and abs(x_seam) < 3.0:
				# Keep the Companionway Stairwell hatchway (z = -half_l+7.45 .. -half_l+19.75) 100% OPEN!
				var hatch_z0: float = -half_l + 7.45
				var hatch_z1: float = -half_l + 19.75
				if hatch_z0 - seg_z0 > 1.0:
					_create_flex_seam(x_seam, (seg_z0 + hatch_z0) * 0.5, hatch_z0 - seg_z0, SEAM_GAP + 1.1, true, false, c, r, c + 1, r, deck_mat)
				if seg_z1 - hatch_z1 > 1.0:
					_create_flex_seam(x_seam, (hatch_z1 + seg_z1) * 0.5, seg_z1 - hatch_z1, SEAM_GAP + 1.1, true, false, c, r, c + 1, r, deck_mat)
			else:
				_create_flex_seam(x_seam, (seg_z0 + seg_z1) * 0.5, seg_z1 - seg_z0, SEAM_GAP + 1.1, true, false, c, r, c + 1, r, deck_mat)

	for c in range(cols - 1):
		var hx: float = sim.flex_lattice_x[c + 1]
		for r in range(rows - 1):
			var hz: float = sim.flex_lattice_z[r + 2]
			_create_flex_hub(hx, hz, "FlexHub_Center_%d_%d" % [c, r], deck_mat, hull_mat, rail_mat, hazard_mat)
		_create_flex_hub(hx, -half_l, "FlexHub_Bow_%d" % c, deck_mat, hull_mat, rail_mat, hazard_mat)

	# ── 5. 4 INDUSTRIAL BOARDING LADDERS (2 FRONT WITH RETRACT LEVERS + 2 REAR) ─
	_build_boarding_ladders()

	# ── 6. 4 EVENLY SPACED ARTICULATED TANK TRACK ROWS (8 PODS, 40 WHEELS, 272 CLEATS ON Mk I!) ─
	var bogies_per_pod: int = 5
	for row_info in sim.track_rows:
		var row_idx: int = int(row_info["row_idx"])
		var row_id: String = String(row_info["id"])
		var side_sign: float = float(row_info["side_sign"])
		var is_inner: bool = bool(row_info["is_inner"])
		var track_x: float = float(row_info["lx"])
		var travel_key: String = String(row_info["travel_key"])
		var bogie_list: Array[Dictionary] = row_info["bogies"]
		var pod_count: int = maxi(1, bogie_list.size() / bogies_per_pod)
		var tread_mat: ShaderMaterial = _tread_shader_mats[row_idx % _tread_shader_mats.size()]

		for pod_i in range(pod_count):
			var start_idx: int = pod_i * bogies_per_pod
			var end_idx: int = mini(bogie_list.size(), start_idx + bogies_per_pod)

			var pod_root := Node3D.new()
			pod_root.name = "TrackPod_%s_%d" % [row_id, pod_i]
			chassis_root.add_child(pod_root)

			var belt_mi := MeshInstance3D.new()
			belt_mi.name = "CurvedTrackBelt"
			belt_mi.material_override = tread_mat
			belt_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
			pod_root.add_child(belt_mi)

			# 34 Physical 3D Steel Grouser Cleats marching around the curved caterpillar belt loop!
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = _cleat_mesh
			mm.instance_count = CLEATS_PER_POD
			var cleats_mmi := MultiMeshInstance3D.new()
			cleats_mmi.name = "MarchingTrackCleats3D"
			cleats_mmi.multimesh = mm
			cleats_mmi.material_override = _cleat_mat
			cleats_mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
			pod_root.add_child(cleats_mmi)

			# 1:1 Spoked Toothed Front Idler & Rear Drive Sprockets (R=1.95m, W=5.80m < 6.8m belt!)
			var front_sp: Node3D = assets.instantiate_model("crawler_drive_sprocket", Vector3.ONE)
			pod_root.add_child(front_sp)
			var rear_sp: Node3D = assets.instantiate_model("crawler_drive_sprocket", Vector3.ONE)
			pod_root.add_child(rear_sp)

			# Upper Pod Longitudinal Suspension Girder + 2 Spinning Return Rollers
			var girder := _add_box(pod_root, Vector3(2.4, 1.05, 36.0), Vector3.ZERO, hull_mat)
			var return_rollers: Array[MeshInstance3D] = []
			for _ri in range(2):
				var rr := _add_cyl(pod_root, 0.58, 0.58, 5.5, rail_mat)
				rr.rotation.z = PI * 0.5
				return_rollers.append(rr)

			var bogie_visuals: Array[Dictionary] = []
			for k in range(start_idx, end_idx):
				# Non-spinning bogie yoke carriage (tilts with dune slope + holds collider)
				var b_yoke := Node3D.new()
				b_yoke.name = "BogieYoke_%d" % k
				pod_root.add_child(b_yoke)
				_add_box(b_yoke, Vector3(6.25, 0.42, 1.45), Vector3(0.0, 0.45, 0.0), rust_mat)
				_add_body_collider(b_yoke, Vector3(TRACK_WIDTH, 3.1, 3.6), Vector3(0.0, 0.0, 0.0))

				# Spinning 1:1 Dual-Rim Spoked Road Wheel (R=1.55m, W=5.60m -> fits cleanly INSIDE 6.8m belt!)
				var wheel_node: Node3D = assets.instantiate_model("crawler_track_bogie", Vector3.ONE)
				b_yoke.add_child(wheel_node)

				var outrigger := _add_box(pod_root, Vector3(4.6 if is_inner else 3.6, 1.15, 2.2), Vector3.ZERO, rust_mat)
				var jacket := _add_cyl(pod_root, 0.52, 0.52, 1.0, hydro_jacket_mat)
				var piston := _add_cyl(pod_root, 0.32, 0.32, 1.0, chrome_mat)
				var arm := _add_box(pod_root, Vector3(0.46, 0.55, 4.4), Vector3.ZERO, rail_mat)

				bogie_visuals.append({
					"yoke": b_yoke, "wheel": wheel_node,
					"outrigger": outrigger, "jacket": jacket, "piston": piston, "arm": arm,
				})

			var pod_dict := {
				"row_idx": row_idx,
				"row_id": row_id,
				"side_idx": 0 if side_sign < 0.0 else 1,
				"pod_idx": pod_i,
				"side_sign": side_sign,
				"is_inner": is_inner,
				"track_x": track_x,
				"travel_key": travel_key,
				"start_idx": start_idx,
				"end_idx": end_idx,
				"root": pod_root,
				"belt_mi": belt_mi,
				"cleats_mm": mm,
				"girder": girder,
				"return_rollers": return_rollers,
				"front_sprocket": front_sp,
				"rear_sprocket": rear_sp,
				"bogies": bogie_visuals,
			}
			_track_pods.append(pod_dict)
			if pod_i == 0:
				_track_sides.append(pod_dict)

	# ── 7. ATTACH EXACT TRIANGLE-TIGHT 3D TRIMESH COLLIDERS TO EVERY CHASSIS STRUCTURE ─
	var chassis_excludes := PackedStringArray([
		"BayModules", "CurvedTrackBelt", "MarchingTrackCleats3D", "BoardingLadder_",
		"StairStepVisual", "BreachGlowVisual", "HangingCagedLight", "WorklampBulb",
		"DiegeticHelmRadarScreen", "Label",
	])
	for bay_info in _bay_nodes.values():
		assets.attach_tight_colliders(
			bay_info["node"] as Node3D,
			AssetLibrary.LAYER_CRAWLER,
			true,
			{"crawler_part": "deck"},
			chassis_excludes
		)
	if _bow_helm_node != null:
		assets.attach_tight_colliders(
			_bow_helm_node,
			AssetLibrary.LAYER_CRAWLER,
			true,
			{"crawler_part": "helm"},
			chassis_excludes
		)
	if _belly_root != null:
		assets.attach_tight_colliders(
			_belly_root,
			AssetLibrary.LAYER_CRAWLER,
			true,
			{"crawler_part": "belly"},
			chassis_excludes
		)
	for seam in _flex_seams:
		assets.attach_tight_colliders(
			seam["node"] as Node3D,
			AssetLibrary.LAYER_CRAWLER,
			true,
			{"crawler_part": "deck"},
			chassis_excludes
		)
	for hub in _flex_hubs:
		assets.attach_tight_colliders(
			hub["node"] as Node3D,
			AssetLibrary.LAYER_CRAWLER,
			true,
			{"crawler_part": "deck"},
			chassis_excludes
		)
	for pod in _track_pods:
		assets.attach_tight_colliders(
			pod["root"] as Node3D,
			AssetLibrary.LAYER_CRAWLER,
			true,
			{"crawler_part": "track"},
			chassis_excludes
		)


func _mount_stern_exhaust(bay: Node3D, local_x: float, local_z: float) -> void:
	var ex: Node3D = assets.instantiate_model("crawler_massive_rear_exhaust", Vector3.ONE * 1.45)
	ex.position = Vector3(local_x, -2.0, local_z)
	bay.add_child(ex)
	var tip := Node3D.new()
	tip.position = Vector3(0.0, 2.35, 9.6)
	ex.add_child(tip)
	_exhaust_refs.append(tip)

	var glow := OmniLight3D.new()
	glow.light_color = Color(1.0, 0.36, 0.08)
	glow.light_energy = 0.0
	glow.omni_range = 14.0
	glow.position = Vector3(0.0, 2.0, 8.6)
	ex.add_child(glow)
	_exhaust_glow_lights.append(glow)

func _build_helm_3d_radar_screen(helm_parent: Node3D) -> void:
	_helm_radar_viewport = SubViewport.new()
	_helm_radar_viewport.size = Vector2i(280, 280)
	_helm_radar_viewport.transparent_bg = false
	_helm_radar_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	helm_parent.add_child(_helm_radar_viewport)

	var bg := ColorRect.new()
	bg.color = Color(0.05, 0.06, 0.05, 1.0)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	_helm_radar_viewport.add_child(bg)

	_helm_radar_canvas = RadarCanvas.new()
	_helm_radar_canvas.sim = sim
	_helm_radar_canvas.custom_minimum_size = Vector2(280, 280)
	_helm_radar_canvas.size = Vector2(280, 280)
	_helm_radar_viewport.add_child(_helm_radar_canvas)

	var screen := MeshInstance3D.new()
	screen.name = "DiegeticHelmRadarScreen"
	var qm := QuadMesh.new()
	qm.size = Vector2(1.16, 1.02)
	screen.mesh = qm
	screen.position = Vector3(1.64, -0.85 + 1.48, -8.62)
	screen.rotation = Vector3(-0.18, -0.45, 0.0)
	var smat := StandardMaterial3D.new()
	smat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	smat.albedo_texture = _helm_radar_viewport.get_texture()
	smat.emission_enabled = true
	smat.emission_texture = _helm_radar_viewport.get_texture()
	smat.emission_energy_multiplier = 1.15
	screen.material_override = smat
	screen.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	helm_parent.add_child(screen)

func _build_belly_engine_room(
	deck_mat: Material, wall_mat: Material, hull_mat: Material, rail_mat: Material, hazard_mat: Material
) -> void:
	_belly_root = Node3D.new()
	_belly_root.name = "BellyEngineRoom"
	chassis_root.add_child(_belly_root)

	var belly_rel_y: float = GameData.BELLY_FLOOR_Y - GameData.DECK_HEIGHT # -7.1m below deck surface
	var ceil_rel_y: float = -1.9 # underside of top deck slab
	var room_h: float = ceil_rel_y - belly_rel_y # 5.2m headroom!

	# 1. Enclosed Companionway Doghouse & 12m Staircase from Rear Helm Door (z=7.5) to Belly Floor (z=19.5)
	_add_box(_belly_root, Vector3(5.8, 0.36, 12.5), Vector3(0.0, 3.65, 13.65), hull_mat)
	_add_box(_belly_root, Vector3(5.8, 3.85, 0.45), Vector3(0.0, 1.85, 19.70), wall_mat)
	for side in [-1.0, 1.0]:
		_add_box(_belly_root, Vector3(0.42, 3.85, 12.5), Vector3(side * 2.68, 1.85, 13.65), wall_mat)
		_add_box(_belly_root, Vector3(0.42, room_h + 2.0, 12.5), Vector3(side * 2.68, belly_rel_y + (room_h + 2.0) * 0.5, 13.65), wall_mat)
	# Sloped continuous steel stair stringer collider (exact top-surface flush from z=7.5,y=0 to z=19.5,y=belly_rel_y!)
	var stair_angle: float = atan2(-belly_rel_y, 12.0)
	var ramp_len: float = sqrt(12.0 * 12.0 + belly_rel_y * belly_rel_y) + 0.35
	var ramp_center := Vector3(0.0, belly_rel_y * 0.5 - 0.20 * cos(stair_angle), 13.5 - 0.20 * sin(stair_angle))
	var ramp_col := _add_body_collider(_belly_root, Vector3(4.9, 0.40, ramp_len), ramp_center)
	ramp_col.name = "CompanionwayStairRampCollider"
	ramp_col.rotation.x = stair_angle
	ramp_col.set_meta("crawler_part", "stairs")
	for si in range(20):
		var t: float = float(si) / 19.0
		var sy: float = lerpf(-0.18, belly_rel_y, t)
		var sz: float = lerpf(7.65, 19.35, t)
		var step_mi := _add_box(_belly_root, Vector3(4.8, 0.24, 0.72), Vector3(0.0, sy, sz), deck_mat)
		step_mi.name = "StairStepVisual_%d" % si
		if si % 4 == 0:
			var nos_mi := _add_box(_belly_root, Vector3(4.8, 0.05, 0.12), Vector3(0.0, sy + 0.13, sz - 0.30), hazard_mat)
			nos_mi.name = "StairStepVisualNose_%d" % si
	for st_lz in [10.0, 15.5]:
		var sl := OmniLight3D.new()
		sl.light_color = Color(1.0, 0.78, 0.42)
		sl.light_energy = 2.4
		sl.omni_range = 14.0
		sl.position = Vector3(0.0, lerpf(2.2, belly_rel_y + 3.2, (st_lz - 7.5) / 12.0), st_lz)
		_belly_root.add_child(sl)

	# 2. Main Belly Engine Room Hall (x = -18..+18, z = 19.3..54.5, y = belly_rel_y)
	var hall_len: float = 35.6
	var hall_cz: float = 36.8
	for side in [-1.0, 1.0]:
		_add_box(_belly_root, Vector3(15.2, 0.45, hall_len), Vector3(side * 10.4, belly_rel_y - 0.22, hall_cz), deck_mat)
		_add_box(_belly_root, Vector3(0.55, room_h, hall_len), Vector3(side * 18.0, belly_rel_y + room_h * 0.5, hall_cz), wall_mat)
	# Center walkway with armored glass floor strip letting you see rushing dunes 6.0m below!
	_add_box(_belly_root, Vector3(5.8, 0.14, hall_len), Vector3(0.0, belly_rel_y - 0.08, hall_cz), assets._get_armored_glass_mat())
	for gi in range(8):
		_add_box(_belly_root, Vector3(5.8, 0.24, 0.35), Vector3(0.0, belly_rel_y - 0.14, 21.5 + float(gi) * 4.4), rail_mat)

	# Front & Rear Engine Room bulkheads (leave stairwell opening x=[-2.5..2.5] clear at z=19.3)
	for side in [-1.0, 1.0]:
		_add_box(_belly_root, Vector3(15.5, room_h, 0.55), Vector3(side * 10.25, belly_rel_y + room_h * 0.5, 19.3), wall_mat)
	_add_box(_belly_root, Vector3(36.5, room_h, 0.55), Vector3(0.0, belly_rel_y + room_h * 0.5, 54.4), wall_mat)
	_add_box(_belly_root, Vector3(36.5, 0.45, hall_len), Vector3(0.0, ceil_rel_y - 0.22, hall_cz), hull_mat)

	# Bright Overhead Engine Room Sodium Lights + Poly Haven Caged Hanging Industrial Fixtures!
	for lz in [24.5, 37.0, 49.0]:
		var cl_fix: Node3D = assets.instantiate_model("prop_caged_light", Vector3.ONE * 1.35)
		cl_fix.name = "HangingCagedLight_%d" % int(lz)
		cl_fix.position = Vector3(0.0, ceil_rel_y - 0.35, lz)
		_belly_root.add_child(cl_fix)
		var l := OmniLight3D.new()
		l.light_color = Color(1.0, 0.76, 0.40)
		l.light_energy = 3.8
		l.omni_range = 28.0
		l.position = Vector3(0.0, ceil_rel_y - 1.05, lz)
		_belly_root.add_child(l)
		_belly_alarm_lights.append(l)

	# Poly Haven Auxiliary Portable Generator along rear Engine Room bulkhead (well clear of walkways!)
	var aux_gen: Node3D = assets.instantiate_model("prop_generator", Vector3.ONE * 1.25)
	aux_gen.position = Vector3(-14.8, belly_rel_y, 51.6)
	aux_gen.rotation.y = 0.25
	_belly_root.add_child(aux_gen)

	# 3. Mount all 6 Sea-of-Thieves Interactive Maintenance & Breach Stations!
	var half_l: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
	for st in sim.engine_stations:
		var sid: String = String(st["id"])
		var kind: String = String(st["kind"])
		var rel_x: float = float(st["lx"])
		var rel_z: float = float(st["lz"]) - (-half_l)

		var st_root := Node3D.new()
		st_root.name = "Station_" + sid
		st_root.position = Vector3(rel_x, belly_rel_y, rel_z)
		_belly_root.add_child(st_root)

		var mdl_key: String = "crawler_engine_v16" if kind == "engine" else ("crawler_engine_manifold" if (kind == "manifold" or kind == "gearbox") else "crawler_keel_breach_frame")
		var mdl: Node3D = assets.instantiate_model(mdl_key, Vector3.ONE)
		if rel_x > 0.0:
			mdl.rotation.y = PI
		st_root.add_child(mdl)

		var breach_mi := MeshInstance3D.new()
		breach_mi.name = "BreachGlowVisual"
		var bm := BoxMesh.new()
		bm.size = Vector3(3.2, 0.28, 3.0)
		breach_mi.mesh = bm
		breach_mi.position = Vector3(0.0, 0.42, 0.0)
		var bmat := StandardMaterial3D.new()
		bmat.albedo_color = Color(1.0, 0.26, 0.06)
		bmat.emission_enabled = true
		bmat.emission = Color(1.0, 0.28, 0.04)
		bmat.emission_energy_multiplier = 4.5
		breach_mi.material_override = bmat
		breach_mi.visible = false
		st_root.add_child(breach_mi)

		var fire_l := OmniLight3D.new()
		fire_l.light_color = Color(1.0, 0.25, 0.08)
		fire_l.light_energy = 0.0
		fire_l.omni_range = 12.0
		fire_l.position = Vector3(0.0, 2.4, 0.0)
		st_root.add_child(fire_l)

		var lbl := _make_label3d(String(st["name"]) + "\nONLINE 100%", 32, Color(0.42, 0.94, 0.54))
		lbl.position = Vector3(0.0, 3.9, 0.0)
		st_root.add_child(lbl)

		var fx_anchor := Node3D.new()
		fx_anchor.position = Vector3(0.0, 2.0, 0.0)
		st_root.add_child(fx_anchor)

		_engine_station_nodes[sid] = {
			"root": st_root, "lbl": lbl, "fire_light": fire_l,
			"breach_glow": breach_mi, "fx_anchor": fx_anchor,
		}

func _build_boarding_ladders() -> void:
	for ld in sim.ladders:
		var lid: String = String(ld["id"])
		var is_front: bool = (String(ld["side"]) == "front")
		var l_root := Node3D.new()
		l_root.name = "BoardingLadder_" + lid
		chassis_root.add_child(l_root)

		var mesh_holder := Node3D.new()
		var mdl: Node3D = assets.instantiate_model("crawler_boarding_ladder", Vector3.ONE)
		mdl.rotation.y = 0.0 if is_front else PI
		mesh_holder.add_child(mdl)
		l_root.add_child(mesh_holder)

		var lever_node: Node3D = null
		var lever_beacon: MeshInstance3D = null
		var lever_lbl: Label3D = null
		if bool(ld["retractable"]):
			lever_node = Node3D.new()
			lever_node.name = "LadderLever_" + lid
			chassis_root.add_child(lever_node)
			var lv_mdl: Node3D = assets.instantiate_model("crawler_ladder_lever", Vector3.ONE)
			lever_node.add_child(lv_mdl)

			lever_beacon = MeshInstance3D.new()
			var sm := SphereMesh.new()
			sm.radius = 0.18
			sm.height = 0.36
			lever_beacon.mesh = sm
			lever_beacon.position = Vector3(0.0, 1.55, 0.0)
			var lmat := StandardMaterial3D.new()
			lmat.albedo_color = Color(0.24, 0.96, 0.44)
			lmat.emission_enabled = true
			lmat.emission = Color(0.20, 0.96, 0.42)
			lmat.emission_energy_multiplier = 3.5
			lever_beacon.material_override = lmat
			lever_node.add_child(lever_beacon)

			lever_lbl = _make_label3d("LADDER LOWERED\n[E] RETRACT", 26, Color(0.45, 0.95, 0.56))
			lever_lbl.position = Vector3(0.0, 2.35, 0.0)
			lever_node.add_child(lever_lbl)

		_ladder_nodes[lid] = {
			"root": l_root, "mesh_holder": mesh_holder,
			"lever_node": lever_node, "lever_beacon": lever_beacon, "lever_lbl": lever_lbl,
		}

func _add_segmented_edge_railing(
	bay: Node3D, x_min: float, x_max: float, bay_cx: float, local_z: float,
	gaps: Array[Vector2], rail_mat: Material
) -> void:
	var segs: Array[Vector2] = [Vector2(x_min, x_max)]
	for g in gaps:
		var next_segs: Array[Vector2] = []
		for s in segs:
			if g.y <= s.x or g.x >= s.y:
				next_segs.append(s)
			else:
				if g.x > s.x + 0.8:
					next_segs.append(Vector2(s.x, g.x))
				if g.y < s.y - 0.8:
					next_segs.append(Vector2(g.y, s.y))
		segs = next_segs
	for s in segs:
		var w: float = s.y - s.x
		if w > 0.8:
			_add_box(bay, Vector3(w, 1.2, 0.36), Vector3((s.x + s.y) * 0.5 - bay_cx, 0.60, local_z), rail_mat)

func _create_flex_seam(
	lx: float, lz: float, span_len: float, gap_w: float,
	longitudinal: bool, is_bow: bool,
	c0: int, r0: int, c1: int, r1: int,
	deck_mat: Material
) -> void:
	var seam := Node3D.new()
	seam.name = "FlexSeam_%s_%d_%d" % ["X" if longitudinal else "Z", c0, r0]
	chassis_root.add_child(seam)

	var plate_sz: Vector3 = Vector3(gap_w + 0.45, 0.46, span_len) if longitudinal else Vector3(span_len, 0.46, gap_w + 0.45)
	_add_box(seam, plate_sz, Vector3(0.0, -0.24, 0.0), deck_mat)

	var seg_count: int = maxi(4, int(round(span_len / 9.5)))
	var seg_w: float = span_len / float(seg_count)
	for i in range(seg_count):
		var offset: float = -span_len * 0.5 + (float(i) + 0.5) * seg_w
		var hinge: Node3D = assets.instantiate_model("crawler_flex_hinge", Vector3(seg_w * 0.96, 1.85, gap_w))
		if longitudinal:
			hinge.rotation.y = PI * 0.5
			hinge.position = Vector3(0.0, -0.45, offset)
		else:
			hinge.position = Vector3(offset, -0.45, 0.0)
		seam.add_child(hinge)

	_flex_seams.append({
		"node": seam, "longitudinal": longitudinal, "is_bow": is_bow,
		"lx": lx, "lz": lz, "c0": c0, "r0": r0, "c1": c1, "r1": r1,
	})

func _create_flex_hub(
	lx: float, lz: float, hub_name: String,
	deck_mat: Material, hull_mat: Material, rail_mat: Material, hazard_mat: Material
) -> void:
	var hub := Node3D.new()
	hub.name = hub_name
	chassis_root.add_child(hub)

	var hub_sz: float = SEAM_GAP + 3.2
	_add_box(hub, Vector3(hub_sz, 0.85, hub_sz), Vector3(0.0, -0.425, 0.0), deck_mat)

	var ring := _add_cyl(hub, 2.25, 2.45, 0.14, rail_mat)
	ring.position = Vector3(0.0, 0.04, 0.0)
	var cap := _add_cyl(hub, 0.98, 1.12, 0.16, hull_mat)
	cap.position = Vector3(0.0, 0.09, 0.0)

	var corner_off: float = hub_sz * 0.5 - 0.65
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			_add_box(hub, Vector3(1.0, 0.08, 1.0), Vector3(sx * corner_off, 0.02, sz * corner_off), hazard_mat)

	_flex_hubs.append({"node": hub, "lx": lx, "lz": lz})

func rebuild_modules() -> void:
	for bay_info in _bay_nodes.values():
		var mh: Node3D = bay_info["module_holder"]
		for ch in mh.get_children():
			ch.queue_free()
	_module_nodes.clear()

	var s: float = GameData.MODULE_SCALE
	var cs: float = GameData.CANNON_SCALE
	var scaf_mat := assets.make_pbr_material("metal_hazard", Vector3(1.0, 4.0, 1.0), Color.WHITE, 1.0)
	var arc_mat := StandardMaterial3D.new()
	arc_mat.albedo_color = Color(0.56, 0.24, 0.94, 0.95)
	arc_mat.emission_enabled = true
	arc_mat.emission = Color(0.52, 0.20, 0.92)
	arc_mat.emission_energy_multiplier = 1.6

	var mod_excludes := PackedStringArray([
		"TankGunnerCockpit", "CondenserSailsVisual", "ArcLineVisual", "Label",
	])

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
		root.rotation.y = float(int(mod["rotation"])) * PI * 0.5
		parent_holder.add_child(root)

		var holder := Node3D.new()
		holder.name = "StructureHolder"
		root.add_child(holder)

		var refs := {
			"root": root, "holder": holder, "type": mtype,
			"turret": null, "turret_ext": null, "barrels": null,
			"cockpit_pivot": null, "cockpit_root": null,
			"sails": null, "scaffold": null, "progress_lbl": null,
			"status_lbl": null, "dmg_light": null,
		}

		if mtype == "cannon":
			holder.add_child(assets.instantiate_model("mod_cannon_base", Vector3.ONE * cs))
			var turret := Node3D.new()
			turret.position = Vector3(0.0, 2.25 * cs, 0.0)

			var turret_ext: Node3D = assets.instantiate_model("mod_cannon_turret", Vector3.ONE * cs)
			turret.add_child(turret_ext)

			var barrels := Node3D.new()
			barrels.position = Vector3(0.0, 1.48 * cs, -3.55 * cs)
			barrels.add_child(assets.instantiate_model("mod_cannon_barrels", Vector3.ONE * cs))
			turret.add_child(barrels)

			# True 3D Old-Tank Gunner Vision-Slit Compartment!
			# Pitches with the barrel and sits to the upper-left of the massive blue siege tube so
			# you look cleanly out the bolted tank viewport right past the recoiling barrel!
			var cockpit_pivot := Node3D.new()
			cockpit_pivot.name = "TankGunnerCockpitPivot"
			cockpit_pivot.position = Vector3(-1.38 * cs, 2.68 * cs, -2.55 * cs)
			var cockpit_root: Node3D = assets.instantiate_model("mod_cannon_cockpit", Vector3.ONE)
			cockpit_root.visible = false
			var cab_l := OmniLight3D.new()
			cab_l.light_color = Color(1.0, 0.68, 0.30)
			cab_l.light_energy = 0.85
			cab_l.omni_range = 3.2
			cab_l.position = Vector3(0.0, 0.38, -0.15)
			cockpit_root.add_child(cab_l)
			cockpit_pivot.add_child(cockpit_root)
			turret.add_child(cockpit_pivot)

			holder.add_child(turret)
			refs["turret"] = turret
			refs["turret_ext"] = turret_ext
			refs["barrels"] = barrels
			refs["cockpit_pivot"] = cockpit_pivot
			refs["cockpit_root"] = cockpit_root

			# Painted Purple 90-Degree (+-45 deg) Node Firing-Sector Boundary Lines right on the deck pad!
			var arc_len: float = GameData.PLOT_PAD_HALF - 1.0
			for side in [-1.0, 1.0]:
				var ang: float = side * GameData.CANNON_MAX_YAW_RAD
				var line := _add_box(root, Vector3(0.42, 0.08, arc_len), Vector3(sin(ang) * arc_len * 0.5, 0.16, -cos(ang) * arc_len * 0.5), arc_mat)
				line.name = "ArcLineVisual"
				line.rotation.y = -ang
		elif mtype == "condenser":
			holder.add_child(assets.instantiate_model("mod_condenser", Vector3.ONE * s))
			var sails := Node3D.new()
			sails.name = "CondenserSailsVisual"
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
			for sx in [-6.8, 6.8]:
				for sz in [-6.8, 6.8]:
					_add_box(scaf, Vector3(0.50, 8.5, 0.50), Vector3(sx, 4.25, sz), scaf_mat)
			_add_box(scaf, Vector3(14.0, 0.40, 0.40), Vector3(0.0, 8.4, -6.8), scaf_mat)
			_add_box(scaf, Vector3(14.0, 0.40, 0.40), Vector3(0.0, 8.4, 6.8), scaf_mat)
			var strobe := OmniLight3D.new()
			strobe.light_color = Color(1.0, 0.66, 0.12)
			strobe.light_energy = 2.8
			strobe.omni_range = 20.0
			strobe.position = Vector3(0.0, 9.2, 0.0)
			scaf.add_child(strobe)

			var lbl := _make_label3d("", 48, Color(1.0, 0.78, 0.25))
			lbl.position = Vector3(0.0, 10.6, 0.0)
			scaf.add_child(lbl)

			root.add_child(scaf)
			refs["scaffold"] = scaf
			refs["progress_lbl"] = lbl
			_apply_holo_override(holder, assets.scaffold_material)
			assets.attach_tight_colliders(
				scaf,
				AssetLibrary.LAYER_CRAWLER,
				true,
				{"crawler_part": "scaffold", "module_id": mid, "module_type": mtype},
				mod_excludes
			)
		else:
			var s_lbl := _make_label3d("", 42, Color(1.0, 0.55, 0.20))
			s_lbl.position = Vector3(0.0, 10.4, 0.0)
			s_lbl.visible = false
			root.add_child(s_lbl)
			var d_light := OmniLight3D.new()
			d_light.light_color = Color(1.0, 0.26, 0.10)
			d_light.light_energy = 0.0
			d_light.omni_range = 16.0
			d_light.position = Vector3(0.0, 5.2, 0.0)
			root.add_child(d_light)
			refs["status_lbl"] = s_lbl
			refs["dmg_light"] = d_light

			assets.attach_tight_colliders(
				holder,
				AssetLibrary.LAYER_CRAWLER,
				true,
				{"crawler_part": "module", "module_id": mid, "module_type": mtype},
				mod_excludes
			)

		_module_nodes[mid] = refs

func get_cannon_cockpit_anchor(mod_id: String) -> Node3D:
	if _module_nodes.has(mod_id):
		return _module_nodes[mod_id].get("cockpit_pivot", null) as Node3D
	return null

func get_bow_helm_node() -> Node3D:
	return _bow_helm_node

func get_belly_root() -> Node3D:
	return _belly_root

func get_helm_seat_world_pos() -> Vector3:
	if _bow_helm_node != null and _bow_helm_node.is_inside_tree():
		return _bow_helm_node.global_transform * Vector3(0.0, -0.85, -7.8)
	var seat_loc: Vector3 = sim.get_helm_seat_local_pos()
	return sim.get_deck_world_pos(seat_loc.x, seat_loc.y - GameData.DECK_HEIGHT, seat_loc.z)

func get_helm_lower_view_world_pos() -> Vector3:
	if _bow_helm_node != null and _bow_helm_node.is_inside_tree():
		return _bow_helm_node.global_transform * Vector3(0.0, -2.55, -10.8)
	var low_loc: Vector3 = sim.get_helm_lower_view_local_pos()
	return sim.get_deck_world_pos(low_loc.x, low_loc.y - GameData.DECK_HEIGHT, low_loc.z)

func get_helm_exit_world_pos() -> Vector3:
	if _bow_helm_node != null and _bow_helm_node.is_inside_tree():
		return _bow_helm_node.global_transform * Vector3(0.0, -0.85, -5.6)
	var half_l: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
	return sim.get_deck_world_pos(0.0, -0.85, -half_l - 5.6)

func _apply_holo_override(node: Node, mat: Material) -> void:
	if node is MeshInstance3D:
		(node as MeshInstance3D).material_override = mat
	for c in node.get_children():
		_apply_holo_override(c, mat)

func sync_from_sim(dt: float) -> void:
	var base_y: float = float(sim.crawler["y"])
	position = Vector3(float(sim.crawler["x"]), base_y, float(sim.crawler["z"]))
	rotation = Vector3(0.0, float(sim.crawler["yaw"]), 0.0)

	for row_info in sim.track_rows:
		var r_idx: int = int(row_info["row_idx"])
		if r_idx >= 0 and r_idx < _tread_shader_mats.size() and _tread_shader_mats[r_idx] != null:
			var r_travel: float = float(sim.crawler.get(String(row_info["travel_key"]), 0.0))
			_tread_shader_mats[r_idx].set_shader_parameter("scroll_offset", r_travel * 0.25)

	if beacon_spinner != null:
		beacon_spinner.rotation.y += dt * 1.4

	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	var half_l: float = GameData.get_deck_half_l(rows)

	# 1. Pose every articulated (col, row) platform bay!
	for r in range(rows):
		for c in range(cols):
			var key := Vector2i(c, r)
			if not _bay_nodes.has(key):
				continue
			var pose: Dictionary = sim.get_bay_pose(c, r)
			var bnode: Node3D = _bay_nodes[key]["node"]
			bnode.position = Vector3(float(pose["cx"]), float(pose["deck_y"]) - base_y, float(pose["cz"]))
			bnode.rotation = Vector3(float(pose["pitch"]), 0.0, float(pose["roll"]))

	# 2. Pose Yellow Panoramic Bow Helm (1:1 terrain flex) & Rear-Door-Welded Belly Engine Room!
	var bow_deck_y: float = sim.sample_flex_ground_y(0.0, -half_l) + GameData.DECK_HEIGHT
	var h_helm_f: float = sim.sample_flex_ground_y(0.0, -half_l - 12.0)
	var h_helm_b: float = sim.sample_flex_ground_y(0.0, -half_l + 7.5)
	var h_helm_l: float = sim.sample_flex_ground_y(-8.0, -half_l)
	var h_helm_r: float = sim.sample_flex_ground_y(8.0, -half_l)
	var helm_pitch: float = clampf(atan2(h_helm_f - h_helm_b, 19.5), -0.40, 0.40)
	var helm_roll: float = clampf(atan2(h_helm_r - h_helm_l, 16.0), -0.35, 0.35)
	if _bow_helm_node != null:
		_bow_helm_node.position = Vector3(0.0, bow_deck_y - base_y, -half_l)
		_bow_helm_node.rotation = Vector3(helm_pitch, 0.0, helm_roll)

	if _helm_radar_canvas != null:
		_helm_radar_canvas.queue_redraw()

	if _belly_root != null:
		# Weld Companionway Stair top landing (z_local = +7.5) flush to Rear Helm Door on EVERY hill & dip!
		var door_y: float = bow_deck_y - 7.5 * sin(helm_pitch)
		var rear_y: float = sim.sample_flex_ground_y(0.0, -half_l + 54.4) + GameData.DECK_HEIGHT
		var belly_pitch: float = clampf(atan2(door_y - rear_y, 46.9), -0.38, 0.38)
		var bl_l: float = sim.sample_flex_ground_y(-18.0, -half_l + 32.0)
		var bl_r: float = sim.sample_flex_ground_y(18.0, -half_l + 32.0)
		var belly_roll: float = clampf(atan2(bl_r - bl_l, 36.0), -0.35, 0.35)
		var belly_origin_y: float = (door_y - base_y) + 7.5 * sin(belly_pitch)
		_belly_root.position = Vector3(0.0, belly_origin_y, -half_l)
		_belly_root.rotation = Vector3(belly_pitch, 0.0, belly_roll)
		_sync_engine_room_visuals()

	# 3. Pose Flex Seams & Sealed Center Flex-Hub Patches!
	for seam in _flex_seams:
		var snode: Node3D = seam["node"]
		var lx: float = float(seam["lx"])
		var lz: float = float(seam["lz"])
		var sy: float = sim.sample_flex_ground_y(lx, lz) + GameData.DECK_HEIGHT - base_y
		var p0: Dictionary = sim.get_bay_pose(int(seam["c0"]), int(seam["r0"]))
		var p1: Dictionary = sim.get_bay_pose(int(seam["c1"]), int(seam["r1"]))
		snode.position = Vector3(lx, sy, lz)
		snode.rotation = Vector3((float(p0["pitch"]) + float(p1["pitch"])) * 0.5, 0.0, (float(p0["roll"]) + float(p1["roll"])) * 0.5)

	for hub in _flex_hubs:
		var hnode: Node3D = hub["node"]
		var lx: float = float(hub["lx"])
		var lz: float = float(hub["lz"])
		var hy: float = sim.sample_flex_ground_y(lx, lz) + GameData.DECK_HEIGHT - base_y
		var h_f: float = sim.sample_flex_ground_y(lx, lz - 3.6)
		var h_b: float = sim.sample_flex_ground_y(lx, lz + 3.6)
		var h_l: float = sim.sample_flex_ground_y(lx - 3.6, lz)
		var h_r: float = sim.sample_flex_ground_y(lx + 3.6, lz)
		hnode.position = Vector3(lx, hy, lz)
		hnode.rotation = Vector3(clampf(atan2(h_f - h_b, 7.2), -0.40, 0.40), 0.0, clampf(atan2(h_r - h_l, 7.2), -0.35, 0.35))

	# 4. Pose all 4 Boarding Ladders & Winch Levers
	for ld in sim.ladders:
		var lid: String = String(ld["id"])
		if not _ladder_nodes.has(lid):
			continue
		var ln: Dictionary = _ladder_nodes[lid]
		var lx: float = float(ld["lx"])
		var lz: float = float(ld["lz"])
		var deck_local_y: float = sim.sample_flex_ground_y(lx, lz) + GameData.DECK_HEIGHT - base_y
		var anim: float = float(ld["deploy_anim"])
		var retract_lift: float = (1.0 - anim) * 10.5
		(ln["root"] as Node3D).position = Vector3(lx, deck_local_y - GameData.DECK_HEIGHT + retract_lift, lz)

		if ln["lever_node"] != null:
			var lvx: float = float(ld["lever_lx"])
			var lvz: float = float(ld["lever_lz"])
			var lv_y: float = sim.sample_flex_ground_y(lvx, lvz) + GameData.DECK_HEIGHT - base_y
			(ln["lever_node"] as Node3D).position = Vector3(lvx, lv_y, lvz)
			var retracted: bool = bool(ld["retracted"])
			var lmat: StandardMaterial3D = (ln["lever_beacon"] as MeshInstance3D).material_override
			lmat.albedo_color = Color(0.98, 0.22, 0.14) if retracted else Color(0.24, 0.96, 0.44)
			lmat.emission = lmat.albedo_color
			var llbl: Label3D = ln["lever_lbl"]
			llbl.text = ("LADDER RETRACTED\n[E] LOWER" if retracted else "LADDER LOWERED\n[E] RETRACT")
			llbl.modulate = Color(1.0, 0.44, 0.34) if retracted else Color(0.45, 0.95, 0.56)

	# 5. Update Massive Stern Exhaust Combustion Glow (OFF on Solar/Fusion or Engine Off!)
	var comb_active: bool = sim.is_exhaust_smoke_active()
	var comb_str: float = sim.get_exhaust_plume_strength()
	for gl in _exhaust_glow_lights:
		if is_instance_valid(gl):
			gl.light_energy = (2.8 + comb_str * 3.4) if comb_active else 0.0

	# 6. Update Visible Quad Articulated Tank Track Pods, Spinning Wheels & 3D Marching Cleats!
	_update_articulated_tracks(base_y)

	# 7. Animate Deck Modules, Toggle 3D Old-Tank Vision-Slit Cockpit & Sync 2-Tier Damage Visuals!
	var wind_speed: float = 1.4 + float(sim.weather["intensity"]) * 4.5
	var mod_pulse: float = 0.5 + 0.5 * sin(sim.total_time * 7.5)
	for mod in sim.modules:
		var mid: String = mod["id"]
		if not _module_nodes.has(mid):
			continue
		var refs: Dictionary = _module_nodes[mid]
		var manned_here: bool = (sim.mode == "cannon" and sim.active_cannon_module_id == mid)
		var mod_broken: bool = bool(mod.get("broken", false))
		if refs["turret"] != null:
			(refs["turret"] as Node3D).rotation.y = float(mod["turret_yaw"])
		if refs["barrels"] != null:
			(refs["barrels"] as Node3D).rotation.x = float(mod["turret_pitch"])
		if refs["turret_ext"] != null:
			(refs["turret_ext"] as Node3D).visible = not manned_here
		if refs["cockpit_pivot"] != null and refs["cockpit_root"] != null:
			(refs["cockpit_pivot"] as Node3D).rotation.x = float(mod["turret_pitch"])
			(refs["cockpit_root"] as Node3D).visible = manned_here
		if refs["sails"] != null and not mod_broken:
			(refs["sails"] as Node3D).rotation.y += dt * wind_speed
		if not bool(mod["completed"]) and refs["holder"] != null:
			var frac: float = clampf(float(mod["build_progress"]) / maxf(1.0, float(mod["build_duration"])), 0.08, 1.0)
			(refs["holder"] as Node3D).scale.y = frac
			if refs["progress_lbl"] != null:
				var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
				var pct: int = int(round(frac * 100.0))
				var rem: int = int(ceil(float(mod["build_duration"]) - float(mod["build_progress"])))
				(refs["progress_lbl"] as Label3D).text = "%s\n%d%% (%ds)\n[E] WELD" % [String(def["name"]).to_upper(), pct, rem]
		elif bool(mod["completed"]):
			var s_lbl: Label3D = refs.get("status_lbl", null) as Label3D
			var d_light: OmniLight3D = refs.get("dmg_light", null) as OmniLight3D
			var is_dmg_m: bool = sim.is_module_damaged(mod)
			if s_lbl != null:
				s_lbl.visible = is_dmg_m
				if is_dmg_m:
					var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
					if mod_broken:
						var o_pct: int = int(round((float(mod.get("repair_progress", 0.0)) / maxf(0.1, float(mod.get("repair_time", 12.0)))) * 100.0))
						var o_cost_s: String = "PARTS FITTED" if bool(mod.get("parts_committed", false)) else GameSim.format_cost_short(GameSim.get_module_overhaul_cost(String(mod["type"])))
						s_lbl.text = "%s\nBROKEN (0%% HP) — OFFLINE!\n[E] OVERHAUL (%s · %d%%)" % [String(def["name"]).to_upper(), o_cost_s, o_pct]
						s_lbl.modulate = Color(1.0, 0.24, 0.16)
					else:
						var hp_pct: int = int(round(100.0 * float(mod["hp"]) / maxf(1.0, float(mod["max_hp"]))))
						var key_h: String = "[E]" if (String(def["interact_prompt"]) == "" and mod["type"] != "cargo") else "[T]"
						s_lbl.text = "%s\nDAMAGED (%d%% HP)\n%s WRENCH REPAIR (FREE)" % [String(def["name"]).to_upper(), hp_pct, key_h]
						s_lbl.modulate = Color(1.0, 0.76, 0.26)
			if d_light != null:
				if mod_broken:
					d_light.light_color = Color(1.0, 0.18, 0.10)
					d_light.light_energy = 3.2 + mod_pulse * 3.0
				elif is_dmg_m:
					d_light.light_color = Color(1.0, 0.58, 0.16)
					d_light.light_energy = 1.4 + mod_pulse * 1.2
				else:
					d_light.light_energy = 0.0

func _sync_engine_room_visuals() -> void:
	var damaged_cnt: int = sim.count_damaged_engine_stations()
	var broken_cnt: int = sim.count_broken_engine_stations()
	var pulse: float = 0.5 + 0.5 * sin(sim.total_time * 7.5)
	for al in _belly_alarm_lights:
		if is_instance_valid(al):
			if broken_cnt > 0:
				al.light_color = Color(1.0, 0.12, 0.08).lerp(Color(1.0, 0.42, 0.18), pulse * 0.35)
				al.light_energy = 3.6 + pulse * 3.4
			elif damaged_cnt > 0:
				al.light_color = Color(1.0, 0.46, 0.14).lerp(Color(1.0, 0.72, 0.28), pulse * 0.35)
				al.light_energy = 3.0 + pulse * 2.2
			else:
				al.light_color = Color(1.0, 0.78, 0.42)
				al.light_energy = 3.8

	for st in sim.engine_stations:
		var sid: String = String(st["id"])
		if not _engine_station_nodes.has(sid):
			continue
		var vis: Dictionary = _engine_station_nodes[sid]
		var is_brk: bool = bool(st.get("broken", false))
		var dmgd: bool = bool(st["damaged"]) or is_brk
		var lbl: Label3D = vis["lbl"]
		var fl: OmniLight3D = vis["fire_light"]
		var bg: MeshInstance3D = vis["breach_glow"]
		bg.visible = dmgd and (is_brk or bool(st["breach"]) or bool(st["fire"]))
		fl.light_color = Color(1.0, 0.18, 0.10) if is_brk else Color(1.0, 0.56, 0.18)
		fl.light_energy = ((4.0 + pulse * 3.0) if is_brk else (2.2 + pulse * 1.6)) if dmgd else 0.0
		if is_brk:
			var pct: int = int(round((float(st["repair_progress"]) / maxf(0.1, float(st["repair_time"]))) * 100.0))
			var cost_s: String = "PARTS FITTED" if bool(st.get("parts_committed", false)) else GameSim.format_cost_short(st.get("overhaul_cost", {}))
			lbl.text = "%s\nBROKEN (0%% HP) — OFFLINE!\n[E] OVERHAUL (%s · %d%%)" % [String(st["name"]).to_upper(), cost_s, pct]
			lbl.modulate = Color(1.0, 0.22, 0.16)
		elif dmgd:
			var hp_pct: int = int(round(100.0 * float(st["hp"]) / maxf(1.0, float(st["max_hp"]))))
			var pct: int = int(round((float(st["repair_progress"]) / maxf(0.1, float(st["repair_time"]))) * 100.0))
			var tag: String = "KEEL BREACH" if bool(st["breach"]) else ("ON FIRE" if bool(st["fire"]) else "DAMAGED")
			lbl.text = "%s\n%s (%d%% HP · %d%%)\n[E] WRENCH REPAIR (FREE)" % [String(st["name"]).to_upper(), tag, hp_pct, pct]
			lbl.modulate = Color(1.0, 0.72, 0.24)
		else:
			lbl.text = "%s\nONLINE · %d%%" % [String(st["name"]).to_upper(), int(round(float(st["hp"])))]
			lbl.modulate = Color(0.42, 0.94, 0.56)

func _update_articulated_tracks(base_y: float) -> void:
	for pod in _track_pods:
		var row_idx: int = int(pod["row_idx"])
		if row_idx < 0 or row_idx >= sim.track_rows.size():
			continue
		var start_idx: int = int(pod["start_idx"])
		var end_idx: int = int(pod["end_idx"])
		var full_list: Array[Dictionary] = sim.track_rows[row_idx]["bogies"]
		var bogie_vis: Array = pod["bogies"]
		var track_x: float = float(pod["track_x"])
		var side_sign: float = float(pod["side_sign"])
		var is_inner: bool = bool(pod.get("is_inner", false))
		var linear_travel: float = float(sim.crawler.get(String(pod["travel_key"]), 0.0))
		# Negative X rotation rolls top of wheel forward (-Z) when linear_travel increases!
		var sprocket_rot_x: float = -(linear_travel / SPROCKET_RADIUS)
		var count: int = mini(end_idx - start_idx, bogie_vis.size())
		if count < 2:
			continue

		var first_b: Dictionary = full_list[start_idx]
		var last_b: Dictionary = full_list[start_idx + count - 1]
		var front_z: float = float(first_b["lz"]) - 5.2
		var rear_z: float = float(last_b["lz"]) + 5.2
		var front_sp_y: float = float(first_b["wheel_y"]) + 4.15 - base_y
		var rear_sp_y: float = float(last_b["wheel_y"]) + 4.15 - base_y

		var fsp: Node3D = pod["front_sprocket"]
		fsp.position = Vector3(track_x, front_sp_y, front_z)
		fsp.rotation = Vector3(sprocket_rot_x, 0.0, 0.0)

		var rsp: Node3D = pod["rear_sprocket"]
		rsp.position = Vector3(track_x, rear_sp_y, rear_z)
		rsp.rotation = Vector3(sprocket_rot_x, 0.0, 0.0)

		# Upper Pod Girder & Spinning Return Rollers (centered over inner rows, inboard-anchored on outer flanks!)
		var mid_z: float = (front_z + rear_z) * 0.5
		var mid_top_y: float = (front_sp_y + rear_sp_y) * 0.5 + 1.05
		var pod_pitch: float = clampf(atan2(front_sp_y - rear_sp_y, maxf(1.0, rear_z - front_z)), -0.45, 0.45)
		var girder: MeshInstance3D = pod["girder"]
		var girder_x: float = track_x if is_inner else (track_x - side_sign * 1.15)
		girder.position = Vector3(girder_x, mid_top_y, mid_z)
		girder.rotation = Vector3(-pod_pitch, 0.0, 0.0)

		var r_rollers: Array = pod["return_rollers"]
		for ri in range(r_rollers.size()):
			var r_t: float = 0.32 if ri == 0 else 0.68
			var rz: float = lerpf(front_z, rear_z, r_t)
			var ry: float = lerpf(front_sp_y, rear_sp_y, r_t) + SPROCKET_RADIUS - 0.62
			var rmi: MeshInstance3D = r_rollers[ri]
			rmi.position = Vector3(track_x, ry, rz)
			rmi.rotation = Vector3(-(linear_travel / 0.58), 0.0, PI * 0.5)

		var bottom_pts: Array[Vector2] = []
		var top_pts: Array[Vector2] = []

		for k in range(count):
			var st: Dictionary = full_list[start_idx + k]
			var vis: Dictionary = bogie_vis[k]
			var lz: float = float(st["lz"])
			var wheel_y_local: float = float(st["wheel_y"]) - base_y
			var mount_y_local: float = float(st["mount_y"]) - base_y
			var bpitch: float = float(st["pitch"])
			var wspin: float = float(st.get("wheel_spin", 0.0))

			# Bottom of track belt sits flush on desert at wheel_y_local; road wheel axle sits at
			# wheel_y_local + TRACK_THICKNESS + WHEEL_RADIUS so the belt runs cleanly UNDER every wheel!
			var axle_y: float = wheel_y_local + TRACK_THICKNESS + WHEEL_RADIUS

			var yoke: Node3D = vis["yoke"]
			yoke.position = Vector3(track_x, axle_y, lz)
			yoke.rotation = Vector3(bpitch, 0.0, 0.0)

			var wheel: Node3D = vis["wheel"]
			wheel.rotation = Vector3(-wspin - bpitch, 0.0, 0.0)

			var outrigger_x: float = track_x if is_inner else (track_x - side_sign * 1.45)
			var strut_x: float = track_x if is_inner else (track_x - side_sign * 0.65)
			var arm_x: float = (track_x + side_sign * 1.05) if is_inner else (track_x - side_sign * 1.55)

			var outrigger: MeshInstance3D = vis["outrigger"]
			outrigger.position = Vector3(outrigger_x, mount_y_local + 0.35, lz)

			var strut_len: float = maxf(1.8, mount_y_local - axle_y)
			var jacket_h: float = minf(strut_len * 0.56, 4.8)
			var piston_h: float = maxf(0.8, strut_len - jacket_h * 0.42)

			var jacket: MeshInstance3D = vis["jacket"]
			jacket.position = Vector3(strut_x, mount_y_local - jacket_h * 0.5, lz)
			jacket.scale = Vector3(1.0, jacket_h, 1.0)

			var piston: MeshInstance3D = vis["piston"]
			piston.position = Vector3(strut_x, axle_y + piston_h * 0.5, lz)
			piston.scale = Vector3(1.0, piston_h, 1.0)

			var arm: MeshInstance3D = vis["arm"]
			var arm_top_y: float = mount_y_local - 1.2
			arm.position = Vector3(arm_x, (arm_top_y + axle_y) * 0.5, lz - 1.35)
			arm.rotation = Vector3(atan2(arm_top_y - axle_y, 2.9), 0.0, 0.0)

			bottom_pts.append(Vector2(lz, wheel_y_local + TRACK_THICKNESS * 0.5))
			var t_frac: float = float(k) / maxf(1.0, float(count - 1))
			var sp_line_y: float = lerpf(front_sp_y, rear_sp_y, t_frac) + SPROCKET_RADIUS + TRACK_THICKNESS * 0.45
			top_pts.append(Vector2(lz, maxf(axle_y + WHEEL_RADIUS + 1.05, sp_line_y)))

		var belt_loop: Array[Vector2] = []
		var wrap_r: float = SPROCKET_RADIUS + TRACK_THICKNESS * 0.45
		for k in range(count - 1, -1, -1):
			belt_loop.append(bottom_pts[k])
		for a_i in range(1, 8):
			var ang: float = lerpf(-PI * 0.58, PI * 0.52, float(a_i) / 7.0)
			belt_loop.append(Vector2(front_z - cos(ang) * wrap_r, front_sp_y + sin(ang) * wrap_r))
		for k in range(count):
			belt_loop.append(top_pts[k])
		for a_i in range(1, 7):
			var ang: float = lerpf(PI * 0.52, -PI * 0.58, float(a_i) / 7.0)
			belt_loop.append(Vector2(rear_z + cos(ang) * wrap_r, rear_sp_y + sin(ang) * wrap_r))

		(pod["belt_mi"] as MeshInstance3D).mesh = _build_curved_belt_mesh(belt_loop, track_x, TRACK_WIDTH, TRACK_THICKNESS)
		_update_marching_3d_cleats(pod["cleats_mm"] as MultiMesh, belt_loop, track_x, linear_travel)

func _update_marching_3d_cleats(mm: MultiMesh, loop: Array[Vector2], center_x: float, linear_travel: float) -> void:
	var n: int = loop.size()
	if mm == null or n < 4:
		return
	var cum := PackedFloat32Array()
	cum.resize(n + 1)
	cum[0] = 0.0
	for i in range(n):
		cum[i + 1] = cum[i] + loop[i].distance_to(loop[(i + 1) % n])
	var total_len: float = maxf(1.0, cum[n])
	var out_offset: float = TRACK_THICKNESS * 0.5 + 0.08

	for ci in range(mm.instance_count):
		var s: float = posmod((float(ci) / float(mm.instance_count)) * total_len - linear_travel, total_len)
		var seg: int = 0
		while seg < n - 1 and cum[seg + 1] < s:
			seg += 1
		var seg_len: float = maxf(0.001, cum[seg + 1] - cum[seg])
		var t: float = clampf((s - cum[seg]) / seg_len, 0.0, 1.0)
		var p0: Vector2 = loop[seg]
		var p1: Vector2 = loop[(seg + 1) % n]
		var pt: Vector2 = p0.lerp(p1, t)
		var tang2: Vector2 = (p1 - p0).normalized()
		var out_n2 := Vector2(tang2.y, -tang2.x).normalized()
		var pos2: Vector2 = pt + out_n2 * out_offset

		var z_axis := Vector3(0.0, tang2.y, tang2.x).normalized()
		var y_axis := Vector3(0.0, out_n2.y, out_n2.x).normalized()
		var x_axis := y_axis.cross(z_axis).normalized()
		var basis := Basis(x_axis, y_axis, z_axis)
		mm.set_instance_transform(ci, Transform3D(basis, Vector3(center_x, pos2.y, pos2.x)))

func _build_curved_belt_mesh(loop: Array[Vector2], center_x: float, width: float, thickness: float) -> ArrayMesh:
	var n: int = loop.size()
	var hw: float = width * 0.5
	var x_l: float = center_x - hw
	var x_r: float = center_x + hw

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

	var uv_meter_v: float = 0.25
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

		add_quad.call(o0_l, o0_r, o1_r, o1_l, out_n3, 0.0, 1.5, v0, v1)
		add_quad.call(i0_r, i0_l, i1_l, i1_r, -out_n3, 0.0, 1.5, v0, v1)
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
		var half_l: float = GameData.get_deck_half_l(int(sim.crawler["rows"]))
		for side in [-1.0, 1.0]:
			out.append(sim.get_deck_world_pos(side * 21.5, 1.5, half_l + 9.0))
	return out

func get_damaged_engine_fx_positions() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for st in sim.engine_stations:
		if not bool(st["damaged"]):
			continue
		var sid: String = String(st["id"])
		if _engine_station_nodes.has(sid):
			var anc: Node3D = _engine_station_nodes[sid]["fx_anchor"]
			if is_instance_valid(anc) and anc.is_inside_tree():
				out.append({"pos": anc.global_position, "breach": bool(st["breach"]), "fire": bool(st["fire"])})
	return out

func get_bogie_dust_world_positions() -> Array[Vector3]:
	var out: Array[Vector3] = []
	for row_info in sim.track_rows:
		var track_lx: float = float(row_info["lx"])
		var list: Array[Dictionary] = row_info["bogies"]
		if list.is_empty():
			continue
		for idx in [list.size() - 1, list.size() / 2, 1]:
			if idx < 0 or idx >= list.size():
				continue
			var b: Dictionary = list[idx]
			if not bool(b.get("in_contact", true)):
				continue
			var wp: Vector3 = sim.local_to_world(track_lx, 0.0, float(b["lz"]))
			wp.y = float(b["wheel_y"]) + 0.45
			out.append(wp)
	return out

func consume_bogie_impact_dust() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for row_info in sim.track_rows:
		var track_lx: float = float(row_info["lx"])
		var list: Array[Dictionary] = row_info["bogies"]
		for b in list:
			var imp: float = float(b.get("impact_dust", 0.0))
			if imp > 0.05:
				b["impact_dust"] = 0.0
				var wp: Vector3 = sim.local_to_world(track_lx, 0.0, float(b["lz"]))
				wp.y = float(b["wheel_y"]) + 0.4
				out.append({"pos": wp, "strength": imp})
	return out

func _make_label3d(txt: String, fsize: int, col: Color) -> Label3D:
	var lbl := Label3D.new()
	lbl.text = txt
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.font_size = fsize
	lbl.pixel_size = 0.016
	lbl.modulate = col
	lbl.outline_modulate = Color(0.05, 0.04, 0.03)
	lbl.outline_size = 8
	return lbl

func _add_body_collider(parent: Node3D, size: Vector3, pos: Vector3) -> AnimatableBody3D:
	var body := AnimatableBody3D.new()
	body.sync_to_physics = false
	body.collision_layer = AssetLibrary.LAYER_CRAWLER
	body.collision_mask = 0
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

func _add_box_with_cutout(
	parent: Node3D,
	x0: float, x1: float, z0: float, z1: float,
	y_center: float, height: float,
	cut_x0: float, cut_x1: float, cut_z0: float, cut_z1: float,
	mat: Material
) -> void:
	if x1 <= x0 + 0.02 or z1 <= z0 + 0.02:
		return
	var ix0: float = maxf(x0, cut_x0)
	var ix1: float = minf(x1, cut_x1)
	var iz0: float = maxf(z0, cut_z0)
	var iz1: float = minf(z1, cut_z1)
	if ix1 <= ix0 + 0.02 or iz1 <= iz0 + 0.02:
		_add_box(parent, Vector3(x1 - x0, height, z1 - z0), Vector3((x0 + x1) * 0.5, y_center, (z0 + z1) * 0.5), mat)
		return
	# Emit up to 4 exact non-overlapping rectangular strips framing the open cutout!
	if ix0 - x0 > 0.05:
		_add_box(parent, Vector3(ix0 - x0, height, z1 - z0), Vector3((x0 + ix0) * 0.5, y_center, (z0 + z1) * 0.5), mat)
	if x1 - ix1 > 0.05:
		_add_box(parent, Vector3(x1 - ix1, height, z1 - z0), Vector3((ix1 + x1) * 0.5, y_center, (z0 + z1) * 0.5), mat)
	if iz0 - z0 > 0.05:
		_add_box(parent, Vector3(ix1 - ix0, height, iz0 - z0), Vector3((ix0 + ix1) * 0.5, y_center, (z0 + iz0) * 0.5), mat)
	if z1 - iz1 > 0.05:
		_add_box(parent, Vector3(ix1 - ix0, height, z1 - iz1), Vector3((ix0 + ix1) * 0.5, y_center, (iz1 + z1) * 0.5), mat)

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
	var mount := Node3D.new()
	mount.position = pos
	parent.add_child(mount)

	var post_h: float = maxf(0.4, pos.y)
	var post_mat := StandardMaterial3D.new()
	post_mat.albedo_color = Color(0.11, 0.11, 0.10)
	post_mat.metallic = 0.78
	post_mat.roughness = 0.65
	var post := _add_cyl(mount, 0.09, 0.12, post_h, post_mat)
	post.position = Vector3(0.0, -post_h * 0.5, 0.0)

	var bulb := MeshInstance3D.new()
	bulb.name = "WorklampBulb"
	var sm := SphereMesh.new()
	sm.radius = 0.24
	sm.height = 0.38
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
