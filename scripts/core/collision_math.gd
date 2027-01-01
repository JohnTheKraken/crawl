class_name CollisionMath
extends RefCounted

## Unified solid collision & physical wind-shelter solver for CRAWL.
## Mirrors collision.ts: all 10 deck modules (x2.2), walkable doorways, railings,
## rear ramp, underbelly, static world colliders, projectile hits, and haboob shelter raycasts.

static func get_module_local_boxes(mod_type: String, completed: bool) -> Array[Dictionary]:
	if not completed:
		return [{"min_x": -6.2, "max_x": 6.2, "min_z": -6.2, "max_z": 6.2, "min_y": 0.0, "max_y": 6.0}]
	var raw: Array[Array] = []
	match mod_type:
		"wall":
			# L-shaped Quarter-Crawler Red Steel Bastion Walls (Orange Reinforced Floor [-7.8..+7.8] is 100% walkable!)
			raw = [
				[-13.65, 4.65, -13.95, -12.05, 0.0, 4.35], # Front Red Steel Bastion Wall
				[-13.95, -12.05, -13.65, 9.25, 0.0, 4.35], # Outer Flank Red Steel Bastion Wall
			]
		"cannon":
			raw = [[-3.35, 3.35, -3.35, 3.35, 0.0, 3.8]]
		"solar":
			raw = [[-2.8, 2.8, -2.6, 2.6, 0.0, 3.4]]
		"house":
			raw = [
				[-4.05, 4.05, -3.95, -3.45, 0.0, 3.9],
				[-4.05, -3.55, -3.9, 3.85, 0.0, 3.9],
				[3.55, 4.05, -3.9, 3.85, 0.0, 3.9],
				[-3.9, -1.25, 3.35, 3.85, 0.0, 3.9],
				[1.25, 3.9, 3.35, 3.85, 0.0, 3.9],
				[-3.35, -1.05, -3.3, 0.9, 0.0, 1.1],
				[1.0, 3.25, -2.85, -1.35, 0.0, 1.15],
			]
		"armory":
			raw = [
				[-4.25, 4.25, -4.1, -3.5, 0.0, 4.1],
				[-4.25, -3.7, -3.9, 3.85, 0.0, 4.1],
				[3.7, 4.25, -3.9, 3.85, 0.0, 4.1],
				[-2.65, 2.65, -3.15, -1.45, 0.0, 1.25],
				[-3.4, -1.8, 0.85, 2.15, 0.0, 1.1],
				[1.8, 3.4, 0.55, 3.25, 0.0, 1.1],
			]
		"medbay":
			raw = [
				[-4.15, 4.15, -4.15, -3.65, 0.0, 3.9],
				[-4.15, -3.65, -4.0, 4.0, 0.0, 3.9],
				[3.65, 4.15, -4.0, 4.0, 0.0, 3.9],
				[-2.95, -0.65, -3.05, 1.05, 0.0, 0.9],
				[1.35, 3.05, -3.05, -1.95, 0.0, 2.2],
			]
		"smithy":
			raw = [
				[-3.45, -0.15, -3.35, -0.65, 0.0, 2.8],
				[-0.2, 1.4, 0.15, 1.05, 0.0, 1.45],
				[-2.55, -1.25, 0.85, 2.15, 0.0, 1.35],
				[1.85, 3.15, -2.15, -1.05, 0.0, 2.3],
				[-4.15, -3.65, -3.95, -3.45, 0.0, 4.3],
				[3.65, 4.15, -3.95, -3.45, 0.0, 4.3],
				[-4.15, -3.65, 3.45, 3.95, 0.0, 4.3],
				[3.65, 4.15, 3.45, 3.95, 0.0, 4.3],
			]
		"condenser":
			raw = [
				[-0.6, 0.6, -0.6, 0.6, 0.0, 9.0],
				[-3.7, -0.9, 0.2, 3.0, 0.0, 3.3],
				[0.9, 3.7, 0.2, 3.0, 0.0, 3.3],
			]
		"refinery":
			raw = [
				[-3.35, 0.15, -2.95, 0.55, 0.0, 7.5],
				[0.45, 3.75, -2.85, 0.45, 0.0, 3.7],
				[0.45, 3.75, 0.65, 3.95, 0.0, 3.7],
				[-2.65, -0.55, 1.05, 3.15, 0.0, 2.0],
			]
		"cargo":
			raw = [
				[-3.95, -0.45, -3.65, 3.65, 0.0, 3.0],
				[0.55, 3.85, -3.35, 2.15, 0.0, 2.7],
			]
	var s: float = GameData.CANNON_SCALE if mod_type == "cannon" else GameData.MODULE_SCALE
	var out: Array[Dictionary] = []
	for r in raw:
		var rx0: float = r[0] * s
		var rx1: float = r[1] * s
		var rz0: float = r[2] * s
		var rz1: float = r[3] * s
		if mod_type == "cannon":
			# Match colossal Blue Siege Dome Cannon barbette footprint (~15.5m half-size inside 21m pad)
			rx0 = -4.35 * s; rx1 = 4.35 * s
			rz0 = -4.35 * s; rz1 = 4.35 * s
		out.append({
			"min_x": rx0, "max_x": rx1,
			"min_z": rz0, "max_z": rz1,
			"min_y": r[4] * s, "max_y": r[5] * s,
		})
	return out

