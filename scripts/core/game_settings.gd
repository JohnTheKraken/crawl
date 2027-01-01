class_name GameSettings
extends RefCounted

## Persistent Graphics, Audio & Gameplay Options Manager for CRAWL v2.1.0 (Godot 4.8 Forward+).
## Persists to user://crawl_settings.json and notifies World, Audio, Player & HUD live.

signal settings_changed()

const SETTINGS_PATH: String = "user://crawl_settings.json"

var data: Dictionary = {}

func _init() -> void:
	reset_to_defaults(false)
	load_from_disk()

func get_defaults() -> Dictionary:
	return {
		# Graphics
		"quality_preset": "High",
		"window_mode": 0, # 0 = Windowed, 1 = Borderless Fullscreen, 2 = Fullscreen
		"vsync": true,
		"render_scale": 1.0,
		"msaa": 1, # 0 = Off, 1 = 2x, 2 = 4x
		"fxaa": true,
		"brightness": 1.08,
		"sdfgi": true,
		"volumetric_fog": true,
		"ssao": true,
		"ssil": true,
		"ssr": true,
		"bloom": true,
		"shadow_distance": 380.0,

		# Audio
		"master_volume": 1.00,
		"sfx_volume": 0.90,
		"footsteps_volume": 0.55,
		"engine_volume": 0.85,
		"wind_volume": 0.80,
		"bass_boost": true,
		"muted": false,

		# Gameplay & Controls
		"mouse_sensitivity": 1.00,
		"cannon_sensitivity": 1.00,
		"invert_y": false,
		"fov": 76.0,
		"camera_shake": 0.85,
		"head_bob": 1.00,
		"flashlight_power": 1.00,
		"show_fps_telemetry": false,
	}

func reset_to_defaults(save_and_emit: bool = true) -> void:
	data = get_defaults()
	if save_and_emit:
		save_to_disk()
		settings_changed.emit()

func set_val(key: String, value: Variant, mark_custom_if_gfx: bool = true) -> void:
	data[key] = value
	if mark_custom_if_gfx and key in [
		"render_scale", "msaa", "fxaa", "sdfgi", "volumetric_fog",
		"ssao", "ssil", "ssr", "bloom", "shadow_distance",
	]:
		data["quality_preset"] = "Custom"
	save_to_disk()
	settings_changed.emit()

func get_val(key: String, fallback: Variant = null) -> Variant:
	return data.get(key, fallback)

func apply_quality_preset(preset: String) -> void:
	data["quality_preset"] = preset
	match preset:
		"Low":
			data["render_scale"] = 0.75
			data["msaa"] = 0
			data["fxaa"] = false
			data["sdfgi"] = false
			data["volumetric_fog"] = false
			data["ssao"] = false
			data["ssil"] = false
			data["ssr"] = false
			data["bloom"] = true
			data["shadow_distance"] = 160.0
		"Medium":
			data["render_scale"] = 0.85
			data["msaa"] = 1
			data["fxaa"] = true
			data["sdfgi"] = false
			data["volumetric_fog"] = true
			data["ssao"] = true
			data["ssil"] = false
			data["ssr"] = false
			data["bloom"] = true
			data["shadow_distance"] = 260.0
		"High":
			data["render_scale"] = 1.00
			data["msaa"] = 1
			data["fxaa"] = true
			data["sdfgi"] = true
			data["volumetric_fog"] = true
			data["ssao"] = true
			data["ssil"] = true
			data["ssr"] = true
			data["bloom"] = true
			data["shadow_distance"] = 380.0
		"Ultra":
			data["render_scale"] = 1.00
			data["msaa"] = 2
			data["fxaa"] = true
			data["sdfgi"] = true
			data["volumetric_fog"] = true
			data["ssao"] = true
			data["ssil"] = true
			data["ssr"] = true
			data["bloom"] = true
			data["shadow_distance"] = 520.0
	save_to_disk()
	settings_changed.emit()

func save_to_disk() -> bool:
	var f := FileAccess.open(SETTINGS_PATH, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(data, "  "))
	f.close()
	return true

func load_from_disk() -> bool:
	if not FileAccess.file_exists(SETTINGS_PATH):
		return false
	var f := FileAccess.open(SETTINGS_PATH, FileAccess.READ)
	if f == null:
		return false
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	if typeof(parsed) != TYPE_DICTIONARY:
		return false
	var defs: Dictionary = get_defaults()
	for k in defs.keys():
		if (parsed as Dictionary).has(k):
			data[k] = parsed[k]
	return true
