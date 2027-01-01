class_name EntitiesManager
extends Node3D

## Manages 3D visuals for all Blender enemies (with Boss Crests & floating HP bars),
## physical lootable enemy corpses/wrecks (v2.0.0 no auto-loot!), 8 desert resource caches,
## deployable 3D Tarkov backpacks, and glowing tracer projectiles.

var assets: AssetLibrary
var sim: GameSim

var _enemy_nodes: Dictionary = {} # enemy_id -> {"root", "mdl", "lbl", "base_scale"}
var _corpse_nodes: Dictionary = {} # corpse_id -> {"root", "lbl"}
var _node_meshes: Dictionary = {} # node_id -> Node3D
var _pack_meshes: Dictionary = {} # dp_id -> Node3D
var _proj_meshes: Dictionary = {} # proj_id -> MeshInstance3D

var _proj_sphere: SphereMesh
var _hp_bg_mat: StandardMaterial3D
var _hp_fill_mat: StandardMaterial3D

func setup(p_assets: AssetLibrary, p_sim: GameSim) -> void:
	assets = p_assets
	sim = p_sim

	_proj_sphere = SphereMesh.new()
	_proj_sphere.radius = 1.0
	_proj_sphere.height = 2.0
	_proj_sphere.radial_segments = 8
	_proj_sphere.rings = 4

	_hp_bg_mat = StandardMaterial3D.new()
	_hp_bg_mat.albedo_color = Color(0.08, 0.06, 0.05, 0.85)
	_hp_bg_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_hp_bg_mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED

	_hp_fill_mat = StandardMaterial3D.new()
	_hp_fill_mat.albedo_color = Color(0.95, 0.24, 0.16)
	_hp_fill_mat.emission_enabled = true
	_hp_fill_mat.emission = Color(0.95, 0.24, 0.16)
	_hp_fill_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_hp_fill_mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED

	rebuild_all()

func rebuild_all() -> void:
	for c in get_children():
		c.queue_free()
	_enemy_nodes.clear()
	_corpse_nodes.clear()
	_node_meshes.clear()
	_pack_meshes.clear()
	_proj_meshes.clear()
	_sync_nodes()
	_sync_packs()
	_sync_enemies(0.0)
	_sync_corpses()

func sync_all(dt: float) -> void:
	_sync_nodes()
	_sync_packs()
	_sync_enemies(dt)
	_sync_corpses()
	_sync_projectiles()

func _sync_nodes() -> void:
	for n in sim.nodes:
		var nid: String = n["id"]
		if not _node_meshes.has(nid):
			var holder := Node3D.new()
			holder.name = nid
			var model_key: String = "node_" + String(n["kind"])
			var mdl: Node3D = assets.instantiate_model(model_key, Vector3.ONE * 1.45)
			holder.add_child(mdl)
			# Subtle vertical locator shimmer for relic & fuel caches
			if n["kind"] == "relic" or n["kind"] == "fuel":
				var l := OmniLight3D.new()
				l.light_color = Color(1.0, 0.80, 0.22) if n["kind"] == "relic" else Color(1.0, 0.54, 0.14)
				l.light_energy = 1.6
				l.omni_range = 10.0
				l.position = Vector3(0.0, 1.4, 0.0)
				holder.add_child(l)
			holder.position = Vector3(float(n["x"]), float(n["y"]), float(n["z"]))
			var col_bodies: Array[CollisionObject3D] = assets.attach_tight_colliders(
				mdl,
				AssetLibrary.LAYER_ENTITIES,
				false,
				{"entity_part": "cache", "node_id": nid}
			)
			holder.set_meta("col_bodies", col_bodies)
			add_child(holder)
			_node_meshes[nid] = holder
		var node3d: Node3D = _node_meshes[nid]
		var active: bool = not bool(n["harvested"])
		if node3d.visible != active:
			node3d.visible = active
			var bodies: Array = node3d.get_meta("col_bodies", [])
			for b in bodies:
				if is_instance_valid(b) and b is CollisionObject3D:
					(b as CollisionObject3D).collision_layer = AssetLibrary.LAYER_ENTITIES if active else 0

