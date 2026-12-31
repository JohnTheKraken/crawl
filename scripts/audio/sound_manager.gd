class_name SoundManager
extends Node

## Pure procedural PCM AudioStreamWAV sound engine for CRAWL (Godot 4.8).
## Synthesizes all 10 Crawl sound cues on startup with zero external audio assets needed:
## engine rumble, haboob desert wind with shelter muffle, 3-tone foghorn, rifle, cannon,
## explosion, metal/sand footsteps, welding ticks, UI beeps, and victory fanfare.

const SAMPLE_RATE: int = 22050

var muted: bool = false
var _engine_player: AudioStreamPlayer
var _wind_player: AudioStreamPlayer
var _sfx_pool: Array[AudioStreamPlayer] = []
var _sfx_idx: int = 0
var _clips: Dictionary = {}

func _ready() -> void:
	_build_clips()
	_engine_player = AudioStreamPlayer.new()
	_engine_player.stream = _clips["engine_loop"]
	_engine_player.volume_db = -24.0
	add_child(_engine_player)
	_engine_player.play()

	_wind_player = AudioStreamPlayer.new()
	_wind_player.stream = _clips["wind_loop"]
	_wind_player.volume_db = -26.0
	add_child(_wind_player)
	_wind_player.play()

	for _i in range(12):
		var p := AudioStreamPlayer.new()
		add_child(p)
		_sfx_pool.append(p)

func _make_wav(samples: PackedFloat32Array, loop: bool = false) -> AudioStreamWAV:
	var bytes := PackedByteArray()
	bytes.resize(samples.size() * 2)
	for i in range(samples.size()):
		var v: int = clampi(int(samples[i] * 32767.0), -32768, 32767)
		bytes[i * 2] = v & 0xFF
		bytes[i * 2 + 1] = (v >> 8) & 0xFF
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = SAMPLE_RATE
	wav.stereo = false
	wav.data = bytes
	if loop:
		wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
		wav.loop_end = samples.size()
	return wav