static func push_circle_out_of_aabb(px: float, pz: float, rad: float, min_x: float, max_x: float, min_z: float, max_z: float) -> Vector2:
	var cx: float = clampf(px, min_x, max_x)
	var cz: float = clampf(pz, min_z, max_z)
	var dx: float = px - cx
	var dz: float = pz - cz
	var dist_sq: float = dx * dx + dz * dz
	if dist_sq >= rad * rad:
		return Vector2(px, pz)
	if dist_sq > 1e-8:
		var d: float = sqrt(dist_sq)
		var push: float = rad - d
		return Vector2(px + (dx / d) * push, pz + (dz / d) * push)
	# Center inside box -> push to nearest edge
	var dl: float = abs(px - min_x)
	var dr: float = abs(max_x - px)
	var dt: float = abs(pz - min_z)
	var db: float = abs(max_z - pz)
	var m: float = minf(minf(dl, dr), minf(dt, db))
	if m == dl:
		return Vector2(min_x - rad, pz)
	elif m == dr:
		return Vector2(max_x + rad, pz)
	elif m == dt:
		return Vector2(px, min_z - rad)
	return Vector2(px, max_z + rad)

static func push_circle_out_of_obb(px: float, pz: float, rad: float, cx: float, cz: float, hw: float, hd: float, rot: float) -> Vector2:
	var c: float = cos(-rot)
	var s: float = sin(-rot)
	var dx: float = px - cx
	var dz: float = pz - cz
	var lx: float = dx * c - dz * s
	var lz: float = dx * s + dz * c
	var pushed: Vector2 = push_circle_out_of_aabb(lx, lz, rad, -hw, hw, -hd, hd)
	if pushed.x == lx and pushed.y == lz:
		return Vector2(px, pz)
	var ic: float = cos(rot)
	var is_: float = sin(rot)
	return Vector2(cx + pushed.x * ic - pushed.y * is_, cz + pushed.x * is_ + pushed.y * ic)

static func push_circle_out_of_circle(px: float, pz: float, rad: float, cx: float, cz: float, cr: float) -> Vector2:
	var dx: float = px - cx
	var dz: float = pz - cz
	var min_d: float = rad + cr
	var d2: float = dx * dx + dz * dz
	if d2 >= min_d * min_d:
		return Vector2(px, pz)
	if d2 < 1e-8:
		return Vector2(cx + min_d, cz)
	var d: float = sqrt(d2)
	return Vector2(cx + (dx / d) * min_d, cz + (dz / d) * min_d)

