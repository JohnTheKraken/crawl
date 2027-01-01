class_name GameData
extends RefCounted

## Static specifications and balance constants for CRAWL v1.0.0 (Godot 4.8).
## Maintains 100% parity with CRAWL v0.8.0 mechanics, dimensions, costs, and formulas.

const WORLD_RADIUS: float = 3600.0
const TILE_SIZE: float = 54.0 # 2x2 Mk I = 128m x 128m = 16,384 m^2 (~4.05 sq acres!)
const DECK_MARGIN: float = 10.0
const DECK_HEIGHT: float = 14.5 # Top deck surface above flat desert floor
const BELLY_FLOOR_Y: float = 7.4 # Walkable Belly Engine Room floor (5.2m headroom below upper deck)
const BELLY_KEEL_Y: float = 6.0 # Balanced 6.0m ground clearance (clears dunes, large boulders scrape!)
const BOW_APRON: float = 14.0
const RAMP_LENGTH: float = 32.0
const RAMP_HALF_WIDTH: float = 7.5
const LADDER_X_OFFSET: float = 11.6 # 2 front ladders + 2 rear ladders flanking Helm & Cargo Locker
const MODULE_SCALE: float = 2.6
const CANNON_SCALE: float = 3.55 # Colossal Blue Armored Siege Dome Cannon filling its node
const CANNON_MAX_YAW_RAD: float = PI * 0.25 # Strict 90-degree total firing arc (+-45 deg per node)
const CANNON_MIN_PITCH_RAD: float = -0.21 # -12 deg depression limit
const CANNON_MAX_PITCH_RAD: float = 0.66 # +38 deg elevation limit
const PLOT_PAD_HALF: float = TILE_SIZE * 0.5 - 6.0 # 21.0m -> 42m x 42m buildable node pad
const PLAYER_EYE_HEIGHT: float = 1.75
const PLAYER_RADIUS: float = 0.52
const DAY_DURATION_SEC: float = 720.0 # 12 real minutes per desert day
const NODE_RESPAWN_SEC: float = 600.0

const CHASSIS_TIERS: Array[Dictionary] = [
	{
		"tier": 1, "name": "Mk I — Sand Mule", "cols": 2, "rows": 2,
		"scrap": 0, "credits": 0, "relics": 0,
		"base_hull": 450.0, "base_fuel": 160.0, "base_water": 120.0, "base_scrap": 250.0,
		"speed_bonus": 1.00,
		"max_turn_rate": 0.088, "turn_accel": 0.036, "rudder_slew": 0.44,
	},
	{
		"tier": 2, "name": "Mk II — Dune Barge", "cols": 3, "rows": 2,
		"scrap": 130, "credits": 90, "relics": 1,
		"base_hull": 680.0, "base_fuel": 230.0, "base_water": 170.0, "base_scrap": 420.0,
		"speed_bonus": 1.05,
		"max_turn_rate": 0.070, "turn_accel": 0.026, "rudder_slew": 0.35,
	},
	{
		"tier": 3, "name": "Mk III — Bastion Crawler", "cols": 3, "rows": 3,
		"scrap": 240, "credits": 190, "relics": 2,
		"base_hull": 980.0, "base_fuel": 330.0, "base_water": 240.0, "base_scrap": 650.0,
		"speed_bonus": 1.08,
		"max_turn_rate": 0.055, "turn_accel": 0.019, "rudder_slew": 0.28,
	},
	{
		"tier": 4, "name": "Mk IV — Dreadnought Platform", "cols": 4, "rows": 3,
		"scrap": 390, "credits": 340, "relics": 4,
		"base_hull": 1350.0, "base_fuel": 460.0, "base_water": 320.0, "base_scrap": 950.0,
		"speed_bonus": 1.12,
		"max_turn_rate": 0.044, "turn_accel": 0.014, "rudder_slew": 0.23,
	},
	{
		"tier": 5, "name": "Mk V — Leviathan Sovereign", "cols": 4, "rows": 4,
		"scrap": 600, "credits": 550, "relics": 6,
		"base_hull": 1850.0, "base_fuel": 620.0, "base_water": 450.0, "base_scrap": 1400.0,
		"speed_bonus": 1.15,
		"max_turn_rate": 0.035, "turn_accel": 0.010, "rudder_slew": 0.19,
	},
]

