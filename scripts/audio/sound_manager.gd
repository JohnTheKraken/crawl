class_name SoundManager
extends Node

## Real Recorded CC0 Audio Pack Sound Engine for CRAWL v2.1.0 (Godot 4.8).
## - Reduced sand footstep volume (-17.5 dB hush) + dedicated live Footsteps Volume slider
## - Live Master, SFX, Footsteps, Crawler Engine, Desert Wind & Bass Warmth EQ controls

const CLIP_BANKS: Dictionary = {
	"engine_loop": ["res://assets/audio/engine_loop.ogg"],
	"wind_loop": ["res://assets/audio/wind_loop.ogg"],
	"horn": ["res://assets/audio/horn.wav"],

	"weapon_carbine": ["res://assets/audio/weapon_carbine.wav"],
	"weapon_scattergun": ["res://assets/audio/weapon_scattergun.wav"],
	"weapon_rail_lance": ["res://assets/audio/weapon_rail_lance.wav"],
	"weapon_plasma_repeater": ["res://assets/audio/weapon_plasma.wav"],
	"rifle": ["res://assets/audio/weapon_carbine.wav"],
	"weapon_reload": ["res://assets/audio/weapon_reload.wav"],
	"weapon_dryfire": ["res://assets/audio/weapon_dryfire.wav"],

	"cannon": [
		"res://assets/audio/cannon_01.wav",
		"res://assets/audio/cannon_02.wav",
	],
	"explosion": [
		"res://assets/audio/explosion_01.wav",
		"res://assets/audio/explosion_02.wav",
		"res://assets/audio/explosion_03.wav",
	],
	"step_metal": [
		"res://assets/audio/step_metal_01.wav",
		"res://assets/audio/step_metal_02.wav",
		"res://assets/audio/step_metal_03.wav",
		"res://assets/audio/step_metal_04.wav",
	],
	"step_sand": [
		"res://assets/audio/step_sand_01.wav",
		"res://assets/audio/step_sand_02.wav",
		"res://assets/audio/step_sand_03.wav",
		"res://assets/audio/step_sand_04.wav",
	],
	"construct_tick": [
		"res://assets/audio/construct_01.wav",
		"res://assets/audio/construct_02.wav",
		"res://assets/audio/construct_03.wav",
		"res://assets/audio/construct_04.wav",
	],
	"ui_build": [
		"res://assets/audio/ui_build_01.wav",
		"res://assets/audio/ui_build_02.wav",
	],
	"ui_loot": [
		"res://assets/audio/ui_loot_01.wav",
		"res://assets/audio/ui_loot_02.wav",
		"res://assets/audio/ui_loot_03.wav",
	],
	"ui_coin": [
		"res://assets/audio/ui_coin_01.wav",
		"res://assets/audio/ui_coin_02.wav",
	],
	"ui_hit": [
		"res://assets/audio/ui_hit_01.wav",
		"res://assets/audio/ui_hit_02.wav",
	],
	"ui_warn": ["res://assets/audio/ui_warn.wav"],
	"victory": ["res://assets/audio/victory.wav"],
}

var settings: GameSettings
var muted: bool = false
var loaded_file_count: int = 0
var _initialized: bool = false

var _engine_player: AudioStreamPlayer
var _wind_player: AudioStreamPlayer
var _wind_lpf: AudioEffectLowPassFilter = null
var _sfx_pool: Array[AudioStreamPlayer] = []
var _sfx_idx: int = 0
var _banks: Dictionary = {}
var _last_variant: Dictionary = {}

func _ready() -> void:
	setup()

func setup(p_settings: GameSettings = null) -> void:
	if p_settings != null:
		settings = p_settings
	if _initialized:
		apply_settings()
		return
	_initialized = true
	_setup_audio_buses()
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

	for _i in range(18):
		var p := AudioStreamPlayer.new()
		add_child(p)
		_sfx_pool.append(p)

	apply_settings()

func _setup_audio_buses() -> void:
	var master_idx: int = AudioServer.get_bus_index("Master")
	if master_idx >= 0 and AudioServer.get_bus_effect_count(master_idx) == 0:
		var eq := AudioEffectEQ6.new()
		eq.set_band_gain_db(0, 3.0)
		eq.set_band_gain_db(1, 3.5)
		eq.set_band_gain_db(2, 1.5)
		eq.set_band_gain_db(3, -1.2)
		eq.set_band_gain_db(4, 0.0)
		eq.set_band_gain_db(5, -0.5)
		AudioServer.add_bus_effect(master_idx, eq)
		var lim := AudioEffectLimiter.new()
		lim.ceiling_db = -0.5
		AudioServer.add_bus_effect(master_idx, lim)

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

func apply_settings() -> void:
	if settings == null:
		AudioServer.set_bus_mute(0, muted)
		return
	muted = bool(settings.get_val("muted", false))
	var master_v: float = clampf(float(settings.get_val("master_volume", 1.0)), 0.0, 1.0)
	var master_idx: int = AudioServer.get_bus_index("Master")
	if master_idx >= 0:
		AudioServer.set_bus_mute(master_idx, muted or master_v <= 0.002)
		AudioServer.set_bus_volume_db(master_idx, linear_to_db(maxf(0.001, master_v)))
		if AudioServer.get_bus_effect_count(master_idx) >= 1:
			AudioServer.set_bus_effect_enabled(master_idx, 0, bool(settings.get_val("bass_boost", true)))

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
	if settings != null:
		settings.set_val("muted", muted, false)
	else:
		AudioServer.set_bus_mute(0, muted)