static func build_world_static_colliders(pois: Array[Dictionary], props: Array[Dictionary]) -> Array[Dictionary]:
	var cols: Array[Dictionary] = []
	var add_circle := func(x: float, z: float, r: float, min_y: float, max_y: float):
		cols.append({"shape": "circle", "x": x, "z": z, "r": r, "min_y": min_y, "max_y": max_y})
	var add_obb := func(x: float, z: float, hw: float, hd: float, rot: float, min_y: float, max_y: float):
		cols.append({"shape": "obb", "x": x, "z": z, "hw": hw, "hd": hd, "rot": rot, "min_y": min_y, "max_y": max_y})

	for mesa in TerrainMath.SCENIC_MESAS:
		var gy: float = TerrainMath.get_height(float(mesa["x"]), float(mesa["z"]))
		add_circle.call(float(mesa["x"]), float(mesa["z"]), float(mesa["radius"]) * 0.88, gy - 6.0, gy + float(mesa["height"]))

	for prop in props:
		var k: String = prop["kind"]
		var py: float = float(prop["y"])
		if k == "rock":
			var r: float = float(prop["radius"])
			add_circle.call(float(prop["x"]), float(prop["z"]), r * 0.92, py - 2.0, py + r * 1.15)
		elif k == "pylon":
			add_circle.call(float(prop["x"]), float(prop["z"]), 0.9, py - 1.0, py + 18.0)

	for poi in pois:
		var px: float = float(poi["x"])
		var pz: float = float(poi["z"])
		var py: float = TerrainMath.get_height(px, pz)
		var kind: String = poi["kind"]
		match kind:
			"town":
				# 120x120 walled city with 4 gates
				for side in [-60.0, 60.0]:
					add_obb.call(px - 34.0, pz + side, 26.0, 2.2, 0.0, py - 4.0, py + 11.5)
					add_obb.call(px + 34.0, pz + side, 26.0, 2.2, 0.0, py - 4.0, py + 11.5)
					add_obb.call(px + side, pz - 34.0, 2.2, 26.0, 0.0, py - 4.0, py + 11.5)
					add_obb.call(px + side, pz + 34.0, 2.2, 26.0, 0.0, py - 4.0, py + 11.5)
				for cx_off in [-60.0, 60.0]:
					for cz_off in [-60.0, 60.0]:
						add_circle.call(px + cx_off, pz + cz_off, 4.5, py - 4.0, py + 18.0)
				for b in TerrainMath.get_town_buildings():
					var bx: float = px + float(b["x"])
					var bz: float = pz + float(b["z"])
					var by: float = TerrainMath.get_height(bx, bz)
					add_obb.call(bx, bz, float(b["hw"]), float(b["hd"]), float(b["rot"]), by - 3.0, by + float(b["h"]))
				add_obb.call(px + 11.0, pz - 12.0, 1.4, 1.0, 0.0, py - 2.0, py + 3.6)
			"outpost":
				add_obb.call(px - 4.0, pz - 3.0, 6.1, 4.6, 0.0, py - 2.0, py + 6.2)
				add_obb.call(px + 4.0, pz + 3.5, 1.2, 0.8, 0.0, py - 2.0, py + 3.4)
				add_circle.call(px - 9.0, pz - 7.0, 2.3, py - 2.0, py + 36.0)
			"fortress":
				add_obb.call(px - 34.0, pz, 2.8, 34.0, 0.0, py - 4.0, py + 14.0)
				add_obb.call(px + 34.0, pz, 2.8, 34.0, 0.0, py - 4.0, py + 14.0)
				for side in [-34.0, 34.0]:
					add_obb.call(px - 19.5, pz + side, 14.5, 2.8, 0.0, py - 4.0, py + 14.0)
					add_obb.call(px + 19.5, pz + side, 14.5, 2.8, 0.0, py - 4.0, py + 14.0)
				add_obb.call(px, pz - 10.0, 7.5, 6.5, 0.0, py - 4.0, py + 22.0)
			"wreck":
				add_obb.call(px, pz, 9.0, 5.5, 0.5, py - 3.0, py + 6.5)
				add_obb.call(px + 6.0, pz - 5.0, 4.5, 1.4, 0.8, py - 3.0, py + 9.0)
			"caravan":
				for w_off in [Vector3(-9.0, -4.0, 0.3), Vector3(7.0, -6.0, -0.45), Vector3(1.0, 9.0, 1.1)]:
					add_obb.call(px + w_off.x, pz + w_off.y, 3.4, 1.6, w_off.z, py - 2.0, py + 3.0)
			"raid_site":
				add_obb.call(px - 6.0, pz - 4.0, 2.8, 1.5, 0.6, py - 2.0, py + 2.6)
				add_obb.call(px + 7.0, pz + 5.0, 2.8, 1.5, -0.9, py - 2.0, py + 2.6)
			"cave":
				add_circle.call(px - 10.0, pz + 2.0, 4.8, py - 3.0, py + 13.0)
				add_circle.call(px + 10.0, pz + 2.0, 4.8, py - 3.0, py + 13.0)
				add_obb.call(px, pz - 10.5, 11.5, 3.5, 0.0, py - 3.0, py + 13.0)
			"oasis":
				for k in range(6):
					var ang: float = float(k) * TAU / 6.0
					add_circle.call(px + cos(ang) * 13.5, pz + sin(ang) * 13.5, 0.55, py - 2.0, py + 8.0)
			"raider_camp":
				for s in range(10):
					if s == 0 or s == 5:
						continue
					var ang: float = float(s) * TAU / 10.0
					add_obb.call(px + cos(ang) * 16.0, pz + sin(ang) * 16.0, 3.3, 0.55, ang + PI * 0.5, py - 2.0, py + 3.8)
				add_obb.call(px, pz, 2.1, 2.1, 0.0, py - 2.0, py + 12.2)

	return cols

