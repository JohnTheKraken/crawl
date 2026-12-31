import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

export const MODEL_PATHS = {
  // Weapons
  weapon_carbine: 'models/weapons/carbine.glb',
  weapon_scattergun: 'models/weapons/scattergun.glb',
  weapon_rail_lance: 'models/weapons/rail_lance.glb',
  weapon_plasma_repeater: 'models/weapons/plasma_repeater.glb',
  // Enemies & Boss Crest
  enemy_raider: 'models/enemies/raider.glb',
  enemy_skiff: 'models/enemies/skiff.glb',
  enemy_stalker: 'models/enemies/stalker.glb',
  enemy_wurm: 'models/enemies/wurm.glb',
  enemy_boss_crest: 'models/enemies/boss_crest.glb',
  // Loot Caches & Backpacks
  node_scrap: 'models/loot/node_scrap.glb',
  node_timber: 'models/loot/node_timber.glb',
  node_alloy: 'models/loot/node_alloy.glb',
  node_cloth: 'models/loot/node_cloth.glb',
  node_fuel: 'models/loot/node_fuel.glb',
  node_water: 'models/loot/node_water.glb',
  node_food: 'models/loot/node_food.glb',
  node_relic: 'models/loot/node_relic.glb',
  backpack_scavenger: 'models/loot/backpack_scavenger.glb',
  backpack_hauler: 'models/loot/backpack_hauler.glb',
  backpack_expedition: 'models/loot/backpack_expedition.glb',
  // Deck Modules
  mod_cannon_base: 'models/modules/cannon_base.glb',
  mod_cannon_turret: 'models/modules/cannon_turret.glb',
  mod_cannon_barrels: 'models/modules/cannon_barrels.glb',
  mod_wall: 'models/modules/wall.glb',
  mod_house: 'models/modules/house.glb',
  mod_armory: 'models/modules/armory.glb',
  mod_smithy: 'models/modules/smithy.glb',
  mod_medbay: 'models/modules/medbay.glb',
  mod_condenser: 'models/modules/condenser.glb',
  mod_condenser_sails: 'models/modules/condenser_sails.glb',
  mod_refinery: 'models/modules/refinery.glb',
  mod_cargo: 'models/modules/cargo.glb',
  mod_solar: 'models/modules/solar.glb',
  // Crawler Hero Props
  crawler_helm_bridge: 'models/crawler/helm_bridge.glb',
  crawler_cargo_locker: 'models/crawler/cargo_locker.glb',
  crawler_exhaust_stack: 'models/crawler/exhaust_stack.glb',
  crawler_beacon_mast: 'models/crawler/beacon_mast.glb',
  crawler_track_bogie: 'models/crawler/track_bogie.glb',
  // Desert World Props & POI Landmarks
  world_rock_boulder: 'models/world/rock_boulder.glb',
  world_mesa: 'models/world/mesa.glb',
  world_leviathan_ribs: 'models/world/leviathan_ribs.glb',
  world_rusted_pylon: 'models/world/rusted_pylon.glb',
  world_desert_palm: 'models/world/desert_palm.glb',
  world_caravan_wagon: 'models/world/caravan_wagon.glb',
  world_wreck_hulk: 'models/world/wreck_hulk.glb',
  world_raid_hulk: 'models/world/raid_hulk.glb',
  world_trade_kiosk: 'models/world/trade_kiosk.glb',
  world_radio_spire: 'models/world/radio_spire.glb',
  world_fortress_bastion: 'models/world/fortress_bastion.glb',
  world_town_watertower: 'models/world/town_watertower.glb',
  // Detailed POI Architecture (replaces all remaining box buildings!)
  world_town_hall: 'models/world/town_hall.glb',
  world_town_market: 'models/world/town_market.glb',
  world_town_garage: 'models/world/town_garage.glb',
  world_town_inn: 'models/world/town_inn.glb',
  world_town_foundry: 'models/world/town_foundry.glb',
  world_town_shop: 'models/world/town_shop.glb',
  world_outpost_bunker: 'models/world/outpost_bunker.glb',
  world_fortress_keep: 'models/world/fortress_keep.glb',
  world_camp_tower: 'models/world/camp_tower.glb',
} as const;

