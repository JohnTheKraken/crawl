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
 * Sweeping monumental sand seas with broad dune ridges, salt flats, and towering canyon rims.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Broad sweeping wind-carved sand seas (grand wavelength for 7.2 km desert!)
  const windCoord = x * 0.0052 + z * 0.0034;
  const crossCoord = -x * 0.0025 + z * 0.0058;
  const primaryDunes = Math.sin(windCoord) * 6.8 + Math.cos(crossCoord * 0.85) * 4.4;

  // Secondary dune crests
  const ridge = Math.abs(Math.sin(windCoord * 1.9 + smoothNoise(x * 0.0046, z * 0.0046) * 1.4));
  const secondaryDunes = (1 - ridge) * 3.4;

  // Macro basin swells across multi-kilometer stretches
  const macro = (smoothNoise(x * 0.0013 + 17.3, z * 0.0013 - 9.1) - 0.5) * 20.0;

  // Gentle flattening near starting basin (0, 0)
  const spawnFlat = Math.min(1, Math.max(0, (distFromCenter - 55) / 180));

  // Canyon rim walls near WORLD_RADIUS (3600m)
  const rimStart = WORLD_RADIUS - 360;
  let rimLift = 0;
  if (distFromCenter > rimStart) {
    const t = Math.min(1, (distFromCenter - rimStart) / 380);
    rimLift = t * t * 76;
  }

  return (primaryDunes + secondaryDunes + macro) * (0.2 + 0.8 * spawnFlat) + rimLift;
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
  const pitch = Math.atan2(hFront - hBack, halfLength * 2);
  const roll = Math.atan2(hLeft - hRight, halfWidth * 2);

  return {
    centerY: avgY,
    pitch: Math.max(-0.26, Math.min(0.26, pitch)),
    roll: Math.max(-0.24, Math.min(0.24, roll)),
  };
}

/**
 * Vast 7.2 km desert POI network (+50% vastness!) — rare, widely spaced areas where major settlements
 * (Ironspire Free City, Sunreach Grand Bazaar, Basalt Spire Metropolis) and giant fortresses rise out of endless dunes!
 */