static func resolve_world_colliders(px: float, py: float, pz: float, rad: float, height: float, world_cols: Array[Dictionary]) -> Vector2:
	var cur := Vector2(px, pz)
	for col in world_cols:
		if py + height < float(col["min_y"]) or py > float(col["max_y"]):
			continue
		if col["shape"] == "circle":
			cur = push_circle_out_of_circle(cur.x, cur.y, rad, float(col["x"]), float(col["z"]), float(col["r"]))
		else:
			cur = push_circle_out_of_obb(cur.x, cur.y, rad, float(col["x"]), float(col["z"]), float(col["hw"]), float(col["hd"]), float(col["rot"]))
	return cur

static func point_hits_static_collider(px: float, py: float, pz: float, world_cols: Array[Dictionary]) -> bool:
	for col in world_cols:
		if py < float(col["min_y"]) or py > float(col["max_y"]):
			continue
		if col["shape"] == "circle":
			var dx: float = px - float(col["x"])
			var dz: float = pz - float(col["z"])
			var r: float = float(col["r"])
			if dx * dx + dz * dz <= r * r:
				return true
		else:
			var rot: float = float(col["rot"])
			var c: float = cos(-rot)
			var s: float = sin(-rot)
			var dx: float = px - float(col["x"])
			var dz: float = pz - float(col["z"])
			var lx: float = dx * c - dz * s
			var lz: float = dx * s + dz * c
			if abs(lx) <= float(col["hw"]) and abs(lz) <= float(col["hd"]):
				return true
	return false

static func ray2d_hits_aabb(ox: float, oz: float, dx: float, dz: float, max_dist: float, min_x: float, max_x: float, min_z: float, max_z: float) -> bool:
	var t_min: float = 0.0
	var t_max: float = max_dist
	if abs(dx) < 1e-6:
		if ox < min_x or ox > max_x:
			return false
	else:
		var tx1: float = (min_x - ox) / dx
		var tx2: float = (max_x - ox) / dx
		t_min = maxf(t_min, minf(tx1, tx2))
		t_max = minf(t_max, maxf(tx1, tx2))
	if abs(dz) < 1e-6:
		if oz < min_z or oz > max_z:
			return false
	else:
		var tz1: float = (min_z - oz) / dz
		var tz2: float = (max_z - oz) / dz
		t_min = maxf(t_min, minf(tz1, tz2))
		t_max = minf(t_max, maxf(tz1, tz2))
	return t_max >= maxf(0.0, t_min) and t_min <= max_dist

static func ray2d_hits_circle(ox: float, oz: float, dx: float, dz: float, max_dist: float, cx: float, cz: float, r: float) -> bool:
	var fx: float = ox - cx
	var fz: float = oz - cz
	var b: float = 2.0 * (fx * dx + fz * dz)
	var c: float = fx * fx + fz * fz - r * r
	if c <= 0.0:
		return true
	var disc: float = b * b - 4.0 * c
	if disc < 0.0:
		return false
	var t: float = (-b - sqrt(disc)) * 0.5
	return t >= 0.0 and t <= max_dist