func _build_clips() -> void:
	# 1. Looping Diesel Engine Rumble (low-pass filtered sawtooth 38 Hz)
	var eng := PackedFloat32Array()
	eng.resize(SAMPLE_RATE)
	var lp: float = 0.0
	for i in range(SAMPLE_RATE):
		var t: float = float(i) / float(SAMPLE_RATE)
		var saw: float = fmod(t * 38.0, 1.0) * 2.0 - 1.0
		var sub: float = sin(t * TAU * 38.0) * 0.6 + sin(t * TAU * 76.0) * 0.25
		lp = lerpf(lp, saw * 0.55 + sub * 0.45, 0.06)
		eng[i] = lp * 0.55
	_clips["engine_loop"] = _make_wav(eng, true)

	# 2. Looping Desert Wind / Sandstorm Howl (2s bandpassed noise)
	var wlen: int = SAMPLE_RATE * 2
	var wnd := PackedFloat32Array()
	wnd.resize(wlen)
	var b1: float = 0.0
	var b2: float = 0.0
	for i in range(wlen):
		var n: float = randf_range(-1.0, 1.0)
		b1 = lerpf(b1, n, 0.08)
		b2 = lerpf(b2, b1, 0.06)
		wnd[i] = (b1 - b2 * 0.65) * 1.4
	_clips["wind_loop"] = _make_wav(wnd, true)

	# 3. 3-Tone Crawler Foghorn (92, 138, 184.5 Hz)
	var hlen: int = int(SAMPLE_RATE * 1.55)
	var horn := PackedFloat32Array()
	horn.resize(hlen)
	var hlp: float = 0.0
	for i in range(hlen):
		var t: float = float(i) / float(SAMPLE_RATE)
		var pitch_drop: float = lerpf(1.0, 0.96, minf(1.0, t / 1.45))
		var env: float = minf(1.0, t / 0.09) * maxf(0.0, 1.0 - maxf(0.0, t - 0.85) / 0.70)
		var sig: float = 0.0
		for f in [92.0, 138.0, 184.5]:
			sig += (fmod(t * f * pitch_drop, 1.0) * 2.0 - 1.0) * 0.33
		hlp = lerpf(hlp, sig, 0.14)
		horn[i] = hlp * env * 0.55
	_clips["horn"] = _make_wav(horn)

	# 4. Rifle Shot (punchy crack + 220->48 Hz sweep)
	var rlen: int = int(SAMPLE_RATE * 0.14)
	var rifle := PackedFloat32Array()
	rifle.resize(rlen)
	var ph: float = 0.0
	for i in range(rlen):
		var t: float = float(i) / float(SAMPLE_RATE)
		var freq: float = lerpf(240.0, 48.0, minf(1.0, t / 0.11))
		ph += freq / float(SAMPLE_RATE)
		var tri: float = abs(fmod(ph, 1.0) * 4.0 - 2.0) - 1.0
		var crack: float = randf_range(-1.0, 1.0) * exp(-t * 48.0) * 0.65
		rifle[i] = clampf((tri * 0.6 + crack) * exp(-t * 22.0), -1.0, 1.0) * 0.65
	_clips["rifle"] = _make_wav(rifle)

	# 5. Heavy Deck Cannon Boom
	var clen: int = int(SAMPLE_RATE * 0.52)
	var can := PackedFloat32Array()
	can.resize(clen)
	ph = 0.0
	var clp: float = 0.0
	for i in range(clen):
		var t: float = float(i) / float(SAMPLE_RATE)
		var freq: float = lerpf(118.0, 26.0, minf(1.0, t / 0.45))
		ph += freq / float(SAMPLE_RATE)
		var saw: float = fmod(ph, 1.0) * 2.0 - 1.0
		var boom: float = saw * 0.7 + randf_range(-1.0, 1.0) * exp(-t * 14.0) * 0.55
		clp = lerpf(clp, boom, 0.16)
		can[i] = clp * exp(-t * 5.8) * 0.85
	_clips["cannon"] = _make_wav(can)

	# 6. Explosion
	var elen: int = int(SAMPLE_RATE * 0.65)
	var exp_s := PackedFloat32Array()
	exp_s.resize(elen)
	var elp: float = 0.0
	for i in range(elen):
		var t: float = float(i) / float(SAMPLE_RATE)
		var n: float = randf_range(-1.0, 1.0) + sin(t * TAU * lerpf(75.0, 22.0, t)) * 0.6
		elp = lerpf(elp, n, 0.09)
		exp_s[i] = clampf(elp * exp(-t * 4.8) * 0.9, -1.0, 1.0)
	_clips["explosion"] = _make_wav(exp_s)

	# 7. Footsteps (metal & sand)
	var flen: int = int(SAMPLE_RATE * 0.075)
	var f_met := PackedFloat32Array(); f_met.resize(flen)
	var f_snd := PackedFloat32Array(); f_snd.resize(flen)
	for i in range(flen):
		var t: float = float(i) / float(SAMPLE_RATE)
		var env: float = exp(-t * 46.0)
		f_met[i] = (1.0 if sin(t * TAU * lerpf(165.0, 65.0, t / 0.07)) > 0.0 else -1.0) * env * 0.22
		f_snd[i] = (sin(t * TAU * lerpf(85.0, 35.0, t / 0.07)) * 0.5 + randf_range(-0.4, 0.4)) * env * 0.20
	_clips["step_metal"] = _make_wav(f_met)
	_clips["step_sand"] = _make_wav(f_snd)

	# 8. Welding Tick
	var tlen: int = int(SAMPLE_RATE * 0.11)
	var wt := PackedFloat32Array(); wt.resize(tlen)
	for i in range(tlen):
		var t: float = float(i) / float(SAMPLE_RATE)
		wt[i] = (sin(t * TAU * lerpf(360.0, 175.0, t / 0.10)) * 0.6 + randf_range(-0.35, 0.35)) * exp(-t * 28.0) * 0.36
	_clips["construct_tick"] = _make_wav(wt)

	# 9. UI Beeps (build, loot, coin, hit, warn)
	_clips["ui_build"] = _make_tone_sweep(180.0, 360.0, 0.18, 0.35)
	_clips["ui_loot"] = _make_two_tone(420.0, 620.0, 0.18, 0.30)
	_clips["ui_coin"] = _make_two_tone(580.0, 860.0, 0.18, 0.30)
	_clips["ui_hit"] = _make_tone_sweep(720.0, 240.0, 0.06, 0.28)
	_clips["ui_warn"] = _make_two_tone(280.0, 210.0, 0.24, 0.34)

	# 10. 4-Note Victory Fanfare
	var vlen: int = int(SAMPLE_RATE * 0.95)
	var vf := PackedFloat32Array(); vf.resize(vlen)
	var notes: Array[float] = [330.0, 415.3, 493.88, 659.25]
	for n_idx in range(notes.size()):
		var start_s: int = int(float(n_idx) * 0.11 * SAMPLE_RATE)
		var f: float = notes[n_idx]
		for i in range(start_s, mini(vlen, start_s + int(0.55 * SAMPLE_RATE))):
			var lt: float = float(i - start_s) / float(SAMPLE_RATE)
			var env: float = minf(1.0, lt / 0.03) * exp(-lt * 4.2)
			vf[i] = clampf(vf[i] + sin(lt * TAU * f) * env * 0.26, -1.0, 1.0)
	_clips["victory"] = _make_wav(vf)

