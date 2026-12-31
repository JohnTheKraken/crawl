export type ThrottleSetting = -1 | 0 | 1 | 2 | 3;

export interface ThrottleSpec {
  level: ThrottleSetting;
  label: string;
  speed: number; // meters per second (deliberately slow and massive)
  fuelPerSecond: number;
}

export const THROTTLE_SPECS: Record<ThrottleSetting, ThrottleSpec> = {
  [-1]: { level: -1, label: 'REV', speed: -1.1, fuelPerSecond: 0.45 },
  0: { level: 0, label: 'STOP', speed: 0, fuelPerSecond: 0 },
  1: { level: 1, label: 'CREEP', speed: 1.8, fuelPerSecond: 0.28 },
  2: { level: 2, label: 'CRUISE', speed: 3.3, fuelPerSecond: 0.62 },
  3: { level: 3, label: 'FLANK', speed: 5.0, fuelPerSecond: 1.25 },
};

export interface MaterialCost {
  scrap?: number;
  timber?: number;
  alloy?: number;
  cloth?: number;
  credits?: number;
  relics?: number;
}

export type FuelMode = 'gasoline' | 'biofuel' | 'solar' | 'fusion';

export interface FuelModeSpec {
  mode: FuelMode;
  name: string;
  shortName: string;
  description: string;
  maxThrottleBase: ThrottleSetting;
  accentHex: string;
}

export const FUEL_MODE_SPECS: Record<FuelMode, FuelModeSpec> = {
  gasoline: {
    mode: 'gasoline',
    name: 'Gasoline Combustion',
    shortName: 'GASOLINE',
    description: 'Standard starting combustion drive. Full throttle range (REV to FLANK), requires scarce scavenged or refined Gasoline.',
    maxThrottleBase: 3,
    accentHex: '#f4c430',
  },
  biofuel: {
    mode: 'biofuel',
    name: 'Bio-Fuel Injector',
    shortName: 'BIO-FUEL',
    description: 'Adapted heavy-fuel manifold burning Bio-Fuel crafted from Desert Timber & Water or salvaged at caravans.',
    maxThrottleBase: 2,
    accentHex: '#69db7c',
  },
  solar: {
    mode: 'solar',
    name: 'Solar Electric Drive',
    shortName: 'SOLAR',
    description: 'Zero-fuel solar crawl! Level 1 Solar Array powers lowest speed (CREEP) in daylight; 2+ Arrays unlock CRUISE & deeper battery reserve.',
    maxThrottleBase: 1,
    accentHex: '#46b6ff',
  },
  fusion: {
    mode: 'fusion',
    name: 'Relic Fusion Drive',
    shortName: 'FUSION',
    description: 'Pre-collapse relic core drive offering ultra-long range across the outer desert basin.',
    maxThrottleBase: 3,
    accentHex: '#ffd75e',
  },
};

export type ModuleType =
  | 'cannon'
  | 'wall'
  | 'house'
  | 'armory'
  | 'smithy'
  | 'solar'
  | 'medbay'
  | 'condenser'
  | 'refinery'
  | 'cargo';

export interface ModuleDefinition {
  type: ModuleType;
  name: string;
  shortName: string;
  category: 'defense' | 'living' | 'crafting' | 'utility';
  description: string;
  cost: MaterialCost;
  buildTime: number; // seconds to construct (~50–70s)
  maxHp: number;
  hullBonus: number;
  fuelCapBonus: number;
  waterCapBonus: number;
  scrapCapBonus: number;
  waterPerMin: number;
  fuelPerMin: number;
  solarWatts: number;
  hullRepairPerMin: number;
  providesShelter: boolean;
  blocksProjectiles: boolean;
  interactPrompt?: string;
  accentHex: string;
}

