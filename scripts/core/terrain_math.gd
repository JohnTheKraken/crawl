class_name TerrainMath
extends RefCounted

## Exact 7.2km rolling-dune heightfield, slope sampling, 7 scenic mesas,
## 75 deterministic desert props, and all 9 named POIs for CRAWL.

const SCENIC_MESAS: Array[Dictionary] = [
	{"x": -2320.0, "z": -2060.0, "radius": 210.0, "height": 124.0, "seed": 11},
	{"x": 2480.0, "z": -2140.0, "radius": 240.0, "height": 142.0, "seed": 23},
	{"x": 2380.0, "z": 2240.0, "radius": 225.0, "height": 132.0, "seed": 37},
	{"x": -2460.0, "z": 2180.0, "radius": 255.0, "height": 146.0, "seed": 51},
	{"x": 0.0, "z": -2880.0, "radius": 265.0, "height": 138.0, "seed": 67},
	{"x": 2940.0, "z": 240.0, "radius": 195.0, "height": 112.0, "seed": 83},
	{"x": -2920.0, "z": -420.0, "radius": 215.0, "height": 122.0, "seed": 97},
]

static func hash2d(x: float, z: float) -> float:
	var s: float = sin(x * 127.1 + z * 311.7) * 43758.5453123
	return s - floor(s)

static func smooth_noise(x: float, z: float) -> float:
	var ix: float = floor(x)
	var iz: float = floor(z)
	var fx: float = x - ix
	var fz: float = z - iz
	var ux: float = fx * fx * (3.0 - 2.0 * fx)
	var uz: float = fz * fz * (3.0 - 2.0 * fz)
	var a: float = hash2d(ix, iz)
	var b: float = hash2d(ix + 1.0, iz)
	var c: float = hash2d(ix, iz + 1.0)
	var d: float = hash2d(ix + 1.0, iz + 1.0)
	return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz

static func get_height(x: float, z: float) -> float:
	var dist: float = sqrt(x * x + z * z)
	var macro_low: float = (smooth_noise(x * 0.00085 + 11.4, z * 0.00085 - 6.7) - 0.5) * 58.0
	var macro_mid: float = (smooth_noise(x * 0.0019 - 23.1, z * 0.0019 + 14.8) - 0.5) * 24.0
	var wind_coord: float = x * 0.0054 + z * 0.0036
	var cross_coord: float = -x * 0.0028 + z * 0.0058
	var rolling_swell: float = sin(wind_coord) * 14.5 + cos(cross_coord * 0.82) * 9.5
	var crest_wave: float = sin(wind_coord * 1.65 + smooth_noise(x * 0.0035, z * 0.0035) * 1.8)
	var dune_ridges: float = (1.0 - abs(crest_wave)) * 9.2
	var ripples: float = sin(x * 0.014 - z * 0.011) * 2.1
	var spawn_flat: float = clampf((dist - 115.0) / 170.0, 0.0, 1.0)
	var rim_lift: float = 0.0
	if dist > GameData.WORLD_RADIUS - 400.0:
		var t: float = minf(1.0, (dist - (GameData.WORLD_RADIUS - 400.0)) / 420.0)
		rim_lift = t * t * 98.0
	return (macro_low + macro_mid + rolling_swell + dune_ridges + ripples) * (0.06 + 0.94 * spawn_flat) + rim_lift

static func get_normal(x: float, z: float, eps: float = 2.0) -> Vector3:
	var h_l: float = get_height(x - eps, z)
	var h_r: float = get_height(x + eps, z)
	var h_d: float = get_height(x, z - eps)
	var h_u: float = get_height(x, z + eps)
	return Vector3(h_l - h_r, 2.0 * eps, h_d - h_u).normalized()

static func get_crawler_slope(cx: float, cz: float, yaw: float, half_w: float, half_l: float) -> Dictionary:
	var cos_y: float = cos(yaw)
	var sin_y: float = sin(yaw)
	# Forward is -Z in local space: world offset ( -sin(yaw)*L, -cos(yaw)*L )?
	# Matching localToWorld(lx, ly, lz): wx = cx + lx*cos(yaw) + lz*sin(yaw), wz = cz - lx*sin(yaw) + lz*cos(yaw)
	# Front is lz = -half_l -> wx = cx - half_l*sin(yaw), wz = cz - half_l*cos(yaw)
	var fx: float = cx - half_l * sin_y
	var fz: float = cz - half_l * cos_y
	var bx: float = cx + half_l * sin_y
	var bz: float = cz + half_l * cos_y
	var rx: float = cx + half_w * cos_y
	var rz: float = cz - half_w * sin_y
	var lx: float = cx - half_w * cos_y
	var lz: float = cz + half_w * sin_y

	var h_f: float = get_height(fx, fz)
	var h_b: float = get_height(bx, bz)
	var h_r: float = get_height(rx, rz)
	var h_l: float = get_height(lx, lz)
	var h_c: float = get_height(cx, cz)
	var avg_y: float = (h_f + h_b + h_r + h_l + 2.0 * h_c) / 6.0
	var center_y: float = maxf(avg_y, h_c - 1.2)
	var pitch: float = clampf(atan2(h_f - h_b, 2.0 * half_l), -0.22, 0.22)
	var roll: float = clampf(atan2(h_l - h_r, 2.0 * half_w), -0.20, 0.20)
	return {"y": center_y, "pitch": pitch, "roll": roll}

