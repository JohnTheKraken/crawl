import { buildWorldStaticColliders, resolveCircleVsStaticCollider, SolidCollider } from './collision';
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
  CHASSIS_TIERS,
  CrawlerState,
  DECK_HEIGHT,
  GameStats,
  HarvestNode,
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
    autoAddItemToContainer(this.wornBackpack, 'canteen', 1);

    // Spawn 3 abandoned desert backpacks (showcasing future PvP backpack looting & pack upgrading!)
    this.deployedBackpacks = [];
    this.spawnAbandonedPack('scavenger', "Fallen Drifter's Pack", -62, -91, [
      ['scrap', 24],
      ['alloy', 10],
      ['timber', 14],
      ['medkit', 1],
    ]);
    this.spawnAbandonedPack('hauler', "Raider Captain's Pack", 52, -266, [
      ['fuel', 25],
      ['alloy', 16],
      ['cloth', 16],
      ['ammo', 24],
      ['relic', 1],
    ]);
    this.spawnAbandonedPack('expedition', 'Expedition Rig Pack', -34, -410, [
      ['relic', 1],
      ['alloy', 20],
      ['water', 30],
      ['scrap', 30],
      ['medkit', 2],
    ]);

    this.stats = {
      distanceCrawled: 0,
      nodesHarvested: 0,
      enemiesDefeated: 0,
      tradesCompleted: 0,
      modulesBuilt: 0,
      itemsCrafted: 0,
      shotsBlockedByWalls: 0,
      stormsSurvived: 0,
      daysElapsed: 1,
    };

    const starterTier = CHASSIS_TIERS[0];
    const slope = getCrawlerSlopeAngles(0, 0, 0, (starterTier.rows * TILE_SIZE) / 2, (starterTier.cols * TILE_SIZE) / 2);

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
      fuel: 105,
      maxFuel: starterTier.baseFuelCap,
      waterReserve: 75,
      maxWaterReserve: starterTier.baseWaterCap,
      // Starter materials let the player immediately build 1-2 plots (Cannon, Wall, House, Armory, or Smithy)
      scrap: 85,
      maxScrap: starterTier.baseScrapCap,
      timber: 38,
      alloy: 22,
      cloth: 24,
      credits: 65,
      relics: 0,
      modules: [],
    };

    // Starter Moisture Condenser on plot (0, 0) leaving 3 plots open on the 2x2 platform
    this.crawler.modules.push({
      id: `mod_${this.nextModuleSeq++}`,
      type: 'condenser',
      col: 0,
      row: 0,
      rotation: 0,
      hp: MODULE_DEFS.condenser.maxHp,
      maxHp: MODULE_DEFS.condenser.maxHp,
      cooldown: 0,
    });
    this.recomputeCrawlerCapacities(true);

    this.player = {
      health: 100,
      maxHealth: 100,
      hydration: 92,
      maxHydration: 100,
      stamina: 100,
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

    for (const mod of this.crawler.modules) {
      const def = MODULE_DEFS[mod.type];
      maxHull += def.hullBonus;
      maxFuel += def.fuelCapBonus;
      maxWater += def.waterCapBonus;
      maxScrap += def.scrapCapBonus;
    }

    const hullDelta = maxHull - this.crawler.maxHull;
    this.crawler.maxHull = maxHull;
    this.crawler.maxFuel = maxFuel;
    this.crawler.maxWaterReserve = maxWater;
    this.crawler.maxScrap = maxScrap;

    if (hullDelta > 0) {
      this.crawler.hull = Math.min(maxHull, this.crawler.hull + hullDelta);
    }
    if (clampCurrent) {
      this.crawler.hull = Math.min(this.crawler.hull, maxHull);
      this.crawler.fuel = Math.min(this.crawler.fuel, maxFuel);
      this.crawler.waterReserve = Math.min(this.crawler.waterReserve, maxWater);
      this.crawler.scrap = Math.min(this.crawler.scrap, maxScrap);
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
   * Convert Crawler-local (lx, lz) into a deck plot index if inside the grid.
   */
  getTileAtLocal(lx: number, lz: number): { col: number; row: number } | null {
    const deckW = this.crawler.cols * TILE_SIZE;
    const deckL = this.crawler.rows * TILE_SIZE;
    const col = Math.floor((lx + deckW / 2) / TILE_SIZE);
    const row = Math.floor((lz + deckL / 2) / TILE_SIZE);
    if (col < 0 || col >= this.crawler.cols || row < 0 || row >= this.crawler.rows) {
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

  placeModule(type: ModuleType, col: number, row: number, rotation = 0): SimActionResult {
    const check = this.canPlaceModule(type, col, row);
    if (!check.ok) return check;

    const def = MODULE_DEFS[type];
    this.spendCost(def.cost);

    const placed: PlacedModule = {
      id: `mod_${this.nextModuleSeq++}`,
      type,
      col,
      row,
      rotation: ((rotation % 4) + 4) % 4,
      hp: def.maxHp,
      maxHp: def.maxHp,
      cooldown: 0,
    };
    this.crawler.modules.push(placed);
    this.stats.modulesBuilt += 1;
    this.recomputeCrawlerCapacities(false);
    this.advanceQuest('first_crawl', 1);
    this.pushNotification(`Constructed ${def.name} on Plot [${col + 1},${row + 1}]`, 'good');
    return { ok: true, message: `Built ${def.name}.` };
  }

  dismantleModule(col: number, row: number): SimActionResult {
    const idx = this.crawler.modules.findIndex((m) => m.col === col && m.row === row);
    if (idx === -1) return { ok: false, message: 'No building on that plot.' };
    const mod = this.crawler.modules[idx];
    const def = MODULE_DEFS[mod.type];
    this.crawler.modules.splice(idx, 1);

    const refundScrap = Math.round((def.cost.scrap ?? 0) * 0.65);
    const refundTimber = Math.round((def.cost.timber ?? 0) * 0.65);
    const refundAlloy = Math.round((def.cost.alloy ?? 0) * 0.65);
    const refundCloth = Math.round((def.cost.cloth ?? 0) * 0.65);

    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + refundScrap);
    this.crawler.timber += refundTimber;
    this.crawler.alloy += refundAlloy;
    this.crawler.cloth += refundCloth;

    this.recomputeCrawlerCapacities(true);
    this.pushNotification(`Dismantled ${def.name} (65% materials recovered)`, 'info');
    return { ok: true, message: `Recovered materials from ${def.name}.` };
  }

  damageModule(moduleId: string, amount: number): { destroyed: boolean; wasWall: boolean } {
    const idx = this.crawler.modules.findIndex((m) => m.id === moduleId);
    if (idx === -1 || amount <= 0) return { destroyed: false, wasWall: false };
    const mod = this.crawler.modules[idx];
    const wasWall = mod.type === 'wall';
    if (wasWall) {
      this.stats.shotsBlockedByWalls += 1;
    }
    mod.hp = Math.max(0, mod.hp - amount);
    if (mod.hp <= 0) {
      const def = MODULE_DEFS[mod.type];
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
      missingHp += Math.max(0, mod.maxHp - mod.hp);
    }
    if (missingHp <= 0.5) {
      return { ok: false, message: 'All deck buildings and walls are at 100% integrity.' };
    }
    const scrapCost = Math.max(5, Math.ceil(missingHp / 18));
    if (this.crawler.scrap < scrapCost) {
      return { ok: false, message: `Need ${scrapCost} Scrap to repair all damaged structures.` };
    }
    this.crawler.scrap -= scrapCost;
    for (const mod of this.crawler.modules) {
      mod.hp = mod.maxHp;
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

  setThrottle(level: ThrottleSetting): void {
    const clamped = Math.max(-1, Math.min(3, level)) as ThrottleSetting;
    if (clamped !== 0 && this.crawler.fuel <= 0.1) {
      this.crawler.throttle = 0;
      this.pushNotification('Diesel tanks empty! Scavenge Fuel or use a Refinery.', 'danger');
      return;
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
      this.pushNotification('Water reserve critically low! Find an Oasis or build a Condenser.', 'danger');
      return { ok: false, message: 'Not enough water in reserve.' };
    }
    const drink = Math.min(28, this.player.maxHydration - this.player.hydration);
    const reserveCost = Math.max(4, Math.round(drink * 0.45));
    this.crawler.waterReserve = Math.max(0, this.crawler.waterReserve - reserveCost);
    this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + drink);
    this.pushNotification(`Drank canteen (+${Math.round(drink)}% Hydration)`, 'info', 2.8);
    return { ok: true, message: 'Refreshed hydration.' };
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
    if (mod.type === 'house') {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 50);
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 35);
      this.player.stamina = 100;
      this.player.restedBonusTimer = 180; // 3 full minutes of Well-Rested recovery buff!
      this.pushNotification('Crew House: Rested! +50 HP, +35% Water & 3-min Well-Rested Recovery Bonus!', 'good', 5.5);
      return { ok: true, message: 'Well-Rested recovery bonus active!' };
    }
    if (mod.type === 'medbay') {
      const healed = this.player.health < this.player.maxHealth || this.player.hydration < 90;
      this.player.health = this.player.maxHealth;
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 25);
      // Also crafts a Field Medkit if you have Cloth + Scrap and fewer than 4 medkits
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
      if (this.crawler.scrap < 15) return { ok: false, message: 'Need 15 Scrap to refine into Diesel.' };
      if (this.crawler.fuel >= this.crawler.maxFuel - 1) return { ok: false, message: 'Fuel tanks are already full.' };
      this.crawler.scrap -= 15;
      this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + 25);
      this.pushNotification('Fuel Refinery: Converted 15 Scrap → +25L Diesel!', 'good');
      return { ok: true, message: '+25L Fuel refined.' };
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
      const halfW = (this.crawler.cols * TILE_SIZE) / 2 - 0.8;
      const halfL = (this.crawler.rows * TILE_SIZE) / 2 - 0.8;
      const clx = Math.max(-halfW, Math.min(halfW, local.lx));
      const clz = Math.max(-halfL - 3.5, Math.min(halfL, local.lz));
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
      const cargoCount = this.crawler.modules.filter((m) => m.type === 'cargo').length;
      const bonusMult = 1 + cargoCount * 0.25;
      const names: Record<HarvestNode['kind'], string> = {
        scrap: 'Salvage Steel Pile',
        timber: 'Desert Timber Stack',
        alloy: 'Alloy Ingot Crate',
        cloth: 'Woven Canvas Cache',
        fuel: 'Diesel Drum Stash',
        water: 'Desert Water Cache',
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
        node.kind === 'relic' || node.kind === 'fuel' || node.kind === 'water'
          ? node.amount
          : Math.round(node.amount * bonusMult);
      autoAddItemToContainer(container, node.kind, primaryAmt);

      // Add thematic secondary salvage so Tarkov grid Tetris feels rewarding!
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
        autoAddItemToContainer(container, 'scrap', 12);
      } else if (node.kind === 'water') {
        autoAddItemToContainer(container, 'canteen', 1);
      } else if (node.kind === 'relic') {
        autoAddItemToContainer(container, 'alloy', 10);
        autoAddItemToContainer(container, 'medkit', 1);
      }

      this.nodeContainers.set(nodeId, container);
    }
    return container;
  }

  /**
   * Call after taking items out of a node container: once empty, marks the world node harvested & advances scavenger quest!
   */
  syncHarvestNodeAfterLoot(nodeId: string): void {
    const node = this.nodes.find((n) => n.id === nodeId);
    const container = this.nodeContainers.get(nodeId);
    if (!node || !container) return;
    if (container.items.length === 0 && !node.harvested) {
      node.harvested = true;
      node.respawnTimer = 420;
      this.nodeContainers.delete(nodeId);
      this.stats.nodesHarvested += 1;
      this.advanceQuest('scavenge_wrecks', 1);
      this.pushNotification(`Cleared ${container.name}!`, 'good', 3.2);
    }
  }

  /**
   * Uses a consumable item directly from Pockets, a Deployed Backpack, or a Loot Cache.
   */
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

  /**
   * Offloads all depositable salvage items (Scrap, Timber, Alloy, Cloth, Fuel, Water, Relics)
   * from a backpack or pockets directly into the Crawler's main building & fuel stores!
   */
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
          summary.push(`+${move}L Fuel`);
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

  /**
   * Returns sprint speed multiplier based on worn backpack weight (encouraging dropping heavy packs before combat!).
   */
  getCarrySpeedMultiplier(): number {
    if (!this.wornBackpack) return 1.05; // Light & nimble without backpack!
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
    node.respawnTimer = 420;

    const cargoCount = this.crawler.modules.filter((m) => m.type === 'cargo').length;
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
      label = `+${node.amount}L Diesel Fuel`;
    } else if (node.kind === 'water') {
      this.crawler.waterReserve = Math.min(this.crawler.maxWaterReserve, this.crawler.waterReserve + node.amount);
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 18);
      label = `+${node.amount}L Water & Hydration`;
    } else if (node.kind === 'relic') {
      this.crawler.relics += node.amount;
      this.crawler.credits += 25;
      label = `+${node.amount} Old-World Relic (+25 Credits)`;
    }

    this.stats.nodesHarvested += 1;
    this.advanceQuest('scavenge_wrecks', 1);
    this.pushNotification(`Scavenged ${label}`, 'good', 3.5);
    return { ok: true, message: `Scavenged ${label}` };
  }

  buyTradeItem(itemId: string): SimActionResult {
    const item = TRADE_ITEMS.find((t) => t.id === itemId);
    if (!item) return { ok: false, message: 'Unknown item.' };
    if (this.crawler.credits < item.buyPrice) return { ok: false, message: `Need ${item.buyPrice} Credits.` };

    if (item.resource === 'water') {
      this.crawler.waterReserve = Math.min(this.crawler.maxWaterReserve, this.crawler.waterReserve + item.batchAmount);
    } else if (item.resource === 'fuel') {
      this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + item.batchAmount);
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
    } else if (item.resource === 'fuel') {
      if (this.crawler.fuel < item.batchAmount) return { ok: false, message: 'Not enough Fuel to sell.' };
      this.crawler.fuel -= item.batchAmount;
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

  registerEnemyDefeated(kind: 'raider' | 'skiff' | 'stalker' | 'wurm'): void {
    this.stats.enemiesDefeated += 1;
    const rewards = {
      raider: { credits: 22, scrap: 14, alloy: 3, cloth: 6, ammo: 6, relic: 0 },
      skiff: { credits: 45, scrap: 32, alloy: 10, cloth: 4, ammo: 10, relic: 0 },
      stalker: { credits: 28, scrap: 16, alloy: 4, cloth: 8, ammo: 0, relic: 0 },
      wurm: { credits: 110, scrap: 60, alloy: 24, cloth: 12, ammo: 0, relic: 1 },
    }[kind];
    this.crawler.credits += rewards.credits;
    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + rewards.scrap);
    this.crawler.alloy += rewards.alloy;
    this.crawler.cloth += rewards.cloth;
    this.player.ammo += rewards.ammo;
    this.crawler.relics += rewards.relic;
    this.advanceQuest('hunt_threats', 1);
    this.pushNotification(
      `Target Defeated! +${rewards.credits} Cr, +${rewards.scrap} Scrap, +${rewards.alloy} Alloy${rewards.relic ? ', +1 Relic' : ''}`,
      'good',
      3.8,
    );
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

    this.updateWeather(safeDt);

    const prevX = this.crawler.x;
    const prevY = this.crawler.y;
    const prevZ = this.crawler.z;
    const prevYaw = this.crawler.yaw;

    const throttleSpec = THROTTLE_SPECS[this.crawler.throttle];
    const chassis = this.getChassisSpec();
    let targetSpeed = throttleSpec.speed * chassis.speedBonus;

    if (this.weather.phase === 'storm') {
      targetSpeed *= 0.82;
    }

    if (this.crawler.throttle !== 0) {
      const burn = throttleSpec.fuelPerSecond * safeDt;
      if (this.crawler.fuel > 0) {
        this.crawler.fuel = Math.max(0, this.crawler.fuel - burn);
        if (this.crawler.fuel <= 0.01) {
          this.crawler.throttle = 0;
          targetSpeed = 0;
          this.pushNotification('FUEL DEPLETED — Crawler tracks halted!', 'danger', 6.0);
        }
      } else {
        this.crawler.throttle = 0;
        targetSpeed = 0;
      }
    }

    const accelRate = 1.4;
    this.crawler.speed += (targetSpeed - this.crawler.speed) * Math.min(1, safeDt * accelRate);
    if (Math.abs(this.crawler.speed) < 0.01 && targetSpeed === 0) {
      this.crawler.speed = 0;
    }

    const canTurn = this.crawler.fuel > 0.05;
    if (canTurn && Math.abs(this.crawler.turnInput) > 0.01) {
      const turnRate = 0.24;
      this.crawler.yaw += this.crawler.turnInput * turnRate * safeDt;
      if (this.crawler.throttle === 0) {
        this.crawler.fuel = Math.max(0, this.crawler.fuel - 0.14 * safeDt);
      }
    }

    const forwardX = -Math.sin(this.crawler.yaw);
    const forwardZ = -Math.cos(this.crawler.yaw);
    const nextX = this.crawler.x + forwardX * this.crawler.speed * safeDt;
    const nextZ = this.crawler.z + forwardZ * this.crawler.speed * safeDt;

    const distFromOrigin = Math.hypot(nextX, nextZ);
    const maxCrawlerRadius = WORLD_RADIUS - 75;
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
        this.pushNotification('Canyon Rim reached — steer back toward the basin.', 'warn', 4.0);
      }
    }

    // Prevent the massive Crawler from passing through sandstone Mesas, Outpost Bunkers, or huge Wrecks
    const crawlerFootprintRadius = Math.max(this.crawler.cols, this.crawler.rows) * TILE_SIZE * 0.52;
    for (const col of this.worldColliders) {
      if (col.tag !== 'mesa' && col.tag !== 'outpost_bunker' && col.tag !== 'wreck_hull' && col.tag !== 'camp_tower') {
        continue;
      }
      const res = resolveCircleVsStaticCollider(
        this.crawler.x,
        this.crawler.y,
        this.crawler.z,
        crawlerFootprintRadius,
        8.0,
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
      (this.crawler.rows * TILE_SIZE) / 2,
      (this.crawler.cols * TILE_SIZE) / 2,
    );
    this.crawler.y += (slope.centerY - this.crawler.y) * Math.min(1, safeDt * 6.0);
    this.crawler.pitch += (slope.pitch - this.crawler.pitch) * Math.min(1, safeDt * 3.5);
    this.crawler.roll += (slope.roll - this.crawler.roll) * Math.min(1, safeDt * 3.5);

    // Sync any backpacks dropped aboard the Crawler deck so they travel seamlessly with the platform!
    for (const dp of this.deployedBackpacks) {
      if (!dp.onCrawler) continue;
      const wPos = this.localToWorld(dp.localX, dp.localY, dp.localZ);
      dp.x = wPos.x;
      dp.y = wPos.y;
      dp.z = wPos.z;
      dp.yaw = this.crawler.yaw + dp.localYaw;
    }

    // Passive Module Production & Shelter Detection
    const stormWaterMult = this.weather.phase === 'storm' ? 2.0 : 1.0;
    let shelterModuleCount = 0;
    let wallCount = 0;
    let houseCount = 0;

    for (const mod of this.crawler.modules) {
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
      if (def.providesShelter) shelterModuleCount += 1;
      if (mod.type === 'wall') wallCount += 1;
      if (mod.type === 'house') houseCount += 1;
      if (mod.cooldown > 0) mod.cooldown = Math.max(0, mod.cooldown - safeDt);
    }

    // Player Survival Simulation
    this.player.distanceFromCrawler = Math.hypot(
      playerWorldX - this.crawler.x,
      playerWorldZ - this.crawler.z,
    );

    const nearOutpost = this.pois.some(
      (p) => p.kind === 'outpost' && Math.hypot(playerWorldX - p.x, playerWorldZ - p.z) < p.radius + 10,
    );

    for (const poi of this.pois) {
      if (!poi.discovered) {
        const dPlayer = Math.hypot(playerWorldX - poi.x, playerWorldZ - poi.z);
        const dCrawler = Math.hypot(this.crawler.x - poi.x, this.crawler.z - poi.z);
        if (Math.min(dPlayer, dCrawler) < 115) {
          poi.discovered = true;
          this.pushNotification(`Discovered ${poi.name}`, 'info', 4.5);
        }
      }
    }

    this.player.sheltered = nearOutpost || (this.player.onCrawler && shelterModuleCount > 0);

    // Crew House Well-Rested Recovery Buff + Passive On-Deck House aura
    const isRested = this.player.restedBonusTimer > 0;
    if (isRested) {
      this.player.restedBonusTimer = Math.max(0, this.player.restedBonusTimer - safeDt);
      if (this.player.health > 0 && this.player.health < this.player.maxHealth) {
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 1.6 * safeDt);
      }
    } else if (this.player.onCrawler && houseCount > 0 && this.player.health > 0 && this.player.health < this.player.maxHealth) {
      // Standing aboard a Crawler with a Crew House slowly ticks gentle recovery
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 0.55 * houseCount * safeDt);
    }

    // Hydration drain (reduced by Well-Rested bonus!)
    let hydrationDrain = this.player.onCrawler ? 0.24 : 0.42;
    if (isSprinting) hydrationDrain += 0.45;
    if (this.weather.phase === 'storm' && !this.player.sheltered) hydrationDrain += 0.35;
    if (isRested) hydrationDrain *= 0.65;
    this.player.hydration = Math.max(0, this.player.hydration - hydrationDrain * safeDt);

    if (this.player.hydration <= 0.1) {
      this.player.health = Math.max(0, this.player.health - 2.4 * safeDt);
    }

    // Sandstorm hazard (mitigated by Armor storm resist & Bulwark Walls!)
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

    if (isSprinting) {
      this.player.stamina = Math.max(0, this.player.stamina - 22 * safeDt);
    } else {
      let recoverRate = this.player.hydration > 20 ? 18 : 9;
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
        this.pushNotification('SANDSTORM APPROACHING — Return to your Crawler or seek shelter!', 'warn', 7.0);
      }
    } else if (w.phase === 'warning') {
      w.intensity = Math.min(0.45, (w.timeInPhase / w.phaseDuration) * 0.45);
      if (w.timeInPhase >= w.phaseDuration) {
        w.phase = 'storm';
        w.timeInPhase = 0;
        w.phaseDuration = 42;
        this.pushNotification('SANDSTORM HIT! Shelter in your Crew House, Bulwark, Medbay, or Outpost!', 'danger', 6.0);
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
