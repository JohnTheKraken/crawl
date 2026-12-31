"""Generate seamless tileable 512x512 PBR texture sets (Albedo, Roughness, Tangent-Space Normal Maps)
for every material family in CRAWL!

Uses NumPy multi-octave seamless periodic value/FBM noise + procedural micro-detail heightfields
converted into true tangent-space normal maps via Sobel gradient operators.
Outputs directly into public/textures/pbr/<material>_{albedo,normal,roughness}.png
"""

import math
import os
import numpy as np
from PIL import Image

OUT_DIR = "/home/antigravity/JohnTheKraken/crawl/public/textures/pbr"
os.makedirs(OUT_DIR, exist_ok=True)
SIZE = 512


def _tileable_noise(freq: int, seed: int, size: int = SIZE) -> np.ndarray:
    """Seamless periodic smooth 2D value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    grid = rng.random((freq, freq), dtype=np.float32)
    coords = np.linspace(0, freq, size, endpoint=False, dtype=np.float32)
    x0 = np.floor(coords).astype(np.int32)
    y0 = x0
    fx = coords - x0
    # Smoothstep
    ux = fx * fx * (3.0 - 2.0 * fx)
    x1 = (x0 + 1) % freq
    y1 = (y0 + 1) % freq

    g00 = grid[np.ix_(y0, x0)]
    g10 = grid[np.ix_(y0, x1)]
    g01 = grid[np.ix_(y1, x0)]
    g11 = grid[np.ix_(y1, x1)]

    nx0 = g00 * (1.0 - ux[None, :]) + g10 * ux[None, :]
    nx1 = g01 * (1.0 - ux[None, :]) + g11 * ux[None, :]
    return nx0 * (1.0 - ux[:, None]) + nx1 * ux[:, None]


def fbm(base_freq: int = 8, octaves: int = 5, seed: int = 1, persistence: float = 0.5) -> np.ndarray:
    acc = np.zeros((SIZE, SIZE), dtype=np.float32)
    amp = 1.0
    total = 0.0
    freq = base_freq
    for o in range(octaves):
        acc += _tileable_noise(min(SIZE, freq), seed + o * 37) * amp
        total += amp
        amp *= persistence
        freq *= 2
    return acc / total


def height_to_normal(h: np.ndarray, strength: float = 3.5) -> np.ndarray:
    """Convert seamless heightfield [0..1] to tangent-space RGB normal map (OpenGL +Y)."""
    # Periodic finite differences (Sobel kernel for crisp smooth normals)
    tl = np.roll(np.roll(h, 1, axis=0), 1, axis=1)
    t = np.roll(h, 1, axis=0)
    tr = np.roll(np.roll(h, 1, axis=0), -1, axis=1)
    l = np.roll(h, 1, axis=1)
    r = np.roll(h, -1, axis=1)
    bl = np.roll(np.roll(h, -1, axis=0), 1, axis=1)
    b = np.roll(h, -1, axis=0)
    br = np.roll(np.roll(h, -1, axis=0), -1, axis=1)

    dx = ((tr + 2.0 * r + br) - (tl + 2.0 * l + bl)) * strength
    dy = ((bl + 2.0 * b + br) - (tl + 2.0 * t + tr)) * strength
    dz = np.ones_like(h)

    inv_len = 1.0 / np.sqrt(dx * dx + dy * dy + dz * dz + 1e-8)
    nx = (-dx * inv_len) * 0.5 + 0.5
    ny = (dy * inv_len) * 0.5 + 0.5
    nz = (dz * inv_len) * 0.5 + 0.5
    return np.clip(np.stack([nx, ny, nz], axis=-1) * 255.0, 0, 255).astype(np.uint8)


def save_pbr_set(name: str, albedo_rgb: np.ndarray, height: np.ndarray, roughness: np.ndarray, normal_strength: float = 3.2):
    a_img = Image.fromarray(np.clip(albedo_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    n_img = Image.fromarray(height_to_normal(height, strength=normal_strength), mode="RGB")
    r_img = Image.fromarray(np.clip(roughness * 255.0, 0, 255).astype(np.uint8), mode="L")

    a_img.save(os.path.join(OUT_DIR, f"{name}_albedo.jpg"), quality=88, optimize=True)
    n_img.save(os.path.join(OUT_DIR, f"{name}_normal.png"), optimize=True)
    r_img.save(os.path.join(OUT_DIR, f"{name}_roughness.jpg"), quality=85, optimize=True)
    print(f"[PBR] {name} (albedo + normal + roughness)")


def _uv():
    lin = np.linspace(0.0, 1.0, SIZE, endpoint=False, dtype=np.float32)
    return np.meshgrid(lin, lin)  # U (x), V (y)


def build_all_pbr():
    u, v = _uv()

    # 1. METAL GUNMETAL — brushed milled steel, panel seams, bolts & micro-scratches
    n1 = fbm(8, 5, seed=11)
    brush = _tileable_noise(64, 19) * 0.4 + _tileable_noise(128, 23) * 0.6
    # Directional brushed grain
    brush_h = np.mean(np.stack([np.roll(brush, k, axis=1) for k in (-2, -1, 0, 1, 2)], axis=0), axis=0)
    seam_x = (np.abs(((u * 2.0) % 1.0) - 0.5) > 0.485).astype(np.float32)
    seam_y = (np.abs(((v * 2.0) % 1.0) - 0.5) > 0.485).astype(np.float32)
    seams = np.maximum(seam_x, seam_y)
    # Corner bolts along seams
    bx = ((u * 8.0) % 1.0) - 0.5
    by = ((v * 8.0) % 1.0) - 0.5
    boltd = np.sqrt(bx * bx + by * by)
    near_edge = (np.abs(((u * 2.0) % 1.0) - 0.5) > 0.42) | (np.abs(((v * 2.0) % 1.0) - 0.5) > 0.42)
    bolts = ((boltd < 0.14) & near_edge).astype(np.float32) * np.clip(1.0 - boltd / 0.14, 0, 1)

    h = 0.55 + brush_h * 0.14 + n1 * 0.12 - seams * 0.38 + bolts * 0.32
    base = np.stack([0.22 + n1 * 0.08, 0.24 + n1 * 0.08, 0.27 + n1 * 0.09], axis=-1)
    base *= (1.0 - seams * 0.45)[:, :, None]
    base += (bolts * 0.12)[:, :, None]
    rough = np.clip(0.36 + n1 * 0.22 + seams * 0.35 - bolts * 0.12, 0.18, 0.85)
    save_pbr_set("metal_gunmetal", base, h, rough, normal_strength=4.0)

    # 2. METAL RUST — heavy riveted desert iron hull with flaking rust patches & pitting
    n_rust = fbm(6, 5, seed=31)
    n_pit = fbm(32, 4, seed=47)
    rust_mask = np.clip((n_rust - 0.36) * 2.8, 0.0, 1.0)
    plate_seam = np.maximum((np.abs(((u * 2.0) % 1.0) - 0.5) > 0.486), (np.abs(((v * 2.0) % 1.0) - 0.5) > 0.486)).astype(np.float32)
    h = 0.62 - rust_mask * 0.22 * n_pit - plate_seam * 0.42 + bolts * 0.30
    iron_col = np.array([0.28, 0.27, 0.26], dtype=np.float32)
    rust_col = np.array([0.52, 0.24, 0.11], dtype=np.float32)
    ochre_col = np.array([0.66, 0.39, 0.18], dtype=np.float32)
    col = iron_col * (1.0 - rust_mask[:, :, None]) + rust_col * rust_mask[:, :, None]
    dust = np.clip((n_pit - 0.55) * 2.2, 0, 1)[:, :, None] * rust_mask[:, :, None]
    col = col * (1.0 - dust * 0.4) + ochre_col * (dust * 0.4)
    col *= (1.0 - plate_seam * 0.5)[:, :, None]
    rough = np.clip(0.45 + rust_mask * 0.42 + plate_seam * 0.2, 0.32, 0.96)
    save_pbr_set("metal_rust", col, h, rough, normal_strength=4.5)

    # 3. METAL CORRUGATED — crisp 3D sinusoidal sheet metal ribs + rust streak wear
    ribs = np.sin(u * math.tau * 18.0) * 0.5 + 0.5
    n_w = fbm(8, 5, seed=61)
    rust_band = np.clip((v * 0.7 + n_w * 0.6 - 0.52) * 2.6, 0, 1)
    h = ribs * 0.72 + n_w * 0.18
    base = np.stack([0.36 + ribs * 0.08, 0.37 + ribs * 0.08, 0.38 + ribs * 0.08], axis=-1)
    base = base * (1.0 - rust_band[:, :, None] * 0.75) + np.array([0.48, 0.23, 0.11]) * (rust_band[:, :, None] * 0.75)
    rough = np.clip(0.42 + rust_band * 0.44 + (1.0 - ribs) * 0.12, 0.3, 0.95)
    save_pbr_set("metal_corrugated", base, h, rough, normal_strength=5.8)

    # 4. METAL BRASS — hammered bronze/brass with subtle peen dimples & warm patina
    dimple = fbm(24, 4, seed=71)
    fine = fbm(64, 3, seed=79)
    h = 0.5 + dimple * 0.35 + fine * 0.12
    patina = np.clip((dimple - 0.58) * 2.5, 0, 1)[:, :, None]
    col = np.array([0.78, 0.57, 0.21]) * (0.88 + dimple[:, :, None] * 0.24)
    col = col * (1.0 - patina * 0.35) + np.array([0.38, 0.28, 0.14]) * (patina * 0.35)
    rough = np.clip(0.24 + dimple * 0.28 + fine * 0.08, 0.15, 0.65)
    save_pbr_set("metal_brass", col, h, rough, normal_strength=2.6)

    # 5. METAL HAZARD — chipped diagonal yellow & black industrial stripes with grime
    stripe = (((u + v) * 6.0) % 1.0 < 0.5).astype(np.float32)
    chip = fbm(16, 5, seed=91)
    scratch = np.clip((chip - 0.66) * 4.5, 0, 1)
    h = 0.65 - scratch * 0.32 + stripe * 0.05
    yel = np.array([0.86, 0.60, 0.10])
    blk = np.array([0.10, 0.105, 0.11])
    raw_metal = np.array([0.38, 0.39, 0.40])
    col = blk * (1.0 - stripe[:, :, None]) + yel * stripe[:, :, None]
    col = col * (1.0 - scratch[:, :, None] * 0.7) + raw_metal * (scratch[:, :, None] * 0.7)
    col *= (0.84 + chip[:, :, None] * 0.22)
    rough = np.clip(0.48 + chip * 0.32 - scratch * 0.22, 0.25, 0.90)
    save_pbr_set("metal_hazard", col, h, rough, normal_strength=3.6)

    # 6. METAL DECK — riveted industrial diamond-plate steel deck tiles
    du = (u * 12.0) % 1.0 - 0.5
    dv = (v * 12.0) % 1.0 - 0.5
    d1 = np.exp(-((du * 2.2) ** 2 + (dv * 7.0) ** 2) * 8.0)
    d2 = np.exp(-((dv * 2.2) ** 2 + (du * 7.0) ** 2) * 8.0)
    checker = ((np.floor(u * 12.0) + np.floor(v * 12.0)) % 2 == 0).astype(np.float32)
    diamond = d1 * checker + d2 * (1.0 - checker)
    border = ((u < 0.04) | (u > 0.96) | (v < 0.04) | (v > 0.96)).astype(np.float32)
    n_d = fbm(8, 5, seed=103)
    h = 0.5 + diamond * 0.38 - border * 0.42 + n_d * 0.10
    col = np.stack([0.27 + n_d * 0.09, 0.29 + n_d * 0.09, 0.31 + n_d * 0.09], axis=-1)
    # Sand dust in grooves & subtle yellow tile hairline
    dust_m = np.clip((n_d - 0.52) * 2.2, 0, 1)[:, :, None]
    col = col * (1.0 - dust_m * 0.35) + np.array([0.68, 0.47, 0.26]) * (dust_m * 0.35)
    col *= (1.0 - border * 0.48)[:, :, None]
    col += (diamond * 0.06)[:, :, None]
    rough = np.clip(0.50 + dust_m[:, :, 0] * 0.36 - diamond * 0.14, 0.28, 0.92)
    save_pbr_set("metal_deck", col, h, rough, normal_strength=5.2)

    # 7. METAL TREAD — caterpillar tank grouser cleats with desert sand in grooves
    cleat = ((v * 8.0) % 1.0)
    bar = ((cleat > 0.15) & (cleat < 0.78)).astype(np.float32)
    rib = ((cleat > 0.32) & (cleat < 0.55) & (np.abs(u - 0.5) > 0.06)).astype(np.float32)
    n_t = fbm(16, 4, seed=117)
    h = 0.20 + bar * 0.45 + rib * 0.28 + n_t * 0.08
    steel_c = np.array([0.20, 0.21, 0.23])
    hi_c = np.array([0.36, 0.38, 0.40])
    sand_c = np.array([0.64, 0.44, 0.24])
    col = sand_c * (1.0 - bar[:, :, None]) + steel_c * bar[:, :, None]
    col = col * (1.0 - rib[:, :, None] * 0.6) + hi_c * (rib[:, :, None] * 0.6)
    rough = np.clip(0.88 - bar * 0.24 - rib * 0.16 + n_t * 0.1, 0.35, 0.96)
    save_pbr_set("metal_tread", col, h, rough, normal_strength=6.2)

    # 8. WOOD DESERT — weathered desert timber planks with wood grain & seams
    plank_id = np.floor(v * 6.0)
    plank_seam = (((v * 6.0) % 1.0) < 0.045).astype(np.float32)
    grain_n = fbm(8, 5, seed=131)
    grain_u = np.sin((v * 42.0 + grain_n * 6.5) * math.tau) * 0.5 + 0.5
    plank_var = ((np.sin(plank_id * 19.3) * 0.5 + 0.5) * 0.16 - 0.08)
    h = 0.55 + grain_u * 0.22 + grain_n * 0.15 - plank_seam * 0.48
    col = np.stack([
        0.46 + plank_var + grain_u * 0.10 - grain_n * 0.08,
        0.29 + plank_var * 0.7 + grain_u * 0.07 - grain_n * 0.06,
        0.16 + plank_var * 0.4 + grain_u * 0.04 - grain_n * 0.04,
    ], axis=-1)
    col *= (1.0 - plank_seam * 0.62)[:, :, None]
    rough = np.clip(0.76 + (1.0 - grain_u) * 0.16 + plank_seam * 0.15, 0.60, 0.98)
    save_pbr_set("wood_desert", col, h, rough, normal_strength=4.2)

    # 9. FABRIC CANVAS — heavy woven desert tarp / tactical rucksack weave
    warp = np.sin(u * math.tau * 64.0) * 0.5 + 0.5
    weft = np.sin(v * math.tau * 64.0) * 0.5 + 0.5
    weave = warp * 0.5 + weft * 0.5
    folds = fbm(6, 4, seed=149)
    h = 0.45 + weave * 0.26 + folds * 0.28
    col = np.stack([0.78 + folds * 0.10, 0.69 + folds * 0.09, 0.52 + folds * 0.07], axis=-1)
    col *= (0.90 + weave[:, :, None] * 0.14)
    rough = np.clip(0.84 + (1.0 - weave) * 0.12, 0.75, 0.98)
    save_pbr_set("fabric_canvas", col, h, rough, normal_strength=3.4)

    # 10. LEATHER WORN — pebbled saddle leather with creases
    peb = fbm(48, 4, seed=163)
    crease = fbm(10, 4, seed=173)
    h = 0.5 + peb * 0.34 + crease * 0.24
    col = np.stack([0.30 + crease * 0.12, 0.17 + crease * 0.08, 0.09 + crease * 0.05], axis=-1)
    col *= (0.86 + peb[:, :, None] * 0.24)
    rough = np.clip(0.58 + (1.0 - peb) * 0.26, 0.42, 0.92)
    save_pbr_set("leather_worn", col, h, rough, normal_strength=3.8)

    # 11. ROCK SANDSTONE — wind-carved horizontal red-rock desert strata & cracks
    n_rock = fbm(8, 5, seed=191)
    strata = np.sin((v * 14.0 + n_rock * 1.8) * math.tau) * 0.5 + 0.5
    cracks = np.abs(fbm(16, 4, seed=199) - 0.5)
    crack_mask = np.clip(1.0 - cracks * 14.0, 0.0, 1.0)
    grit = fbm(64, 3, seed=211)
    h = 0.5 + strata * 0.32 + n_rock * 0.22 + grit * 0.10 - crack_mask * 0.35
    col = np.stack([
        0.54 + strata * 0.14 - crack_mask * 0.20,
        0.29 + strata * 0.10 - crack_mask * 0.12,
        0.16 + strata * 0.06 - crack_mask * 0.08,
    ], axis=-1)
    rough = np.clip(0.84 + grit * 0.14, 0.76, 0.99)
    save_pbr_set("rock_sandstone", col, h, rough, normal_strength=5.6)

    # 12. SAND DUNES — wind-rippled Sahara sand with sharp crests & micro-quartz grain
    n_warp = fbm(6, 4, seed=223)
    ripple_phase = (v * 20.0 + n_warp * 2.2) * math.tau
    # Asymmetric wind ripple waveform
    ripple = (np.sin(ripple_phase) + 0.32 * np.sin(2.0 * ripple_phase + 0.6)) * 0.38 + 0.5
    micro = _tileable_noise(256, 229)
    h = ripple * 0.78 + micro * 0.14 + n_warp * 0.08
    col = np.stack([
        0.82 + ripple * 0.09 + (micro - 0.5) * 0.06,
        0.64 + ripple * 0.08 + (micro - 0.5) * 0.05,
        0.41 + ripple * 0.06 + (micro - 0.5) * 0.04,
    ], axis=-1)
    rough = np.clip(0.84 - micro * 0.16 + (1.0 - ripple) * 0.12, 0.65, 0.98)
    save_pbr_set("sand_dunes", col, h, rough, normal_strength=4.6)

    # 13. ORGANIC CHITIN — overlapping desert arthropod/wurm carapace plates & scales
    su = (u * 10.0 + (np.floor(v * 10.0) % 2) * 0.5) % 1.0 - 0.5
    sv = (v * 10.0) % 1.0 - 0.5
    scale_d = np.sqrt(su * su * 1.4 + sv * sv)
    scale_h = np.clip(1.0 - scale_d * 2.0, 0.0, 1.0) ** 0.65
    n_ch = fbm(16, 4, seed=241)
    h = 0.25 + scale_h * 0.60 + n_ch * 0.12
    col = np.stack([
        0.26 + scale_h * 0.16 + n_ch * 0.06,
        0.15 + scale_h * 0.10 + n_ch * 0.04,
        0.09 + scale_h * 0.06 + n_ch * 0.02,
    ], axis=-1)
    rough = np.clip(0.32 + (1.0 - scale_h) * 0.42, 0.22, 0.85)
    save_pbr_set("organic_chitin", col, h, rough, normal_strength=5.0)

    # 14. SOLAR CELLS — monocrystalline silicon wafer grid + silver busbars
    cu = (u * 8.0) % 1.0
    cv = (v * 8.0) % 1.0
    cell_gap = ((cu < 0.04) | (cu > 0.96) | (cv < 0.04) | (cv > 0.96)).astype(np.float32)
    fine_bus = (((u * 64.0) % 1.0) < 0.08).astype(np.float32) * (1.0 - cell_gap)
    n_s = fbm(16, 3, seed=257)
    h = 0.65 - cell_gap * 0.45 + fine_bus * 0.08
    col = np.stack([0.06 + n_s * 0.03, 0.15 + n_s * 0.05, 0.36 + n_s * 0.08], axis=-1)
    col = col * (1.0 - fine_bus[:, :, None] * 0.55) + np.array([0.75, 0.82, 0.88]) * (fine_bus[:, :, None] * 0.55)
    col = col * (1.0 - cell_gap[:, :, None] * 0.7) + np.array([0.55, 0.60, 0.66]) * (cell_gap[:, :, None] * 0.7)
    rough = np.clip(0.14 + cell_gap * 0.32 + fine_bus * 0.15, 0.10, 0.65)
    save_pbr_set("solar_cells", col, h, rough, normal_strength=3.2)

    # 15. ADOBE STONE — weathered desert fortress masonry & mudbrick plaster
    row_id = np.floor(v * 10.0)
    bu = (u * 5.0 + (row_id % 2) * 0.5) % 1.0
    bv = (v * 10.0) % 1.0
    mortar = ((bu < 0.05) | (bv < 0.08)).astype(np.float32)
    n_a = fbm(12, 5, seed=271)
    h = 0.62 - mortar * 0.36 + n_a * 0.22
    col = np.stack([0.74 + n_a * 0.12, 0.54 + n_a * 0.10, 0.34 + n_a * 0.08], axis=-1)
    col *= (1.0 - mortar * 0.28)[:, :, None]
    rough = np.clip(0.84 + n_a * 0.14, 0.75, 0.98)
    save_pbr_set("adobe_stone", col, h, rough, normal_strength=4.8)

    # 16. RUBBER TIRE — deep off-road chevron lug tread
    chev = ((v * 10.0 + np.abs(u - 0.5) * 3.5) % 1.0 < 0.48).astype(np.float32)
    n_r = fbm(32, 3, seed=283)
    h = 0.25 + chev * 0.62 + n_r * 0.10
    col = np.stack([0.08 + chev * 0.03 + n_r * 0.03] * 3, axis=-1)
    # Dust packed in tire tread valleys
    col = col * (0.35 + chev[:, :, None] * 0.65) + np.array([0.42, 0.30, 0.18]) * ((1.0 - chev[:, :, None]) * 0.42)
    rough = np.clip(0.88 + n_r * 0.10, 0.78, 0.98)
    save_pbr_set("rubber_tire", col, h, rough, normal_strength=6.0)

    print("=== ALL 16 PBR MATERIAL SETS (48 MAPS) GENERATED ===")


if __name__ == "__main__":
    build_all_pbr()