static func create_initial_pois() -> Array[Dictionary]:
	return [
		{
			"id": "town_ironspire", "name": "Ironspire Free City", "kind": "town",
			"subtitle": "Walled Basin Trade Metropolis", "threat": "SAFE HAVEN",
			"lore": "Built around a pre-collapse geothermal borewell, Ironspire shelters 400 mechanics, water-barons, and crawler crews behind 12-meter sandstone ramparts.",
			"x": 1520.0, "z": -580.0, "radius": 95.0, "discovered": true, "cleared": false,
			"boss_name": "", "clear_reward": {"credits": 120, "fuel": 28, "scrap": 55, "relics": 0},
			"color": Color(0.96, 0.78, 0.34),
		},
		{
			"id": "outpost_rustgate", "name": "Rustgate Waystation", "kind": "outpost",
			"subtitle": "Frontier Fuel & Salvage Broker", "threat": "SAFE HAVEN",
			"lore": "A fortified relay bunker and radio tower guarding the northern salt flats. Independent brokers trade diesel, ammo, and clean water for basin salvage.",
			"x": 410.0, "z": -760.0, "radius": 38.0, "discovered": true, "cleared": false,
			"boss_name": "", "clear_reward": {"credits": 60, "fuel": 18, "scrap": 30, "relics": 0},
			"color": Color(0.45, 0.88, 0.56),
		},
		{
			"id": "caravan_salt", "name": "Stranded Salt Caravan", "kind": "caravan",
			"subtitle": "Overturned Supply Convoy", "threat": "CONTESTED",
			"lore": "Three armored salt-wagons ambushed by Stalkers mid-crossing. Their rations, water casks, and canvas tarps still lie scattered in the lee of the wagons.",
			"x": -260.0, "z": -280.0, "radius": 36.0, "discovered": true, "cleared": false,
			"boss_name": "Dune Stalker Alpha", "clear_reward": {"credits": 85, "fuel": 24, "scrap": 45, "relics": 0},
			"color": Color(0.92, 0.64, 0.28),
		},
		{
			"id": "raid_jackal", "name": "Jackal Ambush Wreckage", "kind": "raid_site",
			"subtitle": "Smoldering Skiff Killzone", "threat": "HOSTILE",
			"lore": "Black smoke marks a fresh highwayman ambush. Jackal raiders pick through a burned convoy while their gun-skiff circles the perimeter.",
			"x": 220.0, "z": -1460.0, "radius": 34.0, "discovered": false, "cleared": false,
			"boss_name": "\"Jackal\" Skiff Gunner", "clear_reward": {"credits": 130, "fuel": 34, "scrap": 65, "relics": 1},
			"color": Color(0.95, 0.42, 0.24),
		},
		{
			"id": "fortress_irongate", "name": "Iron-Gate Citadel", "kind": "fortress",
			"subtitle": "Warlord Stronghold", "threat": "EXTREME",
			"lore": "A brutal four-walled scrap fortress commanded by Warlord Korr the Ironclad. Its keep hoards pre-collapse Relic cores and pressurized diesel vaults.",
			"x": -1540.0, "z": -2200.0, "radius": 68.0, "discovered": false, "cleared": false,
			"boss_name": "Warlord Korr the Ironclad", "clear_reward": {"credits": 240, "fuel": 55, "scrap": 110, "relics": 2},
			"color": Color(0.96, 0.22, 0.20),
		},
		{
			"id": "camp_scorch", "name": "Scorch-Track Holdout", "kind": "raider_camp",
			"subtitle": "Palisaded Raider Outpost", "threat": "HOSTILE",
			"lore": "Captain Vex's ring-walled desert redoubt overlooking the southern dunes. Expect rapid skiff patrols and entrenched riflemen.",
			"x": -1180.0, "z": 2020.0, "radius": 38.0, "discovered": false, "cleared": false,
			"boss_name": "Scorch Captain Vex", "clear_reward": {"credits": 165, "fuel": 46, "scrap": 80, "relics": 1},
			"color": Color(0.94, 0.36, 0.22),
		},
		{
			"id": "cave_whisper", "name": "Whispering Basalt Cavern", "kind": "cave",
			"subtitle": "Natural Haboob Shelter & Den", "threat": "CONTESTED",
			"lore": "Volcanic basalt arches carve a wind-proof grotto fed by cool mineral seepage. Dune Stalkers nest inside—clear them to claim a safe storm refuge.",
			"x": -960.0, "z": -520.0, "radius": 30.0, "discovered": false, "cleared": false,
			"boss_name": "Brood Matriarch Stalker", "clear_reward": {"credits": 115, "fuel": 20, "scrap": 55, "relics": 1},
			"color": Color(0.46, 0.72, 0.94),
		},
		{
			"id": "wreck_mammoth", "name": "Hulk of the \"Red Mammoth\"", "kind": "wreck",
			"subtitle": "Derelict Mk V Leviathan", "threat": "HOSTILE",
			"lore": "The sun-bleached carcass of a colossal Mk V Crawler swallowed by a century-old haboob. Scavenger barons strip its hull ribs for high-grade alloy.",
			"x": -2220.0, "z": -440.0, "radius": 40.0, "discovered": false, "cleared": false,
			"boss_name": "Wreck-Baron Scrapper", "clear_reward": {"credits": 185, "fuel": 38, "scrap": 95, "relics": 1},
			"color": Color(0.88, 0.48, 0.22),
		},
		{
			"id": "oasis_mirage", "name": "Amber Spring Oasis", "kind": "oasis",
			"subtitle": "Palm-Ringed Alkali Spring", "threat": "CONTESTED",
			"lore": "Date palms cluster around a rare surface aquifer in the western basin. Rich in fresh water, timber, and game—guarded by a territorial Dune-Bull Stalker.",
			"x": -1340.0, "z": 280.0, "radius": 30.0, "discovered": false, "cleared": false,
			"boss_name": "Oasis Dune-Bull Stalker", "clear_reward": {"credits": 95, "fuel": 18, "scrap": 40, "relics": 0},
			"color": Color(0.32, 0.86, 0.64),
		},
	]

