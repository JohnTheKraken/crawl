import {
  buildWorldStaticColliders,
  checkWindShelter,
  resolveCircleVsStaticCollider,
  SolidCollider,
} from './collision';
import {
  autoAddItemToContainer,
  BackpackContainer,
  createBackpack,
  DeployedBackpack,
  getContainerWeight,
  GRID_ITEM_SPECS,
  GridContainer,
  GridItemKind,
} from './inventory';
import { createInitialHarvestNodes, createInitialPOIs, getCrawlerSlopeAngles, getTerrainHeight } from './terrain';
import {
  ARMOR_SPECS,
  ArmorId,
  BOW_APRON,
  CHASSIS_TIERS,
  CrawlerState,
  DECK_HEIGHT,
  FUEL_MODE_SPECS,
  FuelMode,
  GameStats,
  getDeckHalfLength,
  getDeckHalfWidth,
  HarvestNode,
  isModuleComplete,
  MaterialCost,
  MODULE_DEFS,
  ModuleType,
  NotificationEntry,
  PlacedModule,
  PlayerSurvivalState,
  POI,
  Quest,
  QuestId,
  THROTTLE_SPECS,
  ThrottleSetting,
  TILE_SIZE,
  TRADE_ITEMS,
  WEAPON_SPECS,
  WeaponId,
  WeatherState,
  WORLD_RADIUS,
} from './types';

export interface SimActionResult {
  ok: boolean;
  message: string;
}

export interface BannerAlert {
  title: string;
  subtitle: string;
  kind: 'victory' | 'build' | 'explore';
  ttl: number;
}

export function formatMaterialCost(cost: MaterialCost): string {
  const parts: string[] = [];
  if (cost.scrap) parts.push(`${cost.scrap} Scrap`);
  if (cost.timber) parts.push(`${cost.timber} Timber`);
  if (cost.alloy) parts.push(`${cost.alloy} Alloy`);
  if (cost.cloth) parts.push(`${cost.cloth} Cloth`);
  if (cost.credits) parts.push(`${cost.credits} Cr`);
  if (cost.relics) parts.push(`${cost.relics} Relic`);
  return parts.length > 0 ? parts.join(' · ') : 'Free';
}

export function createInitialQuests(): Quest[] {
  return [
    {
      id: 'first_crawl',
      title: 'Awaken the Crawler',
      description: 'Walk onto an empty deck plot [E] or open Deck Architect [B] and construct your first building.',
      objectiveText: 'Build 1 structure on a Crawler deck plot',
      progress: 0,
      target: 1,
      completed: false,
      claimed: false,
      rewardCredits: 60,
      rewardScrap: 40,
      rewardFuel: 25,
      rewardRelics: 0,
    },
    {
      id: 'scavenge_wrecks',
      title: 'Dune Scavenger',
      description: 'Venture off-deck onto the dunes to scavenge Scrap, Timber, Alloy, and Cloth caches for building and crafting.',
      objectiveText: 'Harvest 4 desert resource caches',
      progress: 0,
      target: 4,
      completed: false,
      claimed: false,
      rewardCredits: 95,
      rewardScrap: 55,
      rewardFuel: 30,
      rewardRelics: 1,
    },
    {
      id: 'forge_gear',
      title: 'Arms & Iron',
      description: 'Construct an Armory or Smithy on your deck and craft a new weapon or piece of desert armor.',
      objectiveText: 'Craft 1 weapon or armor piece at an Armory or Smithy',
      progress: 0,
      target: 1,
      completed: false,
      claimed: false,
      rewardCredits: 110,
      rewardScrap: 50,
      rewardFuel: 25,
      rewardRelics: 1,
    },
    {
      id: 'outpost_trade',
      title: 'Caravan Broker',
      description: 'Steer toward Rustgate Bazaar (NE beacon) or any desert outpost and complete a trade with the broker.',
      objectiveText: 'Complete 1 trade at an Outpost',
      progress: 0,
      target: 1,
      completed: false,
      claimed: false,
      rewardCredits: 80,
      rewardScrap: 40,
      rewardFuel: 35,
      rewardRelics: 0,
    },
    {
      id: 'hunt_threats',
      title: 'Desert Teeth',
      description: 'Defend your mobile base from Desert Raiders and Dune Stalkers using crafted weapons or Deck Cannons.',
      objectiveText: 'Defeat 4 Raiders or Desert Creatures',
      progress: 0,
      target: 4,
      completed: false,
      claimed: false,
      rewardCredits: 130,
      rewardScrap: 75,
      rewardFuel: 35,
      rewardRelics: 1,
    },
    {
      id: 'expand_chassis',
      title: 'Expand the Beast',
      description: 'Gather Scrap, Credits, and an Old-World Relic to widen your 2×2 deck into a 3×2 Mk II Dune Barge.',
      objectiveText: 'Upgrade Crawler Chassis to Mk II (3×2)',
      progress: 0,
      target: 1,
      completed: false,
      claimed: false,
      rewardCredits: 160,
      rewardScrap: 90,
      rewardFuel: 50,
      rewardRelics: 1,
    },
    {
      id: 'colossus_tier',
      title: 'Bastion of the Sands',
      description: 'Continue scavenging, crafting, and trading until your rig grows into a 3×3 Mk III Bastion Crawler.',
      objectiveText: 'Upgrade Crawler Chassis to Mk III (3×3)',
      progress: 0,
      target: 1,
      completed: false,
      claimed: false,
      rewardCredits: 300,
      rewardScrap: 140,
      rewardFuel: 80,
      rewardRelics: 2,
    },
  ];
}

export class GameSimulation {
  crawler: CrawlerState;
  player: PlayerSurvivalState;
  weather: WeatherState;
  pois: POI[];
  nodes: HarvestNode[];
  worldColliders: SolidCollider[];
  pockets: GridContainer;
  wornBackpack: BackpackContainer | null;
  deployedBackpacks: DeployedBackpack[];
  nodeContainers = new Map<string, GridContainer>();
  quests: Quest[];
  stats: GameStats;
  notifications: NotificationEntry[] = [];
  bannerAlert: BannerAlert | null = null;
  activeBuildModuleId: string | null = null;
  timeOfDay = 0.28; // 0..1 (0.28 = crisp golden desert morning)
  private nextModuleSeq = 1;
  private nextNotifId = 1;
  private hullRepairCarry = 0;

  constructor() {
    this.pois = createInitialPOIs();
    this.nodes = createInitialHarvestNodes(this.pois);
    this.worldColliders = buildWorldStaticColliders(this.pois, getTerrainHeight);
    this.quests = createInitialQuests();

    // Tarkov-style 4x1 tactical rig pockets + wearable/deployable 5x4 Scavenger Field Pack
    this.pockets = {
      id: 'pockets',
      name: 'Belt Pockets (4×1)',
      cols: 4,
      rows: 1,
      items: [],
    };
    autoAddItemToContainer(this.pockets, 'canteen', 1);
    autoAddItemToContainer(this.pockets, 'ammo', 12);

    this.wornBackpack = createBackpack('scavenger', 'Your Pack');
    autoAddItemToContainer(this.wornBackpack, 'medkit', 1);
    autoAddItemToContainer(this.wornBackpack, 'food', 20);
    autoAddItemToContainer(this.wornBackpack, 'canteen', 1);

    // Spawn 4 abandoned desert backpacks at major 7.2 km POIs (Caravan, Bandit Camp, Ironspire Free City, Citadel!)
    this.deployedBackpacks = [];
    this.spawnAbandonedPack('scavenger', "Caravan Scout's Pack", -252, -272, [
      ['fuel', 18],
      ['food', 24],
      ['alloy', 10],
      ['medkit', 1],
    ]);
    this.spawnAbandonedPack('hauler', "Raider Captain's Pack", -1172, 2012, [
      ['fuel', 26],
      ['alloy', 18],
      ['cloth', 16],
      ['ammo', 24],
      ['relic', 1],
    ]);
    this.spawnAbandonedPack('hauler', "Ironspire Merchant's Pack", 1502, -572, [
      ['fuel', 22],
      ['food', 28],
      ['alloy', 16],
      ['cloth', 18],
      ['medkit', 1],
    ]);
    this.spawnAbandonedPack('expedition', 'Citadel Expedition Pack', -1532, -2190, [
      ['relic', 1],
      ['fuel', 30],
      ['alloy', 24],
      ['food', 30],
      ['water', 30],
      ['medkit', 2],
    ]);

    this.stats = {
      distanceCrawled: 0,
      nodesHarvested: 0,
      enemiesDefeated: 0,
      poisCleared: 0,
      tradesCompleted: 0,
      modulesBuilt: 0,
      itemsCrafted: 0,
      shotsBlockedByWalls: 0,
      stormsSurvived: 0,
      daysElapsed: 1,
    };

    const starterTier = CHASSIS_TIERS[0];
    const slope = getCrawlerSlopeAngles(
      0,
      0,
      0,
      getDeckHalfLength(starterTier.rows),
      getDeckHalfWidth(starterTier.cols),
    );

    this.crawler = {
      x: 0,
      y: slope.centerY,
      z: 0,
      yaw: 0,
      pitch: slope.pitch,
      roll: slope.roll,
      throttle: 0,
      speed: 0,
      turnInput: 0,
      treadOffset: 0,
      tier: 1,
      cols: starterTier.cols,
      rows: starterTier.rows,
      hull: starterTier.baseHull,
      maxHull: starterTier.baseHull,
      fuelMode: 'gasoline',
      unlockedFuelModes: ['gasoline'],
      fuel: 65, // Scarce starting Gasoline — ration throttle, scavenge caravans, craft fuel, or build Solar Panels!
      maxFuel: starterTier.baseFuelCap,
      biofuel: 0,
      maxBiofuel: 120,
      solarCharge: 0,
      maxSolarCharge: 0,
      fusionCharge: 0,
      waterReserve: 65,
      maxWaterReserve: starterTier.baseWaterCap,
      foodReserve: 55,
      maxFoodReserve: 120,
      scrap: 85,
      maxScrap: starterTier.baseScrapCap,
      timber: 38,
      alloy: 22,
      cloth: 24,
      credits: 65,
      relics: 0,
      modules: [],
    };

    // Starter Moisture Condenser on plot (0, 0) arrives pre-built, leaving 3 plots open on the 2x2 platform
    this.crawler.modules.push({
      id: `mod_${this.nextModuleSeq++}`,
      type: 'condenser',
      col: 0,
      row: 0,
      rotation: 0,
      hp: MODULE_DEFS.condenser.maxHp,
      maxHp: MODULE_DEFS.condenser.maxHp,
      cooldown: 0,
      buildProgress: MODULE_DEFS.condenser.buildTime,
      buildDuration: MODULE_DEFS.condenser.buildTime,
    });
    this.recomputeCrawlerCapacities(true);

    this.player = {
      health: 100,
      maxHealth: 100,
      hydration: 92,
      maxHydration: 100,
      nutrition: 90,
      maxNutrition: 100,
      stamina: 100,
      isSprinting: false,
      sprintExhausted: false,
      ammo: 48,
      magAmmo: WEAPON_SPECS.carbine.magSize,
      magSize: WEAPON_SPECS.carbine.magSize,
      medkits: 1,
      equippedWeapon: 'carbine',
      unlockedWeapons: ['carbine'],
      equippedArmor: 'rags',
      unlockedArmors: ['rags'],
      restedBonusTimer: 0,
      onCrawler: true,
      sheltered: false,
      shelterSource: 'none',
      distanceFromCrawler: 0,
    };

    this.weather = {
      phase: 'clear',
      intensity: 0,
      timeInPhase: 0,
      phaseDuration: 155,
      windAngle: 0.7,
      stormCount: 0,
    };
  }