const THROTTLE_SPECS: Dictionary = {
	-1: {"label": "REV", "speed": -1.1, "fuel_per_sec": 0.45},
	0: {"label": "STOP", "speed": 0.0, "fuel_per_sec": 0.0},
	1: {"label": "CREEP", "speed": 1.8, "fuel_per_sec": 0.28},
	2: {"label": "CRUISE", "speed": 3.3, "fuel_per_sec": 0.62},
	3: {"label": "FLANK", "speed": 5.0, "fuel_per_sec": 1.25},
}

const FUEL_MODE_ORDER: Array[String] = ["gasoline", "biofuel", "solar", "fusion"]

const FUEL_MODE_SPECS: Dictionary = {
	"gasoline": {
		"name": "Gasoline Diesel", "short": "GAS", "max_throttle": 3,
		"desc": "High-torque desert diesel. Belches towering black smoke clouds visible for kilometers.",
	},
	"biofuel": {
		"name": "Desert Bio-Fuel", "short": "BIO", "max_throttle": 2,
		"desc": "Brewed from Timber & Water. Supports CRUISE with heavy ash-brown exhaust clouds.",
	},
	"solar": {
		"name": "Solar Electric Drive", "short": "SOLAR", "max_throttle": 2,
		"desc": "Zero-smoke stealth electric drive! High sunlight efficiency & low horizon signature.",
	},
	"fusion": {
		"name": "Relic Fusion Core", "short": "FUSION", "max_throttle": 3,
		"desc": "Zero-smoke Old-World core. Ultra-efficient full FLANK speed with stealth horizon profile.",
	},
}

const MODULE_ORDER: Array[String] = [
	"cannon", "wall", "house", "armory", "smithy",
	"solar", "medbay", "condenser", "refinery", "cargo",
]