func _make_tone_sweep(f0: float, f1: float, dur: float, gain: float) -> AudioStreamWAV:
	var n: int = int(SAMPLE_RATE * dur)
	var buf := PackedFloat32Array(); buf.resize(n)
	var ph: float = 0.0
	for i in range(n):
		var t: float = float(i) / float(SAMPLE_RATE)
		ph += lerpf(f0, f1, t / dur) / float(SAMPLE_RATE)
		buf[i] = sin(ph * TAU) * (1.0 - t / dur) * gain
	return _make_wav(buf)

func _make_two_tone(f0: float, f1: float, dur: float, gain: float) -> AudioStreamWAV:
	var n: int = int(SAMPLE_RATE * dur)
	var buf := PackedFloat32Array(); buf.resize(n)
	for i in range(n):
		var t: float = float(i) / float(SAMPLE_RATE)
		var f: float = f0 if t < dur * 0.45 else f1
		buf[i] = sin(t * TAU * f) * (1.0 - t / dur) * gain
	return _make_wav(buf)

func toggle_mute() -> void:
	muted = not muted
	AudioServer.set_bus_mute(0, muted)

func play_sfx(clip_name: String, vol_db: float = -4.0, pitch_var: float = 0.06) -> void:
	if muted or not _clips.has(clip_name):
		return
	var p: AudioStreamPlayer = _sfx_pool[_sfx_idx]
	_sfx_idx = (_sfx_idx + 1) % _sfx_pool.size()
	p.stream = _clips[clip_name]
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

	var dist_rig: float = Vector2(float(sim.player["x"]) - float(sim.crawler["x"]), float(sim.player["z"]) - float(sim.crawler["z"])).length()
	var falloff: float = maxf(0.05, 1.0 - dist_rig / 140.0)
	var th: float = abs(float(sim.crawler["throttle"]))
	if sim.has_active_fuel_power():
		var gain_e: float = (0.06 + th * 0.055) * falloff
		_engine_player.volume_db = linear_to_db(maxf(0.001, gain_e))
		_engine_player.pitch_scale = lerpf(0.85, 1.65, th / 3.0)
	else:
		_engine_player.volume_db = -48.0
		_engine_player.pitch_scale = 0.55

	var storm_i: float = float(sim.weather["intensity"])
	var shelter_muffle: float = 0.42 if bool(sim.player["sheltered"]) else 1.0
	var gain_w: float = (0.04 + storm_i * 0.28) * shelter_muffle
	_wind_player.volume_db = linear_to_db(maxf(0.001, gain_w))
	_wind_player.pitch_scale = (0.75 if bool(sim.player["sheltered"]) else 1.0) + storm_i * 0.45