export function createInitialPOIs(): POI[] {
  return [
    // --- MAJOR DESERT TOWNS (Sprawling walled multi-street settlements with Trade Plazas, Fuel Depots & Alley Caches!) ---
    {
      id: 'town_ironspire',
      name: 'Ironspire Free City',
      kind: 'town',
      x: 1320,
      z: -520,
      radius: 95,
      discovered: true, // Distant ENE city skyline beacon (~1.42 km away) giving an epic long-haul goal!
      description: 'Major walled desert trade city built around a towering radio spire. Features broad market avenues, fuel depots, water towers, and Frontier Brokers.',
    },
    {
      id: 'town_sunreach',
      name: 'Sunreach Grand Bazaar',
      kind: 'town',
      x: -1880,
      z: 1260,
      radius: 95,
      discovered: false,
      description: 'Sprawling caravan metropolis of the southwest salt flats. Bustling trade plaza, aquifer towers, mechanic garages, and abundant alley salvage.',
    },
    {
      id: 'town_basalt',
      name: 'Basalt Spire Metropolis',
      kind: 'town',
      x: -1240,
      z: -2420,
      radius: 105,
      discovered: false,
      description: 'Massive ruined-and-reclaimed fortress city on the northern basalt rim. Guarded by raiders outside the gates, with rich Fuel, Food, Alloy & Relic vaults inside.',
    },

    // --- Frontier Outposts (Mid-desert waystations) ---
    {
      id: 'outpost_rustgate',
      name: 'Rustgate Waystation',
      kind: 'outpost',
      x: 340,
      z: -640,
      radius: 38,
      discovered: true, // Nearest frontier broker (~725m NNE, well separated from Ironspire ENE!)
      description: 'Fortified waystation beneath a fallen orbital gantry. Brokers scarce Gasoline, Food, Water, and crawler parts.',
    },
    {
      id: 'outpost_sunken_well',
      name: 'Sunken Well Post',
      kind: 'outpost',
      x: -1620,
      z: -1160,
      radius: 38,
      discovered: false,
      description: 'Deep-aquifer trading oasis run by cistern guilds. High payouts for Old-World Relics.',
    },
    {
      id: 'outpost_ironspine',
      name: 'Ironspine Relay',
      kind: 'outpost',
      x: 1940,
      z: 1380,
      radius: 38,
      discovered: false,
      description: 'Far eastern salvage relay along the canyon flats. Supplies scarce Gasoline, Bio-Fuel, and ordnance.',
    },

    // --- Dead Caravans ---
    {
      id: 'caravan_salt',
      name: 'Stranded Salt Caravan',
      kind: 'caravan',
      x: -205,
      z: -215,
      radius: 34,
      discovered: true, // First scavenging expedition (~300m NW)
      description: 'Overturned merchant wagons half-swallowed by drift sand. Likely holds scarce Gasoline cans and dry Rations.',
    },
    {
      id: 'caravan_drywash',
      name: 'Dry-Wash Supply Column',
      kind: 'caravan',
      x: 1040,
      z: 640,
      radius: 34,
      discovered: false,
      description: 'A dead trade convoy that ran dry miles short of Ironspine Relay. Salvageable timber, cloth, food & fuel.',
    },
    {
      id: 'caravan_bleach',
      name: 'Sun-Bleached Merchant Train',
      kind: 'caravan',
      x: -2180,
      z: 620,
      radius: 36,
      discovered: false,
      description: 'Shattered multi-wagon caravan lined with bleached pack-beast ribs and scattered fuel canisters.',
    },

    // --- Raid Leftovers ---
    {
      id: 'raid_jackal',
      name: 'Jackal Ambush Wreckage',
      kind: 'raid_site',
      x: 420,
      z: -1080,
      radius: 30,
      discovered: false,
      description: 'Smoldering aftermath of a desert raid—abandoned gear, stray rounds, and unburned gasoline drums.',
    },
    {
      id: 'raid_scorch',
      name: 'Scorched Skirmish Basin',
      kind: 'raid_site',
      x: -960,
      z: 740,
      radius: 32,
      discovered: false,
      description: 'Burned-out skiff frames and torn cargo tarps picked over by scavengers.',
    },
    {
      id: 'raid_reddune',
      name: 'Red-Dune Raid Aftermath',
      kind: 'raid_site',
      x: 1780,
      z: -1240,
      radius: 32,
      discovered: false,
      description: 'Freshly pillaged convoy perimeter still smoking on the windward dunes.',
    },

    // --- Massive Desert Fortresses (High-Risk, High-Reward) ---
    {
      id: 'fortress_irongate',
      name: 'Iron-Gate Citadel',
      kind: 'fortress',
      x: -1420,
      z: -2060,
      radius: 68,
      discovered: false,
      description: 'Massive 68m sandstone-and-iron desert citadel held by heavy Raiders. Rich in Alloy, Gasoline & Relics.',
    },
    {
      id: 'fortress_glasswastes',
      name: 'Bastion of the Glass Wastes',
      kind: 'fortress',
      x: 2420,
      z: -360,
      radius: 68,
      discovered: false,
      description: 'Colossal fortified desert keep overlooking the eastern salt flats. Houses pristine Old-World salvage.',
    },

    // --- Bandit Camps ---
    {
      id: 'camp_jackals',
      name: 'Jackal Raider Camp',
      kind: 'raider_camp',
      x: 260,
      z: -1620,
      radius: 34,
      discovered: false,
      description: 'Fortified bandit barricade launching skiff patrols across the northern basin.',
    },
    {
      id: 'camp_scorch',
      name: 'Scorch-Track Holdout',
      kind: 'raider_camp',
      x: -1180,
      z: 1840,
      radius: 36,
      discovered: false,
      description: 'Notorious desert bandit depot hoarding stolen Gasoline, Food, and Alloy.',
    },
    {
      id: 'camp_dunefang',
      name: 'Dune-Fang Outpost',
      kind: 'raider_camp',
      x: 2240,
      z: 2180,
      radius: 36,
      discovered: false,
      description: 'Deep-basin bandit stronghold guarding a huge stockpile of fuel and salvage.',
    },

    // --- Desert Caves (Natural Sandstorm Shelter + Water/Alloy!) ---
    {
      id: 'cave_whisper',
      name: 'Whispering Sandstone Cavern',
      kind: 'cave',
      x: -720,
      z: -420,
      radius: 28,
      discovered: false,
      description: 'Hollow red-rock cavern sheltering cool water seeps and exposed alloy veins—watch for Dune Stalkers.',
    },
    {
      id: 'cave_deepseep',
      name: 'Deep-Seep Hollow',
      kind: 'cave',
      x: 1340,
      z: -1920,
      radius: 28,
      discovered: false,
      description: 'Natural sandstone arch cave offering complete shelter from haboob sandstorms and hidden smuggler caches.',
    },
    {
      id: 'cave_bonearch',
      name: 'Bone-Arch Grotto',
      kind: 'cave',
      x: -2460,
      z: -280,
      radius: 30,
      discovered: false,
      description: 'Cavernous rocky shelter along the western dunes packed with mineral ore and lost traveler rations.',
    },

    // --- Derelict Wrecks ---
    {
      id: 'wreck_mammoth',
      name: 'Hulk of the "Red Mammoth"',
      kind: 'wreck',
      x: -1720,
      z: 1340,
      radius: 38,
      discovered: false,
      description: 'Colossal fallen pre-collapse crawler hull housing scarce Alloy and an intact Relic core.',
    },
    {
      id: 'wreck_solar',
      name: 'Sunken Solar Array',
      kind: 'wreck',
      x: 1520,
      z: 380,
      radius: 36,
      discovered: false,
      description: 'Ancient photovoltaic mirror field jutting from the sand—ideal for scavenging Alloy for Solar Panels.',
    },

    // --- Rare Desert Oases ---
    {
      id: 'oasis_mirage',
      name: 'Amber Spring Oasis',
      kind: 'oasis',
      x: -860,
      z: 145,
      radius: 28,
      discovered: false,
      description: 'Life-saving mineral desert spring ringed by scrub palms—fresh water, desert forage food, and Timber.',
    },
    {
      id: 'oasis_canyon',
      name: 'Glasspool Seep',
      kind: 'oasis',
      x: 1120,
      z: -2480,
      radius: 28,
      discovered: false,
      description: 'Hidden rocky desert spring sustaining scrub groves and stalking desert predators.',
    },
  ];
}

