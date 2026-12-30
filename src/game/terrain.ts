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
 * Deterministic vast desert terrain heightfield across a 4.8km basin.
 * Broad sweeping golden sand seas with long dune ridges, flat salt basins, and tall outer canyon rims.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Broad sweeping wind-carved sand seas (longer wavelength for grand scale!)
  const windCoord = x * 0.0068 + z * 0.0044;
  const crossCoord = -x * 0.0032 + z * 0.0074;
  const primaryDunes = Math.sin(windCoord) * 5.6 + Math.cos(crossCoord * 0.85) * 3.6;

  // Secondary dune crests
  const ridge = Math.abs(Math.sin(windCoord * 2.0 + smoothNoise(x * 0.006, z * 0.006) * 1.4));
  const secondaryDunes = (1 - ridge) * 2.8;

  // Macro basin swells across kilometer distances
  const macro = (smoothNoise(x * 0.0018 + 17.3, z * 0.0018 - 9.1) - 0.5) * 16.0;

  // Gentle flattening near starting basin (0, 0)
  const spawnFlat = Math.min(1, Math.max(0, (distFromCenter - 40) / 140));

  // Canyon rim walls near WORLD_RADIUS
  const rimStart = WORLD_RADIUS - 240;
  let rimLift = 0;
  if (distFromCenter > rimStart) {
    const t = Math.min(1, (distFromCenter - rimStart) / 260);
    rimLift = t * t * 58;
  }

  return (primaryDunes + secondaryDunes + macro) * (0.22 + 0.78 * spawnFlat) + rimLift;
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
 * Vast 4.8km desert POI network — widely spaced so every crossing requires planning Food, Water, and Fuel!
 */
