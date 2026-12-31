class_name RadarCanvas
extends Control

## Live 320x320 Salvaged Marine-Brass Basin Radar Map drawn natively inside Godot 4 Control.
## Renders the HD Road Warrior x Waterworld brass bezel & scratched glass dial beneath live blips.

var sim: GameSim
var _dial_tex: Texture2D = null

func _init() -> void:
	custom_minimum_size = Vector2(320, 320)
	if ResourceLoader.exists("res://assets/ui/radar_dial.png"):
		_dial_tex = load("res://assets/ui/radar_dial.png") as Texture2D

func _draw() -> void:
	if sim == null:
		return
	var sz: Vector2 = size
	var center: Vector2 = sz * 0.5
	var side: float = minf(sz.x, sz.y)
	var dial_rect := Rect2(center - Vector2(side, side) * 0.5, Vector2(side, side))
	# Inner glass area sits inside the bolted marine brass bezel (~73% radius)
	var rad: float = side * 0.365
	var scale_f: float = rad / GameData.WORLD_RADIUS

	if _dial_tex != null:
		draw_texture_rect(_dial_tex, dial_rect, false)
	else:
		draw_rect(Rect2(Vector2.ZERO, sz), Color(0.05, 0.05, 0.04, 0.96), true)
		draw_circle(center, rad, Color(0.07, 0.075, 0.055, 1.0))
		for frac in [0.33, 0.66, 1.0]:
			draw_arc(center, rad * frac, 0.0, TAU, 48, Color(0.82, 0.58, 0.24, 0.26), 1.2)
		draw_line(Vector2(center.x - rad, center.y), Vector2(center.x + rad, center.y), Color(0.82, 0.58, 0.24, 0.16), 1.0)
		draw_line(Vector2(center.x, center.y - rad), Vector2(center.x, center.y + rad), Color(0.82, 0.58, 0.24, 0.16), 1.0)

	# Subtle animated salvage-sonar sweep line
	var sweep_ang: float = fmod(float(Time.get_ticks_msec()) * 0.0014, TAU)
	var sweep_end := center + Vector2(cos(sweep_ang), sin(sweep_ang)) * rad
	draw_line(center, sweep_end, Color(0.68, 0.84, 0.42, 0.28), 1.8)

	# POIs
	for poi in sim.pois:
		var p := center + Vector2(float(poi["x"]) * scale_f, float(poi["z"]) * scale_f)
		var col: Color = poi["color"] if bool(poi["discovered"]) else Color(0.50, 0.48, 0.40, 0.55)
		draw_circle(p, 5.5 if poi["kind"] == "town" else 4.0, col)
		if bool(poi["cleared"]):
			draw_arc(p, 7.2, 0.0, TAU, 16, Color(0.42, 0.94, 0.54), 1.6)

	# Nearby enemies within 580m of Crawler
	var cx: float = float(sim.crawler["x"])
	var cz: float = float(sim.crawler["z"])
	for e in sim.enemies:
		if e["state"] == "dead":
			continue
		if Vector2(float(e["x"]) - cx, float(e["z"]) - cz).length() <= 580.0:
			var ep := center + Vector2(float(e["x"]) * scale_f, float(e["z"]) * scale_f)
			draw_circle(ep, 3.4 if bool(e["is_boss"]) else 2.2, Color(1.0, 0.28, 0.18))

	# Unlooted fallen corpses / wrecks within 650m
	for cp in sim.corpse_loots:
		if bool(cp.get("looted", false)):
			continue
		if Vector2(float(cp["x"]) - cx, float(cp["z"]) - cz).length() <= 650.0:
			var cpp := center + Vector2(float(cp["x"]) * scale_f, float(cp["z"]) * scale_f)
			draw_circle(cpp, 2.8, Color(1.0, 0.84, 0.28))

	# Rotated War-Rig Crawler triangle
	var cp := center + Vector2(cx * scale_f, cz * scale_f)
	var yaw: float = float(sim.crawler["yaw"])
	var fwd := Vector2(-sin(yaw), -cos(yaw))
	var right := Vector2(cos(yaw), -sin(yaw))
	var tri := PackedVector2Array([
		cp + fwd * 8.5,
		cp - fwd * 5.0 + right * 5.2,
		cp - fwd * 5.0 - right * 5.2,
	])
	draw_colored_polygon(tri, Color(1.0, 0.74, 0.22))

	# Player white dot
	var pp := center + Vector2(float(sim.player["x"]) * scale_f, float(sim.player["z"]) * scale_f)
	draw_circle(pp, 3.0, Color.WHITE)
