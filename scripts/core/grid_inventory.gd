class_name GridInventory
extends RefCounted

## Tarkov-style 2D Grid Inventory engine for CRAWL.
## Supports Belt Pockets (4x1), 3 Backpack Tiers (5x4, 6x5, 7x6), World Loot Caches (5x4),
## item rotation, stack merging, weight & carry-speed modifiers, and quick-transfer.

static var _next_item_id: int = 1

static func create_container(id: String, name: String, cols: int, rows: int, max_kg: float = 999.0, tier: String = "") -> Dictionary:
	return {
		"id": id,
		"name": name,
		"cols": cols,
		"rows": rows,
		"max_kg": max_kg,
		"tier": tier,
		"items": [],
	}

static func create_backpack_container(id: String, tier: String, custom_name: String = "") -> Dictionary:
	var spec: Dictionary = GameData.BACKPACK_SPECS.get(tier, GameData.BACKPACK_SPECS["scavenger"])
	var label: String = custom_name if custom_name != "" else String(spec["name"])
	return create_container(id, label, int(spec["cols"]), int(spec["rows"]), float(spec["max_kg"]), tier)

static func get_item_dims(item: Dictionary) -> Vector2i:
	var spec: Dictionary = GameData.GRID_ITEM_SPECS[item["kind"]]
	var w: int = int(spec["w"])
	var h: int = int(spec["h"])
	return Vector2i(h, w) if bool(item.get("rotated", false)) else Vector2i(w, h)

static func get_container_weight(container: Dictionary) -> float:
	var total: float = 0.0
	for item in container["items"]:
		var spec: Dictionary = GameData.GRID_ITEM_SPECS[item["kind"]]
		total += float(spec["kg"]) * float(int(item["qty"]))
	return total

static func get_occupied_cells(container: Dictionary) -> int:
	var count: int = 0
	for item in container["items"]:
		var d: Vector2i = get_item_dims(item)
		count += d.x * d.y
	return count

static func can_place_item(
	container: Dictionary,
	kind: String,
	x: int,
	y: int,
	rotated: bool,
	ignore_id: String = ""
) -> bool:
	var spec: Dictionary = GameData.GRID_ITEM_SPECS[kind]
	var w: int = int(spec["h"]) if rotated else int(spec["w"])
	var h: int = int(spec["w"]) if rotated else int(spec["h"])
	if x < 0 or y < 0 or x + w > int(container["cols"]) or y + h > int(container["rows"]):
		return false
	for other in container["items"]:
		if ignore_id != "" and other["id"] == ignore_id:
			continue
		var od: Vector2i = get_item_dims(other)
		var ox: int = int(other["x"])
		var oy: int = int(other["y"])
		if x < ox + od.x and x + w > ox and y < oy + od.y and y + h > oy:
			return false
	return true

static func find_first_fit(container: Dictionary, kind: String) -> Dictionary:
	for rot in [false, true]:
		var spec: Dictionary = GameData.GRID_ITEM_SPECS[kind]
		var w: int = int(spec["h"]) if rot else int(spec["w"])
		var h: int = int(spec["w"]) if rot else int(spec["h"])
		for y in range(int(container["rows"]) - h + 1):
			for x in range(int(container["cols"]) - w + 1):
				if can_place_item(container, kind, x, y, rot):
					return {"found": true, "x": x, "y": y, "rotated": rot}
	return {"found": false}

static func add_item_to_container(container: Dictionary, kind: String, amount: int) -> int:
	if not GameData.GRID_ITEM_SPECS.has(kind) or amount <= 0:
		return 0
	var spec: Dictionary = GameData.GRID_ITEM_SPECS[kind]
	var max_stack: int = int(spec["max_stack"])
	var remaining: int = amount
	var added: int = 0

	# 1. Merge into existing partial stacks
	for item in container["items"]:
		if remaining <= 0:
			break
		if item["kind"] == kind and int(item["qty"]) < max_stack:
			var space: int = max_stack - int(item["qty"])
			var take: int = mini(space, remaining)
			item["qty"] = int(item["qty"]) + take
			remaining -= take
			added += take

	# 2. Place new stacks in first available slots
	while remaining > 0:
		var slot: Dictionary = find_first_fit(container, kind)
		if not bool(slot["found"]):
			break
		var take: int = mini(max_stack, remaining)
		var iid: String = "it_%d" % _next_item_id
		_next_item_id += 1
		container["items"].append({
			"id": iid,
			"kind": kind,
			"qty": take,
			"x": int(slot["x"]),
			"y": int(slot["y"]),
			"rotated": bool(slot["rotated"]),
		})
		remaining -= take
		added += take

	return added