static func resolve_deck_collisions(
	lx: float, ly: float, lz: float, rad: float,
	cols: int, rows: int, modules: Array[Dictionary]
) -> Vector2:
	var cur := Vector2(lx, lz)
	var half_w: float = GameData.get_deck_half_w(cols)
	var half_l: float = GameData.get_deck_half_l(rows)
	var rel_y: float = ly - GameData.DECK_HEIGHT
	var helm_z0: float = -half_l # Front bow edge reference where Yellow Bow Helm origin sits

	# ── A. COMPANIONWAY STAIRWELL & UNDER-DECK BELLY ENGINE ROOM ──────────────
	# Check if player is currently INSIDE the enclosed Companionway Stairwell (x in [-2.55..2.55], z in [7.2..19.6])
	var in_stair_corridor: bool = (
		abs(cur.x) <= 2.55
		and cur.y >= helm_z0 + 7.25
		and cur.y <= helm_z0 + 19.65
		and rel_y <= 0.45
	)
	if in_stair_corridor and (rel_y < -0.18 or cur.y < helm_z0 + 9.0):
		# Full-height stairwell side walls keep player strictly on the steps at ALL elevations!
		cur.x = clampf(cur.x, -2.35 + rad, 2.35 - rad)
		return cur

	if rel_y < -1.6:
		# Lower stairwell approach or Main Belly Engine Room Hall (z = helm_z0+19.0 .. helm_z0+54.2)
		if cur.y < helm_z0 + 19.3:
			cur.x = clampf(cur.x, -2.35 + rad, 2.35 - rad)
			cur.y = maxf(cur.y, helm_z0 + 7.3 + rad)
		else:
			cur.x = clampf(cur.x, -17.4 + rad, 17.4 - rad)
			cur.y = minf(cur.y, helm_z0 + 54.0 - rad)
			# Front Engine Room bulkhead wall at z = helm_z0 + 19.3 (open stairwell mouth at |x| <= 2.35!)
			if abs(cur.x) > 2.35 - rad:
				cur.y = maxf(cur.y, helm_z0 + 19.3 + rad)
			# Solid Engine Room machinery skids (leave wide 12m center glass-strip aisle & perimeter walkways!)
			var mach_boxes: Array[Array] = [
				[-13.5, -7.2, helm_z0 + 22.8, helm_z0 + 29.4], # Port V16 Diesel Engine
				[7.2, 13.5, helm_z0 + 22.8, helm_z0 + 29.4],   # Starboard V16 Diesel Engine
				[-13.2, -7.6, helm_z0 + 35.2, helm_z0 + 39.8], # High-Pressure Fuel Manifold
				[7.6, 13.2, helm_z0 + 35.2, helm_z0 + 39.8],   # Hydraulic Track Drive Gearbox
			]
			for mb in mach_boxes:
				cur = push_circle_out_of_aabb(cur.x, cur.y, rad, mb[0], mb[1], mb[2], mb[3])
		return cur

	# ── B. YELLOW PANORAMIC BOW HELM & COMPANIONWAY DOGHOUSE EXTERIOR WALLS ───
	if rel_y >= -1.6 and rel_y < 4.5:
		# Exterior walls of the Companionway Stairwell Doghouse on top deck (so top-deck players never walk into stair hole from outside!)
		if not in_stair_corridor:
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, -2.90, -2.35, helm_z0 + 7.40, helm_z0 + 19.90)
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, 2.35, 2.90, helm_z0 + 7.40, helm_z0 + 19.90)
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, -2.90, 2.90, helm_z0 + 19.35, helm_z0 + 19.95)

		# Yellow Bow Helm side walls at x = +-7.65, leaving BOTH opposite side doors wide OPEN at z = [helm_z0 + 0.8 .. helm_z0 + 5.0]!
		for side in [-1.0, 1.0]:
			var wx: float = side * 7.65
			# Forward side wall segment (helm_z0 - 5.9 .. helm_z0 + 0.8)
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, wx - 0.35, wx + 0.35, helm_z0 - 5.9, helm_z0 + 0.8)
			# Rear side wall segment (helm_z0 + 5.0 .. helm_z0 + 7.6)
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, wx - 0.35, wx + 0.35, helm_z0 + 5.0, helm_z0 + 7.6)
			# Rear Helm bulkhead wings left & right of open Engine Room Door (x = [-2.3 .. +2.3] at z = helm_z0 + 7.45)
			var x_in: float = 2.32 if side > 0.0 else -7.85
			var x_out: float = 7.85 if side > 0.0 else -2.32
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, x_in, x_out, helm_z0 + 7.15, helm_z0 + 7.75)

		# Keep player cleanly inside front tapered panoramic glass nose (z < helm_z0 - 2.6)
		if abs(cur.x) < 7.8 and cur.y < helm_z0 - 2.6:
			var t_nose: float = clampf((-cur.y + (helm_z0 - 5.6)) / 6.6, 0.0, 1.0)
			var max_nose_x: float = lerpf(7.35, 4.85, t_nose)
			cur.x = clampf(cur.x, -max_nose_x + rad, max_nose_x - rad)
			cur.y = maxf(cur.y, helm_z0 - 11.85 + rad)
			# Small steering binnacle post ahead of seat (leaves wide clear space around Driver's Seat & Radar!)
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, -0.75, 0.75, helm_z0 - 9.45, helm_z0 - 8.85)
			cur = push_circle_out_of_aabb(cur.x, cur.y, rad, 1.25, 2.25, helm_z0 - 9.25, helm_z0 - 8.35)

	# ── C. DECK MODULE SOLID BOXES (walkable doorways & Orange Floor preserved!) ─
	for mod in modules:
		var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)
		var rot: float = float(int(mod["rotation"])) * PI * 0.5
		var c: float = cos(rot)
		var s: float = sin(rot)
		var dx: float = cur.x - tc.x
		var dz: float = cur.y - tc.y
		var mx: float = dx * c - dz * s
		var mz: float = dx * s + dz * c
		var boxes: Array[Dictionary] = get_module_local_boxes(mod["type"], bool(mod["completed"]))
		for box in boxes:
			if rel_y + GameData.PLAYER_EYE_HEIGHT > float(box["min_y"]) and rel_y < float(box["max_y"]):
				var p: Vector2 = push_circle_out_of_aabb(mx, mz, rad, float(box["min_x"]), float(box["max_x"]), float(box["min_z"]), float(box["max_z"]))
				if p.x != mx or p.y != mz:
					mx = p.x
					mz = p.y
					cur.x = tc.x + mx * c + mz * s
					cur.y = tc.y - mx * s + mz * c

	# ── D. PERIMETER DECK SAFETY RAILINGS (leave Bow Helm + 4 Ladder mouths clear!) ──
	if rel_y > -0.45 and rel_y < 1.15 and cur.y <= half_l + 0.15 and cur.y >= -half_l - 0.35:
		cur.x = clampf(cur.x, -half_w + 0.25 + rad, half_w - 0.25 - rad)
		var near_front_ladder: bool = abs(abs(cur.x) - GameData.LADDER_X_OFFSET) < 1.85
		var inside_helm_footprint: bool = abs(cur.x) < 7.45
		if not near_front_ladder and not inside_helm_footprint:
			cur.y = maxf(cur.y, -half_l + 0.25 + rad)
		var near_rear_ladder: bool = abs(abs(cur.x) - GameData.LADDER_X_OFFSET) < 1.85
		if not near_rear_ladder:
			cur.y = minf(cur.y, half_l - 0.25 - rad)

	return cur

