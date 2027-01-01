class_name GameSim
extends RefCounted

signal audio_event(evt: Dictionary)

## Complete CRAWL simulation state machine — 100% feature parity with v0.8.0 plus JSON save/load.
## Pure logic (no SceneTree dependency) so it runs identically in gameplay and headless automated tests.

const SAVE_PATH: String = "user://crawl_save.json"

var mode: String = "title" # title, foot, helm, cannon, build, armory, smithy, inventory, trade, ledger, paused, gameover
var game_over_reason: String = ""
var time_of_day: float = 0.28 # [0, 1) -> starts mid-morning
var days_elapsed: int = 1
var total_time: float = 0.0

var crawler: Dictionary = {}
var player: Dictionary = {}
var weather: Dictionary = {}
var stats: Dictionary = {}

var pois: Array[Dictionary] = []
var scenic_props: Array[Dictionary] = []
var world_colliders: Array[Dictionary] = []
var physics_space: PhysicsDirectSpaceState3D = null
var nodes: Array[Dictionary] = []
var modules: Array[Dictionary] = []
var enemies: Array[Dictionary] = []
var corpse_loots: Array[Dictionary] = [] # Physical lootable corpses/wrecks dropped on death (no auto-loot!)
var projectiles: Array[Dictionary] = []
var quests: Array[Dictionary] = []
var notifications: Array[Dictionary] = []

# Sea-of-Thieves Belly Engine Room Stations & 4 Boarding Ladders (front 2 retractable!)
var engine_stations: Array[Dictionary] = []
var ladders: Array[Dictionary] = []
var _rock_hit_cooldowns: Dictionary = {} # prop_id -> remaining seconds

# Tarkov Inventory State
var pockets: Dictionary = {}
var worn_backpack: Dictionary = {} # Empty dict when no backpack worn!
var deployed_backpacks: Array[Dictionary] = []
var active_cache_node_id: String = ""
var active_corpse_id: String = ""
var active_ground_pack_id: String = ""
var cargo_locker_open: bool = false

# Station / UI selection state
var active_cannon_module_id: String = ""
var active_build_module_id: String = ""
var active_repair_station_id: String = ""
var active_repair_module_id: String = ""
var selected_plot: Vector2i = Vector2i(0, 0)
var selected_blueprint: String = "solar"
var selected_rotation: int = 0
var banner_alert: Dictionary = {} # {"title", "subtitle", "color", "timer"}

# Internal timers & counters
var _next_module_id: int = 1
var _next_enemy_id: int = 1
var _next_corpse_id: int = 1
var _next_proj_id: int = 1
var _next_pack_id: int = 1
var _roam_spawn_timer: float = 58.0
var _construct_tick_timer: float = 0.0
var _repair_tick_timer: float = 0.0

# Articulated terrain-conforming deck lattice & multi-bogie track suspension physics
var flex_lattice_x: PackedFloat32Array = PackedFloat32Array()
var flex_lattice_z: PackedFloat32Array = PackedFloat32Array()
var flex_lattice_y: PackedFloat32Array = PackedFloat32Array()
var flex_lattice_vy: PackedFloat32Array = PackedFloat32Array()
var flex_lattice_contact: PackedByteArray = PackedByteArray()
var track_bogies_left: Array[Dictionary] = []
var track_bogies_inner_left: Array[Dictionary] = []
var track_bogies_inner_right: Array[Dictionary] = []
var track_bogies_right: Array[Dictionary] = []
var track_rows: Array[Dictionary] = [] # 4 evenly spaced longitudinal track rows!

# Frame event queues consumed by visuals & audio
var frame_events: Array[Dictionary] = []

func _init() -> void:
	reset_world()

func reset_world() -> void:
	mode = "title"
	game_over_reason = ""
	time_of_day = 0.28
	days_elapsed = 1
	total_time = 0.0
	_next_module_id = 1
	_next_enemy_id = 1
	_next_corpse_id = 1
	_next_proj_id = 1
	_next_pack_id = 1
	_roam_spawn_timer = 58.0
	_construct_tick_timer = 0.0
	_repair_tick_timer = 0.0
	_rock_hit_cooldowns.clear()
	corpse_loots.clear()
	frame_events.clear()
	notifications.clear()
	banner_alert = {}
	active_cache_node_id = ""
	active_corpse_id = ""
	active_ground_pack_id = ""
	cargo_locker_open = false
	active_cannon_module_id = ""
	active_build_module_id = ""
	active_repair_station_id = ""
	active_repair_module_id = ""
	selected_plot = Vector2i(0, 0)
	selected_blueprint = "solar"
	selected_rotation = 0

	var start_y: float = TerrainMath.get_height(0.0, 0.0)
	crawler = {
		"x": 0.0, "y": start_y, "z": 0.0,
		"yaw": 0.0, "pitch": 0.0, "roll": 0.0,
		"speed": 0.0, "accel": 0.0, "yaw_rate": 0.0,
		"vertical_vel": 0.0, "ground_load": 1.0,
		"grounded_bogies": 0, "total_bogies": 0,
		"throttle": 0, "turn_input": 0.0, "rudder": 0.0,
		"tier": 1, "cols": 2, "rows": 2,
		"hull": 450.0, "max_hull": 450.0,
		"crippled": false,
		"scrap": 85.0, "max_scrap": 250.0,
		"timber": 38.0, "alloy": 22.0, "cloth": 24.0,
		"credits": 65, "relics": 0,
		"fuel": 65.0, "max_fuel": 160.0,
		"biofuel": 0.0, "max_biofuel": 120.0, "biofuel_unlocked": false,
		"solar_charge": 0.0, "max_solar_charge": 0.0, "solar_unlocked": false,
		"fusion_charge": 0.0, "fusion_unlocked": false,
		"fuel_mode": "gasoline",
		"water_reserve": 65.0, "max_water_reserve": 120.0,
		"food_reserve": 55.0, "max_food_reserve": 120.0,
		"tread_scroll": 0.0,
		"tread_scroll_left": 0.0,
		"tread_scroll_inner_left": 0.0,
		"tread_scroll_inner_right": 0.0,
		"tread_scroll_right": 0.0,
		"distance_traveled": 0.0,
		"horn_timer": 0.0,
		"shake_trauma": 0.0,
		"underbelly_scrapes": 0,
	}

	var start_hl: float = GameData.get_deck_half_l(2)
	player = {
		"x": 0.0, "y": start_y + GameData.DECK_HEIGHT + 0.05, "z": -start_hl + 22.0,
		"yaw": 0.0, "pitch": -0.04,
		"vx": 0.0, "vy": 0.0, "vz": 0.0,
		"grounded": true, "on_crawler": true, "in_belly": false,
		"on_ladder_id": "", "ladder_y": GameData.DECK_HEIGHT,
		"helm_view_mode": "upper", # "upper" (fitted driver seat panoramic) or "lower" (underbelly glass cupola)
		"flashlight_on": false,
		"health": 100.0, "max_health": 100.0,
		"stamina": 100.0, "is_sprinting": false, "sprint_exhausted": false,
		"hydration": 92.0, "nutrition": 90.0,
		"weapon": "carbine", "unlocked_weapons": ["carbine"],
		"ammo": 48, "mag_ammo": 12, "reload_timer": 0.0, "fire_cd": 0.0,
		"armor": "rags", "unlocked_armors": ["rags"],
		"medkits": 1,
		"rested_timer": 0.0,
		"damage_flash": 0.0, "hit_flash": 0.0,
		"sheltered": false, "shelter_source": "none",
	}

	weather = {
		"phase": "clear", # clear, warning, storm, clearing
		"timer": 155.0,
		"intensity": 0.0,
		"wind_angle": 0.45,
		"storm_count": 0,
	}

	stats = {
		"caches_harvested": 0,
		"enemies_defeated": 0,
		"corpses_looted": 0,
		"engine_repairs": 0,
		"module_repairs": 0,
		"major_overhauls": 0,
		"buildings_completed": 0,
		"items_crafted": 0,
		"trades_completed": 0,
		"shots_blocked": 0,
		"storms_survived": 0,
	}

	# World data
	pois = TerrainMath.create_initial_pois()
	scenic_props = TerrainMath.generate_scenic_props(pois)
	world_colliders = CollisionMath.build_world_static_colliders(pois, scenic_props)
	nodes = TerrainMath.generate_initial_nodes(pois)

	# Base 4-Acre Crawler starts bare with ZERO pre-built deck nodes (all 4 Mk I plots open to build!)
	modules.clear()
	recompute_crawler_caps()
	init_ladders()
	init_engine_room()
	init_articulated_suspension()

	# Starter Tarkov Inventory
	pockets = GridInventory.create_container("pockets", "Belt Pockets", 4, 1, 12.0)
	GridInventory.add_item_to_container(pockets, "canteen", 1)
	GridInventory.add_item_to_container(pockets, "ammo", 12)

	worn_backpack = GridInventory.create_backpack_container("pack_starter", "scavenger", "Scavenger Field Pack")
	GridInventory.add_item_to_container(worn_backpack, "medkit", 1)
	GridInventory.add_item_to_container(worn_backpack, "food", 20)
	GridInventory.add_item_to_container(worn_backpack, "canteen", 1)

	deployed_backpacks.clear()
	_seed_initial_abandoned_packs()

	# Quests
	quests.clear()
	for qt in GameData.QUEST_TEMPLATES:
		var q: Dictionary = qt.duplicate(true)
		q["progress"] = 0
		q["claimed"] = false
		quests.append(q)

	# Enemies & Projectiles
	enemies.clear()
	projectiles.clear()
	_seed_initial_enemies()

	push_notification("Boarded bare 4-Acre Mk I Sand Mule (4 open deck plots). Press [B] on deck to build nodes, Yellow Helm forward, Belly Engine Room below.", "info")

func _add_module_internal(mtype: String, col: int, row: int, rot: int, completed: bool) -> Dictionary:
	var def: Dictionary = GameData.MODULE_DEFS[mtype]
	var max_hp: float = float(def["max_hp"])
	var build_time: float = float(def["build_time"])
	var mod := {
		"id": "mod_%d" % _next_module_id,
		"type": mtype,
		"col": col,
		"row": row,
		"rotation": rot % 4,
		"hp": max_hp if completed else maxf(25.0, round(max_hp * 0.25)),
		"max_hp": max_hp,
		"completed": completed,
		"broken": false,
		"repair_progress": 0.0,
		"repair_time": 2.4,
		"parts_committed": false,
		"build_progress": build_time if completed else 0.0,
		"build_duration": build_time,
		"turret_yaw": 0.0,
		"turret_pitch": 0.05,
		"auto_fire_cd": 1.2,
	}
	_next_module_id += 1
	modules.append(mod)
	return mod

func _seed_initial_abandoned_packs() -> void:
	var seeds: Array[Dictionary] = [
		{"x": -252.0, "z": -272.0, "tier": "scavenger", "name": "Caravan Scout's Pack", "items": [["fuel", 18], ["food", 24], ["alloy", 10], ["medkit", 1]]},
		{"x": -1172.0, "z": 2012.0, "tier": "hauler", "name": "Raider Captain's Pack", "items": [["fuel", 26], ["alloy", 18], ["cloth", 16], ["ammo", 24], ["relic", 1]]},
		{"x": 1502.0, "z": -572.0, "tier": "hauler", "name": "Ironspire Merchant's Pack", "items": [["fuel", 22], ["food", 28], ["alloy", 16], ["cloth", 18], ["medkit", 1]]},
		{"x": -1532.0, "z": -2190.0, "tier": "expedition", "name": "Citadel Expedition Pack", "items": [["relic", 1], ["fuel", 30], ["alloy", 24], ["food", 30], ["water", 30], ["medkit", 2]]},
	]
	for s in seeds:
		var cont: Dictionary = GridInventory.create_backpack_container("dp_%d" % _next_pack_id, s["tier"], s["name"])
		for it in s["items"]:
			GridInventory.add_item_to_container(cont, it[0], int(it[1]))
		deployed_backpacks.append({
			"id": "dp_%d" % _next_pack_id,
			"container": cont,
			"x": float(s["x"]), "y": TerrainMath.get_height(float(s["x"]), float(s["z"])), "z": float(s["z"]),
			"yaw": 0.4 * float(_next_pack_id),
			"on_crawler": false, "local_x": 0.0, "local_y": 0.0, "local_z": 0.0, "local_yaw": 0.0,
			"is_player_pack": false,
		})
		_next_pack_id += 1

func _spawn_enemy(kind: String, wx: float, wz: float, poi_id: String = "", is_boss: bool = false, boss_title: String = "") -> Dictionary:
	var spec: Dictionary = GameData.ENEMY_SPECS[kind]
	var max_hp: float = round(float(spec["hp"]) * (2.3 if is_boss else 1.0))
	var spd: float = float(spec["speed"]) * (1.12 if is_boss else 1.0)
	var e := {
		"id": "en_%d" % _next_enemy_id,
		"kind": kind,
		"x": wx, "y": TerrainMath.get_height(wx, wz), "z": wz,
		"home_x": wx, "home_z": wz,
		"yaw": randf() * TAU,
		"hp": max_hp, "max_hp": max_hp,
		"speed": spd,
		"state": "patrol",
		"attack_cd": randf_range(0.5, 1.5),
		"orbit_dir": 1.0 if (_next_enemy_id % 2 == 0) else -1.0,
		"poi_id": poi_id,
		"is_boss": is_boss,
		"boss_title": boss_title,
		"hit_flash": 0.0,
		"anim_phase": randf() * TAU,
	}
	_next_enemy_id += 1
	enemies.append(e)
	return e

func _seed_initial_enemies() -> void:
	for poi in pois:
		var px: float = float(poi["x"])
		var pz: float = float(poi["z"])
		var pid: String = poi["id"]
		var bname: String = poi["boss_name"]
		match poi["kind"]:
			"caravan":
				_spawn_enemy("stalker", px + 14.0, pz - 8.0, pid, false)
				_spawn_enemy("stalker", px - 12.0, pz + 10.0, pid, true, bname)
			"raid_site":
				_spawn_enemy("raider", px - 10.0, pz + 8.0, pid, false)
				_spawn_enemy("raider", px + 12.0, pz - 6.0, pid, false)
				_spawn_enemy("skiff", px + 22.0, pz + 14.0, pid, true, bname)
			"fortress":
				_spawn_enemy("raider", px - 22.0, pz + 18.0, pid, false)
				_spawn_enemy("raider", px + 22.0, pz + 18.0, pid, false)
				_spawn_enemy("raider", px, pz + 28.0, pid, false)
				_spawn_enemy("skiff", px + 44.0, pz - 16.0, pid, false)
				_spawn_enemy("raider", px, pz + 6.0, pid, true, bname)
			"raider_camp":
				_spawn_enemy("raider", px - 12.0, pz + 8.0, pid, false)
				_spawn_enemy("raider", px + 12.0, pz - 8.0, pid, false)
				_spawn_enemy("skiff", px + 24.0, pz + 12.0, pid, true, bname)
			"cave":
				_spawn_enemy("stalker", px - 8.0, pz + 12.0, pid, false)
				_spawn_enemy("stalker", px + 8.0, pz + 10.0, pid, false)
				_spawn_enemy("stalker", px, pz + 2.0, pid, true, bname)
			"wreck":
				_spawn_enemy("raider", px - 16.0, pz + 12.0, pid, false)
				_spawn_enemy("stalker", px + 18.0, pz - 10.0, pid, false)
				_spawn_enemy("raider", px + 4.0, pz + 14.0, pid, true, bname)
			"oasis":
				_spawn_enemy("stalker", px - 14.0, pz - 10.0, pid, false)
				_spawn_enemy("stalker", px + 12.0, pz + 12.0, pid, true, bname)

	# 2 Deep Desert Apex Sand Wurms
	_spawn_enemy("wurm", -960.0, -1720.0, "", true, "Apex Sand Wurm — North Basin")
	_spawn_enemy("wurm", 1840.0, -820.0, "", true, "Apex Sand Wurm — East Ridge")

# ─── Coordinate Transforms ────────────────────────────────────────────────────

func local_to_world(lx: float, ly: float, lz: float) -> Vector3:
	var cy: float = cos(float(crawler["yaw"]))
	var sy: float = sin(float(crawler["yaw"]))
	var wx: float = float(crawler["x"]) + lx * cy + lz * sy
	var wz: float = float(crawler["z"]) - lx * sy + lz * cy
	var wy: float = float(crawler["y"]) + ly
	return Vector3(wx, wy, wz)

func world_to_local(wx: float, wy: float, wz: float) -> Vector3:
	var cy: float = cos(float(crawler["yaw"]))
	var sy: float = sin(float(crawler["yaw"]))
	var dx: float = wx - float(crawler["x"])
	var dz: float = wz - float(crawler["z"])
	var lx: float = dx * cy - dz * sy
	var lz: float = dx * sy + dz * cy
	var ly: float = wy - float(crawler["y"])
	return Vector3(lx, ly, lz)

func get_helm_local_pos() -> Vector3:
	# Origin of the pushed-forward Yellow Panoramic Split-Level Bow Helm right at the front bow edge
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	return Vector3(0.0, GameData.DECK_HEIGHT, -half_l)

func get_helm_seat_local_pos() -> Vector3:
	# Exact fitted ergonomic Captain's Driver Seat inside the panoramic glass nose
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	return Vector3(0.0, GameData.DECK_HEIGHT - 0.85, -half_l - 7.8)

func get_helm_lower_view_local_pos() -> Vector3:
	# Under-floor Chin Glass Cupola camera position looking forward & underneath the Crawler bow!
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	return Vector3(0.0, GameData.DECK_HEIGHT - 2.75, -half_l - 9.4)

func get_helm_radar_local_pos() -> Vector3:
	# Live Marine-Brass Radar Console mounted right beside the Driver's Seat!
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	return Vector3(1.72, GameData.DECK_HEIGHT - 0.85 + 1.48, -half_l - 8.82)

func get_cargo_locker_local_pos() -> Vector3:
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	return Vector3(0.0, GameData.DECK_HEIGHT, half_l - 3.6)

func init_ladders() -> void:
	# 4 Boarding Ladders: 2 Front (with deck winch levers beside Yellow Helm) + 2 Rear!
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var lx_off: float = GameData.LADDER_X_OFFSET
	ladders = [
		{
			"id": "front_left", "name": "Front-Port Ladder", "side": "front",
			"lx": -lx_off, "lz": -half_l - 0.45, "out_dir": Vector2(0.0, -1.0),
			"retractable": true, "retracted": false, "deploy_anim": 1.0,
			"lever_lx": -lx_off + 2.0, "lever_lz": -half_l + 2.2,
		},
		{
			"id": "front_right", "name": "Front-Starboard Ladder", "side": "front",
			"lx": lx_off, "lz": -half_l - 0.45, "out_dir": Vector2(0.0, -1.0),
			"retractable": true, "retracted": false, "deploy_anim": 1.0,
			"lever_lx": lx_off - 2.0, "lever_lz": -half_l + 2.2,
		},
		{
			"id": "rear_left", "name": "Rear-Port Ladder", "side": "rear",
			"lx": -lx_off, "lz": half_l + 0.45, "out_dir": Vector2(0.0, 1.0),
			"retractable": false, "retracted": false, "deploy_anim": 1.0,
			"lever_lx": 0.0, "lever_lz": 0.0,
		},
		{
			"id": "rear_right", "name": "Rear-Starboard Ladder", "side": "rear",
			"lx": lx_off, "lz": half_l + 0.45, "out_dir": Vector2(0.0, 1.0),
			"retractable": false, "retracted": false, "deploy_anim": 1.0,
			"lever_lx": 0.0, "lever_lz": 0.0,
		},
	]

func get_ladder_by_id(lid: String) -> Dictionary:
	for ld in ladders:
		if String(ld["id"]) == lid:
			return ld
	return {}

func toggle_ladder(lid: String) -> bool:
	for ld in ladders:
		if String(ld["id"]) == lid:
			if not bool(ld["retractable"]):
				return false
			ld["retracted"] = not bool(ld["retracted"])
			var st_txt: String = "RETRACTED UP (Board-Locked)" if bool(ld["retracted"]) else "LOWERED TO GROUND"
			push_notification("%s %s." % [String(ld["name"]), st_txt], "info")
			emit_event("ui_sound", {"kind": "build"})
			return true
	return false

