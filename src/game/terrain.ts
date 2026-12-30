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
 * Sparse 7.2 km desert POI network (50% reduced density: 12 rare landmarks across 40+ sq km!)
 * Every crossing spans kilometers of rolling dunes before stumbling onto a Major Desert Town, Citadel, or Caravan.
 */
export function createInitialPOIs(): POI[] {
  return [
    // --- MAJOR DESERT TOWNS (2 sprawling 120m walled desert settlements!) ---
    {
      id: 'town_ironspire',
      name: 'Ironspire Free City',
      kind: 'town',
      x: 1460,
      z: -560,
      radius: 95,
      discovered: true, // Distant ENE city skyline beacon (~1.56 km away)
      description: 'Major walled desert trade city built around a towering radio spire. Features broad market avenues, fuel depots, water towers, and Frontier Brokers.',
    },
    {
      id: 'town_sunreach',
      name: 'Sunreach Grand Bazaar',
      kind: 'town',
      x: -2060,
      z: 1420,
      radius: 95,
      discovered: false,
      description: 'Sprawling caravan metropolis of the southwest rolling dunes. Bustling trade plaza, aquifer towers, mechanic garages, and abundant alley salvage.',
    },

    // --- Frontier Outpost (1 lone waystation) ---
    {
      id: 'outpost_rustgate',
      name: 'Rustgate Waystation',
      kind: 'outpost',
      x: 390,
      z: -740,
      radius: 38,
      discovered: true, // Nearest frontier broker (~835m NNE, clean compass separation from Ironspire ENE!)
      description: 'Fortified waystation beneath a fallen orbital gantry. Brokers scarce Gasoline, Food, Water, and crawler parts.',
    },

    // --- Dead Caravans (2 lost convoys) ---
    {
      id: 'caravan_salt',
      name: 'Stranded Salt Caravan',
      kind: 'caravan',
      x: -260,
      z: -280,
      radius: 34,
      discovered: true, // First scavenging expedition (~380m NW)
      description: 'Overturned merchant wagons half-swallowed by rolling dunes. Likely holds scarce Gasoline cans and dry Rations.',
    },
    {
      id: 'caravan_drywash',
      name: 'Dry-Wash Supply Column',
      kind: 'caravan',
      x: 1280,
      z: 960,
      radius: 34,
      discovered: false,
      description: 'A dead trade convoy stranded miles into the southeastern dune sea. Salvageable timber, cloth, food & fuel.',
    },

    // --- Raid Leftovers (1 smoldering ambush) ---
    {
      id: 'raid_jackal',
      name: 'Jackal Ambush Wreckage',
      kind: 'raid_site',
      x: 180,
      z: -1380,
      radius: 30,
      discovered: false,
      description: 'Smoldering aftermath of a desert raid—abandoned gear, stray rounds, and unburned gasoline drums.',
    },

    // --- Massive Desert Fortress (1 colossal 68m citadel) ---
    {
      id: 'fortress_irongate',
      name: 'Iron-Gate Citadel',
      kind: 'fortress',
      x: -1480,
      z: -2140,
      radius: 68,
      discovered: false,
      description: 'Massive 68m sandstone-and-iron desert citadel held by heavy Raiders. Rich in Alloy, Gasoline & Relics.',
    },

    // --- Bandit Camp (1 deep-basin raider holdout) ---
    {
      id: 'camp_scorch',
      name: 'Scorch-Track Holdout',
      kind: 'raider_camp',
      x: -1120,
      z: 1960,
      radius: 36,
      discovered: false,
      description: 'Notorious desert bandit depot hoarding stolen Gasoline, Food, and Alloy.',
    },

    // --- Natural Desert Caves (2 storm shelters) ---
    {
      id: 'cave_whisper',
      name: 'Whispering Sandstone Cavern',
      kind: 'cave',
      x: -880,
      z: -480,
      radius: 28,
      discovered: false,
      description: 'Hollow red-rock cavern sheltering cool water seeps and exposed alloy veins—watch for Dune Stalkers.',
    },
    {
      id: 'cave_deepseep',
      name: 'Deep-Seep Hollow',
      kind: 'cave',
      x: 1640,
      z: -1960,
      radius: 28,
      discovered: false,
      description: 'Natural sandstone arch cave offering complete shelter from haboob sandstorms and hidden smuggler caches.',
    },

    // --- Derelict Wreck (1 giant pre-collapse hulk) ---
    {
      id: 'wreck_mammoth',
      name: 'Hulk of the "Red Mammoth"',
      kind: 'wreck',
      x: -2140,
      z: -420,
      radius: 38,
      discovered: false,
      description: 'Colossal fallen pre-collapse crawler hull housing scarce Alloy and an intact Relic core.',
    },

    // --- Rare Desert Oasis (1 life-saving spring) ---
    {
      id: 'oasis_mirage',
      name: 'Amber Spring Oasis',
      kind: 'oasis',
      x: -1280,
      z: 220,
      radius: 28,
      discovered: false,
      description: 'Life-saving mineral desert spring ringed by scrub palms—fresh water, desert forage food, and Timber.',
    },
  ];
}

