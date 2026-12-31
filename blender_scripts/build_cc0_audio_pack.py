#!/usr/bin/env python3
"""Download, master, normalize, and loop-prepare Crawl's CC0 Public Domain audio pack.

All source files are verified CC0 1.0 / Public Domain / MIT open-license recordings from:
- Kenney.nl (Impact Sounds, RPG Audio, Sci-Fi Sounds, Interface Sounds — CC0 1.0)
- Red Eclipse Ambience (eerie_wind.ogg — CC0 1.0)
- OpenGameArt 100-CC0-wood-metal-SFX & 100-cc0-sfx-2 (hammer, metal latch, machine loop — CC0 1.0)
- SoundKit CC0 (cinematic-braam, brass-fanfare-stinger, distant-bass-boom — CC0 1.0)
- Longshot Ballistics CC0 firearms (shot_308, shot_338, reload, dry_fire, impact_hit — MIT/CC0)
- Voidclad CC0 combat recordings (qubodup fire_heavy, Za-Games core_boom, GameAudio ricochet_ping — CC0 1.0)

Run with: /usr/bin/python3 blender_scripts/build_cc0_audio_pack.py
"""

import os
import re
import subprocess
import urllib.parse
import urllib.request

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(REPO_ROOT, "assets", "audio")
CACHE_DIR = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "a5059039-a9dd-47e8-81a2-d864fdd6cdd0/scratch/sfx/raw"
)

os.makedirs(AUDIO_DIR, exist_ok=True)
os.makedirs(CACHE_DIR, exist_ok=True)

RAW_FREE_SFX = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/"
RAW_KENNEY_SF = "https://raw.githubusercontent.com/Boyquotes/kenney-sci-fi-sounds-for-godot/main/"
RAW_KENNEY_MM = "https://raw.githubusercontent.com/receptron/mulmocast-media/main/"
RAW_LONGSHOT = "https://raw.githubusercontent.com/Anassedemnati/longshot-ballistics/main/"
RAW_VOIDCLAD = "https://raw.githubusercontent.com/euuuuuuan/voidclad-public/main/"


def gh_url(base: str, rel_path: str) -> str:
    quoted = "/".join(urllib.parse.quote(seg) for seg in rel_path.split("/"))
    return base + quoted


def fetch(url: str, local_name: str) -> str:
    dst = os.path.join(CACHE_DIR, local_name)
    if os.path.exists(dst) and os.path.getsize(dst) > 512:
        return dst
    print(f"  [DL] {local_name} <- {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "CrawlAudioPackBuilder/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    with open(dst, "wb") as f:
        f.write(data)
    return dst


def run_ffmpeg(args: list[str]) -> str:
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"] + args
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {' '.join(cmd)}\n{res.stderr}")
    return res.stderr


def probe_audio(path: str) -> tuple[float, float, float]:
    """Return (duration_sec, mean_db, max_db) using ffmpeg volumedetect."""
    p = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
        capture_output=True,
        text=True,
        check=True,
    )
    dur = float(p.stdout.strip())
    v = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", path, "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m_mean = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", v.stderr)
    m_max = re.search(r"max_volume:\s*([-\d.]+)\s*dB", v.stderr)
    mean_db = float(m_mean.group(1)) if m_mean else -99.0
    max_db = float(m_max.group(1)) if m_max else -99.0
    return dur, mean_db, max_db


