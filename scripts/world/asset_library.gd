class_name AssetLibrary
extends RefCounted

## Loads all 20 x 1024px PBR+ORM+Normal sets, binds rich Godot 4 StandardMaterial3D
## shaders onto all 59 Blender .glb assets, and loads Cycles HDRI & volumetric VFX.

const MODEL_PATHS: Dictionary = {
	"weapon_carbine": "res://assets/models/weapons/carbine.glb",
	"weapon_scattergun": "res://assets/models/weapons/scattergun.glb",
	"weapon_rail_lance": "res://assets/models/weapons/rail_lance.glb",
	"weapon_plasma_repeater": "res://assets/models/weapons/plasma_repeater.glb",

	"enemy_raider": "res://assets/models/enemies/raider.glb",
	"enemy_skiff": "res://assets/models/enemies/skiff.glb",
	"enemy_stalker": "res://assets/models/enemies/stalker.glb",
	"enemy_wurm": "res://assets/models/enemies/wurm.glb",
	"enemy_boss_crest": "res://assets/models/enemies/boss_crest.glb",

	"node_scrap": "res://assets/models/loot/node_scrap.glb",
	"node_timber": "res://assets/models/loot/node_timber.glb",
	"node_alloy": "res://assets/models/loot/node_alloy.glb",
	"node_cloth": "res://assets/models/loot/node_cloth.glb",
	"node_fuel": "res://assets/models/loot/node_fuel.glb",
	"node_water": "res://assets/models/loot/node_water.glb",
	"node_food": "res://assets/models/loot/node_food.glb",
	"node_relic": "res://assets/models/loot/node_relic.glb",
	"backpack_scavenger": "res://assets/models/loot/backpack_scavenger.glb",
	"backpack_hauler": "res://assets/models/loot/backpack_hauler.glb",
	"backpack_expedition": "res://assets/models/loot/backpack_expedition.glb",

	"mod_cannon_base": "res://assets/models/modules/cannon_base.glb",
	"mod_cannon_turret": "res://assets/models/modules/cannon_turret.glb",
	"mod_cannon_barrels": "res://assets/models/modules/cannon_barrels.glb",
	"mod_cannon_cockpit": "res://assets/models/modules/cannon_cockpit.glb",
	"mod_wall": "res://assets/models/modules/wall.glb",
	"mod_house": "res://assets/models/modules/house.glb",
	"mod_armory": "res://assets/models/modules/armory.glb",
	"mod_smithy": "res://assets/models/modules/smithy.glb",
	"mod_medbay": "res://assets/models/modules/medbay.glb",
	"mod_condenser": "res://assets/models/modules/condenser.glb",
	"mod_condenser_sails": "res://assets/models/modules/condenser_sails.glb",
	"mod_refinery": "res://assets/models/modules/refinery.glb",
	"mod_cargo": "res://assets/models/modules/cargo.glb",
	"mod_solar": "res://assets/models/modules/solar.glb",

	"crawler_helm_bridge": "res://assets/models/crawler/helm_bridge.glb",
	"crawler_helm_cockpit": "res://assets/models/crawler/helm_cockpit.glb",
	"crawler_cargo_locker": "res://assets/models/crawler/cargo_locker.glb",
	"crawler_exhaust_stack": "res://assets/models/crawler/exhaust_stack.glb",
	"crawler_massive_rear_exhaust": "res://assets/models/crawler/massive_rear_exhaust.glb",
	"crawler_boarding_ladder": "res://assets/models/crawler/boarding_ladder.glb",
	"crawler_ladder_lever": "res://assets/models/crawler/ladder_lever.glb",
	"crawler_engine_v16": "res://assets/models/crawler/engine_v16.glb",
	"crawler_engine_manifold": "res://assets/models/crawler/engine_manifold.glb",
	"crawler_keel_breach_frame": "res://assets/models/crawler/keel_breach_frame.glb",
	"crawler_beacon_mast": "res://assets/models/crawler/beacon_mast.glb",
	"crawler_track_bogie": "res://assets/models/crawler/track_bogie.glb",
	"crawler_flex_hinge": "res://assets/models/crawler/flex_hinge.glb",
	"crawler_drive_sprocket": "res://assets/models/crawler/drive_sprocket.glb",

	"world_rock_boulder": "res://assets/models/world/rock_boulder.glb",
	"world_rock_boulder_02": "res://assets/models/world/rock_boulder_02.glb",
	"world_rock_boulder_03": "res://assets/models/world/rock_boulder_03.glb",
	"world_mesa": "res://assets/models/world/mesa.glb",
	"world_cave_arch_rock": "res://assets/models/world/cave_arch_rock.glb",
	"world_quiver_tree": "res://assets/models/world/quiver_tree.glb",
	"world_leviathan_ribs": "res://assets/models/world/leviathan_ribs.glb",
	"world_rusted_pylon": "res://assets/models/world/rusted_pylon.glb",
	"world_desert_palm": "res://assets/models/world/desert_palm.glb",
	"world_caravan_wagon": "res://assets/models/world/caravan_wagon.glb",
	"world_wreck_hulk": "res://assets/models/world/wreck_hulk.glb",
	"world_raid_hulk": "res://assets/models/world/raid_hulk.glb",
	"world_trade_kiosk": "res://assets/models/world/trade_kiosk.glb",
	"world_radio_spire": "res://assets/models/world/radio_spire.glb",
	"world_fortress_bastion": "res://assets/models/world/fortress_bastion.glb",
	"world_town_watertower": "res://assets/models/world/town_watertower.glb",
	"world_town_hall": "res://assets/models/world/town_hall.glb",
	"world_town_market": "res://assets/models/world/town_market.glb",
	"world_town_garage": "res://assets/models/world/town_garage.glb",
	"world_town_inn": "res://assets/models/world/town_inn.glb",
	"world_town_foundry": "res://assets/models/world/town_foundry.glb",
	"world_town_shop": "res://assets/models/world/town_shop.glb",
	"world_outpost_bunker": "res://assets/models/world/outpost_bunker.glb",
	"world_fortress_keep": "res://assets/models/world/fortress_keep.glb",
	"world_camp_tower": "res://assets/models/world/camp_tower.glb",

	"prop_caged_light": "res://assets/models/props/caged_light.glb",
	"prop_flood_lights": "res://assets/models/props/flood_lights.glb",
	"prop_searchlight": "res://assets/models/props/searchlight.glb",
	"prop_barrel_stove": "res://assets/models/props/barrel_stove.glb",
	"prop_generator": "res://assets/models/props/generator.glb",
	"prop_gas_mask": "res://assets/models/props/gas_mask.glb",
}