export function createInitialPOIs(): POI[] {
  return [
    // --- Trading Outposts (far-flung desert hubs) ---
    {
      id: 'outpost_rustgate',
      name: 'Rustgate Bazaar',
      kind: 'outpost',
      x: 420,
      z: -340,
      radius: 36,
      discovered: true, // Distant NE radio beacon to plot your first major expedition
      description: 'Fortified trade post beneath a fallen orbital gantry. Brokers scarce Gasoline, Food, Water, and parts.',
    },
    {
      id: 'outpost_sunken_well',
      name: 'Sunken Well Post',
      kind: 'outpost',
      x: -1080,
      z: -820,
      radius: 36,
      discovered: false,
      description: 'Deep-aquifer trading oasis run by cistern guilds. High payouts for Old-World Relics.',
    },
    {
      id: 'outpost_ironspine',
      name: 'Ironspine Relay',
      kind: 'outpost',
      x: 1260,
      z: 940,
      radius: 36,
      discovered: false,
      description: 'Frontier salvage relay on the eastern dunes. Supplies scarce Gasoline, Bio-Fuel, and ordnance.',
    },

    // --- Dead Caravans ---
    {
      id: 'caravan_salt',
      name: 'Stranded Salt Caravan',
      kind: 'caravan',
      x: -135,
      z: -145,
      radius: 30,
      discovered: true, // First nearby scavenging target (~200m NW)
      description: 'Overturned merchant wagons half-swallowed by drift sand. Likely holds scarce Gasoline cans and dry Rations.',
    },
    {
      id: 'caravan_drywash',
      name: 'Dry-Wash Supply Column',
      kind: 'caravan',
      x: 680,
      z: 410,
      radius: 32,
      discovered: false,
      description: 'A dead trade convoy that ran dry miles short of Ironspine Relay. Salvageable timber, cloth, food & fuel.',
    },
    {
      id: 'caravan_bleach',
      name: 'Sun-Bleached Merchant Train',
      kind: 'caravan',
      x: -1420,
      z: 520,
      radius: 34,
      discovered: false,
      description: 'Shattered multi-wagon caravan lined with bleached pack-beast ribs and scattered fuel canisters.',
    },

    // --- Raid Leftovers ---
    {
      id: 'raid_jackal',
      name: 'Jackal Ambush Wreckage',
      kind: 'raid_site',
      x: 290,
      z: -680,
      radius: 28,
      discovered: false,
      description: 'Smoldering aftermath of a desert raid—abandoned gear, stray rounds, and unburned gasoline drums.',
    },
    {
      id: 'raid_scorch',
      name: 'Scorched Skirmish Basin',
      kind: 'raid_site',
      x: -640,
      z: 480,
      radius: 30,
      discovered: false,
      description: 'Burned-out skiff frames and torn cargo tarps picked over by scavengers.',
    },
    {
      id: 'raid_reddune',
      name: 'Red-Dune Raid Aftermath',
      kind: 'raid_site',
      x: 1150,
      z: -780,
      radius: 30,
      discovered: false,
      description: 'Freshly pillaged convoy perimeter still smoking on the windward dunes.',
    },

    // --- Desert Fortresses (High-Risk, High-Reward) ---
    {
      id: 'fortress_irongate',
      name: 'Iron-Gate Citadel',
      kind: 'fortress',
      x: -920,
      z: -1460,
      radius: 46,
      discovered: false,
      description: 'Towering ruined sandstone-and-steel desert fortress held by heavy Raiders. Rich in Alloy, Gasoline & Relics.',
    },
    {
      id: 'fortress_glasswastes',
      name: 'Bastion of the Glass Wastes',
      kind: 'fortress',
      x: 1540,
      z: -240,
      radius: 46,
      discovered: false,
      description: 'Ancient fortified desert keep overlooking the eastern salt flats. Houses pristine Old-World salvage.',
    },

    // --- Bandit Camps ---
    {
      id: 'camp_jackals',
      name: 'Jackal Raider Camp',
      kind: 'raider_camp',
      x: 180,
      z: -1040,
      radius: 32,
      discovered: false,
      description: 'Fortified bandit barricade launching skiff patrols across the northern basin.',
    },
    {
      id: 'camp_scorch',
      name: 'Scorch-Track Holdout',
      kind: 'raider_camp',
      x: -780,
      z: 1180,
      radius: 34,
      discovered: false,
      description: 'Notorious desert bandit depot hoarding stolen Gasoline, Food, and Alloy.',
    },
    {
      id: 'camp_dunefang',
      name: 'Dune-Fang Outpost',
      kind: 'raider_camp',
      x: 1480,
      z: 1460,
      radius: 34,
      discovered: false,
      description: 'Deep-basin bandit stronghold guarding a huge stockpile of fuel and salvage.',
    },

    // --- Desert Caves (Natural Sandstorm Shelter + Water/Alloy!) ---
    {
      id: 'cave_whisper',
      name: 'Whispering Sandstone Cavern',
      kind: 'cave',
      x: -460,
      z: -290,
      radius: 26,
      discovered: false,
      description: 'Hollow red-rock cavern sheltering cool water seeps and exposed alloy veins—watch for Dune Stalkers.',
    },
    {
      id: 'cave_deepseep',
      name: 'Deep-Seep Hollow',
      kind: 'cave',
      x: 860,
      z: -1240,
      radius: 26,
      discovered: false,
      description: 'Natural sandstone arch cave offering complete shelter from haboob sandstorms and hidden smuggler caches.',
    },
    {
      id: 'cave_bonearch',
      name: 'Bone-Arch Grotto',
      kind: 'cave',
      x: -1560,
      z: -180,
      radius: 28,
      discovered: false,
      description: 'Cavernous rocky shelter along the western dunes packed with mineral ore and lost traveler rations.',
    },

    // --- Derelict Wrecks ---
    {
      id: 'wreck_mammoth',
      name: 'Hulk of the "Red Mammoth"',
      kind: 'wreck',
      x: -1120,
      z: 860,
      radius: 34,
      discovered: false,
      description: 'Colossal fallen pre-collapse crawler hull housing scarce Alloy and an intact Relic core.',
    },
    {
      id: 'wreck_solar',
      name: 'Sunken Solar Array',
      kind: 'wreck',
      x: 980,
      z: 260,
      radius: 32,
      discovered: false,
      description: 'Ancient photovoltaic mirror field jutting from the sand—ideal for scavenging Alloy for Solar Panels.',
    },

    // --- Rare Desert Oases ---
    {
      id: 'oasis_mirage',
      name: 'Amber Spring Oasis',
      kind: 'oasis',
      x: -560,
      z: 95,
      radius: 26,
      discovered: false,
      description: 'Life-saving mineral desert spring ringed by scrub palms—fresh water, desert forage food, and Timber.',
    },
    {
      id: 'oasis_canyon',
      name: 'Glasspool Seep',
      kind: 'oasis',
      x: 740,
      z: -1580,
      radius: 26,
      discovered: false,
      description: 'Hidden rocky desert spring sustaining scrub groves and stalking desert predators.',
    },
  ];
}

/**
 * Scarce, POI-driven loot distribution: open desert is vast and empty, so visiting Caravans,
 * Raid Leftovers, Caves, Fortresses, Bandit Camps, Wrecks, and Oases is essential for survival!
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

  // Only 2 modest lonely desert scraps within ~95m so the desert immediately feels vast & sparse!
  pushNode(null, 'scrap', -54, -82, 24);
  pushNode(null, 'food', 78, -68, 22);

  for (const poi of pois) {
    if (poi.kind === 'caravan') {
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
      // Desert Fortresses: high-value Gasoline, Alloy, Scrap, Food, Water & Relic!
      pushNode(poi.id, 'fuel', poi.x - 14, poi.z - 10, 26);
      pushNode(poi.id, 'alloy', poi.x + 12, poi.z - 12, 22);
      pushNode(poi.id, 'scrap', poi.x - 16, poi.z + 14, 42);
      pushNode(poi.id, 'food', poi.x + 15, poi.z + 12, 30);
      pushNode(poi.id, 'relic', poi.x, poi.z + 2, 1);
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

  // Sparse lonely desert discoveries across the 4.8km expanse (only 24 total — Gasoline is rare!)
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2 + hash2D(i, 3.1) * 0.45;
    const dist = 260 + hash2D(i, 7.7) * (WORLD_RADIUS - 480);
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