def process_oneshot(
    src: str,
    out_name: str,
    max_dur: float = 4.0,
    extra_filter: str = "",
    trim_start: bool = True,
    target_peak_db: float = -1.5,
) -> None:
    out_path = os.path.join(AUDIO_DIR, out_name)
    tmp_wav = os.path.join(CACHE_DIR, f"tmp_{out_name}.wav")

    filters = ["aresample=44100", "highpass=f=24"]
    if trim_start:
        filters.append("silenceremove=start_periods=1:start_threshold=-45dB:detection=peak")
    if extra_filter:
        filters.append(extra_filter)
    filters.append(f"atrim=0:{max_dur:.3f}")
    filters.append("afade=t=out:st=" + f"{max(0.05, max_dur - 0.04):.3f}" + ":d=0.04")
    # Pass 1: render to temp WAV & measure peak
    run_ffmpeg(["-i", src, "-ac", "1", "-af", ",".join(filters), tmp_wav])
    dur, mean_db, max_db = probe_audio(tmp_wav)
    gain_db = min(18.0, target_peak_db - max_db) if max_db > -60.0 else 0.0
    # Pass 2: normalize peak cleanly + short tail fade + encode OGG Vorbis
    fade_st = max(0.02, dur - 0.025)
    f2 = f"volume={gain_db:.2f}dB,afade=t=out:st={fade_st:.3f}:d=0.025,alimiter=limit=0.95"
    run_ffmpeg(["-i", tmp_wav, "-af", f2, "-c:a", "libvorbis", "-q:a", "5", out_path])
    os.remove(tmp_wav)
    f_dur, f_mean, f_max = probe_audio(out_path)
    print(f"  [SFX] {out_name:28s} {f_dur:5.2f}s | mean {f_mean:6.1f} dB | peak {f_max:5.1f} dB")