const PBR_SETS: Array[String] = [
	"metal_gunmetal", "metal_rust", "metal_corrugated", "metal_brass",
	"metal_hazard", "metal_deck", "metal_tread", "metal_painted_hull",
	"wood_desert", "fabric_canvas", "leather_worn", "rock_sandstone",
	"rock_basalt", "sand_dunes", "sand_cracked_salt", "organic_chitin",
	"solar_cells", "adobe_stone", "rubber_tire", "concrete_bunker",
]

const BLENDER_MAT_RULES: Dictionary = {
	"Gunmetal": {"set": "metal_gunmetal", "use_albedo": true, "tint": Color(0.84, 0.88, 0.92), "normal_scale": 1.0},
	"DarkIron": {"set": "metal_gunmetal", "use_albedo": true, "tint": Color(0.54, 0.57, 0.61), "normal_scale": 1.15},
	"WeatheredSteel": {"set": "metal_gunmetal", "use_albedo": true, "tint": Color(0.92, 0.94, 0.96), "normal_scale": 0.95},
	"HardenedAlloy": {"set": "metal_gunmetal", "use_albedo": false, "tint": Color(0.68, 0.78, 0.86), "normal_scale": 0.65},
	"PolishedChrome": {"set": "metal_gunmetal", "use_albedo": false, "tint": Color(0.86, 0.89, 0.92), "normal_scale": 0.35},
	"RustHeavy": {"set": "metal_rust", "use_albedo": true, "tint": Color(0.86, 0.76, 0.70), "normal_scale": 1.25},
	"RustPlate": {"set": "metal_rust", "use_albedo": true, "tint": Color(1.0, 0.92, 0.84), "normal_scale": 1.15},
	"RustOchre": {"set": "metal_rust", "use_albedo": true, "tint": Color(1.0, 0.86, 0.66), "normal_scale": 1.1},
	"CorrugatedMetal": {"set": "metal_corrugated", "use_albedo": true, "tint": Color(0.96, 0.94, 0.90), "normal_scale": 1.3},
	"HammeredBrass": {"set": "metal_brass", "use_albedo": true, "tint": Color(1.0, 0.95, 0.85), "normal_scale": 0.85},
	"OxidizedCopper": {"set": "metal_brass", "use_albedo": true, "tint": Color(0.96, 0.72, 0.56), "normal_scale": 0.9},
	"HazardYellow": {"set": "metal_hazard", "use_albedo": true, "tint": Color(1.0, 1.0, 1.0), "normal_scale": 0.95},
	"HazardBlack": {"set": "metal_gunmetal", "use_albedo": true, "tint": Color(0.32, 0.34, 0.36), "normal_scale": 0.85},
	"PaintedHull": {"set": "metal_painted_hull", "use_albedo": true, "tint": Color(1.0, 0.98, 0.95), "normal_scale": 1.05},
	"BunkerConcrete": {"set": "concrete_bunker", "use_albedo": true, "tint": Color(1.0, 0.97, 0.93), "normal_scale": 1.15},
	"CharredSteel": {"set": "metal_rust", "use_albedo": true, "tint": Color(0.35, 0.32, 0.30), "normal_scale": 1.25},
	"TireRubber": {"set": "rubber_tire", "use_albedo": true, "tint": Color(0.95, 0.95, 0.95), "normal_scale": 1.25},
	"DesertWood": {"set": "wood_desert", "use_albedo": true, "tint": Color(1.0, 0.95, 0.88), "normal_scale": 1.2},
	"WalnutWood": {"set": "wood_desert", "use_albedo": true, "tint": Color(0.68, 0.56, 0.45), "normal_scale": 1.15},
	"WornLeather": {"set": "leather_worn", "use_albedo": true, "tint": Color(0.92, 0.84, 0.78), "normal_scale": 1.05},
	"TanLeather": {"set": "leather_worn", "use_albedo": true, "tint": Color(1.0, 0.88, 0.74), "normal_scale": 0.95},
	"DesertCanvas": {"set": "fabric_canvas", "use_albedo": true, "tint": Color(1.0, 0.98, 0.94), "normal_scale": 1.0},
	"OliveCanvas": {"set": "fabric_canvas", "use_albedo": true, "tint": Color(0.55, 0.68, 0.50), "normal_scale": 1.0},
	"HaulerTeal": {"set": "fabric_canvas", "use_albedo": true, "tint": Color(0.38, 0.74, 0.66), "normal_scale": 1.0},
	"ExpeditionGold": {"set": "fabric_canvas", "use_albedo": true, "tint": Color(0.98, 0.78, 0.34), "normal_scale": 1.0},
	"RaiderCrimson": {"set": "fabric_canvas", "use_albedo": true, "tint": Color(0.84, 0.24, 0.18), "normal_scale": 1.05},
	"BleachedBone": {"set": "adobe_stone", "use_albedo": true, "tint": Color(1.0, 0.96, 0.88), "normal_scale": 0.75},
	"RedSandstone": {"set": "rock_sandstone", "use_albedo": true, "tint": Color(1.0, 0.95, 0.90), "normal_scale": 1.35},
	"DarkSandstone": {"set": "rock_sandstone", "use_albedo": true, "tint": Color(0.68, 0.58, 0.52), "normal_scale": 1.4},
	"OchreSandstone": {"set": "adobe_stone", "use_albedo": true, "tint": Color(1.0, 0.94, 0.84), "normal_scale": 1.15},
	"VolcanicBasalt": {"set": "rock_basalt", "use_albedo": true, "tint": Color(1.0, 0.98, 0.96), "normal_scale": 1.4},
	"SaltCrust": {"set": "sand_cracked_salt", "use_albedo": true, "tint": Color(1.0, 0.98, 0.95), "normal_scale": 1.15},
	"PalmBark": {"set": "wood_desert", "use_albedo": true, "tint": Color(0.82, 0.72, 0.60), "normal_scale": 1.3},
	"PalmLeaf": {"set": "fabric_canvas", "use_albedo": false, "tint": Color(0.24, 0.48, 0.18), "normal_scale": 0.75},
	"PalmLeafDry": {"set": "fabric_canvas", "use_albedo": false, "tint": Color(0.52, 0.54, 0.24), "normal_scale": 0.75},
	"CisternBlue": {"set": "metal_painted_hull", "use_albedo": false, "tint": Color(0.18, 0.50, 0.74), "normal_scale": 0.8},
	"FuelYellow": {"set": "metal_painted_hull", "use_albedo": false, "tint": Color(0.88, 0.62, 0.14), "normal_scale": 0.8},
	"MedWhite": {"set": "adobe_stone", "use_albedo": false, "tint": Color(0.90, 0.88, 0.84), "normal_scale": 0.6},
	"MedRed": {"set": "metal_painted_hull", "use_albedo": false, "tint": Color(0.88, 0.16, 0.12), "normal_scale": 0.55},
	"FoodCrate": {"set": "wood_desert", "use_albedo": true, "tint": Color(1.0, 0.88, 0.72), "normal_scale": 1.0},
	"SolarCell": {"set": "solar_cells", "use_albedo": true, "tint": Color(1.0, 1.0, 1.0), "normal_scale": 0.85},
	"ChitinDark": {"set": "organic_chitin", "use_albedo": true, "tint": Color(0.75, 0.66, 0.60), "normal_scale": 1.25},
	"ChitinPlate": {"set": "organic_chitin", "use_albedo": true, "tint": Color(1.0, 0.90, 0.82), "normal_scale": 1.2},
	"ChitinBelly": {"set": "organic_chitin", "use_albedo": true, "tint": Color(1.0, 0.84, 0.68), "normal_scale": 0.95},
	"WurmHide": {"set": "organic_chitin", "use_albedo": true, "tint": Color(1.0, 0.82, 0.68), "normal_scale": 1.3},
	"WurmArmor": {"set": "organic_chitin", "use_albedo": true, "tint": Color(0.70, 0.60, 0.54), "normal_scale": 1.35},
	"HelmYellow": {"set": "metal_painted_hull", "use_albedo": true, "tint": Color(1.0, 0.78, 0.22), "normal_scale": 1.05},
	"SiegeBlue": {"set": "metal_painted_hull", "use_albedo": true, "tint": Color(0.28, 0.62, 0.94), "normal_scale": 1.15},
	"SiegeBlueDark": {"set": "metal_gunmetal", "use_albedo": true, "tint": Color(0.24, 0.44, 0.68), "normal_scale": 1.2},
	"BastionOrange": {"set": "metal_deck", "use_albedo": true, "tint": Color(1.0, 0.56, 0.18), "normal_scale": 1.25},
	"BastionRed": {"set": "metal_painted_hull", "use_albedo": true, "tint": Color(0.92, 0.20, 0.16), "normal_scale": 1.2},
	"ArcPurple": {"set": "metal_painted_hull", "use_albedo": false, "tint": Color(0.58, 0.28, 0.94), "normal_scale": 0.75},
}

