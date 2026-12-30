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
 * Deterministic desert terrain heightfield.
 * Rolling wind-carved sand dunes with flatter salt basin near spawn and dramatic rim ridges.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Broad sweeping desert dunes oriented diagonally with prevailing wind
  const windCoord = x * 0.011 + z * 0.007;
  const crossCoord = -x * 0.005 + z * 0.012;
  const primaryDunes = Math.sin(windCoord) * 4.2 + Math.cos(crossCoord * 0.8) * 2.8;

  // Secondary dune ridges with sharper windward crests
  const ridge = Math.abs(Math.sin(windCoord * 2.1 + smoothNoise(x * 0.01, z * 0.01) * 1.4));
  const secondaryDunes = (1 - ridge) * 2.2;

  // Subtle macro elevation swells
  const macro = (smoothNoise(x * 0.0035 + 17.3, z * 0.0035 - 9.1) - 0.5) * 10.0;

  // Gentle flattening right around spawn (0, 0) so the starting crawler sits cleanly
  const spawnFlat = Math.min(1, Math.max(0, (distFromCenter - 25) / 80));

  // Canyon rim walls near WORLD_RADIUS to naturally bound the basin
  const rimStart = WORLD_RADIUS - 110;
  let rimLift = 0;
  if (distFromCenter > rimStart) {
    const t = Math.min(1, (distFromCenter - rimStart) / 140);
    rimLift = t * t * 38;
  }

  return (primaryDunes + secondaryDunes + macro) * (0.25 + 0.75 * spawnFlat) + rimLift;
}

/**
 * Compute surface normal at (x, z) via finite differences for crawler slope alignment.
 */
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

/**
 * Compute crawler pitch and roll angles matching the dune slope beneath its tracks.
 */
