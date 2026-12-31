class_name SoundManager
extends Node

## Real Recorded CC0 Audio Pack Sound Engine for CRAWL v1.2.1 (Godot 4.8).
## Replaces synthetic electronic oscillators with 37 mastered 44.1kHz OGG Vorbis
## recordings from CC0/open-license sound packs (Kenney, Red Eclipse, OpenGameArt,
## SoundKit, Longshot Ballistics, qubodup/Za-Games/GameAudio, PlinkFX).
## Features multi-variant non-repeating SFX banks, distinct weapon audio, seamless
## stereo diesel engine & Arrakis wind loops, and live low-pass wind shelter muffling.

const CLIP_BANKS: Dictionary = {
	"engine_loop": ["res://assets/audio/engine_loop.ogg"],
	"wind_loop": ["res://assets/audio/wind_loop.ogg"],
	"horn": ["res://assets/audio/horn.ogg"],

	"weapon_carbine": ["res://assets/audio/weapon_carbine.ogg"],
	"weapon_scattergun": ["res://assets/audio/weapon_scattergun.ogg"],
	"weapon_rail_lance": ["res://assets/audio/weapon_rail_lance.ogg"],
	"weapon_plasma_repeater": ["res://assets/audio/weapon_plasma.ogg"],
	"rifle": ["res://assets/audio/weapon_carbine.ogg"],
	"weapon_reload": ["res://assets/audio/weapon_reload.ogg"],
	"weapon_dryfire": ["res://assets/audio/weapon_dryfire.ogg"],

	"cannon": [
		"res://assets/audio/cannon_01.ogg",
		"res://assets/audio/cannon_02.ogg",
	],
	"explosion": [
		"res://assets/audio/explosion_01.ogg",
		"res://assets/audio/explosion_02.ogg",
		"res://assets/audio/explosion_03.ogg",
	],
	"step_metal": [
		"res://assets/audio/step_metal_01.ogg",
		"res://assets/audio/step_metal_02.ogg",
		"res://assets/audio/step_metal_03.ogg",
		"res://assets/audio/step_metal_04.ogg",
	],
	"step_sand": [
		"res://assets/audio/step_sand_01.ogg",
		"res://assets/audio/step_sand_02.ogg",
		"res://assets/audio/step_sand_03.ogg",
		"res://assets/audio/step_sand_04.ogg",
	],
	"construct_tick": [
		"res://assets/audio/construct_01.ogg",
		"res://assets/audio/construct_02.ogg",
		"res://assets/audio/construct_03.ogg",
		"res://assets/audio/construct_04.ogg",
	],
	"ui_build": [
		"res://assets/audio/ui_build_01.ogg",
		"res://assets/audio/ui_build_02.ogg",
	],
	"ui_loot": [
		"res://assets/audio/ui_loot_01.ogg",
		"res://assets/audio/ui_loot_02.ogg",
		"res://assets/audio/ui_loot_03.ogg",
	],
	"ui_coin": [
		"res://assets/audio/ui_coin_01.ogg",
		"res://assets/audio/ui_coin_02.ogg",
	],
	"ui_hit": [
		"res://assets/audio/ui_hit_01.ogg",
		"res://assets/audio/ui_hit_02.ogg",
	],
	"ui_warn": ["res://assets/audio/ui_warn.ogg"],
	"victory": ["res://assets/audio/victory.ogg"],
}

var muted: bool = false
var loaded_file_count: int = 0
var _initialized: bool = false

var _engine_player: AudioStreamPlayer
var _wind_player: AudioStreamPlayer
var _wind_lpf: AudioEffectLowPassFilter = null
var _sfx_pool: Array[AudioStreamPlayer] = []
var _sfx_idx: int = 0
var _banks: Dictionary = {} # key -> Array[AudioStream]
var _last_variant: Dictionary = {} # key -> int

func _ready() -> void:
	setup()

func setup() -> void:
	if _initialized:
		return
	_initialized = true
	_setup_wind_bus()
	_load_audio_pack()

	_engine_player = AudioStreamPlayer.new()
	_engine_player.name = "EngineLoopPlayer"
	if _banks.has("engine_loop") and not (_banks["engine_loop"] as Array).is_empty():
		var estream: AudioStream = _banks["engine_loop"][0]
		_enable_stream_loop(estream)
		_engine_player.stream = estream
	_engine_player.volume_db = -80.0
	add_child(_engine_player)
	if _engine_player.stream != null and is_inside_tree():
		_engine_player.play()

	_wind_player = AudioStreamPlayer.new()
	_wind_player.name = "WindLoopPlayer"
	if AudioServer.get_bus_index("Wind") >= 0:
		_wind_player.bus = "Wind"
	if _banks.has("wind_loop") and not (_banks["wind_loop"] as Array).is_empty():
		var wstream: AudioStream = _banks["wind_loop"][0]
		_enable_stream_loop(wstream)
		_wind_player.stream = wstream
	_wind_player.volume_db = -80.0
	add_child(_wind_player)
	if _wind_player.stream != null and is_inside_tree():
		_wind_player.play()

	for _i in range(16):
		var p := AudioStreamPlayer.new()
		add_child(p)
		_sfx_pool.append(p)