const LAYER_WORLD: int = 1
const LAYER_CRAWLER: int = 2
const LAYER_ENTITIES: int = 4
const LAYER_ALL_SOLID: int = 7

var pbr_textures: Dictionary = {} # set_name -> {"albedo", "normal", "orm"}
var vfx_textures: Dictionary = {}
var hdri_texture: Texture2D = null
var _model_scenes: Dictionary = {}
var _material_cache: Dictionary = {}
var _trimesh_shape_cache: Dictionary = {} # Mesh -> ConcavePolygonShape3D (exact triangle-tight border)
var scaffold_material: StandardMaterial3D = null

func load_all() -> void:
	# 1. Load all 20 x 2048px HD PBR + Normal + ORM texture sets
	for sname in PBR_SETS:
		var base := "res://assets/textures/pbr/%s" % sname
		pbr_textures[sname] = {
			"albedo": _safe_load_tex(base + "_albedo.jpg"),
			"normal": _safe_load_tex(base + "_normal.jpg"),
			"orm": _safe_load_tex(base + "_orm.png"),
		}

	# 2. Load 6 Cycles 3D Volumetric VFX textures
	for vname in ["explosion_flipbook", "smoke_puff", "muzzle_flash", "spark_streak", "shockwave_ring", "sand_wisp"]:
		vfx_textures[vname] = _safe_load_tex("res://assets/vfx/%s.png" % vname)

	# 3. Load 2048x1024 32-bit Cycles Nishita Desert HDRI
	hdri_texture = _safe_load_tex("res://assets/env/desert_sky.hdr")

	# 4. Preload all 68 Blender .glb scenes
	for key in MODEL_PATHS.keys():
		var path: String = MODEL_PATHS[key]
		if ResourceLoader.exists(path):
			_model_scenes[key] = load(path)

	# 5. Translucent amber hologram material for rising scaffolds
	scaffold_material = StandardMaterial3D.new()
	scaffold_material.albedo_color = Color(0.98, 0.68, 0.18, 0.42)
	scaffold_material.emission_enabled = true
	scaffold_material.emission = Color(1.0, 0.65, 0.16)
	scaffold_material.emission_energy_multiplier = 1.4
	scaffold_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	scaffold_material.roughness = 0.35