export const MODULE_DEFS: Record<ModuleType, ModuleDefinition> = {
  cannon: {
    type: 'cannon',
    name: 'Deck Cannon',
    shortName: 'CANNON',
    category: 'defense',
    description:
      'Heavy twin-barrel desert artillery turret. Mount [E] for manual high-explosive shells or leave unmanned for automatic perimeter fire.',
    cost: { scrap: 45, alloy: 12 },
    buildTime: 60,
    maxHp: 210,
    hullBonus: 35,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: false,
    blocksProjectiles: true,
    interactPrompt: '[E] Mount Deck Cannon',
    accentHex: '#e67e22',
  },
  wall: {
    type: 'wall',
    name: 'Bulwark Wall',
    shortName: 'BULWARK',
    category: 'defense',
    description:
      'Tall steel-and-timber defensive rampart. Physically intercepts enemy gunfire to protect you and buildings behind it, plus boosts Hull Armor and storm cover.',
    cost: { scrap: 28, timber: 14 },
    buildTime: 50,
    maxHp: 380,
    hullBonus: 150,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    blocksProjectiles: true,
    accentHex: '#95a5a6',
  },
  house: {
    type: 'house',
    name: 'Crew House',
    shortName: 'HOUSE',
    category: 'living',
    description:
      'Shaded desert quarters with bunk, lantern, and canopy. Rest [E] to recover Health, Hydration, Food stamina & gain a 3-minute Well-Rested recovery bonus.',
    cost: { timber: 24, cloth: 14, scrap: 20 },
    buildTime: 55,
    maxHp: 190,
    hullBonus: 25,
    fuelCapBonus: 0,
    waterCapBonus: 25,
    scrapCapBonus: 40,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    blocksProjectiles: true,
    interactPrompt: '[E] Rest in Crew House (Recovery Bonus)',
    accentHex: '#e8b96a',
  },
  armory: {
    type: 'armory',
    name: 'Armory',
    shortName: 'ARMORY',
    category: 'crafting',
    description:
      'Weaponsmithing bench and ordnance racks. Open [E] to craft upgraded desert weapons (Scattergun, Rail Lance, Plasma Repeater) and ammo from scavenged loot.',
    cost: { scrap: 40, alloy: 16, timber: 10 },
    buildTime: 65,
    maxHp: 220,
    hullBonus: 40,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 50,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    blocksProjectiles: true,
    interactPrompt: '[E] Open Armory — Craft Weapons & Ammo',
    accentHex: '#ff7043',
  },
  smithy: {
    type: 'smithy',
    name: 'Smithy Forge',
    shortName: 'SMITHY',
    category: 'crafting',
    description:
      'Blazing desert anvil and forge. Open [E] to forge personal Armor tiers (damage & storm protection), reinforce Crawler Hull plating, and repair deck buildings.',
    cost: { scrap: 38, alloy: 18, timber: 12 },
    buildTime: 65,
    maxHp: 240,
    hullBonus: 55,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 40,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 18,
    providesShelter: true,
    blocksProjectiles: true,
    interactPrompt: '[E] Open Smithy — Forge Armor & Repairs',
    accentHex: '#ff9800',
  },
  solar: {
    type: 'solar',
    name: 'Solar Panel Array',
    shortName: 'SOLAR',
    category: 'utility',
    description:
      'Photovoltaic desert mirror panels & capacitor bank. Unlocks Solar Electric Drive: 1 Array powers lowest speed (CREEP) with zero gasoline in daylight; 2+ unlock CRUISE!',
    cost: { scrap: 36, alloy: 16, cloth: 8 },
    buildTime: 60,
    maxHp: 145,
    hullBonus: 10,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 1,
    hullRepairPerMin: 0,
    providesShelter: false,
    blocksProjectiles: true,
    interactPrompt: '[E] Switch Engine to Solar Drive',
    accentHex: '#46b6ff',
  },
  medbay: {
    type: 'medbay',
    name: 'Medical Center',
    shortName: 'MEDBAY',
    category: 'living',
    description:
      'Enclosed desert trauma clinic. Interact [E] to restore full health immediately, craft emergency Field Medkits, and shelter safely from storms.',
    cost: { scrap: 40, cloth: 18, timber: 10 },
    buildTime: 65,
    maxHp: 175,
    hullBonus: 20,
    fuelCapBonus: 0,
    waterCapBonus: 15,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    blocksProjectiles: true,
    interactPrompt: '[E] Use Medical Center (Full Heal + Medkit)',
    accentHex: '#e74c3c',
  },
  condenser: {
    type: 'condenser',
    name: 'Moisture Condenser',
    shortName: 'CONDENSER',
    category: 'utility',
    description:
      'Tall vapor-catching sails and cistern tanks. Passively harvests Water from desert air (2x during sandstorms) and refills your canteen [E].',
    cost: { scrap: 35, cloth: 12, timber: 8 },
    buildTime: 60,
    maxHp: 150,
    hullBonus: 15,
    fuelCapBonus: 0,
    waterCapBonus: 65,
    scrapCapBonus: 0,
    waterPerMin: 12,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: false,
    blocksProjectiles: true,
    interactPrompt: '[E] Drink & Refill Water Cistern',
    accentHex: '#3498db',
  },
  refinery: {
    type: 'refinery',
    name: 'Fuel Refinery',
    shortName: 'REFINERY',
    category: 'utility',
    description:
      'Gasoline & Bio-Fuel cracking still. Expands fuel tanks, lets you craft Gasoline from Scrap+Alloy or Bio-Fuel from Timber+Water [E].',
    cost: { scrap: 45, alloy: 12 },
    buildTime: 70,
    maxHp: 180,
    hullBonus: 25,
    fuelCapBonus: 80,
    waterCapBonus: 0,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 2.5, // Scarce trickle — real fuel comes from scavenging or crafting!
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: false,
    blocksProjectiles: true,
    interactPrompt: '[E] Craft Gasoline (14 Scrap+4 Alloy → +24L) / Bio-Fuel',
    accentHex: '#f1c40f',
  },
  cargo: {
    type: 'cargo',
    name: 'Cargo Silo',
    shortName: 'CARGO',
    category: 'utility',
    description:
      'Armored salvage bay with gantry crane. Expands storage caps and yields +25% bonus scavenged materials from every desert cache.',
    cost: { scrap: 35, timber: 14 },
    buildTime: 55,
    maxHp: 220,
    hullBonus: 45,
    fuelCapBonus: 20,
    waterCapBonus: 20,
    scrapCapBonus: 180,
    waterPerMin: 0,
    fuelPerMin: 0,
    solarWatts: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    blocksProjectiles: true,
    accentHex: '#d35400',
  },
};

