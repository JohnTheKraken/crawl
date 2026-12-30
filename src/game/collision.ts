import {
  BOW_APRON,
  DECK_HEIGHT,
  EnemyKind,
  getDeckHalfLength,
  getDeckHalfWidth,
  isModuleComplete,
  MODULE_SCALE,
  PlacedModule,
  POI,
  RAMP_HALF_WIDTH,
  TILE_SIZE,
  WORLD_RADIUS,
} from './types';

export interface CircleCollider {
  kind: 'circle';
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  tag?: string;
}

export interface OBBCollider {
  kind: 'obb';
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  rotY: number; // Three.js rotation.y
  minY: number;
  maxY: number;
  tag?: string;
}

export type SolidCollider = CircleCollider | OBBCollider;

/**
 * Local-space box collider inside a deck plot before applying mod.rotation.
 */
export interface LocalBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number; // relative to DECK_HEIGHT
  maxY: number;
}

export const ENEMY_COLLISION_RADIUS: Record<EnemyKind, number> = {
  raider: 0.72,
  stalker: 1.55,
  skiff: 2.55,
  wurm: 2.75,
};

export const PLAYER_RADIUS = 0.52;

/**
 * Deterministic monumental mesas & scattered rocks shared by BOTH rendering (desertWorld.ts)
 * and physical collision (collision.ts) across the 7.2 km rolling dune sea (50% sparser!).
 */
