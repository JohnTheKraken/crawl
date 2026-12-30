import { DECK_HEIGHT, EnemyKind, PlacedModule, POI, TILE_SIZE, WORLD_RADIUS } from './types';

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
 * Local-space box collider inside a 10m x 10m deck plot before applying mod.rotation.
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
 * Deterministic scenic mesas & scattered rocks shared by BOTH rendering (desertWorld.ts)
 * and physical collision (collision.ts) so meshes and colliders match 1:1.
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
  { x: -460, z: -410, radius: 68, height: 42 },
  { x: 490, z: -390, radius: 82, height: 54 },
  { x: 470, z: 440, radius: 74, height: 48 },
  { x: -480, z: 420, radius: 90, height: 58 },
  { x: 0, z: -560, radius: 95, height: 52 },
  { x: 570, z: 40, radius: 64, height: 38 },
  { x: -550, z: -60, radius: 72, height: 46 },
  { x: 220, z: 460, radius: 55, height: 34 },
];

export function generateScenicProps(pois: POI[]): ScenicPropSpec[] {
  const props: ScenicPropSpec[] = [];
  for (let i = 0; i < 65; i++) {
    const ang = i * 2.39996;
    const dist = 75 + ((i * 83) % (WORLD_RADIUS - 150));
    const rx = Math.cos(ang) * dist;
    const rz = Math.sin(ang) * dist;
    if (pois.some((p) => Math.hypot(p.x - rx, p.z - rz) < p.radius + 18)) continue;

    if (i % 9 === 0) {
      props.push({ kind: 'ribs', x: rx, z: rz, angle: ang, radius: 2.2 });
    } else if (i % 7 === 0) {
      props.push({ kind: 'pylon', x: rx, z: rz, angle: ang, radius: 1.0 });
    } else {
      const s = 1.6 + (i % 5) * 1.1;
      props.push({ kind: 'rock', x: rx, z: rz, angle: ang, radius: s });
    }
  }
  return props;
}

/**
 * Generates exact static world colliders matching all Mesas, Rocks, Pylons, and POI structures.
 */
export function buildWorldStaticColliders(pois: POI[], getY: (x: number, z: number) => number): SolidCollider[] {
  const colliders: SolidCollider[] = [];

  // 1. Sandstone Mesas
  for (const m of SCENIC_MESAS) {
    const y = getY(m.x, m.z);
    colliders.push({
      kind: 'circle',
      x: m.x,
      z: m.z,
      radius: m.radius * 0.88,
      minY: y - 5,
      maxY: y + m.height,
      tag: 'mesa',
    });
  }

  // 2. Scattered rocks & pylons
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
        radius: 0.85,
        minY: y - 1,
        maxY: y + 15,
        tag: 'pylon',
      });
    }
  }

  // 3. POI Buildings & Structures
  for (const poi of pois) {
    const py = getY(poi.x, poi.z);
    if (poi.kind === 'outpost') {
      // Main Trade Bunker (Box 12x5.2x9 at (-4, 3.2, -3))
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
      // Trade Kiosk Desk (Box 2.2x2.4x1.4 at (4, 2.1, 3.5))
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
      // Radio Tower Base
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
      // Tilted derelict hull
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
      // Wreck side rib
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
    } else if (poi.kind === 'oasis') {
      // Palm tree trunks around the spring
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
      // Circular spike barricade walls (with open gates at s=0 and s=5)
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
      // Central watchtower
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

/**
 * Exact solid local-space collision boxes for every placed deck building.
 * Designed so doorways (Crew House, Medbay, Armory, Smithy, Cargo walkway) stay cleanly walkable
 * while walls, cannons, tanks, workbenches, and forges are 100% solid!
 */
export function getModuleLocalBoxes(type: PlacedModule['type']): LocalBox[] {
  switch (type) {
    case 'wall':
      // Main tall fortress rampart (leaving rear firing catwalk clear to stand on/behind)
      return [{ minX: -4.75, maxX: 4.75, minZ: -4.45, maxZ: -2.6, minY: 0, maxY: 4.1 }];

    case 'cannon':
      // Armored cylindrical barbette base
      return [{ minX: -3.35, maxX: 3.35, minZ: -3.35, maxZ: 3.35, minY: 0, maxY: 3.8 }];

    case 'house':
      // Walk-in cabin: solid back/left/right walls + front walls flanking 2.4m wide doorway + interior bunk & table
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

  const deckW = cols * TILE_SIZE;
  const deckL = rows * TILE_SIZE;

  // 1. All placed deck modules (with per-building rotation!)
  for (const mod of modules) {
    const tileX = -deckW / 2 + (mod.col + 0.5) * TILE_SIZE;
    const tileZ = -deckL / 2 + (mod.row + 0.5) * TILE_SIZE;
    const rot = (mod.rotation * Math.PI) / 2;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const boxes = getModuleLocalBoxes(mod.type);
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
    const helmRes = resolveCircleAABB2D(curX, curZ, radius, -1.45, 1.45, helmLocalZ - 0.7, helmLocalZ + 0.7);
    if (helmRes.hit) {
      curX = helmRes.x;
      curZ = helmRes.z;
      anyHit = true;
    }
  }

  // 3. Perimeter Deck Safety Railings (prevent walking casually through side/rear railings; jumping over still works!)
  if (relY < 0.95 && relY > -0.45) {
    const halfW = deckW / 2;
    const halfL = deckL / 2;
    const bowEdgeZ = -halfL - 4.15;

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
        const apronHalfW = Math.min(deckW, 14) / 2;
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

      // Rear railings flanking the 5.2m wide rear ramp opening (|x| > 2.65)
      if (Math.abs(curX) > 2.55 && curZ > halfL - 0.2 - radius) {
        curZ = halfL - 0.2 - radius;
        anyHit = true;
      }
    }
  }

  return { lx: curX, lz: curZ, hit: anyHit };
}