static func generate_scenic_props(pois: Array[Dictionary]) -> Array[Dictionary]:
	var props: Array[Dictionary] = []
	for i in range(75):
		var angle: float = float(i) * 2.39996
		var dist: float = 280.0 + float((i * 359) % 2980)
		var px: float = cos(angle) * dist
		var pz: float = sin(angle) * dist
		var blocked: bool = false
		for poi in pois:
			var dx: float = px - float(poi["x"])
			var dz: float = pz - float(poi["z"])
			var min_d: float = float(poi["radius"]) + 45.0
			if dx * dx + dz * dz < min_d * min_d:
				blocked = true
				break
		if blocked:
			continue
		var py: float = get_height(px, pz)
		var kind: String = "rock"
		var rad: float = 2.2 + float(i % 5) * 1.92 # Small rocks (2.5m) pass under 6.0m keel; giant boulders (9-11m) crunch underbelly!
		if i % 10 == 0:
			kind = "ribs"
			rad = 5.5
		elif i % 8 == 0:
			kind = "pylon"
			rad = 0.9
		props.append({
			"id": i, "kind": kind, "x": px, "y": py, "z": pz,
			"radius": rad, "yaw": fmod(float(i) * 1.618, TAU),
		})
	return props

static func generate_initial_nodes(pois: Array[Dictionary]) -> Array[Dictionary]:
	var nodes: Array[Dictionary] = []
	var nid: int = 1
	var add_node := func(kind: String, amount: int, wx: float, wz: float, poi_id: String):
		nodes.append({
			"id": "node_%d" % nid,
			"kind": kind,
			"amount": amount,
			"x": wx,
			"y": get_height(wx, wz),
			"z": wz,
			"poi_id": poi_id,
			"harvested": false,
			"respawn_timer": 0.0,
			"cache_container": {},
		})
		nid += 1

	# 2 starter desert caches right near spawn (outside 128m x 128m Crawler footprint)
	add_node.call("scrap", 30, -138.0, -132.0, "")
	add_node.call("food", 26, 142.0, -124.0, "")

	# POI-specific node layouts
	var poi_nodes: Dictionary = {
		"town_ironspire": [
			["fuel", 34, -22, 18], ["food", 42, 24, 16], ["water", 52, -16, -24], ["scrap", 54, 28, -22],
			["alloy", 30, -34, -4], ["timber", 38, 36, 4], ["cloth", 32, -8, 34], ["relic", 1, 14, -34],
		],
		"outpost_rustgate": [["scrap", 26, 12, -10], ["water", 28, -12, 12]],
		"caravan_salt": [
			["fuel", 24, -10, 8], ["food", 34, 12, 6], ["timber", 26, -6, -12],
			["cloth", 22, 10, -10], ["water", 30, 0, 14],
		],
		"raid_jackal": [
			["fuel", 26, -11, 8], ["scrap", 42, 10, -9], ["alloy", 22, -8, -12],
			["food", 26, 12, 10], ["relic", 1, 2, -2],
		],
		"fortress_irongate": [
			["fuel", 42, -18, 12], ["alloy", 34, 18, 12], ["scrap", 62, -18, -14],
			["food", 40, 18, -14], ["water", 42, 0, 20], ["relic", 1, 0, -2],
		],
		"camp_scorch": [
			["fuel", 32, -9, 7], ["food", 32, 9, 8], ["alloy", 26, -8, -9],
			["cloth", 24, 10, -8], ["relic", 1, 0, 11],
		],
		"cave_whisper": [
			["water", 48, -4, 2], ["alloy", 26, 5, -3], ["food", 28, -6, -5], ["relic", 1, 1, -6],
		],
		"wreck_mammoth": [
			["scrap", 52, -14, 10], ["alloy", 28, 14, 8], ["fuel", 28, -12, -12],
			["cloth", 24, 12, -12], ["relic", 1, 0, 14],
		],
		"oasis_mirage": [
			["water", 56, -8, 6], ["food", 40, 8, 6], ["timber", 34, -8, -7], ["cloth", 22, 9, -7],
		],
	}

	for poi in pois:
		var pid: String = poi["id"]
		if poi_nodes.has(pid):
			for entry in poi_nodes[pid]:
				add_node.call(entry[0], entry[1], float(poi["x"]) + float(entry[2]), float(poi["z"]) + float(entry[3]), pid)

	# 11 deterministic lone desert caches
	var lone_kinds: Array[String] = ["scrap", "fuel", "timber", "water", "alloy", "food", "cloth", "scrap", "fuel", "timber", "relic"]
	var lone_amts: Array[int] = [36, 26, 30, 34, 20, 30, 24, 42, 28, 32, 1]
	for i in range(11):
		var ang: float = float(i) * 2.15 + 0.6
		var d: float = 480.0 + float((i * 419) % 2800)
		add_node.call(lone_kinds[i], lone_amts[i], cos(ang) * d, sin(ang) * d, "")

	return nodes