export function getCrawlerSlopeAngles(
  x: number,
  z: number,
  yaw: number,
  halfLength: number,
  halfWidth: number,
): { centerY: number; pitch: number; roll: number } {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Forward direction in Three.js is (-sinY, -cosY) when yaw=0 faces -Z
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
 * Seeded world layout of Trading Outposts, Derelict Wrecks, Desert Oases, and Raider Camps.
 */
export function createInitialPOIs(): POI[] {
  return [
    {
      id: 'outpost_rustgate',
      name: 'Rustgate Bazaar',
      kind: 'outpost',
      x: 155,
      z: -165,
      radius: 34,
      discovered: true, // Known trade beacon on starter compass!
      description: 'Fortified trade post built beneath a fallen orbital gantry. Brokers water, diesel, and chassis permits.',
    },
    {
      id: 'outpost_sunken_well',
      name: 'Sunken Well Post',
      kind: 'outpost',
      x: -290,
      z: -240,
      radius: 34,
      discovered: false,
      description: 'Deep-aquifer trading oasis run by cistern guilds. High demand for Old-World Relics.',
    },
    {
      id: 'outpost_ironspine',
      name: 'Ironspine Relay',
      kind: 'outpost',
      x: 340,
      z: 270,
      radius: 34,
      discovered: false,
      description: 'Frontier salvage relay on the eastern dunes. Supplies heavy ordnance and fuel.',
    },
    {
      id: 'wreck_cargo_01',
      name: 'Derelict Freighter "Saltback"',
      kind: 'wreck',
      x: -68,
      z: -95,
      radius: 26,
      discovered: true, // Starter nearby wreck so player can immediately plan a rolling raid
      description: 'Half-buried tracked hauler loaded with salvageable steel and fuel drums.',
    },
    {
      id: 'wreck_convoy_02',
      name: 'Shattered Convoy',
      kind: 'wreck',
      x: 120,
      z: 88,
      radius: 28,
      discovered: false,
      description: 'Burned-out desert supply column picked over by scavengers.',
    },
    {
      id: 'wreck_crawler_03',
      name: 'Hulk of the "Red Mammoth"',
      kind: 'wreck',
      x: -225,
      z: 140,
      radius: 32,
      discovered: false,
      description: 'Colossal fallen crawler hull housing an intact Old-World Relic core.',
    },
    {
      id: 'wreck_solar_04',
      name: 'Sunken Solar Array',
      kind: 'wreck',
      x: 310,
      z: -60,
      radius: 30,
      discovered: false,
      description: 'Ancient mirror dishes sticking from the dunes — rich in high-grade scrap and relics.',
    },
    {
      id: 'wreck_dread_05',
      name: 'Bonefield Dreadnought',
      kind: 'wreck',
      x: -40,
      z: -420,
      radius: 34,
      discovered: false,
      description: 'Massive war-rig grave guarded by Stalkers and rich with relics.',
    },
    {
      id: 'oasis_mirage',
      name: 'Amber Spring Oasis',
      kind: 'oasis',
      x: -145,
      z: -28,
      radius: 24,
      discovered: false,
      description: 'Mineral desert spring bordered by scrub palms. Refills water reserves — watch for Dune Stalkers.',
    },
    {
      id: 'oasis_canyon',
      name: 'Glasspool Seep',
      kind: 'oasis',
      x: 215,
      z: -330,
      radius: 24,
      discovered: false,
      description: 'Natural rocky basin collecting condensation from night winds.',
    },
    {
      id: 'camp_jackals',
      name: 'Jackal Raider Camp',
      kind: 'raider_camp',
      x: 45,
      z: -275,
      radius: 30,
      discovered: false,
      description: 'Fortified raider scrap barricade launching skiff patrols across the northern basin.',
    },
    {
      id: 'camp_scorch',
      name: 'Scorch-Track Holdout',
      kind: 'raider_camp',
      x: -195,
      z: 320,
      radius: 32,
      discovered: false,
      description: 'Notorious desert bandit depot hoarding diesel and stolen relics.',
    },
  ];
}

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

  // Starter scatter right near initial heading so player sees immediate scavenging targets on foot
  pushNode(null, 'scrap', -22, -48, 28);
  pushNode(null, 'timber', 24, -40, 22);
  pushNode(null, 'alloy', -36, -54, 14);
  pushNode(null, 'cloth', 38, -26, 16);
  pushNode(null, 'fuel', 30, -58, 22);
  pushNode(null, 'water', -34, -22, 24);
  pushNode(null, 'scrap', 48, -32, 32);

  // Populate POIs with themed multi-material salvage
  for (const poi of pois) {
    if (poi.kind === 'wreck') {
      const patterns: Array<{ dx: number; dz: number; kind: HarvestKind; amt: number }> = [
        { dx: -11, dz: -7, kind: 'scrap', amt: 36 },
        { dx: 12, dz: -5, kind: 'alloy', amt: 16 },
        { dx: -10, dz: 10, kind: 'timber', amt: 22 },
        { dx: -4, dz: 14, kind: 'fuel', amt: 30 },
        { dx: 10, dz: 11, kind: 'cloth', amt: 16 },
        { dx: 6, dz: -12, kind: 'relic', amt: 1 },
      ];
      for (const p of patterns) {
        pushNode(poi.id, p.kind, poi.x + p.dx, poi.z + p.dz, p.amt);
      }
    } else if (poi.kind === 'oasis') {
      pushNode(poi.id, 'water', poi.x - 6, poi.z + 5, 45);
      pushNode(poi.id, 'water', poi.x + 7, poi.z - 4, 45);
      pushNode(poi.id, 'timber', poi.x + 12, poi.z + 10, 28);
      pushNode(poi.id, 'cloth', poi.x - 11, poi.z - 9, 18);
    } else if (poi.kind === 'raider_camp') {
      pushNode(poi.id, 'fuel', poi.x - 10, poi.z + 6, 40);
      pushNode(poi.id, 'alloy', poi.x + 9, poi.z - 8, 20);
      pushNode(poi.id, 'cloth', poi.x + 11, poi.z + 9, 20);
      pushNode(poi.id, 'relic', poi.x, poi.z + 2, 1);
      pushNode(poi.id, 'water', poi.x - 6, poi.z - 11, 30);
    }
  }

  // Deterministic open-desert scatter across the basin
  for (let i = 0; i < 58; i++) {
    const angle = (i / 58) * Math.PI * 2 + hash2D(i, 3.1) * 0.4;
    const dist = 80 + hash2D(i, 7.7) * (WORLD_RADIUS - 165);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const r = hash2D(i, 19.4);
    const kind: HarvestKind =
      r < 0.28
        ? 'scrap'
        : r < 0.48
          ? 'timber'
          : r < 0.64
            ? 'alloy'
            : r < 0.78
              ? 'cloth'
              : r < 0.88
                ? 'fuel'
                : r < 0.96
                  ? 'water'
                  : 'relic';
    const amount =
      kind === 'relic'
        ? 1
        : kind === 'scrap'
          ? 30
          : kind === 'timber'
            ? 24
            : kind === 'alloy'
              ? 14
              : kind === 'cloth'
                ? 16
                : 26;
    pushNode(null, kind, x, z, amount);
  }

  return nodes;
}