const MODULE_DEFS: Dictionary = {
	"cannon": {
		"id": "cannon", "name": "Blue Siege Cannon", "build_time": 60.0, "max_hp": 240.0,
		"cost": {"scrap": 45, "alloy": 12},
		"hull_bonus": 35.0, "fuel_bonus": 0.0, "water_bonus": 0.0, "scrap_bonus": 0.0,
		"shelter": false, "walk_in": false, "blocks_proj": true,
		"interact_prompt": "[E] Enter Siege Cannon Turret (90° Sector)",
		"summary": "Colossal 90°-sector armored dome cannon with tank vision-slit cabin.",
	},
	"wall": {
		"id": "wall", "name": "Quarter Bastion Wall", "build_time": 50.0, "max_hp": 420.0,
		"cost": {"scrap": 28, "timber": 14},
		"hull_bonus": 165.0, "fuel_bonus": 0.0, "water_bonus": 0.0, "scrap_bonus": 0.0,
		"shelter": true, "walk_in": false, "blocks_proj": true,
		"interact_prompt": "",
		"summary": "Orange reinforced blast floor + massive Red L-shaped steel walls shielding an entire quarter of the Crawler.",
	},
	"house": {
		"id": "house", "name": "Crew House", "build_time": 55.0, "max_hp": 190.0,
		"cost": {"timber": 24, "cloth": 14, "scrap": 20},
		"hull_bonus": 25.0, "fuel_bonus": 0.0, "water_bonus": 25.0, "scrap_bonus": 40.0,
		"shelter": true, "walk_in": true, "blocks_proj": true,
		"interact_prompt": "[E] Rest in Crew House (+HP/Water/Well-Rested)",
		"summary": "Walk-in quarters. Rest for 3m Well-Rested buff + passive deck healing.",
	},
	"armory": {
		"id": "armory", "name": "Armory", "build_time": 65.0, "max_hp": 220.0,
		"cost": {"scrap": 40, "alloy": 16, "timber": 10},
		"hull_bonus": 40.0, "fuel_bonus": 0.0, "water_bonus": 0.0, "scrap_bonus": 50.0,
		"shelter": true, "walk_in": true, "blocks_proj": true,
		"interact_prompt": "[E] Open Armory Workbench",
		"summary": "Craft 4 desert weapons & press fresh brass ammunition.",
	},
	"smithy": {
		"id": "smithy", "name": "Smithy Forge", "build_time": 65.0, "max_hp": 240.0,
		"cost": {"scrap": 38, "alloy": 18, "timber": 12},
		"hull_bonus": 55.0, "fuel_bonus": 0.0, "water_bonus": 0.0, "scrap_bonus": 40.0,
		"shelter": true, "walk_in": false, "blocks_proj": true,
		"interact_prompt": "[E] Open Smithy Forge",
		"summary": "Forge 4 armor tiers, hull plating, & passive +18 Hull/min repair.",
	},
	"solar": {
		"id": "solar", "name": "Solar Panel Array", "build_time": 60.0, "max_hp": 145.0,
		"cost": {"scrap": 36, "alloy": 16, "cloth": 8},
		"hull_bonus": 10.0, "fuel_bonus": 0.0, "water_bonus": 0.0, "scrap_bonus": 0.0,
		"shelter": false, "walk_in": false, "blocks_proj": true,
		"interact_prompt": "[E] Engage Solar Electric Drive",
		"summary": "Harvests desert sunlight for zero-fuel Solar Drive (+60 capacitor).",
	},
	"medbay": {
		"id": "medbay", "name": "Medical Center", "build_time": 65.0, "max_hp": 175.0,
		"cost": {"scrap": 40, "cloth": 18, "timber": 10},
		"hull_bonus": 20.0, "fuel_bonus": 0.0, "water_bonus": 15.0, "scrap_bonus": 0.0,
		"shelter": true, "walk_in": true, "blocks_proj": true,
		"interact_prompt": "[E] Treat Wounds & Synthesize Medkit",
		"summary": "Walk-in clinic. Full HP restore & synthesizes Field Medkits.",
	},
	"condenser": {
		"id": "condenser", "name": "Moisture Condenser", "build_time": 60.0, "max_hp": 150.0,
		"cost": {"scrap": 35, "cloth": 12, "timber": 8},
		"hull_bonus": 15.0, "fuel_bonus": 0.0, "water_bonus": 65.0, "scrap_bonus": 0.0,
		"shelter": false, "walk_in": false, "blocks_proj": true,
		"interact_prompt": "[E] Drink & Draw Condenser Cistern",
		"summary": "Generates +12L Water/min (2x in sandstorms) & +65L tank.",
	},
	"refinery": {
		"id": "refinery", "name": "Fuel Refinery", "build_time": 70.0, "max_hp": 180.0,
		"cost": {"scrap": 45, "alloy": 12},
		"hull_bonus": 25.0, "fuel_bonus": 80.0, "water_bonus": 0.0, "scrap_bonus": 0.0,
		"shelter": false, "walk_in": false, "blocks_proj": true,
		"interact_prompt": "[E] Refine Gasoline (+24L for 14S + 4A)",
		"summary": "Passive +2.5L/min fuel trickle, +80L fuel silo, & gasoline cracking.",
	},
	"cargo": {
		"id": "cargo", "name": "Cargo Silo", "build_time": 55.0, "max_hp": 220.0,
		"cost": {"scrap": 35, "timber": 14},
		"hull_bonus": 45.0, "fuel_bonus": 20.0, "water_bonus": 20.0, "scrap_bonus": 180.0,
		"shelter": true, "walk_in": false, "blocks_proj": true,
		"interact_prompt": "[E] Open Deck Cargo Offload Locker",
		"summary": "+180 Scrap cap & +25% scavenged building material yield per Silo.",
	},
}