export interface ScenicMesaSpec {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface ScenicPropSpec {
  kind: 'rock' | 'ribs' | 'pylon';
  x: number;
  z: number;
  angle: number;
  radius: number;
}

export const SCENIC_MESAS: ScenicMesaSpec[] = [
  { x: -2320, z: -2060, radius: 210, height: 124 },
  { x: 2480, z: -2140, radius: 240, height: 142 },
  { x: 2380, z: 2240, radius: 225, height: 132 },
  { x: -2460, z: 2180, radius: 255, height: 146 },
  { x: 0, z: -2880, radius: 265, height: 138 },
  { x: 2940, z: 240, radius: 195, height: 112 },
  { x: -2920, z: -420, radius: 215, height: 122 },
];

export function generateScenicProps(pois: POI[]): ScenicPropSpec[] {
  const props: ScenicPropSpec[] = [];
  for (let i = 0; i < 75; i++) {
    const ang = i * 2.39996;
    const dist = 280 + ((i * 359) % (WORLD_RADIUS - 620));
    const rx = Math.cos(ang) * dist;
    const rz = Math.sin(ang) * dist;
    if (pois.some((p) => Math.hypot(p.x - rx, p.z - rz) < p.radius + 45)) continue;

    if (i % 10 === 0) {
      props.push({ kind: 'ribs', x: rx, z: rz, angle: ang, radius: 2.5 });
    } else if (i % 8 === 0) {
      props.push({ kind: 'pylon', x: rx, z: rz, angle: ang, radius: 1.1 });
    } else {
      const s = 2.0 + (i % 5) * 1.65;
      props.push({ kind: 'rock', x: rx, z: rz, angle: ang, radius: s });
    }
  }
  return props;
}

/**
 * Generates exact static world colliders matching all Mesas, Rocks, Pylons, Major Towns, and POI structures.
 */
export function buildWorldStaticColliders(pois: POI[], getY: (x: number, z: number) => number): SolidCollider[] {
  const colliders: SolidCollider[] = [];

  for (const m of SCENIC_MESAS) {
    const y = getY(m.x, m.z);
    colliders.push({
      kind: 'circle',
      x: m.x,
      z: m.z,
      radius: m.radius * 0.88,
      minY: y - 6,
      maxY: y + m.height,
      tag: 'mesa',
    });
  }

  const props = generateScenicProps(pois);
  for (const p of props) {
    const y = getY(p.x, p.z);
    if (p.kind === 'rock') {
      colliders.push({
        kind: 'circle',
        x: p.x,
        z: p.z,
        radius: p.radius * 0.92,
        minY: y - 1,
        maxY: y + p.radius * 1.15,
        tag: 'rock',
      });
    } else if (p.kind === 'pylon') {
      colliders.push({
        kind: 'circle',
        x: p.x,
        z: p.z,
        radius: 0.9,
        minY: y - 1,
        maxY: y + 18,
        tag: 'pylon',
      });
    }
  }

  for (const poi of pois) {
    const py = getY(poi.x, poi.z);
    if (poi.kind === 'town') {
      // Sprawling 120m x 120m Walled Major Desert Town with N/S/E/W wide avenues & 10 solid district buildings!
      for (const [dx, dz, hw, hd] of [
        [-60, -34, 2.2, 26],
        [-60, 34, 2.2, 26],
        [60, -34, 2.2, 26],
        [60, 34, 2.2, 26],
        [-34, -60, 26, 2.2],
        [34, -60, 26, 2.2],
        [-34, 60, 26, 2.2],
        [34, 60, 26, 2.2],
      ]) {
        colliders.push({
          kind: 'obb',
          cx: poi.x + dx,
          cz: poi.z + dz,
          halfW: hw,
          halfD: hd,
          rotY: 0,
          minY: py - 3,
          maxY: py + 11.5,
          tag: 'town_wall',
        });
      }
      for (const [bx, bz] of [[-60, -60], [60, -60], [-60, 60], [60, 60]]) {
        colliders.push({
          kind: 'circle',
          x: poi.x + bx,
          z: poi.z + bz,
          radius: 4.5,
          minY: py - 3,
          maxY: py + 18,
          tag: 'town_tower',
        });
      }
      // District Buildings along the broad town streets
      const townBuildings: Array<[number, number, number, number, number, string]> = [
        [-24, -24, 9.0, 7.0, 12.0, 'town_hall'],
        [25, -24, 9.5, 7.0, 8.2, 'town_market'],
        [-26, 24, 9.0, 6.5, 7.5, 'town_garage'],
        [26, 26, 7.0, 7.0, 16.5, 'town_watertower'],
        [-44, 0, 6.5, 11.0, 10.0, 'town_inn'],
        [44, 0, 6.5, 11.0, 9.5, 'town_foundry'],
        [-22, -47, 8.0, 4.5, 6.5, 'town_shop'],
        [22, -47, 8.0, 4.5, 6.5, 'town_shop'],
        [-22, 48, 8.0, 4.5, 6.5, 'town_shop'],
        [22, 48, 8.0, 4.5, 6.5, 'town_shop'],
      ];
      for (const [dx, dz, hw, hd, h, tag] of townBuildings) {
        colliders.push({
          kind: 'obb',
          cx: poi.x + dx,
          cz: poi.z + dz,
          halfW: hw,
          halfD: hd,
          rotY: 0,
          minY: py - 2,
          maxY: py + h,
          tag,
        });
      }
      // Trade Terminal Kiosk in the central plaza
      colliders.push({
        kind: 'obb',
        cx: poi.x + 11,
        cz: poi.z - 12,
        halfW: 1.4,
        halfD: 1.0,
        rotY: 0,
        minY: py - 1,
        maxY: py + 3.6,
        tag: 'kiosk',
      });
    } else if (poi.kind === 'outpost') {
      colliders.push({
        kind: 'obb',
        cx: poi.x - 4,
        cz: poi.z - 3,
        halfW: 6.1,
        halfD: 4.6,
        rotY: 0,
        minY: py,
        maxY: py + 6.2,
        tag: 'outpost_bunker',
      });
      colliders.push({
        kind: 'obb',
        cx: poi.x + 4,
        cz: poi.z + 3.5,
        halfW: 1.2,
        halfD: 0.8,
        rotY: 0,
        minY: py,
        maxY: py + 3.4,
        tag: 'kiosk',
      });
      colliders.push({
        kind: 'circle',
        x: poi.x - 9,
        z: poi.z - 7,
        radius: 2.3,
        minY: py,
        maxY: py + 36,
        tag: 'tower',
      });
    } else if (poi.kind === 'wreck') {
      colliders.push({
        kind: 'obb',
        cx: poi.x,
        cz: poi.z,
        halfW: 9.0,
        halfD: 5.5,
        rotY: 0.5,
        minY: py - 1,
        maxY: py + 6.5,
        tag: 'wreck_hull',
      });
      colliders.push({
        kind: 'obb',
        cx: poi.x + 6,
        cz: poi.z - 5,
        halfW: 4.5,
        halfD: 1.4,
        rotY: 0.8,
        minY: py - 1,
        maxY: py + 9.0,
        tag: 'wreck_rib',
      });
    } else if (poi.kind === 'caravan') {
      // Three overturned merchant wagon hulls along the caravan trail
      for (const [dx, dz, rot] of [[-7, -4, 0.35], [4, 2, -0.5], [14, -7, 0.8]]) {
        colliders.push({
          kind: 'obb',
          cx: poi.x + dx,
          cz: poi.z + dz,
          halfW: 3.4,
          halfD: 1.6,
          rotY: rot,
          minY: py - 1,
          maxY: py + 3.0,
          tag: 'caravan_wagon',
        });
      }
    } else if (poi.kind === 'raid_site') {
      // Burned skirmish vehicle hulks
      for (const [dx, dz, rot] of [[-6, 3, 0.7], [8, -4, -0.4]]) {
        colliders.push({
          kind: 'obb',
          cx: poi.x + dx,
          cz: poi.z + dz,
          halfW: 2.8,
          halfD: 1.5,
          rotY: rot,
          minY: py - 1,
          maxY: py + 2.6,
          tag: 'raid_hulk',
        });
      }
    } else if (poi.kind === 'fortress') {
      // Massive 68m x 68m four-walled desert citadel with wide front & back gates + towering central keep
      for (const [dx, dz, hw, hd] of [
        [-34, 0, 2.8, 34],
        [34, 0, 2.8, 34],
        [-20, -34, 14.5, 2.8],
        [20, -34, 14.5, 2.8],
        [-20, 34, 14.5, 2.8],
        [20, 34, 14.5, 2.8],
      ]) {
        colliders.push({
          kind: 'obb',
          cx: poi.x + dx,
          cz: poi.z + dz,
          halfW: hw,
          halfD: hd,
          rotY: 0,
          minY: py - 3,
          maxY: py + 14,
          tag: 'fortress_wall',
        });
      }
      colliders.push({
        kind: 'obb',
        cx: poi.x,
        cz: poi.z - 10,
        halfW: 7.5,
        halfD: 6.5,
        rotY: 0,
        minY: py - 2,
        maxY: py + 22,
        tag: 'outpost_bunker',
      });
    } else if (poi.kind === 'cave') {
      // Twin sandstone cave pillars + solid rear cavern wall (leaving front entrance & spacious shelter interior open!)
      colliders.push({
        kind: 'circle',
        x: poi.x - 10,
        z: poi.z + 2,
        radius: 4.8,
        minY: py - 2,
        maxY: py + 13,
        tag: 'cave_rock',
      });
      colliders.push({
        kind: 'circle',
        x: poi.x + 10,
        z: poi.z + 2,
        radius: 4.8,
        minY: py - 2,
        maxY: py + 13,
        tag: 'cave_rock',
      });
      colliders.push({
        kind: 'obb',
        cx: poi.x,
        cz: poi.z - 10.5,
        halfW: 11.5,
        halfD: 3.5,
        rotY: 0,
        minY: py - 2,
        maxY: py + 13,
        tag: 'cave_rock',
      });
    } else if (poi.kind === 'oasis') {
      for (let t = 0; t < 6; t++) {
        const ta = (t / 6) * Math.PI * 2 + 0.3;
        colliders.push({
          kind: 'circle',
          x: poi.x + Math.cos(ta) * 13.5,
          z: poi.z + Math.sin(ta) * 13.5,
          radius: 0.55,
          minY: py,
          maxY: py + 8,
          tag: 'palm',
        });
      }
    } else if (poi.kind === 'raider_camp') {
      for (let s = 0; s < 10; s++) {
        if (s === 0 || s === 5) continue;
        const sa = (s / 10) * Math.PI * 2;
        colliders.push({
          kind: 'obb',
          cx: poi.x + Math.cos(sa) * 16,
          cz: poi.z + Math.sin(sa) * 16,
          halfW: 3.3,
          halfD: 0.55,
          rotY: -sa + Math.PI / 2,
          minY: py,
          maxY: py + 3.8,
          tag: 'camp_wall',
        });
      }
      colliders.push({
        kind: 'obb',
        cx: poi.x,
        cz: poi.z,
        halfW: 2.1,
        halfD: 2.1,
        rotY: 0,
        minY: py,
        maxY: py + 12.2,
        tag: 'camp_tower',
      });
    }
  }

  return colliders;
}

function getModuleBaseLocalBoxes(type: PlacedModule['type']): LocalBox[] {
  switch (type) {
    case 'wall':
      return [{ minX: -4.75, maxX: 4.75, minZ: -4.45, maxZ: -2.6, minY: 0, maxY: 4.1 }];

    case 'cannon':
      return [{ minX: -3.35, maxX: 3.35, minZ: -3.35, maxZ: 3.35, minY: 0, maxY: 3.8 }];

    case 'solar':
      // Central battery capacitor bank & steel solar support stanchions (walk around perimeter cleanly)
      return [
        { minX: -2.8, maxX: 2.8, minZ: -2.6, maxZ: 2.6, minY: 0, maxY: 3.4 },
      ];

    case 'house':
      // Walk-in cabin: solid back/left/right walls + front walls flanking doorway + interior bunk & table
      return [
        { minX: -4.05, maxX: 4.05, minZ: -3.95, maxZ: -3.45, minY: 0, maxY: 3.9 }, // Back wall
        { minX: -4.05, maxX: -3.55, minZ: -3.9, maxZ: 3.85, minY: 0, maxY: 3.9 }, // Left wall
        { minX: 3.55, maxX: 4.05, minZ: -3.9, maxZ: 3.85, minY: 0, maxY: 3.9 }, // Right wall
        { minX: -3.9, maxX: -1.25, minZ: 3.35, maxZ: 3.85, minY: 0, maxY: 3.9 }, // Front-left wall
        { minX: 1.25, maxX: 3.9, minZ: 3.35, maxZ: 3.85, minY: 0, maxY: 3.9 }, // Front-right wall
        { minX: -3.35, maxX: -1.05, minZ: -3.3, maxZ: 0.9, minY: 0, maxY: 1.1 }, // Interior Bunk Bed
        { minX: 1.0, maxX: 3.25, minZ: -2.85, maxZ: -1.35, minY: 0, maxY: 1.15 }, // Interior Table
      ];

    case 'armory':
      // Open-front weapons bay with solid side/back walls, workbench & ordnance crates
      return [
        { minX: -4.25, maxX: 4.25, minZ: -4.1, maxZ: -3.5, minY: 0, maxY: 4.1 }, // Back wall
        { minX: -4.25, maxX: -3.7, minZ: -3.9, maxZ: 3.85, minY: 0, maxY: 4.1 }, // Left wall
        { minX: 3.7, maxX: 4.25, minZ: -3.9, maxZ: 3.85, minY: 0, maxY: 4.1 }, // Right wall
        { minX: -2.65, maxX: 2.65, minZ: -3.15, maxZ: -1.45, minY: 0, maxY: 1.25 }, // Weapons workbench
        { minX: -3.4, maxX: -1.8, minZ: 0.85, maxZ: 2.15, minY: 0, maxY: 1.1 }, // Left crate
        { minX: 1.8, maxX: 3.4, minZ: 0.55, maxZ: 3.25, minY: 0, maxY: 1.1 }, // Right crates
      ];

    case 'smithy':
      // Open-sided desert foundry: solid forge hearth, anvil, quenching barrel, armor stand & 4 posts
      return [
        { minX: -3.45, maxX: -0.15, minZ: -3.35, maxZ: -0.65, minY: 0, maxY: 2.8 }, // Coal Forge Hearth
        { minX: -0.2, maxX: 1.4, minZ: 0.15, maxZ: 1.05, minY: 0, maxY: 1.45 }, // Iron Anvil on stump
        { minX: -2.55, maxX: -1.25, minZ: 0.85, maxZ: 2.15, minY: 0, maxY: 1.35 }, // Quenching barrel
        { minX: 1.85, maxX: 3.15, minZ: -2.15, maxZ: -1.05, minY: 0, maxY: 2.3 }, // Armor mannequin
        { minX: -4.15, maxX: -3.65, minZ: -3.95, maxZ: -3.45, minY: 0, maxY: 4.3 },
        { minX: 3.65, maxX: 4.15, minZ: -3.95, maxZ: -3.45, minY: 0, maxY: 4.3 },
        { minX: -4.15, maxX: -3.65, minZ: 3.45, maxZ: 3.95, minY: 0, maxY: 4.3 },
        { minX: 3.65, maxX: 4.15, minZ: 3.45, maxZ: 3.95, minY: 0, maxY: 4.3 },
      ];

    case 'medbay':
      // Walk-in field clinic: solid back/side walls + cot + medical cabinet
      return [
        { minX: -4.15, maxX: 4.15, minZ: -4.15, maxZ: -3.65, minY: 0, maxY: 3.9 },
        { minX: -4.15, maxX: -3.65, minZ: -4.0, maxZ: 4.0, minY: 0, maxY: 3.9 },
        { minX: 3.65, maxX: 4.15, minZ: -4.0, maxZ: 4.0, minY: 0, maxY: 3.9 },
        { minX: -2.95, maxX: -0.65, minZ: -3.05, maxZ: 1.05, minY: 0, maxY: 0.9 }, // Field Cot
        { minX: 1.35, maxX: 3.05, minZ: -3.05, maxZ: -1.95, minY: 0, maxY: 2.2 }, // Med Cabinet
      ];

    case 'condenser':
      // Central vapor mast + dual blue water cistern tanks
      return [
        { minX: -0.6, maxX: 0.6, minZ: -0.6, maxZ: 0.6, minY: 0, maxY: 9.0 },
        { minX: -3.7, maxX: -0.9, minZ: 0.2, maxZ: 3.0, minY: 0, maxY: 3.3 },
        { minX: 0.9, maxX: 3.7, minZ: 0.2, maxZ: 3.0, minY: 0, maxY: 3.3 },
      ];

    case 'refinery':
      // Cracker tower, dual fuel silos, and furnace
      return [
        { minX: -3.35, maxX: 0.15, minZ: -2.95, maxZ: 0.55, minY: 0, maxY: 7.5 },
        { minX: 0.45, maxX: 3.75, minZ: -2.85, maxZ: 0.45, minY: 0, maxY: 3.7 },
        { minX: 0.45, maxX: 3.75, minZ: 0.65, maxZ: 3.95, minY: 0, maxY: 3.7 },
        { minX: -2.65, maxX: -0.55, minZ: 1.05, maxZ: 3.15, minY: 0, maxY: 2.0 },
      ];

    case 'cargo':
      // Two shipping containers with an open walk-through aisle down the middle
      return [
        { minX: -3.95, maxX: -0.45, minZ: -3.65, maxZ: 3.65, minY: 0, maxY: 3.0 },
        { minX: 0.55, maxX: 3.85, minZ: -3.35, maxZ: 2.15, minY: 0, maxY: 2.7 },
      ];
  }
}

export function getModuleLocalBoxes(type: PlacedModule['type']): LocalBox[] {
  return getModuleBaseLocalBoxes(type).map((b) => ({
    minX: b.minX * MODULE_SCALE,
    maxX: b.maxX * MODULE_SCALE,
    minZ: b.minZ * MODULE_SCALE,
    maxZ: b.maxZ * MODULE_SCALE,
    minY: b.minY * MODULE_SCALE,
    maxY: b.maxY * MODULE_SCALE,
  }));
}

/**
 * Push a circle (x, z, radius) out of an axis-aligned 2D rectangle [minX..maxX, minZ..maxZ].
 */
export function resolveCircleAABB2D(
  x: number,
  z: number,
  radius: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): { x: number; z: number; hit: boolean } {
  const closestX = Math.max(minX, Math.min(maxX, x));
  const closestZ = Math.max(minZ, Math.min(maxZ, z));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x, z, hit: false };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return { x: x + (dx / dist) * push, z: z + (dz / dist) * push, hit: true };
  }

  // Center is inside the box — push out along shallowest edge
  const dLeft = Math.abs(x - minX);
  const dRight = Math.abs(maxX - x);
  const dFront = Math.abs(z - minZ);
  const dBack = Math.abs(maxZ - z);
  const m = Math.min(dLeft, dRight, dFront, dBack);
  if (m === dLeft) return { x: minX - radius, z, hit: true };
  if (m === dRight) return { x: maxX + radius, z, hit: true };
  if (m === dFront) return { x, z: minZ - radius, hit: true };
  return { x, z: maxZ + radius, hit: true };
}