func init_engine_room() -> void:
	# 6 Sea-of-Thieves-style interactive repair & maintenance stations inside the Belly Engine Room!
	# Two-tier repair: >0 HP = free quick Wrench Repair (~1.4-2.8s); 0 HP (broken) = Major Overhaul (parts + 8.5-10s)!
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var z0: float = -half_l
	engine_stations = [
		{
			"id": "engine_port", "name": "Port V16 Diesel Engine", "kind": "engine",
			"lx": -10.4, "ly": GameData.BELLY_FLOOR_Y, "lz": z0 + 26.0,
			"hp": 100.0, "max_hp": 100.0, "damaged": false, "broken": false, "fire": false, "breach": false,
			"repair_progress": 0.0, "repair_time": 2.4, "wrench_time": 2.4, "overhaul_time": 9.5,
			"overhaul_cost": {"scrap": 18, "alloy": 6}, "parts_committed": false,
		},
		{
			"id": "engine_stbd", "name": "Starboard V16 Diesel Engine", "kind": "engine",
			"lx": 10.4, "ly": GameData.BELLY_FLOOR_Y, "lz": z0 + 26.0,
			"hp": 100.0, "max_hp": 100.0, "damaged": false, "broken": false, "fire": false, "breach": false,
			"repair_progress": 0.0, "repair_time": 2.4, "wrench_time": 2.4, "overhaul_time": 9.5,
			"overhaul_cost": {"scrap": 18, "alloy": 6}, "parts_committed": false,
		},
		{
			"id": "fuel_manifold", "name": "High-Pressure Fuel Manifold", "kind": "manifold",
			"lx": -10.4, "ly": GameData.BELLY_FLOOR_Y, "lz": z0 + 37.5,
			"hp": 100.0, "max_hp": 100.0, "damaged": false, "broken": false, "fire": false, "breach": false,
			"repair_progress": 0.0, "repair_time": 2.1, "wrench_time": 2.1, "overhaul_time": 8.5,
			"overhaul_cost": {"scrap": 14, "alloy": 5}, "parts_committed": false,
		},
		{
			"id": "track_gearbox", "name": "Hydraulic Track Drive Gearbox", "kind": "gearbox",
			"lx": 10.4, "ly": GameData.BELLY_FLOOR_Y, "lz": z0 + 37.5,
			"hp": 100.0, "max_hp": 100.0, "damaged": false, "broken": false, "fire": false, "breach": false,
			"repair_progress": 0.0, "repair_time": 2.3, "wrench_time": 2.3, "overhaul_time": 9.0,
			"overhaul_cost": {"scrap": 16, "alloy": 6}, "parts_committed": false,
		},
		{
			"id": "keel_breach_port", "name": "Port Underbelly Keel Bulkhead", "kind": "keel",
			"lx": -10.4, "ly": GameData.BELLY_FLOOR_Y, "lz": z0 + 48.5,
			"hp": 100.0, "max_hp": 100.0, "damaged": false, "broken": false, "fire": false, "breach": false,
			"repair_progress": 0.0, "repair_time": 2.2, "wrench_time": 2.2, "overhaul_time": 8.8,
			"overhaul_cost": {"scrap": 18, "timber": 6}, "parts_committed": false,
		},
		{
			"id": "keel_breach_stbd", "name": "Starboard Underbelly Keel Bulkhead", "kind": "keel",
			"lx": 10.4, "ly": GameData.BELLY_FLOOR_Y, "lz": z0 + 48.5,
			"hp": 100.0, "max_hp": 100.0, "damaged": false, "broken": false, "fire": false, "breach": false,
			"repair_progress": 0.0, "repair_time": 2.2, "wrench_time": 2.2, "overhaul_time": 8.8,
			"overhaul_cost": {"scrap": 18, "timber": 6}, "parts_committed": false,
		},
	]

static func format_cost_short(cost: Dictionary) -> String:
	var parts: PackedStringArray = []
	for k in cost.keys():
		parts.append("%d %s" % [int(cost[k]), String(k).capitalize()])
	return ", ".join(parts)

func get_engine_station_by_id(sid: String) -> Dictionary:
	for st in engine_stations:
		if String(st["id"]) == sid:
			return st
	return {}

func get_engine_station_repair_time(st: Dictionary) -> float:
	if bool(st.get("broken", false)):
		return float(st.get("overhaul_time", 9.0))
	var missing: float = 1.0 - clampf(float(st["hp"]) / maxf(1.0, float(st["max_hp"])), 0.0, 1.0)
	var base_w: float = float(st.get("wrench_time", 2.4))
	return clampf(1.1 + missing * base_w, 1.2, base_w + 0.6)

func count_damaged_engine_stations() -> int:
	var n: int = 0
	for st in engine_stations:
		if bool(st["damaged"]) or bool(st.get("broken", false)):
			n += 1
	return n

func count_broken_engine_stations() -> int:
	var n: int = 0
	for st in engine_stations:
		if bool(st.get("broken", false)):
			n += 1
	return n

func are_both_engines_broken() -> bool:
	var p_st: Dictionary = get_engine_station_by_id("engine_port")
	var s_st: Dictionary = get_engine_station_by_id("engine_stbd")
	return (not p_st.is_empty() and bool(p_st.get("broken", false))) and (not s_st.is_empty() and bool(s_st.get("broken", false)))

func damage_engine_station(st: Dictionary, dmg: float, reason: String = "Heavy Combat") -> void:
	if st.is_empty():
		return
	var was_damaged: bool = bool(st["damaged"])
	var was_broken: bool = bool(st.get("broken", false))
	st["hp"] = maxf(0.0, float(st["hp"]) - maxf(0.0, dmg))
	if float(st["hp"]) < float(st["max_hp"]) - 0.5:
		st["damaged"] = true
	if float(st["hp"]) < 65.0:
		if st["kind"] == "keel":
			st["breach"] = true
		elif st["kind"] == "engine" or st["kind"] == "manifold":
			st["fire"] = true
	if float(st["hp"]) <= 0.0:
		st["hp"] = 0.0
		st["damaged"] = true
		if not was_broken:
			st["broken"] = true
			st["repair_progress"] = 0.0
			st["parts_committed"] = false
			st["repair_time"] = float(st.get("overhaul_time", 9.0))
			if active_repair_station_id == String(st["id"]):
				active_repair_station_id = ""
			push_notification("ENGINE ROOM BROKEN (0 HP · %s): %s failed completely! Overhaul needs %s + %ds!" % [reason, String(st["name"]), format_cost_short(st["overhaul_cost"]), int(round(float(st["repair_time"])))], "danger")
			emit_event("ui_sound", {"kind": "warn"})
	elif bool(st["damaged"]):
		if active_repair_station_id != String(st["id"]):
			st["repair_time"] = get_engine_station_repair_time(st)
		if not was_damaged:
			st["repair_progress"] = 0.0
			push_notification("BELLY ENGINE ROOM (%s): %s damaged (%d%% HP) — quick free Wrench Repair before it hits 0%%!" % [reason, String(st["name"]), int(round(float(st["hp"])))], "warn")
			emit_event("ui_sound", {"kind": "warn"})

func damage_random_engine_station(dmg: float, prefer_keel: bool = false, reason: String = "Heavy Combat") -> Dictionary:
	var candidates: Array[Dictionary] = []
	for st in engine_stations:
		if prefer_keel and (st["kind"] == "keel" or st["kind"] == "gearbox"):
			candidates.append(st)
	if candidates.is_empty():
		candidates = engine_stations.duplicate()
	if candidates.is_empty():
		return {}
	# Prefer non-broken stations so damage spreads across the Engine Room and pushes damaged ones toward 0 HP!
	var non_broken: Array[Dictionary] = []
	var healthy: Array[Dictionary] = []
	for st in candidates:
		if not bool(st.get("broken", false)):
			non_broken.append(st)
			if not bool(st["damaged"]):
				healthy.append(st)
	var pool: Array[Dictionary] = healthy if (not healthy.is_empty() and randf() < 0.65) else (non_broken if not non_broken.is_empty() else candidates)
	var pick: Dictionary = pool[randi() % pool.size()]
	damage_engine_station(pick, dmg, reason)
	return pick

func start_or_toggle_engine_repair(sid: String) -> bool:
	var st: Dictionary = get_engine_station_by_id(sid)
	if st.is_empty():
		return false
	if active_repair_station_id == sid:
		active_repair_station_id = ""
		push_notification("Paused repairing %s (progress saved)." % String(st["name"]), "info")
		return true
	if not bool(st["damaged"]) and not bool(st.get("broken", false)):
		push_notification("%s operating normally at 100%% integrity." % String(st["name"]), "good")
		return false
	if bool(st.get("broken", false)):
		var cost: Dictionary = st.get("overhaul_cost", {"scrap": 16, "alloy": 5})
		if not bool(st.get("parts_committed", false)):
			if not can_afford(cost):
				push_notification("BROKEN %s (0 HP) requires %s for Major Overhaul!" % [String(st["name"]), format_cost_short(cost)], "warn")
				emit_event("ui_sound", {"kind": "warn"})
				return false
			spend_cost(cost)
			st["parts_committed"] = true
			st["repair_time"] = float(st.get("overhaul_time", 9.0))
			push_notification("Fitted spare parts (%s) — overhauling broken %s (%ds)..." % [format_cost_short(cost), String(st["name"]), int(round(float(st["repair_time"])))], "info")
		else:
			st["repair_time"] = float(st.get("overhaul_time", 9.0))
			push_notification("Resuming Major Overhaul on %s..." % String(st["name"]), "info")
	else:
		st["repair_time"] = get_engine_station_repair_time(st)
		push_notification("Wrench-repairing %s (%d%% HP · Free · %.1fs)..." % [String(st["name"]), int(round(float(st["hp"]))), float(st["repair_time"])], "info")
	active_repair_station_id = sid
	active_repair_module_id = ""
	active_build_module_id = ""
	_repair_tick_timer = 0.0
	return true

static func get_module_overhaul_cost(mtype: String) -> Dictionary:
	var def: Dictionary = GameData.MODULE_DEFS.get(mtype, {})
	var base_cost: Dictionary = def.get("cost", {"scrap": 30})
	var out: Dictionary = {}
	for k in base_cost.keys():
		out[k] = maxi(4, int(ceil(float(base_cost[k]) * 0.35)))
	return out

func get_module_repair_time(mod: Dictionary) -> float:
	if bool(mod.get("broken", false)):
		return clampf(round(float(mod.get("build_duration", 60.0)) * 0.22), 10.0, 16.0)
	var missing: float = 1.0 - clampf(float(mod["hp"]) / maxf(1.0, float(mod["max_hp"])), 0.0, 1.0)
	return clampf(1.4 + missing * 2.2, 1.4, 3.6)

func is_module_operational(mod: Dictionary) -> bool:
	return (not mod.is_empty()) and bool(mod.get("completed", false)) and (not bool(mod.get("broken", false)))

func is_module_damaged(mod: Dictionary) -> bool:
	return (not mod.is_empty()) and bool(mod.get("completed", false)) and (bool(mod.get("broken", false)) or float(mod["hp"]) < float(mod["max_hp"]) - 0.5)

func count_damaged_modules() -> int:
	var n: int = 0
	for mod in modules:
		if is_module_damaged(mod):
			n += 1
	return n

func count_broken_modules() -> int:
	var n: int = 0
	for mod in modules:
		if bool(mod.get("completed", false)) and bool(mod.get("broken", false)):
			n += 1
	return n

func apply_damage_to_module(mod: Dictionary, dmg: float, reason: String = "Enemy Fire") -> void:
	if mod.is_empty() or not bool(mod.get("completed", false)) or dmg <= 0.0:
		return
	var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
	var prev_hp: float = float(mod["hp"])
	var was_broken: bool = bool(mod.get("broken", false))
	mod["hp"] = maxf(0.0, prev_hp - dmg)
	if float(mod["hp"]) <= 0.0:
		mod["hp"] = 0.0
		if not was_broken:
			mod["broken"] = true
			mod["repair_progress"] = 0.0
			mod["parts_committed"] = false
			mod["repair_time"] = get_module_repair_time(mod)
			if active_repair_module_id == String(mod["id"]):
				active_repair_module_id = ""
			if mode == "cannon" and active_cannon_module_id == String(mod["id"]):
				mode = "foot"
				active_cannon_module_id = ""
				push_notification("Blue Siege Cannon hit 0 HP — ejected from turret!", "danger")
			var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), int(crawler["cols"]), int(crawler["rows"]))
			var wp: Vector3 = get_deck_world_pos(tc.x, 3.2, tc.y)
			emit_event("explosion", {"pos": wp, "scale": 0.9})
			emit_event("debris_burst", {"pos": wp, "count": 6, "force": 9.5, "kind": "metal"})
			emit_event("ui_sound", {"kind": "warn"})
			var ocost: Dictionary = get_module_overhaul_cost(String(mod["type"]))
			push_notification("DECK NODE BROKEN (0 HP · %s): %s OFFLINE! Overhaul needs %s + %ds!" % [reason, String(def["name"]), format_cost_short(ocost), int(round(float(mod["repair_time"])))], "danger")
	elif prev_hp >= float(mod["max_hp"]) - 0.5 and float(mod["hp"]) < float(mod["max_hp"]) - 0.5:
		mod["repair_time"] = get_module_repair_time(mod)
		push_notification("%s damaged (%d%% HP) — quick free Wrench Repair before it hits 0 HP!" % [String(def["name"]), int(round(100.0 * float(mod["hp"]) / maxf(1.0, float(mod["max_hp"]))))], "warn")

func start_or_toggle_module_repair(mid: String) -> bool:
	var mod: Dictionary = get_module_by_id(mid)
	if mod.is_empty() or not bool(mod.get("completed", false)):
		return false
	var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
	if active_repair_module_id == mid:
		active_repair_module_id = ""
		push_notification("Paused repairing %s (progress saved)." % String(def["name"]), "info")
		return true
	if not is_module_damaged(mod):
		push_notification("%s is already at 100%% integrity." % String(def["name"]), "good")
		return false
	if bool(mod.get("broken", false)):
		var cost: Dictionary = get_module_overhaul_cost(String(mod["type"]))
		if not bool(mod.get("parts_committed", false)):
			if not can_afford(cost):
				push_notification("BROKEN %s (0 HP) needs %s for Major Overhaul!" % [String(def["name"]), format_cost_short(cost)], "warn")
				emit_event("ui_sound", {"kind": "warn"})
				return false
			spend_cost(cost)
			mod["parts_committed"] = true
			mod["repair_time"] = get_module_repair_time(mod)
			push_notification("Fitted spare parts (%s) — overhauling broken %s (%ds)..." % [format_cost_short(cost), String(def["name"]), int(round(float(mod["repair_time"])))], "info")
		else:
			mod["repair_time"] = get_module_repair_time(mod)
			push_notification("Resuming Major Overhaul on %s..." % String(def["name"]), "info")
	else:
		mod["repair_time"] = get_module_repair_time(mod)
		var pct: int = int(round(100.0 * float(mod["hp"]) / maxf(1.0, float(mod["max_hp"]))))
		push_notification("Wrench-repairing %s (%d%% HP · Free · %.1fs)..." % [String(def["name"]), pct, float(mod["repair_time"])], "info")
	active_repair_module_id = mid
	active_repair_station_id = ""
	active_build_module_id = ""
	_repair_tick_timer = 0.0
	return true

func init_articulated_suspension() -> void:
	var cols: int = int(crawler["cols"])
	var rows: int = int(crawler["rows"])
	var half_w: float = GameData.get_deck_half_w(cols)
	var half_l: float = GameData.get_deck_half_l(rows)

	flex_lattice_x = PackedFloat32Array()
	flex_lattice_x.resize(cols + 1)
	flex_lattice_x[0] = -half_w
	for i in range(1, cols):
		flex_lattice_x[i] = -float(cols) * (GameData.TILE_SIZE * 0.5) + float(i) * GameData.TILE_SIZE
	flex_lattice_x[cols] = half_w

	flex_lattice_z = PackedFloat32Array()
	flex_lattice_z.resize(rows + 2)
	flex_lattice_z[0] = -half_l - GameData.BOW_APRON
	flex_lattice_z[1] = -half_l
	for j in range(2, rows + 1):
		flex_lattice_z[j] = -float(rows) * (GameData.TILE_SIZE * 0.5) + float(j - 1) * GameData.TILE_SIZE
	flex_lattice_z[rows + 1] = half_l

	var n_nodes: int = (cols + 1) * (rows + 2)
	flex_lattice_y = PackedFloat32Array()
	flex_lattice_y.resize(n_nodes)
	flex_lattice_vy = PackedFloat32Array()
	flex_lattice_vy.resize(n_nodes)
	flex_lattice_contact = PackedByteArray()
	flex_lattice_contact.resize(n_nodes)

	# 4 Evenly Spaced Longitudinal Track Rows (Outer Port, Inner Port, Inner Starboard, Outer Starboard)
	# = 8 giant separated articulated track pods & 40 independent hydraulic bogies on Mk I!
	track_bogies_left.clear()
	track_bogies_inner_left.clear()
	track_bogies_inner_right.clear()
	track_bogies_right.clear()
	track_rows.clear()
	var bogies_per_pod: int = 5
	var pod_count: int = rows
	for pod_i in range(pod_count):
		var pod_z0: float = flex_lattice_z[pod_i + 1] + 9.5
		var pod_z1: float = flex_lattice_z[pod_i + 2] - 9.5
		for k in range(bogies_per_pod):
			var frac: float = float(k) / maxf(1.0, float(bogies_per_pod - 1))
			var lz: float = lerpf(pod_z0, pod_z1, frac)
			var b_template := {
				"pod": pod_i, "lz": lz, "ground_y": 0.0, "wheel_y": 0.0, "wheel_vy": 0.0,
				"mount_y": 0.0, "pitch": 0.0, "pitch_vel": 0.0,
				"compression": 0.5, "in_contact": true, "contact_force": 1.0,
				"wheel_spin": 0.0, "impact_dust": 0.0,
			}
			track_bogies_left.append(b_template.duplicate())
			track_bogies_inner_left.append(b_template.duplicate())
			track_bogies_inner_right.append(b_template.duplicate())
			track_bogies_right.append(b_template.duplicate())

	var bogie_lists: Array = [
		track_bogies_left,
		track_bogies_inner_left,
		track_bogies_inner_right,
		track_bogies_right,
	]
	var row_specs: Array[Dictionary] = GameData.get_track_row_specs(cols)
	for ri in range(row_specs.size()):
		var spec: Dictionary = row_specs[ri].duplicate()
		spec["bogies"] = bogie_lists[ri]
		track_rows.append(spec)
		crawler[String(spec["travel_key"])] = 0.0
		crawler[String(spec["scroll_key"])] = 0.0

	crawler["total_bogies"] = pod_count * bogies_per_pod * row_specs.size()

	update_articulated_suspension(1.0, true)