export const MODULE_ORDER: ModuleType[] = [
  'solar',
  'cannon',
  'wall',
  'house',
  'armory',
  'smithy',
  'refinery',
  'medbay',
  'condenser',
  'cargo',
];

export type WeaponId = 'carbine' | 'scattergun' | 'rail_lance' | 'plasma_repeater';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  description: string;
  damage: number;
  pellets: number;
  spread: number;
  fireRate: number; // seconds between shots
  magSize: number;
  projectileSpeed: number;
  projectileColor: number;
  projectileRadius: number;
  splashRadius: number;
  cost: MaterialCost;
  accentHex: string;
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  carbine: {
    id: 'carbine',
    name: 'Scrap Carbine',
    description: 'Reliable starter wasteland rifle. Balanced range, steady fire rate, and low recoil.',
    damage: 24,
    pellets: 1,
    spread: 0.008,
    fireRate: 0.22,
    magSize: 12,
    projectileSpeed: 145,
    projectileColor: 0xffe066,
    projectileRadius: 0.14,
    splashRadius: 0,
    cost: {},
    accentHex: '#d4a359',
  },
  scattergun: {
    id: 'scattergun',
    name: 'Dune Scattergun',
    description: 'Sawed-off desert flechette shotgun firing 6 pellets per blast. Devastating against Dune Stalkers & Raiders.',
    damage: 14,
    pellets: 6,
    spread: 0.068,
    fireRate: 0.62,
    magSize: 6,
    projectileSpeed: 120,
    projectileColor: 0xffa838,
    projectileRadius: 0.13,
    splashRadius: 0,
    cost: { scrap: 35, alloy: 14, timber: 10 },
    accentHex: '#e67e22',
  },
  rail_lance: {
    id: 'rail_lance',
    name: 'Rail Lance Rifle',
    description: 'Electromagnetic desert sniper lance firing hyper-velocity alloy slugs that punch through Raider Skiffs & Wurms.',
    damage: 78,
    pellets: 1,
    spread: 0.001,
    fireRate: 0.82,
    magSize: 5,
    projectileSpeed: 240,
    projectileColor: 0x4df0ff,
    projectileRadius: 0.18,
    splashRadius: 2.2,
    cost: { scrap: 55, alloy: 28, relics: 1 },
    accentHex: '#46b6ff',
  },
  plasma_repeater: {
    id: 'plasma_repeater',
    name: 'Sun-Core Repeater',
    description: 'Rapid-fire solar-coil carbine spitting superheated plasma bolts with light splash damage.',
    damage: 34,
    pellets: 1,
    spread: 0.016,
    fireRate: 0.14,
    magSize: 20,
    projectileSpeed: 165,
    projectileColor: 0xff5a26,
    projectileRadius: 0.19,
    splashRadius: 1.8,
    cost: { scrap: 70, alloy: 36, relics: 2 },
    accentHex: '#ff5a26',
  },
};