export type ModelKey = keyof typeof MODEL_PATHS;

export const PBR_SET_NAMES = [
  'metal_gunmetal',
  'metal_rust',
  'metal_corrugated',
  'metal_brass',
  'metal_hazard',
  'metal_deck',
  'metal_tread',
  'wood_desert',
  'fabric_canvas',
  'leather_worn',
  'rock_sandstone',
  'sand_dunes',
  'organic_chitin',
  'solar_cells',
  'adobe_stone',
  'rubber_tire',
] as const;

export type PbrSetName = (typeof PBR_SET_NAMES)[number];

export interface PbrTextureSet {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
}

export type PbrLibrary = Partial<Record<PbrSetName, PbrTextureSet>>;

export interface VfxTextureSet {
  explosionFlipbook: THREE.Texture | null;
  smokePuff: THREE.Texture | null;
  muzzleFlash: THREE.Texture | null;
  sparkStreak: THREE.Texture | null;
  shockwaveRing: THREE.Texture | null;
  sandWisp: THREE.Texture | null;
}

export interface GameAssets {
  models: Map<ModelKey, THREE.Group>;
  pbr: PbrLibrary;
  vfx: VfxTextureSet;
  cloneModel(
    key: ModelKey,
    opts?: {
      castShadow?: boolean;
      receiveShadow?: boolean;
      previewHologram?: boolean;
    },
  ): THREE.Group | null;
  makePbrMaterial(
    setName: PbrSetName,
    opts?: {
      repeatX?: number;
      repeatY?: number;
      color?: number;
      metalness?: number;
      roughness?: number;
      normalScale?: number;
      side?: THREE.Side;
      vertexColors?: boolean;
      useAlbedo?: boolean;
    },
  ): THREE.MeshStandardMaterial;
}

const previewHoloMat = new THREE.MeshStandardMaterial({
  color: 0x38ffbe,
  emissive: 0x16a085,
  emissiveIntensity: 0.65,
  transparent: true,
  opacity: 0.46,
  roughness: 0.35,
  metalness: 0.2,
});

function resolveAssetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL ?? './';
  return `${base.endsWith('/') ? base : `${base}/`}${relPath}`;
}

interface MaterialPbrRule {
  set: PbrSetName;
  useAlbedo: boolean;
  tintHex?: number;
  normalScale: number;
  roughness?: number;
}