func update_articulated_suspension(dt: float, snap: bool = false) -> void:
	var cols: int = int(crawler["cols"])
	var rows: int = int(crawler["rows"])
	var nx_n: int = cols + 1
	var nz_n: int = rows + 2
	var n_nodes: int = nx_n * nz_n
	if flex_lattice_x.size() != nx_n or flex_lattice_z.size() != nz_n or flex_lattice_vy.size() != n_nodes:
		init_articulated_suspension()
		return

	var cx: float = float(crawler["x"])
	var cz: float = float(crawler["z"])
	var yaw: float = float(crawler["yaw"])
	var cy: float = cos(yaw)
	var sy: float = sin(yaw)
	var half_w: float = GameData.get_deck_half_w(cols)
	var half_l: float = GameData.get_deck_half_l(rows)

	# 1. Sample true desert terrain height beneath every articulated lattice corner
	var raw_h := PackedFloat32Array()
	raw_h.resize(n_nodes)
	for iz in range(nz_n):
		var lz: float = flex_lattice_z[iz]
		for ix in range(nx_n):
			var lx: float = flex_lattice_x[ix]
			var wx: float = cx + lx * cy + lz * sy
			var wz: float = cz - lx * sy + lz * cy
			raw_h[iz * nx_n + ix] = TerrainMath.get_height(wx, wz)

	# 2. Newtonian Downward Gravity + Hydraulic Suspension Spring-Damper + Flex-Seam Coupling!
	# At equilibrium on flat sand, REST_CLEARANCE * K_GROUND == CRAWLER_GRAVITY so deck rests cleanly at ground_y.
	const CRAWLER_GRAVITY: float = 22.0
	const REST_CLEARANCE: float = 1.15
	const K_GROUND: float = CRAWLER_GRAVITY / REST_CLEARANCE # ~19.13 s^-2
	const C_BUMP: float = 8.4
	const C_REBOUND: float = 5.4
	const K_SEAM: float = 11.0
	const C_SEAM: float = 3.0
	const MAX_SINK: float = 1.45

	if snap:
		# Snap cleanly onto terrain equilibrium on spawn/teleport
		for iz in range(nz_n):
			for ix in range(nx_n):
				var idx: int = iz * nx_n + ix
				var sum: float = raw_h[idx]
				var cnt: float = 1.0
				if ix > 0: sum += raw_h[idx - 1]; cnt += 1.0
				if ix < nx_n - 1: sum += raw_h[idx + 1]; cnt += 1.0
				if iz > 0: sum += raw_h[idx - nx_n]; cnt += 1.0
				if iz < nz_n - 1: sum += raw_h[idx + nx_n]; cnt += 1.0
				flex_lattice_y[idx] = lerpf(raw_h[idx], sum / cnt, 0.14)
				flex_lattice_vy[idx] = 0.0
				flex_lattice_contact[idx] = 1
		crawler["vertical_vel"] = 0.0
		crawler["ground_load"] = 1.0
	else:
		var accel: float = clampf(float(crawler.get("accel", 0.0)), -10.0, 10.0)
		var lat_g: float = clampf(float(crawler.get("yaw_rate", 0.0)) * float(crawler.get("speed", 0.0)), -6.0, 6.0)
		var substeps: int = 4
		var sub_dt: float = clampf(dt, 0.001, 0.05) / float(substeps)
		var accum_load: float = 0.0

		for _step in range(substeps):
			var forces := PackedFloat32Array()
			forces.resize(n_nodes)
			for iz in range(nz_n):
				var z_norm: float = flex_lattice_z[iz] / maxf(1.0, half_l + GameData.BOW_APRON)
				for ix in range(nx_n):
					var x_norm: float = flex_lattice_x[ix] / maxf(1.0, half_w)
					var idx: int = iz * nx_n + ix
					var y_i: float = flex_lattice_y[idx]
					var vy_i: float = flex_lattice_vy[idx]
					var g_i: float = raw_h[idx]

					# Constant downward gravitational acceleration pulling the heavy iron hull onto the desert
					var f_y: float = -CRAWLER_GRAVITY

					# Dynamic pitch/roll weight transfer (throttle squat, braking dive, cornering roll)
					f_y += -accel * z_norm * 0.55 - lat_g * x_norm * 0.35

					# Unilateral ground-contact spring-damper (ONLY pushes UP when tracks press into desert!)
					var clearance: float = y_i - g_i
					if clearance < REST_CLEARANCE:
						var comp: float = REST_CLEARANCE - clearance
						var damp: float = C_BUMP if vy_i < 0.0 else C_REBOUND
						var f_sup: float = maxf(0.0, K_GROUND * comp - damp * vy_i)
						f_y += f_sup
						flex_lattice_contact[idx] = 1
						accum_load += f_sup / CRAWLER_GRAVITY
					else:
						# Cresting a dune lip: airborne bay falls freely under downward gravity!
						flex_lattice_contact[idx] = 0
						f_y -= vy_i * 0.45

					# Mechanical flex-seam spring-damper coupling between neighboring bays
					var n_sum_y: float = 0.0
					var n_sum_vy: float = 0.0
					var n_cnt: float = 0.0
					if ix > 0:
						n_sum_y += flex_lattice_y[idx - 1]; n_sum_vy += flex_lattice_vy[idx - 1]; n_cnt += 1.0
					if ix < nx_n - 1:
						n_sum_y += flex_lattice_y[idx + 1]; n_sum_vy += flex_lattice_vy[idx + 1]; n_cnt += 1.0
					if iz > 0:
						n_sum_y += flex_lattice_y[idx - nx_n]; n_sum_vy += flex_lattice_vy[idx - nx_n]; n_cnt += 1.0
					if iz < nz_n - 1:
						n_sum_y += flex_lattice_y[idx + nx_n]; n_sum_vy += flex_lattice_vy[idx + nx_n]; n_cnt += 1.0
					if n_cnt > 0.0:
						f_y += K_SEAM * ((n_sum_y / n_cnt) - y_i) + C_SEAM * ((n_sum_vy / n_cnt) - vy_i)

					forces[idx] = f_y

			# Symplectic Euler integration + hard ground-floor collision stop
			for idx in range(n_nodes):
				var vy_new: float = clampf(flex_lattice_vy[idx] + forces[idx] * sub_dt, -26.0, 18.0)
				var y_new: float = flex_lattice_y[idx] + vy_new * sub_dt
				var floor_limit: float = raw_h[idx] - MAX_SINK
				if y_new < floor_limit:
					y_new = floor_limit
					if vy_new < 0.0:
						vy_new = 0.0
					flex_lattice_contact[idx] = 1
				flex_lattice_y[idx] = y_new
				flex_lattice_vy[idx] = vy_new

		crawler["ground_load"] = accum_load / float(n_nodes * substeps)

	var total_y: float = 0.0
	var total_vy: float = 0.0
	for i in range(n_nodes):
		total_y += flex_lattice_y[i]
		total_vy += flex_lattice_vy[i]

	crawler["y"] = total_y / float(n_nodes)
	crawler["vertical_vel"] = total_vy / float(n_nodes)

	# Overall macro pitch/roll summary (used for slope gravity & HUD telemetry)
	var h_front: float = (flex_lattice_y[nx_n] + flex_lattice_y[nx_n + cols]) * 0.5
	var h_back: float = (flex_lattice_y[(nz_n - 1) * nx_n] + flex_lattice_y[nz_n * nx_n - 1]) * 0.5
	var h_left: float = (flex_lattice_y[nx_n] + flex_lattice_y[(nz_n - 1) * nx_n]) * 0.5
	var h_right: float = (flex_lattice_y[nx_n + cols] + flex_lattice_y[nz_n * nx_n - 1]) * 0.5
	crawler["pitch"] = clampf(atan2(h_front - h_back, maxf(1.0, 2.0 * half_l)), -0.38, 0.38)
	crawler["roll"] = clampf(atan2(h_right - h_left, maxf(1.0, 2.0 * half_w)), -0.32, 0.32)

	# 3. Multi-Bogie Unsprung Gravity + Torsion-Bar Suspension + Hard Ground-Plane Collision!
	const BOGIE_GRAVITY: float = 28.0
	const MIN_STRUT: float = 4.6
	var nominal_strut: float = GameData.DECK_HEIGHT - 5.2 # 11.3m on flat ground
	var rest_strut: float = nominal_strut + 2.6 # 13.9m unloaded droop -> strong downward preload onto sand!
	var max_strut: float = nominal_strut + 7.2 # 18.5m full droop into deep dune troughs
	const K_BOGIE: float = 54.0
	const C_BOGIE: float = 12.5

	var fwd_x: float = -sy
	var fwd_z: float = -cy
	var spd: float = float(crawler.get("speed", 0.0))
	var y_rate: float = float(crawler.get("yaw_rate", 0.0))
	var grounded_count: int = 0
	var total_bogie_count: int = 0
	var b_substeps: int = 1 if snap else 3
	var b_dt: float = clampf(dt, 0.001, 0.05) / float(b_substeps)

	for row_info in track_rows:
		var track_lx: float = float(row_info["lx"])
		var mount_lx: float = float(row_info["mount_lx"])
		var side_track_spd: float = spd + y_rate * track_lx
		var list: Array[Dictionary] = row_info["bogies"]
		for b in list:
			total_bogie_count += 1
			var lz: float = float(b["lz"])
			var wx: float = cx + track_lx * cy + lz * sy
			var wz: float = cz - track_lx * sy + lz * cy
			var gy_c: float = TerrainMath.get_height(wx, wz)
			var gy_ahead: float = TerrainMath.get_height(wx + fwd_x * 2.2, wz + fwd_z * 2.2)
			var gy_behind: float = TerrainMath.get_height(wx - fwd_x * 2.2, wz - fwd_z * 2.2)
			# Dual road-wheel contact surface: never clips through sharp dune crests!
			var gy: float = maxf(gy_c, (gy_ahead + gy_behind) * 0.5)
			var slope_pitch: float = clampf(atan2(gy_ahead - gy_behind, 4.4), -0.48, 0.48)
			var mount_y: float = sample_flex_ground_y(mount_lx, lz) + nominal_strut

			b["ground_y"] = gy
			b["mount_y"] = mount_y

			if snap:
				var init_wy: float = clampf(gy, mount_y - max_strut, mount_y - MIN_STRUT)
				b["wheel_y"] = init_wy
				b["wheel_vy"] = 0.0
				b["pitch"] = slope_pitch
				b["pitch_vel"] = 0.0
				b["in_contact"] = init_wy <= gy + 0.06
				b["contact_force"] = 1.0 if bool(b["in_contact"]) else 0.0
				b["impact_dust"] = 0.0
			else:
				var wy: float = float(b["wheel_y"])
				var wvy: float = float(b["wheel_vy"])
				var bp: float = float(b["pitch"])
				var bpv: float = float(b["pitch_vel"])
				var touched: bool = false
				var c_force: float = 0.0
				var max_impact: float = 0.0

				for _bs in range(b_substeps):
					# Downward gravity + upper hull torsion-bar push-down force
					var target_droop_y: float = mount_y - rest_strut
					var f_torsion: float = K_BOGIE * (target_droop_y - wy) - C_BOGIE * wvy
					var f_tot: float = -BOGIE_GRAVITY + f_torsion
					wvy = clampf(wvy + f_tot * b_dt, -30.0, 24.0)
					wy += wvy * b_dt

					# Hard ground-plane collision (tank road-wheels physically collide with desert!)
					if wy <= gy:
						var imp: float = maxf(0.0, -wvy)
						max_impact = maxf(max_impact, imp)
						wy = gy
						wvy = maxf(0.0, wvy)
						touched = true
						c_force = maxf(c_force, clampf((BOGIE_GRAVITY + maxf(0.0, -f_torsion)) / BOGIE_GRAVITY + imp * 0.4, 0.25, 4.0))

					# Mechanical hydraulic bump-stop & droop-stop collisions
					if wy > mount_y - MIN_STRUT:
						wy = mount_y - MIN_STRUT
						wvy = minf(0.0, wvy)
					elif wy < mount_y - max_strut:
						wy = mount_y - max_strut
						wvy = maxf(0.0, wvy)

					# Bogie rocker rotational spring-damper conforming to collided terrain slope
					var target_pitch: float = slope_pitch if touched else float(crawler["pitch"]) * 0.65
					var p_acc: float = 65.0 * (target_pitch - bp) - 13.0 * bpv
					bpv += p_acc * b_dt
					bp = clampf(bp + bpv * b_dt, -0.50, 0.50)

				b["wheel_y"] = wy
				b["wheel_vy"] = wvy
				b["pitch"] = bp
				b["pitch_vel"] = bpv
				b["in_contact"] = touched
				b["contact_force"] = c_force
				if max_impact > 1.8:
					b["impact_dust"] = maxf(float(b.get("impact_dust", 0.0)), clampf(max_impact * 0.35, 0.4, 1.5))
				# Road wheels spin at true physical no-slip angular velocity (v / R, R = 1.55m) when gripping the desert!
				var spin_gain: float = 1.0 if touched else 0.45
				b["wheel_spin"] = float(b.get("wheel_spin", 0.0)) + (side_track_spd / 1.55) * dt * spin_gain

			if bool(b["in_contact"]):
				grounded_count += 1
			var strut_len: float = mount_y - float(b["wheel_y"])
			b["compression"] = clampf(1.0 - (strut_len - MIN_STRUT) / (max_strut - MIN_STRUT), 0.0, 1.0)

	crawler["grounded_bogies"] = grounded_count
	crawler["total_bogies"] = total_bogie_count

func sample_flex_ground_y(lx: float, lz: float) -> float:
	var nx_n: int = flex_lattice_x.size()
	var nz_n: int = flex_lattice_z.size()
	if nx_n < 2 or nz_n < 2:
		return float(crawler["y"])

	var cx: float = clampf(lx, flex_lattice_x[0], flex_lattice_x[nx_n - 1])
	var cz: float = clampf(lz, flex_lattice_z[0], flex_lattice_z[nz_n - 1])

	var ix: int = 0
	while ix < nx_n - 2 and cx > flex_lattice_x[ix + 1]:
		ix += 1
	var iz: int = 0
	while iz < nz_n - 2 and cz > flex_lattice_z[iz + 1]:
		iz += 1

	var tx: float = (cx - flex_lattice_x[ix]) / maxf(0.001, flex_lattice_x[ix + 1] - flex_lattice_x[ix])
	var tz: float = (cz - flex_lattice_z[iz]) / maxf(0.001, flex_lattice_z[iz + 1] - flex_lattice_z[iz])

	var h00: float = flex_lattice_y[iz * nx_n + ix]
	var h10: float = flex_lattice_y[iz * nx_n + ix + 1]
	var h01: float = flex_lattice_y[(iz + 1) * nx_n + ix]
	var h11: float = flex_lattice_y[(iz + 1) * nx_n + ix + 1]

	var top: float = lerpf(h00, h10, tx)
	var bot: float = lerpf(h01, h11, tx)
	return lerpf(top, bot, tz)

func get_bay_pose(col: int, row: int) -> Dictionary:
	var nx_n: int = flex_lattice_x.size()
	var iz: int = row + 1
	var x0: float = flex_lattice_x[col]
	var x1: float = flex_lattice_x[col + 1]
	var z0: float = flex_lattice_z[iz]
	var z1: float = flex_lattice_z[iz + 1]
	var h_fl: float = flex_lattice_y[iz * nx_n + col]
	var h_fr: float = flex_lattice_y[iz * nx_n + col + 1]
	var h_bl: float = flex_lattice_y[(iz + 1) * nx_n + col]
	var h_br: float = flex_lattice_y[(iz + 1) * nx_n + col + 1]

	var w: float = maxf(1.0, x1 - x0)
	var l: float = maxf(1.0, z1 - z0)
	var center_gnd_y: float = (h_fl + h_fr + h_bl + h_br) * 0.25
	var pitch: float = clampf(atan2(((h_fl + h_fr) - (h_bl + h_br)) * 0.5, l), -0.40, 0.40)
	var roll: float = clampf(atan2(((h_fr + h_br) - (h_fl + h_bl)) * 0.5, w), -0.35, 0.35)
	return {
		"cx": (x0 + x1) * 0.5,
		"cz": (z0 + z1) * 0.5,
		"w": w,
		"l": l,
		"ground_y": center_gnd_y,
		"deck_y": center_gnd_y + GameData.DECK_HEIGHT,
		"pitch": pitch,
		"roll": roll,
	}

func get_bow_pose() -> Dictionary:
	var half_w: float = GameData.get_deck_half_w(int(crawler["cols"]))
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var apron_hw: float = minf(half_w * 2.0, 44.0) * 0.5
	var z_front: float = -half_l - GameData.BOW_APRON
	var z_back: float = -half_l
	var h_fl: float = sample_flex_ground_y(-apron_hw, z_front)
	var h_fr: float = sample_flex_ground_y(apron_hw, z_front)
	var h_bl: float = sample_flex_ground_y(-apron_hw, z_back)
	var h_br: float = sample_flex_ground_y(apron_hw, z_back)
	var center_gnd_y: float = (h_fl + h_fr + h_bl + h_br) * 0.25
	var pitch: float = clampf(atan2(((h_fl + h_fr) - (h_bl + h_br)) * 0.5, GameData.BOW_APRON), -0.42, 0.42)
	var roll: float = clampf(atan2(((h_fr + h_br) - (h_fl + h_bl)) * 0.5, apron_hw * 2.0), -0.35, 0.35)
	return {
		"cx": 0.0,
		"cz": (z_front + z_back) * 0.5,
		"w": apron_hw * 2.0,
		"l": GameData.BOW_APRON,
		"ground_y": center_gnd_y,
		"deck_y": center_gnd_y + GameData.DECK_HEIGHT,
		"pitch": pitch,
		"roll": roll,
	}

func get_deck_world_pos(lx: float, extra_y: float, lz: float) -> Vector3:
	var cy: float = cos(float(crawler["yaw"]))
	var sy: float = sin(float(crawler["yaw"]))
	var wx: float = float(crawler["x"]) + lx * cy + lz * sy
	var wz: float = float(crawler["z"]) - lx * sy + lz * cy
	var wy: float = sample_flex_ground_y(lx, lz) + GameData.DECK_HEIGHT + extra_y
	return Vector3(wx, wy, wz)

func get_crawler_support_y(wx: float, wz: float, cur_y: float = 1e9) -> Dictionary:
	var loc: Vector3 = world_to_local(wx, float(crawler["y"]), wz)
	var half_w: float = GameData.get_deck_half_w(int(crawler["cols"]))
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var flex_g: float = sample_flex_ground_y(loc.x, loc.z)
	var deck_y: float = flex_g + GameData.DECK_HEIGHT
	var belly_y: float = flex_g + GameData.BELLY_FLOOR_Y
	var helm_z0: float = -half_l

	# 1. Enclosed Companionway Staircase (Rear Helm Door z=helm_z0+7.5 -> Belly Floor z=helm_z0+19.5)
	# Outer doghouse walls block top-deck outsiders, so anyone inside |x| <= 2.55, z in [7.2..19.6]
	# at or below top deck + 0.9m rides this continuous 12m stair ramp smoothly with ZERO gaps!
	if abs(loc.x) <= 2.55 and loc.z >= helm_z0 + 7.2 and loc.z <= helm_z0 + 19.6:
		var t_st: float = clampf((loc.z - (helm_z0 + 7.5)) / 12.0, 0.0, 1.0)
		var stair_y: float = lerpf(deck_y, belly_y, t_st)
		if cur_y <= deck_y + 1.0:
			return {
				"on_surface": true, "surface_y": stair_y, "is_ramp": true,
				"in_belly": t_st > 0.28, "in_interior": true,
			}

	# 2. Under-Deck Belly Engine Room Floor (seamless handoff at bottom of companionway stairs!)
	if cur_y < deck_y - 1.6:
		if abs(loc.x) <= 18.2 and loc.z >= helm_z0 + 18.5 and loc.z <= helm_z0 + 54.8:
			return {
				"on_surface": true, "surface_y": belly_y, "is_ramp": false,
				"in_belly": true, "in_interior": true,
			}

	# 3. Yellow Panoramic Split-Level Bow Helm (ZERO gaps from Rear Door z=helm_z0+7.6 all the way to Nose z=helm_z0-12.3!)
	if abs(loc.x) <= 8.1 and loc.z >= helm_z0 - 12.35 and loc.z <= helm_z0 + 7.6:
		# Side gallery catwalk wings (|x| > 4.15, z >= helm_z0 - 6.0) stay at deck_y; center aisle steps smoothly down -0.85m
		if loc.z >= helm_z0 - 2.6 or (abs(loc.x) > 4.15 and loc.z >= helm_z0 - 6.0):
			return {
				"on_surface": true, "surface_y": deck_y, "is_ramp": false,
				"in_belly": false, "in_interior": true,
			}
		var step_t: float = clampf((-(loc.z - (helm_z0 - 2.6))) / 2.0, 0.0, 1.0)
		var helm_y: float = deck_y - 0.85 * step_t
		return {
			"on_surface": true, "surface_y": helm_y,
			"is_ramp": step_t > 0.02 and step_t < 0.98,
			"in_belly": false, "in_interior": true,
		}

	# 4. Main Colossal 4-Acre Articulated Top Deck (continuous bilinear height across all bays & flex seams!)
	if abs(loc.x) <= half_w + 0.55 and loc.z >= -half_l - 0.65 and loc.z <= half_l + 0.55:
		return {
			"on_surface": true, "surface_y": deck_y, "is_ramp": false,
			"in_belly": false, "in_interior": false,
		}

	return {
		"on_surface": false, "surface_y": TerrainMath.get_height(wx, wz),
		"is_ramp": false, "in_belly": false, "in_interior": false,
	}

func get_tile_at_local(lx: float, lz: float) -> Vector2i:
	var cols: int = int(crawler["cols"])
	var rows: int = int(crawler["rows"])
	for r in range(rows):
		for c in range(cols):
			var tc: Vector2 = GameData.get_tile_center(c, r, cols, rows)
			if abs(lx - tc.x) <= GameData.PLOT_PAD_HALF and abs(lz - tc.y) <= GameData.PLOT_PAD_HALF:
				return Vector2i(c, r)
	return Vector2i(-1, -1)

func get_module_at(col: int, row: int) -> Dictionary:
	for mod in modules:
		if int(mod["col"]) == col and int(mod["row"]) == row:
			return mod
	return {}

func get_module_by_id(mid: String) -> Dictionary:
	for mod in modules:
		if mod["id"] == mid:
			return mod
	return {}

func count_completed_modules(mtype: String) -> int:
	var n: int = 0
	for mod in modules:
		if mod["type"] == mtype and is_module_operational(mod):
			n += 1
	return n

# ─── Resource & Capability Helpers ────────────────────────────────────────────

func recompute_crawler_caps() -> void:
	var ch: Dictionary = GameData.get_chassis(int(crawler["tier"]))
	crawler["cols"] = int(ch["cols"])
	crawler["rows"] = int(ch["rows"])
	var m_hull: float = float(ch["base_hull"])
	var m_fuel: float = float(ch["base_fuel"])
	var m_water: float = float(ch["base_water"])
	var m_scrap: float = float(ch["base_scrap"])
	var solar_panels: int = 0

	for mod in modules:
		if not bool(mod["completed"]):
			continue
		var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
		m_hull += float(def["hull_bonus"])
		m_fuel += float(def["fuel_bonus"])
		m_water += float(def["water_bonus"])
		m_scrap += float(def["scrap_bonus"])
		if mod["type"] == "solar":
			solar_panels += 1

	crawler["max_hull"] = m_hull
	crawler["max_fuel"] = m_fuel
	crawler["max_water_reserve"] = m_water
	crawler["max_scrap"] = m_scrap
	crawler["max_solar_charge"] = float(solar_panels) * 60.0
	if solar_panels > 0 and not bool(crawler["solar_unlocked"]):
		crawler["solar_unlocked"] = true
		crawler["solar_charge"] = minf(float(crawler["max_solar_charge"]), float(crawler["solar_charge"]) + 25.0)
	crawler["hull"] = minf(float(crawler["hull"]), m_hull)
	crawler["fuel"] = minf(float(crawler["fuel"]), m_fuel)
	crawler["water_reserve"] = minf(float(crawler["water_reserve"]), m_water)
	crawler["scrap"] = minf(float(crawler["scrap"]), m_scrap)
	crawler["solar_charge"] = minf(float(crawler["solar_charge"]), float(crawler["max_solar_charge"]))

	var armor_spec: Dictionary = GameData.ARMOR_SPECS[player["armor"]]
	player["max_health"] = 100.0 + float(armor_spec["hp_bonus"])
	player["health"] = minf(float(player["health"]), float(player["max_health"]))

func get_sunlight_factor() -> float:
	return maxf(0.0, sin(time_of_day * TAU)) * (1.0 - float(weather["intensity"]) * 0.72)

func has_active_fuel_power() -> bool:
	match String(crawler["fuel_mode"]):
		"gasoline":
			return float(crawler["fuel"]) > 0.1
		"biofuel":
			return bool(crawler["biofuel_unlocked"]) and float(crawler["biofuel"]) > 0.1
		"solar":
			var panels: int = count_completed_modules("solar")
			return panels > 0 and (get_sunlight_factor() > 0.12 or float(crawler["solar_charge"]) > 0.5)
		"fusion":
			return bool(crawler["fusion_unlocked"]) and float(crawler["fusion_charge"]) > 0.1
	return false

func is_burnable_fuel_mode() -> bool:
	var fm: String = String(crawler["fuel_mode"])
	return fm == "gasoline" or fm == "biofuel"

func is_engine_running() -> bool:
	if not has_active_fuel_power():
		return false
	if float(crawler["hull"]) <= 0.0 or are_both_engines_broken():
		return false
	var th: int = int(crawler["throttle"])
	var turn_in: float = abs(float(crawler["turn_input"]))
	var rud: float = abs(float(crawler.get("rudder", 0.0)))
	var spd: float = abs(float(crawler["speed"]))
	return th != 0 or turn_in > 0.01 or rud > 0.08 or spd > 0.35