def make_seamless_loop(src: str, out_name: str, loop_dur: float, extra_filter: str = "", target_mean_db: float = -16.0) -> None:
    """Create a click-free seamless stereo loop via exact numpy equal-power cosine overlap-add."""
    import wave
    import numpy as np

    out_path = os.path.join(AUDIO_DIR, out_name)
    raw_wav = os.path.join(CACHE_DIR, f"raw_{out_name}.wav")
    loop_wav = os.path.join(CACHE_DIR, f"loop_{out_name}.wav")
    sr = 44100
    xfade = min(0.85, loop_dur * 0.16)
    need_dur = loop_dur + xfade + 0.5

    in_dur, _, _ = probe_audio(src)
    in_args = ["-stream_loop", str(int(need_dur / max(0.2, in_dur)) + 2)] if in_dur < need_dur else []
    base_f = f"aresample={sr},{extra_filter}" if extra_filter else f"aresample={sr}"
    run_ffmpeg(in_args + ["-i", src, "-af", f"{base_f},atrim=0:{need_dur:.3f}", "-ac", "2", "-ar", str(sr), "-sample_fmt", "s16", raw_wav])

    with wave.open(raw_wav, "rb") as wf:
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    pcm = pcm.reshape(-1, 2)

    start_idx = min(int(0.2 * sr), max(0, len(pcm) - int((loop_dur + xfade) * sr) - 1))
    n_loop = int(loop_dur * sr)
    n_xf = int(xfade * sr)
    if start_idx + n_loop + n_xf > len(pcm):
        n_loop = max(sr, len(pcm) - start_idx - n_xf)

    body = pcm[start_idx : start_idx + n_loop].copy()
    tail = pcm[start_idx + n_loop : start_idx + n_loop + n_xf].copy()
    t = np.linspace(0.0, 1.0, n_xf, dtype=np.float32)[:, None]
    fade_in = np.sin(t * (np.pi * 0.5))
    fade_out = np.cos(t * (np.pi * 0.5))
    body[:n_xf] = body[:n_xf] * fade_in + tail * fade_out
    body = np.clip(body, -0.98, 0.98)

    with wave.open(loop_wav, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes((body * 32767.0).astype(np.int16).tobytes())

    _, mean_db, _ = probe_audio(loop_wav)
    gain_db = max(-14.0, min(14.0, target_mean_db - mean_db))
    run_ffmpeg(["-i", loop_wav, "-af", f"volume={gain_db:.2f}dB,alimiter=limit=0.92", "-c:a", "libvorbis", "-q:a", "5", out_path])
    os.remove(raw_wav)
    os.remove(loop_wav)
    f_dur, f_mean, f_max = probe_audio(out_path)
    print(f"  [LOOP] {out_name:27s} {f_dur:5.2f}s | mean {f_mean:6.1f} dB | peak {f_max:5.1f} dB")


def main() -> None:
    print("=== Downloading & Mastering Crawl CC0 Baseline Audio Pack ===")

    # 1. Fetch verified CC0 raw audio files
    files = {
        # Ambient & Engine Loops
        "wind_raw": fetch(gh_url(RAW_FREE_SFX, "sounds/redeclipse-ambience/eerie_wind.ogg"), "eerie_wind.ogg"),
        "engine_low": fetch(gh_url(RAW_KENNEY_SF, "addons/kenney sci-fi sounds/space_engine_low_000.ogg"), "space_engine_low_000.ogg"),
        "engine_mach": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-cc0-sfx-2/sfx100v2_loop_machine_02.ogg"), "loop_machine_02.ogg"),
        # Colossal Dune Horn
        "horn_braam": fetch(gh_url(RAW_FREE_SFX, "sounds/soundkit/sfx/cinematic-braam.wav"), "cinematic-braam.wav"),
        # Firearms & Reload (Real CC0 recordings)
        "shot_308": fetch(gh_url(RAW_LONGSHOT, "public/sounds/shot_308.mp3"), "shot_308.mp3"),
        "shot_338": fetch(gh_url(RAW_LONGSHOT, "public/sounds/shot_338.mp3"), "shot_338.mp3"),
        "reload": fetch(gh_url(RAW_LONGSHOT, "public/sounds/reload.mp3"), "reload.mp3"),
        "dry_fire": fetch(gh_url(RAW_LONGSHOT, "public/sounds/dry_fire.mp3"), "dry_fire.mp3"),
        "impact_hit": fetch(gh_url(RAW_LONGSHOT, "public/sounds/impact_hit.mp3"), "impact_hit.mp3"),
        "plasma_1": fetch(gh_url(RAW_KENNEY_SF, "addons/kenney sci-fi sounds/laser_large_000.ogg"), "laser_large_000.ogg"),
        "plasma_2": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/50-cc0-sci-fi-sfx/shoot_01.ogg"), "scifi_shoot_01.ogg"),
        # Heavy Artillery Cannon & Explosions (qubodup, Za-Games, Kenney, SoundKit)
        "fire_heavy": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/fire_heavy.wav"), "fire_heavy.wav"),
        "core_boom": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/core_boom.wav"), "core_boom.wav"),
        "impact_pen": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/impact_pen.wav"), "impact_pen.wav"),
        "ricochet": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/ricochet_ping.wav"), "ricochet_ping.wav"),
        "exp_crunch": fetch(gh_url(RAW_KENNEY_SF, "addons/kenney sci-fi sounds/explosion_crunch_002.ogg"), "explosion_crunch_002.ogg"),
        "exp_low": fetch(gh_url(RAW_KENNEY_SF, "addons/kenney sci-fi sounds/low_frequency_explosion_000.ogg"), "low_frequency_explosion_000.ogg"),
        "bass_boom": fetch(gh_url(RAW_FREE_SFX, "sounds/soundkit/sfx/distant-bass-boom.wav"), "distant-bass-boom.wav"),
        # Footsteps (Metal deck & Desert sand)
        "step_m1": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-1.ogg"), "step_metal_1.ogg"),
        "step_m2": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-2.ogg"), "step_metal_2.ogg"),
        "step_m3": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-3.ogg"), "step_metal_3.ogg"),
        "step_m4": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-4.ogg"), "step_metal_4.ogg"),
        "step_s1": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_000.ogg"), "footstep_snow_000.ogg"),
        "step_s2": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_001.ogg"), "footstep_snow_001.ogg"),
        "step_s3": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_002.ogg"), "footstep_snow_002.ogg"),
        "step_s4": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_003.ogg"), "footstep_snow_003.ogg"),
        # Welding / Construction Metal Hammering (100-CC0-wood-metal-SFX)
        "ham_1": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_01.ogg"), "hammer_01.ogg"),
        "ham_2": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_02.ogg"), "hammer_02.ogg"),
        "ham_3": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_03.ogg"), "hammer_03.ogg"),
        "ham_4": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_04.ogg"), "hammer_04.ogg"),
        # Tactical Industrial UI & Foley
        "ui_build_1": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/metal_close_01.ogg"), "metal_close_01.ogg"),
        "ui_build_2": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/rpg-audio/metalLatch.ogg"), "metalLatch.ogg"),
        "ui_loot_1": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/rpg-audio/cloth1.ogg"), "cloth1.ogg"),
        "ui_loot_2": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/rpg-audio/clothBelt.ogg"), "clothBelt.ogg"),
        "ui_loot_3": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/rpg-audio/handleSmallLeather.ogg"), "handleSmallLeather.ogg"),
        "ui_coin_1": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/rpg-audio/handleCoins.ogg"), "handleCoins.ogg"),
        "ui_coin_2": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/rpg-audio/handleCoins2.ogg"), "handleCoins2.ogg"),
        "ui_warn": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/interface-sounds/error_005.ogg"), "error_005.ogg"),
        "victory": fetch(gh_url(RAW_FREE_SFX, "sounds/soundkit/sfx/brass-fanfare-stinger.wav"), "brass-fanfare-stinger.wav"),
    }

    # 2. Blend deep diesel engine loop (Kenney low engine + real industrial machine chug)
    engine_mix = os.path.join(CACHE_DIR, "engine_mixed.wav")
    run_ffmpeg([
        "-stream_loop", "4", "-i", files["engine_low"],
        "-stream_loop", "4", "-i", files["engine_mach"],
        "-filter_complex",
        "[0:a]aresample=44100,lowpass=f=320,volume=0.85[a];"
        "[1:a]aresample=44100,lowpass=f=480,highpass=f=45,volume=0.55[b];"
        "[a][b]amix=inputs=2:duration=shortest:normalize=0,atrim=0:8.0[out]",
        "-map", "[out]", "-ac", "2", engine_mix,
    ])
    make_seamless_loop(engine_mix, "engine_loop.ogg", loop_dur=5.6, target_mean_db=-16.0)

    # 3. Seamless desolate Arrakis / S.T.A.L.K.E.R. desert wind loop
    make_seamless_loop(files["wind_raw"], "wind_loop.ogg", loop_dur=9.0, extra_filter="lowpass=f=3600,highpass=f=55", target_mean_db=-17.0)

    # 4. Colossal Dune Foghorn / Warhorn BRAAM (deepened slightly for monumental landship weight)
    process_oneshot(files["horn_braam"], "horn.ogg", max_dur=2.8, extra_filter="asetrate=44100*0.86,aresample=44100,lowpass=f=1800", target_peak_db=-1.0)

    # 5. Distinct Weapons + Reload + Dryfire
    process_oneshot(files["shot_308"], "weapon_carbine.ogg", max_dur=1.2, target_peak_db=-1.0)
    # Punchy Scattergun: pitched-down heavy shot with fuller low-end thump
    process_oneshot(files["fire_heavy"], "weapon_scattergun.ogg", max_dur=1.35, extra_filter="asetrate=44100*0.92,aresample=44100,equalizer=f=120:t=q:w=1.2:g=4", target_peak_db=-0.8)
    process_oneshot(files["shot_338"], "weapon_rail_lance.ogg", max_dur=1.8, target_peak_db=-0.8)
    # Industrial Plasma Repeater: deep gritty plasma pulse
    process_oneshot(files["plasma_1"], "weapon_plasma.ogg", max_dur=0.9, extra_filter="asetrate=44100*0.78,aresample=44100,lowpass=f=4800", target_peak_db=-1.5)
    process_oneshot(files["reload"], "weapon_reload.ogg", max_dur=1.6, target_peak_db=-2.5)
    process_oneshot(files["dry_fire"], "weapon_dryfire.ogg", max_dur=0.4, target_peak_db=-3.0)

    # 6. Heavy Deck Artillery Cannon & Explosions
    process_oneshot(files["fire_heavy"], "cannon_01.ogg", max_dur=2.2, extra_filter="asetrate=44100*0.76,aresample=44100,equalizer=f=75:t=q:w=1.0:g=5", target_peak_db=-0.6)
    process_oneshot(files["bass_boom"], "cannon_02.ogg", max_dur=2.2, target_peak_db=-0.6)
    process_oneshot(files["core_boom"], "explosion_01.ogg", max_dur=2.6, target_peak_db=-0.6)
    process_oneshot(files["exp_crunch"], "explosion_02.ogg", max_dur=2.4, target_peak_db=-0.8)
    process_oneshot(files["impact_pen"], "explosion_03.ogg", max_dur=2.4, target_peak_db=-0.8)

    # 7. Footsteps (4x Steel Deck + 4x Desert Sand)
    for idx, k in enumerate(["step_m1", "step_m2", "step_m3", "step_m4"], start=1):
        process_oneshot(files[k], f"step_metal_0{idx}.ogg", max_dur=0.35, extra_filter="lowpass=f=5200", target_peak_db=-4.0)
    for idx, k in enumerate(["step_s1", "step_s2", "step_s3", "step_s4"], start=1):
        process_oneshot(files[k], f"step_sand_0{idx}.ogg", max_dur=0.38, extra_filter="asetrate=44100*0.92,aresample=44100,lowpass=f=4200", target_peak_db=-4.5)

    # 8. Welding / Hammer Construction Strikes (4 variants)
    for idx, k in enumerate(["ham_1", "ham_2", "ham_3", "ham_4"], start=1):
        process_oneshot(files[k], f"construct_0{idx}.ogg", max_dur=0.65, target_peak_db=-2.0)

    # 9. Gritty Tactical UI & Foley
    process_oneshot(files["ui_build_1"], "ui_build_01.ogg", max_dur=0.75, target_peak_db=-2.5)
    process_oneshot(files["ui_build_2"], "ui_build_02.ogg", max_dur=0.65, target_peak_db=-2.5)
    process_oneshot(files["ui_loot_1"], "ui_loot_01.ogg", max_dur=0.55, target_peak_db=-3.0)
    process_oneshot(files["ui_loot_2"], "ui_loot_02.ogg", max_dur=0.55, target_peak_db=-3.0)
    process_oneshot(files["ui_loot_3"], "ui_loot_03.ogg", max_dur=0.55, target_peak_db=-3.0)
    process_oneshot(files["ui_coin_1"], "ui_coin_01.ogg", max_dur=0.65, target_peak_db=-3.0)
    process_oneshot(files["ui_coin_2"], "ui_coin_02.ogg", max_dur=0.65, target_peak_db=-3.0)
    process_oneshot(files["impact_hit"], "ui_hit_01.ogg", max_dur=0.45, target_peak_db=-2.0)
    process_oneshot(files["ricochet"], "ui_hit_02.ogg", max_dur=0.50, target_peak_db=-2.5)
    process_oneshot(files["ui_warn"], "ui_warn.ogg", max_dur=0.70, extra_filter="asetrate=44100*0.78,aresample=44100,lowpass=f=2400", target_peak_db=-2.5)
    process_oneshot(files["victory"], "victory.ogg", max_dur=3.6, extra_filter="asetrate=44100*0.92,aresample=44100", target_peak_db=-1.2)

    # 10. Write CC0 Attribution / Credits file
    credits_path = os.path.join(AUDIO_DIR, "CREDITS.md")
    with open(credits_path, "w") as f:
        f.write(
            "# CRAWL Audio Pack Credits (CC0 / Public Domain / MIT)\n\n"
            "All baseline audio files in `assets/audio/` were mastered from verified open-license sound packs:\n\n"
            "- **Kenney.nl** (`Impact Sounds`, `RPG Audio`, `Sci-Fi Sounds`, `Interface Sounds`) — CC0 1.0 Public Domain\n"
            "- **Red Eclipse Ambience** (`eerie_wind.ogg`) — CC0 1.0 Public Domain\n"
            "- **OpenGameArt CC0 Foley** (`100-CC0-wood-metal-SFX`, `100-cc0-sfx-2`, `50-cc0-sci-fi-sfx`) — CC0 1.0 Public Domain\n"
            "- **SoundKit** (`cinematic-braam`, `brass-fanfare-stinger`, `distant-bass-boom`) — CC0 1.0 Public Domain\n"
            "- **qubodup / Za-Games / GameAudio** (via CC0 combat recordings: `fire_heavy`, `core_boom`, `impact_pen`, `ricochet_ping`) — CC0 1.0 Public Domain\n"
            "- **Longshot Ballistics** (`shot_308`, `shot_338`, `reload`, `dry_fire`, `impact_hit`) — MIT / CC0\n"
            "- **PlinkFX** (`step-metal-1..4`) — CC0 1.0 Public Domain\n"
        )
    print(f"=== COMPLETE: Wrote {len([x for x in os.listdir(AUDIO_DIR) if x.endswith('.ogg')])} OGG audio files + CREDITS.md ===")


if __name__ == "__main__":
    main()