/**
 * Push a circle (x, z, radius) out of a SolidCollider (Circle or OBB) if vertical ranges overlap.
 */
export function resolveCircleVsStaticCollider(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  col: SolidCollider,
): { x: number; z: number; hit: boolean } {
  if (y + height <= col.minY || y >= col.maxY) {
    return { x, z, hit: false };
  }

  if (col.kind === 'circle') {
    const dx = x - col.x;
    const dz = z - col.z;
    const minDist = radius + col.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) return { x, z, hit: false };
    const dist = Math.sqrt(distSq);
    if (dist < 1e-5) return { x: col.x + minDist, z, hit: true };
    const push = minDist - dist;
    return { x: x + (dx / dist) * push, z: z + (dz / dist) * push, hit: true };
  }

  // OBB: transform circle center into OBB local frame
  const dx = x - col.cx;
  const dz = z - col.cz;
  const cosR = Math.cos(col.rotY);
  const sinR = Math.sin(col.rotY);
  const rx = dx * cosR - dz * sinR;
  const rz = dx * sinR + dz * cosR;

  const res = resolveCircleAABB2D(rx, rz, radius, -col.halfW, col.halfW, -col.halfD, col.halfD);
  if (!res.hit) return { x, z, hit: false };

  return {
    x: col.cx + res.x * cosR + res.z * sinR,
    z: col.cz - res.x * sinR + res.z * cosR,
    hit: true,
  };
}