func _get_sfx_gain() -> float:
	return clampf(float(settings.get_val("sfx_volume", 0.90)), 0.0, 1.5) if settings != null else 1.0

func _get_footstep_gain() -> float:
	return clampf(float(settings.get_val("footsteps_volume", 0.55)), 0.0, 1.5) if settings != null else 0.55

func play_footstep_sfx(on_metal: bool) -> void:
	var fg: float = _get_footstep_gain() * _get_sfx_gain()
	if fg <= 0.005:
		return
	# Sand footsteps reduced by -10 dB relative to metal/combat so desert trekking is soft & natural!
	var base_db: float = -10.5 if on_metal else -17.5
	play_sfx("step_metal" if on_metal else "step_sand", base_db + linear_to_db(fg), 0.09, false)

func handle_sim_event(evt: Dictionary) -> void:
	match String(evt.get("type", "")):
		"rifle_shot":
			play_weapon_shot(String(evt.get("weapon", "carbine")), -2.5)
		"weapon_reload":
			play_sfx("weapon_reload", -3.5, 0.03)
		"weapon_dryfire":
			play_sfx("weapon_dryfire", -4.5, 0.04)
		"enemy_shot":
			play_sfx("rifle", -11.0, 0.14)
		"cannon_shot":
			play_sfx("cannon", -1.5)
		"explosion":
			play_sfx("explosion", -2.5)
		"construct_tick":
			play_sfx("construct_tick", -6.0, 0.10)
		"footstep":
			play_footstep_sfx(bool(evt.get("on_metal", false)))
		"victory_fanfare":
			play_sfx("victory", -2.5, 0.0)
		"ui_sound":
			play_sfx("ui_" + String(evt.get("kind", "hit")), -5.5, 0.04)

func play_weapon_shot(weapon_id: String, vol_db: float = -2.5, pitch_var: float = 0.05) -> void:
	var bank_key: String = "weapon_" + weapon_id
	if not _banks.has(bank_key) or (_banks[bank_key] as Array).is_empty():
		bank_key = "weapon_carbine"
	play_sfx(bank_key, vol_db, pitch_var)

func play_sfx(clip_name: String, vol_db: float = -4.0, pitch_var: float = 0.06, scale_by_sfx: bool = true) -> void:
	if muted or _sfx_pool.is_empty() or not _banks.has(clip_name):
		return
	var final_db: float = vol_db
	if scale_by_sfx:
		var sg: float = _get_sfx_gain()
		if sg <= 0.005:
			return
		final_db += linear_to_db(sg)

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
	p.stop()
	p.stream = arr[pick_idx]
	p.volume_db = final_db
	p.pitch_scale = randf_range(1.0 - pitch_var, 1.0 + pitch_var)
	if is_inside_tree():
		p.play()

func update_ambience(sim: GameSim) -> void:
	if _engine_player == null or _wind_player == null or not is_inside_tree():
		return
	if muted or sim.mode == "title" or sim.mode == "paused":
		_engine_player.volume_db = -80.0
		_wind_player.volume_db = -80.0
		return

	if _engine_player.stream != null and not _engine_player.playing:
		_engine_player.play()
	if _wind_player.stream != null and not _wind_player.playing:
		_wind_player.play()

	var eng_mult: float = clampf(float(settings.get_val("engine_volume", 0.85)), 0.0, 1.5) if settings != null else 0.85
	var wind_mult: float = clampf(float(settings.get_val("wind_volume", 0.80)), 0.0, 1.5) if settings != null else 0.80

	var dist_rig: float = Vector2(float(sim.player["x"]) - float(sim.crawler["x"]), float(sim.player["z"]) - float(sim.crawler["z"])).length()
	var falloff: float = clampf(1.0 - dist_rig / 170.0, 0.04, 1.0)
	var th: float = abs(float(sim.crawler["throttle"]))
	if sim.is_engine_running() and eng_mult > 0.005:
		if sim.is_burnable_fuel_mode():
			var gain_e: float = (0.18 + th * 0.16) * falloff * eng_mult
			_engine_player.volume_db = linear_to_db(maxf(0.0005, gain_e))
			_engine_player.pitch_scale = lerpf(0.84, 1.32, th / 3.0)
		else:
			var gain_e: float = (0.06 + th * 0.06) * falloff * eng_mult
			_engine_player.volume_db = linear_to_db(maxf(0.0005, gain_e))
			_engine_player.pitch_scale = lerpf(1.22, 1.56, th / 3.0)
	else:
		_engine_player.volume_db = -80.0
		_engine_player.pitch_scale = 0.65

	var storm_i: float = float(sim.weather["intensity"])
	var sheltered: bool = bool(sim.player["sheltered"])
	var shelter_muffle: float = 0.36 if sheltered else 1.0
	if wind_mult > 0.005:
		var gain_w: float = (0.13 + storm_i * 0.52) * shelter_muffle * wind_mult
		_wind_player.volume_db = linear_to_db(maxf(0.0005, gain_w))
	else:
		_wind_player.volume_db = -80.0
	_wind_player.pitch_scale = lerpf(0.92, 1.18, storm_i) * (0.88 if sheltered else 1.0)
	if _wind_lpf != null:
		var target_cut: float = 480.0 if sheltered else lerpf(2400.0, 5200.0, storm_i)
		_wind_lpf.cutoff_hz = lerpf(_wind_lpf.cutoff_hz, target_cut, 0.12)