const WEAPON_ORDER: Array[String] = ["carbine", "scattergun", "rail_lance", "plasma_repeater"]

const WEAPON_SPECS: Dictionary = {
	"carbine": {
		"id": "carbine", "name": "Scrap Carbine", "damage": 24.0, "pellets": 1,
		"spread": 0.008, "fire_rate": 0.22, "mag_size": 12, "proj_speed": 145.0,
		"proj_radius": 0.14, "splash": 0.0, "color": Color(1.0, 0.78, 0.32),
		"cost": {}, "desc": "Reliable scrap-forged desert rifle.",
	},
	"scattergun": {
		"id": "scattergun", "name": "Dune Scattergun", "damage": 14.0, "pellets": 6,
		"spread": 0.068, "fire_rate": 0.62, "mag_size": 6, "proj_speed": 120.0,
		"proj_radius": 0.13, "splash": 0.0, "color": Color(1.0, 0.56, 0.20),
		"cost": {"scrap": 35, "alloy": 14, "timber": 10},
		"desc": "Devastating 6-pellet close-quarters trench blaster.",
	},
	"rail_lance": {
		"id": "rail_lance", "name": "Rail Lance Rifle", "damage": 78.0, "pellets": 1,
		"spread": 0.001, "fire_rate": 0.82, "mag_size": 5, "proj_speed": 240.0,
		"proj_radius": 0.18, "splash": 2.2, "color": Color(0.28, 0.92, 1.0),
		"cost": {"scrap": 55, "alloy": 28, "relics": 1},
		"desc": "Hyper-velocity electromagnetic rail slug with impact shockwave.",
	},
	"plasma_repeater": {
		"id": "plasma_repeater", "name": "Sun-Core Repeater", "damage": 34.0, "pellets": 1,
		"spread": 0.016, "fire_rate": 0.14, "mag_size": 20, "proj_speed": 165.0,
		"proj_radius": 0.19, "splash": 1.8, "color": Color(1.0, 0.45, 0.12),
		"cost": {"scrap": 70, "alloy": 36, "relics": 2},
		"desc": "Rapid-fire solar plasma carbine forged from Old-World Relics.",
	},
}

const ARMOR_ORDER: Array[String] = ["rags", "scrap_vest", "sand_cuirass", "leviathan_exo"]

const ARMOR_SPECS: Dictionary = {
	"rags": {
		"id": "rags", "name": "Drifter Rags", "dr": 0.0, "hp_bonus": 0.0, "storm_resist": 0.0,
		"cost": {}, "desc": "Sun-bleached canvas wraps. Zero ballistic protection.",
	},
	"scrap_vest": {
		"id": "scrap_vest", "name": "Scrap-Plate Vest", "dr": 0.22, "hp_bonus": 25.0, "storm_resist": 0.20,
		"cost": {"scrap": 30, "cloth": 14, "alloy": 8},
		"desc": "Riveted hull-plate vest. -22% damage, +25 HP, 20% storm resist.",
	},
	"sand_cuirass": {
		"id": "sand_cuirass", "name": "Sand-Steel Cuirass", "dr": 0.42, "hp_bonus": 50.0, "storm_resist": 0.45,
		"cost": {"scrap": 50, "alloy": 24, "cloth": 18},
		"desc": "Tempered alloy breastplate & dust cloak. -42% damage, +50 HP.",
	},
	"leviathan_exo": {
		"id": "leviathan_exo", "name": "Leviathan Exo-Plate", "dr": 0.60, "hp_bonus": 85.0, "storm_resist": 0.80,
		"cost": {"scrap": 75, "alloy": 40, "cloth": 22, "relics": 1},
		"desc": "Relic-assisted sealed exo-rig. -60% damage, +85 HP, 80% storm resist.",
	},
}

