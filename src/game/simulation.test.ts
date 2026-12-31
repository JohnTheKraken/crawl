import { describe, expect, it } from 'vitest';
import { CombatAISystem, hitTestDeckModules } from '../engine/combatAI';
import {
  PLAYER_RADIUS,
  pointHitsStaticCollider,
  resolveCircleVsStaticCollider,
  resolveDeckCollisionsLocal,
} from './collision';
import { canPlaceGridItem, moveItemToPosition, quickTransferItem } from './inventory';
import { GameSimulation } from './simulation';
import { getTerrainHeight } from './terrain';
import { ARMOR_SPECS, DECK_HEIGHT, getDeckHalfWidth, isModuleComplete, MODULE_DEFS, MODULE_SCALE, WEAPON_SPECS } from './types';

describe('Crawl v0.7 — Timed Construction, 9-POI Sparse Basin & Conquest', () => {
  it('starts on a 2x2 Mk I chassis with scavenged starter materials and pre-built Moisture Condenser', () => {
    const sim = new GameSimulation();
    expect(sim.crawler.tier).toBe(1);
    expect(sim.crawler.cols).toBe(2);
    expect(sim.crawler.rows).toBe(2);
    expect(sim.crawler.modules.length).toBe(1);
    expect(sim.crawler.modules[0].type).toBe('condenser');
    expect(isModuleComplete(sim.crawler.modules[0])).toBe(true);
    expect(sim.canPlaceModule('cannon', 1, 0).ok).toBe(true);
    expect(sim.canPlaceModule('wall', 1, 0).ok).toBe(true);
    expect(sim.canPlaceModule('house', 1, 0).ok).toBe(true);
    expect(sim.canPlaceModule('armory', 1, 0).ok).toBe(true);
    expect(sim.canPlaceModule('smithy', 1, 0).ok).toBe(true);
  });

  it('requires ~50-70s timed construction with progress bar, gates bonuses until 100%, and refunds 100% if canceled early vs 65% once built', () => {
    const sim = new GameSimulation();
    const initialHullMax = sim.crawler.maxHull;
    const initialScrap = sim.crawler.scrap;
    const initialTimber = sim.crawler.timber;

    // Cannot overwrite occupied (0,0)
    expect(sim.placeModule('cannon', 0, 0).ok).toBe(false);

    // Lay Bulwark Wall blueprint on (1,0) -> starts at 0% (50s build time), hull bonus not granted yet!
    const laid = sim.placeModule('wall', 1, 0, 1);
    expect(laid.ok).toBe(true);
    const wallMod = sim.getModuleAt(1, 0)!;
    expect(wallMod.buildDuration).toBe(MODULE_DEFS.wall.buildTime);
    expect(wallMod.buildDuration).toBeGreaterThanOrEqual(50);
    expect(wallMod.buildProgress).toBe(0);
    expect(isModuleComplete(wallMod)).toBe(false);
    expect(sim.crawler.scrap).toBe(initialScrap - (MODULE_DEFS.wall.cost.scrap ?? 0));
    expect(sim.crawler.timber).toBe(initialTimber - (MODULE_DEFS.wall.cost.timber ?? 0));
    expect(sim.crawler.maxHull).toBe(initialHullMax); // Not online until 100%!
    expect(sim.quests.find((q) => q.id === 'first_crawl')?.completed).toBe(false);

    // Partial construction (25s / 50s -> 50%) still preserves unfinished state
    const mid = sim.advanceModuleConstruction(wallMod.id, 25);
    expect(mid.ok).toBe(true);
    expect(mid.completed).toBe(false);
    expect(mid.progressPct).toBe(50);
    expect(isModuleComplete(wallMod)).toBe(false);

    // Canceling an unfinished blueprint refunds 100% of materials!
    expect(sim.dismantleModule(1, 0).ok).toBe(true);
    expect(sim.crawler.scrap).toBe(initialScrap);
    expect(sim.crawler.timber).toBe(initialTimber);

    // Lay again and construct all the way to 100% -> unlocks hull bonus, quest, and banner!
    expect(sim.placeModule('wall', 1, 0, 1).ok).toBe(true);
    const wallMod2 = sim.getModuleAt(1, 0)!;
    const fin = sim.advanceModuleConstruction(wallMod2.id, wallMod2.buildDuration);
    expect(fin.completed).toBe(true);
    expect(isModuleComplete(wallMod2)).toBe(true);
    expect(sim.crawler.maxHull).toBe(initialHullMax + MODULE_DEFS.wall.hullBonus);
    expect(sim.quests.find((q) => q.id === 'first_crawl')?.completed).toBe(true);
    expect(sim.bannerAlert?.kind).toBe('build');

    // Dismantling a completed building recovers 65% of Scrap & Timber
    const beforeScrap = sim.crawler.scrap;
    const beforeTimber = sim.crawler.timber;
    const dis = sim.dismantleModule(1, 0);
    expect(dis.ok).toBe(true);
    expect(sim.crawler.scrap).toBe(beforeScrap + Math.round((MODULE_DEFS.wall.cost.scrap ?? 0) * 0.65));
    expect(sim.crawler.timber).toBe(beforeTimber + Math.round((MODULE_DEFS.wall.cost.timber ?? 0) * 0.65));
    expect(sim.crawler.maxHull).toBe(initialHullMax);
  });

  it('physically intercepts enemy projectiles with completed Bulwark Walls to shield players and buildings behind them', () => {
    const sim = new GameSimulation();
    expect(sim.placeModule('wall', 1, 0, 0, true).ok).toBe(true);
    const wallMod = sim.getModuleAt(1, 0)!;
    const tile = sim.getTileLocalCenter(1, 0);

    // Point right on the Bulwark Wall's forward -Z rampart shield (scaled by MODULE_SCALE)
    const hit = hitTestDeckModules(
      sim,
      tile.lx,
      DECK_HEIGHT + 1.8 * MODULE_SCALE,
      tile.lz - 3.5 * MODULE_SCALE,
    );
    expect(hit?.id).toBe(wallMod.id);

    const hpBefore = wallMod.hp;
    const dmgRes = sim.damageModule(wallMod.id, 25);
    expect(dmgRes.wasWall).toBe(true);
    expect(dmgRes.destroyed).toBe(false);
    expect(wallMod.hp).toBe(hpBefore - 25);
    expect(sim.stats.shotsBlockedByWalls).toBe(1);

    // Repair all damaged deck structures
    const rep = sim.repairAllModules();
    expect(rep.ok).toBe(true);
    expect(wallMod.hp).toBe(wallMod.maxHp);
  });

  it('grants Crew House recovery bonuses and Well-Rested passive regen once completed', () => {
    const sim = new GameSimulation();
    expect(sim.placeModule('house', 1, 0).ok).toBe(true);
    const house = sim.getModuleAt(1, 0)!;
    // Unfinished Crew House cannot be rested in yet!
    expect(sim.interactWithModule(house).ok).toBe(false);

    // Complete construction -> Crew House works!
    sim.advanceModuleConstruction(house.id, house.buildDuration);

    sim.player.health = 40;
    sim.player.hydration = 50;
    sim.player.stamina = 20;

    const rest = sim.interactWithModule(house);
    expect(rest.ok).toBe(true);
    expect(sim.player.health).toBe(90);
    expect(sim.player.hydration).toBe(85);
    expect(sim.player.stamina).toBe(100);
    expect(sim.player.restedBonusTimer).toBe(180);

    // Step simulation and confirm Well-Rested ticks health upward
    const hpBefore = sim.player.health;
    for (let i = 0; i < 20; i++) {
      sim.step(0.1, sim.crawler.x, sim.crawler.z, false);
    }
    expect(sim.player.health).toBeGreaterThan(hpBefore);
  });

  it('crafts weapons at the Armory and forges damage-mitigating armor at the Smithy', () => {
    const sim = new GameSimulation();
    sim.crawler.scrap = 300;
    sim.crawler.timber = 120;
    sim.crawler.alloy = 120;
    sim.crawler.cloth = 120;

    // Build Armory & craft Dune Scattergun
    expect(sim.placeModule('armory', 1, 0, 0, true).ok).toBe(true);
    const wCraft = sim.craftWeapon('scattergun');
    expect(wCraft.ok).toBe(true);
    expect(sim.player.equippedWeapon).toBe('scattergun');
    expect(sim.player.magSize).toBe(WEAPON_SPECS.scattergun.magSize);
    expect(sim.quests.find((q) => q.id === 'forge_gear')?.completed).toBe(true);

    // Build Smithy & forge Sand-Steel Cuirass
    expect(sim.placeModule('smithy', 1, 1, 0, true).ok).toBe(true);
    const aCraft = sim.craftArmor('sand_cuirass');
    expect(aCraft.ok).toBe(true);
    expect(sim.player.equippedArmor).toBe('sand_cuirass');
    expect(sim.player.maxHealth).toBe(100 + ARMOR_SPECS.sand_cuirass.maxHealthBonus);

    // Verify armor damage reduction on damagePlayer()
    const hpBefore = sim.player.health;
    sim.damagePlayer(50);
    const expectedLoss = 50 * (1 - ARMOR_SPECS.sand_cuirass.damageReduction);
    expect(sim.player.health).toBeCloseTo(hpBefore - expectedLoss, 4);
  });

  it('expands the crawler grid from 2x2 to 3x2 and unlocks the new third column', () => {
    const sim = new GameSimulation();
    expect(sim.canPlaceModule('wall', 2, 0).ok).toBe(false);

    sim.crawler.scrap = 200;
    sim.crawler.credits = 200;
    sim.crawler.relics = 2;

    const up = sim.upgradeChassis();
    expect(up.ok).toBe(true);
    expect(sim.crawler.tier).toBe(2);
    expect(sim.crawler.cols).toBe(3);
    expect(sim.crawler.rows).toBe(2);
    expect(sim.canPlaceModule('wall', 2, 0).ok).toBe(true);
    expect(sim.quests.find((q) => q.id === 'expand_chassis')?.completed).toBe(true);
  });

  it('moves the crawler slowly on throttle, burns diesel fuel, and halts when empty', () => {
    const sim = new GameSimulation();
    sim.setThrottle(1);
    const startZ = sim.crawler.z;
    const startFuel = sim.crawler.fuel;

    for (let i = 0; i < 40; i++) {
      sim.step(0.05, sim.crawler.x, sim.crawler.z, false);
    }

    expect(sim.crawler.z).toBeLessThan(startZ - 1.5);
    expect(sim.crawler.fuel).toBeLessThan(startFuel);

    sim.crawler.fuel = 0.01;
    sim.step(0.1, sim.crawler.x, sim.crawler.z, false);
    expect(sim.crawler.throttle).toBe(0);
  });

  it('supports multi-material scavenging with Cargo Silo bonus, outpost trading, and sandstorm shelter', () => {
    const sim = new GameSimulation();
    sim.placeModule('cargo', 1, 0, 0, true);
    const alloyNode = sim.nodes.find((n) => n.kind === 'alloy')!;
    const beforeAlloy = sim.crawler.alloy;
    const res = sim.harvestNode(alloyNode.id);
    expect(res.ok).toBe(true);
    expect(sim.crawler.alloy).toBe(beforeAlloy + Math.round(alloyNode.amount * 1.25));

    // Trade timber at outpost
    const timberBefore = sim.crawler.timber;
    expect(sim.buyTradeItem('timber_bundle').ok).toBe(true);
    expect(sim.crawler.timber).toBeGreaterThan(timberBefore);
    expect(sim.quests.find((q) => q.id === 'outpost_trade')?.completed).toBe(true);

    // Sandstorm shelter check: standing downwind behind the completed Cargo Silo blocks the storm!
    sim.weather.phase = 'storm';
    sim.weather.intensity = 1.0;
    sim.weather.windAngle = 0; // Wind blowing +X (East), so standing East (+X) of Cargo Silo at (1,0) is sheltered!
    sim.player.onCrawler = true;
    const cargoTile = sim.getTileLocalCenter(1, 0);
    const behindCargo = sim.localToWorld(cargoTile.lx + 10, DECK_HEIGHT, cargoTile.lz);
    const hpSheltered = sim.player.health;
    sim.step(0.1, behindCargo.x, behindCargo.z, false, behindCargo.y);
    expect(sim.player.sheltered).toBe(true);
    expect(sim.player.health).toBe(hpSheltered);
  });

  it('produces deterministic desert terrain elevations', () => {
    expect(getTerrainHeight(42, -77)).toBe(getTerrainHeight(42, -77));
    expect(Number.isFinite(getTerrainHeight(500, 500))).toBe(true);
  });

  it('enforces solid deck building colliders while keeping Crew House doorways and rear ramp gateway walkable', () => {
    const sim = new GameSimulation();
    // Place completed Crew House on (1, 0)
    expect(sim.placeModule('house', 1, 0, 0, true).ok).toBe(true);
    const tile = sim.getTileLocalCenter(1, 0);

    // Pushing into the Crew House solid side wall should collide and push outward
    const sideWallHit = resolveDeckCollisionsLocal(
      tile.lx - 3.7 * MODULE_SCALE,
      DECK_HEIGHT,
      tile.lz,
      PLAYER_RADIUS,
      sim.crawler.cols,
      sim.crawler.rows,
      sim.crawler.modules,
      -52.0,
    );
    expect(sideWallHit.hit).toBe(true);

    // Walking right through the center front doorway should pass cleanly!
    const doorwayPass = resolveDeckCollisionsLocal(
      tile.lx,
      DECK_HEIGHT,
      tile.lz + 3.6 * MODULE_SCALE,
      PLAYER_RADIUS,
      sim.crawler.cols,
      sim.crawler.rows,
      sim.crawler.modules,
      -52.0,
    );
    expect(doorwayPass.hit).toBe(false);

    // Side deck railing along the wide outer boulevard blocks walking off the side edge (halfW = 43.0)
    const sideRailHit = resolveDeckCollisionsLocal(
      -44.0,
      DECK_HEIGHT,
      0,
      PLAYER_RADIUS,
      sim.crawler.cols,
      sim.crawler.rows,
      sim.crawler.modules,
      -52.0,
    );
    expect(sideRailHit.hit).toBe(true);
    expect(sideRailHit.lx).toBeGreaterThan(-43.0);

    // Monumental 14m central deck avenue (lx=0, lz=0) between building plots stays cleanly walkable!
    const streetPass = resolveDeckCollisionsLocal(
      0,
      DECK_HEIGHT,
      0,
      PLAYER_RADIUS,
      sim.crawler.cols,
      sim.crawler.rows,
      sim.crawler.modules,
      -52.0,
    );
    expect(streetPass.hit).toBe(false);
    expect(sim.getTileAtLocal(0, 0)).toBeNull();

    // Rear central ramp gateway (lx=0, lz=42.9) remains cleanly open
    const rampPass = resolveDeckCollisionsLocal(
      0,
      DECK_HEIGHT,
      42.9,
      PLAYER_RADIUS,
      sim.crawler.cols,
      sim.crawler.rows,
      sim.crawler.modules,
      -52.0,
    );
    expect(rampPass.hit).toBe(false);
  });

  it('blocks entities and projectiles against solid world mesas, outpost bunkers, and derelict wrecks', () => {
    const sim = new GameSimulation();
    const bunker = sim.worldColliders.find((c) => c.tag === 'outpost_bunker')!;
    expect(bunker).toBeDefined();
    expect(bunker.kind).toBe('obb');

    if (bunker.kind === 'obb') {
      const midY = (bunker.minY + bunker.maxY) / 2;
      const push = resolveCircleVsStaticCollider(bunker.cx + 1, bunker.minY + 0.5, bunker.cz, PLAYER_RADIUS, 1.75, bunker);
      expect(push.hit).toBe(true);
      expect(pointHitsStaticCollider(bunker.cx, midY, bunker.cz, bunker)).toBe(true);
    }
  });

  it('supports Tarkov 2D grid backpack deployment, item rotation, cache looting, pack swapping, and Crawler offloading', () => {
    const sim = new GameSimulation();
    expect(sim.wornBackpack).not.toBeNull();
    const starterPackId = sim.wornBackpack!.id;

    // 1. Deploy worn backpack onto Crawler deck and confirm it rides along with the moving Crawler
    const deployRes = sim.deployWornBackpack(0, DECK_HEIGHT, 2, 0);
    expect(deployRes.ok).toBe(true);
    expect(sim.wornBackpack).toBeNull();
    const deployed = sim.getDeployedBackpackById(starterPackId)!;
    expect(deployed).toBeDefined();
    expect(deployed.onCrawler).toBe(true);

    const startPackZ = deployed.z;
    sim.setThrottle(1);
    for (let i = 0; i < 20; i++) {
      sim.step(0.05, sim.crawler.x, sim.crawler.z, false);
    }
    expect(deployed.z).toBeLessThan(startPackZ - 0.5);

    // 2. Open a desert Timber loot cache and rotate a 3x1 Timber plank into 1x3 inside the deployed backpack!
    const timberNode = sim.nodes.find((n) => n.kind === 'timber')!;
    const cache = sim.openHarvestNodeContainer(timberNode.id)!;
    expect(cache.items.length).toBeGreaterThan(0);
    const timberItem = cache.items.find((i) => i.kind === 'timber')!;
    expect(canPlaceGridItem(deployed.backpack, 'timber', 4, 0, true)).toBe(true);
    const placedRot = moveItemToPosition(cache, deployed.backpack, timberItem.id, 4, 0, true);
    expect(placedRot.ok).toBe(true);

    // Quick-transfer remaining items out of cache -> marks desert node harvested!
    while (cache.items.length > 0) {
      expect(quickTransferItem(cache, deployed.backpack, cache.items[0].id).ok).toBe(true);
    }
    sim.syncHarvestNodeAfterLoot(timberNode.id);
    expect(timberNode.harvested).toBe(true);

    // 3. Put the backpack back on, then swap with a larger 6x5 Raider Captain's Pack (future PvP flow!)
    expect(sim.equipDeployedBackpack(starterPackId).ok).toBe(true);
    expect(sim.wornBackpack?.id).toBe(starterPackId);

    const raiderPack = sim.deployedBackpacks.find((d) => d.backpack.tier === 'hauler')!;
    expect(raiderPack).toBeDefined();
    const raiderPackId = raiderPack.backpack.id;
    expect(sim.equipDeployedBackpack(raiderPackId).ok).toBe(true);
    expect(sim.wornBackpack?.id).toBe(raiderPackId);
    expect(sim.wornBackpack?.cols).toBe(6);
    // Starter pack was dropped right on the ground in its place!
    expect(sim.getDeployedBackpackById(starterPackId)).toBeDefined();

    // 4. Offload salvage from worn pack into Crawler Stores (keeping non-depositable ammo/medkits!)
    const alloyBefore = sim.crawler.alloy;
    const offloadRes = sim.offloadContainerToCrawler(sim.wornBackpack!);
    expect(offloadRes.ok).toBe(true);
    expect(sim.crawler.alloy).toBeGreaterThan(alloyBefore);
    // Ammo stays inside the pack until used!
    expect(sim.wornBackpack!.items.some((i) => i.kind === 'ammo')).toBe(true);
  });

  it('starts on scarce Gasoline, unlocks Solar Drive on completed Level 1 Solar Panel for zero-gasoline CREEP speed, and adapts to Bio-Fuel', () => {
    const sim = new GameSimulation();
    expect(sim.crawler.fuelMode).toBe('gasoline');
    expect(sim.crawler.fuel).toBeLessThanOrEqual(70); // Scarce starting gasoline

    // 1. Lay Solar Panel Array blueprint -> solar drive NOT unlocked until construction reaches 100%!
    expect(sim.placeModule('solar', 1, 0).ok).toBe(true);
    expect(sim.getSolarPanelCount()).toBe(0);
    expect(sim.crawler.unlockedFuelModes).not.toContain('solar');

    const solarMod = sim.getModuleAt(1, 0)!;
    sim.advanceModuleConstruction(solarMod.id, solarMod.buildDuration);
    expect(sim.getSolarPanelCount()).toBe(1);
    expect(sim.crawler.unlockedFuelModes).toContain('solar');
    expect(sim.getMaxAllowedThrottle('solar')).toBe(1);

    // Switch to Solar Drive during daytime -> trying throttle 2 clamps to CREEP (1) and moves with ZERO gasoline burn!
    expect(sim.setFuelMode('solar').ok).toBe(true);
    sim.timeOfDay = 0.25; // High noon sun
    sim.setThrottle(2);
    expect(sim.crawler.throttle).toBe(1);

    const gasBefore = sim.crawler.fuel;
    const zBefore = sim.crawler.z;
    for (let i = 0; i < 40; i++) {
      sim.step(0.05, sim.crawler.x, sim.crawler.z, false);
    }
    expect(sim.crawler.z).toBeLessThan(zBefore - 1.5);
    expect(sim.crawler.fuel).toBe(gasBefore); // Zero gasoline consumed!

    // 2. Completing a 2nd Solar Panel Array unlocks CRUISE (throttle 2)
    sim.crawler.scrap += 60;
    sim.crawler.alloy += 30;
    expect(sim.placeModule('solar', 1, 1, 0, true).ok).toBe(true);
    expect(sim.getMaxAllowedThrottle('solar')).toBe(2);

    // 3. Craft Gasoline + Install Bio-Fuel Adapter + Brew Bio-Fuel
    sim.crawler.fuel = 20;
    sim.crawler.scrap = 120;
    sim.crawler.alloy = 50;
    sim.crawler.timber = 40;
    sim.crawler.waterReserve = 60;

    expect(sim.craftGasoline().ok).toBe(true);
    expect(sim.crawler.fuel).toBe(44);

    expect(sim.unlockBiofuelAdapter().ok).toBe(true);
    expect(sim.crawler.unlockedFuelModes).toContain('biofuel');
    const bioBefore = sim.crawler.biofuel;
    expect(sim.craftBiofuel().ok).toBe(true);
    expect(sim.crawler.biofuel).toBe(bioBefore + 28);
    expect(sim.setFuelMode('biofuel').ok).toBe(true);
  });

  it('populates a 25%-sparser 9-POI 7.2 km rolling-dune desert with named Champions, Conquest Bounties, Exploration Bonuses, Food survival & Shelter', () => {
    const sim = new GameSimulation();
    const combat = new CombatAISystem(sim);

    const kinds = new Set(sim.pois.map((p) => p.kind));
    expect(kinds.has('town')).toBe(true);
    expect(kinds.has('caravan')).toBe(true);
    expect(kinds.has('raid_site')).toBe(true);
    expect(kinds.has('fortress')).toBe(true);
    expect(kinds.has('cave')).toBe(true);
    expect(kinds.has('raider_camp')).toBe(true);
    expect(kinds.has('oasis')).toBe(true);
    expect(kinds.has('outpost')).toBe(true);
    expect(kinds.has('wreck')).toBe(true);

    // 25% sparser 7.2 km desert (12 -> 9 unique landmarks!)
    expect(sim.pois.length).toBe(9);
    const towns = sim.pois.filter((p) => p.kind === 'town');
    expect(towns.length).toBe(1);
    const ironspire = towns[0];
    expect(ironspire.id).toBe('town_ironspire');
    const townCaches = sim.nodes.filter((n) => n.poiId === ironspire.id);
    expect(townCaches.length).toBeGreaterThanOrEqual(7);
    expect(sim.worldColliders.some((c) => c.tag === 'town_hall')).toBe(true);
    expect(sim.worldColliders.some((c) => c.tag === 'town_wall')).toBe(true);

    // Hostile POI garrisons include named Boss Champions & clearing awards Conquest Bounty + Vault Pack!
    const citadelGarrison = combat.getPOIGarrisonCounts('fortress_irongate');
    expect(citadelGarrison.total).toBeGreaterThanOrEqual(4);
    expect(citadelGarrison.boss?.isBoss).toBe(true);
    expect(citadelGarrison.boss?.bossTitle).toContain('Warlord Korr');

    const crBefore = sim.crawler.credits;
    const relicsBefore = sim.crawler.relics;
    const packsBefore = sim.deployedBackpacks.length;
    expect(sim.markPOICleared('fortress_irongate')).toBe(true);
    expect(sim.pois.find((p) => p.id === 'fortress_irongate')?.cleared).toBe(true);
    expect(sim.stats.poisCleared).toBe(1);
    expect(sim.crawler.credits).toBeGreaterThan(crBefore + 150);
    expect(sim.crawler.relics).toBe(relicsBefore + 2);
    expect(sim.deployedBackpacks.length).toBe(packsBefore + 1); // Vault Pack spawned!
    expect(sim.bannerAlert?.kind).toBe('victory');

    // Scavenging all caches in a safe exploration POI (Rustgate Waystation) marks it cleared with bonus!
    const rustNodes = sim.nodes.filter((n) => n.poiId === 'outpost_rustgate');
    expect(rustNodes.length).toBeGreaterThanOrEqual(2);
    for (const rn of rustNodes) {
      sim.harvestNode(rn.id);
    }
    expect(sim.pois.find((p) => p.id === 'outpost_rustgate')?.cleared).toBe(true);
    expect(sim.stats.poisCleared).toBe(2);

    // Dramatic rolling sand dunes & sculpted desert floor relief (>45m elevation swing across basin)
    let minH = Infinity;
    let maxH = -Infinity;
    for (let gx = -2400; gx <= 2400; gx += 200) {
      for (let gz = -2400; gz <= 2400; gz += 200) {
        const h = getTerrainHeight(gx, gz);
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    expect(maxH - minH).toBeGreaterThan(45);

    // Far-flung POIs span well beyond 2600m across the 7.2 km expanse!
    const maxPoiDist = Math.max(...sim.pois.map((p) => Math.hypot(p.x, p.z)));
    expect(maxPoiDist).toBeGreaterThan(2600);

    // Food / Hunger drains over time and eating restores nutrition from Crawler food reserve
    const startNutr = sim.player.nutrition;
    for (let i = 0; i < 40; i++) {
      sim.step(0.1, sim.crawler.x, sim.crawler.z, true);
    }
    expect(sim.player.nutrition).toBeLessThan(startNutr);

    sim.player.nutrition = 45;
    const foodBefore = sim.crawler.foodReserve;
    expect(sim.eatFood().ok).toBe(true);
    expect(sim.player.nutrition).toBeGreaterThan(70);
    expect(sim.crawler.foodReserve).toBeLessThan(foodBefore);

    // Hiding downwind behind a Major Desert Town building OR inside a Cave shelters the player from haboob sandstorms!
    sim.player.onCrawler = false;
    sim.weather.phase = 'storm';
    sim.weather.intensity = 1.0;
    sim.weather.windAngle = 0; // Wind blowing East (+X)
    const townHall = sim.worldColliders.find((c) => c.tag === 'town_hall' && c.kind === 'obb')!;
    expect(townHall.kind).toBe('obb');
    if (townHall.kind === 'obb') {
      const shelterX = townHall.cx + townHall.halfW + 3.5;
      const shelterZ = townHall.cz;
      const hpTown = sim.player.health;
      sim.step(0.1, shelterX, shelterZ, false, getTerrainHeight(shelterX, shelterZ));
      expect(sim.player.sheltered).toBe(true);
      expect(sim.player.shelterSource).toBe('cover');
      expect(sim.player.health).toBe(hpTown);
    }

    const cave = sim.pois.find((p) => p.kind === 'cave')!;
    const hpCave = sim.player.health;
    sim.step(0.1, cave.x, cave.z, false, getTerrainHeight(cave.x, cave.z));
    expect(sim.player.sheltered).toBe(true);
    expect(sim.player.shelterSource).toBe('cave');
    expect(sim.player.health).toBe(hpCave);
  });

  it('collides sandstorms with world objects, Bulwark Walls, and Crawler hull so hiding downwind stops HP damage', () => {
    const sim = new GameSimulation();
    sim.weather.phase = 'storm';
    sim.weather.intensity = 1.0;
    sim.weather.windAngle = 0; // Wind blowing East (+X), upwind is West (-X)
    sim.player.hydration = 100;
    sim.player.nutrition = 100;

    // 1. Standing exposed in open desert far from cover -> takes storm HP damage
    const openX = 500;
    const openZ = 500;
    sim.player.onCrawler = false;
    sim.player.health = 100;
    sim.step(0.5, openX, openZ, false, getTerrainHeight(openX, openZ));
    expect(sim.player.sheltered).toBe(false);
    expect(sim.player.shelterSource).toBe('none');
    expect(sim.player.health).toBeLessThan(100);

    // 2. Standing downwind (+X) behind a solid world bunker -> sheltered, 0 HP damage!
    const bunker = sim.worldColliders.find((c) => c.tag === 'outpost_bunker' && c.kind === 'obb')!;
    expect(bunker.kind).toBe('obb');
    if (bunker.kind === 'obb') {
      const leeX = bunker.cx + bunker.halfW + 3;
      const leeZ = bunker.cz;
      sim.player.health = 85;
      sim.step(0.5, leeX, leeZ, false, getTerrainHeight(leeX, leeZ));
      expect(sim.player.sheltered).toBe(true);
      expect(sim.player.shelterSource).toBe('cover');
      expect(sim.player.health).toBe(85);

      // Stepping to the upwind (-X) side of the exact same bunker -> exposed & takes HP damage!
      const windwardX = bunker.cx - bunker.halfW - 3;
      sim.step(0.5, windwardX, leeZ, false, getTerrainHeight(windwardX, leeZ));
      expect(sim.player.sheltered).toBe(false);
      expect(sim.player.health).toBeLessThan(85);
    }

    // 3. Standing downwind behind a completed Bulwark Wall on the Crawler deck -> sheltered, 0 HP damage!
    sim.crawler.alloy += 200;
    sim.crawler.scrap += 200;
    sim.crawler.timber += 200;
    expect(sim.placeModule('wall', 1, 0, 0, true).ok).toBe(true);
    sim.weather.windAngle = Math.PI / 2; // Wind blowing South (+Z), wall runs along X at negative local Z
    sim.player.onCrawler = true;
    const wallTile = sim.getTileLocalCenter(1, 0);

    const behindWall = sim.localToWorld(wallTile.lx, DECK_HEIGHT, wallTile.lz + 2);
    sim.player.health = 80;
    sim.step(0.5, behindWall.x, behindWall.z, false, behindWall.y);
    expect(sim.player.sheltered).toBe(true);
    expect(sim.player.shelterSource).toBe('cover');
    expect(sim.player.health).toBe(80);

    // Stepping to the upwind (-Z) side in front of the Bulwark Wall -> exposed & takes HP damage!
    const inFrontOfWall = sim.localToWorld(wallTile.lx, DECK_HEIGHT, wallTile.lz - 12);
    sim.step(0.5, inFrontOfWall.x, inFrontOfWall.z, false, inFrontOfWall.y);
    expect(sim.player.sheltered).toBe(false);
    expect(sim.player.health).toBeLessThan(80);

    // 4. Standing on foot downwind (+X) behind the colossal Crawler hull -> sheltered, 0 HP damage!
    sim.weather.windAngle = 0; // Wind blowing East (+X)
    sim.player.onCrawler = false;
    const crawlerHalfW = getDeckHalfWidth(sim.crawler.cols) + 3.6;
    const behindCrawlerX = sim.crawler.x + crawlerHalfW + 6;
    const behindCrawlerZ = sim.crawler.z;
    sim.player.health = 75;
    sim.step(0.5, behindCrawlerX, behindCrawlerZ, false, getTerrainHeight(behindCrawlerX, behindCrawlerZ));
    expect(sim.player.sheltered).toBe(true);
    expect(sim.player.shelterSource).toBe('crawler');
    expect(sim.player.health).toBe(75);
  });

  it('prevents 60Hz sprint/walk jitter via stamina exhaustion hysteresis when holding Shift+W continuously', () => {
    const sim = new GameSimulation();
    const dt = 1 / 60;
    let transitions = 0;
    let prevSprinting = false;
    let sawExhausted = false;
    let recoveredFromExhausted = false;

    // Hold Shift+W continuously for 10 full seconds (600 frames at 60Hz)
    for (let i = 0; i < 600; i++) {
      sim.step(dt, sim.crawler.x, sim.crawler.z, true);
      if (i > 0 && sim.player.isSprinting !== prevSprinting) {
        transitions++;
      }
      prevSprinting = sim.player.isSprinting;
      if (sim.player.sprintExhausted) {
        sawExhausted = true;
        // While exhausted/winded, must NEVER flip back to sprinting until stamina >= 25
        expect(sim.player.isSprinting).toBe(false);
      } else if (sawExhausted && sim.player.isSprinting) {
        recoveredFromExhausted = true;
      }
    }

    expect(sawExhausted).toBe(true);
    expect(recoveredFromExhausted).toBe(true);
    // Clean hysteresis produces only a handful of smooth cycles across 10s (never 100+ 60Hz jitters!)
    expect(transitions).toBeLessThanOrEqual(6);
  });
});