const BLENDER_MAT_PBR_RULES: Record<string, MaterialPbrRule> = {
  Gunmetal: { set: 'metal_gunmetal', useAlbedo: true, tintHex: 0xc2ccd6, normalScale: 0.85, roughness: 0.9 },
  DarkIron: { set: 'metal_gunmetal', useAlbedo: true, tintHex: 0x7a8088, normalScale: 0.95, roughness: 1.0 },
  WeatheredSteel: { set: 'metal_gunmetal', useAlbedo: true, tintHex: 0xd8dfe6, normalScale: 0.85, roughness: 0.85 },
  HardenedAlloy: { set: 'metal_gunmetal', useAlbedo: false, normalScale: 0.55 },
  PolishedChrome: { set: 'metal_gunmetal', useAlbedo: false, normalScale: 0.3 },
  CharredSteel: { set: 'metal_rust', useAlbedo: true, tintHex: 0x453e3a, normalScale: 1.25, roughness: 1.0 },
  RustHeavy: { set: 'metal_rust', useAlbedo: true, tintHex: 0xc8a48e, normalScale: 1.2, roughness: 1.0 },
  RustPlate: { set: 'metal_rust', useAlbedo: true, tintHex: 0xebccb4, normalScale: 1.15, roughness: 0.95 },
  RustOchre: { set: 'metal_rust', useAlbedo: true, tintHex: 0xffddb8, normalScale: 1.1, roughness: 1.0 },
  CorrugatedMetal: { set: 'metal_corrugated', useAlbedo: true, tintHex: 0xe2dcd6, normalScale: 1.35, roughness: 0.95 },
  HammeredBrass: { set: 'metal_brass', useAlbedo: true, tintHex: 0xf4e4c4, normalScale: 0.72, roughness: 0.85 },
  OxidizedCopper: { set: 'metal_brass', useAlbedo: true, tintHex: 0xe6a888, normalScale: 0.78, roughness: 0.88 },
  HazardYellow: { set: 'metal_hazard', useAlbedo: true, tintHex: 0xffffff, normalScale: 0.9, roughness: 0.95 },
  HazardBlack: { set: 'metal_gunmetal', useAlbedo: true, tintHex: 0x585c62, normalScale: 0.85, roughness: 0.95 },
  TireRubber: { set: 'rubber_tire', useAlbedo: true, tintHex: 0xd0ccc8, normalScale: 1.35, roughness: 1.0 },
  DesertWood: { set: 'wood_desert', useAlbedo: true, tintHex: 0xf0dec8, normalScale: 1.15, roughness: 1.0 },
  WalnutWood: { set: 'wood_desert', useAlbedo: true, tintHex: 0xa68568, normalScale: 1.15, roughness: 1.0 },
  FoodCrate: { set: 'wood_desert', useAlbedo: true, tintHex: 0xffdfb8, normalScale: 1.1, roughness: 1.0 },
  PalmBark: { set: 'wood_desert', useAlbedo: true, tintHex: 0xb89678, normalScale: 1.3, roughness: 1.0 },
  WornLeather: { set: 'leather_worn', useAlbedo: true, tintHex: 0xd4b6a2, normalScale: 1.05, roughness: 0.95 },
  TanLeather: { set: 'leather_worn', useAlbedo: true, tintHex: 0xffdfc2, normalScale: 1.0, roughness: 0.95 },
  JerkyPack: { set: 'leather_worn', useAlbedo: true, tintHex: 0xd8886e, normalScale: 1.0, roughness: 1.0 },
  DesertCanvas: { set: 'fabric_canvas', useAlbedo: true, tintHex: 0xf8f0e2, normalScale: 0.95, roughness: 1.0 },
  OliveCanvas: { set: 'fabric_canvas', useAlbedo: false, normalScale: 0.95 },
  HaulerTeal: { set: 'fabric_canvas', useAlbedo: false, normalScale: 0.95 },
  ExpeditionGold: { set: 'fabric_canvas', useAlbedo: false, normalScale: 0.95 },
  RaiderCrimson: { set: 'fabric_canvas', useAlbedo: false, normalScale: 1.0 },
  MedWhite: { set: 'fabric_canvas', useAlbedo: false, normalScale: 0.6 },
  PalmLeaf: { set: 'fabric_canvas', useAlbedo: false, normalScale: 0.9 },
  PalmLeafDry: { set: 'fabric_canvas', useAlbedo: false, normalScale: 0.9 },
  BleachedBone: { set: 'adobe_stone', useAlbedo: false, normalScale: 0.85 },
  RedSandstone: { set: 'rock_sandstone', useAlbedo: true, tintHex: 0xf0ccb4, normalScale: 1.45, roughness: 1.0 },
  DarkSandstone: { set: 'rock_sandstone', useAlbedo: true, tintHex: 0xb68d76, normalScale: 1.45, roughness: 1.0 },
  OchreSandstone: { set: 'adobe_stone', useAlbedo: true, tintHex: 0xf5e2cc, normalScale: 1.2, roughness: 1.0 },
  CisternBlue: { set: 'metal_gunmetal', useAlbedo: false, normalScale: 0.72 },
  FuelYellow: { set: 'metal_gunmetal', useAlbedo: false, normalScale: 0.78 },
  MedRed: { set: 'metal_gunmetal', useAlbedo: false, normalScale: 0.65 },
  SolarCell: { set: 'solar_cells', useAlbedo: true, tintHex: 0xffffff, normalScale: 0.85, roughness: 0.9 },
  ChitinDark: { set: 'organic_chitin', useAlbedo: true, tintHex: 0xc2a898, normalScale: 1.35, roughness: 0.9 },
  ChitinPlate: { set: 'organic_chitin', useAlbedo: true, tintHex: 0xf2ccb2, normalScale: 1.3, roughness: 0.9 },
  ChitinBelly: { set: 'organic_chitin', useAlbedo: true, tintHex: 0xffdfbe, normalScale: 1.1, roughness: 1.0 },
  WurmHide: { set: 'organic_chitin', useAlbedo: true, tintHex: 0xf4c8aa, normalScale: 1.4, roughness: 1.0 },
  WurmArmor: { set: 'organic_chitin', useAlbedo: true, tintHex: 0xa68e80, normalScale: 1.45, roughness: 0.9 },
  WurmFang: { set: 'adobe_stone', useAlbedo: false, normalScale: 0.65 },
};