const ENEMY_SPECS: Dictionary = {
	"raider": {
		"name": "Desert Raider", "hp": 55.0, "speed": 5.4, "radius": 0.72,
		"aggro": 88.0, "ranged": true, "range": 68.0, "cd_min": 1.9, "cd_max": 2.5,
		"dmg_player": 9.0, "dmg_crawler": 10.0, "proj_speed": 62.0, "proj_rad": 0.16,
		"proj_y": 1.5, "proj_color": Color(1.0, 0.38, 0.24),
		"loot": {"credits": 22, "scrap": 14, "alloy": 3, "cloth": 6, "food": 6, "ammo": 6, "fuel": 0, "relic": 0},
	},
	"skiff": {
		"name": "Sand-Skiff", "hp": 135.0, "speed": 12.5, "radius": 2.55,
		"aggro": 145.0, "ranged": true, "range": 85.0, "cd_min": 2.4, "cd_max": 2.4,
		"dmg_player": 11.0, "dmg_crawler": 18.0, "proj_speed": 68.0, "proj_rad": 0.24,
		"proj_y": 2.4, "proj_color": Color(1.0, 0.30, 0.21),
		"loot": {"credits": 45, "scrap": 32, "alloy": 10, "cloth": 4, "food": 0, "ammo": 10, "fuel": 6, "relic": 0},
	},
	"stalker": {
		"name": "Dune Stalker", "hp": 75.0, "speed": 8.8, "radius": 1.55,
		"aggro": 88.0, "ranged": false, "range": 2.8, "cd_min": 1.35, "cd_max": 1.35,
		"dmg_player": 12.0, "dmg_crawler": 14.0, "proj_speed": 0.0, "proj_rad": 0.0,
		"proj_y": 1.0, "proj_color": Color.WHITE,
		"loot": {"credits": 28, "scrap": 14, "alloy": 4, "cloth": 6, "food": 14, "ammo": 0, "fuel": 0, "relic": 0},
	},
	"wurm": {
		"name": "Sand Wurm", "hp": 280.0, "speed": 9.2, "radius": 2.75,
		"aggro": 120.0, "ranged": false, "range": 3.4, "cd_min": 1.8, "cd_max": 1.8,
		"dmg_player": 22.0, "dmg_crawler": 36.0, "proj_speed": 0.0, "proj_rad": 0.0,
		"proj_y": 1.5, "proj_color": Color.WHITE,
		"loot": {"credits": 110, "scrap": 55, "alloy": 24, "cloth": 12, "food": 35, "ammo": 0, "fuel": 0, "relic": 1},
	},
}

const BACKPACK_SPECS: Dictionary = {
	"scavenger": {"id": "scavenger", "name": "Scavenger Field Pack", "cols": 5, "rows": 4, "max_kg": 28.0},
	"hauler": {"id": "hauler", "name": "Dune Hauler Rucksack", "cols": 6, "rows": 5, "max_kg": 42.0},
	"expedition": {"id": "expedition", "name": "Expedition Rig Pack", "cols": 7, "rows": 6, "max_kg": 60.0},
}

