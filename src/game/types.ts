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

export type ModuleType =
  | 'cannon'
  | 'wall'
  | 'medbay'
  | 'condenser'
  | 'refinery'
  | 'cargo'
  | 'workshop';

export interface ModuleDefinition {
  type: ModuleType;
  name: string;
  shortName: string;
  description: string;
  scrapCost: number;
  creditCost: number;
  maxHp: number;
  hullBonus: number;
  fuelCapBonus: number;
  waterCapBonus: number;
  scrapCapBonus: number;
  waterPerMin: number;
  fuelPerMin: number;
  hullRepairPerMin: number;
  providesShelter: boolean;
  interactPrompt?: string;
  accentHex: string;
}

export const MODULE_DEFS: Record<ModuleType, ModuleDefinition> = {
  cannon: {
    type: 'cannon',
    name: 'Deck Cannon',
    shortName: 'CANNON',
    description:
      'Heavy desert turret on an armored barbette. Mount [E] for manual artillery or leave unmanned for slower automatic defense.',
    scrapCost: 55,
    creditCost: 0,
    maxHp: 180,
    hullBonus: 30,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 0,
    hullRepairPerMin: 0,
    providesShelter: false,
    interactPrompt: '[E] Mount Deck Cannon',
    accentHex: '#e67e22',
  },
  wall: {
    type: 'wall',
    name: 'Bulwark Wall',
    shortName: 'BULWARK',
    description:
      'Reinforced desert-steel parapet and firing walkway. Greatly boosts hull armor and shields you from gunfire and sandstorms.',
    scrapCost: 35,
    creditCost: 0,
    maxHp: 320,
    hullBonus: 140,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    accentHex: '#95a5a6',
  },
  medbay: {
    type: 'medbay',
    name: 'Medical Center',
    shortName: 'MEDBAY',
    description:
      'Enclosed desert field clinic with shelter canopy. Interact [E] to patch wounds and restore full health, and shelter safely from storms.',
    scrapCost: 65,
    creditCost: 20,
    maxHp: 160,
    hullBonus: 20,
    fuelCapBonus: 0,
    waterCapBonus: 15,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    interactPrompt: '[E] Use Medical Bay (Heal)',
    accentHex: '#e74c3c',
  },
  condenser: {
    type: 'condenser',
    name: 'Moisture Condenser',
    shortName: 'CONDENSER',
    description:
      'Tall vapor-catching sails and cistern tanks. Passively harvests water from desert air (2x during sandstorms) and refills your canteen.',
    scrapCost: 50,
    creditCost: 0,
    maxHp: 140,
    hullBonus: 15,
    fuelCapBonus: 0,
    waterCapBonus: 60,
    scrapCapBonus: 0,
    waterPerMin: 14,
    fuelPerMin: 0,
    hullRepairPerMin: 0,
    providesShelter: false,
    interactPrompt: '[E] Drink & Refill Water',
    accentHex: '#3498db',
  },
  refinery: {
    type: 'refinery',
    name: 'Fuel Refinery',
    shortName: 'REFINERY',
    description:
      'Smokestack cracker unit and reserve tanks. Expands fuel capacity, slowly trickles synthetic diesel, and converts 15 Scrap into 25 Fuel.',
    scrapCost: 60,
    creditCost: 15,
    maxHp: 170,
    hullBonus: 25,
    fuelCapBonus: 90,
    waterCapBonus: 0,
    scrapCapBonus: 0,
    waterPerMin: 0,
    fuelPerMin: 8,
    hullRepairPerMin: 0,
    providesShelter: false,
    interactPrompt: '[E] Refine 15 Scrap → 25 Fuel',
    accentHex: '#f1c40f',
  },
  cargo: {
    type: 'cargo',
    name: 'Cargo Silo',
    shortName: 'CARGO',
    description:
      'Armored salvage bay with gantry crane. Doubles carry margin and grants +25% bonus scrap from every desert wreck you scavenge.',
    scrapCost: 45,
    creditCost: 0,
    maxHp: 210,
    hullBonus: 45,
    fuelCapBonus: 20,
    waterCapBonus: 20,
    scrapCapBonus: 180,
    waterPerMin: 0,
    fuelPerMin: 0,
    hullRepairPerMin: 0,
    providesShelter: true,
    accentHex: '#d35400',
  },
  workshop: {
    type: 'workshop',
    name: 'Repair Workshop',
    shortName: 'WORKSHOP',
    description:
      'Welding gantry and hull-plating rig. Steadily auto-repairs crawler hull armor and lets you weld instant hull patches [E].',
    scrapCost: 75,
    creditCost: 30,
    maxHp: 200,
    hullBonus: 60,
    fuelCapBonus: 0,
    waterCapBonus: 0,
    scrapCapBonus: 60,
    waterPerMin: 0,
    fuelPerMin: 0,
    hullRepairPerMin: 24,
    providesShelter: true,
    interactPrompt: '[E] Weld Hull Patch (10 Scrap → +45 Hull)',
    accentHex: '#1abc9c',
  },
};