/**
 * Scarce, POI-driven loot distribution across the 7.2 km expanse: open desert is vast and lonely,
 * while stumbling onto Major Towns, Giant Fortresses, Dead Caravans, Caves, and Wrecks yields rich district hauls!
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

  // Only 2 modest lonely desert scraps within ~115m so the 7.2 km wasteland immediately feels vast & sparse!
  pushNode(null, 'scrap', -72, -104, 26);
  pushNode(null, 'food', 96, -88, 22);

  for (const poi of pois) {
    if (poi.kind === 'town') {
      // Major Desert Towns: 7 rich street/alley salvage & supply caches spread across town districts!
      pushNode(poi.id, 'fuel', poi.x - 16, poi.z + 32, 28); // Mechanic Garage Fuel Depot
      pushNode(poi.id, 'food', poi.x + 14, poi.z - 28, 36); // Grand Market Pavilion
      pushNode(poi.id, 'water', poi.x + 34, poi.z + 16, 48); // Aquifer Water Tower
      pushNode(poi.id, 'scrap', poi.x + 30, poi.z - 12, 46); // Foundry Alley
      pushNode(poi.id, 'alloy', poi.x - 32, poi.z - 12, 24); // Guild Exchange Yard
      pushNode(poi.id, 'timber', poi.x - 14, poi.z + 42, 32); // South Bazaar Lane
      pushNode(poi.id, 'cloth', poi.x + 16, poi.z + 42, 26); // Awning District
      if (poi.id === 'town_basalt') {
        pushNode(poi.id, 'relic', poi.x, poi.z - 4, 1); // Central Spire Vault
      }
    } else if (poi.kind === 'caravan') {
      // Dead Caravans: scarce Gasoline, Food rations, Timber & Cloth!
      pushNode(poi.id, 'fuel', poi.x - 10, poi.z + 4, 18);
      pushNode(poi.id, 'food', poi.x + 8, poi.z - 6, 28);
      pushNode(poi.id, 'timber', poi.x + 14, poi.z + 9, 20);
      pushNode(poi.id, 'cloth', poi.x - 6, poi.z - 12, 16);
      pushNode(poi.id, 'water', poi.x + 2, poi.z + 13, 24);
    } else if (poi.kind === 'raid_site') {
      // Raid Leftovers: half-burned Gasoline, Scrap, Alloy & Rations
      pushNode(poi.id, 'fuel', poi.x + 7, poi.z - 8, 16);
      pushNode(poi.id, 'scrap', poi.x - 11, poi.z + 5, 32);
      pushNode(poi.id, 'alloy', poi.x + 12, poi.z + 10, 14);
      pushNode(poi.id, 'food', poi.x - 5, poi.z - 11, 20);
    } else if (poi.kind === 'fortress') {
      // Massive Desert Fortresses: high-value Gasoline, Alloy, Scrap, Food, Water & Relic!
      pushNode(poi.id, 'fuel', poi.x - 18, poi.z - 14, 30);
      pushNode(poi.id, 'alloy', poi.x + 18, poi.z - 16, 26);
      pushNode(poi.id, 'scrap', poi.x - 20, poi.z + 18, 48);
      pushNode(poi.id, 'food', poi.x + 20, poi.z + 16, 34);
      pushNode(poi.id, 'water', poi.x - 18, poi.z + 2, 34);
      pushNode(poi.id, 'relic', poi.x, poi.z + 4, 1);
    } else if (poi.kind === 'cave') {
      // Desert Caves: cool Water seeps, rich Alloy veins, and hidden traveler Food
      pushNode(poi.id, 'water', poi.x - 4, poi.z + 3, 38);
      pushNode(poi.id, 'alloy', poi.x + 5, poi.z - 4, 18);
      pushNode(poi.id, 'food', poi.x - 8, poi.z - 7, 22);
    } else if (poi.kind === 'wreck') {
      pushNode(poi.id, 'scrap', poi.x - 12, poi.z - 8, 38);
      pushNode(poi.id, 'alloy', poi.x + 13, poi.z - 5, 18);
      pushNode(poi.id, 'fuel', poi.x - 5, poi.z + 14, 20);
      pushNode(poi.id, 'relic', poi.x + 8, poi.z + 10, 1);
    } else if (poi.kind === 'oasis') {
      pushNode(poi.id, 'water', poi.x - 7, poi.z + 5, 45);
      pushNode(poi.id, 'food', poi.x + 8, poi.z - 4, 30);
      pushNode(poi.id, 'timber', poi.x + 13, poi.z + 11, 26);
    } else if (poi.kind === 'raider_camp') {
      pushNode(poi.id, 'fuel', poi.x - 10, poi.z + 6, 24);
      pushNode(poi.id, 'food', poi.x + 10, poi.z + 8, 26);
      pushNode(poi.id, 'alloy', poi.x + 9, poi.z - 9, 18);
      pushNode(poi.id, 'cloth', poi.x - 8, poi.z - 10, 18);
      pushNode(poi.id, 'relic', poi.x, poi.z + 3, 1);
    }
  }

  // Sparse lonely desert discoveries across the 7.2 km expanse (only 30 across 40+ sq km — Gasoline is rare!)
  for (let i = 0; i < 30; i++) {
    const angle = (i / 30) * Math.PI * 2 + hash2D(i, 3.1) * 0.45;
    const dist = 360 + hash2D(i, 7.7) * (WORLD_RADIUS - 680);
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
          ? 14
          : kind === 'scrap'
            ? 26
            : kind === 'timber'
              ? 20
              : kind === 'alloy'
                ? 12
                : kind === 'food'
                  ? 22
                  : 22;
    pushNode(null, kind, x, z, amount);
  }

  return nodes;
}