/**
 * Point test for projectile impacts against static world colliders (rocks, wrecks, mesas, outpost bunkers, camp walls).
 */
export function pointHitsStaticCollider(x: number, y: number, z: number, col: SolidCollider): boolean {
  if (y < col.minY || y > col.maxY) return false;
  if (col.kind === 'circle') {
    const dx = x - col.x;
    const dz = z - col.z;
    return dx * dx + dz * dz <= col.radius * col.radius;
  }
  const dx = x - col.cx;
  const dz = z - col.cz;
  const cosR = Math.cos(col.rotY);
  const sinR = Math.sin(col.rotY);
  const rx = dx * cosR - dz * sinR;
  const rz = dx * sinR + dz * cosR;
  return Math.abs(rx) <= col.halfW && Math.abs(rz) <= col.halfD;
}

/**
 * 2D Ray vs Axis-Aligned Box [minX..maxX, minZ..maxZ].
 * Returns nearest hit distance t in [0, maxDist], or null if missed.
 */
export function rayHitsAABB2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (minX - ox) * invD;
    let t2 = (maxX - ox) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const invD = 1 / dz;
    let t1 = (minZ - oz) * invD;
    let t2 = (maxZ - oz) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin <= maxDist && tmax >= 0 ? tmin : null;
}

/**
 * Upwind raycast against a SolidCollider (Circle or OBB) with height-proportional wind shadow depth.
 */