func _safe_load_tex(path: String) -> Texture2D:
	if ResourceLoader.exists(path):
		var res := load(path)
		if res is Texture2D:
			return res
	return null

func make_pbr_material(set_name: String, uv_scale: Vector3 = Vector3.ONE, tint: Color = Color.WHITE, normal_scale: float = 1.1) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = tint
	mat.uv1_scale = uv_scale
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if pbr_textures.has(set_name):
		var pack: Dictionary = pbr_textures[set_name]
		if pack["albedo"] != null:
			mat.albedo_texture = pack["albedo"]
		if pack["normal"] != null:
			mat.normal_enabled = true
			mat.normal_texture = pack["normal"]
			mat.normal_scale = normal_scale
		if pack["orm"] != null:
			mat.ao_enabled = true
			mat.ao_texture = pack["orm"]
			mat.ao_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
			mat.ao_light_affect = 0.55
			mat.roughness = 1.0
			mat.roughness_texture = pack["orm"]
			mat.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
			mat.metallic = 1.0
			mat.metallic_texture = pack["orm"]
			mat.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
	return mat

func instantiate_model(key: String, scale_vec: Vector3 = Vector3.ONE) -> Node3D:
	var root: Node3D = null
	if _model_scenes.has(key) and _model_scenes[key] is PackedScene:
		root = (_model_scenes[key] as PackedScene).instantiate()
		_upgrade_materials_recursive(root)
	else:
		root = Node3D.new()
	root.scale = scale_vec
	return root

