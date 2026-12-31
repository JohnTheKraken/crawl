#!/usr/bin/env python3
"""Download, bass-master, transient-align, and loop-prepare Crawl's CC0 audio pack (v1.2.2).

Fixes both hollow thinness and trigger delay:
- All 35 one-shot SFX are exported as uncompressed 16-bit 44.1 kHz PCM WAV (zero OGG decode
  startup latency in Godot 4) with deterministic numpy transient-onset trimming (2 ms pre-roll
  before real impact onset) so every gunshot, footstep, hammer strike, and UI cue fires INSTANTLY.
- Tailored low-shelf bass & warm low-mid body EQ (+6 to +10 dB bass, damped hollow mids) plus
  subtle sub-thump reinforcement on firearms, steel footsteps, and hammering so nothing sounds hollow.
- Long stereo ambient loops (engine_loop.ogg, wind_loop.ogg) remain seamless equal-power crossfaded
  44.1 kHz OGG Vorbis with boosted sub-bass rumble.

Run with: /usr/bin/python3 blender_scripts/build_cc0_audio_pack.py
"""

import glob
import os
import re
import subprocess
import urllib.parse
import urllib.request
import wave
import numpy as np

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(REPO_ROOT, "assets", "audio")
CACHE_DIR = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "a5059039-a9dd-47e8-81a2-d864fdd6cdd0/scratch/sfx/raw"
)
SR = 44100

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
    req = urllib.request.Request(url, headers={"User-Agent": "CrawlAudioPackBuilder/1.2"})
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