export function rayHitsStaticCollider(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  col: SolidCollider,
): number | null {
  if (oy < col.minY - 0.5 || oy > col.maxY + 0.35) return null;
  const objHeight = Math.max(1.5, col.maxY - col.minY);
  const effectiveMax = Math.min(maxDist, Math.max(8.5, objHeight * 2.25));

  if (col.kind === 'circle') {
    const fx = ox - col.x;
    const fz = oz - col.z;
    const r = col.radius;
    const c = fx * fx + fz * fz - r * r;
    if (c <= 0) return 0; // Inside circle
    const b = fx * dx + fz * dz;
    if (b > 0) return null; // Pointing away
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 && t <= effectiveMax ? t : null;
  }

  // OBB: transform ray origin & direction into OBB local space
  const fx = ox - col.cx;
  const fz = oz - col.cz;
  const cosR = Math.cos(col.rotY);
  const sinR = Math.sin(col.rotY);
  const lox = fx * cosR - fz * sinR;
  const loz = fx * sinR + fz * cosR;
  const ldx = dx * cosR - dz * sinR;
  const ldz = dx * sinR + dz * cosR;

  return rayHitsAABB2D(lox, loz, ldx, ldz, effectiveMax, -col.halfW, col.halfW, -col.halfD, col.halfD);
}

