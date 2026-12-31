#!/usr/bin/env python3
"""Process finalized Road Warrior x Waterworld HD AI textures & 2D UI art (v1.3.0).

Outputs:
- 20 seamless HD PBR material sets in assets/textures/pbr/:
  - 2048x2048 HD Albedo JPG (unsharp-enhanced, periodic FFT macro-leveled, Road Warrior x Waterworld grading)
  - 2048x2048 HD OpenGL Tangent-Space Normal PNG (multi-scale Sobel relief)
  - 1024x1024 Packed ORM PNG (R=Cavity AO, G=Roughness, B=Metallic)
- All new 2D HD UI art in assets/ui/:
  - title_keyart.jpg (2560x1440 QHD Hero Key Art)
  - hud_plate_bg.png (1280x720 Riveted Wasteland Steel 9-patch HUD plate)
  - radar_dial.png (768x768 RGBA Salvaged Marine Brass Radar Bezel)
  - icons/item_*.png (14x 256x256 RGBA illustrated Road Warrior x Waterworld 2D item icons)
- Updated crawl.jpg + Kraken Launcher crawl-hero.jpg & crawl-cover.jpg

Run with: /usr/bin/python3 blender_scripts/process_ai_pbr_textures.py
"""

import glob
import math
import os
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PBR_DIR = os.path.join(REPO_ROOT, "assets", "textures", "pbr")
UI_DIR = os.path.join(REPO_ROOT, "assets", "ui")
ICON_DIR = os.path.join(UI_DIR, "icons")
ARTIFACT_DIR = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "a5059039-a9dd-47e8-81a2-d864fdd6cdd0"
)
LAUNCHER_ART_DIR = "/home/antigravity/JohnTheKraken/kraken-launcher/public/art"
HD_SIZE = 2048
ORM_SIZE = 1024

os.makedirs(PBR_DIR, exist_ok=True)
os.makedirs(UI_DIR, exist_ok=True)
os.makedirs(ICON_DIR, exist_ok=True)


def find_artifact(prefix: str) -> str:
    matches = sorted(glob.glob(os.path.join(ARTIFACT_DIR, f"{prefix}_*.jpg")))
    if not matches:
        raise FileNotFoundError(f"Missing AI image matching {prefix}_*.jpg in {ARTIFACT_DIR}")
    return matches[-1]


def load_rgb_hd(path: str, size: int = HD_SIZE) -> np.ndarray:
    img = Image.open(path).convert("RGB")
    if img.size != (size, size):
        img = img.resize((size, size), Image.Resampling.LANCZOS)
        # Subtle detail-preserving unsharp mask so 2048px rivets, rust & weave stay razor sharp
        img = img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=115, threshold=2))
    return np.asarray(img, dtype=np.float32) / 255.0