function bindPbrToGlbMaterial(std: THREE.MeshStandardMaterial, pbr: PbrLibrary): void {
  const baseName = (std.name ?? '').replace(/\.\d+$/, '');
  // Skip pure emissive glow materials so beacons, screens, eyes, and coals stay vibrant!
  if (baseName.startsWith('Glow') || baseName === 'TintedGlass') {
    std.envMapIntensity = 0.95;
    return;
  }

  const rule = BLENDER_MAT_PBR_RULES[baseName] ?? {
    set: 'metal_gunmetal' as PbrSetName,
    useAlbedo: false,
    normalScale: 0.7,
  };
  const texSet = pbr[rule.set];
  if (!texSet) return;

  if (rule.useAlbedo) {
    std.map = texSet.albedo;
    if (rule.tintHex !== undefined) {
      std.color.setHex(rule.tintHex);
    }
  }
  std.normalMap = texSet.normal;
  std.normalScale = new THREE.Vector2(rule.normalScale, rule.normalScale);
  std.roughnessMap = texSet.roughness;
  if (rule.roughness !== undefined) {
    std.roughness = rule.roughness;
  }
  std.envMapIntensity = 0.95;
  std.needsUpdate = true;
}

export async function loadGameAssets(): Promise<GameAssets> {
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const models = new Map<ModelKey, THREE.Group>();
  const pbr: PbrLibrary = {};

  const loadTex = async (relPath: string, isColor: boolean, repeat = true): Promise<THREE.Texture | null> => {
    try {
      const tex = await texLoader.loadAsync(resolveAssetUrl(relPath));
      if (isColor) {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      if (repeat) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
      }
      tex.needsUpdate = true;
      return tex;
    } catch (err) {
      console.warn(`[Assets] Failed to load texture ${relPath}:`, err);
      return null;
    }
  };

  // 1. Load all 16 PBR texture sets (Albedo + Normal + Roughness) + 6 Cycles VFX textures in parallel
  const pbrPromises = PBR_SET_NAMES.map(async (name) => {
    const [albedo, normal, roughness] = await Promise.all([
      loadTex(`textures/pbr/${name}_albedo.jpg`, true, true),
      loadTex(`textures/pbr/${name}_normal.png`, false, true),
      loadTex(`textures/pbr/${name}_roughness.jpg`, false, true),
    ]);
    if (albedo && normal && roughness) {
      pbr[name] = { albedo, normal, roughness };
    }
  });

  const vfxPromise = Promise.all([
    loadTex('vfx/explosion_flipbook.png', true, false),
    loadTex('vfx/smoke_puff.png', true, false),
    loadTex('vfx/muzzle_flash.png', true, false),
    loadTex('vfx/spark_streak.png', true, false),
    loadTex('vfx/shockwave_ring.png', true, false),
    loadTex('vfx/sand_wisp.png', true, false),
  ]);

  // Wait for PBR sets first so every loaded GLB gets bound immediately
  const [, vfxArr] = await Promise.all([Promise.all(pbrPromises), vfxPromise]);

  // 2. Load all 59 Blender GLBs in parallel & bind full PBR + Normal Maps to every mesh!
  const modelEntries = Object.entries(MODEL_PATHS) as Array<[ModelKey, string]>;
  await Promise.all(
    modelEntries.map(async ([key, relPath]) => {
      try {
        const gltf = await gltfLoader.loadAsync(resolveAssetUrl(relPath));
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              if (mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                bindPbrToGlbMaterial(mat as THREE.MeshStandardMaterial, pbr);
              }
            }
          }
        });
        models.set(key, root);
      } catch (err) {
        console.warn(`[Assets] Failed to load ${relPath}:`, err);
      }
    }),
  );

  const vfx: VfxTextureSet = {
    explosionFlipbook: vfxArr[0],
    smokePuff: vfxArr[1],
    muzzleFlash: vfxArr[2],
    sparkStreak: vfxArr[3],
    shockwaveRing: vfxArr[4],
    sandWisp: vfxArr[5],
  };

  function cloneTexRepeat(tex: THREE.Texture, rx: number, ry: number): THREE.Texture {
    if (rx === 1 && ry === 1) return tex;
    const c = tex.clone();
    c.repeat.set(rx, ry);
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.needsUpdate = true;
    return c;
  }

  return {
    models,
    pbr,
    vfx,
    cloneModel(key, opts) {
      const src = models.get(key);
      if (!src) return null;
      const clone = src.clone(true);
      const castShadow = opts?.castShadow ?? true;
      const receiveShadow = opts?.receiveShadow ?? true;
      const holo = opts?.previewHologram ?? false;
      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = holo ? false : castShadow;
          mesh.receiveShadow = holo ? false : receiveShadow;
          if (holo) {
            mesh.material = previewHoloMat;
          }
        }
      });
      return clone;
    },
    makePbrMaterial(setName, opts) {
      const texSet = pbr[setName];
      const rx = opts?.repeatX ?? 1;
      const ry = opts?.repeatY ?? 1;
      const ns = opts?.normalScale ?? 1.0;
      const useAlbedo = opts?.useAlbedo ?? true;
      const mat = new THREE.MeshStandardMaterial({
        color: opts?.color ?? 0xffffff,
        map: texSet && useAlbedo ? cloneTexRepeat(texSet.albedo, rx, ry) : undefined,
        normalMap: texSet ? cloneTexRepeat(texSet.normal, rx, ry) : undefined,
        normalScale: new THREE.Vector2(ns, ns),
        roughnessMap: texSet ? cloneTexRepeat(texSet.roughness, rx, ry) : undefined,
        roughness: opts?.roughness ?? 1.0,
        metalness: opts?.metalness ?? 0.2,
        side: opts?.side ?? THREE.FrontSide,
        vertexColors: opts?.vertexColors ?? false,
      });
      mat.envMapIntensity = 0.95;
      return mat;
    },
  };
}