  pushNotification(text: string, kind: NotificationEntry['kind'] = 'info', ttl = 5.0): void {
    this.notifications.push({
      id: this.nextNotifId++,
      text,
      kind,
      ttl,
    });
    if (this.notifications.length > 5) {
      this.notifications.shift();
    }
  }

  getChassisSpec(tier = this.crawler.tier) {
    return CHASSIS_TIERS[Math.max(0, Math.min(CHASSIS_TIERS.length - 1, tier - 1))];
  }

  getNextChassisSpec() {
    if (this.crawler.tier >= CHASSIS_TIERS.length) return null;
    return CHASSIS_TIERS[this.crawler.tier];
  }

  canAfford(cost: MaterialCost): SimActionResult {
    const missing: string[] = [];
    if (cost.scrap && this.crawler.scrap < cost.scrap) missing.push(`${cost.scrap} Scrap`);
    if (cost.timber && this.crawler.timber < cost.timber) missing.push(`${cost.timber} Timber`);
    if (cost.alloy && this.crawler.alloy < cost.alloy) missing.push(`${cost.alloy} Alloy`);
    if (cost.cloth && this.crawler.cloth < cost.cloth) missing.push(`${cost.cloth} Cloth`);
    if (cost.credits && this.crawler.credits < cost.credits) missing.push(`${cost.credits} Credits`);
    if (cost.relics && this.crawler.relics < cost.relics) missing.push(`${cost.relics} Relic(s)`);
    if (missing.length > 0) {
      return { ok: false, message: `Need ${missing.join(', ')}.` };
    }
    return { ok: true, message: 'Resources ready.' };
  }

  spendCost(cost: MaterialCost): void {
    if (cost.scrap) this.crawler.scrap -= cost.scrap;
    if (cost.timber) this.crawler.timber -= cost.timber;
    if (cost.alloy) this.crawler.alloy -= cost.alloy;
    if (cost.cloth) this.crawler.cloth -= cost.cloth;
    if (cost.credits) this.crawler.credits -= cost.credits;
    if (cost.relics) this.crawler.relics -= cost.relics;
  }

  recomputeCrawlerCapacities(clampCurrent = false): void {
    const spec = this.getChassisSpec();
    let maxHull = spec.baseHull;
    let maxFuel = spec.baseFuelCap;
    let maxWater = spec.baseWaterCap;
    let maxScrap = spec.baseScrapCap;
    let solarCount = 0;

    for (const mod of this.crawler.modules) {
      if (!isModuleComplete(mod)) continue;
      const def = MODULE_DEFS[mod.type];
      maxHull += def.hullBonus;
      maxFuel += def.fuelCapBonus;
      maxWater += def.waterCapBonus;
      maxScrap += def.scrapCapBonus;
      if (def.solarWatts > 0) solarCount += def.solarWatts;
    }

    const hullDelta = maxHull - this.crawler.maxHull;
    this.crawler.maxHull = maxHull;
    this.crawler.maxFuel = maxFuel;
    this.crawler.maxWaterReserve = maxWater;
    this.crawler.maxScrap = maxScrap;
    this.crawler.maxSolarCharge = solarCount * 60;

    if (solarCount > 0 && !this.crawler.unlockedFuelModes.includes('solar')) {
      this.crawler.unlockedFuelModes.push('solar');
      this.crawler.solarCharge = Math.max(this.crawler.solarCharge, 25); // Initial capacitor charge
      this.pushNotification(
        'SOLAR DRIVE UNLOCKED! Press [V] at Helm or Engine Bay to crawl at Level 1 (CREEP) using sunlight!',
        'good',
        6.5,
      );
    } else if (solarCount === 0 && this.crawler.fuelMode === 'solar') {
      this.crawler.fuelMode = 'gasoline';
      this.crawler.solarCharge = 0;
    }

    if (hullDelta > 0) {
      this.crawler.hull = Math.min(maxHull, this.crawler.hull + hullDelta);
    }
    if (clampCurrent) {
      this.crawler.hull = Math.min(this.crawler.hull, maxHull);
      this.crawler.fuel = Math.min(this.crawler.fuel, maxFuel);
      this.crawler.waterReserve = Math.min(this.crawler.waterReserve, maxWater);
      this.crawler.scrap = Math.min(this.crawler.scrap, maxScrap);
      this.crawler.solarCharge = Math.min(this.crawler.solarCharge, this.crawler.maxSolarCharge);
    }
  }

  /**
   * Convert a grid plot (col, row) to Crawler-local coordinates (x, y, z).
   */
  getTileLocalCenter(col: number, row: number): { lx: number; ly: number; lz: number } {
    const deckW = this.crawler.cols * TILE_SIZE;
    const deckL = this.crawler.rows * TILE_SIZE;
    const lx = -deckW / 2 + (col + 0.5) * TILE_SIZE;
    const lz = -deckL / 2 + (row + 0.5) * TILE_SIZE;
    return { lx, ly: DECK_HEIGHT, lz };
  }

  /**
   * Convert Crawler-local (lx, lz) into a deck plot index if standing on the plot's buildable pad
   * (returns null while walking down the central deck streets or outer perimeter promenade!).
   */
  getTileAtLocal(lx: number, lz: number): { col: number; row: number } | null {
    const gridW = this.crawler.cols * TILE_SIZE;
    const gridL = this.crawler.rows * TILE_SIZE;
    const col = Math.floor((lx + gridW / 2) / TILE_SIZE);
    const row = Math.floor((lz + gridL / 2) / TILE_SIZE);
    if (col < 0 || col >= this.crawler.cols || row < 0 || row >= this.crawler.rows) {
      return null;
    }
    const center = this.getTileLocalCenter(col, row);
    const padHalf = TILE_SIZE / 2 - 4.5; // 13.5m pad radius leaving massive 14m walkable avenues between plots
    if (Math.abs(lx - center.lx) > padHalf || Math.abs(lz - center.lz) > padHalf) {
      return null;
    }
    return { col, row };
  }

  localToWorld(lx: number, ly: number, lz: number): { x: number; y: number; z: number } {
    const cosY = Math.cos(this.crawler.yaw);
    const sinY = Math.sin(this.crawler.yaw);
    const wx = this.crawler.x + lx * cosY + lz * sinY;
    const wz = this.crawler.z - lx * sinY + lz * cosY;
    const wy = this.crawler.y + ly;
    return { x: wx, y: wy, z: wz };
  }

  worldToLocal(wx: number, wy: number, wz: number): { lx: number; ly: number; lz: number } {
    const dx = wx - this.crawler.x;
    const dz = wz - this.crawler.z;
    const cosY = Math.cos(this.crawler.yaw);
    const sinY = Math.sin(this.crawler.yaw);
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    const ly = wy - this.crawler.y;
    return { lx, ly, lz };
  }

  getModuleAt(col: number, row: number): PlacedModule | undefined {
    return this.crawler.modules.find((m) => m.col === col && m.row === row);
  }

  canPlaceModule(type: ModuleType, col: number, row: number): SimActionResult {
    if (col < 0 || col >= this.crawler.cols || row < 0 || row >= this.crawler.rows) {
      return { ok: false, message: 'Outside current chassis grid.' };
    }
    if (this.getModuleAt(col, row)) {
      return { ok: false, message: 'Deck plot is already occupied.' };
    }
    return this.canAfford(MODULE_DEFS[type].cost);
  }

  placeModule(type: ModuleType, col: number, row: number, rotation = 0, instant = false): SimActionResult {
    const check = this.canPlaceModule(type, col, row);
    if (!check.ok) return check;

    const def = MODULE_DEFS[type];
    this.spendCost(def.cost);

    const startHp = instant ? def.maxHp : Math.max(25, Math.round(def.maxHp * 0.25));
    const placed: PlacedModule = {
      id: `mod_${this.nextModuleSeq++}`,
      type,
      col,
      row,
      rotation: ((rotation % 4) + 4) % 4,
      hp: startHp,
      maxHp: def.maxHp,
      cooldown: 0,
      buildProgress: instant ? def.buildTime : 0,
      buildDuration: def.buildTime,
    };
    this.crawler.modules.push(placed);
    if (instant) {
      this.stats.modulesBuilt += 1;
      this.recomputeCrawlerCapacities(false);
      this.advanceQuest('first_crawl', 1);
      this.pushNotification(`Constructed ${def.name} on Plot [${col + 1},${row + 1}]`, 'good');
      return { ok: true, message: `Built ${def.name}.` };
    }
    this.pushNotification(
      `BLUEPRINT LAID: ${def.name} on Plot [${col + 1},${row + 1}] — Walk to scaffold & press [E] to construct (${def.buildTime}s)`,
      'info',
      6.5,
    );
    return { ok: true, message: `Blueprint laid for ${def.name} (${def.buildTime}s build time).` };
  }

  advanceModuleConstruction(
    moduleId: string,
    dt: number,
  ): { ok: boolean; completed: boolean; progressPct: number; remainingSec: number } {
    const mod = this.crawler.modules.find((m) => m.id === moduleId);
    if (!mod || isModuleComplete(mod)) {
      if (this.activeBuildModuleId === moduleId) this.activeBuildModuleId = null;
      return { ok: false, completed: false, progressPct: 100, remainingSec: 0 };
    }
    const safeDt = Math.max(0, dt);
    const prevFrac = mod.buildDuration > 0 ? mod.buildProgress / mod.buildDuration : 1;
    mod.buildProgress = Math.min(mod.buildDuration, mod.buildProgress + safeDt);
    const frac = mod.buildDuration > 0 ? mod.buildProgress / mod.buildDuration : 1;
    const hpGain = Math.max(0, (frac - prevFrac) * mod.maxHp * 0.75);
    mod.hp = Math.min(mod.maxHp, mod.hp + hpGain);

    if (isModuleComplete(mod)) {
      mod.buildProgress = mod.buildDuration;
      mod.hp = mod.maxHp;
      if (this.activeBuildModuleId === moduleId) this.activeBuildModuleId = null;
      const def = MODULE_DEFS[mod.type];
      this.stats.modulesBuilt += 1;
      this.recomputeCrawlerCapacities(false);
      this.advanceQuest('first_crawl', 1);
      this.bannerAlert = {
        title: `CONSTRUCTION COMPLETE`,
        subtitle: `${def.name} on Plot [${mod.col + 1},${mod.row + 1}] is now ONLINE!`,
        kind: 'build',
        ttl: 5.0,
      };
      this.pushNotification(`★ COMPLETED ${def.name} on Plot [${mod.col + 1},${mod.row + 1}]!`, 'good', 6.0);
      return { ok: true, completed: true, progressPct: 100, remainingSec: 0 };
    }

    return {
      ok: true,
      completed: false,
      progressPct: Math.round(frac * 100),
      remainingSec: Math.max(0, mod.buildDuration - mod.buildProgress),
    };
  }