func is_exhaust_smoke_active() -> bool:
	# Only plume smoke when burning gasoline/biofuel AND the engine is actively running!
	# Turned off completely for solar/fusion energy drives or when the engine is off/parked.
	return is_burnable_fuel_mode() and is_engine_running()

func get_exhaust_plume_strength() -> float:
	if not is_exhaust_smoke_active():
		return 0.0
	var th: int = abs(int(crawler["throttle"]))
	var base_s: float = 0.55
	if th >= 3:
		base_s = 1.45
	elif th == 2:
		base_s = 1.05
	elif th == 1:
		base_s = 0.78
	var tier_mult: float = 1.0 + float(maxi(0, int(crawler["tier"]) - 1)) * 0.16
	var turn_load: float = abs(float(crawler.get("rudder", 0.0))) * 0.22
	return (base_s + turn_load) * tier_mult

func get_crawler_visibility_signature() -> float:
	# Towering diesel/biofuel smoke columns act as a massive horizon beacon across the dunes!
	# Clean energy drives (Solar Electric / Relic Fusion) emit ZERO smoke -> stealth horizon advantage!
	if is_exhaust_smoke_active():
		var s: float = get_exhaust_plume_strength()
		return clampf(1.28 + s * 0.34, 1.32, 1.85)
	var fm: String = String(crawler["fuel_mode"])
	if fm == "solar" or fm == "fusion":
		return 0.62
	return 0.82

func get_max_throttle_for_mode() -> int:
	if float(crawler["hull"]) <= 0.0 or are_both_engines_broken():
		return 0
	match String(crawler["fuel_mode"]):
		"gasoline", "fusion":
			return 3
		"biofuel":
			return 2
		"solar":
			var panels: int = count_completed_modules("solar")
			if panels >= 2:
				return 2
			return 1 if panels == 1 else 0
	return 0

func get_carry_speed_multiplier() -> float:
	if worn_backpack.is_empty():
		return 1.05
	var w: float = GridInventory.get_container_weight(worn_backpack)
	var ratio: float = w / maxf(1.0, float(worn_backpack["max_kg"]))
	if ratio > 0.85:
		return 0.78
	elif ratio > 0.60:
		return 0.88
	return 1.0

func push_notification(text: String, kind: String = "info") -> void:
	notifications.push_front({"text": text, "kind": kind, "timer": 5.5})
	if notifications.size() > 6:
		notifications.resize(6)

func emit_event(evt_type: String, data: Dictionary = {}) -> void:
	var e := data.duplicate()
	e["type"] = evt_type
	frame_events.append(e)
	audio_event.emit(e)

func can_afford(cost: Dictionary) -> bool:
	for k in cost.keys():
		var need: float = float(cost[k])
		match k:
			"scrap": if float(crawler["scrap"]) < need: return false
			"timber": if float(crawler["timber"]) < need: return false
			"alloy": if float(crawler["alloy"]) < need: return false
			"cloth": if float(crawler["cloth"]) < need: return false
			"credits": if int(crawler["credits"]) < int(need): return false
			"relics": if int(crawler["relics"]) < int(need): return false
			"water": if float(crawler["water_reserve"]) < need: return false
	return true

func spend_cost(cost: Dictionary) -> void:
	for k in cost.keys():
		var need: float = float(cost[k])
		match k:
			"scrap": crawler["scrap"] = maxf(0.0, float(crawler["scrap"]) - need)
			"timber": crawler["timber"] = maxf(0.0, float(crawler["timber"]) - need)
			"alloy": crawler["alloy"] = maxf(0.0, float(crawler["alloy"]) - need)
			"cloth": crawler["cloth"] = maxf(0.0, float(crawler["cloth"]) - need)
			"credits": crawler["credits"] = maxi(0, int(crawler["credits"]) - int(need))
			"relics": crawler["relics"] = maxi(0, int(crawler["relics"]) - int(need))
			"water": crawler["water_reserve"] = maxf(0.0, float(crawler["water_reserve"]) - need)

# ─── Main Simulation Tick ─────────────────────────────────────────────────────

func step(dt: float, wants_sprint: bool = false, is_moving: bool = false) -> Dictionary:
	var safe_dt: float = minf(0.05, maxf(0.0, dt))
	var delta := {"crawler_dx": 0.0, "crawler_dy": 0.0, "crawler_dz": 0.0, "crawler_dyaw": 0.0}
	if mode == "title" or mode == "paused" or mode == "gameover":
		return delta

	total_time += safe_dt

	# Day / Night clock
	time_of_day += safe_dt / GameData.DAY_DURATION_SEC
	if time_of_day >= 1.0:
		time_of_day -= 1.0
		days_elapsed += 1
		push_notification("Dawn of Day %d in the Scorched Basin." % days_elapsed, "info")

	# Decay notifications & banners
	for i in range(notifications.size() - 1, -1, -1):
		notifications[i]["timer"] = float(notifications[i]["timer"]) - safe_dt
		if float(notifications[i]["timer"]) <= 0.0:
			notifications.remove_at(i)
	if not banner_alert.is_empty():
		banner_alert["timer"] = float(banner_alert["timer"]) - safe_dt
		if float(banner_alert["timer"]) <= 0.0:
			banner_alert = {}

	player["damage_flash"] = maxf(0.0, float(player["damage_flash"]) - safe_dt)
	player["hit_flash"] = maxf(0.0, float(player["hit_flash"]) - safe_dt)
	player["fire_cd"] = maxf(0.0, float(player["fire_cd"]) - safe_dt)
	crawler["horn_timer"] = maxf(0.0, float(crawler["horn_timer"]) - safe_dt)
	crawler["shake_trauma"] = maxf(0.0, float(crawler.get("shake_trauma", 0.0)) - safe_dt * 1.65)

	# Weapon reload timer
	if float(player["reload_timer"]) > 0.0:
		player["reload_timer"] = maxf(0.0, float(player["reload_timer"]) - safe_dt)
		if float(player["reload_timer"]) == 0.0:
			var wspec: Dictionary = GameData.WEAPON_SPECS[player["weapon"]]
			var need: int = int(wspec["mag_size"]) - int(player["mag_ammo"])
			var take: int = mini(need, int(player["ammo"]))
			player["mag_ammo"] = int(player["mag_ammo"]) + take
			player["ammo"] = int(player["ammo"]) - take
			emit_event("ui_sound", {"kind": "hit"})

	# 1. Update Weather & Physical Wind Shelter
	_update_weather(safe_dt)
	var sh: Dictionary = CollisionMath.check_wind_shelter(
		float(player["x"]), float(player["y"]), float(player["z"]),
		bool(player["on_crawler"]), float(weather["wind_angle"]),
		crawler, modules, pois, world_colliders
	)
	player["sheltered"] = bool(sh["sheltered"])
	player["shelter_source"] = String(sh["source"])

	# 2. Update Crawler movement, fuel, underbelly boulder impacts & passive modules
	delta = _update_crawler(safe_dt)

	# 3. Update active timed scaffolding construction, Belly Engine Room repairs & Deck Node repairs
	_update_construction(safe_dt)
	_update_engine_room(safe_dt)
	_update_module_repairs(safe_dt)

	# 4. Update deployed backpacks riding the moving flexing Crawler deck
	for dp in deployed_backpacks:
		if bool(dp["on_crawler"]):
			var wp: Vector3 = get_deck_world_pos(float(dp["local_x"]), 0.0, float(dp["local_z"]))
			dp["x"] = wp.x
			dp["y"] = wp.y
			dp["z"] = wp.z
			dp["yaw"] = float(crawler["yaw"]) + float(dp["local_yaw"])

	# 5. Update Survival (Stamina hysteresis, Hydration, Nutrition, Health, Storm damage)
	_update_survival(safe_dt, wants_sprint, is_moving)

	# 6. Update Node respawns & POI discovery
	_update_world_nodes_and_pois(safe_dt)

	# 7. Update Autonomous Deck Cannons, Combat AI & Projectiles
	_update_auto_cannons(safe_dt)
	_update_enemies(safe_dt)
	_update_projectiles(safe_dt)

	# 8. Sync quest progress
	_sync_quests()

	# 9. Check Crawler Crippled State (Crawler chassis CANNOT be permanently destroyed!) & Player Game Over
	if float(crawler["hull"]) <= 0.0:
		crawler["hull"] = 0.0
		crawler["throttle"] = 0
		if not bool(crawler.get("crippled", false)):
			crawler["crippled"] = true
			push_notification("CRAWLER HULL AT 0 HP — IMMOBILIZED! Frame intact: weld hull [T] or repair Belly Keel Bulkheads to restore drive!", "danger")
			banner_alert = {
				"title": "CRAWLER CRIPPLED (0 HULL)",
				"subtitle": "Chassis cannot be lost — weld hull plating [T] or repair Belly Keel Bulkheads to get rolling again.",
				"color": Color(1.0, 0.36, 0.18),
				"timer": 5.5,
			}
			emit_event("ui_sound", {"kind": "warn"})
	elif bool(crawler.get("crippled", false)):
		crawler["crippled"] = false
		push_notification("Crawler hull restored above 0 HP — main drive back online!", "good")

	if float(player["health"]) <= 0.0:
		player["health"] = 0.0
		mode = "gameover"
		game_over_reason = "Succumbed to the Scorched Basin."
		emit_event("ui_sound", {"kind": "warn"})

	return delta

func _update_weather(dt: float) -> void:
	var phase: String = weather["phase"]
	weather["timer"] = float(weather["timer"]) - dt
	match phase:
		"clear":
			weather["intensity"] = maxf(0.0, float(weather["intensity"]) - 0.25 * dt)
			if float(weather["timer"]) <= 0.0:
				weather["phase"] = "warning"
				weather["timer"] = 28.0
				weather["wind_angle"] = randf() * TAU
				push_notification("HABOOB WARNING: Wall of sand approaching! Take shelter leeward or indoors.", "warn")
				emit_event("ui_sound", {"kind": "warn"})
		"warning":
			var prog: float = clampf(1.0 - float(weather["timer"]) / 28.0, 0.0, 1.0)
			weather["intensity"] = lerpf(0.0, 0.45, prog)
			if float(weather["timer"]) <= 0.0:
				weather["phase"] = "storm"
				weather["timer"] = 42.0
				push_notification("HABOOB SANDSTORM HIT! Hide behind rocks, walls, or inside Crew Quarters!", "danger")
				emit_event("ui_sound", {"kind": "warn"})
		"storm":
			weather["intensity"] = minf(1.0, float(weather["intensity"]) + 0.35 * dt)
			if float(weather["timer"]) <= 0.0:
				weather["phase"] = "clearing"
				weather["timer"] = 18.0
				weather["storm_count"] = int(weather["storm_count"]) + 1
				stats["storms_survived"] = int(stats["storms_survived"]) + 1
				push_notification("The Haboob is breaking. Skies clearing.", "good")
		"clearing":
			var prog: float = clampf(float(weather["timer"]) / 18.0, 0.0, 1.0)
			weather["intensity"] = prog
			if float(weather["timer"]) <= 0.0:
				weather["phase"] = "clear"
				weather["timer"] = 165.0
				weather["intensity"] = 0.0

func _update_crawler(dt: float) -> Dictionary:
	var prev_x: float = float(crawler["x"])
	var prev_y: float = float(crawler["y"])
	var prev_z: float = float(crawler["z"])
	var prev_yaw: float = float(crawler["yaw"])

	var ch: Dictionary = GameData.get_chassis(int(crawler["tier"]))
	var sunlight: float = get_sunlight_factor()
	var solar_panels: int = count_completed_modules("solar")

	# Continuous solar recharge (clean energy drives offer high efficiency & zero smoke!)
	if solar_panels > 0:
		var live_solar: float = float(solar_panels) * 3.0 * sunlight
		crawler["solar_charge"] = minf(float(crawler["max_solar_charge"]), float(crawler["solar_charge"]) + live_solar * dt)

	# Passive module outputs (only operational, non-broken nodes!)
	var condensers: int = count_completed_modules("condenser")
	if condensers > 0:
		var w_mult: float = 2.0 if weather["phase"] == "storm" else 1.0
		crawler["water_reserve"] = minf(float(crawler["max_water_reserve"]), float(crawler["water_reserve"]) + float(condensers) * (12.0 / 60.0) * w_mult * dt)

	var refineries: int = count_completed_modules("refinery")
	if refineries > 0:
		crawler["fuel"] = minf(float(crawler["max_fuel"]), float(crawler["fuel"]) + float(refineries) * (2.5 / 60.0) * dt)

	var smithies: int = count_completed_modules("smithy")
	if smithies > 0 and float(crawler["hull"]) < float(crawler["max_hull"]):
		crawler["hull"] = minf(float(crawler["max_hull"]), float(crawler["hull"]) + float(smithies) * (18.0 / 60.0) * dt)

	# Clamp throttle to active fuel mode & crippled/engine capability (0 Hull or 2x Broken V16 Engines immobilizes drive!)
	var drive_locked: bool = (float(crawler["hull"]) <= 0.0) or are_both_engines_broken()
	var max_th: int = get_max_throttle_for_mode()
	if drive_locked:
		crawler["throttle"] = 0
	elif int(crawler["throttle"]) > max_th:
		crawler["throttle"] = max_th

	var powered: bool = has_active_fuel_power() and (not drive_locked)
	var th: int = int(crawler["throttle"])
	var th_spec: Dictionary = GameData.THROTTLE_SPECS[th]

	if th != 0 and powered:
		var base_burn: float = float(th_spec["fuel_per_sec"]) * dt
		match String(crawler["fuel_mode"]):
			"gasoline":
				crawler["fuel"] = maxf(0.0, float(crawler["fuel"]) - base_burn)
				if float(crawler["fuel"]) <= 0.01:
					if solar_panels > 0 and (sunlight > 0.12 or float(crawler["solar_charge"]) > 1.0):
						crawler["fuel_mode"] = "solar"
						crawler["throttle"] = mini(th, get_max_throttle_for_mode())
						push_notification("Gasoline dry — auto-switched to Solar Electric Drive!", "warn")
					else:
						crawler["throttle"] = 0
						push_notification("Gasoline exhausted! Refine fuel or switch drive [V].", "danger")
			"biofuel":
				crawler["biofuel"] = maxf(0.0, float(crawler["biofuel"]) - base_burn * 1.15)
				if float(crawler["biofuel"]) <= 0.01:
					crawler["throttle"] = 0
					push_notification("Bio-Fuel tank empty!", "warn")
			"solar":
				var live_solar: float = float(solar_panels) * 3.0 * sunlight
				var needed: float = 0.90 if abs(th) == 1 else 2.05
				var net_drain: float = maxf(0.0, needed - live_solar) * dt
				crawler["solar_charge"] = maxf(0.0, float(crawler["solar_charge"]) - net_drain)
				if live_solar < needed * 0.45 and float(crawler["solar_charge"]) <= 0.05:
					crawler["throttle"] = 0
					push_notification("Solar capacitor depleted (low sun). Waiting for dawn or switch drive [V].", "warn")
			"fusion":
				crawler["fusion_charge"] = maxf(0.0, float(crawler["fusion_charge"]) - base_burn * 0.16)
				if float(crawler["fusion_charge"]) <= 0.01:
					crawler["throttle"] = 0
					push_notification("Fusion Core spent! Insert a Relic in Engine Bay [TAB].", "warn")
	elif th != 0 and not powered:
		crawler["throttle"] = 0

	var prev_spd: float = float(crawler["speed"])
	var storm_mult: float = 0.82 if weather["phase"] == "storm" else 1.0
	var active_th: int = int(crawler["throttle"])
	var active_th_spec: Dictionary = GameData.THROTTLE_SPECS[active_th]

	# Two-tier Engine Room penalties: damaged (>0 HP) hurts output; broken (0 HP) cripples it!
	var engine_spd_mult: float = 1.0
	var gearbox_mult: float = 1.0
	for st in engine_stations:
		if bool(st.get("broken", false)):
			if st["kind"] == "engine":
				engine_spd_mult -= 0.48
			elif st["kind"] == "gearbox":
				gearbox_mult *= 0.35
		elif bool(st["damaged"]):
			if st["kind"] == "engine":
				engine_spd_mult -= 0.22
			elif st["kind"] == "gearbox":
				gearbox_mult *= 0.68
	engine_spd_mult = 0.0 if drive_locked else maxf(0.18, engine_spd_mult)
	var target_speed: float = float(active_th_spec["speed"]) * float(ch["speed_bonus"]) * storm_mult * engine_spd_mult

	# Ground-contact traction & gravitational slope resistance (climbing slows heavy iron, descents add momentum)
	var total_b: float = maxf(1.0, float(crawler.get("total_bogies", 20)))
	var grounded_b: float = float(crawler.get("grounded_bogies", int(total_b)))
	var traction: float = clampf(grounded_b / total_b, 0.20, 1.0) * gearbox_mult
	var slope_sin: float = sin(float(crawler["pitch"])) # >0 when bow higher than stern (climbing uphill)

	var new_spd: float = prev_spd
	if active_th != 0:
		# Track drive pushes toward target_speed modulated by ground traction + gravity slope pull
		var drive_accel: float = (target_speed - prev_spd) * (1.45 * traction)
		var slope_grav: float = -4.8 * slope_sin
		new_spd = clampf(prev_spd + (drive_accel + slope_grav) * dt, -8.5, 22.0)
	else:
		# Heavy mechanical track brakes clamp the parked Crawler cleanly to rest on slopes
		var brake_rate: float = 2.6 * maxf(0.35, traction)
		new_spd = lerpf(prev_spd, 0.0, minf(1.0, dt * brake_rate))
		if abs(new_spd) < 0.06:
			new_spd = 0.0

	crawler["speed"] = new_spd
	crawler["accel"] = (new_spd - prev_spd) / maxf(0.001, dt)

	# Heavy Ship-Like Momentum Steering (Scaled by Crawler Size / Chassis Tier — NO pinpoint fast spin!)
	# - Hydraulic rudder slews gradually toward turn_input & centers smoothly on release
	# - Turning is full authority while underway (carving wide ocean-liner arcs), heavily damped (0.32x) when stopped
	# - Rotational inertia ramps angular velocity up slowly and coasts gently out of turns
	var turn_in: float = clampf(float(crawler["turn_input"]), -1.0, 1.0)
	var max_turn_rate: float = float(ch.get("max_turn_rate", 0.088))
	var turn_accel: float = float(ch.get("turn_accel", 0.036))
	var rudder_slew: float = float(ch.get("rudder_slew", 0.44))
	var prev_rudder: float = float(crawler.get("rudder", 0.0))
	var prev_yaw_rate: float = float(crawler.get("yaw_rate", 0.0))

	var target_rudder: float = turn_in if powered else 0.0
	var slew_rate: float = rudder_slew if abs(target_rudder) >= abs(prev_rudder) else (rudder_slew * 0.85)
	var rudder: float = move_toward(prev_rudder, target_rudder, slew_rate * dt)
	crawler["rudder"] = rudder

	# Ship-like underway turn authority: wide sweeping turns while cruising, very sluggish heavy creep if stationary
	var speed_ratio: float = clampf(abs(new_spd) / 3.2, 0.0, 1.0)
	var underway_mult: float = lerpf(0.32, 1.0, speed_ratio)
	var target_yaw_rate: float = 0.0
	if powered and abs(rudder) > 0.002:
		target_yaw_rate = rudder * max_turn_rate * underway_mult * (0.45 + 0.55 * traction)
	var inertia_rate: float = turn_accel * (1.28 if abs(target_yaw_rate) < abs(prev_yaw_rate) else 1.0)
	var yaw_rate: float = move_toward(prev_yaw_rate, target_yaw_rate, inertia_rate * dt)
	if abs(yaw_rate) < 0.0005 and abs(target_yaw_rate) < 0.0005:
		yaw_rate = 0.0

	if abs(yaw_rate) > 0.0005:
		crawler["yaw"] = float(crawler["yaw"]) + yaw_rate * dt
		if active_th == 0 and powered:
			var steer_load: float = clampf(abs(rudder), 0.2, 1.0)
			if crawler["fuel_mode"] == "gasoline":
				crawler["fuel"] = maxf(0.0, float(crawler["fuel"]) - 0.14 * steer_load * dt)
			elif crawler["fuel_mode"] == "biofuel":
				crawler["biofuel"] = maxf(0.0, float(crawler["biofuel"]) - 0.16 * steer_load * dt)
	crawler["yaw_rate"] = yaw_rate

	# Animate retractable Front Boarding Ladders smoothly up/down
	for ld in ladders:
		var target_anim: float = 0.0 if bool(ld["retracted"]) else 1.0
		var cur_anim: float = float(ld["deploy_anim"])
		if abs(cur_anim - target_anim) > 0.001:
			ld["deploy_anim"] = move_toward(cur_anim, target_anim, dt * 1.6)

	# Forward motion (-Z in local space -> (-sin(yaw), -cos(yaw)) in world XZ)
	var spd: float = float(crawler["speed"])
	var yaw: float = float(crawler["yaw"])
	var nx: float = prev_x - sin(yaw) * spd * dt
	var nz: float = prev_z - cos(yaw) * spd * dt

	# Clamp Crawler inside basin & resolve big static mesas/structures
	var r_dist: float = sqrt(nx * nx + nz * nz)
	var max_r: float = GameData.WORLD_RADIUS - 220.0
	if r_dist > max_r:
		nx = (nx / r_dist) * max_r
		nz = (nz / r_dist) * max_r

	var half_w: float = GameData.get_deck_half_w(int(crawler["cols"]))
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var crawler_rad: float = maxf(half_w, half_l) * 0.72
	for mesa in TerrainMath.SCENIC_MESAS:
		var pushed: Vector2 = CollisionMath.push_circle_out_of_circle(nx, nz, crawler_rad, float(mesa["x"]), float(mesa["z"]), float(mesa["radius"]) * 0.88)
		nx = pushed.x
		nz = pushed.y

	crawler["x"] = nx
	crawler["z"] = nz

	# Differential caterpillar tread belt travel across all 4 evenly spaced track rows (true turn-radius kinematics!)
	for row_info in track_rows:
		var row_lx: float = float(row_info["lx"])
		var row_spd: float = spd + yaw_rate * row_lx
		var t_key: String = String(row_info["travel_key"])
		var s_key: String = String(row_info["scroll_key"])
		crawler[t_key] = float(crawler.get(t_key, 0.0)) + row_spd * dt
		crawler[s_key] = float(crawler.get(s_key, 0.0)) + row_spd * dt * 0.25
	crawler["tread_scroll"] = (float(crawler.get("tread_scroll_left", 0.0)) + float(crawler.get("tread_scroll_right", 0.0))) * 0.5
	crawler["distance_traveled"] = float(crawler["distance_traveled"]) + abs(spd) * dt

	# Articulated terrain-conforming bay lattice & multi-bogie gravity/collision track suspension
	update_articulated_suspension(dt, false)

	# Large Desert Rock Underbelly Collision Check (6.0m balanced clearance!)
	_check_underbelly_rock_collisions(dt, half_w, half_l)

	# Storm hull & deck-node abrasion (mitigated by operational Bulwark Walls)
	if weather["phase"] == "storm":
		var walls: int = count_completed_modules("wall")
		var wall_mult: float = maxf(0.15, 1.0 - float(walls) * 0.25)
		crawler["hull"] = maxf(0.0, float(crawler["hull"]) - 1.35 * float(weather["intensity"]) * wall_mult * dt)
		for mod in modules:
			if is_module_operational(mod):
				var mod_wear: float = (0.35 if mod["type"] == "wall" else 0.65 * wall_mult) * float(weather["intensity"]) * dt
				apply_damage_to_module(mod, mod_wear, "Haboob Storm")

	return {
		"crawler_dx": float(crawler["x"]) - prev_x,
		"crawler_dy": float(crawler["y"]) - prev_y,
		"crawler_dz": float(crawler["z"]) - prev_z,
		"crawler_dyaw": float(crawler["yaw"]) - prev_yaw,
	}

