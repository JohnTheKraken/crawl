import { HarvestKind, HarvestNode, POI, WORLD_RADIUS } from './types';

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/**
 * Deterministic vast desert terrain heightfield across a 7.2 km expanse (WORLD_RADIUS = 3600).
 * Sculpted sweeping rolling sand dunes, high desert plateaus, deep sunken basins, and towering canyon rims.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // 1. Macro Desert Elevation — sweeping high plateaus, broad ridges & deep valleys (~76m total relief!)
  const macroLow = (smoothNoise(x * 0.00085 + 11.4, z * 0.00085 - 6.7) - 0.5) * 58.0;
  const macroMid = (smoothNoise(x * 0.0019 - 23.1, z * 0.0019 + 14.8) - 0.5) * 24.0;

  // 2. Monumental Wind-Carved Rolling Sand Dunes (sweeping golden waves + sharp windward crests)
  const windCoord = x * 0.0054 + z * 0.0036;
  const crossCoord = -x * 0.0028 + z * 0.0058;
  const rollingSwell = Math.sin(windCoord) * 14.5 + Math.cos(crossCoord * 0.82) * 9.5;

  // Sculpted asymmetric dune ridge crests (smooth valleys, crisp sweeping peaks)
  const crestWave = Math.sin(windCoord * 1.65 + smoothNoise(x * 0.0035, z * 0.0035) * 1.8);
  const duneRidges = (1 - Math.abs(crestWave)) * 9.2;

  // 3. Secondary undulating sand ripples
  const ripples = Math.sin(x * 0.014 - z * 0.011) * 2.1;

  // Smooth flat launch basin directly beneath the 86m starter Crawler, ramping fast into huge rolling dunes!
  const spawnFlat = Math.min(1, Math.max(0, (distFromCenter - 85) / 170));

  // Towering outer red-rock canyon rim walls near WORLD_RADIUS (3600m)
  const rimStart = WORLD_RADIUS - 400;
  let rimLift = 0;
  if (distFromCenter > rimStart) {
    const t = Math.min(1, (distFromCenter - rimStart) / 420);
    rimLift = t * t * 98;
  }

  return (macroLow + macroMid + rollingSwell + duneRidges + ripples) * (0.06 + 0.94 * spawnFlat) + rimLift;
}

export function getTerrainNormal(x: number, z: number, step = 4.0): { nx: number; ny: number; nz: number } {
  const hL = getTerrainHeight(x - step, z);
  const hR = getTerrainHeight(x + step, z);
  const hD = getTerrainHeight(x, z - step);
  const hU = getTerrainHeight(x, z + step);
  const dx = (hR - hL) / (2 * step);
  const dz = (hU - hD) / (2 * step);
  const len = Math.hypot(-dx, 1, -dz);
  return { nx: -dx / len, ny: 1 / len, nz: -dz / len };
}

export function getCrawlerSlopeAngles(
  x: number,
  z: number,
  yaw: number,
  halfLength: number,
  halfWidth: number,
): { centerY: number; pitch: number; roll: number } {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  const fx = -sinY;
  const fz = -cosY;
  const rx = cosY;
  const rz = -sinY;

  const hFront = getTerrainHeight(x + fx * halfLength, z + fz * halfLength);
  const hBack = getTerrainHeight(x - fx * halfLength, z - fz * halfLength);
  const hRight = getTerrainHeight(x + rx * halfWidth, z + rz * halfWidth);
  const hLeft = getTerrainHeight(x - rx * halfWidth, z - rz * halfWidth);
  const hCenter = getTerrainHeight(x, z);

  const avgY = (hFront + hBack + hRight + hLeft + hCenter * 2) / 6;
  // Slight crest clearance so the colossal 86m-158m belly rides cleanly over rolling dune crests
  const crestSafeY = Math.max(avgY, hCenter - 1.2);
  const pitch = Math.atan2(hFront - hBack, halfLength * 2);
  const roll = Math.atan2(hLeft - hRight, halfWidth * 2);

  return {
    centerY: crestSafeY,
    pitch: Math.max(-0.22, Math.min(0.22, pitch)),
    roll: Math.max(-0.2, Math.min(0.2, roll)),
  };
}

/**
 * Sparse 7.2 km desert POI network (another 25% reduced density: 12 → 9 unique landmarks across 40+ sq km!)
 * Every single landmark is one-of-a-kind, packed with lore, exploration caches, champions, and conquest rewards.
 */