  dismantleModule(col: number, row: number): SimActionResult {
    const idx = this.crawler.modules.findIndex((m) => m.col === col && m.row === row);
    if (idx === -1) return { ok: false, message: 'No building on that plot.' };
    const mod = this.crawler.modules[idx];
    const def = MODULE_DEFS[mod.type];
    const complete = isModuleComplete(mod);
    if (this.activeBuildModuleId === mod.id) {
      this.activeBuildModuleId = null;
    }
    this.crawler.modules.splice(idx, 1);

    // 100% refund when canceling an unfinished blueprint, 65% when dismantling a finished building
    const refundRate = complete ? 0.65 : 1.0;
    const refundScrap = Math.round((def.cost.scrap ?? 0) * refundRate);
    const refundTimber = Math.round((def.cost.timber ?? 0) * refundRate);
    const refundAlloy = Math.round((def.cost.alloy ?? 0) * refundRate);
    const refundCloth = Math.round((def.cost.cloth ?? 0) * refundRate);

    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + refundScrap);
    this.crawler.timber += refundTimber;
    this.crawler.alloy += refundAlloy;
    this.crawler.cloth += refundCloth;

    this.recomputeCrawlerCapacities(true);
    this.pushNotification(
      complete
        ? `Dismantled ${def.name} (65% materials recovered)`
        : `Canceled ${def.name} blueprint (100% materials refunded)`,
      'info',
    );
    return {
      ok: true,
      message: complete ? `Recovered materials from ${def.name}.` : `Refunded 100% materials for ${def.name}.`,
    };
  }

  damageModule(moduleId: string, amount: number): { destroyed: boolean; wasWall: boolean } {
    const idx = this.crawler.modules.findIndex((m) => m.id === moduleId);
    if (idx === -1 || amount <= 0) return { destroyed: false, wasWall: false };
    const mod = this.crawler.modules[idx];
    const wasWall = mod.type === 'wall' && isModuleComplete(mod);
    if (wasWall) {
      this.stats.shotsBlockedByWalls += 1;
    }
    mod.hp = Math.max(0, mod.hp - amount);
    if (mod.hp <= 0) {
      const def = MODULE_DEFS[mod.type];
      if (this.activeBuildModuleId === mod.id) this.activeBuildModuleId = null;
      this.crawler.modules.splice(idx, 1);
      this.recomputeCrawlerCapacities(true);
      this.pushNotification(`${def.name} on Plot [${mod.col + 1},${mod.row + 1}] was DESTROYED!`, 'danger', 6.0);
      return { destroyed: true, wasWall };
    }
    return { destroyed: false, wasWall };
  }

  repairAllModules(): SimActionResult {
    let missingHp = 0;
    for (const mod of this.crawler.modules) {
      if (!isModuleComplete(mod)) continue;
      missingHp += Math.max(0, mod.maxHp - mod.hp);
    }
    if (missingHp <= 0.5) {
      return { ok: false, message: 'All completed deck buildings and walls are at 100% integrity.' };
    }
    const scrapCost = Math.max(5, Math.ceil(missingHp / 18));
    if (this.crawler.scrap < scrapCost) {
      return { ok: false, message: `Need ${scrapCost} Scrap to repair all damaged structures.` };
    }
    this.crawler.scrap -= scrapCost;
    for (const mod of this.crawler.modules) {
      if (isModuleComplete(mod)) mod.hp = mod.maxHp;
    }
    this.pushNotification(`Repaired all deck walls & buildings (-${scrapCost} Scrap)`, 'good');
    return { ok: true, message: 'All structures repaired.' };
  }

  // --- Armory Weapon Crafting ---
  craftWeapon(id: WeaponId): SimActionResult {
    if (this.player.unlockedWeapons.includes(id)) {
      return this.equipWeapon(id);
    }
    const spec = WEAPON_SPECS[id];
    const check = this.canAfford(spec.cost);
    if (!check.ok) return check;

    this.spendCost(spec.cost);
    this.player.unlockedWeapons.push(id);
    this.stats.itemsCrafted += 1;
    this.advanceQuest('forge_gear', 1);
    this.equipWeapon(id);
    this.player.ammo += spec.magSize * 2;
    this.pushNotification(`ARMORY: Crafted & equipped ${spec.name}!`, 'good', 5.5);
    return { ok: true, message: `Crafted ${spec.name}!` };
  }

  equipWeapon(id: WeaponId): SimActionResult {
    if (!this.player.unlockedWeapons.includes(id)) {
      return { ok: false, message: 'Craft this weapon at an Armory first.' };
    }
    const spec = WEAPON_SPECS[id];
    this.player.equippedWeapon = id;
    this.player.magSize = spec.magSize;
    this.player.magAmmo = Math.min(spec.magSize, Math.max(this.player.magAmmo, spec.magSize));
    return { ok: true, message: `Equipped ${spec.name}.` };
  }

  craftAmmoBatch(): SimActionResult {
    const cost: MaterialCost = { scrap: 10, alloy: 4 };
    const check = this.canAfford(cost);
    if (!check.ok) return check;
    this.spendCost(cost);
    this.player.ammo += 24;
    this.stats.itemsCrafted += 1;
    this.pushNotification('ARMORY: Pressed +24 Weapon Rounds', 'good', 3.5);
    return { ok: true, message: 'Crafted +24 rounds.' };
  }

  // --- Smithy Armor & Hull Forging ---
  craftArmor(id: ArmorId): SimActionResult {
    if (this.player.unlockedArmors.includes(id)) {
      return this.equipArmor(id);
    }
    const spec = ARMOR_SPECS[id];
    const check = this.canAfford(spec.cost);
    if (!check.ok) return check;

    this.spendCost(spec.cost);
    this.player.unlockedArmors.push(id);
    this.stats.itemsCrafted += 1;
    this.advanceQuest('forge_gear', 1);
    this.equipArmor(id);
    this.pushNotification(`SMITHY: Forged & equipped ${spec.name}!`, 'good', 5.5);
    return { ok: true, message: `Forged ${spec.name}!` };
  }

  equipArmor(id: ArmorId): SimActionResult {
    if (!this.player.unlockedArmors.includes(id)) {
      return { ok: false, message: 'Forge this armor at a Smithy first.' };
    }
    const prevMax = this.player.maxHealth;
    const spec = ARMOR_SPECS[id];
    this.player.equippedArmor = id;
    this.player.maxHealth = 100 + spec.maxHealthBonus;
    const delta = this.player.maxHealth - prevMax;
    if (delta > 0) {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + delta);
    } else {
      this.player.health = Math.min(this.player.maxHealth, this.player.health);
    }
    return { ok: true, message: `Equipped ${spec.name}.` };
  }

  forgeHullPlating(): SimActionResult {
    if (this.crawler.hull >= this.crawler.maxHull - 0.5) {
      return { ok: false, message: 'Crawler hull is already at 100%.' };
    }
    const cost: MaterialCost = { scrap: 14, alloy: 5 };
    const check = this.canAfford(cost);
    if (!check.ok) return check;
    this.spendCost(cost);
    this.crawler.hull = Math.min(this.crawler.maxHull, this.crawler.hull + 95);
    this.stats.itemsCrafted += 1;
    this.pushNotification('SMITHY: Forged & welded Reinforced Hull Plating (+95 Hull)', 'good', 4.0);
    return { ok: true, message: '+95 Hull forged.' };
  }

  canUpgradeChassis(): SimActionResult {
    const next = this.getNextChassisSpec();
    if (!next) return { ok: false, message: 'Crawler is already at maximum Colossus tier!' };
    if (this.crawler.scrap < next.scrapCost) return { ok: false, message: `Need ${next.scrapCost} Scrap.` };
    if (this.crawler.credits < next.creditCost) return { ok: false, message: `Need ${next.creditCost} Credits.` };
    if (this.crawler.relics < next.relicCost) return { ok: false, message: `Need ${next.relicCost} Old-World Relic(s).` };
    return { ok: true, message: `Ready to upgrade to ${next.name}.` };
  }

  upgradeChassis(): SimActionResult {
    const check = this.canUpgradeChassis();
    if (!check.ok) return check;
    const next = this.getNextChassisSpec()!;
    this.crawler.scrap -= next.scrapCost;
    this.crawler.credits -= next.creditCost;
    this.crawler.relics -= next.relicCost;

    this.crawler.tier = next.tier;
    this.crawler.cols = next.cols;
    this.crawler.rows = next.rows;
    this.recomputeCrawlerCapacities(false);
    this.crawler.hull = this.crawler.maxHull;

    if (next.tier >= 2) this.advanceQuest('expand_chassis', 1);
    if (next.tier >= 3) this.advanceQuest('colossus_tier', 1);

    this.pushNotification(`CHASSIS EXPANDED: ${next.name} (${next.cols}×${next.rows} Deck)!`, 'good', 7.0);
    return { ok: true, message: `Upgraded to ${next.name}!` };
  }

  getSolarPanelCount(): number {
    return this.crawler.modules.reduce(
      (acc, m) => acc + (isModuleComplete(m) ? MODULE_DEFS[m.type].solarWatts : 0),
      0,
    );
  }

  getSunlightFactor(): number {
    const raw = Math.sin(this.timeOfDay * Math.PI * 2);
    const stormShade = 1 - this.weather.intensity * 0.72;
    return Math.max(0, raw) * stormShade;
  }

  getMaxAllowedThrottle(mode: FuelMode = this.crawler.fuelMode): ThrottleSetting {
    if (mode === 'solar') {
      const panels = this.getSolarPanelCount();
      if (panels <= 0) return 0;
      // 1 Solar Panel Array powers lowest speed (CREEP = 1); 2+ unlock CRUISE (2)
      return panels >= 2 ? 2 : 1;
    }
    return FUEL_MODE_SPECS[mode].maxThrottleBase;
  }

  hasActiveFuelPower(): boolean {
    const mode = this.crawler.fuelMode;
    if (mode === 'gasoline') return this.crawler.fuel > 0.1;
    if (mode === 'biofuel') return this.crawler.biofuel > 0.1;
    if (mode === 'solar') {
      return this.getSolarPanelCount() > 0 && (this.getSunlightFactor() > 0.12 || this.crawler.solarCharge > 0.5);
    }
    if (mode === 'fusion') return this.crawler.fusionCharge > 0.1;
    return false;
  }

  setFuelMode(mode: FuelMode): SimActionResult {
    if (mode === 'solar' && this.getSolarPanelCount() <= 0) {
      return { ok: false, message: 'Build a Solar Panel Array on your deck first!' };
    }
    if (!this.crawler.unlockedFuelModes.includes(mode)) {
      return { ok: false, message: `Install the ${FUEL_MODE_SPECS[mode].name} adapter first.` };
    }
    this.crawler.fuelMode = mode;
    const maxT = this.getMaxAllowedThrottle(mode);
    if (this.crawler.throttle > maxT) {
      this.crawler.throttle = maxT;
    }
    this.pushNotification(`Engine switched to ${FUEL_MODE_SPECS[mode].name}`, 'info', 3.5);
    return { ok: true, message: `Active drive: ${FUEL_MODE_SPECS[mode].name}` };
  }

  cycleFuelMode(): SimActionResult {
    const available = this.crawler.unlockedFuelModes.filter((m) => m !== 'solar' || this.getSolarPanelCount() > 0);
    if (available.length <= 1) {
      this.pushNotification('Build a Solar Panel Array or adapt your engine in Ledger [TAB] for more fuel types!', 'warn', 4.5);
      return { ok: false, message: 'Only Gasoline drive currently installed.' };
    }
    const idx = available.indexOf(this.crawler.fuelMode);
    const next = available[(idx + 1) % available.length];
    return this.setFuelMode(next);
  }

  unlockBiofuelAdapter(): SimActionResult {
    if (this.crawler.unlockedFuelModes.includes('biofuel')) {
      return { ok: false, message: 'Bio-Fuel Injector already installed.' };
    }
    const cost: MaterialCost = { scrap: 38, alloy: 14, timber: 10 };
    const check = this.canAfford(cost);
    if (!check.ok) return check;
    this.spendCost(cost);
    this.crawler.unlockedFuelModes.push('biofuel');
    this.crawler.biofuel = Math.min(this.crawler.maxBiofuel, this.crawler.biofuel + 25);
    this.pushNotification('ENGINE ADAPTED: Bio-Fuel Injector installed (+25L starter Bio-Fuel)!', 'good', 6.0);
    return { ok: true, message: 'Bio-Fuel Adapter installed!' };
  }

  unlockFusionAdapter(): SimActionResult {
    if (this.crawler.unlockedFuelModes.includes('fusion')) {
      return { ok: false, message: 'Relic Fusion Drive already installed.' };
    }
    const cost: MaterialCost = { scrap: 70, alloy: 28, relics: 2 };
    const check = this.canAfford(cost);
    if (!check.ok) return check;
    this.spendCost(cost);
    this.crawler.unlockedFuelModes.push('fusion');
    this.crawler.fusionCharge = 100;
    this.pushNotification('ENGINE ADAPTED: Relic Fusion Drive online (100% Core Charge)!', 'good', 6.5);
    return { ok: true, message: 'Relic Fusion Drive installed!' };
  }

  craftGasoline(): SimActionResult {
    if (this.crawler.fuel >= this.crawler.maxFuel - 0.5) {
      return { ok: false, message: 'Gasoline tank is already full.' };
    }
    const cost: MaterialCost = { scrap: 14, alloy: 4 };
    const check = this.canAfford(cost);
    if (!check.ok) return check;
    this.spendCost(cost);
    this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + 24);
    this.stats.itemsCrafted += 1;
    this.pushNotification('Refined +24L Gasoline (14 Scrap + 4 Alloy)', 'good', 4.0);
    return { ok: true, message: '+24L Gasoline crafted.' };
  }

  craftBiofuel(): SimActionResult {
    if (!this.crawler.unlockedFuelModes.includes('biofuel')) {
      return { ok: false, message: 'Install the Bio-Fuel Adapter in Engine Bay [TAB] first.' };
    }
    if (this.crawler.biofuel >= this.crawler.maxBiofuel - 0.5) {
      return { ok: false, message: 'Bio-Fuel tank is already full.' };
    }
    if (this.crawler.timber < 14 || this.crawler.waterReserve < 12) {
      return { ok: false, message: 'Need 14 Timber and 12L Water to brew Bio-Fuel.' };
    }
    this.crawler.timber -= 14;
    this.crawler.waterReserve -= 12;
    this.crawler.biofuel = Math.min(this.crawler.maxBiofuel, this.crawler.biofuel + 28);
    this.stats.itemsCrafted += 1;
    this.pushNotification('Brewed +28L Bio-Fuel (14 Timber + 12L Water)', 'good', 4.0);
    return { ok: true, message: '+28L Bio-Fuel crafted.' };
  }

  loadFusionRelic(): SimActionResult {
    if (!this.crawler.unlockedFuelModes.includes('fusion')) {
      return { ok: false, message: 'Install the Relic Fusion Drive first.' };
    }
    if (this.crawler.relics < 1) {
      return { ok: false, message: 'Need 1 Old-World Relic to recharge Fusion Core.' };
    }
    this.crawler.relics -= 1;
    this.crawler.fusionCharge = 100;
    this.pushNotification('Loaded Old-World Relic → Fusion Core at 100%!', 'good', 4.5);
    return { ok: true, message: 'Fusion Core recharged.' };
  }

  setThrottle(level: ThrottleSetting): void {
    const maxAllowed = this.getMaxAllowedThrottle(this.crawler.fuelMode);
    const clamped = Math.max(-1, Math.min(maxAllowed, level)) as ThrottleSetting;
    if (clamped !== 0 && !this.hasActiveFuelPower()) {
      this.crawler.throttle = 0;
      const label = FUEL_MODE_SPECS[this.crawler.fuelMode].name;
      this.pushNotification(`${label} has no power! Scavenge/craft fuel or switch drive [V].`, 'danger', 5.0);
      return;
    }
    if (level > maxAllowed && this.crawler.fuelMode === 'solar') {
      this.pushNotification(
        `Solar Array Level ${this.getSolarPanelCount()} caps speed at ${THROTTLE_SPECS[maxAllowed].label}. Add more Solar Panels or switch to Gasoline [V]!`,
        'info',
        4.5,
      );
    }
    this.crawler.throttle = clamped;
  }

  adjustThrottle(delta: number): void {
    this.setThrottle((this.crawler.throttle + delta) as ThrottleSetting);
  }

  drinkWater(): SimActionResult {
    if (this.player.hydration >= 99) {
      return { ok: false, message: 'Hydration is already full.' };
    }
    if (this.crawler.waterReserve < 6) {
      this.pushNotification('Water reserve critically low! Find an Oasis/Cave or build a Condenser.', 'danger');
      return { ok: false, message: 'Not enough water in reserve.' };
    }
    const drink = Math.min(28, this.player.maxHydration - this.player.hydration);
    const reserveCost = Math.max(4, Math.round(drink * 0.45));
    this.crawler.waterReserve = Math.max(0, this.crawler.waterReserve - reserveCost);
    this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + drink);
    this.pushNotification(`Drank canteen (+${Math.round(drink)}% Hydration)`, 'info', 2.8);
    return { ok: true, message: 'Refreshed hydration.' };
  }

  eatFood(): SimActionResult {
    if (this.player.nutrition >= 99) {
      return { ok: false, message: 'Not hungry right now.' };
    }
    // Check pockets first when exploring far from Crawler
    if (!this.player.onCrawler && this.player.distanceFromCrawler > getDeckHalfLength(this.crawler.rows) + 24) {
      const pocketFood = this.pockets.items.find((i) => i.kind === 'food');
      if (pocketFood) {
        return this.useGridItem(this.pockets, pocketFood.id);
      }
      this.pushNotification('Too far from Crawler larder — pack Food in your Belt Pockets or open your deployed pack!', 'warn', 4.5);
      return { ok: false, message: 'No food in Belt Pockets.' };
    }
    if (this.crawler.foodReserve < 6) {
      const pocketFood = this.pockets.items.find((i) => i.kind === 'food');
      if (pocketFood) return this.useGridItem(this.pockets, pocketFood.id);
      this.pushNotification('Crawler food larder empty! Scavenge Dead Caravans, Oases, or hunt Dune Stalkers!', 'danger', 5.0);
      return { ok: false, message: 'No food in Crawler larder.' };
    }
    const eat = Math.min(34, this.player.maxNutrition - this.player.nutrition);
    const cost = Math.max(5, Math.round(eat * 0.45));
    this.crawler.foodReserve = Math.max(0, this.crawler.foodReserve - cost);
    this.player.nutrition = Math.min(this.player.maxNutrition, this.player.nutrition + eat);
    this.player.health = Math.min(this.player.maxHealth, this.player.health + 6);
    this.pushNotification(`Ate Desert Rations (+${Math.round(eat)}% Food)`, 'good', 3.0);
    return { ok: true, message: 'Restored Food.' };
  }

  useMedkit(): SimActionResult {
    if (this.player.health >= this.player.maxHealth) {
      return { ok: false, message: 'Health is already full.' };
    }
    if (this.player.medkits <= 0) {
      return { ok: false, message: 'No field medkits! Rest in a Crew House, use a Medbay, or buy at an Outpost.' };
    }
    this.player.medkits -= 1;
    this.player.health = Math.min(this.player.maxHealth, this.player.health + 45);
    this.pushNotification('Used Field Medkit (+45 HP)', 'good', 3.0);
    return { ok: true, message: 'Healed +45 HP.' };
  }

  interactWithModule(mod: PlacedModule): SimActionResult {
    if (!isModuleComplete(mod)) {
      const pct = Math.round((mod.buildProgress / Math.max(1, mod.buildDuration)) * 100);
      return {
        ok: false,
        message: `${MODULE_DEFS[mod.type].name} is still under construction (${pct}%). Finish welding it first!`,
      };
    }
    if (mod.type === 'solar') {
      return this.setFuelMode('solar');
    }
    if (mod.type === 'house') {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 50);
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 35);
      this.player.stamina = 100;
      this.player.sprintExhausted = false;
      this.player.restedBonusTimer = 180;
      this.pushNotification('Crew House: Rested! +50 HP, +35% Water & 3-min Well-Rested Recovery Bonus!', 'good', 5.5);
      return { ok: true, message: 'Well-Rested recovery bonus active!' };
    }
    if (mod.type === 'medbay') {
      const healed = this.player.health < this.player.maxHealth || this.player.hydration < 90;
      this.player.health = this.player.maxHealth;
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 25);
      if (this.player.medkits < 4 && this.crawler.cloth >= 8 && this.crawler.scrap >= 6) {
        this.crawler.cloth -= 8;
        this.crawler.scrap -= 6;
        this.player.medkits += 1;
        this.pushNotification('Medical Center: Full Heal + packed 1 Field Medkit!', 'good', 4.5);
        return { ok: true, message: 'Restored full health & packed Medkit.' };
      }
      if (!healed) return { ok: false, message: 'Vitals nominal (need 8 Cloth + 6 Scrap to pack extra Medkit).' };
      this.pushNotification('Medical Center: Wounds treated & vitals stabilized!', 'good');
      return { ok: true, message: 'Restored full health.' };
    }
    if (mod.type === 'condenser') {
      this.player.hydration = this.player.maxHydration;
      this.crawler.waterReserve = Math.min(this.crawler.maxWaterReserve, this.crawler.waterReserve + 10);
      this.pushNotification('Moisture Condenser: Canteen topped off & cistern checked.', 'good');
      return { ok: true, message: 'Hydration restored to 100%.' };
    }
    if (mod.type === 'refinery') {
      return this.craftGasoline();
    }
    return { ok: false, message: 'Building operational.' };
  }

  repairHullWithScrap(scrapCost = 12, healAmount = 40): SimActionResult {
    // Also repairs slightly damaged modules on deck if hull is already full
    if (this.crawler.hull >= this.crawler.maxHull - 0.5) {
      return this.repairAllModules();
    }
    if (this.crawler.scrap < scrapCost) {
      return { ok: false, message: `Need ${scrapCost} Scrap to weld hull plates.` };
    }
    this.crawler.scrap -= scrapCost;
    this.crawler.hull = Math.min(this.crawler.maxHull, this.crawler.hull + healAmount);
    for (const mod of this.crawler.modules) {
      mod.hp = Math.min(mod.maxHp, mod.hp + 35);
    }
    this.pushNotification(`Welded Hull & Deck Walls (+${healAmount} Hull)`, 'good', 3.0);
    return { ok: true, message: `Repaired +${healAmount} Hull.` };
  }

  private spawnAbandonedPack(
    tier: 'scavenger' | 'hauler' | 'expedition',
    ownerLabel: string,
    x: number,
    z: number,
    loot: Array<[GridItemKind, number]>,
  ): void {
    const pack = createBackpack(tier, ownerLabel);
    for (const [kind, qty] of loot) {
      autoAddItemToContainer(pack, kind, qty);
    }
    this.deployedBackpacks.push({
      backpack: pack,
      x,
      y: getTerrainHeight(x, z),
      z,
      yaw: (x + z) * 0.05,
      onCrawler: false,
      localX: 0,
      localY: 0,
      localZ: 0,
      localYaw: 0,
    });
  }

  /**
   * Drops the player's currently worn backpack physically onto the desert ground (or Crawler deck) in front of them.
   */
  deployWornBackpack(playerX: number, playerY: number, playerZ: number, playerYaw: number): SimActionResult {
    if (!this.wornBackpack) {
      return { ok: false, message: 'You are not wearing a backpack right now.' };
    }
    const pack = this.wornBackpack;
    this.wornBackpack = null;

    const dropDist = 1.55;
    const fx = -Math.sin(playerYaw);
    const fz = -Math.cos(playerYaw);
    const wx = playerX + fx * dropDist;
    const wz = playerZ + fz * dropDist;

    if (this.player.onCrawler) {
      const local = this.worldToLocal(wx, playerY, wz);
      const halfW = getDeckHalfWidth(this.crawler.cols) - 0.8;
      const halfL = getDeckHalfLength(this.crawler.rows) - 0.8;
      const clx = Math.max(-halfW, Math.min(halfW, local.lx));
      const clz = Math.max(-halfL - BOW_APRON + 0.8, Math.min(halfL, local.lz));
      const clampedW = this.localToWorld(clx, DECK_HEIGHT, clz);
      this.deployedBackpacks.push({
        backpack: pack,
        x: clampedW.x,
        y: clampedW.y,
        z: clampedW.z,
        yaw: playerYaw,
        onCrawler: true,
        localX: clx,
        localY: DECK_HEIGHT,
        localZ: clz,
        localYaw: playerYaw - this.crawler.yaw,
      });
    } else {
      const gy = getTerrainHeight(wx, wz);
      this.deployedBackpacks.push({
        backpack: pack,
        x: wx,
        y: gy,
        z: wz,
        yaw: playerYaw,
        onCrawler: false,
        localX: 0,
        localY: 0,
        localZ: 0,
        localYaw: 0,
      });
    }

    this.pushNotification(`Deployed ${pack.name} on the ground — ready to pack loot!`, 'info', 4.0);
    return { ok: true, message: `Deployed ${pack.name}.` };
  }

  /**
   * Picks up a deployed backpack onto the player's back (swapping & dropping current pack on that spot if already wearing one).
   */
  equipDeployedBackpack(packId: string): SimActionResult {
    const idx = this.deployedBackpacks.findIndex((d) => d.backpack.id === packId);
    if (idx === -1) return { ok: false, message: 'Backpack not found nearby.' };
    const target = this.deployedBackpacks[idx];

    if (this.wornBackpack) {
      // Swap backpacks cleanly in place (works seamlessly for looting & stealing packs!)
      const previous = this.wornBackpack;
      this.wornBackpack = target.backpack;
      target.backpack = previous;
      this.pushNotification(`Swapped to ${this.wornBackpack.name} (${this.wornBackpack.cols}×${this.wornBackpack.rows})!`, 'good', 4.5);
      return { ok: true, message: `Equipped ${this.wornBackpack.name}.` };
    }

    this.wornBackpack = target.backpack;
    this.deployedBackpacks.splice(idx, 1);
    this.pushNotification(`Equipped ${this.wornBackpack.name} onto your back.`, 'good', 3.5);
    return { ok: true, message: `Put on ${this.wornBackpack.name}.` };
  }

  getDeployedBackpackById(packId: string): DeployedBackpack | undefined {
    return this.deployedBackpacks.find((d) => d.backpack.id === packId);
  }

  getNearbyDeployedBackpack(playerX: number, playerZ: number, maxDist = 6.5): DeployedBackpack | null {
    let best: DeployedBackpack | null = null;
    let bestD = maxDist;
    for (const d of this.deployedBackpacks) {
      const dist = Math.hypot(playerX - d.x, playerZ - d.z);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  /**
   * Returns (or lazily generates) the searchable Tarkov 2D loot container for a desert HarvestNode.
   */
  openHarvestNodeContainer(nodeId: string): GridContainer | null {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node || node.harvested) return null;

    let container = this.nodeContainers.get(nodeId);
    if (!container) {
      const cargoCount = this.crawler.modules.filter((m) => m.type === 'cargo' && isModuleComplete(m)).length;
      const bonusMult = 1 + cargoCount * 0.25;
      const names: Record<HarvestNode['kind'], string> = {
        scrap: 'Salvage Steel Pile',
        timber: 'Desert Timber Stack',
        alloy: 'Alloy Ingot Crate',
        cloth: 'Woven Canvas Cache',
        fuel: 'Gasoline Jerrycan Stash',
        water: 'Desert Water Cache',
        food: 'Ration & Supply Crate',
        relic: 'Old-World Relic Vault',
      };
      container = {
        id: `cache_${node.id}`,
        name: names[node.kind],
        cols: 5,
        rows: 4,
        items: [],
      };
      const primaryAmt =
        node.kind === 'relic' || node.kind === 'fuel' || node.kind === 'water' || node.kind === 'food'
          ? node.amount
          : Math.round(node.amount * bonusMult);
      autoAddItemToContainer(container, node.kind, primaryAmt);

      if (node.kind === 'scrap') {
        autoAddItemToContainer(container, 'alloy', 6);
        autoAddItemToContainer(container, 'ammo', 8);
      } else if (node.kind === 'timber') {
        autoAddItemToContainer(container, 'cloth', 8);
      } else if (node.kind === 'alloy') {
        autoAddItemToContainer(container, 'scrap', 14);
      } else if (node.kind === 'cloth') {
        autoAddItemToContainer(container, 'canteen', 1);
      } else if (node.kind === 'fuel') {
        autoAddItemToContainer(container, 'scrap', 10);
      } else if (node.kind === 'water') {
        autoAddItemToContainer(container, 'canteen', 1);
      } else if (node.kind === 'food') {
        autoAddItemToContainer(container, 'canteen', 1);
      } else if (node.kind === 'relic') {
        autoAddItemToContainer(container, 'alloy', 10);
        autoAddItemToContainer(container, 'medkit', 1);
      }

      this.nodeContainers.set(nodeId, container);
    }
    return container;
  }

  syncHarvestNodeAfterLoot(nodeId: string): void {
    const node = this.nodes.find((n) => n.id === nodeId);
    const container = this.nodeContainers.get(nodeId);
    if (!node || !container) return;
    if (container.items.length === 0 && !node.harvested) {
      node.harvested = true;
      node.respawnTimer = 600; // Scarce desert caches respawn slowly (10 mins)
      this.nodeContainers.delete(nodeId);
      this.stats.nodesHarvested += 1;
      this.advanceQuest('scavenge_wrecks', 1);
      this.pushNotification(`Cleared ${container.name}!`, 'good', 3.2);
      if (node.poiId) {
        this.checkPOIExplorationComplete(node.poiId);
      }
    }
  }

  useGridItem(container: GridContainer, itemId: string): SimActionResult {
    const idx = container.items.findIndex((i) => i.id === itemId);
    if (idx === -1) return { ok: false, message: 'Item not found.' };
    const item = container.items[idx];

    if (item.kind === 'canteen') {
      if (this.player.hydration >= 99) return { ok: false, message: 'Hydration is already full.' };
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 32);
      item.quantity -= 1;
      if (item.quantity <= 0) container.items.splice(idx, 1);
      this.pushNotification('Drank Pocket Water Flask (+32% Hydration)', 'good', 3.0);
      return { ok: true, message: '+32% Hydration.' };
    }
    if (item.kind === 'water') {
      if (this.player.hydration >= 99) return { ok: false, message: 'Hydration is already full.' };
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 40);
      item.quantity -= 10;
      if (item.quantity <= 0) container.items.splice(idx, 1);
      this.pushNotification('Drank from Purified Water Jug (+40% Hydration)', 'good', 3.0);
      return { ok: true, message: '+40% Hydration.' };
    }
    if (item.kind === 'food') {
      if (this.player.nutrition >= 99) return { ok: false, message: 'Food / hunger is already full.' };
      this.player.nutrition = Math.min(this.player.maxNutrition, this.player.nutrition + 38);
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 8);
      item.quantity -= 10;
      if (item.quantity <= 0) container.items.splice(idx, 1);
      this.pushNotification('Ate Desert Rations (+38% Food, +8 HP)', 'good', 3.0);
      return { ok: true, message: '+38% Food.' };
    }
    if (item.kind === 'medkit') {
      if (this.player.health >= this.player.maxHealth) return { ok: false, message: 'Health is already full.' };
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 45);
      item.quantity -= 1;
      if (item.quantity <= 0) container.items.splice(idx, 1);
      this.pushNotification('Applied Field Trauma Kit (+45 HP)', 'good', 3.0);
      return { ok: true, message: '+45 HP restored.' };
    }
    if (item.kind === 'ammo') {
      this.player.ammo += item.quantity;
      const amt = item.quantity;
      container.items.splice(idx, 1);
      this.pushNotification(`Loaded +${amt} Rounds into ammo pouch`, 'good', 3.0);
      return { ok: true, message: `+${amt} Ammo.` };
    }
    return { ok: false, message: 'Offload this salvage at your Crawler Cargo Locker.' };
  }

  offloadContainerToCrawler(container: GridContainer): SimActionResult {
    let offloadedCount = 0;
    const summary: string[] = [];

    for (let i = container.items.length - 1; i >= 0; i--) {
      const item = container.items[i];
      if (!GRID_ITEM_SPECS[item.kind].depositable) continue;

      if (item.kind === 'scrap') {
        const space = Math.max(0, Math.floor(this.crawler.maxScrap - this.crawler.scrap));
        const move = Math.min(space, item.quantity);
        if (move > 0) {
          this.crawler.scrap += move;
          item.quantity -= move;
          summary.push(`+${move} Scrap`);
          offloadedCount++;
        }
      } else if (item.kind === 'timber') {
        this.crawler.timber += item.quantity;
        summary.push(`+${item.quantity} Timber`);
        item.quantity = 0;
        offloadedCount++;
      } else if (item.kind === 'alloy') {
        this.crawler.alloy += item.quantity;
        summary.push(`+${item.quantity} Alloy`);
        item.quantity = 0;
        offloadedCount++;
      } else if (item.kind === 'cloth') {
        this.crawler.cloth += item.quantity;
        summary.push(`+${item.quantity} Cloth`);
        item.quantity = 0;
        offloadedCount++;
      } else if (item.kind === 'fuel') {
        const space = Math.max(0, Math.floor(this.crawler.maxFuel - this.crawler.fuel));
        const move = Math.min(space, item.quantity);
        if (move > 0) {
          this.crawler.fuel += move;
          item.quantity -= move;
          summary.push(`+${move}L Gas`);
          offloadedCount++;
        }
      } else if (item.kind === 'biofuel') {
        const space = Math.max(0, Math.floor(this.crawler.maxBiofuel - this.crawler.biofuel));
        const move = Math.min(space, item.quantity);
        if (move > 0) {
          this.crawler.biofuel += move;
          item.quantity -= move;
          summary.push(`+${move}L Bio-Fuel`);
          offloadedCount++;
        }
      } else if (item.kind === 'water') {
        const space = Math.max(0, Math.floor(this.crawler.maxWaterReserve - this.crawler.waterReserve));
        const move = Math.min(space, item.quantity);
        if (move > 0) {
          this.crawler.waterReserve += move;
          item.quantity -= move;
          summary.push(`+${move}L Water`);
          offloadedCount++;
        }
      } else if (item.kind === 'food') {
        const space = Math.max(0, Math.floor(this.crawler.maxFoodReserve - this.crawler.foodReserve));
        const move = Math.min(space, item.quantity);
        if (move > 0) {
          this.crawler.foodReserve += move;
          item.quantity -= move;
          summary.push(`+${move} Food`);
          offloadedCount++;
        }
      } else if (item.kind === 'relic') {
        this.crawler.relics += item.quantity;
        this.crawler.credits += 25 * item.quantity;
        summary.push(`+${item.quantity} Relic`);
        item.quantity = 0;
        offloadedCount++;
      }

      if (item.quantity <= 0) {
        container.items.splice(i, 1);
      }
    }

    if (offloadedCount === 0) {
      return { ok: false, message: 'No salvage to offload (or Crawler stores are full).' };
    }
    this.pushNotification(`Offloaded to Crawler: ${summary.join(', ')}`, 'good', 5.0);
    return { ok: true, message: `Offloaded ${summary.join(', ')}.` };
  }

  getCarrySpeedMultiplier(): number {
    if (!this.wornBackpack) return 1.05;
    const w = getContainerWeight(this.wornBackpack);
    const ratio = w / Math.max(1, this.wornBackpack.maxWeightKg);
    if (ratio > 0.85) return 0.78;
    if (ratio > 0.6) return 0.88;
    return 1.0;
  }

  harvestNode(nodeId: string): SimActionResult {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node || node.harvested) {
      return { ok: false, message: 'Nothing left to salvage here.' };
    }
    node.harvested = true;
    node.respawnTimer = 600;

    const cargoCount = this.crawler.modules.filter((m) => m.type === 'cargo' && isModuleComplete(m)).length;
    const bonusMult = 1 + cargoCount * 0.25;

    let label = '';
    if (node.kind === 'scrap') {
      const gained = Math.round(node.amount * bonusMult);
      this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + gained);
      label = `+${gained} Scrap`;
    } else if (node.kind === 'timber') {
      const gained = Math.round(node.amount * bonusMult);
      this.crawler.timber += gained;
      label = `+${gained} Desert Timber`;
    } else if (node.kind === 'alloy') {
      const gained = Math.round(node.amount * bonusMult);
      this.crawler.alloy += gained;
      label = `+${gained} Hardened Alloy`;
    } else if (node.kind === 'cloth') {
      const gained = Math.round(node.amount * bonusMult);
      this.crawler.cloth += gained;
      label = `+${gained} Woven Cloth`;
    } else if (node.kind === 'fuel') {
      this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + node.amount);
      label = `+${node.amount}L Gasoline`;
    } else if (node.kind === 'water') {
      this.crawler.waterReserve = Math.min(this.crawler.maxWaterReserve, this.crawler.waterReserve + node.amount);
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 18);
      label = `+${node.amount}L Water & Hydration`;
    } else if (node.kind === 'food') {
      this.crawler.foodReserve = Math.min(this.crawler.maxFoodReserve, this.crawler.foodReserve + node.amount);
      label = `+${node.amount} Desert Food`;
    } else if (node.kind === 'relic') {
      this.crawler.relics += node.amount;
      this.crawler.credits += 25;
      label = `+${node.amount} Old-World Relic (+25 Credits)`;
    }

    this.stats.nodesHarvested += 1;
    this.advanceQuest('scavenge_wrecks', 1);
    this.pushNotification(`Scavenged ${label}`, 'good', 3.5);
    if (node.poiId) {
      this.checkPOIExplorationComplete(node.poiId);
    }
    return { ok: true, message: `Scavenged ${label}` };
  }

  buyTradeItem(itemId: string): SimActionResult {
    const item = TRADE_ITEMS.find((t) => t.id === itemId);
    if (!item) return { ok: false, message: 'Unknown item.' };
    if (this.crawler.credits < item.buyPrice) return { ok: false, message: `Need ${item.buyPrice} Credits.` };

    if (item.resource === 'water') {
      this.crawler.waterReserve = Math.min(this.crawler.maxWaterReserve, this.crawler.waterReserve + item.batchAmount);
    } else if (item.resource === 'food') {
      this.crawler.foodReserve = Math.min(this.crawler.maxFoodReserve, this.crawler.foodReserve + item.batchAmount);
    } else if (item.resource === 'fuel') {
      this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + item.batchAmount);
    } else if (item.resource === 'biofuel') {
      this.crawler.biofuel = Math.min(this.crawler.maxBiofuel, this.crawler.biofuel + item.batchAmount);
    } else if (item.resource === 'scrap') {
      this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + item.batchAmount);
    } else if (item.resource === 'timber') {
      this.crawler.timber += item.batchAmount;
    } else if (item.resource === 'alloy') {
      this.crawler.alloy += item.batchAmount;
    } else if (item.resource === 'cloth') {
      this.crawler.cloth += item.batchAmount;
    } else if (item.resource === 'ammo') {
      this.player.ammo += item.batchAmount;
    } else if (item.resource === 'medkit') {
      this.player.medkits += item.batchAmount;
    } else if (item.resource === 'relic') {
      this.crawler.relics += item.batchAmount;
    }

    this.crawler.credits -= item.buyPrice;
    this.stats.tradesCompleted += 1;
    this.advanceQuest('outpost_trade', 1);
    this.pushNotification(`Bought ${item.label} for ${item.buyPrice} Cr`, 'good', 3.0);
    return { ok: true, message: `Purchased ${item.label}.` };
  }

  sellTradeItem(itemId: string): SimActionResult {
    const item = TRADE_ITEMS.find((t) => t.id === itemId);
    if (!item || item.sellPrice <= 0) return { ok: false, message: 'Brokers do not buy this item.' };

    if (item.resource === 'water') {
      if (this.crawler.waterReserve < item.batchAmount) return { ok: false, message: 'Not enough Water to sell.' };
      this.crawler.waterReserve -= item.batchAmount;
    } else if (item.resource === 'food') {
      if (this.crawler.foodReserve < item.batchAmount) return { ok: false, message: 'Not enough Food to sell.' };
      this.crawler.foodReserve -= item.batchAmount;
    } else if (item.resource === 'fuel') {
      if (this.crawler.fuel < item.batchAmount) return { ok: false, message: 'Not enough Gasoline to sell.' };
      this.crawler.fuel -= item.batchAmount;
    } else if (item.resource === 'biofuel') {
      if (this.crawler.biofuel < item.batchAmount) return { ok: false, message: 'Not enough Bio-Fuel to sell.' };
      this.crawler.biofuel -= item.batchAmount;
    } else if (item.resource === 'scrap') {
      if (this.crawler.scrap < item.batchAmount) return { ok: false, message: 'Not enough Scrap to sell.' };
      this.crawler.scrap -= item.batchAmount;
    } else if (item.resource === 'timber') {
      if (this.crawler.timber < item.batchAmount) return { ok: false, message: 'Not enough Timber to sell.' };
      this.crawler.timber -= item.batchAmount;
    } else if (item.resource === 'alloy') {
      if (this.crawler.alloy < item.batchAmount) return { ok: false, message: 'Not enough Alloy to sell.' };
      this.crawler.alloy -= item.batchAmount;
    } else if (item.resource === 'cloth') {
      if (this.crawler.cloth < item.batchAmount) return { ok: false, message: 'Not enough Cloth to sell.' };
      this.crawler.cloth -= item.batchAmount;
    } else if (item.resource === 'relic') {
      if (this.crawler.relics < item.batchAmount) return { ok: false, message: 'No Old-World Relics to sell.' };
      this.crawler.relics -= item.batchAmount;
    } else {
      return { ok: false, message: 'Cannot sell this item.' };
    }

    this.crawler.credits += item.sellPrice;
    this.stats.tradesCompleted += 1;
    this.advanceQuest('outpost_trade', 1);
    this.pushNotification(`Sold ${item.label} for +${item.sellPrice} Cr`, 'good', 3.0);
    return { ok: true, message: `Sold for ${item.sellPrice} Credits.` };
  }

  advanceQuest(id: QuestId, delta: number): void {
    const q = this.quests.find((item) => item.id === id);
    if (!q || q.completed) return;
    q.progress = Math.min(q.target, q.progress + delta);
    if (q.progress >= q.target) {
      q.completed = true;
      this.pushNotification(`QUEST READY: "${q.title}" — Claim reward in Ledger [TAB] or Outpost!`, 'good', 6.5);
    }
  }

  claimQuest(id: QuestId): SimActionResult {
    const q = this.quests.find((item) => item.id === id);
    if (!q || !q.completed || q.claimed) {
      return { ok: false, message: 'Quest reward not available.' };
    }
    q.claimed = true;
    this.crawler.credits += q.rewardCredits;
    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + q.rewardScrap);
    this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + q.rewardFuel);
    this.crawler.relics += q.rewardRelics;
    this.pushNotification(
      `Claimed "${q.title}": +${q.rewardCredits} Cr, +${q.rewardScrap} Scrap${q.rewardRelics ? `, +${q.rewardRelics} Relic` : ''}`,
      'good',
      5.5,
    );
    return { ok: true, message: 'Quest reward claimed!' };
  }

  registerEnemyDefeated(kind: 'raider' | 'skiff' | 'stalker' | 'wurm', isBoss = false, bossTitle?: string): void {
    this.stats.enemiesDefeated += 1;
    const base = {
      raider: { credits: 22, scrap: 14, alloy: 3, cloth: 6, food: 6, ammo: 6, fuel: 0, relic: 0 },
      skiff: { credits: 45, scrap: 32, alloy: 10, cloth: 4, food: 0, ammo: 10, fuel: 6, relic: 0 },
      stalker: { credits: 28, scrap: 14, alloy: 4, cloth: 6, food: 14, ammo: 0, fuel: 0, relic: 0 },
      wurm: { credits: 110, scrap: 55, alloy: 24, cloth: 12, food: 35, ammo: 0, fuel: 0, relic: 1 },
    }[kind];
    const mult = isBoss ? 2.2 : 1.0;
    const credits = Math.round(base.credits * mult);
    const scrap = Math.round(base.scrap * mult);
    const alloy = Math.round(base.alloy * mult) + (isBoss ? 8 : 0);
    const cloth = Math.round(base.cloth * mult);
    const food = Math.round(base.food * mult);
    const ammo = Math.round(base.ammo * mult) + (isBoss ? 12 : 0);
    const fuel = base.fuel + (isBoss ? 12 : 0);
    const relic = base.relic;

    this.crawler.credits += credits;
    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + scrap);
    this.crawler.alloy += alloy;
    this.crawler.cloth += cloth;
    if (food > 0) {
      this.crawler.foodReserve = Math.min(this.crawler.maxFoodReserve, this.crawler.foodReserve + food);
    }
    if (fuel > 0) {
      this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + fuel);
    }
    this.player.ammo += ammo;
    this.crawler.relics += relic;
    if (isBoss && this.player.medkits < 5) {
      this.player.medkits += 1;
    }
    this.advanceQuest('hunt_threats', 1);
    const label = isBoss && bossTitle ? `CHAMPION SLAIN: ${bossTitle}!` : 'Target Defeated!';
    this.pushNotification(
      `${label} +${credits} Cr, +${scrap} Scrap${fuel ? `, +${fuel}L Gas` : ''}${food ? `, +${food} Food` : ''}${relic ? ', +1 Relic' : ''}`,
      'good',
      isBoss ? 5.5 : 3.8,
    );
  }

  markPOICleared(poiId: string): boolean {
    const poi = this.pois.find((p) => p.id === poiId);
    if (!poi || poi.cleared) return false;
    poi.cleared = true;
    poi.discovered = true;
    this.stats.poisCleared += 1;

    const r = poi.clearReward;
    this.crawler.credits += r.credits;
    this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + r.fuel);
    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + r.scrap);
    this.crawler.relics += r.relics;

    // Spawn a high-value Conqueror's Vault Backpack at cleared hostile strongholds!
    if (
      poi.hostileSite &&
      (poi.kind === 'fortress' || poi.kind === 'raider_camp' || poi.kind === 'raid_site' || poi.kind === 'wreck')
    ) {
      const packTier = poi.kind === 'fortress' ? 'expedition' : 'hauler';
      const loot: Array<[GridItemKind, number]> = [
        ['fuel', poi.kind === 'fortress' ? 32 : 22],
        ['alloy', poi.kind === 'fortress' ? 24 : 16],
        ['food', 26],
        ['ammo', 24],
        ['medkit', 1],
      ];
      if (poi.kind === 'fortress') {
        loot.push(['relic', 1]);
      }
      this.spawnAbandonedPack(packTier, `${poi.name} Vault Pack`, poi.x + 6, poi.z + 6, loot);
    }

    const rewardSummary = `+${r.credits} Cr · +${r.fuel}L Gas · +${r.scrap} Scrap${r.relics > 0 ? ` · +${r.relics} Relic${r.relics > 1 ? 's' : ''}` : ''}`;
    this.bannerAlert = {
      title: `★ ${r.headline}`,
      subtitle: `${poi.name} — ${rewardSummary}`,
      kind: 'victory',
      ttl: 6.5,
    };
    this.pushNotification(`★ ${poi.name} CLEARED! ${rewardSummary}`, 'good', 7.0);
    return true;
  }

  checkPOIExplorationComplete(poiId: string): boolean {
    const poi = this.pois.find((p) => p.id === poiId);
    if (!poi || poi.exploredBonusAwarded) return false;
    const poiNodes = this.nodes.filter((n) => n.poiId === poiId);
    if (poiNodes.length === 0 || poiNodes.some((n) => !n.harvested)) return false;

    poi.exploredBonusAwarded = true;
    if (!poi.hostileSite && !poi.cleared) {
      return this.markPOICleared(poiId);
    }

    this.crawler.credits += 45;
    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + 25);
    this.bannerAlert = {
      title: '★ SITE FULLY SCAVENGED',
      subtitle: `${poi.name} — All caches looted (+45 Cr · +25 Scrap)`,
      kind: 'explore',
      ttl: 5.0,
    };
    this.pushNotification(`★ Fully scavenged ${poi.name}! (+45 Cr, +25 Scrap)`, 'good', 5.5);
    return true;
  }

  damageCrawlerHull(amount: number): void {
    if (amount <= 0) return;
    this.crawler.hull = Math.max(0, this.crawler.hull - amount);
  }

  damagePlayer(amount: number): void {
    if (amount <= 0) return;
    const armor = ARMOR_SPECS[this.player.equippedArmor];
    const mitigated = amount * (1 - armor.damageReduction);
    this.player.health = Math.max(0, this.player.health - mitigated);
  }

  step(
    dt: number,
    playerWorldX: number,
    playerWorldZ: number,
    isSprinting: boolean,
    playerWorldY?: number,
  ): { crawlerDx: number; crawlerDy: number; crawlerDz: number; crawlerDyaw: number; gameOverReason: string | null } {
    const safeDt = Math.min(0.1, Math.max(0, dt));

    this.timeOfDay += safeDt / 720;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.stats.daysElapsed += 1;
    }

    for (let i = this.notifications.length - 1; i >= 0; i--) {
      this.notifications[i].ttl -= safeDt;
      if (this.notifications[i].ttl <= 0) {
        this.notifications.splice(i, 1);
      }
    }

    if (this.bannerAlert) {
      this.bannerAlert.ttl -= safeDt;
      if (this.bannerAlert.ttl <= 0) {
        this.bannerAlert = null;
      }
    }

    this.updateWeather(safeDt);

    // 1. Charge Solar Capacitor Bank from installed Solar Panel Arrays during desert daylight
    const solarPanels = this.getSolarPanelCount();
    const sunlight = this.getSunlightFactor();
    if (solarPanels > 0 && this.crawler.maxSolarCharge > 0) {
      const chargeRate = solarPanels * 2.2 * sunlight;
      this.crawler.solarCharge = Math.min(this.crawler.maxSolarCharge, this.crawler.solarCharge + chargeRate * safeDt);
    }

    const prevX = this.crawler.x;
    const prevY = this.crawler.y;
    const prevZ = this.crawler.z;
    const prevYaw = this.crawler.yaw;

    // 2. Multi-Fuel Engine Propulsion & Fuel Consumption
    const maxAllowedT = this.getMaxAllowedThrottle(this.crawler.fuelMode);
    if (this.crawler.throttle > maxAllowedT) {
      this.crawler.throttle = maxAllowedT;
    }

    const throttleSpec = THROTTLE_SPECS[this.crawler.throttle];
    const chassis = this.getChassisSpec();
    let targetSpeed = throttleSpec.speed * chassis.speedBonus;

    if (this.weather.phase === 'storm') {
      targetSpeed *= 0.82;
    }

    if (this.crawler.throttle !== 0) {
      const fm = this.crawler.fuelMode;
      const baseBurn = throttleSpec.fuelPerSecond * safeDt;

      if (fm === 'gasoline') {
        if (this.crawler.fuel > 0) {
          this.crawler.fuel = Math.max(0, this.crawler.fuel - baseBurn);
          if (this.crawler.fuel <= 0.01) {
            if (solarPanels > 0 && (sunlight > 0.12 || this.crawler.solarCharge > 1)) {
              this.crawler.fuelMode = 'solar';
              this.crawler.throttle = Math.min(this.crawler.throttle, this.getMaxAllowedThrottle('solar')) as ThrottleSetting;
              this.pushNotification('GASOLINE EMPTY — Auto-switched to Solar Creep Drive!', 'warn', 6.0);
            } else {
              this.crawler.throttle = 0;
              targetSpeed = 0;
              this.pushNotification('GASOLINE DEPLETED — Scavenge Caravans, craft Gasoline, or build Solar Panels!', 'danger', 6.5);
            }
          }
        } else {
          this.crawler.throttle = 0;
          targetSpeed = 0;
        }
      } else if (fm === 'biofuel') {
        if (this.crawler.biofuel > 0) {
          this.crawler.biofuel = Math.max(0, this.crawler.biofuel - baseBurn * 1.15);
          if (this.crawler.biofuel <= 0.01) {
            this.crawler.throttle = 0;
            targetSpeed = 0;
            this.pushNotification('BIO-FUEL EMPTY — Brew more at Refinery or switch fuel mode [V]!', 'danger', 6.0);
          }
        } else {
          this.crawler.throttle = 0;
          targetSpeed = 0;
        }
      } else if (fm === 'solar') {
        // Level 1 Solar Panel sustains CREEP (lowest speed) completely free in daylight!
        const neededPower = Math.abs(this.crawler.throttle) === 1 ? 1.15 : 2.6;
        const liveSolar = solarPanels * 2.2 * sunlight;
        const netDrain = Math.max(0, neededPower - liveSolar) * safeDt;
        if (netDrain > 0) {
          this.crawler.solarCharge = Math.max(0, this.crawler.solarCharge - netDrain);
        }
        if (liveSolar < neededPower * 0.45 && this.crawler.solarCharge <= 0.05) {
          this.crawler.throttle = 0;
          targetSpeed = 0;
          this.pushNotification('SOLAR CAPACITOR DRAINED — Wait for sunrise or switch to Gasoline [V]!', 'warn', 5.5);
        }
      } else if (fm === 'fusion') {
        if (this.crawler.fusionCharge > 0) {
          this.crawler.fusionCharge = Math.max(0, this.crawler.fusionCharge - baseBurn * 0.22);
          if (this.crawler.fusionCharge <= 0.01) {
            this.crawler.throttle = 0;
            targetSpeed = 0;
            this.pushNotification('FUSION CORE DEPLETED — Load a Relic or switch fuel mode [V]!', 'danger', 6.0);
          }
        } else {
          this.crawler.throttle = 0;
          targetSpeed = 0;
        }
      }
    }

    const accelRate = 1.4;
    this.crawler.speed += (targetSpeed - this.crawler.speed) * Math.min(1, safeDt * accelRate);
    if (Math.abs(this.crawler.speed) < 0.01 && targetSpeed === 0) {
      this.crawler.speed = 0;
    }

    const canTurn = this.hasActiveFuelPower();
    if (canTurn && Math.abs(this.crawler.turnInput) > 0.01) {
      const turnRate = 0.24;
      this.crawler.yaw += this.crawler.turnInput * turnRate * safeDt;
      if (this.crawler.throttle === 0 && this.crawler.fuelMode === 'gasoline') {
        this.crawler.fuel = Math.max(0, this.crawler.fuel - 0.12 * safeDt);
      }
    }

    const forwardX = -Math.sin(this.crawler.yaw);
    const forwardZ = -Math.cos(this.crawler.yaw);
    const nextX = this.crawler.x + forwardX * this.crawler.speed * safeDt;
    const nextZ = this.crawler.z + forwardZ * this.crawler.speed * safeDt;

    const distFromOrigin = Math.hypot(nextX, nextZ);
    const maxCrawlerRadius = WORLD_RADIUS - 220;
    if (distFromOrigin < maxCrawlerRadius) {
      this.crawler.x = nextX;
      this.crawler.z = nextZ;
    } else {
      const scale = maxCrawlerRadius / distFromOrigin;
      this.crawler.x = nextX * scale;
      this.crawler.z = nextZ * scale;
      this.crawler.speed = 0;
      if (this.crawler.throttle > 0) {
        this.crawler.throttle = 0;
        this.pushNotification('Outer Canyon Rim reached — steer back toward the basin.', 'warn', 4.0);
      }
    }

    // Prevent the colossal Crawler from passing through sandstone Mesas, Major Town Walls, Outposts, Fortresses, or Wrecks
    const crawlerFootprintRadius = Math.max(getDeckHalfWidth(this.crawler.cols), getDeckHalfLength(this.crawler.rows)) * 0.92;
    for (const col of this.worldColliders) {
      if (
        col.tag !== 'mesa' &&
        col.tag !== 'outpost_bunker' &&
        col.tag !== 'wreck_hull' &&
        col.tag !== 'camp_tower' &&
        col.tag !== 'fortress_wall' &&
        col.tag !== 'cave_rock' &&
        col.tag !== 'town_wall' &&
        col.tag !== 'town_tower' &&
        col.tag !== 'town_hall'
      ) {
        continue;
      }
      const res = resolveCircleVsStaticCollider(
        this.crawler.x,
        this.crawler.y,
        this.crawler.z,
        crawlerFootprintRadius,
        9.5,
        col,
      );
      if (res.hit) {
        this.crawler.x = res.x;
        this.crawler.z = res.z;
      }
    }

    const distMoved = Math.hypot(this.crawler.x - prevX, this.crawler.z - prevZ);
    this.stats.distanceCrawled += distMoved;
    this.crawler.treadOffset += this.crawler.speed * safeDt;

    const slope = getCrawlerSlopeAngles(
      this.crawler.x,
      this.crawler.z,
      this.crawler.yaw,
      getDeckHalfLength(this.crawler.rows),
      getDeckHalfWidth(this.crawler.cols),
    );
    this.crawler.y += (slope.centerY - this.crawler.y) * Math.min(1, safeDt * 6.0);
    this.crawler.pitch += (slope.pitch - this.crawler.pitch) * Math.min(1, safeDt * 3.5);
    this.crawler.roll += (slope.roll - this.crawler.roll) * Math.min(1, safeDt * 3.5);

    for (const dp of this.deployedBackpacks) {
      if (!dp.onCrawler) continue;
      const wPos = this.localToWorld(dp.localX, dp.localY, dp.localZ);
      dp.x = wPos.x;
      dp.y = wPos.y;
      dp.z = wPos.z;
      dp.yaw = this.crawler.yaw + dp.localYaw;
    }

    // Passive Module Production (completed buildings only!)
    const stormWaterMult = this.weather.phase === 'storm' ? 2.0 : 1.0;
    let wallCount = 0;
    let houseCount = 0;

    for (const mod of this.crawler.modules) {
      if (!isModuleComplete(mod)) continue;
      const def = MODULE_DEFS[mod.type];
      if (def.waterPerMin > 0) {
        this.crawler.waterReserve = Math.min(
          this.crawler.maxWaterReserve,
          this.crawler.waterReserve + (def.waterPerMin / 60) * stormWaterMult * safeDt,
        );
      }
      if (def.fuelPerMin > 0) {
        this.crawler.fuel = Math.min(
          this.crawler.maxFuel,
          this.crawler.fuel + (def.fuelPerMin / 60) * safeDt,
        );
      }
      if (def.hullRepairPerMin > 0 && this.crawler.hull < this.crawler.maxHull) {
        this.hullRepairCarry += (def.hullRepairPerMin / 60) * safeDt;
        if (this.hullRepairCarry >= 1) {
          const heal = Math.floor(this.hullRepairCarry);
          this.hullRepairCarry -= heal;
          this.crawler.hull = Math.min(this.crawler.maxHull, this.crawler.hull + heal);
        }
      }
      if (mod.type === 'wall') wallCount += 1;
      if (mod.type === 'house') houseCount += 1;
      if (mod.cooldown > 0) mod.cooldown = Math.max(0, mod.cooldown - safeDt);
    }

    // Player Survival Simulation (Water + Food + Physical Wind-Collision Sandstorm Shelter!)
    this.player.distanceFromCrawler = Math.hypot(
      playerWorldX - this.crawler.x,
      playerWorldZ - this.crawler.z,
    );

    // Horizon skyline discovery range across the 7.2 km expanse (Major Towns spot from 450m, Fortresses 350m!)
    for (const poi of this.pois) {
      if (!poi.discovered) {
        const dPlayer = Math.hypot(playerWorldX - poi.x, playerWorldZ - poi.z);
        const dCrawler = Math.hypot(this.crawler.x - poi.x, this.crawler.z - poi.z);
        const discoverDist = poi.kind === 'town' ? 450 : poi.kind === 'fortress' ? 350 : 270;
        if (Math.min(dPlayer, dCrawler) < discoverDist) {
          poi.discovered = true;
          this.bannerAlert = {
            title: `DISCOVERED: ${poi.name.toUpperCase()}`,
            subtitle: `${poi.subtitle} — ${poi.hostileSite ? `Guarded by ${poi.bossName ?? 'Hostiles'}` : 'Safe Trade & Exploration'}`,
            kind: 'explore',
            ttl: 5.5,
          };
          this.pushNotification(`Discovered ${poi.name}: ${poi.loreNote}`, 'info', 7.5);
        }
      }
    }

    const effectivePlayerY =
      playerWorldY ??
      (this.player.onCrawler ? this.crawler.y + DECK_HEIGHT : getTerrainHeight(playerWorldX, playerWorldZ));
    const windShelter = checkWindShelter({
      playerX: playerWorldX,
      playerY: effectivePlayerY,
      playerZ: playerWorldZ,
      onCrawler: this.player.onCrawler,
      windAngle: this.weather.windAngle,
      crawlerX: this.crawler.x,
      crawlerY: this.crawler.y,
      crawlerZ: this.crawler.z,
      crawlerYaw: this.crawler.yaw,
      crawlerCols: this.crawler.cols,
      crawlerRows: this.crawler.rows,
      modules: this.crawler.modules,
      worldColliders: this.worldColliders,
      pois: this.pois,
    });
    this.player.sheltered = windShelter.sheltered;
    this.player.shelterSource = windShelter.source;

    const isRested = this.player.restedBonusTimer > 0;
    if (isRested) {
      this.player.restedBonusTimer = Math.max(0, this.player.restedBonusTimer - safeDt);
      if (this.player.health > 0 && this.player.health < this.player.maxHealth) {
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 1.6 * safeDt);
      }
    } else if (this.player.onCrawler && houseCount > 0 && this.player.health > 0 && this.player.health < this.player.maxHealth) {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 0.55 * houseCount * safeDt);
    }

    // Authoritative sprint & stamina resolution with exhaustion hysteresis (prevents 60Hz sprint/walk oscillation at low stamina!)
    if (this.player.sprintExhausted && this.player.stamina >= 25) {
      this.player.sprintExhausted = false;
    }
    const activeSprint = isSprinting && !this.player.sprintExhausted && this.player.stamina > 0;
    this.player.isSprinting = activeSprint;

    // Hydration drain
    let hydrationDrain = this.player.onCrawler ? 0.22 : 0.4;
    if (activeSprint) hydrationDrain += 0.42;
    if (this.weather.phase === 'storm' && !this.player.sheltered) hydrationDrain += 0.32;
    if (isRested) hydrationDrain *= 0.65;
    this.player.hydration = Math.max(0, this.player.hydration - hydrationDrain * safeDt);

    // Food / Hunger drain
    let foodDrain = this.player.onCrawler ? 0.14 : 0.25;
    if (activeSprint) foodDrain += 0.26;
    if (isRested) foodDrain *= 0.65;
    this.player.nutrition = Math.max(0, this.player.nutrition - foodDrain * safeDt);

    if (this.player.hydration <= 0.1) {
      this.player.health = Math.max(0, this.player.health - 2.4 * safeDt);
    }
    if (this.player.nutrition <= 0.1) {
      this.player.health = Math.max(0, this.player.health - 1.7 * safeDt);
    }

    if (this.weather.phase === 'storm') {
      const stormFactor = this.weather.intensity;
      const armor = ARMOR_SPECS[this.player.equippedArmor];
      if (!this.player.sheltered) {
        const deckMitigation = this.player.onCrawler ? 0.5 : 1.0;
        const armorStormMit = 1 - armor.stormResist;
        this.player.health = Math.max(
          0,
          this.player.health - 2.8 * stormFactor * deckMitigation * armorStormMit * safeDt,
        );
      }
      const wallMitigation = Math.max(0.15, 1 - wallCount * 0.25);
      this.crawler.hull = Math.max(0, this.crawler.hull - 1.35 * stormFactor * wallMitigation * safeDt);
    }

    if (activeSprint) {
      this.player.stamina = Math.max(0, this.player.stamina - 20 * safeDt);
      if (this.player.stamina <= 0.01) {
        this.player.stamina = 0;
        this.player.sprintExhausted = true;
        this.player.isSprinting = false;
      }
    } else {
      let recoverRate = this.player.hydration > 20 && this.player.nutrition > 15 ? 18 : 8;
      if (isRested) recoverRate *= 1.45;
      if (this.player.onCrawler && houseCount > 0) recoverRate *= 1.2;
      this.player.stamina = Math.min(100, this.player.stamina + recoverRate * safeDt);
    }

    for (const node of this.nodes) {
      if (node.harvested && node.respawnTimer > 0) {
        node.respawnTimer -= safeDt;
        if (node.respawnTimer <= 0) {
          node.harvested = false;
        }
      }
    }

    let gameOverReason: string | null = null;
    if (this.player.health <= 0) {
      gameOverReason =
        this.player.hydration <= 0.5
          ? 'Succumbed to dehydration beneath the merciless desert sun.'
          : this.player.nutrition <= 0.5
            ? 'Starved in the vast desert miles from the nearest caravan.'
            : this.weather.phase === 'storm' && !this.player.sheltered
              ? 'Swallowed by a howling desert haboob without shelter.'
              : 'Perished in the dunes far from rescue.';
    } else if (this.crawler.hull <= 0) {
      gameOverReason = 'Your Crawler’s hull collapsed — leaving you stranded in the endless wastes.';
    }

    return {
      crawlerDx: this.crawler.x - prevX,
      crawlerDy: this.crawler.y - prevY,
      crawlerDz: this.crawler.z - prevZ,
      crawlerDyaw: this.crawler.yaw - prevYaw,
      gameOverReason,
    };
  }

  private updateWeather(dt: number): void {
    this.weather.timeInPhase += dt;
    const w = this.weather;

    if (w.phase === 'clear') {
      w.intensity = Math.max(0, w.intensity - dt * 0.25);
      if (w.timeInPhase >= w.phaseDuration) {
        w.phase = 'warning';
        w.timeInPhase = 0;
        w.phaseDuration = 28;
        w.windAngle = Math.random() * Math.PI * 2;
        this.pushNotification('SANDSTORM APPROACHING — Check wind direction & get behind walls, rocks, buildings, or your Crawler!', 'warn', 7.0);
      }
    } else if (w.phase === 'warning') {
      w.intensity = Math.min(0.45, (w.timeInPhase / w.phaseDuration) * 0.45);
      if (w.timeInPhase >= w.phaseDuration) {
        w.phase = 'storm';
        w.timeInPhase = 0;
        w.phaseDuration = 42;
        this.pushNotification('SANDSTORM HIT! Hide downwind behind rocks, walls, buildings, or your Crawler hull to block damage!', 'danger', 6.5);
      }
    } else if (w.phase === 'storm') {
      w.intensity = Math.min(1.0, w.intensity + dt * 0.35);
      if (w.timeInPhase >= w.phaseDuration) {
        w.phase = 'clearing';
        w.timeInPhase = 0;
        w.phaseDuration = 18;
        w.stormCount += 1;
        this.stats.stormsSurvived += 1;
        this.pushNotification('The sandstorm is subsiding — clear skies returning.', 'good', 5.0);
      }
    } else if (w.phase === 'clearing') {
      w.intensity = Math.max(0, 1 - w.timeInPhase / w.phaseDuration);
      if (w.timeInPhase >= w.phaseDuration) {
        w.phase = 'clear';
        w.timeInPhase = 0;
        w.phaseDuration = 165;
      }
    }
  }
}