func _check_underbelly_rock_collisions(dt: float, half_w: float, half_l: float) -> void:
	for k in _rock_hit_cooldowns.keys().duplicate():
		_rock_hit_cooldowns[k] = float(_rock_hit_cooldowns[k]) - dt
		if float(_rock_hit_cooldowns[k]) <= 0.0:
			_rock_hit_cooldowns.erase(k)

	var spd: float = abs(float(crawler["speed"]))
	if spd < 0.25:
		return
	var cx: float = float(crawler["x"])
	var cz: float = float(crawler["z"])
	var broad_r: float = sqrt(half_w * half_w + half_l * half_l) + 14.0

	for prop in scenic_props:
		if String(prop["kind"]) != "rock":
			continue
		var pid: int = int(prop["id"])
		if _rock_hit_cooldowns.has(pid):
			continue
		var rx: float = float(prop["x"])
		var rz: float = float(prop["z"])
		var dx: float = rx - cx
		var dz: float = rz - cz
		if dx * dx + dz * dz > broad_r * broad_r:
			continue
		var loc: Vector3 = world_to_local(rx, float(prop["y"]), rz)
		var r_rad: float = float(prop["radius"])
		# Check if boulder sits beneath the Crawler's belly footprint
		if abs(loc.x) <= half_w + r_rad * 0.45 and loc.z >= -half_l - 8.0 and loc.z <= half_l + r_rad * 0.45:
			var rock_top_y: float = float(prop["y"]) + r_rad * 1.15
			var belly_keel_y: float = sample_flex_ground_y(loc.x, loc.z) + GameData.BELLY_KEEL_Y
			var penetration: float = rock_top_y - belly_keel_y
			if penetration > 0.15:
				# LARGE BOULDER SCRAPED / CRUNCHED THE UNDERBELLY KEEL!
				_rock_hit_cooldowns[pid] = 3.2
				crawler["underbelly_scrapes"] = int(crawler.get("underbelly_scrapes", 0)) + 1
				var dmg: float = clampf((14.0 + penetration * 9.5) * clampf(spd / 2.2, 0.65, 2.2), 14.0, 62.0)
				crawler["hull"] = maxf(0.0, float(crawler["hull"]) - dmg)
				crawler["speed"] = float(crawler["speed"]) * 0.48
				crawler["shake_trauma"] = minf(1.0, float(crawler.get("shake_trauma", 0.0)) + 0.72)
				# Upward physical shock jolt through the flexing chassis lattice!
				for i in range(flex_lattice_vy.size()):
					flex_lattice_vy[i] += randf_range(2.2, 4.6)
				var hit_pos := Vector3(rx, belly_keel_y, rz)
				emit_event("explosion", {"pos": hit_pos, "scale": 0.85})
				emit_event("debris_burst", {"pos": hit_pos, "count": 8, "force": 11.0, "kind": "rock"})
				emit_event("ui_sound", {"kind": "warn"})
				damage_random_engine_station(dmg * 1.35, true, "Underbelly Boulder Impact")
				push_notification("UNDERBELLY IMPACT! Struck desert boulder (-%.0f Hull)! Steer clear using Lower Helm View [C]!" % dmg, "danger")

func _update_engine_room(dt: float) -> void:
	# Ongoing Sea-of-Thieves damage penalties & unchecked fire/breach decay toward 0 HP (broken)!
	for st in engine_stations:
		if not bool(st["damaged"]) and not bool(st.get("broken", false)):
			continue
		var is_brk: bool = bool(st.get("broken", false))
		if bool(st["breach"]):
			crawler["hull"] = maxf(0.0, float(crawler["hull"]) - (1.80 if is_brk else 0.75) * dt)
		if st["kind"] == "manifold" and bool(st["fire"]):
			var drain: float = (0.90 if is_brk else 0.35) * dt
			if String(crawler["fuel_mode"]) == "gasoline":
				crawler["fuel"] = maxf(0.0, float(crawler["fuel"]) - drain)
			elif String(crawler["fuel_mode"]) == "biofuel":
				crawler["biofuel"] = maxf(0.0, float(crawler["biofuel"]) - drain)
		# If a fire/breach fault is ignored (not currently being wrenched), HP degrades toward 0 HP -> Major Overhaul!
		if (not is_brk) and (bool(st["fire"]) or bool(st["breach"])) and active_repair_station_id != String(st["id"]):
			damage_engine_station(st, 1.6 * dt, "Unchecked Fault")

	# Active hands-on player wrenching (>0 HP, free & fast) OR Major Overhaul (0 HP, parts committed + longer time)
	if active_repair_station_id == "":
		return
	var st: Dictionary = get_engine_station_by_id(active_repair_station_id)
	if st.is_empty() or (not bool(st["damaged"]) and not bool(st.get("broken", false))) or mode != "foot" or not bool(player["on_crawler"]):
		active_repair_station_id = ""
		return
	var p_loc: Vector3 = world_to_local(float(player["x"]), float(player["y"]), float(player["z"]))
	if Vector2(p_loc.x - float(st["lx"]), p_loc.z - float(st["lz"])).length() > 7.5:
		active_repair_station_id = ""
		push_notification("Stepped away from %s — repair progress saved." % String(st["name"]), "info")
		return

	var r_dur: float = maxf(0.5, float(st["repair_time"]))
	st["repair_progress"] = minf(r_dur, float(st["repair_progress"]) + dt)
	_repair_tick_timer -= dt
	if _repair_tick_timer <= 0.0:
		_repair_tick_timer = 0.42
		var wp: Vector3 = local_to_world(float(st["lx"]), float(st["ly"]) + 1.8, float(st["lz"]))
		emit_event("weld_spark", {"pos": wp})
		emit_event("construct_tick", {})

	if float(st["repair_progress"]) >= r_dur:
		var was_broken: bool = bool(st.get("broken", false))
		st["damaged"] = false
		st["broken"] = false
		st["parts_committed"] = false
		st["fire"] = false
		st["breach"] = false
		st["hp"] = float(st["max_hp"])
		st["repair_progress"] = 0.0
		st["repair_time"] = float(st.get("wrench_time", 2.4))
		active_repair_station_id = ""
		stats["engine_repairs"] = int(stats.get("engine_repairs", 0)) + 1
		if was_broken:
			stats["major_overhauls"] = int(stats.get("major_overhauls", 0)) + 1
		if st["kind"] == "keel":
			var hull_gain: float = 55.0 if was_broken else 42.0
			crawler["hull"] = minf(float(crawler["max_hull"]), float(crawler["hull"]) + hull_gain)
			push_notification("%s %s (+%.0f Hull Integrity)!" % ["OVERHAULED" if was_broken else "WRENCH-SEALED", String(st["name"]), hull_gain], "good")
		else:
			push_notification("%s %s — back to 100%% output!" % ["OVERHAULED" if was_broken else "WRENCH-REPAIRED", String(st["name"])], "good")
		emit_event("ui_sound", {"kind": "build"})

func _update_module_repairs(dt: float) -> void:
	# Active hands-on player two-tier repair on a completed Deck Building Node!
	if active_repair_module_id == "":
		return
	var mod: Dictionary = get_module_by_id(active_repair_module_id)
	if mod.is_empty() or not is_module_damaged(mod) or mode != "foot" or not bool(player["on_crawler"]):
		active_repair_module_id = ""
		return
	var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), int(crawler["cols"]), int(crawler["rows"]))
	var p_loc: Vector3 = world_to_local(float(player["x"]), float(player["y"]), float(player["z"]))
	if Vector2(p_loc.x, p_loc.z).distance_to(tc) > 22.5:
		active_repair_module_id = ""
		var def_a: Dictionary = GameData.MODULE_DEFS[mod["type"]]
		push_notification("Stepped away from %s — repair progress saved." % String(def_a["name"]), "info")
		return

	var r_dur: float = maxf(0.5, float(mod.get("repair_time", get_module_repair_time(mod))))
	mod["repair_progress"] = minf(r_dur, float(mod.get("repair_progress", 0.0)) + dt)
	_repair_tick_timer -= dt
	if _repair_tick_timer <= 0.0:
		_repair_tick_timer = 0.42
		var wp: Vector3 = get_deck_world_pos(tc.x, 2.4, tc.y)
		emit_event("weld_spark", {"pos": wp})
		emit_event("construct_tick", {})

	if float(mod["repair_progress"]) >= r_dur:
		var was_broken: bool = bool(mod.get("broken", false))
		var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
		mod["hp"] = float(mod["max_hp"])
		mod["broken"] = false
		mod["parts_committed"] = false
		mod["repair_progress"] = 0.0
		mod["repair_time"] = 2.4
		active_repair_module_id = ""
		stats["module_repairs"] = int(stats.get("module_repairs", 0)) + 1
		if was_broken:
			stats["major_overhauls"] = int(stats.get("major_overhauls", 0)) + 1
		push_notification("%s %s — back ONLINE at 100%% HP!" % ["OVERHAULED" if was_broken else "WRENCH-REPAIRED", String(def["name"])], "good")
		emit_event("ui_sound", {"kind": "build"})


func _update_construction(dt: float) -> void:
	if active_build_module_id == "":
		return
	var mod: Dictionary = get_module_by_id(active_build_module_id)
	if mod.is_empty() or bool(mod["completed"]) or mode != "foot" or not bool(player["on_crawler"]):
		active_build_module_id = ""
		return
	var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), int(crawler["cols"]), int(crawler["rows"]))
	var p_loc: Vector3 = world_to_local(float(player["x"]), float(player["y"]), float(player["z"]))
	if Vector2(p_loc.x, p_loc.z).distance_to(tc) > 17.5:
		active_build_module_id = ""
		push_notification("Stepped away — construction progress saved.", "info")
		return

	mod["build_progress"] = minf(float(mod["build_duration"]), float(mod["build_progress"]) + dt)
	var ratio: float = float(mod["build_progress"]) / maxf(1.0, float(mod["build_duration"]))
	mod["hp"] = lerpf(float(mod["max_hp"]) * 0.25, float(mod["max_hp"]), ratio)

	_construct_tick_timer -= dt
	if _construct_tick_timer <= 0.0:
		_construct_tick_timer = 0.65
		var wp: Vector3 = local_to_world(tc.x, GameData.DECK_HEIGHT + 2.5, tc.y)
		emit_event("weld_spark", {"pos": wp})
		emit_event("construct_tick", {})

	if float(mod["build_progress"]) >= float(mod["build_duration"]):
		mod["completed"] = true
		mod["hp"] = float(mod["max_hp"])
		active_build_module_id = ""
		stats["buildings_completed"] = int(stats["buildings_completed"]) + 1
		recompute_crawler_caps()
		var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
		push_notification("%s construction COMPLETE!" % String(def["name"]), "good")
		banner_alert = {
			"title": "%s ONLINE" % String(def["name"]).to_upper(),
			"subtitle": String(def["summary"]),
			"color": Color(0.32, 0.92, 0.54),
			"timer": 4.2,
		}
		emit_event("victory_fanfare", {})
		emit_event("modules_changed", {})

func _update_survival(dt: float, wants_sprint: bool, is_moving: bool) -> void:
	# Stamina exhaustion hysteresis (0 -> exhausted until >= 25)
	var can_sprint: bool = wants_sprint and is_moving and not bool(player["sprint_exhausted"]) and float(player["stamina"]) > 0.0
	player["is_sprinting"] = can_sprint
	var house_count: int = count_completed_modules("house")

	if can_sprint:
		player["stamina"] = maxf(0.0, float(player["stamina"]) - 20.0 * dt)
		if float(player["stamina"]) <= 0.01:
			player["stamina"] = 0.0
			player["sprint_exhausted"] = true
			player["is_sprinting"] = false
	else:
		var base_regen: float = 18.0 if (float(player["hydration"]) > 20.0 and float(player["nutrition"]) > 15.0) else 8.0
		if float(player["rested_timer"]) > 0.0:
			base_regen *= 1.45
		if bool(player["on_crawler"]) and house_count > 0:
			base_regen *= 1.20
		player["stamina"] = minf(100.0, float(player["stamina"]) + base_regen * dt)
		if bool(player["sprint_exhausted"]) and float(player["stamina"]) >= 25.0:
			player["sprint_exhausted"] = false

	var rested_mult: float = 0.65 if float(player["rested_timer"]) > 0.0 else 1.0
	if float(player["rested_timer"]) > 0.0:
		player["rested_timer"] = maxf(0.0, float(player["rested_timer"]) - dt)

	# Hydration
	var hyd_drain: float = 0.22 if bool(player["on_crawler"]) else 0.40
	if bool(player["is_sprinting"]):
		hyd_drain += 0.42
	if weather["phase"] == "storm" and not bool(player["sheltered"]):
		hyd_drain += 0.32
	player["hydration"] = maxf(0.0, float(player["hydration"]) - hyd_drain * rested_mult * dt)

	# Nutrition / Food
	var food_drain: float = 0.14 if bool(player["on_crawler"]) else 0.25
	if bool(player["is_sprinting"]):
		food_drain += 0.26
	player["nutrition"] = maxf(0.0, float(player["nutrition"]) - food_drain * rested_mult * dt)

	# Dehydration / Starvation damage
	if float(player["hydration"]) <= 0.1:
		player["health"] = maxf(0.0, float(player["health"]) - 2.4 * dt)
	if float(player["nutrition"]) <= 0.1:
		player["health"] = maxf(0.0, float(player["health"]) - 1.7 * dt)

	# Passive healing
	if float(player["rested_timer"]) > 0.0:
		player["health"] = minf(float(player["max_health"]), float(player["health"]) + 1.6 * dt)
	elif bool(player["on_crawler"]) and house_count > 0:
		player["health"] = minf(float(player["max_health"]), float(player["health"]) + 0.55 * float(house_count) * dt)

	# Physical Sandstorm exposure damage (0 when sheltered!)
	if weather["phase"] == "storm" and not bool(player["sheltered"]):
		var armor_spec: Dictionary = GameData.ARMOR_SPECS[player["armor"]]
		var on_rig_mult: float = 0.5 if bool(player["on_crawler"]) else 1.0
		var storm_dmg: float = 2.8 * float(weather["intensity"]) * on_rig_mult * (1.0 - float(armor_spec["storm_resist"])) * dt
		if storm_dmg > 0.0:
			player["health"] = maxf(0.0, float(player["health"]) - storm_dmg)
			player["damage_flash"] = maxf(float(player["damage_flash"]), 0.22)

func _update_world_nodes_and_pois(dt: float) -> void:
	for n in nodes:
		if bool(n["harvested"]):
			n["respawn_timer"] = float(n["respawn_timer"]) - dt
			if float(n["respawn_timer"]) <= 0.0:
				n["harvested"] = false
				n["cache_container"] = {}

	# POI discovery check
	for poi in pois:
		if bool(poi["discovered"]):
			continue
		var disc_r: float = 450.0 if poi["kind"] == "town" else (350.0 if poi["kind"] == "fortress" else 270.0)
		var d_p: float = Vector2(float(player["x"]) - float(poi["x"]), float(player["z"]) - float(poi["z"])).length()
		var d_c: float = Vector2(float(crawler["x"]) - float(poi["x"]), float(crawler["z"]) - float(poi["z"])).length()
		if minf(d_p, d_c) <= disc_r:
			poi["discovered"] = true
			banner_alert = {
				"title": String(poi["name"]).to_upper(),
				"subtitle": "%s · %s" % [String(poi["subtitle"]), String(poi["threat"])],
				"color": poi["color"],
				"timer": 4.8,
			}
			push_notification("Discovered landmark: %s!" % String(poi["name"]), "good")
			emit_event("ui_sound", {"kind": "loot"})

# ─── Combat, AI & Projectiles ─────────────────────────────────────────────────

func fire_player_weapon(origin: Vector3, forward: Vector3) -> bool:
	if float(player["fire_cd"]) > 0.0 or float(player["reload_timer"]) > 0.0:
		return false
	if int(player["mag_ammo"]) <= 0:
		if int(player["ammo"]) > 0:
			start_reload()
		else:
			push_notification("Out of ammunition! Craft more at an Armory or buy at an Outpost.", "warn")
			emit_event("weapon_dryfire", {})
		return false

	var wspec: Dictionary = GameData.WEAPON_SPECS[player["weapon"]]
	player["mag_ammo"] = int(player["mag_ammo"]) - 1
	player["fire_cd"] = float(wspec["fire_rate"])

	var pellets: int = int(wspec["pellets"])
	var spread: float = float(wspec["spread"])
	for _i in range(pellets):
		var dir: Vector3 = (forward + Vector3(
			randf_range(-spread, spread),
			randf_range(-spread, spread),
			randf_range(-spread, spread)
		)).normalized()
		var spd: float = float(wspec["proj_speed"])
		_spawn_projectile(
			"player", origin, dir * spd,
			float(wspec["damage"]), float(wspec["proj_radius"]),
			float(wspec["splash"]), wspec["color"]
		)

	emit_event("rifle_shot", {"origin": origin, "dir": forward, "weapon": player["weapon"]})
	if int(player["mag_ammo"]) == 0 and int(player["ammo"]) > 0:
		start_reload()
	return true

func start_reload() -> void:
	if float(player["reload_timer"]) > 0.0:
		return
	var wspec: Dictionary = GameData.WEAPON_SPECS[player["weapon"]]
	if int(player["mag_ammo"]) >= int(wspec["mag_size"]) or int(player["ammo"]) <= 0:
		return
	player["reload_timer"] = 1.15
	emit_event("weapon_reload", {"weapon": player["weapon"]})

static func clamp_cannon_yaw(raw_yaw: float) -> float:
	return clampf(wrapf(raw_yaw, -PI, PI), -GameData.CANNON_MAX_YAW_RAD, GameData.CANNON_MAX_YAW_RAD)

static func clamp_cannon_pitch(raw_pitch: float) -> float:
	return clampf(raw_pitch, GameData.CANNON_MIN_PITCH_RAD, GameData.CANNON_MAX_PITCH_RAD)

func fire_manual_cannon(origin: Vector3, forward: Vector3) -> bool:
	if float(player["fire_cd"]) > 0.0:
		return false
	player["fire_cd"] = 0.92
	var vel: Vector3 = forward * 112.0 + Vector3(0.0, 4.2, 0.0)
	_spawn_projectile("player", origin, vel, 105.0, 0.44, 11.0, Color(1.0, 0.55, 0.17))
	# Real physical recoil impulse pushing down on the Crawler suspension + camera trauma!
	crawler["shake_trauma"] = minf(1.0, float(crawler.get("shake_trauma", 0.0)) + 0.42)
	for i in range(flex_lattice_vy.size()):
		flex_lattice_vy[i] -= 1.35
	emit_event("cannon_shot", {"origin": origin, "dir": forward})
	return true

func _spawn_projectile(owner: String, pos: Vector3, vel: Vector3, dmg: float, rad: float, splash: float, col: Color) -> void:
	projectiles.append({
		"id": _next_proj_id,
		"owner": owner,
		"pos": pos,
		"vel": vel,
		"damage": dmg,
		"radius": rad,
		"splash": splash,
		"color": col,
		"life": 4.2,
	})
	_next_proj_id += 1