static func get_item_at(container: Dictionary, gx: int, gy: int) -> Dictionary:
	for item in container["items"]:
		var d: Vector2i = get_item_dims(item)
		var ox: int = int(item["x"])
		var oy: int = int(item["y"])
		if gx >= ox and gx < ox + d.x and gy >= oy and gy < oy + d.y:
			return item
	return {}

static func remove_item_by_id(container: Dictionary, item_id: String) -> Dictionary:
	var items: Array = container["items"]
	for i in range(items.size()):
		if items[i]["id"] == item_id:
			var removed: Dictionary = items[i]
			items.remove_at(i)
			return removed
	return {}

static func try_place_or_merge(
	src_container: Dictionary,
	item_id: String,
	dst_container: Dictionary,
	gx: int,
	gy: int,
	rotated: bool
) -> bool:
	var item: Dictionary = {}
	for it in src_container["items"]:
		if it["id"] == item_id:
			item = it
			break
	if item.is_empty():
		return false
	var kind: String = item["kind"]
	var spec: Dictionary = GameData.GRID_ITEM_SPECS[kind]
	var max_stack: int = int(spec["max_stack"])

	# Check overlapping items in destination
	var w: int = int(spec["h"]) if rotated else int(spec["w"])
	var h: int = int(spec["w"]) if rotated else int(spec["h"])
	if gx < 0 or gy < 0 or gx + w > int(dst_container["cols"]) or gy + h > int(dst_container["rows"]):
		return false

	var overlaps: Array[Dictionary] = []
	for other in dst_container["items"]:
		if src_container == dst_container and other["id"] == item_id:
			continue
		var od: Vector2i = get_item_dims(other)
		var ox: int = int(other["x"])
		var oy: int = int(other["y"])
		if gx < ox + od.x and gx + w > ox and gy < oy + od.y and gy + h > oy:
			overlaps.append(other)

	if overlaps.size() == 1 and overlaps[0]["kind"] == kind and int(overlaps[0]["qty"]) < max_stack:
		var target: Dictionary = overlaps[0]
		var space: int = max_stack - int(target["qty"])
		var move_qty: int = mini(space, int(item["qty"]))
		target["qty"] = int(target["qty"]) + move_qty
		item["qty"] = int(item["qty"]) - move_qty
		if int(item["qty"]) <= 0:
			remove_item_by_id(src_container, item_id)
		return true

	if overlaps.is_empty():
		var ignore: String = item_id if src_container == dst_container else ""
		if can_place_item(dst_container, kind, gx, gy, rotated, ignore):
			if src_container != dst_container:
				remove_item_by_id(src_container, item_id)
				dst_container["items"].append(item)
			item["x"] = gx
			item["y"] = gy
			item["rotated"] = rotated
			return true

	return false

static func quick_transfer_item(src_container: Dictionary, item_id: String, dst_container: Dictionary) -> bool:
	var item: Dictionary = {}
	for it in src_container["items"]:
		if it["id"] == item_id:
			item = it
			break
	if item.is_empty():
		return false
	var added: int = add_item_to_container(dst_container, item["kind"], int(item["qty"]))
	if added <= 0:
		return false
	item["qty"] = int(item["qty"]) - added
	if int(item["qty"]) <= 0:
		remove_item_by_id(src_container, item_id)
	return true

static func populate_cache_container(node: Dictionary, cargo_silos: int) -> Dictionary:
	var kind: String = node["kind"]
	var base_amt: int = int(node["amount"])
	var boost: float = 1.0 + 0.25 * float(cargo_silos)
	var amt: int = base_amt
	if kind in ["scrap", "timber", "alloy", "cloth"]:
		amt = int(round(float(base_amt) * boost))
	var cache := create_container("cache_" + String(node["id"]), "Desert Supply Cache (%s)" % kind.to_upper(), 5, 4)
	add_item_to_container(cache, kind, amt)
	match kind:
		"scrap":
			add_item_to_container(cache, "alloy", 6)
			add_item_to_container(cache, "ammo", 8)
		"timber":
			add_item_to_container(cache, "cloth", 8)
		"alloy":
			add_item_to_container(cache, "scrap", 14)
		"cloth", "water", "food":
			add_item_to_container(cache, "canteen", 1)
		"fuel":
			add_item_to_container(cache, "scrap", 10)
		"relic":
			add_item_to_container(cache, "alloy", 10)
			add_item_to_container(cache, "medkit", 1)
	return cache