func _upgrade_materials_recursive(node: Node) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		var mesh: Mesh = mi.mesh
		if mesh != null:
			for s in range(mesh.get_surface_count()):
				var orig_mat: Material = mi.get_active_material(s)
				if orig_mat == null:
					continue
				var mname: String = orig_mat.resource_name.split(".")[0]
				if mname.begins_with("PH_"):
					# Retain 100% of Poly Haven's genuine scanned PBR Albedo/Normal/Roughness/Metallic maps!
					if orig_mat is StandardMaterial3D:
						(orig_mat as StandardMaterial3D).texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
					continue
				if mname == "ArmoredGlass":
					mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
					mi.set_surface_override_material(s, _get_armored_glass_mat())
					continue
				if mname.begins_with("Glow"):
					if orig_mat is StandardMaterial3D:
						var em := orig_mat.duplicate() as StandardMaterial3D
						em.emission_energy_multiplier = maxf(em.emission_energy_multiplier, 2.8)
						mi.set_surface_override_material(s, em)
					continue
				if BLENDER_MAT_RULES.has(mname):
					mi.set_surface_override_material(s, _get_cached_blender_pbr(mname, orig_mat))
	for child in node.get_children():
		_upgrade_materials_recursive(child)

func _get_armored_glass_mat() -> StandardMaterial3D:
	if _material_cache.has("ArmoredGlass"):
		return _material_cache["ArmoredGlass"]
	var mat := StandardMaterial3D.new()
	mat.resource_name = "ArmoredGlass_PBR"
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.albedo_color = Color(0.56, 0.80, 0.90, 0.20)
	mat.roughness = 0.08
	mat.metallic = 0.14
	mat.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	_material_cache["ArmoredGlass"] = mat
	return mat

