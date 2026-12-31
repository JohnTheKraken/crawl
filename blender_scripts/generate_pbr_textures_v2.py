"""Generate 20 seamless 1024x1024 PBR texture sets for CRAWL (Godot 4.8 Forward+).

Each material family outputs 3 physically-based maps into assets/textures/pbr/:
  - <name>_albedo.jpg : Rich multi-octave weathered sRGB color (Q92)
  - <name>_normal.png : Crisp OpenGL (+Y) tangent-space normal map
  - <name>_orm.png    : Packed ORM texture (R = Ambient Occlusion, G = Roughness, B = Metallic)

Packed ORM matches Godot 4 StandardMaterial3D's native ao/roughness/metallic channel layout
so every surface gets per-pixel cavity AO, micro-roughness, and bare-metal edge wear.
"""

import math
import os
import numpy as np
from PIL import Image

OUT_DIR = "/home/antigravity/JohnTheKraken/crawl/assets/textures/pbr"
os.makedirs(OUT_DIR, exist_ok=True)
SIZE = 1024


def _tileable_noise(freq: int, seed: int, size: int = SIZE) -> np.ndarray:
    """Seamless periodic bicubic/smoothstep 2D value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    grid = rng.random((freq, freq), dtype=np.float32)
    coords = np.linspace(0, freq, size, endpoint=False, dtype=np.float32)
    x0 = np.floor(coords).astype(np.int32)
    fx = coords - x0
    # Quintic smoothstep for cleaner normal derivatives
    ux = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
    x1 = (x0 + 1) % freq

    g00 = grid[np.ix_(x0, x0)]
    g10 = grid[np.ix_(x0, x1)]
    g01 = grid[np.ix_(x1, x0)]
    g11 = grid[np.ix_(x1, x1)]

    nx0 = g00 * (1.0 - ux[None, :]) + g10 * ux[None, :]
    nx1 = g01 * (1.0 - ux[None, :]) + g11 * ux[None, :]
    return nx0 * (1.0 - ux[:, None]) + nx1 * ux[:, None]


def fbm(base_freq: int = 8, octaves: int = 6, seed: int = 1, persistence: float = 0.5) -> np.ndarray:
    acc = np.zeros((SIZE, SIZE), dtype=np.float32)
    amp = 1.0
    total = 0.0
    freq = base_freq
    for o in range(octaves):
        acc += _tileable_noise(min(SIZE // 2, freq), seed + o * 41) * amp
        total += amp
        amp *= persistence
        freq *= 2
    return acc / total


def ridged_fbm(base_freq: int = 8, octaves: int = 5, seed: int = 101) -> np.ndarray:
    acc = np.zeros((SIZE, SIZE), dtype=np.float32)
    amp = 1.0
    total = 0.0
    freq = base_freq
    for o in range(octaves):
        n = _tileable_noise(min(SIZE // 2, freq), seed + o * 53)
        r = 1.0 - np.abs(n * 2.0 - 1.0)
        acc += (r * r) * amp
        total += amp
        amp *= 0.52
        freq *= 2
    return acc / total


def height_to_normal(h: np.ndarray, strength: float = 4.2) -> np.ndarray:
    """Convert seamless heightfield [0..1] to OpenGL (+Y) tangent-space RGB normal map."""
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


def height_to_ao(h: np.ndarray, strength: float = 1.0) -> np.ndarray:
    """Derive cavity ambient occlusion from multi-scale height curvature."""
    # Blur height at two radii using rolled neighborhood averages
    blur1 = (
        np.roll(h, 2, 0) + np.roll(h, -2, 0) + np.roll(h, 2, 1) + np.roll(h, -2, 1)
        + np.roll(h, 5, 0) + np.roll(h, -5, 0) + np.roll(h, 5, 1) + np.roll(h, -5, 1)
    ) / 8.0
    blur2 = (
        np.roll(h, 12, 0) + np.roll(h, -12, 0) + np.roll(h, 12, 1) + np.roll(h, -12, 1)
    ) / 4.0
    cavity = np.clip((blur1 - h) * 2.2 + (blur2 - h) * 1.4, 0.0, 1.0)
    return np.clip(1.0 - cavity * strength, 0.25, 1.0)


def save_pbr_set(
    name: str,
    albedo_rgb: np.ndarray,
    height: np.ndarray,
    roughness: np.ndarray,
    metallic: np.ndarray | float,
    normal_strength: float = 4.0,
    ao_override: np.ndarray | None = None,
):
    a_img = Image.fromarray(np.clip(albedo_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB")
    n_img = Image.fromarray(height_to_normal(height, strength=normal_strength), mode="RGB")
    ao = ao_override if ao_override is not None else height_to_ao(height, strength=0.85)
    if isinstance(metallic, (int, float)):
        met = np.full((SIZE, SIZE), float(metallic), dtype=np.float32)
    else:
        met = metallic
    orm = np.clip(np.stack([ao, roughness, met], axis=-1) * 255.0, 0, 255).astype(np.uint8)
    orm_img = Image.fromarray(orm, mode="RGB")

    a_img.save(os.path.join(OUT_DIR, f"{name}_albedo.jpg"), quality=92, optimize=True)
    n_img.save(os.path.join(OUT_DIR, f"{name}_normal.png"), optimize=True)
    orm_img.save(os.path.join(OUT_DIR, f"{name}_orm.png"), optimize=True)
    print(f"[PBR 1024] {name} -> albedo + normal + orm")


def _uv():
    lin = np.linspace(0.0, 1.0, SIZE, endpoint=False, dtype=np.float32)
    return np.meshgrid(lin, lin)


def _panel_bolts(u: np.ndarray, v: np.ndarray, panels: float = 2.0, bolt_grid: float = 8.0):
    seam_x = (np.abs(((u * panels) % 1.0) - 0.5) > 0.488).astype(np.float32)
    seam_y = (np.abs(((v * panels) % 1.0) - 0.5) > 0.488).astype(np.float32)
    seams = np.maximum(seam_x, seam_y)
    bx = ((u * bolt_grid) % 1.0) - 0.5
    by = ((v * bolt_grid) % 1.0) - 0.5
    boltd = np.sqrt(bx * bx + by * by)
    near_edge = (np.abs(((u * panels) % 1.0) - 0.5) > 0.425) | (np.abs(((v * panels) % 1.0) - 0.5) > 0.425)
    bolts = ((boltd < 0.13) & near_edge).astype(np.float32) * np.clip(1.0 - boltd / 0.13, 0.0, 1.0)
    # Recessed hex washer ring
    washer = ((boltd >= 0.13) & (boltd < 0.18) & near_edge).astype(np.float32)
    return seams, bolts, washer


def build_all_pbr():
    u, v = _uv()
    seams2, bolts2, washer2 = _panel_bolts(u, v, 2.0, 8.0)

    # 1. METAL GUNMETAL — CNC-milled forged gunmetal with micro-brush grain, panel bevels, hex bolts & edge wear
    n1 = fbm(8, 6, seed=11)
    n_micro = fbm(64, 4, seed=17)
    brush = _tileable_noise(96, 19) * 0.4 + _tileable_noise(192, 23) * 0.6
    brush_h = np.mean(np.stack([np.roll(brush, k, axis=1) for k in (-3, -2, -1, 0, 1, 2, 3)], axis=0), axis=0)
    scratches = np.clip((ridged_fbm(16, 4, seed=29) - 0.78) * 5.0, 0.0, 1.0)
    h = 0.55 + brush_h * 0.12 + n1 * 0.10 - seams2 * 0.40 + bolts2 * 0.34 - washer2 * 0.08 - scratches * 0.10
    base = np.stack([0.21 + n1 * 0.08, 0.23 + n1 * 0.08, 0.26 + n1 * 0.09], axis=-1)
    base *= (1.0 - seams2 * 0.55 - washer2 * 0.22)[:, :, None]
    base += ((bolts2 * 0.16 + scratches * 0.14))[:, :, None]
    rough = np.clip(0.32 + n1 * 0.22 + n_micro * 0.08 + seams2 * 0.40 - bolts2 * 0.14 - scratches * 0.16, 0.14, 0.88)
    met = np.clip(0.86 - seams2 * 0.55 + bolts2 * 0.10, 0.25, 0.96)
    save_pbr_set("metal_gunmetal", base, h, rough, met, normal_strength=4.4)

    # 2. METAL RUST — heavy desert hull armor with flaking rust, weld seams, pitting & dust
    n_rust = fbm(6, 6, seed=31)
    n_pit = fbm(32, 5, seed=47)
    n_streak = fbm(12, 5, seed=53)
    rust_mask = np.clip((n_rust * 0.75 + n_streak * 0.35 - 0.40) * 2.8, 0.0, 1.0)
    flake = np.clip((n_pit - 0.55) * 3.2, 0.0, 1.0) * rust_mask
    h = 0.62 - rust_mask * 0.20 * n_pit - flake * 0.14 - seams2 * 0.44 + bolts2 * 0.32
    iron_col = np.array([0.26, 0.26, 0.27], dtype=np.float32)
    rust_col = np.array([0.48, 0.20, 0.09], dtype=np.float32)
    ochre_col = np.array([0.68, 0.41, 0.19], dtype=np.float32)
    col = iron_col * (1.0 - rust_mask[:, :, None]) + rust_col * rust_mask[:, :, None]
    dust = np.clip((n_pit - 0.52) * 2.4, 0.0, 1.0)[:, :, None] * rust_mask[:, :, None]
    col = col * (1.0 - dust * 0.45) + ochre_col * (dust * 0.45)
    col *= (1.0 - seams2 * 0.55)[:, :, None]
    col += (bolts2 * 0.12)[:, :, None]
    rough = np.clip(0.42 + rust_mask * 0.46 + seams2 * 0.22 - bolts2 * 0.16, 0.26, 0.97)
    met = np.clip(0.80 * (1.0 - rust_mask * 0.82) + bolts2 * 0.25, 0.08, 0.92)
    save_pbr_set("metal_rust", col, h, rough, met, normal_strength=5.2)

    # 3. METAL CORRUGATED — crisp 3D sinusoidal sheet ribs, overlap seams, fasteners & rust drips
    ribs = np.sin(u * math.tau * 22.0) * 0.5 + 0.5
    overlap = (np.abs(((v * 2.0) % 1.0) - 0.5) > 0.488).astype(np.float32)
    n_w = fbm(8, 6, seed=61)
    drip = np.mean(np.stack([np.roll(n_w, k, axis=0) for k in range(0, 18, 3)], axis=0), axis=0)
    rust_band = np.clip((drip * 0.8 + n_w * 0.4 - 0.48) * 3.0, 0.0, 1.0)
    h = ribs * 0.72 + n_w * 0.14 - overlap * 0.35
    base = np.stack([0.36 + ribs * 0.09, 0.37 + ribs * 0.09, 0.39 + ribs * 0.09], axis=-1)
    base = base * (1.0 - rust_band[:, :, None] * 0.78) + np.array([0.46, 0.21, 0.10]) * (rust_band[:, :, None] * 0.78)
    base *= (1.0 - overlap * 0.45)[:, :, None]
    rough = np.clip(0.36 + rust_band * 0.50 + (1.0 - ribs) * 0.12, 0.24, 0.96)
    met = np.clip(0.76 * (1.0 - rust_band * 0.78), 0.12, 0.85)
    save_pbr_set("metal_corrugated", base, h, rough, met, normal_strength=6.4)

    # 4. METAL BRASS — hammered bronze/brass with peen dimples, machined grooves & warm patina
    dimple = fbm(28, 5, seed=71)
    fine = fbm(96, 4, seed=79)
    h = 0.5 + dimple * 0.32 + fine * 0.10 - seams2 * 0.22
    patina = np.clip((dimple - 0.56) * 2.6, 0.0, 1.0)[:, :, None]
    col = np.array([0.82, 0.60, 0.22]) * (0.86 + dimple[:, :, None] * 0.26)
    col = col * (1.0 - patina * 0.42) + np.array([0.34, 0.26, 0.13]) * (patina * 0.42)
    rough = np.clip(0.20 + dimple * 0.28 + fine * 0.10, 0.14, 0.68)
    met = np.clip(0.90 - patina[:, :, 0] * 0.32, 0.45, 0.96)
    save_pbr_set("metal_brass", col, h, rough, met, normal_strength=3.0)

    # 5. METAL HAZARD — chipped diagonal industrial safety stripes revealing bare scratched steel
    stripe = (((u + v) * 6.0) % 1.0 < 0.5).astype(np.float32)
    chip = fbm(16, 6, seed=91)
    scratch = np.clip((chip - 0.64) * 4.8, 0.0, 1.0)
    h = 0.65 - scratch * 0.34 + stripe * 0.04
    yel = np.array([0.88, 0.61, 0.09])
    blk = np.array([0.09, 0.095, 0.105])
    raw_metal = np.array([0.42, 0.44, 0.46])
    col = blk * (1.0 - stripe[:, :, None]) + yel * stripe[:, :, None]
    col = col * (1.0 - scratch[:, :, None] * 0.78) + raw_metal * (scratch[:, :, None] * 0.78)
    col *= (0.84 + chip[:, :, None] * 0.22)
    rough = np.clip(0.46 + chip * 0.34 - scratch * 0.26, 0.22, 0.92)
    met = np.clip(0.18 + scratch * 0.72, 0.14, 0.92)
    save_pbr_set("metal_hazard", col, h, rough, met, normal_strength=4.0)

    # 6. METAL DECK — riveted industrial diamond-plate steel catwalk tiles with blown desert sand
    du = (u * 14.0) % 1.0 - 0.5
    dv = (v * 14.0) % 1.0 - 0.5
    d1 = np.exp(-((du * 2.2) ** 2 + (dv * 7.2) ** 2) * 8.5)
    d2 = np.exp(-((dv * 2.2) ** 2 + (du * 7.2) ** 2) * 8.5)
    checker = ((np.floor(u * 14.0) + np.floor(v * 14.0)) % 2 == 0).astype(np.float32)
    diamond = d1 * checker + d2 * (1.0 - checker)
    border = ((u < 0.032) | (u > 0.968) | (v < 0.032) | (v > 0.968)).astype(np.float32)
    n_d = fbm(8, 6, seed=103)
    dust_m = np.clip((n_d - 0.50) * 2.3, 0.0, 1.0)
    h = 0.5 + diamond * 0.40 - border * 0.45 + n_d * 0.09
    col = np.stack([0.25 + n_d * 0.09, 0.27 + n_d * 0.09, 0.29 + n_d * 0.10], axis=-1)
    col = col * (1.0 - dust_m[:, :, None] * 0.40) + np.array([0.70, 0.48, 0.26]) * (dust_m[:, :, None] * 0.40)
    col *= (1.0 - border * 0.52)[:, :, None]
    col += (diamond * 0.09)[:, :, None]
    rough = np.clip(0.48 + dust_m * 0.40 - diamond * 0.20, 0.22, 0.95)
    met = np.clip(0.76 * (1.0 - dust_m * 0.65) + diamond * 0.18, 0.15, 0.92)
    save_pbr_set("metal_deck", col, h, rough, met, normal_strength=5.8)

    # 7. METAL TREAD — colossal caterpillar tank grouser shoes with sand packed in valleys
    cleat = (v * 8.0) % 1.0
    bar = ((cleat > 0.14) & (cleat < 0.78)).astype(np.float32)
    rib = ((cleat > 0.30) & (cleat < 0.56) & (np.abs(u - 0.5) > 0.06)).astype(np.float32)
    pin = ((cleat <= 0.14) & (np.abs(u - 0.5) < 0.14)).astype(np.float32)
    n_t = fbm(16, 5, seed=117)
    h = 0.18 + bar * 0.46 + rib * 0.30 + pin * 0.20 + n_t * 0.08
    steel_c = np.array([0.19, 0.20, 0.22])
    hi_c = np.array([0.40, 0.42, 0.44])
    sand_c = np.array([0.66, 0.45, 0.24])
    col = sand_c * (1.0 - bar[:, :, None]) + steel_c * bar[:, :, None]
    col = col * (1.0 - rib[:, :, None] * 0.65) + hi_c * (rib[:, :, None] * 0.65)
    rough = np.clip(0.90 - bar * 0.28 - rib * 0.22 + n_t * 0.10, 0.28, 0.97)
    met = np.clip(bar * 0.68 + rib * 0.22, 0.04, 0.92)
    save_pbr_set("metal_tread", col, h, rough, met, normal_strength=6.8)

    # 8. METAL PAINTED HULL — sandblasted desert military ochre-olive hull armor with edge chipping (NEW)
    n_p = fbm(8, 6, seed=127)
    chip_m = np.clip((ridged_fbm(14, 5, seed=131) - 0.68) * 4.0 + seams2 * 0.5, 0.0, 1.0)
    h = 0.58 - chip_m * 0.20 - seams2 * 0.42 + bolts2 * 0.30 + n_p * 0.08
    paint_c = np.array([0.42, 0.34, 0.22]) * (0.86 + n_p[:, :, None] * 0.26)
    primer_c = np.array([0.44, 0.20, 0.10])
    bare_c = np.array([0.36, 0.38, 0.40])
    col = paint_c * (1.0 - chip_m[:, :, None] * 0.75) + bare_c * (chip_m[:, :, None] * 0.55) + primer_c * (chip_m[:, :, None] * 0.20)
    col *= (1.0 - seams2 * 0.50)[:, :, None]
    rough = np.clip(0.62 + n_p * 0.22 - chip_m * 0.28, 0.26, 0.92)
    met = np.clip(0.18 + chip_m * 0.68 + bolts2 * 0.35, 0.10, 0.90)
    save_pbr_set("metal_painted_hull", col, h, rough, met, normal_strength=4.6)

    # 9. WOOD DESERT — weathered desert timber planks with woodgrain, splits & nail heads
    planks = 6.0
    plank_id = np.floor(v * planks)
    plank_seam = (np.abs(((v * planks) % 1.0) - 0.5) > 0.484).astype(np.float32)
    grain_n = fbm(6, 5, seed=149)
    grain = np.sin((v * 38.0 + grain_n * 7.5 + plank_id * 1.7) * math.pi) * 0.5 + 0.5
    fine_g = fbm(32, 4, seed=157)
    h = 0.54 + grain * 0.22 + fine_g * 0.14 - plank_seam * 0.50
    col_a = np.array([0.46, 0.28, 0.15])
    col_b = np.array([0.30, 0.18, 0.09])
    col = col_b * (1.0 - grain[:, :, None]) + col_a * grain[:, :, None]
    col *= (0.85 + fine_g[:, :, None] * 0.26)
    col *= (1.0 - plank_seam * 0.58)[:, :, None]
    rough = np.clip(0.76 + fine_g * 0.18 + plank_seam * 0.15, 0.58, 0.98)
    save_pbr_set("wood_desert", col, h, rough, 0.02, normal_strength=5.2)

    # 10. FABRIC CANVAS — heavy woven waxed desert tarp with stitching & creases
    warp = np.sin(u * math.tau * 76.0) * 0.5 + 0.5
    weft = np.sin(v * math.tau * 76.0) * 0.5 + 0.5
    weave = warp * 0.5 + weft * 0.5
    fold = fbm(5, 5, seed=173)
    stitch = (np.abs(((u * 2.0) % 1.0) - 0.5) > 0.486).astype(np.float32)
    h = 0.50 + weave * 0.20 + fold * 0.26 - stitch * 0.25
    col = np.array([0.74, 0.64, 0.46]) * (0.80 + fold[:, :, None] * 0.30) * (0.94 + weave[:, :, None] * 0.10)
    col *= (1.0 - stitch * 0.28)[:, :, None]
    rough = np.clip(0.84 + fold * 0.12 - weave * 0.05, 0.72, 0.98)
    save_pbr_set("fabric_canvas", col, h, rough, 0.0, normal_strength=3.6)

    # 11. LEATHER WORN — cracked oiled desert leather with fine pores & creases
    cell = ridged_fbm(18, 4, seed=191)
    pore = fbm(64, 4, seed=199)
    h = 0.55 - cell * 0.26 + pore * 0.14
    col = np.array([0.34, 0.19, 0.10]) * (0.76 + (1.0 - cell[:, :, None]) * 0.38)
    col += (pore * 0.06)[:, :, None]
    rough = np.clip(0.54 + cell * 0.32 + pore * 0.10, 0.36, 0.92)
    save_pbr_set("leather_worn", col, h, rough, 0.04, normal_strength=4.2)

    # 12. ROCK SANDSTONE — stratified red/ochre Utah sandstone with fractures & desert varnish
    warp_n = fbm(6, 5, seed=211)
    strata = np.sin((v * 14.0 + warp_n * 3.8) * math.pi) * 0.5 + 0.5
    crack = ridged_fbm(10, 5, seed=223)
    grit = fbm(48, 4, seed=229)
    h = 0.48 + strata * 0.28 - crack * 0.22 + grit * 0.14
    c_red = np.array([0.56, 0.26, 0.14])
    c_ochre = np.array([0.74, 0.47, 0.25])
    c_dark = np.array([0.34, 0.16, 0.09])
    col = c_red * (1.0 - strata[:, :, None]) + c_ochre * strata[:, :, None]
    col = col * (1.0 - crack[:, :, None] * 0.42) + c_dark * (crack[:, :, None] * 0.42)
    col *= (0.86 + grit[:, :, None] * 0.24)
    rough = np.clip(0.84 + grit * 0.14 - strata * 0.06, 0.70, 0.99)
    save_pbr_set("rock_sandstone", col, h, rough, 0.02, normal_strength=6.2)

    # 13. ROCK BASALT — dark volcanic columnar desert basalt (NEW)
    b_crack = ridged_fbm(12, 5, seed=233)
    b_grit = fbm(48, 4, seed=239)
    b_dust = np.clip((fbm(8, 4, seed=241) - 0.58) * 2.8, 0.0, 1.0)
    h = 0.55 - b_crack * 0.34 + b_grit * 0.18
    col = np.array([0.16, 0.15, 0.155]) * (0.78 + b_grit[:, :, None] * 0.36)
    col = col * (1.0 - b_dust[:, :, None] * 0.45) + np.array([0.58, 0.39, 0.22]) * (b_dust[:, :, None] * 0.45)
    rough = np.clip(0.78 + b_grit * 0.16 + b_dust * 0.12, 0.62, 0.98)
    save_pbr_set("rock_basalt", col, h, rough, 0.05, normal_strength=6.6)

    # 14. SAND DUNES — wind-sculpted desert sand ripples with fine silica grain sparkle
    w_n = fbm(4, 5, seed=251)
    ripple = np.sin((u * 18.0 + v * 6.0 + w_n * 3.4) * math.tau) * 0.5 + 0.5
    # Asymmetric windward/leeward ripple profile
    ripple = np.power(ripple, 1.45)
    fine_s = fbm(64, 4, seed=257)
    sparkle = (_tileable_noise(256, 263) > 0.96).astype(np.float32)
    h = 0.45 + ripple * 0.38 + fine_s * 0.10 + w_n * 0.08
    c_crest = np.array([0.85, 0.63, 0.37])
    c_trough = np.array([0.67, 0.45, 0.23])
    col = c_trough * (1.0 - ripple[:, :, None]) + c_crest * ripple[:, :, None]
    col *= (0.92 + w_n[:, :, None] * 0.14)
    col += (sparkle * 0.10)[:, :, None]
    rough = np.clip(0.86 + (1.0 - ripple) * 0.10 - sparkle * 0.48, 0.35, 0.98)
    save_pbr_set("sand_dunes", col, h, rough, 0.02, normal_strength=4.6)

    # 15. SAND CRACKED SALT — sun-baked desert alkali salt flat crust (NEW)
    mud_cr = ridged_fbm(10, 4, seed=269)
    cracks = np.clip((mud_cr - 0.62) * 4.5, 0.0, 1.0)
    salt_n = fbm(32, 4, seed=271)
    h = 0.64 - cracks * 0.44 + salt_n * 0.10
    col = np.array([0.78, 0.67, 0.51]) * (0.88 + salt_n[:, :, None] * 0.20)
    col = col * (1.0 - cracks[:, :, None] * 0.52) + np.array([0.36, 0.24, 0.14]) * (cracks[:, :, None] * 0.52)
    rough = np.clip(0.80 + salt_n * 0.16 + cracks * 0.12, 0.64, 0.98)
    save_pbr_set("sand_cracked_salt", col, h, rough, 0.0, normal_strength=5.8)

    # 16. ORGANIC CHITIN — glossy segmented desert carapace with ridges & dust
    seg = np.sin(v * math.tau * 10.0) * 0.5 + 0.5
    bio = fbm(24, 5, seed=277)
    h = 0.50 + seg * 0.30 + bio * 0.18
    col = np.array([0.28, 0.16, 0.09]) * (0.76 + seg[:, :, None] * 0.42)
    col += (bio * 0.07)[:, :, None]
    rough = np.clip(0.30 + (1.0 - seg) * 0.36 + bio * 0.16, 0.18, 0.85)
    met = np.clip(0.18 + seg * 0.14, 0.08, 0.38)
    save_pbr_set("organic_chitin", col, h, rough, met, normal_strength=5.0)

    # 17. SOLAR CELLS — deep monocrystalline silicon photovoltaic grid with silver busbars
    cell_x = (np.abs(((u * 8.0) % 1.0) - 0.5) > 0.47).astype(np.float32)
    cell_y = (np.abs(((v * 16.0) % 1.0) - 0.5) > 0.47).astype(np.float32)
    bus = np.maximum(cell_x, cell_y)
    micro_line = (np.abs(((u * 64.0) % 1.0) - 0.5) > 0.46).astype(np.float32)
    n_sc = fbm(16, 3, seed=283)
    h = 0.55 - bus * 0.25 + micro_line * 0.04
    col = np.array([0.04, 0.11, 0.28]) * (0.86 + n_sc[:, :, None] * 0.26)
    col = col * (1.0 - bus[:, :, None] * 0.85) + np.array([0.76, 0.82, 0.88]) * (bus[:, :, None] * 0.85)
    col += (micro_line * 0.08)[:, :, None]
    rough = np.clip(0.14 + bus * 0.22 + n_sc * 0.08, 0.08, 0.45)
    met = np.clip(0.68 + bus * 0.24, 0.55, 0.94)
    save_pbr_set("solar_cells", col, h, rough, met, normal_strength=3.2)

    # 18. ADOBE STONE — sun-baked desert sandstone masonry plaster with mud-brick relief
    row = np.floor(v * 10.0)
    u_off = (u * 5.0 + (row % 2) * 0.5) % 1.0
    v_off = (v * 10.0) % 1.0
    mortar = ((u_off < 0.05) | (v_off < 0.07)).astype(np.float32)
    plaster = fbm(10, 6, seed=293)
    h = 0.58 - mortar * 0.30 + plaster * 0.22
    col = np.array([0.73, 0.55, 0.38]) * (0.84 + plaster[:, :, None] * 0.28)
    col *= (1.0 - mortar * 0.28)[:, :, None]
    rough = np.clip(0.84 + plaster * 0.14, 0.72, 0.98)
    save_pbr_set("adobe_stone", col, h, rough, 0.0, normal_strength=5.2)

    # 19. RUBBER TIRE — heavy vulcanized chevron tread lugs with desert dust in sipes
    chev = ((v * 12.0 + np.abs(u - 0.5) * 4.0) % 1.0 > 0.34).astype(np.float32)
    n_r = fbm(32, 4, seed=307)
    h = 0.26 + chev * 0.54 + n_r * 0.10
    col = np.array([0.08, 0.08, 0.085]) * chev[:, :, None] + np.array([0.32, 0.24, 0.16]) * (1.0 - chev[:, :, None])
    col *= (0.85 + n_r[:, :, None] * 0.25)
    rough = np.clip(0.84 + (1.0 - chev) * 0.12, 0.72, 0.98)
    save_pbr_set("rubber_tire", col, h, rough, 0.03, normal_strength=6.2)

    # 20. CONCRETE BUNKER — poured weathered military bunker concrete with formwork lines & tie holes (NEW)
    form_y = (np.abs(((v * 4.0) % 1.0) - 0.5) > 0.488).astype(np.float32)
    c_n = fbm(10, 6, seed=313)
    pit_n = fbm(48, 4, seed=317)
    tie_d = np.sqrt((((u * 4.0) % 1.0) - 0.5) ** 2 + (((v * 4.0) % 1.0) - 0.5) ** 2)
    ties = (tie_d < 0.045).astype(np.float32)
    h = 0.58 + c_n * 0.16 + pit_n * 0.10 - form_y * 0.30 - ties * 0.42
    col = np.array([0.52, 0.47, 0.41]) * (0.82 + c_n[:, :, None] * 0.28)
    col *= (1.0 - form_y * 0.30 - ties * 0.55)[:, :, None]
    rough = np.clip(0.82 + pit_n * 0.16, 0.68, 0.98)
    save_pbr_set("concrete_bunker", col, h, rough, 0.02, normal_strength=4.8)


if __name__ == "__main__":
    build_all_pbr()
    print("ALL 20 1024x1024 PBR + ORM + NORMAL SETS COMPLETE!")