func _update_auto_cannons(dt: float) -> void:
	var cols: int = int(crawler["cols"])
	var rows: int = int(crawler["rows"])
	for mod in modules:
		if mod["type"] != "cannon" or not is_module_operational(mod):
			continue
		if mode == "cannon" and mod["id"] == active_cannon_module_id:
			continue
		mod["auto_fire_cd"] = maxf(0.0, float(mod["auto_fire_cd"]) - dt)
		var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)
		var muzzle_w: Vector3 = get_deck_world_pos(tc.x, 8.8, tc.y)
		var node_base_yaw: float = float(crawler["yaw"]) + float(int(mod["rotation"])) * PI * 0.5

		# Only engage hostiles INSIDE this node's strict 90-degree (+-45 deg) horizontal & elevation arc!
		var best_e: Dictionary = {}
		var best_d: float = 145.0
		var best_rel_yaw: float = 0.0
		var best_pitch: float = 0.0
		for e in enemies:
			if e["state"] == "dead":
				continue
			var ep := Vector3(float(e["x"]), float(e["y"]) + 1.5, float(e["z"]))
			var d: float = muzzle_w.distance_to(ep)
			if d >= best_d:
				continue
			var to_e: Vector3 = ep - muzzle_w
			var w_yaw: float = atan2(-to_e.x, -to_e.z)
			var rel_yaw: float = wrapf(w_yaw - node_base_yaw, -PI, PI)
			if abs(rel_yaw) > GameData.CANNON_MAX_YAW_RAD:
				continue
			var el: float = atan2(to_e.y, maxf(1.0, Vector2(to_e.x, to_e.z).length()))
			if el < GameData.CANNON_MIN_PITCH_RAD or el > GameData.CANNON_MAX_PITCH_RAD:
				continue
			best_d = d
			best_e = e
			best_rel_yaw = rel_yaw
			best_pitch = el
		if best_e.is_empty():
			continue

		mod["turret_yaw"] = clamp_cannon_yaw(best_rel_yaw)
		mod["turret_pitch"] = clamp_cannon_pitch(best_pitch)

		if float(mod["auto_fire_cd"]) <= 0.0:
			mod["auto_fire_cd"] = 3.1
			var target := Vector3(float(best_e["x"]), float(best_e["y"]) + 1.5, float(best_e["z"]))
			var dir: Vector3 = (target - muzzle_w).normalized()
			var vel: Vector3 = dir * 98.0 + Vector3(0.0, 2.8, 0.0)
			_spawn_projectile("player", muzzle_w + dir * 4.5, vel, 68.0, 0.36, 8.5, Color(1.0, 0.66, 0.22))
			emit_event("cannon_shot", {"origin": muzzle_w + dir * 4.5, "dir": dir})

func _update_enemies(dt: float) -> void:
	# Periodic roaming ambush spawner
	_roam_spawn_timer -= dt
	if _roam_spawn_timer <= 0.0:
		_roam_spawn_timer = 68.0
		var alive: int = 0
		for e in enemies:
			if e["state"] != "dead":
				alive += 1
		if alive < 18:
			var ang: float = randf() * TAU
			var dist: float = randf_range(125.0, 180.0)
			var sx: float = float(crawler["x"]) + cos(ang) * dist
			var sz: float = float(crawler["z"]) + sin(ang) * dist
			var safe_zone: bool = false
			for poi in pois:
				if poi["kind"] == "outpost" or poi["kind"] == "town":
					if Vector2(sx - float(poi["x"]), sz - float(poi["z"])).length() < float(poi["radius"]) + 55.0:
						safe_zone = true
						break
			if not safe_zone and sqrt(sx * sx + sz * sz) < GameData.WORLD_RADIUS - 140.0:
				var roll: float = randf()
				if roll < 0.45:
					_spawn_enemy("skiff", sx, sz)
					push_notification("Raider Sand-Skiff spotted closing on your position!", "warn")
				elif roll < 0.85:
					_spawn_enemy("stalker", sx, sz)
					_spawn_enemy("stalker", sx + 6.0, sz - 5.0)
				else:
					_spawn_enemy("raider", sx, sz)
					_spawn_enemy("raider", sx - 5.0, sz + 5.0)

	var half_w: float = GameData.get_deck_half_w(int(crawler["cols"]))
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var crawler_melee_r: float = maxf(half_w, half_l) + 9.5
	var crawler_vis_sig: float = get_crawler_visibility_signature()

	for e in enemies:
		if e["state"] == "dead":
			continue
		e["hit_flash"] = maxf(0.0, float(e["hit_flash"]) - dt)
		e["attack_cd"] = maxf(0.0, float(e["attack_cd"]) - dt)
		e["anim_phase"] = float(e["anim_phase"]) + dt * float(e["speed"])

		var spec: Dictionary = GameData.ENEMY_SPECS[e["kind"]]
		var ex: float = float(e["x"])
		var ez: float = float(e["z"])
		var d_player: float = Vector2(ex - float(player["x"]), ez - float(player["z"])).length()
		var d_crawler: float = Vector2(ex - float(crawler["x"]), ez - float(crawler["z"])).length()
		var aggro: float = float(spec["aggro"])
		var crawler_aggro: float = aggro * crawler_vis_sig
		var spotted: bool = (d_player < aggro) or (d_crawler < crawler_aggro)
		var lost_sight: bool = (d_player > aggro + 45.0) and (d_crawler > crawler_aggro + 55.0)

		if e["state"] == "patrol" and spotted:
			e["state"] = "chase"
		elif e["state"] == "chase" and lost_sight:
			e["state"] = "patrol"

		var move_x: float = 0.0
		var move_z: float = 0.0
		var spd: float = float(e["speed"])

		if e["state"] == "patrol":
			var dh_x: float = float(e["home_x"]) - ex
			var dh_z: float = float(e["home_z"]) - ez
			var d_home: float = sqrt(dh_x * dh_x + dh_z * dh_z)
			if d_home > 18.0:
				e["yaw"] = atan2(-dh_x, -dh_z)
				move_x = (dh_x / d_home) * spd * 0.45
				move_z = (dh_z / d_home) * spd * 0.45
			else:
				e["yaw"] = float(e["yaw"]) + 0.4 * float(e["orbit_dir"]) * dt
				move_x = -sin(float(e["yaw"])) * spd * 0.25
				move_z = -cos(float(e["yaw"])) * spd * 0.25
		else:
			var target_player: bool = (not bool(player["on_crawler"])) and (d_player < d_crawler + 15.0)
			var tx: float = float(player["x"]) if target_player else float(crawler["x"])
			var ty: float = (float(player["y"]) + 1.1) if target_player else (float(crawler["y"]) + GameData.DECK_HEIGHT + 1.6)
			var tz: float = float(player["z"]) if target_player else float(crawler["z"])
			var dx: float = tx - ex
			var dz: float = tz - ez
			var dist: float = maxf(0.01, sqrt(dx * dx + dz * dz))
			var dir_x: float = dx / dist
			var dir_z: float = dz / dist

			match String(e["kind"]):
				"raider":
					e["yaw"] = atan2(-dx, -dz)
					if dist > 26.0:
						move_x = dir_x * spd
						move_z = dir_z * spd
					else:
						# Strafe
						move_x = -dir_z * spd * 0.45 * float(e["orbit_dir"])
						move_z = dir_x * spd * 0.45 * float(e["orbit_dir"])
					if dist < float(spec["range"]) and float(e["attack_cd"]) <= 0.0:
						e["attack_cd"] = randf_range(float(spec["cd_min"]), float(spec["cd_max"]))
						var orig := Vector3(ex, float(e["y"]) + float(spec["proj_y"]), ez)
						var aim := (Vector3(tx, ty, tz) - orig).normalized()
						_spawn_projectile("enemy", orig, aim * float(spec["proj_speed"]), float(spec["dmg_player"]), float(spec["proj_rad"]), 0.0, spec["proj_color"])
						emit_event("enemy_shot", {"origin": orig})
				"skiff":
					var desired: float = 42.0
					var radial: float = 0.35 if dist > desired + 8.0 else (-0.35 if dist < desired - 8.0 else 0.0)
					var tangent_x: float = -dir_z * float(e["orbit_dir"])
					var tangent_z: float = dir_x * float(e["orbit_dir"])
					var vx: float = (tangent_x + dir_x * radial)
					var vz: float = (tangent_z + dir_z * radial)
					var vlen: float = maxf(0.01, sqrt(vx * vx + vz * vz))
					move_x = (vx / vlen) * spd
					move_z = (vz / vlen) * spd
					e["yaw"] = atan2(-move_x, -move_z)
					if dist < float(spec["range"]) and float(e["attack_cd"]) <= 0.0:
						e["attack_cd"] = float(spec["cd_min"])
						var orig := Vector3(ex, float(e["y"]) + float(spec["proj_y"]), ez)
						var aim := (Vector3(tx, ty, tz) - orig).normalized()
						_spawn_projectile("enemy", orig, aim * float(spec["proj_speed"]), float(spec["dmg_crawler"]), float(spec["proj_rad"]), 0.0, spec["proj_color"])
						emit_event("enemy_shot", {"origin": orig})
				"stalker", "wurm":
					e["yaw"] = atan2(-dx, -dz)
					var strike_r: float = float(spec["range"]) if target_player else crawler_melee_r
					if dist > strike_r * 0.88:
						move_x = dir_x * spd
						move_z = dir_z * spd
					if dist <= strike_r and float(e["attack_cd"]) <= 0.0:
						e["attack_cd"] = float(spec["cd_min"])
						if target_player:
							damage_player(float(spec["dmg_player"]))
						else:
							var c_dmg: float = float(spec["dmg_crawler"])
							crawler["hull"] = maxf(0.0, float(crawler["hull"]) - c_dmg)
							crawler["shake_trauma"] = minf(1.0, float(crawler.get("shake_trauma", 0.0)) + 0.45)
							damage_random_engine_station(c_dmg * 1.4, e["kind"] == "wurm", String(spec["name"]) + " Ram")
							# Shockwave from heavy rams can also rattle & damage a built deck node!
							var op_mods: Array[Dictionary] = []
							for m in modules:
								if is_module_operational(m):
									op_mods.append(m)
							if not op_mods.is_empty() and randf() < 0.45:
								apply_damage_to_module(op_mods[randi() % op_mods.size()], c_dmg * 0.85, String(spec["name"]) + " Ram")
							emit_event("ui_sound", {"kind": "warn"})
							emit_event("explosion", {"pos": Vector3(ex, float(e["y"]) + 1.5, ez), "scale": 0.7})
							emit_event("debris_burst", {"pos": Vector3(ex, float(e["y"]) + 2.0, ez), "count": 5, "force": 9.0, "kind": "metal"})

		ex += move_x * dt
		ez += move_z * dt

		# Solid push-out from Crawler chassis AABB
		var rad: float = float(spec["radius"])
		var loc: Vector3 = world_to_local(ex, float(e["y"]), ez)
		var p_c: Vector2 = CollisionMath.push_circle_out_of_aabb(loc.x, loc.z, rad, -half_w - 3.8, half_w + 3.8, -half_l - GameData.BOW_APRON - 1.2, half_l + 0.8)
		if p_c.x != loc.x or p_c.y != loc.z:
			var wp: Vector3 = local_to_world(p_c.x, loc.y, p_c.y)
			ex = wp.x
			ez = wp.z

		# Solid push-out from static world colliders
		var p_w: Vector2 = CollisionMath.resolve_world_colliders(ex, float(e["y"]), ez, rad, 2.5, world_colliders)
		ex = p_w.x
		ez = p_w.y

		e["x"] = ex
		e["z"] = ez
		e["y"] = TerrainMath.get_height(ex, ez)

	# Enemy vs Enemy pack separation
	for i in range(enemies.size()):
		if enemies[i]["state"] == "dead":
			continue
		var ri: float = float(GameData.ENEMY_SPECS[enemies[i]["kind"]]["radius"])
		for j in range(i + 1, enemies.size()):
			if enemies[j]["state"] == "dead":
				continue
			var rj: float = float(GameData.ENEMY_SPECS[enemies[j]["kind"]]["radius"])
			var dx: float = float(enemies[j]["x"]) - float(enemies[i]["x"])
			var dz: float = float(enemies[j]["z"]) - float(enemies[i]["z"])
			var min_d: float = ri + rj
			var d2: float = dx * dx + dz * dz
			if d2 < min_d * min_d and d2 > 1e-6:
				var d: float = sqrt(d2)
				var push: float = (min_d - d) * 0.5
				var nx: float = dx / d
				var nz: float = dz / d
				enemies[i]["x"] = float(enemies[i]["x"]) - nx * push
				enemies[i]["z"] = float(enemies[i]["z"]) - nz * push
				enemies[j]["x"] = float(enemies[j]["x"]) + nx * push
				enemies[j]["z"] = float(enemies[j]["z"]) + nz * push

func _update_projectiles(dt: float) -> void:
	var half_w: float = GameData.get_deck_half_w(int(crawler["cols"]))
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var cols: int = int(crawler["cols"])
	var rows: int = int(crawler["rows"])

	for i in range(projectiles.size() - 1, -1, -1):
		var p: Dictionary = projectiles[i]
		p["life"] = float(p["life"]) - dt
		if float(p["life"]) <= 0.0:
			projectiles.remove_at(i)
			continue

		var prev_pos: Vector3 = p["pos"]
		var vel: Vector3 = p["vel"]
		if float(p["splash"]) > 2.5:
			vel.y -= 14.5 * dt
		var pos: Vector3 = prev_pos + vel * dt
		p["pos"] = pos
		p["vel"] = vel

		var hit: bool = false
		var ground_y: float = TerrainMath.get_height(pos.x, pos.z)

		# Exact 3D triangle-tight trimesh segment raycast when live 3D physics world is active!
		if physics_space != null and prev_pos.distance_squared_to(pos) > 1e-6:
			var mask: int = AssetLibrary.LAYER_ALL_SOLID if p["owner"] == "player" else (AssetLibrary.LAYER_WORLD | AssetLibrary.LAYER_CRAWLER)
			var rq := PhysicsRayQueryParameters3D.create(prev_pos, pos, mask)
			rq.hit_from_inside = false
			rq.hit_back_faces = true
			var rhit: Dictionary = physics_space.intersect_ray(rq)
			var hit_t: float = 2.0
			var seg_len: float = maxf(0.001, prev_pos.distance_to(pos))
			if not rhit.is_empty():
				hit_t = prev_pos.distance_to(rhit["position"] as Vector3) / seg_len

			# Check direct player hit along segment for enemy shots (if closer than solid cover!)
			if p["owner"] == "enemy":
				var p_center := Vector3(float(player["x"]), float(player["y"]) + 1.1, float(player["z"]))
				var seg: Vector3 = pos - prev_pos
				var proj_t: float = clampf((p_center - prev_pos).dot(seg) / maxf(1e-5, seg.length_squared()), 0.0, 1.0)
				var closest_p: Vector3 = prev_pos + seg * proj_t
				if closest_p.distance_to(p_center) <= 0.72 and proj_t < hit_t:
					pos = closest_p
					p["pos"] = pos
					damage_player(float(p["damage"]))
					hit = true

			if not hit and not rhit.is_empty():
				pos = rhit["position"] as Vector3
				p["pos"] = pos
				var col_obj: Object = rhit.get("collider", null)
				if col_obj is CollisionObject3D:
					var body := col_obj as CollisionObject3D
					if p["owner"] == "player" and String(body.get_meta("entity_part", "")) == "enemy":
						var eid: String = String(body.get_meta("enemy_id", ""))
						for e in enemies:
							if e["id"] == eid and e["state"] != "dead":
								if float(p["splash"]) <= 0.0:
									apply_damage_to_enemy(e, float(p["damage"]))
								break
						hit = true
					elif p["owner"] == "enemy" and (body.collision_layer & AssetLibrary.LAYER_CRAWLER) != 0:
						var mid: String = String(body.get_meta("module_id", ""))
						if mid != "":
							var mod: Dictionary = get_module_by_id(mid)
							if not mod.is_empty():
								apply_damage_to_module(mod, float(p["damage"]), "Enemy Fire")
							stats["shots_blocked"] = int(stats["shots_blocked"]) + 1
							emit_event("ui_sound", {"kind": "hit"})
						else:
							var h_dmg: float = float(p["damage"])
							crawler["hull"] = maxf(0.0, float(crawler["hull"]) - h_dmg)
							crawler["shake_trauma"] = minf(1.0, float(crawler.get("shake_trauma", 0.0)) + 0.28)
							if h_dmg >= 14.0 or randf() < 0.35:
								damage_random_engine_station(h_dmg * 1.5, false, "Enemy Fire")
							emit_event("debris_burst", {"pos": pos, "count": 4, "force": 8.0, "kind": "metal"})
						hit = true
					else:
						# Hit exact 3D triangle of rock, mesa, building, crate, tree, or terrain!
						hit = true
				else:
					hit = true

			if not hit and pos.y <= ground_y:
				hit = true
		else:
			# Analytical fallback for headless pure-sim tests without SceneTree physics
			if pos.y <= ground_y or CollisionMath.point_hits_static_collider(pos.x, pos.y, pos.z, world_colliders):
				hit = true

			if not hit and p["owner"] == "player":
				for e in enemies:
					if e["state"] == "dead":
						continue
					var base_r: float = float(GameData.ENEMY_SPECS[e["kind"]]["radius"])
					var hit_r: float = base_r * (1.3 if bool(e["is_boss"]) else 1.0) + 0.55
					var e_center := Vector3(float(e["x"]), float(e["y"]) + 1.35, float(e["z"]))
					if pos.distance_to(e_center) <= hit_r:
						hit = true
						if float(p["splash"]) <= 0.0:
							apply_damage_to_enemy(e, float(p["damage"]))
						break

			elif not hit and p["owner"] == "enemy":
				var loc: Vector3 = world_to_local(pos.x, pos.y, pos.z)
				var rel_y: float = loc.y - GameData.DECK_HEIGHT
				if rel_y >= -0.4 and rel_y <= 12.5:
					for pass_idx in [0, 1]:
						if hit:
							break
						for mod in modules:
							if not bool(mod["completed"]):
								continue
							if pass_idx == 0 and mod["type"] != "wall":
								continue
							if pass_idx == 1 and mod["type"] == "wall":
								continue
							var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)
							var rot: float = float(int(mod["rotation"])) * PI * 0.5
							var c: float = cos(rot)
							var s: float = sin(rot)
							var rx: float = (loc.x - tc.x) * c - (loc.z - tc.y) * s
							var rz: float = (loc.x - tc.x) * s + (loc.z - tc.y) * c
							for box in CollisionMath.get_module_local_boxes(mod["type"], true):
								if rx >= float(box["min_x"]) - 0.2 and rx <= float(box["max_x"]) + 0.2 \
									and rz >= float(box["min_z"]) - 0.2 and rz <= float(box["max_z"]) + 0.2 \
									and rel_y >= float(box["min_y"]) - 0.2 and rel_y <= float(box["max_y"]) + 0.35:
									apply_damage_to_module(mod, float(p["damage"]), "Enemy Fire")
									stats["shots_blocked"] = int(stats["shots_blocked"]) + 1
									emit_event("spark_hit", {"pos": pos})
									emit_event("ui_sound", {"kind": "hit"})
									hit = true
									break
							if hit:
								break
				if not hit:
					var p_center := Vector3(float(player["x"]), float(player["y"]) + 1.1, float(player["z"]))
					if pos.distance_to(p_center) <= 1.35:
						damage_player(float(p["damage"]))
						hit = true
				if not hit:
					if abs(loc.x) < half_w and abs(loc.z) < half_l and loc.y > 0.0 and loc.y < GameData.DECK_HEIGHT:
						var h_dmg: float = float(p["damage"])
						crawler["hull"] = maxf(0.0, float(crawler["hull"]) - h_dmg)
						crawler["shake_trauma"] = minf(1.0, float(crawler.get("shake_trauma", 0.0)) + 0.28)
						if h_dmg >= 14.0 or randf() < 0.35:
							damage_random_engine_station(h_dmg * 1.5, false, "Enemy Fire")
						emit_event("spark_hit", {"pos": pos})
						emit_event("debris_burst", {"pos": pos, "count": 4, "force": 8.0, "kind": "metal"})
						hit = true

		if hit:
			if p["owner"] == "player" and float(p["splash"]) > 0.0:
				var sp: float = float(p["splash"])
				for e in enemies:
					if e["state"] == "dead":
						continue
					var e_center := Vector3(float(e["x"]), float(e["y"]) + 1.35, float(e["z"]))
					var d: float = pos.distance_to(e_center)
					if d <= sp:
						var falloff: float = 1.0 - (d / sp) * 0.45
						apply_damage_to_enemy(e, float(p["damage"]) * falloff)
				emit_event("explosion", {"pos": pos, "scale": clampf(sp * 0.16, 0.4, 1.8)})
				emit_event("debris_burst", {"pos": pos, "count": 7, "force": 12.0, "kind": "rock"})
			else:
				emit_event("spark_hit", {"pos": pos})
			projectiles.remove_at(i)

func damage_player(amount: float) -> void:
	var armor_spec: Dictionary = GameData.ARMOR_SPECS[player["armor"]]
	var mitigated: float = amount * (1.0 - float(armor_spec["dr"]))
	player["health"] = maxf(0.0, float(player["health"]) - mitigated)
	player["damage_flash"] = 0.42
	emit_event("ui_sound", {"kind": "warn"})