/**
 * Loads the Blender Cycles Nishita 32-bit floating-point Desert Sky HDRI (.hdr)
 * and bakes it into a PMREM cubemap for physically-based Image-Based Lighting (IBL)
 * across all metallic, brass, glass, solar, and desert materials.
 */
export async function loadDesertHDRI(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Promise<THREE.Texture> {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  try {
    const hdrLoader = new HDRLoader();
    const hdrTex = await hdrLoader.loadAsync(resolveAssetUrl('env/desert_sky.hdr'));
    hdrTex.mapping = THREE.EquirectangularReflectionMapping;
    const envRT = pmrem.fromEquirectangular(hdrTex);
    hdrTex.dispose();
    pmrem.dispose();

    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;
    return envRT.texture;
  } catch (err) {
    console.warn('[HDRI] Falling back to procedural desert environment:', err);
    pmrem.dispose();
    return applyDesertEnvironment(renderer, scene);
  }
}

/**
 * Fallback procedural golden-hour desert PMREM environment map.
 */
export function applyDesertEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(60, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {},
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      void main() {
        float h = vPos.y;
        vec3 zenith = vec3(0.28, 0.44, 0.66);
        vec3 horizon = vec3(0.95, 0.74, 0.46);
        vec3 sandGround = vec3(0.56, 0.34, 0.17);
        vec3 col = h >= 0.0
          ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.58))
          : mix(horizon, sandGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        vec3 sunDir = normalize(vec3(0.55, 0.62, -0.45));
        float sunAmt = max(dot(normalize(vPos), sunDir), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 36.0) * 3.5;
        col += vec3(1.0, 0.76, 0.42) * pow(sunAmt, 6.0) * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;
  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return envRT.texture;
}