export type ShelterSource = 'none' | 'indoors' | 'cover' | 'crawler' | 'cave';

/**
 * Physical sandstorm wind-collision shelter check!
 * Casts an upwind ray from the player's torso against:
 *  - Natural rock caves (overhead rock canopy)
 *  - Completed Crawler deck buildings & Bulwark Walls (leeward wind shadow or inside cabin)
 *  - The colossal Crawler hull & tracks when on foot
 *  - Every solid world obstacle (boulders, mesas, wrecks, caravans, bunkers, town/fortress walls)
 */
export function checkWindShelter(opts: {
  playerX: number;
  playerY: number;
  playerZ: number;
  onCrawler: boolean;
  windAngle: number;
  crawlerX: number;
  crawlerY: number;
  crawlerZ: number;
  crawlerYaw: number;
  crawlerCols: number;
  crawlerRows: number;
  modules: PlacedModule[];
  worldColliders: SolidCollider[];
  pois: POI[];
}): { sheltered: boolean; source: ShelterSource } {
  const torsoY = opts.playerY + 1.1;
  // Sand blows toward (cos(windAngle), sin(windAngle)), so upwind is the exact opposite vector!
  const upX = -Math.cos(opts.windAngle);
  const upZ = -Math.sin(opts.windAngle);

  // 1. Inside a natural rock cave overhang -> full overhead shelter from sandstorms
  for (const poi of opts.pois) {
    if (poi.kind === 'cave' && Math.hypot(opts.playerX - poi.x, opts.playerZ - poi.z) < poi.radius + 4) {
      return { sheltered: true, source: 'cave' };
    }
  }

  // Transform player & upwind vector into Crawler-local space
  const dxC = opts.playerX - opts.crawlerX;
  const dzC = opts.playerZ - opts.crawlerZ;
  const cosC = Math.cos(opts.crawlerYaw);
  const sinC = Math.sin(opts.crawlerYaw);
  const localX = dxC * cosC - dzC * sinC;
  const localZ = dxC * sinC + dzC * cosC;
  const localY = opts.playerY - opts.crawlerY;
  const localUpX = upX * cosC - upZ * sinC;
  const localUpZ = upX * sinC + upZ * cosC;

  // 2. Deck Buildings & Bulwark Walls (when aboard the Crawler deck)
  if (opts.onCrawler) {
    const relTorsoY = localY + 1.1 - DECK_HEIGHT;
    const gridW = opts.crawlerCols * TILE_SIZE;
    const gridL = opts.crawlerRows * TILE_SIZE;

    for (const mod of opts.modules) {
      if (!isModuleComplete(mod)) continue;
      const tileX = -gridW / 2 + (mod.col + 0.5) * TILE_SIZE;
      const tileZ = -gridL / 2 + (mod.row + 0.5) * TILE_SIZE;
      const rot = (mod.rotation * Math.PI) / 2;
      const cosM = Math.cos(rot);
      const sinM = Math.sin(rot);

      const mx = localX - tileX;
      const mz = localZ - tileZ;
      const rx = mx * cosM - mz * sinM;
      const rz = mx * sinM + mz * cosM;
      const rdx = localUpX * cosM - localUpZ * sinM;
      const rdz = localUpX * sinM + localUpZ * cosM;

      // Inside an enclosed walk-in building (Crew House, Medbay, Armory) -> always sheltered!
      if (
        (mod.type === 'house' || mod.type === 'medbay' || mod.type === 'armory') &&
        Math.abs(rx) <= 3.8 * MODULE_SCALE &&
        Math.abs(rz) <= 3.6 * MODULE_SCALE
      ) {
        return { sheltered: true, source: 'indoors' };
      }

      // Standing downwind (leeward) behind any solid deck building or Bulwark Wall!
      const boxes = getModuleLocalBoxes(mod.type);
      for (const box of boxes) {
        if (relTorsoY < box.minY - 0.5 || relTorsoY > box.maxY + 0.4) continue;
        const boxH = Math.max(2, box.maxY - box.minY);
        const maxShadow = Math.min(24, Math.max(9.5, boxH * 2.4));
        const hit = rayHitsAABB2D(rx, rz, rdx, rdz, maxShadow, box.minX, box.maxX, box.minZ, box.maxZ);
        if (hit !== null) {
          return { sheltered: true, source: 'cover' };
        }
      }
    }
  } else {
    // 3. On foot on the desert floor: hiding on the leeward side of your colossal Crawler hull & tracks!
    if (localY + 1.1 <= DECK_HEIGHT + 0.5) {
      const halfW = getDeckHalfWidth(opts.crawlerCols) + 3.6;
      const halfL = getDeckHalfLength(opts.crawlerRows) + 1.5;
      const hitCrawler = rayHitsAABB2D(
        localX,
        localZ,
        localUpX,
        localUpZ,
        34,
        -halfW,
        halfW,
        -halfL - BOW_APRON,
        halfL,
      );
      if (hitCrawler !== null) {
        return { sheltered: true, source: 'crawler' };
      }
    }
  }

  // 4. Hiding behind ANY solid world obstacle (boulders, mesas, wrecks, caravans, outpost bunkers, town/fortress walls!)
  for (const col of opts.worldColliders) {
    if (rayHitsStaticCollider(opts.playerX, torsoY, opts.playerZ, upX, upZ, 30, col) !== null) {
      return { sheltered: true, source: 'cover' };
    }
  }

  return { sheltered: false, source: 'none' };
}