export const WEAPON_ORDER: WeaponId[] = ['carbine', 'scattergun', 'rail_lance', 'plasma_repeater'];

export type ArmorId = 'rags' | 'scrap_vest' | 'sand_cuirass' | 'leviathan_exo';

export interface ArmorSpec {
  id: ArmorId;
  name: string;
  description: string;
  damageReduction: number; // 0..0.65
  maxHealthBonus: number;
  stormResist: number; // 0..0.85
  cost: MaterialCost;
  accentHex: string;
}

export const ARMOR_SPECS: Record<ArmorId, ArmorSpec> = {
  rags: {
    id: 'rags',
    name: 'Drifter Rags',
    description: 'Sun-faded desert cloak offering basic shade but minimal combat protection.',
    damageReduction: 0,
    maxHealthBonus: 0,
    stormResist: 0,
    cost: {},
    accentHex: '#b4a38a',
  },
  scrap_vest: {
    id: 'scrap_vest',
    name: 'Scrap-Plate Vest',
    description: 'Riveted steel chest plates stitched over quilted desert cloth. Reduces damage by 22% and adds +25 Max HP.',
    damageReduction: 0.22,
    maxHealthBonus: 25,
    stormResist: 0.2,
    cost: { scrap: 30, cloth: 14, alloy: 8 },
    accentHex: '#c89b3c',
  },
  sand_cuirass: {
    id: 'sand_cuirass',
    name: 'Sand-Steel Cuirass',
    description: 'Forged alloy desert armor with sealed dust visor. 42% damage reduction, +50 Max HP, and 45% storm protection.',
    damageReduction: 0.42,
    maxHealthBonus: 50,
    stormResist: 0.45,
    cost: { scrap: 50, alloy: 24, cloth: 18 },
    accentHex: '#38e2b5',
  },
  leviathan_exo: {
    id: 'leviathan_exo',
    name: 'Leviathan Exo-Plate',
    description: 'Masterwork smithy-forged relic armor. 60% damage reduction, +85 Max HP, and 80% sandstorm protection.',
    damageReduction: 0.6,
    maxHealthBonus: 85,
    stormResist: 0.8,
    cost: { scrap: 75, alloy: 40, cloth: 22, relics: 1 },
    accentHex: '#ffd75e',
  },
};

export const ARMOR_ORDER: ArmorId[] = ['rags', 'scrap_vest', 'sand_cuirass', 'leviathan_exo'];

export interface ChassisTierSpec {
  tier: number;
  name: string;
  cols: number; // width in 10m tiles (X axis)
  rows: number; // length in 10m tiles (Z axis)
  scrapCost: number;
  creditCost: number;
  relicCost: number;
  baseHull: number;
  baseFuelCap: number;
  baseWaterCap: number;
  baseScrapCap: number;
  speedBonus: number;
  description: string;
}

