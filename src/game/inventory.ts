export type GridItemKind =
  | 'scrap'
  | 'timber'
  | 'alloy'
  | 'cloth'
  | 'fuel'
  | 'biofuel'
  | 'water'
  | 'food'
  | 'relic'
  | 'ammo'
  | 'medkit'
  | 'canteen';

export interface GridItemSpec {
  kind: GridItemKind;
  name: string;
  shortName: string;
  w: number;
  h: number;
  weightPerUnit: number; // kg
  maxStack: number;
  accentHex: string;
  bgHex: string;
  description: string;
  usable?: boolean;
  depositable: boolean; // true = offloads directly into Crawler Stores
}

export const GRID_ITEM_SPECS: Record<GridItemKind, GridItemSpec> = {
  scrap: {
    kind: 'scrap',
    name: 'Salvage Steel Plate',
    shortName: 'SCRAP',
    w: 2,
    h: 2,
    weightPerUnit: 0.14,
    maxStack: 45,
    accentHex: '#d68942',
    bgHex: 'rgba(214, 137, 66, 0.24)',
    description: 'Heavy riveted desert steel plating. Offload at your Crawler for building & repairs.',
    depositable: true,
  },
  timber: {
    kind: 'timber',
    name: 'Desert Timber Planks',
    shortName: 'TIMBER',
    w: 3,
    h: 1,
    weightPerUnit: 0.11,
    maxStack: 35,
    accentHex: '#c98e54',
    bgHex: 'rgba(201, 142, 84, 0.24)',
    description: 'Seasoned structural beams & planks for Houses, Bulwark Walls, and Bio-Fuel.',
    depositable: true,
  },
  alloy: {
    kind: 'alloy',
    name: 'Hardened Alloy Ingots',
    shortName: 'ALLOY',
    w: 2,
    h: 1,
    weightPerUnit: 0.22,
    maxStack: 25,
    accentHex: '#8ad4ff',
    bgHex: 'rgba(138, 212, 255, 0.22)',
    description: 'Dense desert-forged alloy bars required for Solar Panels, Cannons, Armory weapons, and Armor.',
    depositable: true,
  },
  cloth: {
    kind: 'cloth',
    name: 'Woven Canvas Roll',
    shortName: 'CLOTH',
    w: 1,
    h: 2,
    weightPerUnit: 0.08,
    maxStack: 30,
    accentHex: '#f0dfc4',
    bgHex: 'rgba(240, 223, 196, 0.2)',
    description: 'Sun-cured canvas cloth for Crew Houses, Medbays, Sails, and Armor padding.',
    depositable: true,
  },
  fuel: {
    kind: 'fuel',
    name: 'Gasoline Jerrycan',
    shortName: 'GAS',
    w: 2,
    h: 2,
    weightPerUnit: 0.2,
    maxStack: 35,
    accentHex: '#f4c430',
    bgHex: 'rgba(244, 196, 48, 0.26)',
    description: 'Scarce refined desert gasoline. Offload into your Crawler combustion tank!',
    depositable: true,
  },
  biofuel: {
    kind: 'biofuel',
    name: 'Bio-Fuel Canister',
    shortName: 'BIOFUEL',
    w: 2,
    h: 2,
    weightPerUnit: 0.18,
    maxStack: 35,
    accentHex: '#69db7c',
    bgHex: 'rgba(105, 219, 124, 0.24)',
    description: 'Plant-oil bio-fuel canister. Offload into Crawler Bio-Fuel tank (requires engine adapter).',
    depositable: true,
  },
  water: {
    kind: 'water',
    name: 'Purified Water Jug',
    shortName: 'WATER',
    w: 1,
    h: 2,
    weightPerUnit: 0.12,
    maxStack: 45,
    accentHex: '#46b6ff',
    bgHex: 'rgba(70, 182, 255, 0.24)',
    description: 'Sealed desert water jug. Drink directly or offload into Crawler water cisterns.',
    usable: true,
    depositable: true,
  },
  food: {
    kind: 'food',
    name: 'Desert Rations & Jerky',
    shortName: 'FOOD',
    w: 1,
    h: 2,
    weightPerUnit: 0.09,
    maxStack: 35,
    accentHex: '#e69d5c',
    bgHex: 'rgba(230, 157, 92, 0.26)',
    description: 'Salted jerky & expedition rations. Eat directly (+35% Food) or offload into your Crawler larder.',
    usable: true,
    depositable: true,
  },
  relic: {
    kind: 'relic',
    name: 'Old-World Relic Core',
    shortName: 'RELIC',
    w: 2,
    h: 2,
    weightPerUnit: 3.6,
    maxStack: 1,
    accentHex: '#ffd75e',
    bgHex: 'rgba(255, 215, 94, 0.28)',
    description: 'Pre-collapse core. Needed for Chassis Expansions, Fusion Drive & apex weapons/armor.',
    depositable: true,
  },
  ammo: {
    kind: 'ammo',
    name: 'Brass Ammo Box',
    shortName: 'AMMO',
    w: 1,
    h: 1,
    weightPerUnit: 0.04,
    maxStack: 36,
    accentHex: '#ffb74d',
    bgHex: 'rgba(255, 183, 77, 0.24)',
    description: 'High-velocity weapon cartridges. Use to load into your personal ammo reserve.',
    usable: true,
    depositable: false,
  },
  medkit: {
    kind: 'medkit',
    name: 'Field Trauma Kit',
    shortName: 'MEDKIT',
    w: 1,
    h: 2,
    weightPerUnit: 1.1,
    maxStack: 2,
    accentHex: '#ff6b57',
    bgHex: 'rgba(255, 107, 87, 0.26)',
    description: 'Emergency bandage & stim kit. Use to restore +45 HP immediately.',
    usable: true,
    depositable: false,
  },
  canteen: {
    kind: 'canteen',
    name: 'Pocket Water Flask',
    shortName: 'FLASK',
    w: 1,
    h: 1,
    weightPerUnit: 0.6,
    maxStack: 3,
    accentHex: '#5fd0ff',
    bgHex: 'rgba(95, 208, 255, 0.24)',
    description: 'Compact 1×1 pocket flask. Drink on the run to restore +32% Hydration.',
    usable: true,
    depositable: false,
  },
};

