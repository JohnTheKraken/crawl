import { createInitialHarvestNodes, createInitialPOIs, getCrawlerSlopeAngles } from './terrain';
import {
  CHASSIS_TIERS,
  CrawlerState,
  DECK_HEIGHT,
  GameStats,
  HarvestNode,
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
  WeatherState,
  WORLD_RADIUS,
} from './types';

export interface SimActionResult {
  ok: boolean;
  message: string;
}

export function createInitialQuests(): Quest[] {
  return [
    {
      id: 'first_crawl',
      title: 'Awaken the Crawler',
      description: 'Take the Helm, set your massive tracks in motion, and construct a deck module on your 2×2 platform.',
      objectiveText: 'Build 1 module on your Crawler deck',
      progress: 0,
      target: 1,
      completed: false,
      claimed: false,
      rewardCredits: 60,
      rewardScrap: 45,
      rewardFuel: 25,
      rewardRelics: 0,
    },
    {
      id: 'scavenge_wrecks',
      title: 'Dune Scavenger',
      description: 'Venture off-deck onto the dunes (or plot a slow crawl past wrecks) and harvest desert salvage caches.',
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
      description: 'Defend your mobile base from Desert Raiders and Dune Stalkers using your Scrap Carbine or Deck Cannons.',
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
      description: 'Continue scavenging, trading, and hunting until your rig grows into a 3×3 Mk III Bastion Crawler.',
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
    this.quests = createInitialQuests();
    this.stats = {
      distanceCrawled: 0,
      nodesHarvested: 0,
      enemiesDefeated: 0,
      tradesCompleted: 0,
      modulesBuilt: 0,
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
      scrap: 90, // Enough to immediately build a Cannon, Medbay, or Bulwark on the 2x2 deck!
      maxScrap: starterTier.baseScrapCap,
      credits: 65,
      relics: 0,
      modules: [],
    };

    // Place a starter Moisture Condenser on tile (0, 0) so the 2x2 platform immediately feels alive and gives shelter/water context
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
      magAmmo: 12,
      magSize: 12,
      medkits: 1,
      onCrawler: true,
      sheltered: false,
      distanceFromCrawler: 0,
    };

    this.weather = {
      phase: 'clear',
      intensity: 0,
      timeInPhase: 0,
      phaseDuration: 155, // First sandstorm warning arrives after ~2.5 min of exploration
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
   * Convert a grid slot (col, row) to Crawler-local coordinates (x, y, z).
   * Deck is centered horizontally around (0, DECK_HEIGHT, 0).
   */
  getTileLocalCenter(col: number, row: number): { lx: number; ly: number; lz: number } {
    const deckW = this.crawler.cols * TILE_SIZE;
    const deckL = this.crawler.rows * TILE_SIZE;
    const lx = -deckW / 2 + (col + 0.5) * TILE_SIZE;
    const lz = -deckL / 2 + (row + 0.5) * TILE_SIZE;
    return { lx, ly: DECK_HEIGHT, lz };
  }

  /**
   * Convert Crawler-local coordinates to World coordinates.
   */
  localToWorld(lx: number, ly: number, lz: number): { x: number; y: number; z: number } {
    const cosY = Math.cos(this.crawler.yaw);
    const sinY = Math.sin(this.crawler.yaw);
    const wx = this.crawler.x + lx * cosY + lz * sinY;
    const wz = this.crawler.z - lx * sinY + lz * cosY;
    const wy = this.crawler.y + ly;
    return { x: wx, y: wy, z: wz };
  }

  /**
   * Convert World coordinates into Crawler-local frame (XZ yaw-unrotated).
   */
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
      return { ok: false, message: 'Deck tile is already occupied.' };
    }
    const def = MODULE_DEFS[type];
    if (this.crawler.scrap < def.scrapCost) {
      return { ok: false, message: `Need ${def.scrapCost} Scrap (have ${Math.floor(this.crawler.scrap)}).` };
    }
    if (this.crawler.credits < def.creditCost) {
      return { ok: false, message: `Need ${def.creditCost} Credits (have ${Math.floor(this.crawler.credits)}).` };
    }
    return { ok: true, message: 'Ready to construct.' };
  }

  placeModule(type: ModuleType, col: number, row: number, rotation = 0): SimActionResult {
    const check = this.canPlaceModule(type, col, row);
    if (!check.ok) return check;

    const def = MODULE_DEFS[type];
    this.crawler.scrap -= def.scrapCost;
    this.crawler.credits -= def.creditCost;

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
    this.pushNotification(`Constructed ${def.name} on Deck [${col + 1},${row + 1}]`, 'good');
    return { ok: true, message: `Built ${def.name}.` };
  }

  dismantleModule(col: number, row: number): SimActionResult {
    const idx = this.crawler.modules.findIndex((m) => m.col === col && m.row === row);
    if (idx === -1) return { ok: false, message: 'No module on that tile.' };
    const mod = this.crawler.modules[idx];
    const def = MODULE_DEFS[mod.type];
    this.crawler.modules.splice(idx, 1);
    const refund = Math.round(def.scrapCost * 0.65);
    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + refund);
    this.recomputeCrawlerCapacities(true);
    this.pushNotification(`Dismantled ${def.name} (+${refund} Scrap recovered)`, 'info');
    return { ok: true, message: `Recovered ${refund} Scrap.` };
  }

  canUpgradeChassis(): SimActionResult {
    const next = this.getNextChassisSpec();
    if (!next) return { ok: false, message: 'Crawler is already at maximum Colossus tier!' };
    if (this.crawler.scrap < next.scrapCost) {
      return { ok: false, message: `Need ${next.scrapCost} Scrap.` };
    }
    if (this.crawler.credits < next.creditCost) {
      return { ok: false, message: `Need ${next.creditCost} Credits.` };
    }
    if (this.crawler.relics < next.relicCost) {
      return { ok: false, message: `Need ${next.relicCost} Old-World Relic(s).` };
    }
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
      return { ok: false, message: 'No field medkits! Use a Medical Center or buy one at an Outpost.' };
    }
    this.player.medkits -= 1;
    this.player.health = Math.min(this.player.maxHealth, this.player.health + 45);
    this.pushNotification('Used Field Medkit (+45 HP)', 'good', 3.0);
    return { ok: true, message: 'Healed +45 HP.' };
  }

  interactWithModule(mod: PlacedModule): SimActionResult {
    if (mod.type === 'medbay') {
      if (this.player.health >= this.player.maxHealth && this.player.hydration >= 90) {
        return { ok: false, message: 'Vitals are already nominal.' };
      }
      this.player.health = this.player.maxHealth;
      this.player.hydration = Math.min(this.player.maxHydration, this.player.hydration + 20);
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
      if (this.crawler.scrap < 15) {
        return { ok: false, message: 'Need 15 Scrap to refine into Diesel.' };
      }
      if (this.crawler.fuel >= this.crawler.maxFuel - 1) {
        return { ok: false, message: 'Fuel tanks are already full.' };
      }
      this.crawler.scrap -= 15;
      this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + 25);
      this.pushNotification('Fuel Refinery: Converted 15 Scrap → +25L Diesel!', 'good');
      return { ok: true, message: '+25L Fuel refined.' };
    }
    if (mod.type === 'workshop') {
      return this.repairHullWithScrap(10, 45);
    }
    return { ok: false, message: 'Module operational.' };
  }

  repairHullWithScrap(scrapCost = 12, healAmount = 35): SimActionResult {
    if (this.crawler.hull >= this.crawler.maxHull - 0.5) {
      return { ok: false, message: 'Crawler hull integrity is at 100%.' };
    }
    if (this.crawler.scrap < scrapCost) {
      return { ok: false, message: `Need ${scrapCost} Scrap to weld hull plates.` };
    }
    this.crawler.scrap -= scrapCost;
    this.crawler.hull = Math.min(this.crawler.maxHull, this.crawler.hull + healAmount);
    this.pushNotification(`Welded Hull Plates (+${healAmount} Hull Integrity)`, 'good', 3.0);
    return { ok: true, message: `Repaired +${healAmount} Hull.` };
  }

  harvestNode(nodeId: string): SimActionResult {
    const node = this.nodes.find((n) => n.id === nodeId);
    if (!node || node.harvested) {
      return { ok: false, message: 'Nothing left to salvage here.' };
    }
    node.harvested = true;
    node.respawnTimer = 420; // Replenishes after 7 minutes

    const cargoCount = this.crawler.modules.filter((m) => m.type === 'cargo').length;
    const scrapBonusMult = 1 + cargoCount * 0.25;

    let label = '';
    if (node.kind === 'scrap') {
      const gained = Math.round(node.amount * scrapBonusMult);
      this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + gained);
      label = `+${gained} Scrap`;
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
    this.pushNotification(`Salvaged ${label}`, 'good', 3.5);
    return { ok: true, message: `Salvaged ${label}` };
  }

  buyTradeItem(itemId: string): SimActionResult {
    const item = TRADE_ITEMS.find((t) => t.id === itemId);
    if (!item) return { ok: false, message: 'Unknown item.' };
    if (this.crawler.credits < item.buyPrice) {
      return { ok: false, message: `Need ${item.buyPrice} Credits.` };
    }

    if (item.resource === 'water') {
      this.crawler.waterReserve = Math.min(this.crawler.maxWaterReserve, this.crawler.waterReserve + item.batchAmount);
    } else if (item.resource === 'fuel') {
      this.crawler.fuel = Math.min(this.crawler.maxFuel, this.crawler.fuel + item.batchAmount);
    } else if (item.resource === 'scrap') {
      this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + item.batchAmount);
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
      raider: { credits: 22, scrap: 14, ammo: 6, relic: 0 },
      skiff: { credits: 45, scrap: 36, ammo: 10, relic: 0 },
      stalker: { credits: 28, scrap: 18, ammo: 0, relic: 0 },
      wurm: { credits: 110, scrap: 65, ammo: 0, relic: 1 },
    }[kind];
    this.crawler.credits += rewards.credits;
    this.crawler.scrap = Math.min(this.crawler.maxScrap, this.crawler.scrap + rewards.scrap);
    this.player.ammo += rewards.ammo;
    this.crawler.relics += rewards.relic;
    this.advanceQuest('hunt_threats', 1);
    this.pushNotification(
      `Target Eliminated! +${rewards.credits} Cr, +${rewards.scrap} Scrap${rewards.relic ? ', +1 Relic' : ''}`,
      'good',
      3.5,
    );
  }

  damageCrawlerHull(amount: number): void {
    if (amount <= 0) return;
    this.crawler.hull = Math.max(0, this.crawler.hull - amount);
  }

  damagePlayer(amount: number): void {
    if (amount <= 0) return;
    this.player.health = Math.max(0, this.player.health - amount);
  }

  /**
   * Main fixed-step simulation update. Returns crawler frame delta so the
   * player controller can seamlessly ride atop the moving platform.
   */
  step(
    dt: number,
    playerWorldX: number,
    playerWorldZ: number,
    isSprinting: boolean,
  ): { crawlerDx: number; crawlerDy: number; crawlerDz: number; crawlerDyaw: number; gameOverReason: string | null } {
    const safeDt = Math.min(0.1, Math.max(0, dt));

    // Advance day/night cycle (~12 minutes per full desert day)
    this.timeOfDay += safeDt / 720;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.stats.daysElapsed += 1;
    }

    // Update notifications
    for (let i = this.notifications.length - 1; i >= 0; i--) {
      this.notifications[i].ttl -= safeDt;
      if (this.notifications[i].ttl <= 0) {
        this.notifications.splice(i, 1);
      }
    }

    // 1. Update Sandstorm Weather Cycle
    this.updateWeather(safeDt);

    // 2. Update Crawler Movement & Fuel Burn
    const prevX = this.crawler.x;
    const prevY = this.crawler.y;
    const prevZ = this.crawler.z;
    const prevYaw = this.crawler.yaw;

    const throttleSpec = THROTTLE_SPECS[this.crawler.throttle];
    const chassis = this.getChassisSpec();
    let targetSpeed = throttleSpec.speed * chassis.speedBonus;

    // Sandstorm headwind drags crawler slightly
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

    // Heavy inertia ramp for massive tracked vehicle
    const accelRate = 1.4;
    this.crawler.speed += (targetSpeed - this.crawler.speed) * Math.min(1, safeDt * accelRate);
    if (Math.abs(this.crawler.speed) < 0.01 && targetSpeed === 0) {
      this.crawler.speed = 0;
    }

    // Heavy track turning (can pivot slowly in place if fueled!)
    const canTurn = this.crawler.fuel > 0.05;
    if (canTurn && Math.abs(this.crawler.turnInput) > 0.01) {
      const turnRate = 0.24; // ~14 deg/sec — massive and deliberate
      this.crawler.yaw += this.crawler.turnInput * turnRate * safeDt;
      if (this.crawler.throttle === 0) {
        this.crawler.fuel = Math.max(0, this.crawler.fuel - 0.14 * safeDt);
      }
    }

    const forwardX = -Math.sin(this.crawler.yaw);
    const forwardZ = -Math.cos(this.crawler.yaw);
    const nextX = this.crawler.x + forwardX * this.crawler.speed * safeDt;
    const nextZ = this.crawler.z + forwardZ * this.crawler.speed * safeDt;

    // Keep inside desert basin rim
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

    const distMoved = Math.hypot(this.crawler.x - prevX, this.crawler.z - prevZ);
    this.stats.distanceCrawled += distMoved;
    this.crawler.treadOffset += this.crawler.speed * safeDt;

    // Align crawler elevation & slope with desert dunes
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

    // 3. Passive Module Production (Condensers, Refineries, Workshops)
    const stormWaterMult = this.weather.phase === 'storm' ? 2.0 : 1.0;
    let shelterModuleCount = 0;
    let wallCount = 0;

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
      if (mod.cooldown > 0) mod.cooldown = Math.max(0, mod.cooldown - safeDt);
    }

    // 4. Player Survival Simulation (Hydration, Sandstorm Exposure, Stamina)
    this.player.distanceFromCrawler = Math.hypot(
      playerWorldX - this.crawler.x,
      playerWorldZ - this.crawler.z,
    );

    // Check if near an Outpost (outposts also offer storm shelter!)
    const nearOutpost = this.pois.some(
      (p) => p.kind === 'outpost' && Math.hypot(playerWorldX - p.x, playerWorldZ - p.z) < p.radius + 10,
    );

    // Discover POIs as player or crawler approaches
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

    // Shelter check: inside an outpost, or aboard crawler with a shelter module (Medbay/Wall/Cargo/Workshop)
    this.player.sheltered = nearOutpost || (this.player.onCrawler && shelterModuleCount > 0);

    // Hydration drain: much faster when sprinting across open desert sun, slower aboard base
    let hydrationDrain = this.player.onCrawler ? 0.24 : 0.42;
    if (isSprinting) hydrationDrain += 0.45;
    if (this.weather.phase === 'storm' && !this.player.sheltered) hydrationDrain += 0.35;
    this.player.hydration = Math.max(0, this.player.hydration - hydrationDrain * safeDt);

    if (this.player.hydration <= 0.1) {
      this.player.health = Math.max(0, this.player.health - 2.4 * safeDt);
    }

    // Sandstorm hazard: damages exposed players and abrades unarmored crawler hull
    if (this.weather.phase === 'storm') {
      const stormFactor = this.weather.intensity;
      if (!this.player.sheltered) {
        const deckMitigation = this.player.onCrawler ? 0.5 : 1.0;
        this.player.health = Math.max(0, this.player.health - 2.8 * stormFactor * deckMitigation * safeDt);
      }
      // Walls drastically reduce hull storm abrasion
      const wallMitigation = Math.max(0.15, 1 - wallCount * 0.25);
      this.crawler.hull = Math.max(0, this.crawler.hull - 1.35 * stormFactor * wallMitigation * safeDt);
    }

    // Stamina recovery / drain
    if (isSprinting) {
      this.player.stamina = Math.max(0, this.player.stamina - 22 * safeDt);
    } else {
      const recoverRate = this.player.hydration > 20 ? 18 : 9;
      this.player.stamina = Math.min(100, this.player.stamina + recoverRate * safeDt);
    }

    // Harvest node respawn timers
    for (const node of this.nodes) {
      if (node.harvested && node.respawnTimer > 0) {
        node.respawnTimer -= safeDt;
        if (node.respawnTimer <= 0) {
          node.harvested = false;
        }
      }
    }

    // Check game over conditions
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
        this.pushNotification('SANDSTORM HIT! Shelter aboard a Bulwark/Medbay or Outpost!', 'danger', 6.0);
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