export const CHASSIS_TIERS: ChassisTierSpec[] = [
  {
    tier: 1,
    name: 'Mk I — Sand Mule (2×2)',
    cols: 2,
    rows: 2,
    scrapCost: 0,
    creditCost: 0,
    relicCost: 0,
    baseHull: 450,
    baseFuelCap: 160,
    baseWaterCap: 120,
    baseScrapCap: 250,
    speedBonus: 1.0,
    description: 'Megalithic 86m × 86m tracked mobile city-block towering 16.5m above the dunes with 14m streets and outer boulevards.',
  },
  {
    tier: 2,
    name: 'Mk II — Dune Barge (3×2)',
    cols: 3,
    rows: 2,
    scrapCost: 130,
    creditCost: 90,
    relicCost: 1,
    baseHull: 680,
    baseFuelCap: 230,
    baseWaterCap: 170,
    baseScrapCap: 420,
    speedBonus: 1.05,
    description: 'Colossal 122m × 86m beam deck with reinforced outer sponsons, wide avenues, and 6 city-block module plots.',
  },
  {
    tier: 3,
    name: 'Mk III — Bastion Crawler (3×3)',
    cols: 3,
    rows: 3,
    scrapCost: 240,
    creditCost: 190,
    relicCost: 2,
    baseHull: 980,
    baseFuelCap: 330,
    baseWaterCap: 240,
    baseScrapCap: 650,
    speedBonus: 1.08,
    description: 'Towering 122m × 122m mobile fortress-city with broad gridded steel avenues and 9 monumental module plots.',
  },
  {
    tier: 4,
    name: 'Mk IV — Dreadnought Platform (4×3)',
    cols: 4,
    rows: 3,
    scrapCost: 390,
    creditCost: 340,
    relicCost: 4,
    baseHull: 1350,
    baseFuelCap: 460,
    baseWaterCap: 320,
    baseScrapCap: 950,
    speedBonus: 1.12,
    description: 'Titanic 158m × 122m tracked citadel dominating the rolling dune horizon.',
  },
  {
    tier: 5,
    name: 'Mk V — Leviathan Sovereign (4×4)',
    cols: 4,
    rows: 4,
    scrapCost: 600,
    creditCost: 550,
    relicCost: 6,
    baseHull: 1850,
    baseFuelCap: 620,
    baseWaterCap: 450,
    baseScrapCap: 1400,
    speedBonus: 1.15,
    description: 'Apex 158m × 158m Traction City-Carrier with 16 modular industrial districts separated by 14m steel avenues.',
  },
];

export const TILE_SIZE = 36; // 300% colossal city-block plot pitch (~14m broad avenues between 2.2x scaled buildings!)
export const DECK_MARGIN = 7.0; // Wide outer perimeter promenade (~14m boardwalk from outer buildings to railing!)
export const DECK_HEIGHT = 16.5; // Towering 16.5m (~5 stories!) above the dunes atop titanic caterpillar treads
export const BOW_APRON = 16.0; // Grand forward Command Bridge deck apron
export const RAMP_LENGTH = 36.0; // Monumental 36m rear hydraulic boarding ramp matching 16.5m elevation
export const RAMP_HALF_WIDTH = 7.5; // 15m-wide grand rear ramp gateway
export const MODULE_SCALE = 2.2; // Industrial building scale factor matching the 300% platform
export const WORLD_RADIUS = 3600; // Vast 7.2km x 7.2km desert expanse (world scale preserved)

export function getDeckHalfWidth(cols: number): number {
  return (cols * TILE_SIZE) / 2 + DECK_MARGIN;
}

export function getDeckHalfLength(rows: number): number {
  return (rows * TILE_SIZE) / 2 + DECK_MARGIN;
}

export interface PlacedModule {
  id: string;
  type: ModuleType;
  col: number;
  row: number;
  rotation: number; // 0, 1, 2, 3 quarter turns
  hp: number;
  maxHp: number;
  cooldown: number;
  buildProgress: number; // seconds constructed so far
  buildDuration: number; // total seconds required (0 = pre-built)
}

export function isModuleComplete(mod: PlacedModule): boolean {
  return mod.buildDuration <= 0 || mod.buildProgress >= mod.buildDuration - 0.001;
}

export type WeatherPhase = 'clear' | 'warning' | 'storm' | 'clearing';

export interface WeatherState {
  phase: WeatherPhase;
  intensity: number; // 0..1
  timeInPhase: number;
  phaseDuration: number;
  windAngle: number;
  stormCount: number;
}

