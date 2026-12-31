class_name RadarCanvas
extends Control

## Live 300x300 Basin Radar Map drawn natively inside Godot 4 Control.

var sim: GameSim

func _init() -> void:
	custom_minimum_size = Vector2(300, 300)

func _draw() -> void:
	if sim == null:
		return
	var sz: Vector2 = size
	var center: Vector2 = sz * 0.5
	var rad: float = minf(sz.x, sz.y) * 0.45
	var scale_f: float = rad / GameData.WORLD_RADIUS

	# Background dish
	draw_rect(Rect2(Vector2.ZERO, sz), Color(0.06, 0.055, 0.045, 0.96), true)
	draw_circle(center, rad, Color(0.09, 0.08, 0.06, 1.0))
	for frac in [0.33, 0.66, 1.0]:
		draw_arc(center, rad * frac, 0.0, TAU, 48, Color(0.82, 0.58, 0.24, 0.26), 1.2)
	draw_line(Vector2(center.x - rad, center.y), Vector2(center.x + rad, center.y), Color(0.82, 0.58, 0.24, 0.16), 1.0)
	draw_line(Vector2(center.x, center.y - rad), Vector2(center.x, center.y + rad), Color(0.82, 0.58, 0.24, 0.16), 1.0)

	# POIs
	for poi in sim.pois:
		var p := center + Vector2(float(poi["x"]) * scale_f, float(poi["z"]) * scale_f)
		var col: Color = poi["color"] if bool(poi["discovered"]) else Color(0.45, 0.42, 0.38, 0.5)
		draw_circle(p, 5.5 if poi["kind"] == "town" else 4.0, col)
		if bool(poi["cleared"]):
			draw_arc(p, 7.0, 0.0, TAU, 16, Color(0.35, 0.95, 0.55), 1.5)

	# Nearby enemies within 580m of Crawler
	var cx: float = float(sim.crawler["x"])
	var cz: float = float(sim.crawler["z"])
	for e in sim.enemies:
		if e["state"] == "dead":
			continue
		if Vector2(float(e["x"]) - cx, float(e["z"]) - cz).length() <= 580.0:
			var ep := center + Vector2(float(e["x"]) * scale_f, float(e["z"]) * scale_f)
			draw_circle(ep, 3.2 if bool(e["is_boss"]) else 2.0, Color(1.0, 0.26, 0.18))

	# Rotated Crawler triangle
	var cp := center + Vector2(cx * scale_f, cz * scale_f)
	var yaw: float = float(sim.crawler["yaw"])
	var fwd := Vector2(-sin(yaw), -cos(yaw))
	var right := Vector2(cos(yaw), -sin(yaw))
	var tri := PackedVector2Array([
		cp + fwd * 8.0,
		cp - fwd * 5.0 + right * 5.0,
		cp - fwd * 5.0 - right * 5.0,
	])
	draw_colored_polygon(tri, Color(0.98, 0.72, 0.20))

	# Player white dot
	var pp := center + Vector2(float(sim.player["x"]) * scale_f, float(sim.player["z"]) * scale_f)
	draw_circle(pp, 3.0, Color.WHITE)