func _sync_packs() -> void:
	var live_ids: Dictionary = {}
	for dp in sim.deployed_backpacks:
		var pid: String = dp["id"]
		live_ids[pid] = true
		if not _pack_meshes.has(pid):
			var tier: String = String(dp["container"].get("tier", "scavenger"))
			var holder := Node3D.new()
			holder.name = pid
			var p_mdl: Node3D = assets.instantiate_model("backpack_" + tier, Vector3.ONE * 1.45)
			holder.add_child(p_mdl)
			assets.attach_tight_colliders(
				p_mdl,
				AssetLibrary.LAYER_ENTITIES,
				true,
				{"entity_part": "backpack", "pack_id": pid}
			)
			var lbl := Label3D.new()
			lbl.text = String(dp["container"]["name"])
			lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			lbl.font_size = 28
			lbl.pixel_size = 0.012
			lbl.modulate = Color(0.98, 0.86, 0.45)
			lbl.outline_modulate = Color(0.06, 0.05, 0.04)
			lbl.outline_size = 6
			lbl.position = Vector3(0.0, 1.45, 0.0)
			holder.add_child(lbl)
			add_child(holder)
			_pack_meshes[pid] = holder
		var pnode: Node3D = _pack_meshes[pid]
		pnode.position = Vector3(float(dp["x"]), float(dp["y"]), float(dp["z"]))
		pnode.rotation.y = float(dp["yaw"])

	for pid in _pack_meshes.keys().duplicate():
		if not live_ids.has(pid):
			(_pack_meshes[pid] as Node3D).queue_free()
			_pack_meshes.erase(pid)

func _sync_enemies(_dt: float) -> void:
	var live: Dictionary = {}
	for e in sim.enemies:
		var eid: String = e["id"]
		if e["state"] == "dead":
			if _enemy_nodes.has(eid):
				(_enemy_nodes[eid]["root"] as Node3D).queue_free()
				_enemy_nodes.erase(eid)
			continue
		live[eid] = true
		if not _enemy_nodes.has(eid):
			var root := Node3D.new()
			root.name = eid
			var kind: String = e["kind"]
			var is_boss: bool = bool(e["is_boss"])
			var sc: float = 1.28 if is_boss else 1.0
			var mdl: Node3D = assets.instantiate_model("enemy_" + kind, Vector3.ONE * sc)
			root.add_child(mdl)
			assets.attach_tight_colliders(
				mdl,
				AssetLibrary.LAYER_ENTITIES,
				true,
				{"entity_part": "enemy", "enemy_id": eid}
			)

			var hp_h: float = 2.6 if kind == "raider" else (3.6 if kind == "stalker" else (4.2 if kind == "skiff" else 6.0))
			hp_h *= sc
			if is_boss:
				var crest: Node3D = assets.instantiate_model("enemy_boss_crest", Vector3.ONE * (1.25 * sc))
				crest.position = Vector3(0.0, hp_h - 0.5, 0.0)
				root.add_child(crest)

			var lbl := Label3D.new()
			lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			lbl.font_size = 34 if is_boss else 24
			lbl.pixel_size = 0.015
			lbl.modulate = Color(1.0, 0.78, 0.25) if is_boss else Color(1.0, 0.36, 0.26)
			lbl.outline_modulate = Color(0.05, 0.04, 0.03)
			lbl.outline_size = 7
			lbl.position = Vector3(0.0, hp_h + 0.45, 0.0)
			root.add_child(lbl)

			add_child(root)
			_enemy_nodes[eid] = {"root": root, "mdl": mdl, "lbl": lbl, "base_scale": sc}

		var entry: Dictionary = _enemy_nodes[eid]
		var rnode: Node3D = entry["root"]
		var phase: float = float(e["anim_phase"])
		var bob: float = 0.0
		match String(e["kind"]):
			"raider": bob = abs(sin(phase * 1.4)) * 0.14
			"skiff": bob = sin(phase * 0.8) * 0.22 + 0.25
			"stalker": bob = abs(sin(phase * 1.8)) * 0.18
			"wurm": bob = sin(phase * 0.7) * 0.45
		rnode.position = Vector3(float(e["x"]), float(e["y"]) + bob, float(e["z"]))
		rnode.rotation.y = float(e["yaw"])

		var lbl: Label3D = entry["lbl"]
		var hp_pct: float = float(e["hp"]) / maxf(1.0, float(e["max_hp"]))
		var show_bar: bool = bool(e["is_boss"]) or hp_pct < 0.99
		lbl.visible = show_bar
		if show_bar:
			var nm: String = String(e["boss_title"]) if bool(e["is_boss"]) else String(GameData.ENEMY_SPECS[e["kind"]]["name"])
			lbl.text = "%s [%d/%d]" % [nm, int(ceil(float(e["hp"]))), int(e["max_hp"])]