export type POIKind =
  | 'town'
  | 'outpost'
  | 'wreck'
  | 'caravan'
  | 'raid_site'
  | 'fortress'
  | 'cave'
  | 'oasis'
  | 'raider_camp';

export type POIThreatLevel = 'safe' | 'contested' | 'hostile' | 'extreme';

export interface POIClearReward {
  credits: number;
  fuel: number;
  scrap: number;
  relics: number;
  headline: string;
}

export interface POI {
  id: string;
  name: string;
  subtitle: string;
  kind: POIKind;
  x: number;
  z: number;
  radius: number;
  discovered: boolean;
  hostileSite: boolean;
  threatLevel: POIThreatLevel;
  cleared: boolean;
  exploredBonusAwarded?: boolean;
  bossName?: string;
  clearReward: POIClearReward;
  loreNote: string;
  description: string;
}

export type HarvestKind = 'scrap' | 'timber' | 'alloy' | 'cloth' | 'fuel' | 'water' | 'food' | 'relic';

export interface HarvestNode {
  id: string;
  poiId: string | null;
  kind: HarvestKind;
  x: number;
  z: number;
  amount: number;
  harvested: boolean;
  respawnTimer: number;
}

export type QuestId =
  | 'first_crawl'
  | 'scavenge_wrecks'
  | 'forge_gear'
  | 'outpost_trade'
  | 'hunt_threats'
  | 'expand_chassis'
  | 'colossus_tier';

export interface Quest {
  id: QuestId;
  title: string;
  description: string;
  objectiveText: string;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  rewardCredits: number;
  rewardScrap: number;
  rewardFuel: number;
  rewardRelics: number;
}

export interface TradeItem {
  id: string;
  label: string;
  description: string;
  buyPrice: number; // credits to buy
  sellPrice: number; // credits received on sell (0 if not sellable)
  batchAmount: number;
  resource: 'water' | 'food' | 'fuel' | 'biofuel' | 'scrap' | 'timber' | 'alloy' | 'cloth' | 'ammo' | 'medkit' | 'relic';
}

export const TRADE_ITEMS: TradeItem[] = [
  {
    id: 'water_drum',
    label: 'Purified Water (25L)',
    description: 'Clean cistern water for drinking and vast desert crossings.',
    buyPrice: 24,
    sellPrice: 11,
    batchAmount: 25,
    resource: 'water',
  },
  {
    id: 'food_crate',
    label: 'Desert Ration Crate (30)',
    description: 'Preserved expedition rations and dried jerky for your Crawler larder.',
    buyPrice: 26,
    sellPrice: 12,
    batchAmount: 30,
    resource: 'food',
  },
  {
    id: 'gasoline_drum',
    label: 'Gasoline Canister (25L)',
    description: 'Scarce refined wasteland gasoline for your Crawler combustion engine.',
    buyPrice: 44,
    sellPrice: 24,
    batchAmount: 25,
    resource: 'fuel',
  },
  {
    id: 'biofuel_drum',
    label: 'Bio-Fuel Canister (25L)',
    description: 'Alternative plant-oil fuel (requires Bio-Fuel Engine Adapter).',
    buyPrice: 32,
    sellPrice: 16,
    batchAmount: 25,
    resource: 'biofuel',
  },
  {
    id: 'scrap_bundle',
    label: 'Salvage Steel (25)',
    description: 'Structural plating for deck modules, walls, and hull repairs.',
    buyPrice: 26,
    sellPrice: 15,
    batchAmount: 25,
    resource: 'scrap',
  },
  {
    id: 'timber_bundle',
    label: 'Desert Timber (20)',
    description: 'Seasoned planks & framing beams for Houses, Walls, and Bio-Fuel.',
    buyPrice: 24,
    sellPrice: 12,
    batchAmount: 20,
    resource: 'timber',
  },
  {
    id: 'alloy_ingots',
    label: 'Hardened Alloy (12)',
    description: 'Forged desert alloy for Solar Panels, Cannons, Weapons, and Armor.',
    buyPrice: 38,
    sellPrice: 21,
    batchAmount: 12,
    resource: 'alloy',
  },
  {
    id: 'cloth_rolls',
    label: 'Woven Canvas Cloth (15)',
    description: 'Tough desert fabric for Crew Houses, Armor padding, and Sails.',
    buyPrice: 22,
    sellPrice: 11,
    batchAmount: 15,
    resource: 'cloth',
  },
  {
    id: 'ammo_crate',
    label: 'Weapon Rounds (24)',
    description: 'High-velocity brass & coil rounds for your personal weapons.',
    buyPrice: 22,
    sellPrice: 0,
    batchAmount: 24,
    resource: 'ammo',
  },
  {
    id: 'medkit_pack',
    label: 'Field Medkit (+45 HP)',
    description: 'Emergency trauma kit for on-foot survival.',
    buyPrice: 35,
    sellPrice: 0,
    batchAmount: 1,
    resource: 'medkit',
  },
  {
    id: 'old_relic',
    label: 'Old-World Relic',
    description: 'Rare pre-collapse core. Needed for Chassis expansions, Fusion Drive & apex gear.',
    buyPrice: 125,
    sellPrice: 90,
    batchAmount: 1,
    resource: 'relic',
  },
];