export interface GridItem {
  id: string;
  kind: GridItemKind;
  quantity: number;
  x: number;
  y: number;
  rotated: boolean;
}

export interface GridContainer {
  id: string;
  name: string;
  cols: number;
  rows: number;
  items: GridItem[];
}

export type BackpackTier = 'scavenger' | 'hauler' | 'expedition';

export interface BackpackContainer extends GridContainer {
  tier: BackpackTier;
  ownerLabel: string; // Ready for future PvP player names!
  maxWeightKg: number;
  accentHex: string;
}

export interface DeployedBackpack {
  backpack: BackpackContainer;
  // World coordinates when dropped on desert sand
  x: number;
  y: number;
  z: number;
  yaw: number;
  // When dropped aboard the Crawler, rides smoothly with the moving platform!
  onCrawler: boolean;
  localX: number;
  localY: number;
  localZ: number;
  localYaw: number;
}

let nextGridItemSeq = 1;

export function createGridItem(kind: GridItemKind, quantity: number, x = 0, y = 0, rotated = false): GridItem {
  return {
    id: `item_${nextGridItemSeq++}`,
    kind,
    quantity: Math.max(1, Math.round(quantity)),
    x,
    y,
    rotated,
  };
}

export function getItemDims(item: Pick<GridItem, 'kind' | 'rotated'>): { w: number; h: number } {
  const spec = GRID_ITEM_SPECS[item.kind];
  return item.rotated ? { w: spec.h, h: spec.w } : { w: spec.w, h: spec.h };
}