const GRID_ITEM_SPECS: Dictionary = {
	"scrap": {"name": "Salvage Steel Plate", "short": "SCRAP", "w": 2, "h": 2, "kg": 0.14, "max_stack": 45, "usable": false, "depositable": true, "color": Color(0.54, 0.56, 0.60)},
	"timber": {"name": "Desert Timber Planks", "short": "TIMBR", "w": 3, "h": 1, "kg": 0.11, "max_stack": 35, "usable": false, "depositable": true, "color": Color(0.62, 0.42, 0.24)},
	"alloy": {"name": "Hardened Alloy Ingots", "short": "ALLOY", "w": 2, "h": 1, "kg": 0.22, "max_stack": 25, "usable": false, "depositable": true, "color": Color(0.52, 0.68, 0.78)},
	"cloth": {"name": "Woven Canvas Roll", "short": "CLOTH", "w": 1, "h": 2, "kg": 0.08, "max_stack": 30, "usable": false, "depositable": true, "color": Color(0.76, 0.68, 0.52)},
	"fuel": {"name": "Gasoline Jerrycan", "short": "GAS", "w": 2, "h": 2, "kg": 0.20, "max_stack": 35, "usable": false, "depositable": true, "color": Color(0.86, 0.58, 0.14)},
	"biofuel": {"name": "Bio-Fuel Canister", "short": "BIO", "w": 2, "h": 2, "kg": 0.18, "max_stack": 35, "usable": false, "depositable": true, "color": Color(0.42, 0.72, 0.28)},
	"water": {"name": "Purified Water Jug", "short": "WATER", "w": 1, "h": 2, "kg": 0.12, "max_stack": 45, "usable": true, "depositable": true, "color": Color(0.24, 0.64, 0.88)},
	"food": {"name": "Desert Rations & Jerky", "short": "FOOD", "w": 1, "h": 2, "kg": 0.09, "max_stack": 35, "usable": true, "depositable": true, "color": Color(0.74, 0.44, 0.22)},
	"relic": {"name": "Old-World Relic Core", "short": "RELIC", "w": 2, "h": 2, "kg": 3.60, "max_stack": 1, "usable": false, "depositable": true, "color": Color(0.95, 0.76, 0.24)},
	"ammo": {"name": "Brass Ammo Box", "short": "AMMO", "w": 1, "h": 1, "kg": 0.04, "max_stack": 36, "usable": true, "depositable": false, "color": Color(0.80, 0.66, 0.28)},
	"medkit": {"name": "Field Trauma Kit", "short": "MED", "w": 1, "h": 2, "kg": 1.10, "max_stack": 2, "usable": true, "depositable": false, "color": Color(0.86, 0.24, 0.20)},
	"canteen": {"name": "Pocket Water Flask", "short": "FLASK", "w": 1, "h": 1, "kg": 0.60, "max_stack": 3, "usable": true, "depositable": false, "color": Color(0.32, 0.76, 0.94)},
	"credits": {"name": "Wasteland Credit Chips", "short": "SCRIP", "w": 1, "h": 1, "kg": 0.01, "max_stack": 500, "usable": true, "depositable": true, "color": Color(0.96, 0.80, 0.26)},
}

const TRADE_ITEMS: Array[Dictionary] = [
	{"id": "water_drum", "name": "Purified Water Drum", "resource": "water", "batch": 25, "buy": 24, "sell": 11},
	{"id": "food_crate", "name": "Preserved Ration Crate", "resource": "food", "batch": 30, "buy": 26, "sell": 12},
	{"id": "gasoline_drum", "name": "Gasoline Fuel Drum", "resource": "fuel", "batch": 25, "buy": 44, "sell": 24},
	{"id": "biofuel_drum", "name": "Desert Bio-Fuel Drum", "resource": "biofuel", "batch": 25, "buy": 32, "sell": 16},
	{"id": "scrap_bundle", "name": "Salvage Steel Bundle", "resource": "scrap", "batch": 25, "buy": 26, "sell": 15},
	{"id": "timber_bundle", "name": "Seasoned Timber Crate", "resource": "timber", "batch": 20, "buy": 24, "sell": 12},
	{"id": "alloy_ingots", "name": "Hardened Alloy Ingots", "resource": "alloy", "batch": 12, "buy": 38, "sell": 21},
	{"id": "cloth_rolls", "name": "Heavy Canvas Rolls", "resource": "cloth", "batch": 15, "buy": 22, "sell": 11},
	{"id": "ammo_crate", "name": "Brass Ammunition Crate", "resource": "ammo", "batch": 24, "buy": 22, "sell": 0},
	{"id": "medkit_pack", "name": "Field Trauma Medkit", "resource": "medkit", "batch": 1, "buy": 35, "sell": 0},
	{"id": "old_relic", "name": "Old-World Relic Core", "resource": "relic", "batch": 1, "buy": 125, "sell": 90},
]