export type EnemyKind = 'raider' | 'skiff' | 'stalker' | 'wurm';

export interface EnemyState {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  attackCooldown: number;
  state: 'patrol' | 'chase' | 'attack' | 'burrowed' | 'dead';
  homeX: number;
  homeZ: number;
  hitFlash: number;
  orbitDir: number;
  poiId?: string;
  isBoss?: boolean;
  bossTitle?: string;
}

export interface CrawlerState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  throttle: ThrottleSetting;
  speed: number;
  turnInput: number;
  treadOffset: number;
  tier: number; // 1..5
  cols: number;
  rows: number;
  hull: number;
  maxHull: number;
  // Multi-fuel engine system! Starts on Gasoline; adaptable to Bio-Fuel, Solar Drive, and Fusion
  fuelMode: FuelMode;
  unlockedFuelModes: FuelMode[];
  fuel: number; // Gasoline tank (L)
  maxFuel: number;
  biofuel: number; // Bio-Fuel tank (L)
  maxBiofuel: number;
  solarCharge: number; // Stored solar battery (0..maxSolarCharge)
  maxSolarCharge: number;
  fusionCharge: number; // Relic Fusion cells (0..100)
  waterReserve: number;
  maxWaterReserve: number;
  foodReserve: number;
  maxFoodReserve: number;
  scrap: number;
  maxScrap: number;
  timber: number;
  alloy: number;
  cloth: number;
  credits: number;
  relics: number;
  modules: PlacedModule[];
}

export interface PlayerSurvivalState {
  health: number;
  maxHealth: number;
  hydration: number; // 0..100
  maxHydration: number;
  nutrition: number; // Food / Hunger 0..100
  maxNutrition: number;
  stamina: number; // 0..100
  isSprinting: boolean;
  sprintExhausted: boolean;
  ammo: number;
  magAmmo: number;
  magSize: number;
  medkits: number;
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  equippedArmor: ArmorId;
  unlockedArmors: ArmorId[];
  restedBonusTimer: number;
  onCrawler: boolean;
  sheltered: boolean;
  shelterSource: 'none' | 'indoors' | 'cover' | 'crawler' | 'cave';
  distanceFromCrawler: number;
}

export type ControlMode =
  | 'foot'
  | 'helm'
  | 'cannon'
  | 'build'
  | 'armory'
  | 'smithy'
  | 'inventory'
  | 'trade'
  | 'ledger'
  | 'paused'
  | 'title'
  | 'gameover';

export interface NotificationEntry {
  id: number;
  text: string;
  kind: 'info' | 'warn' | 'good' | 'danger';
  ttl: number;
}

export interface GameStats {
  distanceCrawled: number;
  nodesHarvested: number;
  enemiesDefeated: number;
  poisCleared: number;
  tradesCompleted: number;
  modulesBuilt: number;
  itemsCrafted: number;
  shotsBlockedByWalls: number;
  stormsSurvived: number;
  daysElapsed: number;
}
