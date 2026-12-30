import { describe, expect, it } from 'vitest';
import { GameSimulation } from './simulation';
import { getTerrainHeight } from './terrain';
import { MODULE_DEFS } from './types';

describe('Crawl — GameSimulation', () => {
  it('starts on a 2x2 Mk I chassis with a starter Moisture Condenser', () => {
    const sim = new GameSimulation();
    expect(sim.crawler.tier).toBe(1);
    expect(sim.crawler.cols).toBe(2);
    expect(sim.crawler.rows).toBe(2);
    expect(sim.crawler.modules.length).toBe(1);
    expect(sim.crawler.modules[0].type).toBe('condenser');
    expect(sim.crawler.scrap).toBeGreaterThanOrEqual(MODULE_DEFS.cannon.scrapCost);
  });

  it('builds and dismantles deck modules with accurate resource accounting and capacity bonuses', () => {
    const sim = new GameSimulation();
    const initialHullMax = sim.crawler.maxHull;
    const initialScrap = sim.crawler.scrap;

    // Cannot overwrite occupied (0,0)
    expect(sim.placeModule('cannon', 0, 0).ok).toBe(false);

    // Build Bulwark Wall on (1,0)
    const built = sim.placeModule('wall', 1, 0, 1);
    expect(built.ok).toBe(true);
    expect(sim.crawler.scrap).toBe(initialScrap - MODULE_DEFS.wall.scrapCost);
    expect(sim.crawler.maxHull).toBe(initialHullMax + MODULE_DEFS.wall.hullBonus);
    expect(sim.quests.find((q) => q.id === 'first_crawl')?.completed).toBe(true);

    // Dismantle recovers 65% scrap
    const beforeDismantle = sim.crawler.scrap;
    const dis = sim.dismantleModule(1, 0);
    expect(dis.ok).toBe(true);
    expect(sim.crawler.scrap).toBe(beforeDismantle + Math.round(MODULE_DEFS.wall.scrapCost * 0.65));
    expect(sim.crawler.maxHull).toBe(initialHullMax);
  });

  it('expands the crawler grid from 2x2 to 3x2 and unlocks the new third column', () => {
    const sim = new GameSimulation();
    // Cannot build on col=2 yet
    expect(sim.canPlaceModule('wall', 2, 0).ok).toBe(false);

    // Grant resources for Mk II expansion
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
    sim.setThrottle(1); // CREEP
    const startZ = sim.crawler.z;
    const startFuel = sim.crawler.fuel;

    for (let i = 0; i < 40; i++) {
      sim.step(0.05, sim.crawler.x, sim.crawler.z, false);
    }

    expect(sim.crawler.z).toBeLessThan(startZ - 1.5); // Moves forward along -Z
    expect(sim.crawler.fuel).toBeLessThan(startFuel);

    // Drain fuel and verify crawler stops
    sim.crawler.fuel = 0.01;
    sim.step(0.1, sim.crawler.x, sim.crawler.z, false);
    expect(sim.crawler.throttle).toBe(0);
  });

  it('simulates hydration drain, drinking from water reserve, and sandstorm shelter protection', () => {
    const sim = new GameSimulation();
    sim.player.onCrawler = false;
    const startHyd = sim.player.hydration;

    for (let i = 0; i < 30; i++) {
      sim.step(0.05, 50, 50, true);
    }
    expect(sim.player.hydration).toBeLessThan(startHyd);

    const lowHyd = sim.player.hydration;
    const drink = sim.drinkWater();
    expect(drink.ok).toBe(true);
    expect(sim.player.hydration).toBeGreaterThan(lowHyd);

    // Force an active sandstorm: exposed player takes health damage
    sim.weather.phase = 'storm';
    sim.weather.intensity = 1.0;
    const hpBeforeExposed = sim.player.health;
    sim.step(0.1, 100, 100, false);
    expect(sim.player.sheltered).toBe(false);
    expect(sim.player.health).toBeLessThan(hpBeforeExposed);

    // Build a Bulwark Wall & step aboard Crawler -> player is now sheltered!
    sim.placeModule('wall', 1, 0);
    sim.player.onCrawler = true;
    const hpSheltered = sim.player.health;
    sim.step(0.1, sim.crawler.x, sim.crawler.z, false);
    expect(sim.player.sheltered).toBe(true);
    expect(sim.player.health).toBe(hpSheltered);
  });

  it('supports scavenging with Cargo Silo bonus, outpost trading, and claiming quests', () => {
    const sim = new GameSimulation();
    sim.placeModule('cargo', 1, 0); // +25% salvage bonus
    const scrapNode = sim.nodes.find((n) => n.kind === 'scrap')!;
    const beforeScrap = sim.crawler.scrap;
    const res = sim.harvestNode(scrapNode.id);
    expect(res.ok).toBe(true);
    expect(sim.crawler.scrap).toBe(beforeScrap + Math.round(scrapNode.amount * 1.25));

    // Trade at outpost
    const creditsBefore = sim.crawler.credits;
    const bought = sim.buyTradeItem('ammo_crate');
    expect(bought.ok).toBe(true);
    expect(sim.crawler.credits).toBeLessThan(creditsBefore);
    expect(sim.quests.find((q) => q.id === 'outpost_trade')?.completed).toBe(true);

    const claim = sim.claimQuest('outpost_trade');
    expect(claim.ok).toBe(true);
    expect(sim.quests.find((q) => q.id === 'outpost_trade')?.claimed).toBe(true);
  });

  it('produces deterministic desert terrain elevations', () => {
    expect(getTerrainHeight(42, -77)).toBe(getTerrainHeight(42, -77));
    expect(Number.isFinite(getTerrainHeight(500, 500))).toBe(true);
  });
});
