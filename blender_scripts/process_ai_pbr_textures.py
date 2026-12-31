#!/usr/bin/env python3
"""Process finalized AI-generated Dune x S.T.A.L.K.E.R. textures into seamless 1024x1024
Godot 4 PBR material sets (Albedo JPG + OpenGL Tangent Normal PNG + Packed ORM PNG).

Run with: /usr/bin/python3 blender_scripts/process_ai_pbr_textures.py
"""

import glob
import math
import os
import shutil
import numpy as np
from PIL import Image, ImageFilter

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PBR_DIR = os.path.join(REPO_ROOT, "assets", "textures", "pbr")
UI_DIR = os.path.join(REPO_ROOT, "assets", "ui")
ARTIFACT_DIR = (
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "a5059039-a9dd-47e8-81a2-d864fdd6cdd0"
)
LAUNCHER_ART_DIR = "/home/antigravity/JohnTheKraken/kraken-launcher/public/art"
SIZE = 1024

os.makedirs(PBR_DIR, exist_ok=True)
os.makedirs(UI_DIR, exist_ok=True)


def find_artifact(prefix: str) -> str:
    matches = sorted(glob.glob(os.path.join(ARTIFACT_DIR, f"{prefix}_*.jpg")))
    if not matches:
        raise FileNotFoundError(f"Missing AI texture matching {prefix}_*.jpg in {ARTIFACT_DIR}")
    return matches[-1]


def load_rgb_float(path: str) -> np.ndarray:
    img = Image.open(path).convert("RGB").resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    return np.asarray(img, dtype=np.float32) / 255.0


def box_blur_periodic(arr: np.ndarray, radius: int) -> np.ndarray:
    """Fast periodic Gaussian-like blur via FFT so low-frequency leveling wraps seamlessly."""
    if radius <= 0:
        return arr
    h, w = arr.shape[:2]
    fy = np.fft.fftfreq(h)
    fx = np.fft.fftfreq(w)
    fx2, fy2 = np.meshgrid(fx * fx, fy * fy)
    sigma = float(radius) / float(SIZE)
    kernel = np.exp(-2.0 * (math.pi ** 2) * (sigma ** 2) * (fx2 + fy2) * (SIZE * SIZE))
    if arr.ndim == 2:
        return np.real(np.fft.ifft2(np.fft.fft2(arr) * kernel)).astype(np.float32)
    out = np.empty_like(arr)
    for c in range(arr.shape[2]):
        out[:, :, c] = np.real(np.fft.ifft2(np.fft.fft2(arr[:, :, c]) * kernel)).astype(np.float32)
    return out