const QUEST_TEMPLATES: Array[Dictionary] = [
	{"id": "first_crawl", "title": "Awaken the Crawler", "desc": "Construct 1 deck module aboard your Crawler.", "target": 1, "reward": {"credits": 60, "scrap": 40, "fuel": 25, "relics": 0}},
	{"id": "scavenge_wrecks", "title": "Dune Scavenger", "desc": "Search & scavenge 4 desert supply caches.", "target": 4, "reward": {"credits": 95, "scrap": 55, "fuel": 30, "relics": 1}},
	{"id": "forge_gear", "title": "Arms & Iron", "desc": "Craft 1 weapon at an Armory or armor at a Smithy.", "target": 1, "reward": {"credits": 110, "scrap": 50, "fuel": 25, "relics": 1}},
	{"id": "outpost_trade", "title": "Caravan Broker", "desc": "Complete 1 trade at Rustgate or Ironspire.", "target": 1, "reward": {"credits": 80, "scrap": 40, "fuel": 35, "relics": 0}},
	{"id": "hunt_threats", "title": "Desert Teeth", "desc": "Eliminate 4 hostile desert threats.", "target": 4, "reward": {"credits": 130, "scrap": 75, "fuel": 35, "relics": 1}},
	{"id": "expand_chassis", "title": "Expand the Beast", "desc": "Upgrade Crawler Chassis to Mk II (3x2).", "target": 2, "reward": {"credits": 160, "scrap": 90, "fuel": 50, "relics": 1}},
	{"id": "colossus_tier", "title": "Bastion of the Sands", "desc": "Upgrade Crawler Chassis to Mk III (3x3).", "target": 3, "reward": {"credits": 300, "scrap": 140, "fuel": 80, "relics": 2}},
]

static func get_chassis(tier: int) -> Dictionary:
	return CHASSIS_TIERS[clampi(tier - 1, 0, CHASSIS_TIERS.size() - 1)]

static func get_deck_half_w(cols: int) -> float:
	return (float(cols) * TILE_SIZE) * 0.5 + DECK_MARGIN

static func get_deck_half_l(rows: int) -> float:
	return (float(rows) * TILE_SIZE) * 0.5 + DECK_MARGIN

static func get_tile_center(col: int, row: int, cols: int, rows: int) -> Vector2:
	var lx: float = -float(cols) * (TILE_SIZE * 0.5) + (float(col) + 0.5) * TILE_SIZE
	var lz: float = -float(rows) * (TILE_SIZE * 0.5) + (float(row) + 0.5) * TILE_SIZE
	return Vector2(lx, lz)

static func get_track_row_specs(cols: int) -> Array[Dictionary]:
	# 4 evenly spaced longitudinal track rows supporting the colossal 4-acre+ platform:
	# Outer Port, Inner Port, Inner Starboard, and Outer Starboard (clear of +-18.3m Belly Engine Room!)
	var half_w: float = get_deck_half_w(cols)
	var outer_x: float = half_w + 3.0
	var inner_x: float = maxf(26.5, half_w * 0.40)
	return [
		{
			"row_idx": 0, "id": "outer_left", "side_sign": -1.0, "is_inner": false,
			"lx": -outer_x, "mount_lx": -half_w,
			"travel_key": "track_travel_left", "scroll_key": "tread_scroll_left",
		},
		{
			"row_idx": 1, "id": "inner_left", "side_sign": -1.0, "is_inner": true,
			"lx": -inner_x, "mount_lx": -inner_x,
			"travel_key": "track_travel_inner_left", "scroll_key": "tread_scroll_inner_left",
		},
		{
			"row_idx": 2, "id": "inner_right", "side_sign": 1.0, "is_inner": true,
			"lx": inner_x, "mount_lx": inner_x,
			"travel_key": "track_travel_inner_right", "scroll_key": "tread_scroll_inner_right",
		},
		{
			"row_idx": 3, "id": "outer_right", "side_sign": 1.0, "is_inner": false,
			"lx": outer_x, "mount_lx": half_w,
			"travel_key": "track_travel_right", "scroll_key": "tread_scroll_right",
		},
	]