static func get_town_buildings() -> Array[Dictionary]:
	# 10 district building specs relative to town_ironspire center
	return [
		{"model": "world_town_hall", "x": 0.0, "z": -30.0, "hw": 11.0, "hd": 8.0, "h": 14.5, "rot": 0.0},
		{"model": "world_town_market", "x": -28.0, "z": -8.0, "hw": 9.0, "hd": 7.0, "h": 7.5, "rot": 0.0},
		{"model": "world_town_garage", "x": 30.0, "z": -10.0, "hw": 10.0, "hd": 8.0, "h": 9.5, "rot": 0.0},
		{"model": "world_town_watertower", "x": -34.0, "z": -32.0, "hw": 5.5, "hd": 5.5, "h": 16.5, "rot": 0.0},
		{"model": "world_town_inn", "x": -26.0, "z": 24.0, "hw": 9.5, "hd": 7.5, "h": 10.5, "rot": 0.0},
		{"model": "world_town_foundry", "x": 28.0, "z": 24.0, "hw": 10.0, "hd": 8.5, "h": 11.5, "rot": 0.0},
		{"model": "world_town_shop", "x": -10.0, "z": 28.0, "hw": 5.5, "hd": 4.8, "h": 6.5, "rot": 0.0},
		{"model": "world_town_shop", "x": 10.0, "z": 28.0, "hw": 5.5, "hd": 4.8, "h": 6.5, "rot": 0.0},
		{"model": "world_town_shop", "x": -32.0, "z": 8.0, "hw": 5.5, "hd": 4.8, "h": 6.5, "rot": PI * 0.5},
		{"model": "world_town_shop", "x": 32.0, "z": 8.0, "hw": 5.5, "hd": 4.8, "h": 6.5, "rot": -PI * 0.5},
	]