func _setup_wind_bus() -> void:
	var idx: int = AudioServer.get_bus_index("Wind")
	if idx < 0:
		idx = AudioServer.bus_count
		AudioServer.add_bus(idx)
		AudioServer.set_bus_name(idx, "Wind")
		AudioServer.set_bus_send(idx, "Master")
	if AudioServer.get_bus_effect_count(idx) == 0:
		_wind_lpf = AudioEffectLowPassFilter.new()
		_wind_lpf.cutoff_hz = 4200.0
		_wind_lpf.resonance = 0.55
		AudioServer.add_bus_effect(idx, _wind_lpf)
	else:
		var eff := AudioServer.get_bus_effect(idx, 0)
		if eff is AudioEffectLowPassFilter:
			_wind_lpf = eff as AudioEffectLowPassFilter

func _enable_stream_loop(stream: AudioStream) -> void:
	if stream is AudioStreamOggVorbis:
		(stream as AudioStreamOggVorbis).loop = true
	elif stream is AudioStreamWAV:
		(stream as AudioStreamWAV).loop_mode = AudioStreamWAV.LOOP_FORWARD

func _load_audio_pack() -> void:
	_banks.clear()
	var seen_paths: Dictionary = {}
	for key in CLIP_BANKS.keys():
		var arr: Array[AudioStream] = []
		for path in CLIP_BANKS[key]:
			if ResourceLoader.exists(path):
				var res := load(path)
				if res is AudioStream:
					arr.append(res as AudioStream)
					seen_paths[path] = true
		_banks[key] = arr
	loaded_file_count = seen_paths.size()

func toggle_mute() -> void:
	muted = not muted
	AudioServer.set_bus_mute(0, muted)

func play_weapon_shot(weapon_id: String, vol_db: float = -3.0, pitch_var: float = 0.05) -> void:
	var bank_key: String = "weapon_" + weapon_id
	if not _banks.has(bank_key) or (_banks[bank_key] as Array).is_empty():
		bank_key = "weapon_carbine"
	play_sfx(bank_key, vol_db, pitch_var)

func play_sfx(clip_name: String, vol_db: float = -4.0, pitch_var: float = 0.06) -> void:
	if muted or _sfx_pool.is_empty() or not _banks.has(clip_name):
		return
	var arr: Array = _banks[clip_name]
	if arr.is_empty():
		return
	var pick_idx: int = 0
	if arr.size() > 1:
		var last_idx: int = int(_last_variant.get(clip_name, -1))
		pick_idx = randi() % arr.size()
		if pick_idx == last_idx:
			pick_idx = (pick_idx + 1) % arr.size()
		_last_variant[clip_name] = pick_idx

	var p: AudioStreamPlayer = _sfx_pool[_sfx_idx]
	_sfx_idx = (_sfx_idx + 1) % _sfx_pool.size()
	p.stream = arr[pick_idx]
	p.volume_db = vol_db
	p.pitch_scale = randf_range(1.0 - pitch_var, 1.0 + pitch_var)
	p.play()

func update_ambience(sim: GameSim) -> void:
	if _engine_player == null or _wind_player == null:
		return
	if muted or sim.mode == "title" or sim.mode == "paused":
		_engine_player.volume_db = -80.0
		_wind_player.volume_db = -80.0
		return

	if _engine_player.stream != null and not _engine_player.playing:
		_engine_player.play()
	if _wind_player.stream != null and not _wind_player.playing:
		_wind_player.play()

	var dist_rig: float = Vector2(float(sim.player["x"]) - float(sim.crawler["x"]), float(sim.player["z"]) - float(sim.crawler["z"])).length()
	var falloff: float = clampf(1.0 - dist_rig / 150.0, 0.04, 1.0)
	var th: float = abs(float(sim.crawler["throttle"]))
	if sim.has_active_fuel_power():
		var gain_e: float = (0.14 + th * 0.14) * falloff
		_engine_player.volume_db = linear_to_db(maxf(0.001, gain_e))
		_engine_player.pitch_scale = lerpf(0.84, 1.32, th / 3.0)
	else:
		_engine_player.volume_db = -54.0
		_engine_player.pitch_scale = 0.65

	var storm_i: float = float(sim.weather["intensity"])
	var sheltered: bool = bool(sim.player["sheltered"])
	var shelter_muffle: float = 0.36 if sheltered else 1.0
	var gain_w: float = (0.12 + storm_i * 0.52) * shelter_muffle
	_wind_player.volume_db = linear_to_db(maxf(0.001, gain_w))
	_wind_player.pitch_scale = lerpf(0.92, 1.18, storm_i) * (0.88 if sheltered else 1.0)
	if _wind_lpf != null:
		var target_cut: float = 520.0 if sheltered else lerpf(2400.0, 5600.0, storm_i)
		_wind_lpf.cutoff_hz = lerpf(_wind_lpf.cutoff_hz, target_cut, 0.12)