func _sync_corpses() -> void:
	var live: Dictionary = {}
	for cp in sim.corpse_loots:
		if bool(cp.get("looted", false)):
			continue
		var cid: String = String(cp["id"])
		live[cid] = true
		if not _corpse_nodes.has(cid):
			var root := Node3D.new()
			root.name = "Corpse_" + cid
			var kind: String = String(cp.get("kind", "raider"))
			var is_boss: bool = bool(cp.get("is_boss", false))
			var sc: float = 1.24 if is_boss else 1.0
			var mdl: Node3D = assets.instantiate_model("enemy_" + kind, Vector3.ONE * sc)
			if kind == "skiff" or kind == "wurm":
				mdl.rotation = Vector3(-0.28, 0.0, 0.56)
				mdl.position = Vector3(0.0, 0.25, 0.0)
			else:
				mdl.rotation = Vector3(0.24, 0.0, 1.42)
				mdl.position = Vector3(0.0, 0.32, 0.0)
			root.add_child(mdl)

			# Salvage beacon light so fallen corpses & boss wrecks gleam in the desert dust
			var beacon := OmniLight3D.new()
			beacon.light_color = Color(1.0, 0.80, 0.26) if is_boss else Color(0.96, 0.72, 0.28)
			beacon.light_energy = 2.6 if is_boss else 1.8
			beacon.omni_range = 14.0 if is_boss else 10.0
			beacon.position = Vector3(0.0, 1.35, 0.0)
			root.add_child(beacon)

			var lbl := Label3D.new()
			lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			lbl.font_size = 34 if is_boss else 26
			lbl.pixel_size = 0.015
			lbl.modulate = Color(1.0, 0.86, 0.34)
			lbl.outline_modulate = Color(0.06, 0.05, 0.03)
			lbl.outline_size = 7
			lbl.position = Vector3(0.0, 2.25 if not is_boss else 3.1, 0.0)
			root.add_child(lbl)

			root.position = Vector3(float(cp["x"]), float(cp["y"]), float(cp["z"]))
			root.rotation.y = float(cp.get("yaw", 0.0))
			add_child(root)
			_corpse_nodes[cid] = {"root": root, "lbl": lbl}

		var entry: Dictionary = _corpse_nodes[cid]
		var items_cnt: int = (cp["container"]["items"] as Array).size() if cp.has("container") else 0
		(entry["lbl"] as Label3D).text = "[E] LOOT %s (%d)" % [String(cp["name"]).to_upper(), items_cnt]

	for cid in _corpse_nodes.keys().duplicate():
		if not live.has(cid):
			(_corpse_nodes[cid]["root"] as Node3D).queue_free()
			_corpse_nodes.erase(cid)

func _sync_projectiles() -> void:
	var live: Dictionary = {}
	for p in sim.projectiles:
		var pid: int = int(p["id"])
		live[pid] = true
		if not _proj_meshes.has(pid):
			var mi := MeshInstance3D.new()
			mi.mesh = _proj_sphere
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var rad: float = float(p["radius"])
			mi.scale = Vector3(rad * 1.3, rad * 1.3, rad * 4.5)
			var mat := StandardMaterial3D.new()
			var col: Color = p["color"]
			mat.albedo_color = col
			mat.emission_enabled = true
			mat.emission = col
			mat.emission_energy_multiplier = 4.5
			mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			mi.material_override = mat
			add_child(mi)
			_proj_meshes[pid] = mi
		var mi: MeshInstance3D = _proj_meshes[pid]
		var pos: Vector3 = p["pos"]
		var vel: Vector3 = p["vel"]
		mi.global_position = pos
		if vel.length_squared() > 0.1:
			mi.look_at(pos + vel.normalized(), Vector3.UP)

	for pid in _proj_meshes.keys().duplicate():
		if not live.has(pid):
			(_proj_meshes[pid] as MeshInstance3D).queue_free()
			_proj_meshes.erase(pid)