func apply_damage_to_enemy(e: Dictionary, dmg: float) -> void:
	if e["state"] == "dead":
		return
	e["hp"] = maxf(0.0, float(e["hp"]) - dmg)
	e["hit_flash"] = 0.18
	e["state"] = "chase"
	player["hit_flash"] = 0.16
	emit_event("ui_sound", {"kind": "hit"})

	if float(e["hp"]) <= 0.0:
		e["state"] = "dead"
		stats["enemies_defeated"] = int(stats["enemies_defeated"]) + 1
		var spec: Dictionary = GameData.ENEMY_SPECS[e["kind"]]
		var loot: Dictionary = spec["loot"]
		var is_boss: bool = bool(e["is_boss"])
		var mult: float = 2.2 if is_boss else 1.0
		var display_name: String = String(e["boss_title"]) if is_boss else String(spec["name"])

		# NO MAGIC AUTO-LOOT! Spawn a physical lootable Corpse / Salvage Wreck on the desert floor!
		var cid: String = "corpse_%d" % _next_corpse_id
		_next_corpse_id += 1
		var cont: Dictionary = GridInventory.create_container(cid, "Fallen %s" % display_name, 6, 5, 999.0)
		var add_if := func(kind: String, amt: int):
			if amt > 0:
				GridInventory.add_item_to_container(cont, kind, amt)

		add_if.call("credits", int(round(float(loot["credits"]) * mult)))
		add_if.call("scrap", int(round(float(loot["scrap"]) * mult)))
		add_if.call("alloy", int(round(float(loot["alloy"]) * mult)) + (8 if is_boss else 0))
		add_if.call("cloth", int(round(float(loot["cloth"]) * mult)))
		add_if.call("food", int(round(float(loot["food"]) * mult)))
		add_if.call("ammo", int(round(float(loot["ammo"]) * mult)) + (12 if is_boss else 0))
		add_if.call("fuel", int(round(float(loot["fuel"]) * mult)) + (12 if is_boss else 0))
		add_if.call("relic", int(loot["relic"]))
		if is_boss:
			add_if.call("medkit", 1)

		var ex: float = float(e["x"])
		var ez: float = float(e["z"])
		corpse_loots.append({
			"id": cid,
			"kind": String(e["kind"]),
			"name": display_name,
			"is_boss": is_boss,
			"x": ex,
			"y": TerrainMath.get_height(ex, ez),
			"z": ez,
			"yaw": float(e["yaw"]),
			"looted": false,
			"container": cont,
		})

		if is_boss:
			push_notification("CHAMPION SLAIN: %s! Walk to the body/wreck to loot its salvage!" % display_name, "good")
		else:
			push_notification("Defeated %s — walk over to loot the remains!" % display_name, "info")

		emit_event("explosion", {"pos": Vector3(ex, float(e["y"]) + 1.4, ez), "scale": 1.4 if is_boss else 0.9})
		emit_event("debris_burst", {"pos": Vector3(ex, float(e["y"]) + 1.6, ez), "count": 9 if is_boss else 6, "force": 11.5, "kind": "metal" if e["kind"] == "skiff" else "rock"})
		_check_poi_conquest(String(e["poi_id"]))

func _check_poi_conquest(poi_id: String) -> void:
	if poi_id == "":
		return
	var target_poi: Dictionary = {}
	for poi in pois:
		if poi["id"] == poi_id:
			target_poi = poi
			break
	if target_poi.is_empty() or bool(target_poi["cleared"]):
		return
	for e in enemies:
		if e["poi_id"] == poi_id and e["state"] != "dead":
			return
	# All garrison hostiles eliminated!
	target_poi["cleared"] = true
	var rew: Dictionary = target_poi["clear_reward"]
	crawler["credits"] = int(crawler["credits"]) + int(rew["credits"])
	crawler["fuel"] = minf(float(crawler["max_fuel"]), float(crawler["fuel"]) + float(rew["fuel"]))
	crawler["scrap"] = minf(float(crawler["max_scrap"]), float(crawler["scrap"]) + float(rew["scrap"]))
	crawler["relics"] = int(crawler["relics"]) + int(rew["relics"])

	var kind: String = target_poi["kind"]
	if kind in ["fortress", "raider_camp", "raid_site", "wreck"]:
		var is_fort: bool = (kind == "fortress")
		var pack_tier: String = "expedition" if is_fort else "hauler"
		var cont: Dictionary = GridInventory.create_backpack_container("dp_%d" % _next_pack_id, pack_tier, "Conqueror's Vault Pack")
		GridInventory.add_item_to_container(cont, "fuel", 32 if is_fort else 22)
		GridInventory.add_item_to_container(cont, "alloy", 24 if is_fort else 16)
		GridInventory.add_item_to_container(cont, "food", 26)
		GridInventory.add_item_to_container(cont, "ammo", 24)
		GridInventory.add_item_to_container(cont, "medkit", 1)
		if is_fort:
			GridInventory.add_item_to_container(cont, "relic", 1)
		var vx: float = float(target_poi["x"]) + 6.0
		var vz: float = float(target_poi["z"]) + 6.0
		deployed_backpacks.append({
			"id": "dp_%d" % _next_pack_id, "container": cont,
			"x": vx, "y": TerrainMath.get_height(vx, vz), "z": vz, "yaw": 0.0,
			"on_crawler": false, "local_x": 0.0, "local_y": 0.0, "local_z": 0.0, "local_yaw": 0.0,
			"is_player_pack": false,
		})
		_next_pack_id += 1

	banner_alert = {
		"title": "%s CLEARED!" % String(target_poi["name"]).to_upper(),
		"subtitle": "Conquest Bounty: +%d Cr, +%dL Gas, +%d Scrap%s" % [int(rew["credits"]), int(rew["fuel"]), int(rew["scrap"]), (", +%d Relics" % int(rew["relics"])) if int(rew["relics"]) > 0 else ""],
		"color": Color(0.98, 0.80, 0.28),
		"timer": 5.5,
	}
	push_notification("Landmark conquered: %s!" % String(target_poi["name"]), "good")
	emit_event("victory_fanfare", {})

# ─── Player Actions: Build, Craft, Trade, Survival, Backpacks ─────────────────

func place_blueprint(col: int, row: int, mtype: String, rot: int) -> bool:
	if col < 0 or col >= int(crawler["cols"]) or row < 0 or row >= int(crawler["rows"]):
		return false
	if not get_module_at(col, row).is_empty():
		push_notification("Plot already occupied.", "warn")
		return false
	var def: Dictionary = GameData.MODULE_DEFS[mtype]
	if not can_afford(def["cost"]):
		push_notification("Not enough materials for %s." % String(def["name"]), "warn")
		emit_event("ui_sound", {"kind": "warn"})
		return false
	spend_cost(def["cost"])
	_add_module_internal(mtype, col, row, rot, false)
	push_notification("Laid %s blueprint! Walk to the scaffold & press [E] or [F] to weld (~%ds)." % [String(def["name"]), int(def["build_time"])], "good")
	emit_event("ui_sound", {"kind": "build"})
	emit_event("modules_changed", {})
	return true

func dismantle_module(col: int, row: int) -> bool:
	var mod: Dictionary = get_module_at(col, row)
	if mod.is_empty():
		return false
	var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
	var refund_rate: float = 0.65 if bool(mod["completed"]) else 1.0
	for k in def["cost"].keys():
		var amt: float = round(float(def["cost"][k]) * refund_rate)
		match k:
			"scrap": crawler["scrap"] = minf(float(crawler["max_scrap"]), float(crawler["scrap"]) + amt)
			"timber": crawler["timber"] = float(crawler["timber"]) + amt
			"alloy": crawler["alloy"] = float(crawler["alloy"]) + amt
			"cloth": crawler["cloth"] = float(crawler["cloth"]) + amt
	if active_build_module_id == mod["id"]:
		active_build_module_id = ""
	if active_repair_module_id == mod["id"]:
		active_repair_module_id = ""
	modules.erase(mod)
	recompute_crawler_caps()
	push_notification("%s %s (%.0f%% refunded)." % ["Dismantled" if bool(mod["completed"]) else "Canceled", String(def["name"]), refund_rate * 100.0], "info")
	emit_event("ui_sound", {"kind": "build"})
	emit_event("modules_changed", {})
	return true