export function createInitialPOIs(): POI[] {
  return [
    // 1. Lone Sprawling 120m x 120m Walled Major Desert Metropolis
    {
      id: 'town_ironspire',
      name: 'Ironspire Free City',
      subtitle: 'Walled Desert Metropolis',
      kind: 'town',
      x: 1520,
      z: -580,
      radius: 95,
      discovered: true, // Distant ENE landmark beacon (~1.63 km)
      hostileSite: false,
      threatLevel: 'safe',
      cleared: false,
      clearReward: {
        credits: 120,
        fuel: 28,
        scrap: 55,
        relics: 0,
        headline: 'Ironspire Districts Mapped & Scavenged',
      },
      loreNote:
        'Radio Log #01: Ironspire rose around an old orbital tether pylon. Its walls hold back the haboobs—and the alleys hide forgotten guild stashes.',
      description:
        'Sprawling 120m walled trade city with Town Hall spire, Market Pavilion, Mechanic Fuel Depot, Aquifer Tower, Foundry, Trade Broker, and alley caches.',
    },

    // 2. Frontier Trade Outpost
    {
      id: 'outpost_rustgate',
      name: 'Rustgate Waystation',
      subtitle: 'Frontier Trade Gantry',
      kind: 'outpost',
      x: 410,
      z: -760,
      radius: 38,
      discovered: true, // Nearest frontier broker (~864m NNE)
      hostileSite: false,
      threatLevel: 'safe',
      cleared: false,
      clearReward: {
        credits: 60,
        fuel: 18,
        scrap: 30,
        relics: 0,
        headline: 'Rustgate Supply Cache Claimed',
      },
      loreNote:
        'Broker Manifest: Gasoline drums trade at triple pre-collapse rates. Only Crawlers with Solar Panels or fearless crews survive the deep basin.',
      description:
        'Fortified waystation beneath a fallen orbital gantry. Brokers scarce Gasoline, Food, Water, and crawler parts.',
    },

    // 3. Dead Caravan (First Scavenging Expedition)
    {
      id: 'caravan_salt',
      name: 'Stranded Salt Caravan',
      subtitle: 'Overturned Supply Convoy',
      kind: 'caravan',
      x: -260,
      z: -280,
      radius: 36,
      discovered: true, // First scavenging expedition (~382m NW)
      hostileSite: true,
      threatLevel: 'contested',
      cleared: false,
      bossName: 'Dune Stalker Alpha',
      clearReward: {
        credits: 85,
        fuel: 24,
        scrap: 45,
        relics: 0,
        headline: 'Caravan Pack Eliminated — Convoy Secured!',
      },
      loreNote:
        'Caravan Ledger: "Axle sheared climbing the north dune crest. Stalkers smelled our salted jerky before dusk. Whoever finds this—take the spare gas."',
      description:
        'Overturned merchant wagons half-swallowed by rolling dunes. Guarded by prowling Dune Stalkers, packed with scarce Gasoline and Rations.',
    },

    // 4. Raid Leftovers (Smoldering Ambush)
    {
      id: 'raid_jackal',
      name: 'Jackal Ambush Wreckage',
      subtitle: 'Smoldering Raider Kill-Zone',
      kind: 'raid_site',
      x: 220,
      z: -1460,
      radius: 34,
      discovered: false,
      hostileSite: true,
      threatLevel: 'hostile',
      cleared: false,
      bossName: '"Jackal" Skiff Gunner',
      clearReward: {
        credits: 130,
        fuel: 34,
        scrap: 65,
        relics: 1,
        headline: 'Jackal Ambush Pack Wiped Out!',
      },
      loreNote:
        'Blackbox Recording: A fast Raider Sand-Skiff cut off an alloy transport here. Unburned fuel barrels and weapons crates still litter the crater.',
      description:
        'Smoldering aftermath of a brutal desert ambush—guarded by Raiders and a fast Champion Skiff hoarding unburned fuel and alloy.',
    },

    // 5. Massive Desert Fortress (Endgame 68m Citadel)
    {
      id: 'fortress_irongate',
      name: 'Iron-Gate Citadel',
      subtitle: 'Fortified Raider Stronghold',
      kind: 'fortress',
      x: -1540,
      z: -2200,
      radius: 68,
      discovered: false,
      hostileSite: true,
      threatLevel: 'extreme',
      cleared: false,
      bossName: 'Warlord Korr the Ironclad',
      clearReward: {
        credits: 240,
        fuel: 55,
        scrap: 110,
        relics: 2,
        headline: 'IRON-GATE CITADEL CONQUERED!',
      },
      loreNote:
        'Citadel Proclamation: Warlord Korr seized this 68m bastion to tax every Crawler crossing the northwest ridges. Defeat his garrison to claim the Vault.',
      description:
        'Colossal 68m sandstone-and-iron desert citadel held by Warlord Korr and his heavy Raider garrison. Enormous Alloy, Gasoline & Relic Vault payoff.',
    },

    // 6. Bandit Camp (Deep-Basin Holdout)
    {
      id: 'camp_scorch',
      name: 'Scorch-Track Holdout',
      subtitle: 'Bandit Fuel Depot',
      kind: 'raider_camp',
      x: -1180,
      z: 2020,
      radius: 38,
      discovered: false,
      hostileSite: true,
      threatLevel: 'hostile',
      cleared: false,
      bossName: 'Scorch Captain Vex',
      clearReward: {
        credits: 165,
        fuel: 46,
        scrap: 80,
        relics: 1,
        headline: 'Scorch-Track Bandits Overthrown!',
      },
      loreNote:
        'Siphoned Tank Logs: Captain Vex runs raiding skiffs across the southern dunes. Clearing their holdout breaks their fuel siphon ring.',
      description:
        'Notorious southern desert bandit depot hoarding stolen Gasoline, Food, and Alloy under Scorch Captain Vex.',
    },

    // 7. Natural Desert Cave (Storm Sanctuary & Relic Grotto)
    {
      id: 'cave_whisper',
      name: 'Whispering Basalt Cavern',
      subtitle: 'Subterranean Storm Sanctuary',
      kind: 'cave',
      x: -960,
      z: -520,
      radius: 30,
      discovered: false,
      hostileSite: true,
      threatLevel: 'contested',
      cleared: false,
      bossName: 'Brood Matriarch Stalker',
      clearReward: {
        credits: 115,
        fuel: 20,
        scrap: 55,
        relics: 1,
        headline: 'Cavern Sanctuary Cleared & Secured!',
      },
      loreNote:
        'Surveyor Scratchings: Cool mineral water drips down the basalt ceiling, shielding travelers from haboobs—if you can clear the Stalker nest inside.',
      description:
        'Hollow sandstone cavern sheltering cool water seeps, alloy veins, a hidden Relic alcove, and full haboob storm cover once cleared.',
    },

    // 8. Derelict Wreck (Fallen Pre-Collapse Crawler)
    {
      id: 'wreck_mammoth',
      name: 'Hulk of the "Red Mammoth"',
      subtitle: 'Fallen Colossus Crawler',
      kind: 'wreck',
      x: -2220,
      z: -440,
      radius: 40,
      discovered: false,
      hostileSite: true,
      threatLevel: 'hostile',
      cleared: false,
      bossName: 'Wreck-Baron Scrapper',
      clearReward: {
        credits: 185,
        fuel: 38,
        scrap: 95,
        relics: 1,
        headline: 'Red Mammoth Hulk Reclaimed!',
      },
      loreNote:
        'Hull Plaque: The Red Mammoth was a Mk V Leviathan whose reactor failed mid-storm. Scavenger raiders now pick over its alloy ribs and Relic core.',
      description:
        'Colossal fallen pre-collapse crawler hull housing scarce Alloy, Gasoline reserves, and an intact Old-World Relic core.',
    },

    // 9. Rare Desert Oasis (Life-Saving Spring)
    {
      id: 'oasis_mirage',
      name: 'Amber Spring Oasis',
      subtitle: 'Hidden Aquifer Basin',
      kind: 'oasis',
      x: -1340,
      z: 280,
      radius: 30,
      discovered: false,
      hostileSite: true,
      threatLevel: 'contested',
      cleared: false,
      bossName: 'Oasis Dune-Bull Stalker',
      clearReward: {
        credits: 95,
        fuel: 18,
        scrap: 40,
        relics: 0,
        headline: 'Amber Spring Oasis Secured!',
      },
      loreNote:
        'Nomad Cairn: Rare green water in a sea of rust. Clear the Stalker pack drinking at the shore to harvest abundant Water, Food, and Timber.',
      description:
        'Life-saving mineral desert spring ringed by scrub palms—abundant fresh Water, desert forage Food, and Timber.',
    },
  ];
}