def box_blur_periodic(arr: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return arr
    h, w = arr.shape[:2]
    fy = np.fft.fftfreq(h)
    fx = np.fft.fftfreq(w)
    fx2, fy2 = np.meshgrid(fx * fx, fy * fy)
    sigma = float(radius) / float(w)
    kernel = np.exp(-2.0 * (math.pi ** 2) * (sigma ** 2) * (fx2 + fy2) * (w * w))
    if arr.ndim == 2:
        return np.real(np.fft.ifft2(np.fft.fft2(arr) * kernel)).astype(np.float32)
    out = np.empty_like(arr)
    for c in range(arr.shape[2]):
        out[:, :, c] = np.real(np.fft.ifft2(np.fft.fft2(arr[:, :, c]) * kernel)).astype(np.float32)
    return out


def make_seamless_and_level(rgb: np.ndarray, level_strength: float = 0.55, border_px: int = 72) -> np.ndarray:
    sz = rgb.shape[0]
    low = box_blur_periodic(rgb, radius=int(sz * 0.10))
    mean_col = np.mean(rgb, axis=(0, 1), keepdims=True)
    leveled = np.clip(rgb + (mean_col - low) * level_strength, 0.0, 1.0)

    if border_px > 0:
        rolled = np.roll(np.roll(leveled, sz // 2, axis=0), sz // 2, axis=1)
        idx = np.arange(sz, dtype=np.float32)
        d = np.minimum(idx, sz - 1 - idx)
        w1 = np.clip(d / float(border_px), 0.0, 1.0)
        w1 = w1 * w1 * (3.0 - 2.0 * w1)
        w = np.minimum(w1[None, :], w1[:, None])[:, :, None]
        blend = 0.5 + 0.5 * w
        return np.clip(leveled * blend + rolled * (1.0 - blend), 0.0, 1.0)
    return leveled


def grade_wasteland(
    rgb: np.ndarray,
    brightness: float = 0.86,
    contrast: float = 1.12,
    saturation: float = 0.86,
    tint: tuple[float, float, float] = (1.0, 0.96, 0.90),
    gamma: float = 1.06,
) -> np.ndarray:
    out = np.power(np.clip(rgb, 1e-5, 1.0), gamma)
    luma = (0.299 * out[:, :, 0] + 0.587 * out[:, :, 1] + 0.114 * out[:, :, 2])[:, :, None]
    out = luma + (out - luma) * saturation
    mid = np.mean(out, axis=(0, 1), keepdims=True)
    out = (out - mid) * contrast + mid
    out = out * brightness * np.array(tint, dtype=np.float32)[None, None, :]
    return np.clip(out, 0.0, 1.0)


def derive_hd_normal_and_orm(
    rgb_hd: np.ndarray,
    normal_strength: float = 2.8,
    rough_min: float = 0.40,
    rough_max: float = 0.92,
    metallic_base: float = 0.0,
    metallic_var: float = 0.0,
) -> tuple[np.ndarray, np.ndarray]:
    luma = (0.299 * rgb_hd[:, :, 0] + 0.587 * rgb_hd[:, :, 1] + 0.114 * rgb_hd[:, :, 2]).astype(np.float32)

    h_fine = luma
    h_med = box_blur_periodic(luma, radius=4)
    h_broad = box_blur_periodic(luma, radius=14)

    def sobel_xy(h: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        tl = np.roll(np.roll(h, 1, axis=0), 1, axis=1)
        tc = np.roll(h, 1, axis=0)
        tr = np.roll(np.roll(h, 1, axis=0), -1, axis=1)
        ml = np.roll(h, 1, axis=1)
        mr = np.roll(h, -1, axis=1)
        bl = np.roll(np.roll(h, -1, axis=0), 1, axis=1)
        bc = np.roll(h, -1, axis=0)
        br = np.roll(np.roll(h, -1, axis=0), -1, axis=1)
        gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)
        gy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr)
        return gx, gy

    gx_f, gy_f = sobel_xy(h_fine)
    gx_m, gy_m = sobel_xy(h_med)
    gx_b, gy_b = sobel_xy(h_broad)
    gx = (gx_f * 0.45 + gx_m * 0.35 + gx_b * 0.20) * normal_strength
    gy = (gy_f * 0.45 + gy_m * 0.35 + gy_b * 0.20) * normal_strength

    nx = -gx
    ny = gy
    nz = np.ones_like(nx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    normal_hd = np.clip(
        np.stack([nx * inv_len * 0.5 + 0.5, ny * inv_len * 0.5 + 0.5, nz * inv_len * 0.5 + 0.5], axis=-1),
        0.0, 1.0,
    )

    # Downsample to 1024x1024 for compact ORM (AO/Roughness/Metallic)
    rgb_sm = rgb_hd[::2, ::2, :]
    height_sm = (0.45 * h_fine + 0.35 * h_med + 0.20 * h_broad)[::2, ::2]
    luma_sm = luma[::2, ::2]

    local_avg = box_blur_periodic(height_sm, radius=16)
    cavity = np.clip(0.86 + (height_sm - local_avg) * 1.9, 0.32, 1.0)
    ao = np.clip(cavity * (0.72 + 0.28 * np.clip(luma_sm * 1.4, 0.0, 1.0)), 0.28, 1.0)

    p5, p95 = float(np.percentile(height_sm, 5)), float(np.percentile(height_sm, 95))
    norm_h = np.clip((height_sm - p5) / max(1e-4, p95 - p5), 0.0, 1.0)
    rough = rough_max - norm_h * (rough_max - rough_min)

    if metallic_base > 0.25:
        warmth = np.clip((rgb_sm[:, :, 0] - rgb_sm[:, :, 2]) * 2.2, 0.0, 1.0)
        rough = np.clip(rough + warmth * 0.28, 0.20, 0.96)
        metal = np.clip(metallic_base + (norm_h - 0.5) * metallic_var - warmth * 0.68, 0.0, 0.96)
    else:
        metal = np.clip(np.full_like(rough, metallic_base) + (norm_h - 0.5) * metallic_var, 0.0, 1.0)

    orm = np.stack([ao, np.clip(rough, 0.08, 0.98), metal], axis=-1)
    return normal_hd, orm


def save_pbr_set(name: str, albedo_hd: np.ndarray, normal_hd: np.ndarray, orm: np.ndarray) -> None:
    a_img = Image.fromarray((np.clip(albedo_hd, 0, 1) * 255.0).astype(np.uint8), mode="RGB")
    n_img = Image.fromarray((np.clip(normal_hd, 0, 1) * 255.0).astype(np.uint8), mode="RGB")
    o_img = Image.fromarray((np.clip(orm, 0, 1) * 255.0).astype(np.uint8), mode="RGB")

    a_img.save(os.path.join(PBR_DIR, f"{name}_albedo.jpg"), quality=88, optimize=True)
    n_img.save(os.path.join(PBR_DIR, f"{name}_normal.jpg"), quality=94, subsampling=0)
    o_img.save(os.path.join(PBR_DIR, f"{name}_orm.png"), optimize=True)
    print(f"  [2K PBR] {name:20s} Albedo 2048px + Normal 2048px + ORM 1024px")


def make_solar_over_gunmetal(gunmetal_hd: np.ndarray, sand_hd: np.ndarray) -> np.ndarray:
    sz = gunmetal_hd.shape[0]
    y, x = np.mgrid[0:sz, 0:sz]
    cell = sz // 8
    cx = x % cell
    cy = y % cell
    frame = ((cx < 10) | (cx > cell - 11) | (cy < 10) | (cy > cell - 11)).astype(np.float32)
    busbar = ((cx == cell // 4) | (cx == cell // 2) | (cx == (3 * cell) // 4) | (cy == cell // 2)).astype(np.float32)
    micro = ((cy % (cell // 8)) == 0).astype(np.float32) * 0.30

    luma = 0.299 * gunmetal_hd[:, :, 0] + 0.587 * gunmetal_hd[:, :, 1] + 0.114 * gunmetal_hd[:, :, 2]
    silicon = np.stack([0.04 + 0.05 * luma, 0.08 + 0.09 * luma, 0.14 + 0.14 * luma], axis=-1)
    brass_bar = np.array([0.42, 0.35, 0.20], dtype=np.float32)[None, None, :]
    frame_col = gunmetal_hd * 0.72

    out = silicon * (1.0 - micro[:, :, None]) + (silicon * 1.35) * micro[:, :, None]
    out = out * (1.0 - busbar[:, :, None]) + brass_bar * busbar[:, :, None]
    out = out * (1.0 - frame[:, :, None]) + frame_col * frame[:, :, None]

    dust_mask = np.clip(box_blur_periodic(frame, radius=18) * 1.45 + (1.0 - luma) * 0.18, 0.0, 0.52)
    out = out * (1.0 - dust_mask[:, :, None]) + (sand_hd * 0.75) * dust_mask[:, :, None]
    return np.clip(out, 0.0, 1.0)


def make_cracked_salt_playa(sand_hd: np.ndarray, stone_hd: np.ndarray) -> np.ndarray:
    s_luma = 0.299 * stone_hd[:, :, 0] + 0.587 * stone_hd[:, :, 1] + 0.114 * stone_hd[:, :, 2]
    cracks = np.clip((0.40 - s_luma) * 2.8, 0.0, 1.0)
    playa = grade_wasteland(sand_hd, brightness=0.94, contrast=1.12, saturation=0.42, tint=(0.98, 0.96, 0.92))
    crack_col = np.array([0.16, 0.12, 0.09], dtype=np.float32)[None, None, :]
    return np.clip(playa * (1.0 - cracks[:, :, None] * 0.62) + crack_col * (cracks[:, :, None] * 0.62), 0.0, 1.0)


def build_2d_ui_art() -> None:
    print("=== Building Road Warrior x Waterworld 2D HD UI Art & 14 Item Icons ===")

    # 1. Hero Title Key Art (2560x1440 QHD!) + Crawl cover + Kraken Launcher hero & cover
    keyart_src = find_artifact("rw_title_keyart")
    keyart = Image.open(keyart_src).convert("RGB")
    keyart_qhd = keyart.resize((2560, 1440), Image.Resampling.LANCZOS).filter(
        ImageFilter.UnsharpMask(radius=1.2, percent=95, threshold=2)
    )
    keyart_qhd.save(os.path.join(UI_DIR, "title_keyart.jpg"), quality=92, optimize=True)
    keyart.resize((1600, 900), Image.Resampling.LANCZOS).save(os.path.join(REPO_ROOT, "crawl.jpg"), quality=92, optimize=True)
    print("  [2D UI] Saved 2560x1440 QHD title_keyart.jpg & 1600x900 crawl.jpg")

    if os.path.isdir(LAUNCHER_ART_DIR):
        keyart.resize((1920, 1080), Image.Resampling.LANCZOS).save(
            os.path.join(LAUNCHER_ART_DIR, "crawl-hero.jpg"), quality=92, optimize=True
        )
        cover_dst = os.path.join(LAUNCHER_ART_DIR, "crawl-cover.jpg")
        cw, ch = (864, 1152)
        iw, ih = keyart.size
        target_ratio = cw / float(ch)
        new_w = int(ih * target_ratio)
        # Slightly shift crop left-of-center to frame the War-Rig prow & Mariner sails heroically!
        left = max(0, min(iw - new_w, int((iw - new_w) * 0.36)))
        keyart.crop((left, 0, left + new_w, ih)).resize((cw, ch), Image.Resampling.LANCZOS).save(
            cover_dst, quality=92, optimize=True
        )
        print(f"  [2D UI] Updated Kraken Launcher crawl-hero.jpg (1920x1080) & crawl-cover.jpg ({cw}x{ch})")

    # 2. Riveted Wasteland Steel HUD 9-Patch Plate Texture (1280x720 RGBA)
    hud_src = find_artifact("rw_hud_steel_plate")
    hud_img = Image.open(hud_src).convert("RGB").resize((1280, 720), Image.Resampling.LANCZOS)
    hud_arr = np.asarray(hud_img, dtype=np.float32) / 255.0
    # Darken slightly for ultra-crisp text contrast and apply alpha=232
    hud_arr = np.clip(hud_arr * 0.72, 0.0, 1.0)
    alpha = np.full((720, 1280, 1), 236.0 / 255.0, dtype=np.float32)
    hud_rgba = np.concatenate([hud_arr, alpha], axis=-1)
    Image.fromarray((hud_rgba * 255.0).astype(np.uint8), mode="RGBA").save(
        os.path.join(UI_DIR, "hud_plate_bg.png"), optimize=True
    )
    print("  [2D UI] Saved 1280x720 RGBA hud_plate_bg.png")

    # 3. Salvaged Marine Brass Radar Dial (768x768 RGBA with clean circular outer alpha mask)
    rad_src = find_artifact("rw_radar_dial")
    rad_img = Image.open(rad_src).convert("RGB").resize((768, 768), Image.Resampling.LANCZOS)
    rad_arr = np.asarray(rad_img, dtype=np.float32) / 255.0
    yy, xx = np.mgrid[0:768, 0:768]
    dist = np.sqrt(((xx - 383.5) / 384.0) ** 2 + ((yy - 383.5) / 384.0) ** 2)
    # Also fade pure-black exterior corners outside the brass bezel
    luma = 0.299 * rad_arr[:, :, 0] + 0.587 * rad_arr[:, :, 1] + 0.114 * rad_arr[:, :, 2]
    ring_alpha = np.clip((0.945 - dist) / 0.03, 0.0, 1.0)
    bg_cut = np.where((dist > 0.84) & (luma < 0.04), 0.0, 1.0)
    rad_a = (ring_alpha * bg_cut)[:, :, None]
    rad_rgba = np.concatenate([rad_arr, rad_a], axis=-1)
    Image.fromarray((np.clip(rad_rgba, 0, 1) * 255.0).astype(np.uint8), mode="RGBA").save(
        os.path.join(UI_DIR, "radar_dial.png"), optimize=True
    )
    print("  [2D UI] Saved 768x768 RGBA radar_dial.png")

    # 4. Slice all 12 illustrated 2D HD item icons from the 3 clean 2x2 sheets (+ derived biofuel & canteen)
    def extract_quad(sheet_img: Image.Image, qx: int, qy: int, pad_frac: float = 0.055) -> Image.Image:
        w, h = sheet_img.size
        hw, hh = w // 2, h // 2
        px = int(hw * pad_frac)
        py = int(hh * pad_frac)
        x0 = qx * hw + px
        y0 = qy * hh + py
        x1 = (qx + 1) * hw - px
        y1 = (qy + 1) * hh - py
        crop = sheet_img.crop((x0, y0, x1, y1)).resize((256, 256), Image.Resampling.LANCZOS)
        # Convert dark charcoal background (#141513) smoothly to transparent so icons pop on any Tarkov grid slot!
        arr = np.asarray(crop.convert("RGB"), dtype=np.float32) / 255.0
        bg_ref = np.median(arr[:12, :12, :], axis=(0, 1))
        diff = np.sqrt(np.sum((arr - bg_ref[None, None, :]) ** 2, axis=-1))
        # Preserve interior dark metal while knocking out flat dark background near perimeter
        yy, xx = np.mgrid[0:256, 0:256]
        edge_dist = np.minimum(np.minimum(xx, 255 - xx), np.minimum(yy, 255 - yy)) / 256.0
        alpha = np.clip((diff - 0.045) / 0.085, 0.0, 1.0)
        # Softly keep interior pixels so dark steel insides never become see-through
        interior_boost = np.clip((edge_dist - 0.14) / 0.12, 0.0, 1.0)
        alpha = np.where((diff < 0.055) & (edge_dist < 0.18), alpha, np.maximum(alpha, interior_boost * np.clip((diff - 0.025) / 0.04, 0.0, 1.0)))
        rgba = np.concatenate([arr, alpha[:, :, None]], axis=-1)
        return Image.fromarray((np.clip(rgba, 0, 1) * 255.0).astype(np.uint8), mode="RGBA")

    sh_mat = Image.open(find_artifact("rw_icons_materials")).convert("RGB")
    sh_surv = Image.open(find_artifact("rw_icons_survival")).convert("RGB")
    sh_gear = Image.open(find_artifact("rw_icons_gear")).convert("RGB")

    icons = {
        "scrap": extract_quad(sh_mat, 0, 0),
        "timber": extract_quad(sh_mat, 1, 0),
        "alloy": extract_quad(sh_mat, 0, 1),
        "cloth": extract_quad(sh_mat, 1, 1),
        "fuel": extract_quad(sh_surv, 0, 0),
        "water": extract_quad(sh_surv, 1, 0),
        "food": extract_quad(sh_surv, 0, 1),
        "medkit": extract_quad(sh_surv, 1, 1),
        "ammo": extract_quad(sh_gear, 0, 0),
        "relic": extract_quad(sh_gear, 1, 0),
        "backpack": extract_quad(sh_gear, 0, 1),
        "credits": extract_quad(sh_gear, 1, 1),
    }

    # Derived Bio-Fuel canister (olive-emerald biofuel jerrycan tint)
    bio_arr = np.asarray(icons["fuel"], dtype=np.float32) / 255.0
    bio_rgb = bio_arr[:, :, :3].copy()
    bio_rgb[:, :, 0] *= 0.62
    bio_rgb[:, :, 1] = np.clip(bio_rgb[:, :, 1] * 1.18, 0.0, 1.0)
    bio_rgb[:, :, 2] *= 0.78
    icons["biofuel"] = Image.fromarray(
        (np.clip(np.concatenate([bio_rgb, bio_arr[:, :, 3:4]], axis=-1), 0, 1) * 255.0).astype(np.uint8),
        mode="RGBA",
    )

    # Derived Pocket Canteen (cool purified water sheen on copper flask)
    can_arr = np.asarray(icons["water"], dtype=np.float32) / 255.0
    can_rgb = can_arr[:, :, :3].copy()
    can_rgb[:, :, 2] = np.clip(can_rgb[:, :, 2] * 1.28, 0.0, 1.0)
    can_rgb[:, :, 1] = np.clip(can_rgb[:, :, 1] * 1.08, 0.0, 1.0)
    icons["canteen"] = Image.fromarray(
        (np.clip(np.concatenate([can_rgb, can_arr[:, :, 3:4]], axis=-1), 0, 1) * 255.0).astype(np.uint8),
        mode="RGBA",
    )

    for key, im in icons.items():
        im.save(os.path.join(ICON_DIR, f"item_{key}.png"), optimize=True)
    print(f"  [2D UI] Saved {len(icons)} illustrated 256x256 RGBA 2D item icons in assets/ui/icons/")


def main() -> None:
    print("=== Building Road Warrior x Waterworld 2048px HD PBR Suite ===")

    src = {
        "rw_hull": load_rgb_hd(find_artifact("rw_metal_hull")),
        "rw_deck": load_rgb_hd(find_artifact("rw_metal_deck")),
        "rw_corrugated": load_rgb_hd(find_artifact("rw_metal_corrugated")),
        "rw_sail": load_rgb_hd(find_artifact("rw_fabric_sail")),
        "rw_wood": load_rgb_hd(find_artifact("rw_wood_drift")),
        "rw_leather": load_rgb_hd(find_artifact("rw_leather_studded")),
        "rw_tire": load_rgb_hd(find_artifact("rw_rubber_tire")),
        "rw_tread": load_rgb_hd(find_artifact("rw_metal_tread")),
        "rw_hazard": load_rgb_hd(find_artifact("rw_metal_hazard")),
        "rw_sand": load_rgb_hd(find_artifact("rw_sand_outback")),
        "rw_rock": load_rgb_hd(find_artifact("rw_rock_wasteland")),
        "rw_brass": load_rgb_hd(find_artifact("rw_metal_brass")),
        # Dark S.T.A.L.K.E.R. x Dune complements upgraded to 2048px HD
        "gunmetal": load_rgb_hd(find_artifact("ai_metal_gunmetal")),
        "concrete": load_rgb_hd(find_artifact("ai_concrete_bunker")),
        "adobe": load_rgb_hd(find_artifact("ai_adobe_stone")),
        "chitin": load_rgb_hd(find_artifact("ai_organic_chitin")),
    }

    seamless = {}
    for k, img in src.items():
        lvl = 0.68 if k in ("rw_sand", "rw_rock", "gunmetal") else 0.42
        bpx = 84 if k in ("rw_sand", "rw_rock", "gunmetal") else 56
        seamless[k] = make_seamless_and_level(img, level_strength=lvl, border_px=bpx)

    specs = [
        ("sand_dunes", grade_wasteland(seamless["rw_sand"], brightness=0.82, contrast=1.12, saturation=0.78, tint=(1.02, 0.90, 0.78)), 2.6, 0.76, 0.96, 0.0, 0.0),
        ("sand_cracked_salt", make_cracked_salt_playa(seamless["rw_sand"], seamless["adobe"]), 3.0, 0.68, 0.94, 0.0, 0.0),
        ("rock_sandstone", grade_wasteland(seamless["rw_rock"], brightness=0.80, contrast=1.16, saturation=0.78, tint=(1.00, 0.90, 0.82)), 3.6, 0.74, 0.96, 0.0, 0.0),
        ("rock_basalt", grade_wasteland(seamless["rw_rock"], brightness=0.46, contrast=1.24, saturation=0.32, tint=(0.86, 0.89, 0.93)), 3.8, 0.68, 0.94, 0.04, 0.04),
        ("adobe_stone", grade_wasteland(seamless["adobe"], brightness=0.78, contrast=1.14, saturation=0.74, tint=(0.98, 0.91, 0.82)), 3.2, 0.78, 0.96, 0.0, 0.0),
        ("concrete_bunker", grade_wasteland(seamless["concrete"], brightness=0.74, contrast=1.16, saturation=0.68, tint=(0.94, 0.93, 0.88)), 3.0, 0.76, 0.96, 0.02, 0.04),
        ("metal_deck", grade_wasteland(seamless["rw_deck"], brightness=0.86, contrast=1.14, saturation=0.80, tint=(0.96, 0.95, 0.92)), 3.4, 0.34, 0.80, 0.76, 0.22),
        ("metal_painted_hull", grade_wasteland(seamless["rw_hull"], brightness=0.86, contrast=1.14, saturation=0.84, tint=(0.98, 0.94, 0.88)), 3.2, 0.40, 0.86, 0.62, 0.24),
        ("metal_rust", grade_wasteland(seamless["rw_hull"], brightness=0.66, contrast=1.22, saturation=0.98, tint=(1.10, 0.72, 0.52)), 3.5, 0.54, 0.94, 0.42, 0.25),
        ("metal_corrugated", grade_wasteland(seamless["rw_corrugated"], brightness=0.86, contrast=1.14, saturation=0.82, tint=(0.96, 0.93, 0.88)), 3.8, 0.38, 0.86, 0.72, 0.22),
        ("metal_tread", grade_wasteland(seamless["rw_tread"], brightness=0.88, contrast=1.16, saturation=0.82, tint=(0.98, 0.94, 0.88)), 3.9, 0.38, 0.86, 0.78, 0.20),
        ("metal_gunmetal", grade_wasteland(seamless["gunmetal"], brightness=0.82, contrast=1.15, saturation=0.72, tint=(0.92, 0.95, 0.98)), 2.4, 0.26, 0.66, 0.88, 0.14),
        ("metal_brass", grade_wasteland(seamless["rw_brass"], brightness=0.88, contrast=1.15, saturation=0.88, tint=(1.02, 0.96, 0.86)), 3.0, 0.28, 0.76, 0.82, 0.20),
        ("metal_hazard", grade_wasteland(seamless["rw_hazard"], brightness=0.84, contrast=1.14, saturation=0.86, tint=(1.00, 0.95, 0.86)), 3.1, 0.40, 0.86, 0.50, 0.24),
        ("solar_cells", make_solar_over_gunmetal(seamless["gunmetal"], seamless["rw_sand"]), 2.4, 0.16, 0.56, 0.32, 0.20),
        ("wood_desert", grade_wasteland(seamless["rw_wood"], brightness=0.80, contrast=1.14, saturation=0.78, tint=(0.97, 0.92, 0.85)), 3.5, 0.74, 0.96, 0.0, 0.0),
        ("fabric_canvas", grade_wasteland(seamless["rw_sail"], brightness=0.84, contrast=1.12, saturation=0.78, tint=(0.97, 0.94, 0.86)), 3.1, 0.80, 0.97, 0.0, 0.0),
        ("leather_worn", grade_wasteland(seamless["rw_leather"], brightness=0.78, contrast=1.18, saturation=0.82, tint=(0.98, 0.90, 0.80)), 3.3, 0.44, 0.84, 0.04, 0.04),
        ("rubber_tire", grade_wasteland(seamless["rw_tire"], brightness=0.78, contrast=1.16, saturation=0.70, tint=(0.96, 0.94, 0.90)), 3.8, 0.62, 0.92, 0.03, 0.03),
        ("organic_chitin", grade_wasteland(seamless["chitin"], brightness=0.80, contrast=1.16, saturation=0.80, tint=(0.98, 0.92, 0.84)), 3.6, 0.44, 0.88, 0.06, 0.06),
    ]

    for name, alb, n_str, r_min, r_max, m_base, m_var in specs:
        nrm, orm = derive_hd_normal_and_orm(
            alb, normal_strength=n_str, rough_min=r_min, rough_max=r_max, metallic_base=m_base, metallic_var=m_var
        )
        save_pbr_set(name, alb, nrm, orm)

    build_2d_ui_art()
    print(f"=== COMPLETE: 20 x 2K HD PBR sets (60 maps) + Full Road Warrior x Waterworld 2D UI Art ===")


if __name__ == "__main__":
    main()