static func check_wind_shelter(
	wx: float, wy: float, wz: float, on_crawler: bool, wind_angle: float,
	crawler: Dictionary, modules: Array[Dictionary], pois: Array[Dictionary], world_cols: Array[Dictionary]
) -> Dictionary:
	var up_x: float = -cos(wind_angle)
	var up_z: float = -sin(wind_angle)
	var torso_y: float = wy + 1.1

	# 1. Cave POI shelter
	for poi in pois:
		if poi["kind"] == "cave":
			var dx: float = wx - float(poi["x"])
			var dz: float = wz - float(poi["z"])
			var r: float = float(poi["radius"]) + 4.0
			if dx * dx + dz * dz <= r * r:
				return {"sheltered": true, "source": "cave"}

	var cols: int = int(crawler["cols"])
	var rows: int = int(crawler["rows"])
	var half_w: float = GameData.get_deck_half_w(cols)
	var half_l: float = GameData.get_deck_half_l(rows)
	var cyaw: float = float(crawler["yaw"])
	var cdx: float = wx - float(crawler["x"])
	var cdz: float = wz - float(crawler["z"])
	var lx: float = cdx * cos(cyaw) - cdz * sin(cyaw)
	var lz: float = cdx * sin(cyaw) + cdz * cos(cyaw)
	var ly: float = wy - float(crawler["y"])

	# Local upwind vector
	var lup_x: float = up_x * cos(cyaw) - up_z * sin(cyaw)
	var lup_z: float = up_x * sin(cyaw) + up_z * cos(cyaw)

	# 2. On Crawler: Inside Bow Helm, Inside Belly Engine Room, or indoors/behind deck modules!
	if on_crawler:
		var rel_torso_y: float = ly + 1.1 - GameData.DECK_HEIGHT
		# Inside Yellow Panoramic Bow Helm cockpit
		if abs(lx) <= 7.8 and lz >= -half_l - 12.6 and lz <= -half_l + 7.7 and rel_torso_y >= -2.5 and rel_torso_y <= 4.8:
			return {"sheltered": true, "source": "helm"}
		# Inside Under-Deck Belly Engine Room & Companionway Stairwell
		if rel_torso_y < -0.5 and abs(lx) <= 18.5 and lz >= -half_l + 7.0 and lz <= -half_l + 55.0:
			return {"sheltered": true, "source": "engine_room"}
		for mod in modules:
			if not bool(mod["completed"]):
				continue
			var tc: Vector2 = GameData.get_tile_center(int(mod["col"]), int(mod["row"]), cols, rows)
			var rot: float = float(int(mod["rotation"])) * PI * 0.5
			var c: float = cos(rot)
			var s: float = sin(rot)
			var rx: float = (lx - tc.x) * c - (lz - tc.y) * s
			var rz: float = (lx - tc.x) * s + (lz - tc.y) * c
			var mtype: String = mod["type"]
			if (mtype == "house" or mtype == "medbay" or mtype == "armory"):
				if abs(rx) <= 3.8 * GameData.MODULE_SCALE and abs(rz) <= 3.6 * GameData.MODULE_SCALE:
					return {"sheltered": true, "source": "indoors"}
			var rdx: float = lup_x * c - lup_z * s
			var rdz: float = lup_x * s + lup_z * c
			for box in get_module_local_boxes(mtype, true):
				if rel_torso_y >= float(box["min_y"]) - 0.5 and rel_torso_y <= float(box["max_y"]) + 0.4:
					var bh: float = maxf(2.0, float(box["max_y"]) - float(box["min_y"]))
					var shadow: float = clampf(bh * 2.4, 9.5, 24.0)
					if ray2d_hits_aabb(rx, rz, rdx, rdz, shadow, float(box["min_x"]), float(box["max_x"]), float(box["min_z"]), float(box["max_z"])):
						return {"sheltered": true, "source": "cover"}

	# 3. Ground beside Crawler hull wind shadow
	if not on_crawler and ly + 1.1 <= GameData.DECK_HEIGHT + 0.5:
		if ray2d_hits_aabb(lx, lz, lup_x, lup_z, 34.0, -half_w - 3.6, half_w + 3.6, -half_l - GameData.BOW_APRON, half_l + 1.5):
			return {"sheltered": true, "source": "crawler"}

	# 4. World obstacle leeward cover
	for col in world_cols:
		if torso_y < float(col["min_y"]) - 0.5 or torso_y > float(col["max_y"]) + 0.35:
			continue
		var obj_h: float = maxf(2.0, float(col["max_y"]) - float(col["min_y"]))
		var shadow: float = minf(30.0, maxf(8.5, obj_h * 2.25))
		if col["shape"] == "circle":
			if ray2d_hits_circle(wx, wz, up_x, up_z, shadow, float(col["x"]), float(col["z"]), float(col["r"])):
				return {"sheltered": true, "source": "cover"}
		else:
			var rot: float = float(col["rot"])
			var c: float = cos(-rot)
			var s: float = sin(-rot)
			var ox: float = (wx - float(col["x"])) * c - (wz - float(col["z"])) * s
			var oz: float = (wx - float(col["x"])) * s + (wz - float(col["z"])) * c
			var rdx: float = up_x * c - up_z * s
			var rdz: float = up_x * s + up_z * c
			if ray2d_hits_aabb(ox, oz, rdx, rdz, shadow, -float(col["hw"]), float(col["hw"]), -float(col["hd"]), float(col["hd"])):
				return {"sheltered": true, "source": "cover"}

	return {"sheltered": false, "source": "none"}