def process_oneshot_wav(
    src: str,
    out_name: str,
    max_dur: float = 2.6,
    extra_filter: str = "",
    bass_db: float = 6.5,
    bass_freq: float = 115.0,
    warm_mid_db: float = 3.0,
    dehollow_db: float = -2.0,
    onset_ratio: float = 0.16,
    sub_thump_hz: float = 0.0,
    sub_thump_amt: float = 0.0,
    sub_thump_decay: float = 0.08,
    target_peak: float = 0.90,
) -> None:
    """Master a one-shot SFX into an instant-onset, warm bass-rich 16-bit 44.1kHz PCM WAV."""
    out_path = os.path.join(AUDIO_DIR, out_name)
    tmp_wav = os.path.join(CACHE_DIR, f"tmp_{out_name}")

    # 1. Decode & apply warm bass-rich EQ chain in ffmpeg
    filters = [
        f"aresample={SR}",
        "highpass=f=28",
        f"bass=g={bass_db:.1f}:f={bass_freq:.0f}:w=0.8",
        f"equalizer=f=210:t=q:w=1.1:g={warm_mid_db:.1f}",
        f"equalizer=f=1050:t=q:w=1.4:g={dehollow_db:.1f}",
    ]
    if extra_filter:
        filters.append(extra_filter)
    run_ffmpeg(["-i", src, "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16", "-af", ",".join(filters), tmp_wav])

    # 2. Load PCM and snap start strictly to 2 ms before the true transient onset!
    with wave.open(tmp_wav, "rb") as wf:
        x = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    os.remove(tmp_wav)

    if len(x) == 0:
        raise RuntimeError(f"Empty audio for {out_name}")

    ax = np.abs(x)
    pk = float(np.max(ax)) + 1e-9
    # Find first sample reaching onset_ratio of peak (eliminates 40-150ms quiet pre-roll!)
    onset_idx = int(np.argmax(ax >= pk * onset_ratio))
    pre_roll = int(0.002 * SR)  # crisp 2 ms pre-roll so transient hits immediately without clicking
    start_idx = max(0, onset_idx - pre_roll)
    max_samples = int(max_dur * SR)
    x = x[start_idx : start_idx + max_samples].copy()

    # Trim dead trailing tail below -52 dB (keeps WAVs compact)
    ax2 = np.abs(x)
    pk2 = float(np.max(ax2)) + 1e-9
    active = np.where(ax2 >= pk2 * 0.0025)[0]
    if len(active) > 0:
        end_idx = min(len(x), int(active[-1]) + int(0.035 * SR))
        x = x[:end_idx]

    # 3. Optional low-end physical body thump (adds genuine chest/steel weight to thin recordings)
    if sub_thump_hz > 0.0 and sub_thump_amt > 0.0 and len(x) > 100:
        n = len(x)
        t = np.arange(n, dtype=np.float32) / float(SR)
        # Slight downward pitch drop (e.g. 1.35x -> 0.72x) feels like a real physical impact / chamber thump
        inst_f = sub_thump_hz * (0.72 + 0.63 * np.exp(-t / max(0.015, sub_thump_decay * 0.45)))
        phase = 2.0 * np.pi * np.cumsum(inst_f) / float(SR)
        env = np.minimum(1.0, t / 0.003) * np.exp(-t / sub_thump_decay)
        thump = np.sin(phase) * env
        # Normalize x first so sub_thump_amt is calibrated relative to the clip peak
        x = (x / pk2) + thump * sub_thump_amt

    # 4. Crisp 2 ms fade-in & 18 ms fade-out + soft saturation warmth + peak normalize
    n = len(x)
    fi = min(int(0.002 * SR), n)
    fo = min(int(0.018 * SR), n)
    if fi > 1:
        x[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    if fo > 1:
        x[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)

    # Gentle soft-clip warmth before scaling to target_peak
    x = x / (float(np.max(np.abs(x))) + 1e-9)
    x = np.tanh(x * 1.18) / np.tanh(1.18)
    x = np.clip(x * target_peak, -0.99, 0.99)

    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((x * 32767.0).astype(np.int16).tobytes())

    # Measure onset & bass ratio for verification printout
    ax_f = np.abs(x)
    pk_f = float(np.max(ax_f)) + 1e-9
    t10_ms = int(np.argmax(ax_f >= pk_f * 0.316)) * 1000.0 / SR
    spec = np.abs(np.fft.rfft(x)) ** 2
    freqs = np.fft.rfftfreq(len(x), 1.0 / SR)
    bass_pct = float(np.sum(spec[freqs < 250])) * 100.0 / (float(np.sum(spec)) + 1e-12)
    print(f"  [WAV] {out_name:28s} {len(x)/SR:4.2f}s | -10dB @{t10_ms:5.1f}ms | bass {bass_pct:5.1f}%")


def make_seamless_loop_ogg(
    src: str,
    out_name: str,
    loop_dur: float,
    extra_filter: str = "",
    bass_db: float = 6.5,
    bass_freq: float = 100.0,
    target_mean_db: float = -15.0,
) -> None:
    """Create a click-free, warm bass-rich seamless stereo OGG loop."""
    out_path = os.path.join(AUDIO_DIR, out_name)
    raw_wav = os.path.join(CACHE_DIR, f"raw_{out_name}.wav")
    loop_wav = os.path.join(CACHE_DIR, f"loop_{out_name}.wav")
    xfade = min(0.85, loop_dur * 0.16)
    need_dur = loop_dur + xfade + 0.5

    in_dur, _, _ = probe_audio(src)
    in_args = ["-stream_loop", str(int(need_dur / max(0.2, in_dur)) + 2)] if in_dur < need_dur else []
    filters = [
        f"aresample={SR}",
        f"bass=g={bass_db:.1f}:f={bass_freq:.0f}:w=0.8",
        "equalizer=f=180:t=q:w=1.0:g=3.0",
    ]
    if extra_filter:
        filters.append(extra_filter)
    filters.append(f"atrim=0:{need_dur:.3f}")
    run_ffmpeg(in_args + ["-i", src, "-af", ",".join(filters), "-ac", "2", "-ar", str(SR), "-sample_fmt", "s16", raw_wav])

    with wave.open(raw_wav, "rb") as wf:
        pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    pcm = pcm.reshape(-1, 2)

    start_idx = min(int(0.2 * SR), max(0, len(pcm) - int((loop_dur + xfade) * SR) - 1))
    n_loop = int(loop_dur * SR)
    n_xf = int(xfade * SR)
    if start_idx + n_loop + n_xf > len(pcm):
        n_loop = max(SR, len(pcm) - start_idx - n_xf)

    body = pcm[start_idx : start_idx + n_loop].copy()
    tail = pcm[start_idx + n_loop : start_idx + n_loop + n_xf].copy()
    t = np.linspace(0.0, 1.0, n_xf, dtype=np.float32)[:, None]
    body[:n_xf] = body[:n_xf] * np.sin(t * (np.pi * 0.5)) + tail * np.cos(t * (np.pi * 0.5))
    body = np.clip(body, -0.98, 0.98)

    with wave.open(loop_wav, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((body * 32767.0).astype(np.int16).tobytes())

    _, mean_db, _ = probe_audio(loop_wav)
    gain_db = max(-14.0, min(14.0, target_mean_db - mean_db))
    run_ffmpeg(["-i", loop_wav, "-af", f"volume={gain_db:.2f}dB,alimiter=limit=0.92", "-c:a", "libvorbis", "-q:a", "5", out_path])
    os.remove(raw_wav)
    os.remove(loop_wav)
    f_dur, f_mean, f_max = probe_audio(out_path)
    print(f"  [LOOP] {out_name:27s} {f_dur:4.2f}s | mean {f_mean:6.1f} dB | peak {f_max:5.1f} dB")


def main() -> None:
    print("=== Re-Mastering Crawl CC0 Audio Pack (v1.2.2: Instant-Onset WAV + Rich Bass) ===")

    # Remove old one-shot .ogg files (keep only engine_loop.ogg and wind_loop.ogg as .ogg)
    for old_ogg in glob.glob(os.path.join(AUDIO_DIR, "*.ogg")):
        if os.path.basename(old_ogg) not in ("engine_loop.ogg", "wind_loop.ogg"):
            os.remove(old_ogg)

    files = {
        "wind_raw": fetch(gh_url(RAW_FREE_SFX, "sounds/redeclipse-ambience/eerie_wind.ogg"), "eerie_wind.ogg"),
        "engine_low": fetch(gh_url(RAW_KENNEY_SF, "addons/kenney sci-fi sounds/space_engine_low_000.ogg"), "space_engine_low_000.ogg"),
        "engine_mach": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-cc0-sfx-2/sfx100v2_loop_machine_02.ogg"), "loop_machine_02.ogg"),
        "horn_braam": fetch(gh_url(RAW_FREE_SFX, "sounds/soundkit/sfx/cinematic-braam.wav"), "cinematic-braam.wav"),
        "shot_308": fetch(gh_url(RAW_LONGSHOT, "public/sounds/shot_308.mp3"), "shot_308.mp3"),
        "shot_338": fetch(gh_url(RAW_LONGSHOT, "public/sounds/shot_338.mp3"), "shot_338.mp3"),
        "reload": fetch(gh_url(RAW_LONGSHOT, "public/sounds/reload.mp3"), "reload.mp3"),
        "dry_fire": fetch(gh_url(RAW_LONGSHOT, "public/sounds/dry_fire.mp3"), "dry_fire.mp3"),
        "impact_hit": fetch(gh_url(RAW_LONGSHOT, "public/sounds/impact_hit.mp3"), "impact_hit.mp3"),
        "plasma_1": fetch(gh_url(RAW_KENNEY_SF, "addons/kenney sci-fi sounds/laser_large_000.ogg"), "laser_large_000.ogg"),
        "fire_heavy": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/fire_heavy.wav"), "fire_heavy.wav"),
        "core_boom": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/core_boom.wav"), "core_boom.wav"),
        "impact_pen": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/impact_pen.wav"), "impact_pen.wav"),
        "ricochet": fetch(gh_url(RAW_VOIDCLAD, "assets/sfx/ricochet_ping.wav"), "ricochet_ping.wav"),
        "exp_crunch": fetch(gh_url(RAW_KENNEY_SF, "addons/kenney sci-fi sounds/explosion_crunch_002.ogg"), "explosion_crunch_002.ogg"),
        "bass_boom": fetch(gh_url(RAW_FREE_SFX, "sounds/soundkit/sfx/distant-bass-boom.wav"), "distant-bass-boom.wav"),
        "step_m1": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-1.ogg"), "step_metal_1.ogg"),
        "step_m2": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-2.ogg"), "step_metal_2.ogg"),
        "step_m3": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-3.ogg"), "step_metal_3.ogg"),
        "step_m4": fetch(gh_url(RAW_FREE_SFX, "sounds/plinkfx/footstep/step-metal-4.ogg"), "step_metal_4.ogg"),
        "step_s1": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_000.ogg"), "footstep_snow_000.ogg"),
        "step_s2": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_001.ogg"), "footstep_snow_001.ogg"),
        "step_s3": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_002.ogg"), "footstep_snow_002.ogg"),
        "step_s4": fetch(gh_url(RAW_KENNEY_MM, "soundeffects/kenney/impact-sounds/footstep_snow_003.ogg"), "footstep_snow_003.ogg"),
        "ham_1": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_01.ogg"), "hammer_01.ogg"),
        "ham_2": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_02.ogg"), "hammer_02.ogg"),
        "ham_3": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_03.ogg"), "hammer_03.ogg"),
        "ham_4": fetch(gh_url(RAW_FREE_SFX, "sounds/lavender-cc0-sounds/100-CC0-wood-metal-SFX/hammer_04.ogg"), "hammer_04.ogg"),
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

    # 1. Deep, warm seamless stereo ambient loops (OGG)
    engine_mix = os.path.join(CACHE_DIR, "engine_mixed.wav")
    run_ffmpeg([
        "-stream_loop", "4", "-i", files["engine_low"],
        "-stream_loop", "4", "-i", files["engine_mach"],
        "-filter_complex",
        f"[0:a]aresample={SR},lowpass=f=280,volume=0.95[a];"
        f"[1:a]aresample={SR},lowpass=f=420,highpass=f=38,volume=0.58[b];"
        "[a][b]amix=inputs=2:duration=shortest:normalize=0,atrim=0:8.0[out]",
        "-map", "[out]", "-ac", "2", engine_mix,
    ])
    make_seamless_loop_ogg(engine_mix, "engine_loop.ogg", loop_dur=5.6, bass_db=5.5, bass_freq=75.0, target_mean_db=-14.5)
    make_seamless_loop_ogg(
        files["wind_raw"], "wind_loop.ogg", loop_dur=9.0,
        extra_filter="lowpass=f=2800,highpass=f=38,equalizer=f=950:t=q:w=1.2:g=-3.5",
        bass_db=9.0, bass_freq=110.0, target_mean_db=-15.5,
    )

    # 2. Colossal Dune Foghorn (fast onset, deep chest-rattling low end)
    process_oneshot_wav(
        files["horn_braam"], "horn.wav", max_dur=2.4,
        extra_filter="asetrate=44100*0.84,aresample=44100,lowpass=f=1600",
        bass_db=7.5, bass_freq=85.0, warm_mid_db=3.0, dehollow_db=-2.0, onset_ratio=0.22,
    )

    # 3. Firearms + Reload + Dry-Fire (instant 2ms punch + chest-thumping bass!)
    process_oneshot_wav(
        files["shot_308"], "weapon_carbine.wav", max_dur=0.95,
        bass_db=9.5, bass_freq=120.0, warm_mid_db=4.5, dehollow_db=-3.0,
        onset_ratio=0.20, sub_thump_hz=92.0, sub_thump_amt=0.58, sub_thump_decay=0.075, target_peak=0.94,
    )
    process_oneshot_wav(
        files["fire_heavy"], "weapon_scattergun.wav", max_dur=1.10,
        extra_filter="asetrate=44100*0.92,aresample=44100",
        bass_db=8.0, bass_freq=100.0, warm_mid_db=3.5, dehollow_db=-2.0,
        onset_ratio=0.24, sub_thump_hz=74.0, sub_thump_amt=0.42, sub_thump_decay=0.11, target_peak=0.95,
    )
    process_oneshot_wav(
        files["shot_338"], "weapon_rail_lance.wav", max_dur=1.35,
        bass_db=10.0, bass_freq=110.0, warm_mid_db=4.5, dehollow_db=-2.5,
        onset_ratio=0.20, sub_thump_hz=78.0, sub_thump_amt=0.62, sub_thump_decay=0.11, target_peak=0.95,
    )
    process_oneshot_wav(
        files["plasma_1"], "weapon_plasma.wav", max_dur=0.75,
        extra_filter="asetrate=44100*0.76,aresample=44100,lowpass=f=4200",
        bass_db=8.0, bass_freq=105.0, warm_mid_db=3.0, dehollow_db=-2.5,
        onset_ratio=0.18, sub_thump_hz=85.0, sub_thump_amt=0.40, sub_thump_decay=0.09, target_peak=0.92,
    )
    process_oneshot_wav(
        files["reload"], "weapon_reload.wav", max_dur=1.15,
        bass_db=7.5, bass_freq=140.0, warm_mid_db=4.5, dehollow_db=-2.0,
        onset_ratio=0.12, sub_thump_hz=115.0, sub_thump_amt=0.22, sub_thump_decay=0.045, target_peak=0.84,
    )
    process_oneshot_wav(
        files["dry_fire"], "weapon_dryfire.wav", max_dur=0.25,
        bass_db=7.0, bass_freq=160.0, warm_mid_db=4.0, dehollow_db=-2.0,
        onset_ratio=0.18, sub_thump_hz=130.0, sub_thump_amt=0.25, sub_thump_decay=0.03, target_peak=0.82,
    )

    # 4. Heavy Deck Artillery Cannon & Explosions (instant boom onset + massive sub!)
    process_oneshot_wav(
        files["fire_heavy"], "cannon_01.wav", max_dur=1.80,
        extra_filter="asetrate=44100*0.74,aresample=44100",
        bass_db=9.0, bass_freq=85.0, warm_mid_db=3.5, dehollow_db=-2.0,
        onset_ratio=0.24, sub_thump_hz=58.0, sub_thump_amt=0.52, sub_thump_decay=0.18, target_peak=0.96,
    )
    process_oneshot_wav(
        files["bass_boom"], "cannon_02.wav", max_dur=1.80,
        bass_db=8.5, bass_freq=80.0, warm_mid_db=3.0, dehollow_db=-1.5,
        onset_ratio=0.24, sub_thump_hz=55.0, sub_thump_amt=0.45, sub_thump_decay=0.20, target_peak=0.96,
    )
    process_oneshot_wav(
        files["core_boom"], "explosion_01.wav", max_dur=2.10,
        bass_db=8.5, bass_freq=80.0, warm_mid_db=3.0, dehollow_db=-2.0,
        onset_ratio=0.26, sub_thump_hz=56.0, sub_thump_amt=0.50, sub_thump_decay=0.22, target_peak=0.96,
    )
    process_oneshot_wav(
        files["exp_crunch"], "explosion_02.wav", max_dur=1.35,
        bass_db=9.5, bass_freq=95.0, warm_mid_db=4.0, dehollow_db=-2.5,
        onset_ratio=0.20, sub_thump_hz=64.0, sub_thump_amt=0.60, sub_thump_decay=0.18, target_peak=0.95,
    )
    process_oneshot_wav(
        files["impact_pen"], "explosion_03.wav", max_dur=1.60,
        bass_db=8.5, bass_freq=90.0, warm_mid_db=3.5, dehollow_db=-2.0,
        onset_ratio=0.22, sub_thump_hz=62.0, sub_thump_amt=0.52, sub_thump_decay=0.18, target_peak=0.95,
    )

    # 5. Heavy Boot Footsteps (4x Steel Deck + 4x Desert Sand) — instant heel strike + grounded bass!
    for idx, k in enumerate(["step_m1", "step_m2", "step_m3", "step_m4"], start=1):
        process_oneshot_wav(
            files[k], f"step_metal_0{idx}.wav", max_dur=0.28,
            extra_filter="lowpass=f=3600",
            bass_db=9.5, bass_freq=105.0, warm_mid_db=4.0, dehollow_db=-3.5,
            onset_ratio=0.22, sub_thump_hz=82.0, sub_thump_amt=0.55, sub_thump_decay=0.055, target_peak=0.80,
        )
    for idx, k in enumerate(["step_s1", "step_s2", "step_s3", "step_s4"], start=1):
        process_oneshot_wav(
            files[k], f"step_sand_0{idx}.wav", max_dur=0.30,
            extra_filter="asetrate=44100*0.90,aresample=44100,lowpass=f=3200",
            bass_db=8.5, bass_freq=110.0, warm_mid_db=3.5, dehollow_db=-2.5,
            onset_ratio=0.20, sub_thump_hz=76.0, sub_thump_amt=0.38, sub_thump_decay=0.05, target_peak=0.76,
        )

    # 6. Heavy Steel Hammering / Welding Strikes (4 variants) — meaty armored-plate thud!
    for idx, k in enumerate(["ham_1", "ham_2", "ham_3", "ham_4"], start=1):
        process_oneshot_wav(
            files[k], f"construct_0{idx}.wav", max_dur=0.45,
            extra_filter="lowpass=f=5400",
            bass_db=10.0, bass_freq=130.0, warm_mid_db=5.0, dehollow_db=-2.5,
            onset_ratio=0.22, sub_thump_hz=104.0, sub_thump_amt=0.58, sub_thump_decay=0.065, target_peak=0.86,
        )

    # 7. Tactile Industrial UI & Foley (trimmed tight to 2ms onset + warm weighted bass!)
    process_oneshot_wav(
        files["ui_build_1"], "ui_build_01.wav", max_dur=0.55,
        bass_db=9.5, bass_freq=120.0, warm_mid_db=4.5, dehollow_db=-2.5,
        onset_ratio=0.22, sub_thump_hz=88.0, sub_thump_amt=0.55, sub_thump_decay=0.075, target_peak=0.86,
    )
    process_oneshot_wav(
        files["ui_build_2"], "ui_build_02.wav", max_dur=0.35,
        bass_db=9.0, bass_freq=130.0, warm_mid_db=4.5, dehollow_db=-2.5,
        onset_ratio=0.22, sub_thump_hz=96.0, sub_thump_amt=0.48, sub_thump_decay=0.055, target_peak=0.85,
    )
    process_oneshot_wav(
        files["ui_loot_1"], "ui_loot_01.wav", max_dur=0.40,
        bass_db=7.5, bass_freq=130.0, warm_mid_db=4.0, dehollow_db=-2.0,
        onset_ratio=0.24, sub_thump_hz=95.0, sub_thump_amt=0.26, sub_thump_decay=0.045, target_peak=0.80,
    )
    process_oneshot_wav(
        files["ui_loot_2"], "ui_loot_02.wav", max_dur=0.40,
        bass_db=8.5, bass_freq=135.0, warm_mid_db=4.5, dehollow_db=-2.5,
        onset_ratio=0.24, sub_thump_hz=100.0, sub_thump_amt=0.32, sub_thump_decay=0.045, target_peak=0.80,
    )
    process_oneshot_wav(
        files["ui_loot_3"], "ui_loot_03.wav", max_dur=0.32,
        bass_db=7.5, bass_freq=130.0, warm_mid_db=4.0, dehollow_db=-2.0,
        onset_ratio=0.24, sub_thump_hz=98.0, sub_thump_amt=0.26, sub_thump_decay=0.045, target_peak=0.80,
    )
    process_oneshot_wav(
        files["ui_coin_1"], "ui_coin_01.wav", max_dur=0.45,
        bass_db=7.0, bass_freq=150.0, warm_mid_db=4.5, dehollow_db=-1.5,
        onset_ratio=0.22, sub_thump_hz=125.0, sub_thump_amt=0.22, sub_thump_decay=0.035, target_peak=0.78,
    )
    process_oneshot_wav(
        files["ui_coin_2"], "ui_coin_02.wav", max_dur=0.32,
        bass_db=7.0, bass_freq=150.0, warm_mid_db=4.5, dehollow_db=-1.5,
        onset_ratio=0.22, sub_thump_hz=125.0, sub_thump_amt=0.22, sub_thump_decay=0.035, target_peak=0.78,
    )
    process_oneshot_wav(
        files["impact_hit"], "ui_hit_01.wav", max_dur=0.32,
        bass_db=8.0, bass_freq=115.0, warm_mid_db=3.5, dehollow_db=-2.0,
        onset_ratio=0.22, sub_thump_hz=88.0, sub_thump_amt=0.38, sub_thump_decay=0.05, target_peak=0.85,
    )
    process_oneshot_wav(
        files["ricochet"], "ui_hit_02.wav", max_dur=0.36,
        bass_db=7.5, bass_freq=120.0, warm_mid_db=3.5, dehollow_db=-2.0,
        onset_ratio=0.22, sub_thump_hz=92.0, sub_thump_amt=0.34, sub_thump_decay=0.05, target_peak=0.84,
    )
    process_oneshot_wav(
        files["ui_warn"], "ui_warn.wav", max_dur=0.52,
        extra_filter="asetrate=44100*0.76,aresample=44100,lowpass=f=2200",
        bass_db=8.0, bass_freq=105.0, warm_mid_db=3.0, dehollow_db=-2.0,
        onset_ratio=0.20, target_peak=0.84,
    )
    process_oneshot_wav(
        files["victory"], "victory.wav", max_dur=3.20,
        extra_filter="asetrate=44100*0.88,aresample=44100",
        bass_db=9.5, bass_freq=110.0, warm_mid_db=4.5, dehollow_db=-2.0,
        onset_ratio=0.16, sub_thump_hz=68.0, sub_thump_amt=0.38, sub_thump_decay=0.28, target_peak=0.90,
    )

    wavs = [x for x in os.listdir(AUDIO_DIR) if x.endswith(".wav")]
    oggs = [x for x in os.listdir(AUDIO_DIR) if x.endswith(".ogg")]
    print(f"=== COMPLETE: {len(wavs)} zero-latency WAV one-shots + {len(oggs)} stereo OGG loops ===")


if __name__ == "__main__":
    main()