export function getItemWeight(item: GridItem): number {
  const spec = GRID_ITEM_SPECS[item.kind];
  return Number((spec.weightPerUnit * item.quantity).toFixed(1));
}

export function getContainerWeight(container: GridContainer): number {
  let total = 0;
  for (const item of container.items) {
    total += GRID_ITEM_SPECS[item.kind].weightPerUnit * item.quantity;
  }
  return Number(total.toFixed(1));
}

export function getUsedCellsCount(container: GridContainer): number {
  let used = 0;
  for (const item of container.items) {
    const { w, h } = getItemDims(item);
    used += w * h;
  }
  return used;
}

export function canPlaceGridItem(
  container: GridContainer,
  kind: GridItemKind,
  x: number,
  y: number,
  rotated: boolean,
  ignoreItemId?: string,
): boolean {
  const { w, h } = getItemDims({ kind, rotated });
  if (x < 0 || y < 0 || x + w > container.cols || y + h > container.rows) {
    return false;
  }
  for (const other of container.items) {
    if (other.id === ignoreItemId) continue;
    const od = getItemDims(other);
    const overlap = x < other.x + od.w && x + w > other.x && y < other.y + od.h && y + h > other.y;
    if (overlap) return false;
  }
  return true;
}

/**
 * Finds the first open (x, y, rotated) slot in a 2D Tarkov grid where an item fits.
 * Tries default orientation first, then rotated 90 degrees if non-square.
 */
export function findFirstFitSlot(
  container: GridContainer,
  kind: GridItemKind,
  ignoreItemId?: string,
): { x: number; y: number; rotated: boolean } | null {
  const spec = GRID_ITEM_SPECS[kind];
  const orientations = spec.w === spec.h ? [false] : [false, true];

  for (const rotated of orientations) {
    for (let y = 0; y < container.rows; y++) {
      for (let x = 0; x < container.cols; x++) {
        if (canPlaceGridItem(container, kind, x, y, rotated, ignoreItemId)) {
          return { x, y, rotated };
        }
      }
    }
  }
  return null;
}

/**
 * Stacks into existing stacks of the same kind first, then places remaining quantity into open grid slots.
 * Returns true if all quantity fit, or false if container ran out of room.
 */
export function autoAddItemToContainer(container: GridContainer, kind: GridItemKind, quantity: number): boolean {
  const spec = GRID_ITEM_SPECS[kind];
  let remaining = Math.max(1, Math.round(quantity));

  // 1. Top up existing partial stacks
  for (const item of container.items) {
    if (item.kind !== kind || item.quantity >= spec.maxStack) continue;
    const add = Math.min(remaining, spec.maxStack - item.quantity);
    item.quantity += add;
    remaining -= add;
    if (remaining <= 0) return true;
  }

  // 2. Allocate new grid items while slots exist
  while (remaining > 0) {
    const slot = findFirstFitSlot(container, kind);
    if (!slot) return false;
    const chunk = Math.min(remaining, spec.maxStack);
    container.items.push(createGridItem(kind, chunk, slot.x, slot.y, slot.rotated));
    remaining -= chunk;
  }
  return true;
}

/**
 * Moves a specific item from source container to a target container at an explicit (x, y, rotated) position
 * (or merges into an overlapping stack of identical kind!).
 */