/**
 * Scarce, POI-driven loot distribution across the 7.2 km expanse (50% fewer world nodes — only 15 open-desert caches!).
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
  pushNode(null, 'scrap', -112, -124, 28);
  pushNode(null, 'food', 128, -110, 24);

  for (const poi of pois) {
    if (poi.kind === 'town') {
      // Major Desert Towns: 8 rich street/alley salvage & supply caches spread across town districts!
      pushNode(poi.id, 'fuel', poi.x - 16, poi.z + 32, 30); // Mechanic Garage Fuel Depot
      pushNode(poi.id, 'food', poi.x + 14, poi.z - 28, 38); // Grand Market Pavilion
      pushNode(poi.id, 'water', poi.x + 34, poi.z + 16, 48); // Aquifer Water Tower
      pushNode(poi.id, 'scrap', poi.x + 30, poi.z - 12, 48); // Foundry Alley
      pushNode(poi.id, 'alloy', poi.x - 32, poi.z - 12, 26); // Guild Exchange Yard
      pushNode(poi.id, 'timber', poi.x - 14, poi.z + 42, 34); // South Bazaar Lane
      pushNode(poi.id, 'cloth', poi.x + 16, poi.z + 42, 28); // Awning District
      pushNode(poi.id, 'relic', poi.x, poi.z - 4, 1); // Central Spire Vault
    } else if (poi.kind === 'caravan') {
      pushNode(poi.id, 'fuel', poi.x - 10, poi.z + 4, 20);
      pushNode(poi.id, 'food', poi.x + 8, poi.z - 6, 30);
      pushNode(poi.id, 'timber', poi.x + 14, poi.z + 9, 22);
      pushNode(poi.id, 'cloth', poi.x - 6, poi.z - 12, 18);
      pushNode(poi.id, 'water', poi.x + 2, poi.z + 13, 26);
    } else if (poi.kind === 'raid_site') {
      pushNode(poi.id, 'fuel', poi.x + 7, poi.z - 8, 18);
      pushNode(poi.id, 'scrap', poi.x - 11, poi.z + 5, 34);
      pushNode(poi.id, 'alloy', poi.x + 12, poi.z + 10, 16);
      pushNode(poi.id, 'food', poi.x - 5, poi.z - 11, 22);
    } else if (poi.kind === 'fortress') {
      pushNode(poi.id, 'fuel', poi.x - 18, poi.z - 14, 34);
      pushNode(poi.id, 'alloy', poi.x + 18, poi.z - 16, 28);
      pushNode(poi.id, 'scrap', poi.x - 20, poi.z + 18, 52);
      pushNode(poi.id, 'food', poi.x + 20, poi.z + 16, 36);
      pushNode(poi.id, 'water', poi.x - 18, poi.z + 2, 36);
      pushNode(poi.id, 'relic', poi.x, poi.z + 4, 1);
    } else if (poi.kind === 'cave') {
      pushNode(poi.id, 'water', poi.x - 4, poi.z + 3, 40);
      pushNode(poi.id, 'alloy', poi.x + 5, poi.z - 4, 20);
      pushNode(poi.id, 'food', poi.x - 8, poi.z - 7, 24);
    } else if (poi.kind === 'wreck') {
      pushNode(poi.id, 'scrap', poi.x - 12, poi.z - 8, 42);
      pushNode(poi.id, 'alloy', poi.x + 13, poi.z - 5, 22);
      pushNode(poi.id, 'fuel', poi.x - 5, poi.z + 14, 22);
      pushNode(poi.id, 'relic', poi.x + 8, poi.z + 10, 1);
    } else if (poi.kind === 'oasis') {
      pushNode(poi.id, 'water', poi.x - 7, poi.z + 5, 48);
      pushNode(poi.id, 'food', poi.x + 8, poi.z - 4, 34);
      pushNode(poi.id, 'timber', poi.x + 13, poi.z + 11, 28);
    } else if (poi.kind === 'raider_camp') {
      pushNode(poi.id, 'fuel', poi.x - 10, poi.z + 6, 26);
      pushNode(poi.id, 'food', poi.x + 10, poi.z + 8, 28);
      pushNode(poi.id, 'alloy', poi.x + 9, poi.z - 9, 20);
      pushNode(poi.id, 'cloth', poi.x - 8, poi.z - 10, 20);
      pushNode(poi.id, 'relic', poi.x, poi.z + 3, 1);
    }
  }

  // 50% sparser lonely desert discoveries across the 7.2 km expanse (only 15 across 40+ sq km!)
  for (let i = 0; i < 15; i++) {
    const angle = (i / 15) * Math.PI * 2 + hash2D(i, 3.1) * 0.45;
    const dist = 460 + hash2D(i, 7.7) * (WORLD_RADIUS - 780);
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
          ? 16
          : kind === 'scrap'
            ? 28
            : kind === 'timber'
              ? 22
              : kind === 'alloy'
                ? 14
                : kind === 'food'
                  ? 24
                  : 24;
    pushNode(null, kind, x, z, amount);
  }

  return nodes;
}