/**
 * Resolves a player circle in Crawler-local space against ALL deck buildings, Helm console,
 * and perimeter safety railings (leaving the rear ramp gateway cleanly open).
 */
export function resolveDeckCollisionsLocal(
  lx: number,
  ly: number,
  lz: number,
  radius: number,
  cols: number,
  rows: number,
  modules: PlacedModule[],
  helmLocalZ: number,
): { lx: number; lz: number; hit: boolean } {
  const relY = ly - DECK_HEIGHT;
  let curX = lx;
  let curZ = lz;
  let anyHit = false;

  const gridW = cols * TILE_SIZE;
  const gridL = rows * TILE_SIZE;

  // 1. All placed deck modules (with per-building rotation, centered on the 12.2m plot grid!)
  for (const mod of modules) {
    const tileX = -gridW / 2 + (mod.col + 0.5) * TILE_SIZE;
    const tileZ = -gridL / 2 + (mod.row + 0.5) * TILE_SIZE;
    const rot = (mod.rotation * Math.PI) / 2;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const boxes = isModuleComplete(mod)
      ? getModuleLocalBoxes(mod.type)
      : [{ minX: -6.2, maxX: 6.2, minZ: -6.2, maxZ: 6.2, minY: 0, maxY: 6.0 }];
    for (const box of boxes) {
      if (relY + 1.75 <= box.minY || relY >= box.maxY) continue;
      const dx = curX - tileX;
      const dz = curZ - tileZ;
      const rx = dx * cosR - dz * sinR;
      const rz = dx * sinR + dz * cosR;

      const res = resolveCircleAABB2D(rx, rz, radius, box.minX, box.maxX, box.minZ, box.maxZ);
      if (res.hit) {
        curX = tileX + res.x * cosR + res.z * sinR;
        curZ = tileZ - res.x * sinR + res.z * cosR;
        anyHit = true;
      }
    }
  }

  // 2. Solid Helm Console Desk on forward apron
  if (relY < 1.5) {
    const helmRes = resolveCircleAABB2D(curX, curZ, radius, -1.8, 1.8, helmLocalZ - 0.85, helmLocalZ + 0.85);
    if (helmRes.hit) {
      curX = helmRes.x;
      curZ = helmRes.z;
      anyHit = true;
    }
  }

  // 3. Perimeter Deck Safety Railings along the wide outer boulevard (leaving the rear ramp gateway cleanly open)
  if (relY < 0.95 && relY > -0.45) {
    const halfW = getDeckHalfWidth(cols);
    const halfL = getDeckHalfLength(rows);
    const deckW = halfW * 2;
    const bowEdgeZ = -halfL - BOW_APRON + 0.05;

    // Only clamp railings when inside the main deck area (not on the rear ramp)
    if (curZ <= halfL + 0.1) {
      // Side rails
      if (curZ >= -halfL - 0.2) {
        if (curX < -halfW + 0.2 + radius) {
          curX = -halfW + 0.2 + radius;
          anyHit = true;
        }
        if (curX > halfW - 0.2 - radius) {
          curX = halfW - 0.2 - radius;
          anyHit = true;
        }
      } else {
        // Bow apron sides & front bumper rail
        const apronHalfW = Math.min(deckW, 44) / 2;
        if (curX < -apronHalfW + 0.2 + radius) {
          curX = -apronHalfW + 0.2 + radius;
          anyHit = true;
        }
        if (curX > apronHalfW - 0.2 - radius) {
          curX = apronHalfW - 0.2 - radius;
          anyHit = true;
        }
        if (curZ < bowEdgeZ + radius) {
          curZ = bowEdgeZ + radius;
          anyHit = true;
        }
      }

      // Rear railings flanking the wide rear ramp opening
      if (Math.abs(curX) > RAMP_HALF_WIDTH - 0.35 && curZ > halfL - 0.2 - radius) {
        curZ = halfL - 0.2 - radius;
        anyHit = true;
      }
    }
  }

  return { lx: curX, lz: curZ, hit: anyHit };
}