def make_seamless_and_level(rgb: np.ndarray, level_strength: float = 0.55, border_px: int = 44) -> np.ndarray:
    """Remove macro illumination gradients (prevents tiling checkerboards) and smoothly
    heal wrap boundaries across both axes without ghosting interior detail."""
    # 1. Macro illumination leveling (preserves local detail, removes uneven AI vignetting)
    low = box_blur_periodic(rgb, radius=110)
    mean_col = np.mean(rgb, axis=(0, 1), keepdims=True)
    leveled = rgb + (mean_col - low) * level_strength
    leveled = np.clip(leveled, 0.0, 1.0)

    # 2. Periodic cosine feather along a narrow strip at edges (rolled half-tile)
    if border_px > 0:
        rolled = np.roll(np.roll(leveled, SIZE // 2, axis=0), SIZE // 2, axis=1)
        idx = np.arange(SIZE, dtype=np.float32)
        dx = np.minimum(idx, SIZE - 1 - idx)
        dy = dx
        wx = np.clip(dx / float(border_px), 0.0, 1.0)
        wy = np.clip(dy / float(border_px), 0.0, 1.0)
        # Smoothstep weight: 0 at outer edge, 1 inside
        wx = wx * wx * (3.0 - 2.0 * wx)
        wy = wy * wy * (3.0 - 2.0 * wy)
        w = np.minimum(wx[None, :], wy[:, None])[:, :, None]
        # Blend only right on the wrap seam (edges get 50% cross-blend with center)
        blend = 0.5 + 0.5 * w
        out = leveled * blend + rolled * (1.0 - blend)
        return np.clip(out, 0.0, 1.0)
    return leveled


def grade_dune_stalker(
    rgb: np.ndarray,
    brightness: float = 0.88,
    contrast: float = 1.08,
    saturation: float = 0.82,
    tint: tuple[float, float, float] = (1.0, 0.98, 0.94),
    gamma: float = 1.06,
) -> np.ndarray:
    """Cohesive Dune (book) x S.T.A.L.K.E.R. color grading: dark, weathered, desaturated realism."""
    out = np.power(np.clip(rgb, 1e-5, 1.0), gamma)
    luma = (0.299 * out[:, :, 0] + 0.587 * out[:, :, 1] + 0.114 * out[:, :, 2])[:, :, None]
    out = luma + (out - luma) * saturation
    mid = np.mean(out, axis=(0, 1), keepdims=True)
    out = (out - mid) * contrast + mid
    out = out * brightness * np.array(tint, dtype=np.float32)[None, None, :]
    return np.clip(out, 0.0, 1.0)


def derive_normal_and_orm(
    rgb: np.ndarray,
    normal_strength: float = 2.6,
    rough_min: float = 0.45,
    rough_max: float = 0.92,
    metallic_base: float = 0.0,
    metallic_var: float = 0.0,
    invert_height: bool = False,
) -> tuple[np.ndarray, np.ndarray]:
    """Derive crisp multi-scale OpenGL tangent-space Normal map and packed ORM (R=AO, G=Rough, B=Metal)."""
    luma = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]).astype(np.float32)
    if invert_height:
        luma = 1.0 - luma

    # Multi-scale heightfield: fine detail + medium form + subtle macro relief
    h_fine = luma
    h_med = box_blur_periodic(luma, radius=3)
    h_broad = box_blur_periodic(luma, radius=10)
    height = 0.45 * h_fine + 0.35 * h_med + 0.20 * h_broad

    # Periodic Sobel derivatives (seamless normal wrap!)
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
    gx = (gx_f * 0.48 + gx_m * 0.34 + gx_b * 0.18) * normal_strength
    gy = (gy_f * 0.48 + gy_m * 0.34 + gy_b * 0.18) * normal_strength

    # OpenGL tangent space (+X right, +Y up => flip gy for image-space Y-down)
    nx = -gx
    ny = gy
    nz = np.ones_like(nx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    normal = np.stack([nx * inv_len * 0.5 + 0.5, ny * inv_len * 0.5 + 0.5, nz * inv_len * 0.5 + 0.5], axis=-1)
    normal = np.clip(normal, 0.0, 1.0)

    # Cavity AO: dark crevices relative to local neighborhood
    local_avg = box_blur_periodic(height, radius=16)
    cavity = np.clip(0.86 + (height - local_avg) * 1.8, 0.35, 1.0)
    ao = np.clip(cavity * (0.72 + 0.28 * np.clip(luma * 1.4, 0.0, 1.0)), 0.30, 1.0)

    # Roughness: higher in crevices/dust, lower on raised worn surfaces
    norm_h = (height - np.percentile(height, 5)) / max(1e-4, np.percentile(height, 95) - np.percentile(height, 5))
    norm_h = np.clip(norm_h, 0.0, 1.0)
    rough = rough_max - norm_h * (rough_max - rough_min)
    # Also boost roughness wherever rust/warm-ochre dust sits on metallic textures
    if metallic_base > 0.25:
        warmth = np.clip((rgb[:, :, 0] - rgb[:, :, 2]) * 2.4, 0.0, 1.0)
        rough = np.clip(rough + warmth * 0.28, 0.20, 0.96)
        metal = np.clip(metallic_base + (norm_h - 0.5) * metallic_var - warmth * 0.72, 0.0, 0.96)
    else:
        metal = np.clip(np.full_like(rough, metallic_base) + (norm_h - 0.5) * metallic_var, 0.0, 1.0)

    orm = np.stack([ao, np.clip(rough, 0.08, 0.98), metal], axis=-1)
    return normal, orm


def save_pbr_set(name: str, albedo: np.ndarray, normal: np.ndarray, orm: np.ndarray) -> None:
    a_img = Image.fromarray((np.clip(albedo, 0, 1) * 255.0).astype(np.uint8), mode="RGB")
    n_img = Image.fromarray((np.clip(normal, 0, 1) * 255.0).astype(np.uint8), mode="RGB")
    o_img = Image.fromarray((np.clip(orm, 0, 1) * 255.0).astype(np.uint8), mode="RGB")

    a_img.save(os.path.join(PBR_DIR, f"{name}_albedo.jpg"), quality=92, optimize=True)
    n_img.save(os.path.join(PBR_DIR, f"{name}_normal.png"), optimize=True)
    o_img.save(os.path.join(PBR_DIR, f"{name}_orm.png"), optimize=True)
    print(f"  [PBR] Saved {name} (1024x1024 AI Albedo + Normal + ORM)")


def make_hazard_over_steel(steel_rgb: np.ndarray) -> np.ndarray:
    """Paint chipped, soot-grimed S.T.A.L.K.E.R. hazard chevrons onto AI steel substrate."""
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    stripe = (((x + y) // 64) % 2).astype(np.float32)
    luma = 0.299 * steel_rgb[:, :, 0] + 0.587 * steel_rgb[:, :, 1] + 0.114 * steel_rgb[:, :, 2]
    # Chip away paint on high wear / deep dark pits
    chip_mask = np.clip((luma - 0.14) * 3.2, 0.0, 1.0)
    chip_mask = np.clip(chip_mask * (1.0 - np.clip((luma - 0.55) * 2.5, 0.0, 0.7)), 0.18, 0.90)

    yellow_paint = np.array([0.62, 0.44, 0.10], dtype=np.float32)[None, None, :]
    black_paint = np.array([0.07, 0.07, 0.065], dtype=np.float32)[None, None, :]
    paint = yellow_paint * stripe[:, :, None] + black_paint * (1.0 - stripe[:, :, None])
    # Modulate paint by substrate grime
    paint = paint * (0.65 + 0.65 * luma[:, :, None])
    out = steel_rgb * (1.0 - chip_mask[:, :, None]) + paint * chip_mask[:, :, None]
    return np.clip(out, 0.0, 1.0)


def make_solar_over_gunmetal(gunmetal_rgb: np.ndarray, sand_rgb: np.ndarray) -> np.ndarray:
    """Build dark Arrakis dust-filmed obsidian-blue photovoltaic cells with tarnished brass busbars."""
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    # 8x8 photovoltaic cell grid
    cell_x = x % 128
    cell_y = y % 128
    frame = ((cell_x < 5) | (cell_x > 122) | (cell_y < 5) | (cell_y > 122)).astype(np.float32)
    busbar = ((cell_x == 32) | (cell_x == 64) | (cell_x == 96) | (cell_y == 64)).astype(np.float32)
    micro_line = ((cell_y % 16) == 0).astype(np.float32) * 0.35

    luma = 0.299 * gunmetal_rgb[:, :, 0] + 0.587 * gunmetal_rgb[:, :, 1] + 0.114 * gunmetal_rgb[:, :, 2]
    silicon = np.stack([0.04 + 0.05 * luma, 0.07 + 0.09 * luma, 0.13 + 0.14 * luma], axis=-1)
    brass_bar = np.array([0.36, 0.30, 0.18], dtype=np.float32)[None, None, :]
    frame_col = gunmetal_rgb * 0.72

    out = silicon * (1.0 - micro_line[:, :, None]) + (silicon * 1.35) * micro_line[:, :, None]
    out = out * (1.0 - busbar[:, :, None]) + brass_bar * busbar[:, :, None]
    out = out * (1.0 - frame[:, :, None]) + frame_col * frame[:, :, None]

    # Gritty desert dust settled in cell seams and corners
    dust_mask = np.clip(box_blur_periodic(frame, radius=10) * 1.45 + (1.0 - luma) * 0.18, 0.0, 0.52)
    out = out * (1.0 - dust_mask[:, :, None]) + (sand_rgb * 0.72) * dust_mask[:, :, None]
    return np.clip(out, 0.0, 1.0)


def make_cracked_salt_from_sand(sand_rgb: np.ndarray, stone_rgb: np.ndarray) -> np.ndarray:
    """Derive bleak desaturated Arrakis cracked alkali playa crust from AI sand + AI stone cracks."""
    # Extract crack/mortar high-contrast network from adobe stone
    s_luma = 0.299 * stone_rgb[:, :, 0] + 0.587 * stone_rgb[:, :, 1] + 0.114 * stone_rgb[:, :, 2]
    cracks = np.clip((0.42 - s_luma) * 3.0, 0.0, 1.0)
    playa = grade_dune_stalker(sand_rgb, brightness=0.92, contrast=1.10, saturation=0.45, tint=(0.96, 0.94, 0.88))
    # Dark dusty fissures
    crack_col = np.array([0.16, 0.13, 0.10], dtype=np.float32)[None, None, :]
    out = playa * (1.0 - cracks[:, :, None] * 0.65) + crack_col * (cracks[:, :, None] * 0.65)
    return np.clip(out, 0.0, 1.0)


def main() -> None:
    print("=== Processing Finalized AI Dune x S.T.A.L.K.E.R. PBR Texture Suite ===")

    # Load all 13 AI-generated textures
    src = {
        "sand_dunes": load_rgb_float(find_artifact("ai_sand_dunes")),
        "rock_sandstone": load_rgb_float(find_artifact("ai_rock_sandstone")),
        "metal_deck": load_rgb_float(find_artifact("ai_metal_deck")),
        "metal_rust_raw": load_rgb_float(find_artifact("ai_metal_rust")),
        "metal_tread": load_rgb_float(find_artifact("ai_metal_tread")),
        "adobe_stone": load_rgb_float(find_artifact("ai_adobe_stone")),
        "concrete_bunker": load_rgb_float(find_artifact("ai_concrete_bunker")),
        "metal_corrugated": load_rgb_float(find_artifact("ai_metal_corrugated")),
        "fabric_canvas": load_rgb_float(find_artifact("ai_fabric_canvas")),
        "organic_chitin": load_rgb_float(find_artifact("ai_organic_chitin")),
        "metal_gunmetal": load_rgb_float(find_artifact("ai_metal_gunmetal")),
        "wood_desert": load_rgb_float(find_artifact("ai_wood_desert")),
        "metal_brass": load_rgb_float(find_artifact("ai_metal_brass")),
    }

    # Seamless pass on all 13 source AI textures
    seamless = {}
    for k, img in src.items():
        # Strong leveling on terrain textures, lighter on structured metallic panels
        lvl = 0.72 if k in ("sand_dunes", "rock_sandstone", "metal_gunmetal") else 0.45
        bpx = 52 if k in ("sand_dunes", "rock_sandstone", "metal_gunmetal") else 32
        seamless[k] = make_seamless_and_level(img, level_strength=lvl, border_px=bpx)

    # 1. Direct AI PBR sets (13 sets) + 7 cohesive Dune x S.T.A.L.K.E.R. derived sets = 20 total!
    specs = [
        # (set_name, albedo_rgb, normal_str, r_min, r_max, metal_base, metal_var)
        (
            "sand_dunes",
            grade_dune_stalker(seamless["sand_dunes"], brightness=0.80, contrast=1.12, saturation=0.74, tint=(1.00, 0.92, 0.80), gamma=1.08),
            2.4, 0.76, 0.96, 0.0, 0.0,
        ),
        (
            "sand_cracked_salt",
            make_cracked_salt_from_sand(seamless["sand_dunes"], seamless["adobe_stone"]),
            2.8, 0.68, 0.94, 0.0, 0.0,
        ),
        (
            "rock_sandstone",
            grade_dune_stalker(seamless["rock_sandstone"], brightness=0.78, contrast=1.15, saturation=0.72, tint=(0.98, 0.90, 0.82), gamma=1.10),
            3.4, 0.74, 0.96, 0.0, 0.0,
        ),
        (
            "rock_basalt",
            grade_dune_stalker(seamless["rock_sandstone"], brightness=0.46, contrast=1.24, saturation=0.35, tint=(0.86, 0.88, 0.92), gamma=1.18),
            3.6, 0.68, 0.94, 0.04, 0.04,
        ),
        (
            "adobe_stone",
            grade_dune_stalker(seamless["adobe_stone"], brightness=0.76, contrast=1.12, saturation=0.72, tint=(0.98, 0.92, 0.84), gamma=1.08),
            3.1, 0.78, 0.96, 0.0, 0.0,
        ),
        (
            "concrete_bunker",
            grade_dune_stalker(seamless["concrete_bunker"], brightness=0.74, contrast=1.14, saturation=0.68, tint=(0.94, 0.93, 0.89), gamma=1.10),
            2.9, 0.76, 0.96, 0.02, 0.04,
        ),
        (
            "metal_deck",
            grade_dune_stalker(seamless["metal_deck"], brightness=0.82, contrast=1.14, saturation=0.75, tint=(0.95, 0.95, 0.94), gamma=1.05),
            3.0, 0.34, 0.78, 0.78, 0.20,
        ),
        (
            "metal_painted_hull",
            grade_dune_stalker(seamless["metal_rust_raw"], brightness=0.84, contrast=1.12, saturation=0.80, tint=(0.96, 0.94, 0.88), gamma=1.06),
            2.8, 0.42, 0.86, 0.62, 0.24,
        ),
        (
            "metal_rust",
            grade_dune_stalker(seamless["metal_rust_raw"], brightness=0.66, contrast=1.20, saturation=0.95, tint=(1.08, 0.74, 0.56), gamma=1.12),
            3.2, 0.56, 0.94, 0.42, 0.25,
        ),
        (
            "metal_corrugated",
            grade_dune_stalker(seamless["metal_corrugated"], brightness=0.84, contrast=1.12, saturation=0.78, tint=(0.95, 0.93, 0.90), gamma=1.05),
            3.5, 0.40, 0.86, 0.74, 0.22,
        ),
        (
            "metal_tread",
            grade_dune_stalker(seamless["metal_tread"], brightness=0.86, contrast=1.15, saturation=0.76, tint=(0.96, 0.94, 0.90), gamma=1.04),
            3.6, 0.38, 0.84, 0.80, 0.18,
        ),
        (
            "metal_gunmetal",
            grade_dune_stalker(seamless["metal_gunmetal"], brightness=0.82, contrast=1.14, saturation=0.72, tint=(0.92, 0.95, 0.98), gamma=1.04),
            2.2, 0.26, 0.66, 0.88, 0.14,
        ),
        (
            "metal_brass",
            grade_dune_stalker(seamless["metal_brass"], brightness=0.86, contrast=1.14, saturation=0.82, tint=(1.02, 0.95, 0.82), gamma=1.06),
            2.7, 0.28, 0.74, 0.84, 0.18,
        ),
        (
            "metal_hazard",
            make_hazard_over_steel(grade_dune_stalker(seamless["metal_deck"], brightness=0.78, contrast=1.10, saturation=0.70)),
            2.6, 0.42, 0.84, 0.48, 0.22,
        ),
        (
            "solar_cells",
            make_solar_over_gunmetal(seamless["metal_gunmetal"], seamless["sand_dunes"]),
            2.2, 0.16, 0.56, 0.32, 0.20,
        ),
        (
            "wood_desert",
            grade_dune_stalker(seamless["wood_desert"], brightness=0.76, contrast=1.14, saturation=0.74, tint=(0.96, 0.91, 0.84), gamma=1.08),
            3.2, 0.74, 0.96, 0.0, 0.0,
        ),
        (
            "fabric_canvas",
            grade_dune_stalker(seamless["fabric_canvas"], brightness=0.78, contrast=1.12, saturation=0.76, tint=(0.95, 0.94, 0.86), gamma=1.08),
            2.8, 0.80, 0.97, 0.0, 0.0,
        ),
        (
            "leather_worn",
            grade_dune_stalker(seamless["fabric_canvas"], brightness=0.52, contrast=1.22, saturation=0.85, tint=(1.02, 0.74, 0.54), gamma=1.15),
            2.6, 0.48, 0.84, 0.02, 0.02,
        ),
        (
            "rubber_tire",
            grade_dune_stalker(seamless["metal_tread"], brightness=0.38, contrast=1.20, saturation=0.25, tint=(0.92, 0.92, 0.94), gamma=1.18),
            3.2, 0.62, 0.92, 0.02, 0.02,
        ),
        (
            "organic_chitin",
            grade_dune_stalker(seamless["organic_chitin"], brightness=0.80, contrast=1.16, saturation=0.80, tint=(0.98, 0.92, 0.84), gamma=1.08),
            3.5, 0.44, 0.88, 0.06, 0.06,
        ),
    ]

    for name, alb, n_str, r_min, r_max, m_base, m_var in specs:
        nrm, orm = derive_normal_and_orm(
            alb,
            normal_strength=n_str,
            rough_min=r_min,
            rough_max=r_max,
            metallic_base=m_base,
            metallic_var=m_var,
        )
        save_pbr_set(name, alb, nrm, orm)

    # Install AI Hero Title Key Art into Crawl & Kraken Launcher!
    keyart_src = find_artifact("ai_title_keyart")
    keyart_img = Image.open(keyart_src).convert("RGB")

    # 1. Crawl Godot Title Screen Key Art (1920x1080)
    ui_keyart_path = os.path.join(UI_DIR, "title_keyart.jpg")
    keyart_img.resize((1920, 1080), Image.Resampling.LANCZOS).save(ui_keyart_path, quality=92, optimize=True)
    print(f"  [KEYART] Saved Godot title art -> {ui_keyart_path}")

    # 2. Crawl root cover art (crawl.jpg, 1280x720)
    crawl_jpg = os.path.join(REPO_ROOT, "crawl.jpg")
    keyart_img.resize((1280, 720), Image.Resampling.LANCZOS).save(crawl_jpg, quality=92, optimize=True)
    print(f"  [KEYART] Saved Crawl cover art -> {crawl_jpg}")

    # 3. Kraken Launcher hero & vertical-friendly cover crop
    if os.path.isdir(LAUNCHER_ART_DIR):
        hero_dst = os.path.join(LAUNCHER_ART_DIR, "crawl-hero.jpg")
        keyart_img.resize((1600, 900), Image.Resampling.LANCZOS).save(hero_dst, quality=92, optimize=True)
        # Center-crop a cinematic 3:4 / 4:5 cover or 16:9 depending on existing dimensions
        cover_dst = os.path.join(LAUNCHER_ART_DIR, "crawl-cover.jpg")
        if os.path.exists(cover_dst):
            with Image.open(cover_dst) as existing_cov:
                cw, ch = existing_cov.size
        else:
            cw, ch = 800, 1000
        # Aspect-preserving center crop
        iw, ih = keyart_img.size
        target_ratio = cw / float(ch)
        cur_ratio = iw / float(ih)
        if cur_ratio > target_ratio:
            new_w = int(ih * target_ratio)
            left = (iw - new_w) // 2
            cropped = keyart_img.crop((left, 0, left + new_w, ih))
        else:
            new_h = int(iw / target_ratio)
            top = (ih - new_h) // 2
            cropped = keyart_img.crop((0, top, iw, top + new_h))
        cropped.resize((cw, ch), Image.Resampling.LANCZOS).save(cover_dst, quality=92, optimize=True)
        print(f"  [KEYART] Updated Kraken Launcher art -> {hero_dst} & {cover_dst} ({cw}x{ch})")

    print(f"=== COMPLETE: {len(specs)} AI PBR sets ({len(specs)*3} maps) + Hero Key Art ===")


if __name__ == "__main__":
    main()