func repair_all_modules() -> bool:
	# Quick-patches damaged (>0 HP) nodes for free; broken (0 HP) nodes require hands-on Overhaul with spare parts & time!
	var patched: int = 0
	var broken_left: int = 0
	for mod in modules:
		if not bool(mod["completed"]):
			continue
		if bool(mod.get("broken", false)):
			broken_left += 1
		elif float(mod["hp"]) < float(mod["max_hp"]) - 0.5:
			mod["hp"] = float(mod["max_hp"])
			mod["repair_progress"] = 0.0
			if active_repair_module_id == String(mod["id"]):
				active_repair_module_id = ""
			patched += 1
	if patched == 0 and broken_left == 0:
		push_notification("All deck structures are already at 100% integrity.", "info")
		return false
	if patched == 0 and broken_left > 0:
		push_notification("%d BROKEN (0 HP) node%s require hands-on Overhaul at the plot (spare parts + time)!" % [broken_left, "s" if broken_left > 1 else ""], "warn")
		emit_event("ui_sound", {"kind": "warn"})
		return false
	var extra: String = (" (%d broken 0-HP node%s still need hands-on Overhaul!)" % [broken_left, "s" if broken_left > 1 else ""]) if broken_left > 0 else ""
	push_notification("Wrench-patched %d damaged deck structure%s (Free).%s" % [patched, "s" if patched > 1 else "", extra], "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func weld_hull_field() -> bool:
	var dist_rig: float = Vector2(float(player["x"]) - float(crawler["x"]), float(player["z"]) - float(crawler["z"])).length()
	var max_d: float = float(maxi(int(crawler["cols"]), int(crawler["rows"]))) * 18.0 + 26.0
	if not bool(player["on_crawler"]) and dist_rig > max_d:
		push_notification("Move closer to the Crawler to weld the hull.", "warn")
		return false
	if float(crawler["scrap"]) < 12.0:
		push_notification("Need 12 Scrap to weld hull plates.", "warn")
		return false
	crawler["scrap"] = float(crawler["scrap"]) - 12.0
	crawler["hull"] = minf(float(crawler["max_hull"]), float(crawler["hull"]) + 40.0)
	if float(crawler["hull"]) > 0.0 and bool(crawler.get("crippled", false)):
		crawler["crippled"] = false
	for mod in modules:
		if is_module_operational(mod):
			mod["hp"] = minf(float(mod["max_hp"]), float(mod["hp"]) + 35.0)
	push_notification("Welded Crawler hull plating (+40 Hull, +35 HP to non-broken nodes).", "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func interact_with_module(mod: Dictionary) -> void:
	if bool(mod.get("broken", false)):
		start_or_toggle_module_repair(String(mod["id"]))
		return
	match String(mod["type"]):
		"house":
			player["health"] = minf(float(player["max_health"]), float(player["health"]) + 50.0)
			player["hydration"] = minf(100.0, float(player["hydration"]) + 35.0)
			player["stamina"] = 100.0
			player["sprint_exhausted"] = false
			player["rested_timer"] = 180.0
			push_notification("Rested in Crew House: +50 HP, +35% Hydration, 3m Well-Rested!", "good")
			emit_event("ui_sound", {"kind": "loot"})
		"medbay":
			player["health"] = float(player["max_health"])
			player["hydration"] = minf(100.0, float(player["hydration"]) + 25.0)
			var msg: String = "Treated wounds at Medical Center (Full HP, +25% Water)."
			if int(player["medkits"]) < 4 and float(crawler["cloth"]) >= 8.0 and float(crawler["scrap"]) >= 6.0:
				crawler["cloth"] = float(crawler["cloth"]) - 8.0
				crawler["scrap"] = float(crawler["scrap"]) - 6.0
				player["medkits"] = int(player["medkits"]) + 1
				msg += " Synthesized +1 Field Medkit!"
			push_notification(msg, "good")
			emit_event("ui_sound", {"kind": "loot"})
		"condenser":
			player["hydration"] = 100.0
			crawler["water_reserve"] = minf(float(crawler["max_water_reserve"]), float(crawler["water_reserve"]) + 10.0)
			push_notification("Drank from Moisture Condenser (100% Hydration, +10L Reserve).", "good")
			emit_event("ui_sound", {"kind": "loot"})
		"refinery":
			craft_gasoline()
		"solar":
			set_fuel_mode("solar")

func craft_gasoline() -> bool:
	if not can_afford({"scrap": 14, "alloy": 4}):
		push_notification("Need 14 Scrap + 4 Alloy to crack +24L Gasoline.", "warn")
		return false
	spend_cost({"scrap": 14, "alloy": 4})
	crawler["fuel"] = minf(float(crawler["max_fuel"]), float(crawler["fuel"]) + 24.0)
	push_notification("Refined +24L Gasoline.", "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func unlock_or_brew_biofuel() -> bool:
	if not bool(crawler["biofuel_unlocked"]):
		var cost := {"scrap": 38, "alloy": 14, "timber": 10}
		if not can_afford(cost):
			push_notification("Need 38 Scrap, 14 Alloy, 10 Timber for Bio-Fuel Adapter.", "warn")
			return false
		spend_cost(cost)
		crawler["biofuel_unlocked"] = true
		crawler["biofuel"] = minf(float(crawler["max_biofuel"]), float(crawler["biofuel"]) + 25.0)
		push_notification("Bio-Fuel Engine Adapter installed (+25L Bio-Fuel)!", "good")
		emit_event("ui_sound", {"kind": "build"})
		return true
	var bcost := {"timber": 14, "water": 12}
	if not can_afford(bcost):
		push_notification("Need 14 Timber + 12L Water to brew +28L Bio-Fuel.", "warn")
		return false
	spend_cost(bcost)
	crawler["biofuel"] = minf(float(crawler["max_biofuel"]), float(crawler["biofuel"]) + 28.0)
	push_notification("Brewed +28L Desert Bio-Fuel.", "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func unlock_or_recharge_fusion() -> bool:
	if not bool(crawler["fusion_unlocked"]):
		var cost := {"scrap": 70, "alloy": 28, "relics": 2}
		if not can_afford(cost):
			push_notification("Need 70 Scrap, 28 Alloy, 2 Relics for Relic Fusion Core.", "warn")
			return false
		spend_cost(cost)
		crawler["fusion_unlocked"] = true
		crawler["fusion_charge"] = 100.0
		push_notification("Relic Fusion Core online (100% Charge)!", "good")
		emit_event("victory_fanfare", {})
		return true
	if int(crawler["relics"]) < 1:
		push_notification("Need 1 Relic to recharge Fusion Core.", "warn")
		return false
	crawler["relics"] = int(crawler["relics"]) - 1
	crawler["fusion_charge"] = 100.0
	push_notification("Recharged Relic Fusion Core to 100%!", "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func set_fuel_mode(target: String) -> bool:
	if target == "biofuel" and not bool(crawler["biofuel_unlocked"]):
		push_notification("Bio-Fuel Adapter not yet installed (Engine Bay [TAB]).", "warn")
		return false
	if target == "solar" and count_completed_modules("solar") == 0:
		push_notification("Build a Solar Panel Array first!", "warn")
		return false
	if target == "fusion" and not bool(crawler["fusion_unlocked"]):
		push_notification("Relic Fusion Core not yet installed (Engine Bay [TAB]).", "warn")
		return false
	crawler["fuel_mode"] = target
	crawler["throttle"] = mini(int(crawler["throttle"]), get_max_throttle_for_mode())
	push_notification("Engine Drive switched to %s." % String(GameData.FUEL_MODE_SPECS[target]["name"]), "info")
	emit_event("ui_sound", {"kind": "hit"})
	return true

func cycle_fuel_mode() -> void:
	var avail: Array[String] = ["gasoline"]
	if bool(crawler["biofuel_unlocked"]): avail.append("biofuel")
	if count_completed_modules("solar") > 0: avail.append("solar")
	if bool(crawler["fusion_unlocked"]): avail.append("fusion")
	var idx: int = avail.find(String(crawler["fuel_mode"]))
	var nxt: String = avail[(idx + 1) % avail.size()]
	set_fuel_mode(nxt)

func upgrade_chassis() -> bool:
	var cur_tier: int = int(crawler["tier"])
	if cur_tier >= GameData.CHASSIS_TIERS.size():
		return false
	var nxt: Dictionary = GameData.get_chassis(cur_tier + 1)
	var cost := {"scrap": int(nxt["scrap"]), "credits": int(nxt["credits"]), "relics": int(nxt["relics"])}
	if not can_afford(cost):
		push_notification("Need %d Scrap, %d Cr, %d Relics for %s." % [int(nxt["scrap"]), int(nxt["credits"]), int(nxt["relics"]), String(nxt["name"])], "warn")
		return false
	spend_cost(cost)
	crawler["tier"] = cur_tier + 1
	recompute_crawler_caps()
	init_ladders()
	init_engine_room()
	init_articulated_suspension()
	crawler["hull"] = float(crawler["max_hull"])
	banner_alert = {
		"title": "CHASSIS EXPANDED: %s" % String(nxt["name"]).to_upper(),
		"subtitle": "%dx%d Deck Grid · Full Hull Refit" % [int(nxt["cols"]), int(nxt["rows"])],
		"color": Color(0.98, 0.72, 0.24),
		"timer": 5.0,
	}
	push_notification("Upgraded Crawler to %s (%dx%d)!" % [String(nxt["name"]), int(nxt["cols"]), int(nxt["rows"])], "good")
	emit_event("victory_fanfare", {})
	emit_event("chassis_upgraded", {})
	return true

func craft_or_equip_weapon(wid: String) -> bool:
	var unlocked: Array = player["unlocked_weapons"]
	var spec: Dictionary = GameData.WEAPON_SPECS[wid]
	if wid in unlocked:
		player["weapon"] = wid
		player["mag_ammo"] = mini(int(spec["mag_size"]), int(player["mag_ammo"]) + int(player["ammo"]))
		push_notification("Equipped %s." % String(spec["name"]), "info")
		emit_event("ui_sound", {"kind": "hit"})
		return true
	if not can_afford(spec["cost"]):
		push_notification("Insufficient materials for %s." % String(spec["name"]), "warn")
		return false
	spend_cost(spec["cost"])
	unlocked.append(wid)
	player["weapon"] = wid
	player["ammo"] = int(player["ammo"]) + int(spec["mag_size"]) * 2
	player["mag_ammo"] = int(spec["mag_size"])
	stats["items_crafted"] = int(stats["items_crafted"]) + 1
	push_notification("Crafted & equipped %s (+%d bonus rounds)!" % [String(spec["name"]), int(spec["mag_size"]) * 2], "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func craft_ammo_batch() -> bool:
	if not can_afford({"scrap": 10, "alloy": 4}):
		push_notification("Need 10 Scrap + 4 Alloy to press 24 rounds.", "warn")
		return false
	spend_cost({"scrap": 10, "alloy": 4})
	player["ammo"] = int(player["ammo"]) + 24
	push_notification("Pressed +24 Brass Rounds.", "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func craft_or_equip_armor(aid: String) -> bool:
	var unlocked: Array = player["unlocked_armors"]
	var spec: Dictionary = GameData.ARMOR_SPECS[aid]
	if aid in unlocked:
		player["armor"] = aid
		recompute_crawler_caps()
		push_notification("Equipped %s." % String(spec["name"]), "info")
		emit_event("ui_sound", {"kind": "hit"})
		return true
	if not can_afford(spec["cost"]):
		push_notification("Insufficient materials for %s." % String(spec["name"]), "warn")
		return false
	spend_cost(spec["cost"])
	unlocked.append(aid)
	player["armor"] = aid
	recompute_crawler_caps()
	player["health"] = float(player["max_health"])
	stats["items_crafted"] = int(stats["items_crafted"]) + 1
	push_notification("Forged & equipped %s!" % String(spec["name"]), "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func forge_hull_plating() -> bool:
	if not can_afford({"scrap": 14, "alloy": 5}):
		push_notification("Need 14 Scrap + 5 Alloy for Reinforced Hull Plating.", "warn")
		return false
	spend_cost({"scrap": 14, "alloy": 5})
	crawler["hull"] = minf(float(crawler["max_hull"]), float(crawler["hull"]) + 95.0)
	push_notification("Bolted Reinforced Hull Plating (+95 Hull).", "good")
	emit_event("ui_sound", {"kind": "build"})
	return true

func trade_buy(item_id: String) -> bool:
	for ti in GameData.TRADE_ITEMS:
		if ti["id"] != item_id:
			continue
		var price: int = int(ti["buy"])
		if int(crawler["credits"]) < price:
			push_notification("Not enough Credits.", "warn")
			return false
		crawler["credits"] = int(crawler["credits"]) - price
		var b: float = float(ti["batch"])
		match String(ti["resource"]):
			"water": crawler["water_reserve"] = minf(float(crawler["max_water_reserve"]), float(crawler["water_reserve"]) + b)
			"food": crawler["food_reserve"] = minf(float(crawler["max_food_reserve"]), float(crawler["food_reserve"]) + b)
			"fuel": crawler["fuel"] = minf(float(crawler["max_fuel"]), float(crawler["fuel"]) + b)
			"biofuel": crawler["biofuel"] = minf(float(crawler["max_biofuel"]), float(crawler["biofuel"]) + b)
			"scrap": crawler["scrap"] = minf(float(crawler["max_scrap"]), float(crawler["scrap"]) + b)
			"timber": crawler["timber"] = float(crawler["timber"]) + b
			"alloy": crawler["alloy"] = float(crawler["alloy"]) + b
			"cloth": crawler["cloth"] = float(crawler["cloth"]) + b
			"ammo": player["ammo"] = int(player["ammo"]) + int(b)
			"medkit": player["medkits"] = int(player["medkits"]) + int(b)
			"relic": crawler["relics"] = int(crawler["relics"]) + int(b)
		stats["trades_completed"] = int(stats["trades_completed"]) + 1
		push_notification("Bought %s (-%d Cr)." % [String(ti["name"]), price], "good")
		emit_event("ui_sound", {"kind": "coin"})
		return true
	return false

func trade_sell(item_id: String) -> bool:
	for ti in GameData.TRADE_ITEMS:
		if ti["id"] != item_id:
			continue
		var sell_price: int = int(ti["sell"])
		if sell_price <= 0:
			return false
		var b: float = float(ti["batch"])
		match String(ti["resource"]):
			"water":
				if float(crawler["water_reserve"]) < b: return false
				crawler["water_reserve"] = float(crawler["water_reserve"]) - b
			"food":
				if float(crawler["food_reserve"]) < b: return false
				crawler["food_reserve"] = float(crawler["food_reserve"]) - b
			"fuel":
				if float(crawler["fuel"]) < b: return false
				crawler["fuel"] = float(crawler["fuel"]) - b
			"biofuel":
				if float(crawler["biofuel"]) < b: return false
				crawler["biofuel"] = float(crawler["biofuel"]) - b
			"scrap":
				if float(crawler["scrap"]) < b: return false
				crawler["scrap"] = float(crawler["scrap"]) - b
			"timber":
				if float(crawler["timber"]) < b: return false
				crawler["timber"] = float(crawler["timber"]) - b
			"alloy":
				if float(crawler["alloy"]) < b: return false
				crawler["alloy"] = float(crawler["alloy"]) - b
			"cloth":
				if float(crawler["cloth"]) < b: return false
				crawler["cloth"] = float(crawler["cloth"]) - b
			"relic":
				if int(crawler["relics"]) < int(b): return false
				crawler["relics"] = int(crawler["relics"]) - int(b)
			_:
				return false
		crawler["credits"] = int(crawler["credits"]) + sell_price
		stats["trades_completed"] = int(stats["trades_completed"]) + 1
		push_notification("Sold %s (+%d Cr)." % [String(ti["name"]), sell_price], "good")
		emit_event("ui_sound", {"kind": "coin"})
		return true
	return false

func drink_water() -> bool:
	# Check pocket canteen if far from Crawler or reserve empty
	if float(crawler["water_reserve"]) < 6.0:
		for it in pockets["items"]:
			if it["kind"] == "canteen" or it["kind"] == "water":
				return use_grid_item(pockets, it["id"])
		push_notification("Water reserves depleted! Condense or buy water.", "warn")
		return false
	var drink: float = minf(28.0, 100.0 - float(player["hydration"]))
	if drink < 1.0:
		push_notification("Already fully hydrated.", "info")
		return false
	var cost: float = maxf(4.0, round(drink * 0.45))
	crawler["water_reserve"] = maxf(0.0, float(crawler["water_reserve"]) - cost)
	player["hydration"] = minf(100.0, float(player["hydration"]) + drink)
	push_notification("Drank water (+%.0f%% Hydration)." % drink, "good")
	emit_event("ui_sound", {"kind": "loot"})
	return true

func eat_food() -> bool:
	var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
	var d_rig: float = Vector2(float(player["x"]) - float(crawler["x"]), float(player["z"]) - float(crawler["z"])).length()
	if (not bool(player["on_crawler"]) and d_rig > half_l + 24.0) or float(crawler["food_reserve"]) < 6.0:
		for it in pockets["items"]:
			if it["kind"] == "food":
				return use_grid_item(pockets, it["id"])
		push_notification("No rations available! Scavenge food or return to Crawler.", "warn")
		return false
	var eat: float = minf(34.0, 100.0 - float(player["nutrition"]))
	if eat < 1.0:
		push_notification("Already well fed.", "info")
		return false
	var cost: float = maxf(5.0, round(eat * 0.45))
	crawler["food_reserve"] = maxf(0.0, float(crawler["food_reserve"]) - cost)
	player["nutrition"] = minf(100.0, float(player["nutrition"]) + eat)
	player["health"] = minf(float(player["max_health"]), float(player["health"]) + 6.0)
	push_notification("Ate rations (+%.0f%% Food, +6 HP)." % eat, "good")
	emit_event("ui_sound", {"kind": "loot"})
	return true

func use_medkit() -> bool:
	if int(player["medkits"]) <= 0:
		for it in pockets["items"]:
			if it["kind"] == "medkit":
				return use_grid_item(pockets, it["id"])
		push_notification("No Field Medkits left!", "warn")
		return false
	if float(player["health"]) >= float(player["max_health"]) - 0.5:
		push_notification("Health is already full.", "info")
		return false
	player["medkits"] = int(player["medkits"]) - 1
	player["health"] = minf(float(player["max_health"]), float(player["health"]) + 45.0)
	push_notification("Applied Field Medkit (+45 HP).", "good")
	emit_event("ui_sound", {"kind": "loot"})
	return true

func use_grid_item(container: Dictionary, item_id: String) -> bool:
	var target: Dictionary = {}
	for it in container["items"]:
		if it["id"] == item_id:
			target = it
			break
	if target.is_empty():
		return false
	match String(target["kind"]):
		"water":
			var take: int = mini(10, int(target["qty"]))
			target["qty"] = int(target["qty"]) - take
			player["hydration"] = minf(100.0, float(player["hydration"]) + 40.0)
			push_notification("Drank from Water Jug (+40% Hydration).", "good")
		"food":
			var take: int = mini(10, int(target["qty"]))
			target["qty"] = int(target["qty"]) - take
			player["nutrition"] = minf(100.0, float(player["nutrition"]) + 38.0)
			player["health"] = minf(float(player["max_health"]), float(player["health"]) + 8.0)
			push_notification("Ate Field Rations (+38% Food, +8 HP).", "good")
		"canteen":
			target["qty"] = int(target["qty"]) - 1
			player["hydration"] = minf(100.0, float(player["hydration"]) + 32.0)
			push_notification("Drank Pocket Flask (+32% Hydration).", "good")
		"medkit":
			target["qty"] = int(target["qty"]) - 1
			player["health"] = minf(float(player["max_health"]), float(player["health"]) + 45.0)
			push_notification("Used Field Trauma Kit (+45 HP).", "good")
		"ammo":
			player["ammo"] = int(player["ammo"]) + int(target["qty"])
			push_notification("Loaded +%d rounds into reserve." % int(target["qty"]), "good")
			target["qty"] = 0
		"credits":
			crawler["credits"] = int(crawler["credits"]) + int(target["qty"])
			push_notification("Collected +%d Wasteland Credits." % int(target["qty"]), "good")
			target["qty"] = 0
		_:
			return false
	if int(target["qty"]) <= 0:
		GridInventory.remove_item_by_id(container, item_id)
	emit_event("ui_sound", {"kind": "loot"})
	return true

func deploy_worn_backpack() -> bool:
	if worn_backpack.is_empty():
		push_notification("You aren't wearing a backpack.", "warn")
		return false
	var fwd_x: float = -sin(float(player["yaw"])) * 1.55
	var fwd_z: float = -cos(float(player["yaw"])) * 1.55
	var wx: float = float(player["x"]) + fwd_x
	var wz: float = float(player["z"]) + fwd_z
	var on_rig: bool = bool(player["on_crawler"])
	var lx: float = 0.0
	var ly: float = GameData.DECK_HEIGHT
	var lz: float = 0.0
	var wy: float = TerrainMath.get_height(wx, wz)

	if on_rig:
		var loc: Vector3 = world_to_local(wx, float(player["y"]), wz)
		var half_w: float = GameData.get_deck_half_w(int(crawler["cols"]))
		var half_l: float = GameData.get_deck_half_l(int(crawler["rows"]))
		lx = clampf(loc.x, -(half_w - 0.8), half_w - 0.8)
		lz = clampf(loc.z, -(half_l + GameData.BOW_APRON - 0.8), half_l - 0.8)
		var wp: Vector3 = local_to_world(lx, GameData.DECK_HEIGHT, lz)
		wx = wp.x; wy = wp.y; wz = wp.z

	var pid: String = "dp_%d" % _next_pack_id
	_next_pack_id += 1
	deployed_backpacks.append({
		"id": pid,
		"container": worn_backpack,
		"x": wx, "y": wy, "z": wz,
		"yaw": float(player["yaw"]),
		"on_crawler": on_rig,
		"local_x": lx, "local_y": ly, "local_z": lz,
		"local_yaw": float(player["yaw"]) - float(crawler["yaw"]),
		"is_player_pack": true,
	})
	worn_backpack = {}
	active_ground_pack_id = pid
	push_notification("Deployed backpack! (+5% agility unencumbered. Press [E] to pack or wear.)", "info")
	emit_event("ui_sound", {"kind": "hit"})
	return true

func equip_or_swap_backpack(dp_id: String) -> bool:
	var idx: int = -1
	for i in range(deployed_backpacks.size()):
		if deployed_backpacks[i]["id"] == dp_id:
			idx = i
			break
	if idx == -1:
		return false
	var dp: Dictionary = deployed_backpacks[idx]
	var dist: float = Vector2(float(player["x"]) - float(dp["x"]), float(player["z"]) - float(dp["z"])).length()
	if dist > 7.0:
		push_notification("Move closer to equip that backpack.", "warn")
		return false
	if worn_backpack.is_empty():
		worn_backpack = dp["container"]
		deployed_backpacks.remove_at(idx)
		if active_ground_pack_id == dp_id:
			active_ground_pack_id = ""
		push_notification("Strapped on %s." % String(worn_backpack["name"]), "good")
	else:
		var old_pack: Dictionary = worn_backpack
		worn_backpack = dp["container"]
		dp["container"] = old_pack
		dp["is_player_pack"] = false
		push_notification("Swapped into %s!" % String(worn_backpack["name"]), "good")
	emit_event("ui_sound", {"kind": "loot"})
	return true

func open_cache_node(node: Dictionary) -> void:
	if bool(node["harvested"]):
		return
	if node["cache_container"].is_empty():
		node["cache_container"] = GridInventory.populate_cache_container(node, count_completed_modules("cargo"))
	active_cache_node_id = node["id"]
	active_corpse_id = ""
	cargo_locker_open = false
	mode = "inventory"
	emit_event("ui_sound", {"kind": "loot"})

func get_corpse_by_id(cid: String) -> Dictionary:
	for c in corpse_loots:
		if String(c["id"]) == cid:
			return c
	return {}

func open_corpse_loot(corpse: Dictionary) -> void:
	if bool(corpse.get("looted", false)):
		return
	active_corpse_id = String(corpse["id"])
	active_cache_node_id = ""
	cargo_locker_open = false
	mode = "inventory"
	emit_event("ui_sound", {"kind": "loot"})

func check_corpse_emptied(cid: String) -> void:
	for c in corpse_loots:
		if String(c["id"]) == cid and not bool(c["looted"]):
			if c["container"].has("items") and c["container"]["items"].is_empty():
				c["looted"] = true
				stats["corpses_looted"] = int(stats.get("corpses_looted", 0)) + 1
				if active_corpse_id == cid:
					active_corpse_id = ""
				push_notification("Fully looted %s!" % String(c["name"]), "good")
			break

func loot_all_from_container(src_cont: Dictionary) -> int:
	# Transfers every item possible from a corpse/cache into worn backpack or belt pockets (credits/ammo direct-claimed!)
	if src_cont.is_empty() or not src_cont.has("items"):
		return 0
	var moved: int = 0
	var items: Array = src_cont["items"]
	for i in range(items.size() - 1, -1, -1):
		var it: Dictionary = items[i]
		var kind: String = String(it["kind"])
		var iid: String = String(it["id"])
		if kind == "credits":
			crawler["credits"] = int(crawler["credits"]) + int(it["qty"])
			items.remove_at(i)
			moved += 1
			continue
		if kind == "ammo":
			player["ammo"] = int(player["ammo"]) + int(it["qty"])
			items.remove_at(i)
			moved += 1
			continue
		var transferred: bool = false
		if not worn_backpack.is_empty() and GridInventory.quick_transfer_item(src_cont, iid, worn_backpack):
			transferred = true
		elif GridInventory.quick_transfer_item(src_cont, iid, pockets):
			transferred = true
		if transferred:
			moved += 1
	if moved > 0:
		emit_event("ui_sound", {"kind": "loot"})
		if active_corpse_id != "":
			check_corpse_emptied(active_corpse_id)
		if active_cache_node_id != "":
			check_cache_emptied(active_cache_node_id)
	return moved

func check_cache_emptied(node_id: String) -> void:
	for n in nodes:
		if n["id"] == node_id and not bool(n["harvested"]):
			if n["cache_container"].has("items") and n["cache_container"]["items"].is_empty():
				n["harvested"] = true
				n["respawn_timer"] = GameData.NODE_RESPAWN_SEC
				stats["caches_harvested"] = int(stats["caches_harvested"]) + 1
				push_notification("Supply cache fully scavenged!", "good")
				_check_poi_all_nodes_looted(String(n["poi_id"]))
			break

func _check_poi_all_nodes_looted(poi_id: String) -> void:
	if poi_id == "":
		return
	for n in nodes:
		if n["poi_id"] == poi_id and not bool(n["harvested"]):
			return
	for poi in pois:
		if poi["id"] == poi_id:
			if poi["kind"] == "town" or poi["kind"] == "outpost":
				if not bool(poi["cleared"]):
					poi["cleared"] = true
					var rew: Dictionary = poi["clear_reward"]
					crawler["credits"] = int(crawler["credits"]) + int(rew["credits"])
					crawler["fuel"] = minf(float(crawler["max_fuel"]), float(crawler["fuel"]) + float(rew["fuel"]))
					crawler["scrap"] = minf(float(crawler["max_scrap"]), float(crawler["scrap"]) + float(rew["scrap"]))
					push_notification("All caches at %s collected! Bonus +%d Cr!" % [String(poi["name"]), int(rew["credits"])], "good")
					emit_event("victory_fanfare", {})
			else:
				crawler["credits"] = int(crawler["credits"]) + 45
				crawler["scrap"] = minf(float(crawler["max_scrap"]), float(crawler["scrap"]) + 25.0)
				push_notification("Cleared every supply cache at %s (+45 Cr, +25 Scrap)!" % String(poi["name"]), "good")
			break

func offload_container_to_crawler(container: Dictionary) -> int:
	if container.is_empty():
		return 0
	var moved_stacks: int = 0
	var items: Array = container["items"]
	for i in range(items.size() - 1, -1, -1):
		var it: Dictionary = items[i]
		var spec: Dictionary = GameData.GRID_ITEM_SPECS[it["kind"]]
		if not bool(spec["depositable"]):
			continue
		var qty: int = int(it["qty"])
		var taken: int = qty
		match String(it["kind"]):
			"scrap":
				var sp: float = maxf(0.0, float(crawler["max_scrap"]) - float(crawler["scrap"]))
				taken = mini(qty, int(floor(sp)))
				crawler["scrap"] = float(crawler["scrap"]) + float(taken)
			"timber": crawler["timber"] = float(crawler["timber"]) + float(taken)
			"alloy": crawler["alloy"] = float(crawler["alloy"]) + float(taken)
			"cloth": crawler["cloth"] = float(crawler["cloth"]) + float(taken)
			"credits": crawler["credits"] = int(crawler["credits"]) + taken
			"fuel":
				var sp: float = maxf(0.0, float(crawler["max_fuel"]) - float(crawler["fuel"]))
				taken = mini(qty, int(floor(sp)))
				crawler["fuel"] = float(crawler["fuel"]) + float(taken)
			"biofuel":
				var sp: float = maxf(0.0, float(crawler["max_biofuel"]) - float(crawler["biofuel"]))
				taken = mini(qty, int(floor(sp)))
				crawler["biofuel"] = float(crawler["biofuel"]) + float(taken)
			"water":
				var sp: float = maxf(0.0, float(crawler["max_water_reserve"]) - float(crawler["water_reserve"]))
				taken = mini(qty, int(floor(sp)))
				crawler["water_reserve"] = float(crawler["water_reserve"]) + float(taken)
			"food":
				var sp: float = maxf(0.0, float(crawler["max_food_reserve"]) - float(crawler["food_reserve"]))
				taken = mini(qty, int(floor(sp)))
				crawler["food_reserve"] = float(crawler["food_reserve"]) + float(taken)
			"relic":
				crawler["relics"] = int(crawler["relics"]) + taken
				crawler["credits"] = int(crawler["credits"]) + taken * 25
		if taken > 0:
			moved_stacks += 1
			it["qty"] = qty - taken
			if int(it["qty"]) <= 0:
				items.remove_at(i)
	if moved_stacks > 0:
		push_notification("Offloaded %d cargo stacks into Crawler stores!" % moved_stacks, "good")
		emit_event("ui_sound", {"kind": "loot"})
	return moved_stacks

func _sync_quests() -> void:
	for q in quests:
		match String(q["id"]):
			"first_crawl": q["progress"] = int(stats["buildings_completed"])
			"scavenge_wrecks": q["progress"] = int(stats["caches_harvested"])
			"forge_gear": q["progress"] = int(stats["items_crafted"])
			"outpost_trade": q["progress"] = int(stats["trades_completed"])
			"hunt_threats": q["progress"] = int(stats["enemies_defeated"])
			"expand_chassis": q["progress"] = int(crawler["tier"])
			"colossus_tier": q["progress"] = int(crawler["tier"])

func claim_quest(qid: String) -> bool:
	for q in quests:
		if q["id"] == qid and not bool(q["claimed"]) and int(q["progress"]) >= int(q["target"]):
			q["claimed"] = true
			var r: Dictionary = q["reward"]
			crawler["credits"] = int(crawler["credits"]) + int(r["credits"])
			crawler["scrap"] = minf(float(crawler["max_scrap"]), float(crawler["scrap"]) + float(r["scrap"]))
			crawler["fuel"] = minf(float(crawler["max_fuel"]), float(crawler["fuel"]) + float(r["fuel"]))
			crawler["relics"] = int(crawler["relics"]) + int(r["relics"])
			push_notification("Contract Claimed: %s (+%d Cr, +%d Scrap, +%dL Gas)!" % [String(q["title"]), int(r["credits"]), int(r["scrap"]), int(r["fuel"])], "good")
			emit_event("victory_fanfare", {})
			return true
	return false

# ─── JSON Save / Load (Bonus Native Godot Persistence!) ───────────────────────

func save_to_disk() -> bool:
	var payload := {
		"version": "2.6.0",
		"time_of_day": time_of_day,
		"days_elapsed": days_elapsed,
		"crawler": crawler,
		"player": player,
		"weather": weather,
		"stats": stats,
		"modules": modules,
		"pockets": pockets,
		"worn_backpack": worn_backpack,
		"deployed_backpacks": deployed_backpacks,
		"corpse_loots": corpse_loots,
		"engine_stations": engine_stations,
		"ladders": ladders,
		"quests": quests,
	}
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(payload, "  "))
	f.close()
	push_notification("Expedition progress saved.", "good")
	return true

func load_from_disk() -> bool:
	if not FileAccess.file_exists(SAVE_PATH):
		return false
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	if f == null:
		return false
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	if typeof(parsed) != TYPE_DICTIONARY:
		return false
	time_of_day = float(parsed.get("time_of_day", 0.28))
	days_elapsed = int(parsed.get("days_elapsed", 1))
	crawler.merge(parsed.get("crawler", {}), true)
	crawler["crippled"] = float(crawler.get("hull", 0.0)) <= 0.0
	crawler["rudder"] = float(crawler.get("rudder", 0.0))
	player.merge(parsed.get("player", {}), true)
	weather.merge(parsed.get("weather", {}), true)
	stats.merge(parsed.get("stats", {}), true)
	if parsed.has("modules"):
		modules.clear()
		for m in parsed["modules"]:
			if typeof(m) == TYPE_DICTIONARY:
				if not m.has("broken"):
					m["broken"] = bool(m.get("completed", false)) and float(m.get("hp", 1.0)) <= 0.0
				if not m.has("repair_progress"):
					m["repair_progress"] = 0.0
				if not m.has("repair_time"):
					m["repair_time"] = get_module_repair_time(m)
				if not m.has("parts_committed"):
					m["parts_committed"] = false
				modules.append(m)
	if parsed.has("pockets"):
		pockets = parsed["pockets"]
	if parsed.has("worn_backpack"):
		worn_backpack = parsed["worn_backpack"]
	if parsed.has("deployed_backpacks"):
		deployed_backpacks.clear()
		for dp in parsed["deployed_backpacks"]:
			deployed_backpacks.append(dp)
	if parsed.has("corpse_loots"):
		corpse_loots.clear()
		for cl in parsed["corpse_loots"]:
			corpse_loots.append(cl)
	recompute_crawler_caps()
	init_ladders()
	if parsed.has("ladders"):
		for saved_ld in parsed["ladders"]:
			for ld in ladders:
				if String(ld["id"]) == String(saved_ld.get("id", "")):
					ld["retracted"] = bool(saved_ld.get("retracted", false))
					ld["deploy_anim"] = 0.0 if bool(ld["retracted"]) else 1.0
	init_engine_room()
	if parsed.has("engine_stations"):
		for saved_st in parsed["engine_stations"]:
			for st in engine_stations:
				if String(st["id"]) == String(saved_st.get("id", "")):
					st["hp"] = float(saved_st.get("hp", st["max_hp"]))
					st["damaged"] = bool(saved_st.get("damaged", false))
					st["broken"] = bool(saved_st.get("broken", float(st["hp"]) <= 0.0))
					st["parts_committed"] = bool(saved_st.get("parts_committed", false))
					st["fire"] = bool(saved_st.get("fire", false))
					st["breach"] = bool(saved_st.get("breach", false))
					st["repair_progress"] = float(saved_st.get("repair_progress", 0.0))
					st["repair_time"] = float(saved_st.get("repair_time", get_engine_station_repair_time(st)))
	init_articulated_suspension()
	emit_event("chassis_upgraded", {})
	emit_event("modules_changed", {})
	push_notification("Expedition save loaded (Day %d)." % days_elapsed, "good")
	return true