export const MODULE_ORDER: ModuleType[] = [
  'cannon',
  'wall',
  'medbay',
  'condenser',
  'refinery',
  'cargo',
  'workshop',
];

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
    baseFuelCap: 140,
    baseWaterCap: 120,
    baseScrapCap: 250,
    speedBonus: 1.0,
    description: 'Compact 20m × 20m twin-track desert rig. Agile enough to slip between dunes.',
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
    baseFuelCap: 210,
    baseWaterCap: 170,
    baseScrapCap: 420,
    speedBonus: 1.05,
    description: 'Expanded 30m × 20m beam deck with reinforced outer sponsons and 6 module bays.',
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
    baseFuelCap: 300,
    baseWaterCap: 240,
    baseScrapCap: 650,
    speedBonus: 1.08,
    description: 'Towering 30m × 30m mobile fortress with 9 full-scale module plots.',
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
    baseFuelCap: 420,
    baseWaterCap: 320,
    baseScrapCap: 950,
    speedBonus: 1.12,
    description: 'Colossal 40m × 30m tracked citadel dominating the salt horizon.',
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
    baseFuelCap: 560,
    baseWaterCap: 450,
    baseScrapCap: 1400,
    speedBonus: 1.15,
    description: 'Apex 40m × 40m desert city-carrier with 16 modular building blocks.',
  },
];

export const TILE_SIZE = 10; // 10m x 10m per building module slot!
export const DECK_HEIGHT = 4.4; // 4.4m above desert floor atop giant treads
export const WORLD_RADIUS = 760; // Playable basin radius (~1520m across)

export interface PlacedModule {
  id: string;
  type: ModuleType;
  col: number;
  row: number;
  rotation: number; // 0, 1, 2, 3 quarter turns
  hp: number;
  maxHp: number;
  cooldown: number;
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

export type POIKind = 'outpost' | 'wreck' | 'oasis' | 'raider_camp';

export interface POI {
  id: string;
  name: string;
  kind: POIKind;
  x: number;
  z: number;
  radius: number;
  discovered: boolean;
  cleared?: boolean;
  description: string;
}

export type HarvestKind = 'scrap' | 'fuel' | 'water' | 'relic';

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
  | 'outpost_trade'
  | 'expand_chassis'
  | 'hunt_threats'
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
  resource: 'water' | 'fuel' | 'scrap' | 'ammo' | 'medkit' | 'relic';
}

export const TRADE_ITEMS: TradeItem[] = [
  {
    id: 'water_drum',
    label: 'Purified Water (25L)',
    description: 'Clean cistern water for drinking and long foot expeditions.',
    buyPrice: 22,
    sellPrice: 10,
    batchAmount: 25,
    resource: 'water',
  },
  {
    id: 'diesel_drum',
    label: 'Diesel Fuel (30L)',
    description: 'Heavy crawler-grade desert diesel.',
    buyPrice: 28,
    sellPrice: 14,
    batchAmount: 30,
    resource: 'fuel',
  },
  {
    id: 'scrap_bundle',
    label: 'Salvage Steel (25)',
    description: 'Structural plating for deck modules and hull repairs.',
    buyPrice: 30,
    sellPrice: 18,
    batchAmount: 25,
    resource: 'scrap',
  },
  {
    id: 'ammo_crate',
    label: 'Carbine Rounds (24)',
    description: 'High-velocity brass cartridges for your Scrap Carbine.',
    buyPrice: 20,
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
    description: 'Rare pre-collapse core. Needed for Chassis expansions or sold for high credits.',
    buyPrice: 120,
    sellPrice: 85,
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
  fuel: number;
  maxFuel: number;
  waterReserve: number;
  maxWaterReserve: number;
  scrap: number;
  maxScrap: number;
  credits: number;
  relics: number;
  modules: PlacedModule[];
}

export interface PlayerSurvivalState {
  health: number;
  maxHealth: number;
  hydration: number; // 0..100
  maxHydration: number;
  stamina: number; // 0..100
  ammo: number;
  magAmmo: number;
  magSize: number;
  medkits: number;
  onCrawler: boolean;
  sheltered: boolean;
  distanceFromCrawler: number;
}

export type ControlMode = 'foot' | 'helm' | 'cannon' | 'build' | 'trade' | 'ledger' | 'paused' | 'title' | 'gameover';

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
  tradesCompleted: number;
  modulesBuilt: number;
  stormsSurvived: number;
  daysElapsed: number;
}