/**
 * Scarce, POI-driven loot distribution across the 7.2 km expanse (9 rare POIs + 11 lone desert caches!).
 * Each POI rewards thorough exploration with rich caches and high-value stashes.
 */
export function createInitialHarvestNodes(pois: POI[]): HarvestNode[] {
  const nodes: HarvestNode[] = [];
  let seq = 1;

  const pushNode = (poiId: string | null, kind: HarvestKind, x: number, z: number, amount: number) => {
    nodes.push({
      id: `node_${seq++}`,
      poiId,
      kind,
      x,
      z,
      amount,
      harvested: false,
      respawnTimer: 0,
    });
  };

  // 2 lonely desert scraps out beyond the giant 86m Crawler perimeter (~130m out)
  pushNode(null, 'scrap', -112, -124, 30);
  pushNode(null, 'food', 128, -110, 26);

  for (const poi of pois) {
    if (poi.kind === 'town') {
      // Major Desert Town: 8 rich street/alley salvage & supply caches spread across town districts!
      pushNode(poi.id, 'fuel', poi.x - 16, poi.z + 32, 34); // Mechanic Garage Fuel Depot
      pushNode(poi.id, 'food', poi.x + 14, poi.z - 28, 42); // Grand Market Pavilion
      pushNode(poi.id, 'water', poi.x + 34, poi.z + 16, 52); // Aquifer Water Tower
      pushNode(poi.id, 'scrap', poi.x + 30, poi.z - 12, 54); // Foundry Alley
      pushNode(poi.id, 'alloy', poi.x - 32, poi.z - 12, 30); // Guild Exchange Yard
      pushNode(poi.id, 'timber', poi.x - 14, poi.z + 42, 38); // South Bazaar Lane
      pushNode(poi.id, 'cloth', poi.x + 16, poi.z + 42, 32); // Awning District
      pushNode(poi.id, 'relic', poi.x, poi.z - 4, 1); // Central Spire Vault
    } else if (poi.kind === 'outpost') {
      // Frontier Waystation side salvage crates for early explorers
      pushNode(poi.id, 'scrap', poi.x - 14, poi.z + 12, 26);
      pushNode(poi.id, 'water', poi.x + 14, poi.z + 10, 28);
    } else if (poi.kind === 'caravan') {
      pushNode(poi.id, 'fuel', poi.x - 10, poi.z + 4, 24);
      pushNode(poi.id, 'food', poi.x + 8, poi.z - 6, 34);
      pushNode(poi.id, 'timber', poi.x + 14, poi.z + 9, 26);
      pushNode(poi.id, 'cloth', poi.x - 6, poi.z - 12, 22);
      pushNode(poi.id, 'water', poi.x + 2, poi.z + 13, 30);
    } else if (poi.kind === 'raid_site') {
      pushNode(poi.id, 'fuel', poi.x + 7, poi.z - 8, 26);
      pushNode(poi.id, 'scrap', poi.x - 11, poi.z + 5, 42);
      pushNode(poi.id, 'alloy', poi.x + 12, poi.z + 10, 22);
      pushNode(poi.id, 'food', poi.x - 5, poi.z - 11, 26);
      pushNode(poi.id, 'relic', poi.x - 1, poi.z + 2, 1);
    } else if (poi.kind === 'fortress') {
      pushNode(poi.id, 'fuel', poi.x - 18, poi.z - 14, 42);
      pushNode(poi.id, 'alloy', poi.x + 18, poi.z - 16, 34);
      pushNode(poi.id, 'scrap', poi.x - 20, poi.z + 18, 62);
      pushNode(poi.id, 'food', poi.x + 20, poi.z + 16, 40);
      pushNode(poi.id, 'water', poi.x - 18, poi.z + 2, 42);
      pushNode(poi.id, 'relic', poi.x, poi.z + 4, 1);
    } else if (poi.kind === 'cave') {
      pushNode(poi.id, 'water', poi.x - 4, poi.z + 3, 48);
      pushNode(poi.id, 'alloy', poi.x + 5, poi.z - 4, 26);
      pushNode(poi.id, 'food', poi.x - 8, poi.z - 7, 28);
      pushNode(poi.id, 'relic', poi.x + 2, poi.z + 8, 1); // Hidden grotto shrine!
    } else if (poi.kind === 'wreck') {
      pushNode(poi.id, 'scrap', poi.x - 12, poi.z - 8, 52);
      pushNode(poi.id, 'alloy', poi.x + 13, poi.z - 5, 28);
      pushNode(poi.id, 'fuel', poi.x - 5, poi.z + 14, 28);
      pushNode(poi.id, 'cloth', poi.x - 14, poi.z + 9, 24);
      pushNode(poi.id, 'relic', poi.x + 8, poi.z + 10, 1);
    } else if (poi.kind === 'oasis') {
      pushNode(poi.id, 'water', poi.x - 7, poi.z + 5, 56);
      pushNode(poi.id, 'food', poi.x + 8, poi.z - 4, 40);
      pushNode(poi.id, 'timber', poi.x + 13, poi.z + 11, 34);
      pushNode(poi.id, 'cloth', poi.x - 11, poi.z - 9, 22);
    } else if (poi.kind === 'raider_camp') {
      pushNode(poi.id, 'fuel', poi.x - 10, poi.z + 6, 32);
      pushNode(poi.id, 'food', poi.x + 10, poi.z + 8, 32);
      pushNode(poi.id, 'alloy', poi.x + 9, poi.z - 9, 26);
      pushNode(poi.id, 'cloth', poi.x - 8, poi.z - 10, 24);
      pushNode(poi.id, 'relic', poi.x, poi.z + 3, 1);
    }
  }

  // Another 25% sparser lonely desert discoveries across the 7.2 km expanse (only 11 across 40+ sq km!)
  for (let i = 0; i < 11; i++) {
    const angle = (i / 11) * Math.PI * 2 + hash2D(i, 3.1) * 0.45;
    const dist = 480 + hash2D(i, 7.7) * (WORLD_RADIUS - 800);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const r = hash2D(i, 19.4);
    const kind: HarvestKind =
      r < 0.28
        ? 'scrap'
        : r < 0.46
          ? 'timber'
          : r < 0.6
            ? 'alloy'
            : r < 0.72
              ? 'cloth'
              : r < 0.84
                ? 'food'
                : r < 0.92
                  ? 'water'
                  : r < 0.97
                    ? 'fuel'
                    : 'relic';
    const amount =
      kind === 'relic'
        ? 1
        : kind === 'fuel'
          ? 18
          : kind === 'scrap'
            ? 30
            : kind === 'timber'
              ? 24
              : kind === 'alloy'
                ? 16
                : kind === 'food'
                  ? 26
                  : 26;
    pushNode(null, kind, x, z, amount);
  }

  return nodes;
}