export function moveItemToPosition(
  src: GridContainer,
  dst: GridContainer,
  itemId: string,
  targetX: number,
  targetY: number,
  rotated: boolean,
): { ok: boolean; message: string } {
  const idx = src.items.findIndex((i) => i.id === itemId);
  if (idx === -1) return { ok: false, message: 'Item not found.' };
  const item = src.items[idx];
  const spec = GRID_ITEM_SPECS[item.kind];

  // Check if dropping directly onto an identical stack in dst to merge
  const dims = getItemDims({ kind: item.kind, rotated });
  const overlapping = dst.items.filter((other) => {
    if (other.id === item.id) return false;
    const od = getItemDims(other);
    return targetX < other.x + od.w && targetX + dims.w > other.x && targetY < other.y + od.h && targetY + dims.h > other.y;
  });

  if (overlapping.length === 1 && overlapping[0].kind === item.kind && overlapping[0].quantity < spec.maxStack) {
    const targetStack = overlapping[0];
    const space = spec.maxStack - targetStack.quantity;
    const moved = Math.min(space, item.quantity);
    targetStack.quantity += moved;
    item.quantity -= moved;
    if (item.quantity <= 0) {
      src.items.splice(idx, 1);
    }
    return { ok: true, message: `Stacked ${spec.shortName}.` };
  }

  const ignoreId = src.id === dst.id ? item.id : undefined;
  if (!canPlaceGridItem(dst, item.kind, targetX, targetY, rotated, ignoreId)) {
    return { ok: false, message: 'Item does not fit there — press [R] to rotate or clear space.' };
  }

  if (src.id === dst.id) {
    item.x = targetX;
    item.y = targetY;
    item.rotated = rotated;
  } else {
    src.items.splice(idx, 1);
    dst.items.push({
      ...item,
      x: targetX,
      y: targetY,
      rotated,
    });
  }
  return { ok: true, message: `Placed ${spec.name}.` };
}

/**
 * Tarkov Shift-Click / Quick-Transfer: automatically stacks or rotates & fits an item into destination container.
 */
export function quickTransferItem(
  src: GridContainer,
  dst: GridContainer,
  itemId: string,
): { ok: boolean; message: string } {
  const idx = src.items.findIndex((i) => i.id === itemId);
  if (idx === -1) return { ok: false, message: 'Item not found.' };
  const item = src.items[idx];
  const spec = GRID_ITEM_SPECS[item.kind];

  // 1. Try stacking into existing stacks in dst
  for (const other of dst.items) {
    if (other.kind !== item.kind || other.quantity >= spec.maxStack) continue;
    const moveAmt = Math.min(item.quantity, spec.maxStack - other.quantity);
    other.quantity += moveAmt;
    item.quantity -= moveAmt;
    if (item.quantity <= 0) {
      src.items.splice(idx, 1);
      return { ok: true, message: `Packed ${spec.name}.` };
    }
  }

  // 2. Find first open slot (auto-rotates if needed)
  const slot = findFirstFitSlot(dst, item.kind);
  if (!slot) {
    return { ok: false, message: `${dst.name} is full! Rotate or clear grid space.` };
  }

  src.items.splice(idx, 1);
  dst.items.push({
    ...item,
    x: slot.x,
    y: slot.y,
    rotated: slot.rotated,
  });
  return { ok: true, message: `Packed ${spec.name} into ${dst.name}.` };
}

let nextPackSeq = 1;

export function createBackpack(tier: BackpackTier, ownerLabel: string): BackpackContainer {
  const specs: Record<
    BackpackTier,
    { name: string; cols: number; rows: number; maxWeightKg: number; accentHex: string }
  > = {
    scavenger: {
      name: 'Scavenger Field Pack',
      cols: 5,
      rows: 4,
      maxWeightKg: 28,
      accentHex: '#d49b54',
    },
    hauler: {
      name: 'Dune Hauler Rucksack',
      cols: 6,
      rows: 5,
      maxWeightKg: 42,
      accentHex: '#38e2b5',
    },
    expedition: {
      name: 'Expedition Rig Pack',
      cols: 7,
      rows: 6,
      maxWeightKg: 60,
      accentHex: '#ffd75e',
    },
  };
  const s = specs[tier];
  return {
    id: `pack_${nextPackSeq++}`,
    tier,
    name: s.name,
    ownerLabel,
    cols: s.cols,
    rows: s.rows,
    maxWeightKg: s.maxWeightKg,
    accentHex: s.accentHex,
    items: [],
  };
}