func _get_cached_blender_pbr(mname: String, orig_mat: Material) -> StandardMaterial3D:
	if _material_cache.has(mname):
		return _material_cache[mname]
	var rule: Dictionary = BLENDER_MAT_RULES[mname]
	var set_name: String = rule["set"]
	var mat := StandardMaterial3D.new()
	mat.resource_name = mname + "_PBR"
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC

	var pack: Dictionary = pbr_textures.get(set_name, {})
	if bool(rule["use_albedo"]) and pack.get("albedo") != null:
		mat.albedo_texture = pack["albedo"]
		mat.albedo_color = rule["tint"]
	else:
		mat.albedo_color = rule["tint"]

	if pack.get("normal") != null:
		mat.normal_enabled = true
		mat.normal_texture = pack["normal"]
		mat.normal_scale = float(rule["normal_scale"])

	if pack.get("orm") != null:
		mat.ao_enabled = true
		mat.ao_texture = pack["orm"]
		mat.ao_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
		mat.ao_light_affect = 0.55
		mat.roughness = 1.0
		mat.roughness_texture = pack["orm"]
		mat.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
		mat.metallic = 1.0
		mat.metallic_texture = pack["orm"]
		mat.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE

	if orig_mat is StandardMaterial3D and (orig_mat as StandardMaterial3D).emission_enabled:
		var om := orig_mat as StandardMaterial3D
		mat.emission_enabled = true
		mat.emission = om.emission
		mat.emission_energy_multiplier = om.emission_energy_multiplier

	_material_cache[mname] = mat
	return mat

func get_or_create_trimesh_shape(mesh: Mesh, backface_collision: bool = true) -> ConcavePolygonShape3D:
	if mesh == null:
		return null
	if _trimesh_shape_cache.has(mesh):
		return _trimesh_shape_cache[mesh] as ConcavePolygonShape3D
	var shape: ConcavePolygonShape3D = mesh.create_trimesh_shape()
	if shape == null or shape.get_faces().size() < 3:
		_trimesh_shape_cache[mesh] = null
		return null
	shape.backface_collision = backface_collision
	_trimesh_shape_cache[mesh] = shape
	return shape

func attach_tight_colliders(
	root: Node3D,
	collision_layer: int,
	use_animatable: bool = false,
	meta: Dictionary = {},
	exclude_substrings: PackedStringArray = PackedStringArray(),
	backface_collision: bool = true
) -> Array[CollisionObject3D]:
	var created: Array[CollisionObject3D] = []
	if root == null:
		return created
	var lower_excludes: PackedStringArray = PackedStringArray()
	for ex in exclude_substrings:
		lower_excludes.append(ex.to_lower())
	_attach_tight_colliders_recursive(root, collision_layer, use_animatable, meta, lower_excludes, backface_collision, created)
	return created

func _attach_tight_colliders_recursive(
	node: Node,
	collision_layer: int,
	use_animatable: bool,
	meta: Dictionary,
	lower_excludes: PackedStringArray,
	backface_collision: bool,
	created: Array[CollisionObject3D]
) -> void:
	var nlow: String = node.name.to_lower()
	for ex in lower_excludes:
		if ex != "" and nlow.contains(ex):
			return

	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null and mi.get_node_or_null("TightMeshCollider") == null:
			var shape: ConcavePolygonShape3D = get_or_create_trimesh_shape(mi.mesh, backface_collision)
			if shape != null:
				var body: CollisionObject3D
				if use_animatable:
					var ab := AnimatableBody3D.new()
					ab.sync_to_physics = false
					body = ab
				else:
					body = StaticBody3D.new()
				body.name = "TightMeshCollider"
				body.collision_layer = collision_layer
				body.collision_mask = 0
				for k in meta.keys():
					body.set_meta(k, meta[k])
				var col := CollisionShape3D.new()
				col.name = "Shape"
				col.shape = shape
				body.add_child(col)
				mi.add_child(body)
				created.append(body)

	for ch in node.get_children():
		if ch is CollisionObject3D:
			continue
		_attach_tight_colliders_recursive(ch, collision_layer, use_animatable, meta, lower_excludes, backface_collision, created)

