import * as THREE from 'three';
import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { CombatAISystem } from './engine/combatAI';
import { InteractTarget, PlayerController } from './engine/playerController';
import { GridContainer, moveItemToPosition, quickTransferItem } from './game/inventory';
import { GameSimulation } from './game/simulation';
import { ArmorId, ControlMode, FuelMode, ModuleType, POI, QuestId, WEAPON_ORDER, WeaponId } from './game/types';
import { GameHUD, HeldInventoryItem } from './ui/hud';
import { GameAssets, loadDesertHDRI, loadGameAssets } from './world/assetLoader';
import { createCrawlerVisuals } from './world/crawlerVisuals';
import { createDesertWorld } from './world/desertWorld';
import { createEntitiesVisuals } from './world/entitiesVisuals';
import { createProceduralTextures } from './world/textures';
import { createVfxSystem } from './world/vfxSystem';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.15, 4200);
scene.add(camera);

const textures = createProceduralTextures();
const sound = new SoundEngine();

async function bootstrap(): Promise<void> {
  const [assets, desertEnvMap]: [GameAssets, THREE.Texture] = await Promise.all([
    loadGameAssets(),
    loadDesertHDRI(renderer, scene),
  ]);

  let sim = new GameSimulation();
  let vfx = createVfxSystem(scene, assets.vfx);
  let desertWorld = createDesertWorld(scene, textures, sim.pois, assets);
  let crawlerVisuals = createCrawlerVisuals(scene, textures, assets, vfx);
  let entitiesVisuals = createEntitiesVisuals(scene, textures, assets, vfx);
  let combatAI = new CombatAISystem(sim);
  const player = new PlayerController(camera, assets);
  player.resetOnDeck(sim);

let mode: ControlMode = 'title';
let activeOutpost: POI | null = null;
let activeLootNodeId: string | null = null;
let activeBackpackId: string | null = null;
let cargoLockerOpen = false;
let heldItem: HeldInventoryItem | null = null;
let buildCol = 1;
let buildRow = 0;
let buildType: ModuleType = 'cannon';
let buildRotation = 0;
let gameOverReason: string | null = null;
let currentInteractTarget: InteractTarget | null = null;

function requestLock(): void {
  sound.unlock();
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.();
  }
}

function exitLock(): void {
  player.haltMovement();
  if (document.pointerLockElement) {
    document.exitPointerLock?.();
  }
}

function closeInventoryContext(): void {
  activeLootNodeId = null;
  activeBackpackId = null;
  cargoLockerOpen = false;
  heldItem = null;
}

function resolveContainerById(containerId: string): GridContainer | null {
  if (containerId === sim.pockets.id) return sim.pockets;
  if (sim.wornBackpack && containerId === sim.wornBackpack.id) return sim.wornBackpack;
  const dp = sim.getDeployedBackpackById(containerId);
  if (dp) return dp.backpack;
  for (const c of sim.nodeContainers.values()) {
    if (c.id === containerId) return c;
  }
  return null;
}

function pickQuickTransferDestination(srcId: string): GridContainer | null {
  const nearbyPack =
    (activeBackpackId ? sim.getDeployedBackpackById(activeBackpackId) : null) ??
    sim.getNearbyDeployedBackpack(player.pos.x, player.pos.z, 7.0);
  const secondaryPack = nearbyPack
    ? sim.deployedBackpacks.find(
        (d) =>
          d.backpack.id !== nearbyPack.backpack.id &&
          Math.hypot(player.pos.x - d.x, player.pos.z - d.z) < 7.0,
      ) ?? null
    : null;

  // From a World Loot Cache -> prefer nearby Deployed Backpack, fallback to Belt Pockets
  if (srcId.startsWith('cache_')) {
    return nearbyPack ? nearbyPack.backpack : sim.pockets;
  }
  // From Belt Pockets -> transfer into nearby Deployed Backpack
  if (srcId === sim.pockets.id) {
    return nearbyPack ? nearbyPack.backpack : null;
  }
  // From a Deployed Backpack -> transfer into second Deployed Backpack (if looting another pack!) or Belt Pockets
  if (nearbyPack && srcId === nearbyPack.backpack.id) {
    return secondaryPack ? secondaryPack.backpack : sim.pockets;
  }
  if (secondaryPack && srcId === secondaryPack.backpack.id) {
    return nearbyPack ? nearbyPack.backpack : sim.pockets;
  }
  return sim.pockets;
}

function resetWholeGame(): void {
  scene.clear();
  scene.add(camera);
  scene.environment = desertEnvMap;

  sim = new GameSimulation();
  vfx = createVfxSystem(scene, assets.vfx);
  desertWorld = createDesertWorld(scene, textures, sim.pois, assets);
  crawlerVisuals = createCrawlerVisuals(scene, textures, assets, vfx);
  entitiesVisuals = createEntitiesVisuals(scene, textures, assets, vfx);
  combatAI = new CombatAISystem(sim);
  player.resetOnDeck(sim);
  activeOutpost = null;
  closeInventoryContext();
  buildCol = 1;
  buildRow = 0;
  buildType = 'cannon';
  buildRotation = 0;
  gameOverReason = null;
  mode = 'foot';
  requestLock();
  sim.pushNotification(
    'Welcome aboard your colossal deck! Explore the 7.2 km desert toward Ironspire Free City, Rustgate, or the Stranded Salt Caravan—watch Fuel, Food [C] & Water [Q]!',
    'info',
    8.5,
  );
}

const hud = new GameHUD(uiRoot, {
  onStartGame() {
    sound.unlock();
    mode = 'foot';
    player.resetOnDeck(sim);
    requestLock();
    sim.pushNotification(
      'Walk the deck streets, build Solar Panels [B] for free CREEP speed, or steer across the 7.2 km desert toward Ironspire Free City & the Stranded Salt Caravan!',
      'info',
      8.5,
    );
  },
  onRestartGame() {
    resetWholeGame();
  },
  onCloseModal() {
    mode = 'foot';
    activeOutpost = null;
    closeInventoryContext();
    requestLock();
  },
  onRequestPointerLock() {
    requestLock();
  },
  onSelectBuildSlot(col, row) {
    buildCol = col;
    buildRow = row;
  },
  onSelectBuildModule(type) {
    buildType = type;
  },
  onRotateBuildModule() {
    buildRotation = (buildRotation + 1) % 4;
  },
  onBuildModule() {
    const res = sim.placeModule(buildType, buildCol, buildRow, buildRotation);
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onDismantleModule() {
    const res = sim.dismantleModule(buildCol, buildRow);
    sound.playUI(res.ok ? 'loot' : 'warn');
  },
  onRepairAllModules() {
    const res = sim.repairAllModules();
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onCraftWeapon(id: WeaponId) {
    const res = sim.craftWeapon(id);
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onCraftAmmo() {
    const res = sim.craftAmmoBatch();
    sound.playUI(res.ok ? 'loot' : 'warn');
  },
  onCraftArmor(id: ArmorId) {
    const res = sim.craftArmor(id);
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onForgeHullPlating() {
    const res = sim.forgeHullPlating();
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onDeployBackpack() {
    const res = sim.deployWornBackpack(player.pos.x, player.pos.y, player.pos.z, player.yaw);
    if (res.ok) {
      const latest = sim.deployedBackpacks[sim.deployedBackpacks.length - 1];
      if (latest && !activeBackpackId) {
        activeBackpackId = latest.backpack.id;
      }
      sound.playUI('build');
    } else {
      sound.playUI('warn');
    }
  },
  onEquipBackpack(packId: string) {
    heldItem = null;
    const res = sim.equipDeployedBackpack(packId);
    if (res.ok) {
      if (activeBackpackId === packId && !sim.getDeployedBackpackById(packId)) {
        activeBackpackId = null;
      }
      sound.playUI('loot');
    } else {
      sound.playUI('warn');
    }
  },
  onOffloadToCrawler(containerId: string) {
    heldItem = null;
    const container = resolveContainerById(containerId);
    if (!container) return;
    const res = sim.offloadContainerToCrawler(container);
    sound.playUI(res.ok ? 'coin' : 'warn');
  },
  onGridItemClick(containerId: string, itemId: string, shiftKey: boolean) {
    const src = resolveContainerById(containerId);
    if (!src) return;

    if (shiftKey) {
      heldItem = null;
      const dst = pickQuickTransferDestination(containerId);
      if (!dst || dst.id === src.id) {
        sim.pushNotification('Deploy your backpack [G] onto the ground first to pack large items!', 'warn', 4.0);
        sound.playUI('warn');
        return;
      }
      const res = quickTransferItem(src, dst, itemId);
      if (res.ok) {
        if (activeLootNodeId) sim.syncHarvestNodeAfterLoot(activeLootNodeId);
        sound.playUI('loot');
      } else {
        sim.pushNotification(res.message, 'warn', 3.5);
        sound.playUI('warn');
      }
      return;
    }

    // Clicking an item while already holding one: cancel if same item, or attempt merge/stack on its tile!
    if (heldItem) {
      if (heldItem.itemId === itemId) {
        heldItem = null;
        return;
      }
      const targetItem = src.items.find((i) => i.id === itemId);
      const heldSrc = resolveContainerById(heldItem.sourceContainerId);
      if (targetItem && heldSrc) {
        const res = moveItemToPosition(heldSrc, src, heldItem.itemId, targetItem.x, targetItem.y, heldItem.rotated);
        if (res.ok) {
          heldItem = null;
          if (activeLootNodeId) sim.syncHarvestNodeAfterLoot(activeLootNodeId);
          sound.playUI('loot');
          return;
        }
      }
    }

    const clicked = src.items.find((i) => i.id === itemId);
    if (!clicked) return;
    heldItem = {
      sourceContainerId: containerId,
      itemId,
      rotated: clicked.rotated,
    };
    sound.playUI('hit');
  },
  onGridCellClick(containerId: string, x: number, y: number) {
    if (!heldItem) return;
    const src = resolveContainerById(heldItem.sourceContainerId);
    const dst = resolveContainerById(containerId);
    if (!src || !dst) {
      heldItem = null;
      return;
    }
    const res = moveItemToPosition(src, dst, heldItem.itemId, x, y, heldItem.rotated);
    if (res.ok) {
      heldItem = null;
      if (activeLootNodeId) sim.syncHarvestNodeAfterLoot(activeLootNodeId);
      sound.playUI('loot');
    } else {
      sim.pushNotification(res.message, 'warn', 3.0);
      sound.playUI('warn');
    }
  },
  onRotateHeldItem() {
    if (!heldItem) return;
    heldItem = { ...heldItem, rotated: !heldItem.rotated };
    sound.playUI('hit');
  },
  onCancelHeldItem() {
    heldItem = null;
  },
  onUseGridItem(containerId: string, itemId: string) {
    const container = resolveContainerById(containerId);
    if (!container) return;
    const res = sim.useGridItem(container, itemId);
    if (res.ok) {
      if (heldItem?.itemId === itemId) heldItem = null;
      if (activeLootNodeId) sim.syncHarvestNodeAfterLoot(activeLootNodeId);
      sound.playUI('loot');
    } else {
      sim.pushNotification(res.message, 'warn', 3.0);
      sound.playUI('warn');
    }
  },
  onSetFuelMode(fuelMode: FuelMode) {
    const res = sim.setFuelMode(fuelMode);
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onUnlockBiofuel() {
    const res = sim.unlockBiofuelAdapter();
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onUnlockFusion() {
    const res = sim.unlockFusionAdapter();
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onCraftGasoline() {
    const res = sim.craftGasoline();
    sound.playUI(res.ok ? 'loot' : 'warn');
  },
  onCraftBiofuel() {
    const res = sim.craftBiofuel();
    sound.playUI(res.ok ? 'loot' : 'warn');
  },
  onLoadFusionRelic() {
    const res = sim.loadFusionRelic();
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onUpgradeChassis() {
    const res = sim.upgradeChassis();
    sound.playUI(res.ok ? 'build' : 'warn');
  },
  onBuyItem(itemId) {
    const res = sim.buyTradeItem(itemId);
    sound.playUI(res.ok ? 'coin' : 'warn');
  },
  onSellItem(itemId) {
    const res = sim.sellTradeItem(itemId);
    sound.playUI(res.ok ? 'coin' : 'warn');
  },
  onClaimQuest(id: QuestId) {
    const res = sim.claimQuest(id);
    sound.playUI(res.ok ? 'coin' : 'warn');
  },
  onToggleMute() {
    sound.toggleMute();
  },
});

player.onFootstep = (onMetal) => {
  sound.playFootstep(onMetal);
};

document.addEventListener('pointerlockchange', () => {
  player.pointerLocked = document.pointerLockElement === canvas;
  if (!player.pointerLocked) {
    player.haltMovement();
  }
});

canvas.addEventListener('click', () => {
  if (mode === 'foot' || mode === 'helm' || mode === 'cannon') {
    if (!player.pointerLocked) {
      requestLock();
    }
  }
});

window.addEventListener('mousemove', (e) => {
  player.handleMouseMove(e.movementX, e.movementY, mode);
});

window.addEventListener('mousedown', (e) => {
  if (e.button === 2 && mode === 'inventory' && heldItem) {
    heldItem = null;
    return;
  }
  if (e.button !== 0) return;
  if (!player.pointerLocked) return;
  player.firing = true;
});

window.addEventListener('contextmenu', (e) => {
  if (mode === 'inventory') e.preventDefault();
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) player.firing = false;
});

window.addEventListener('keydown', (e) => {
  if (mode === 'title' || mode === 'gameover') return;
  if (e.repeat) return;

  if (mode === 'foot' || mode === 'helm') {
    player.keys.add(e.code);
  }

  if (e.code === 'Tab') {
    e.preventDefault();
    if (mode === 'ledger') {
      mode = 'foot';
      requestLock();
    } else if (mode === 'foot' || mode === 'helm') {
      mode = 'ledger';
      exitLock();
    }
    return;
  }

  if (e.code === 'Escape') {
    if (
      mode === 'build' ||
      mode === 'armory' ||
      mode === 'smithy' ||
      mode === 'inventory' ||
      mode === 'trade' ||
      mode === 'ledger'
    ) {
      mode = 'foot';
      activeOutpost = null;
      closeInventoryContext();
      requestLock();
    } else if (mode === 'helm' || mode === 'cannon') {
      mode = 'foot';
      player.mountedCannonId = null;
      player.haltMovement();
    } else if (mode === 'paused') {
      mode = 'foot';
      requestLock();
    } else if (mode === 'foot') {
      mode = 'paused';
      exitLock();
    }
    return;
  }

  // Tarkov Inventory & Item Rotation Hotkeys
  if (e.code === 'KeyI') {
    if (mode === 'inventory') {
      mode = 'foot';
      closeInventoryContext();
      requestLock();
    } else if (mode === 'foot' || mode === 'helm') {
      mode = 'inventory';
      exitLock();
    }
    return;
  }

  if (mode === 'inventory') {
    if (e.code === 'KeyR' && heldItem) {
      heldItem = { ...heldItem, rotated: !heldItem.rotated };
      sound.playUI('hit');
    } else if (e.code === 'KeyG') {
      const res = sim.deployWornBackpack(player.pos.x, player.pos.y, player.pos.z, player.yaw);
      if (res.ok) {
        const latest = sim.deployedBackpacks[sim.deployedBackpacks.length - 1];
        if (latest && !activeBackpackId) activeBackpackId = latest.backpack.id;
        sound.playUI('build');
      } else {
        sound.playUI('warn');
      }
    }
    return;
  }

  if (e.code === 'KeyB') {
    if (mode === 'build') {
      mode = 'foot';
      requestLock();
    } else if (mode === 'foot' || mode === 'helm') {
      if (!sim.player.onCrawler) {
        sim.pushNotification('Board your Crawler deck to build on plots [B].', 'warn');
        sound.playUI('warn');
      } else {
        mode = 'build';
        exitLock();
        const local = sim.worldToLocal(player.pos.x, player.pos.y, player.pos.z);
        const standingPlot = sim.getTileAtLocal(local.lx, local.lz);
        if (standingPlot) {
          buildCol = standingPlot.col;
          buildRow = standingPlot.row;
        } else {
          buildCol = Math.min(buildCol, sim.crawler.cols - 1);
          buildRow = Math.min(buildRow, sim.crawler.rows - 1);
        }
      }
    }
    return;
  }

  if (mode === 'helm') {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      sim.adjustThrottle(1);
      sound.playUI('loot');
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      sim.adjustThrottle(-1);
      sound.playUI('loot');
    } else if (e.code === 'KeyV') {
      const res = sim.cycleFuelMode();
      sound.playUI(res.ok ? 'build' : 'warn');
    } else if (e.code === 'KeyE') {
      mode = 'foot';
      player.haltMovement();
      sim.pushNotification(
        sim.crawler.throttle !== 0
          ? 'Left Helm — Crawler continues rolling on set heading!'
          : 'Stepped off Helm.',
        'info',
        3.5,
      );
    } else if (e.code === 'KeyH') {
      sound.playHorn();
    }
    return;
  }

  if (mode === 'cannon') {
    if (e.code === 'KeyE') {
      mode = 'foot';
      player.mountedCannonId = null;
      player.haltMovement();
    }
    return;
  }

  if (mode !== 'foot') return;

  // Quick weapon hot-swap keys 1..4
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
    const idx = Number(e.code.slice(-1)) - 1;
    const weaponId = WEAPON_ORDER[idx];
    if (weaponId && sim.player.unlockedWeapons.includes(weaponId)) {
      sim.equipWeapon(weaponId);
      sound.playUI('loot');
    }
    return;
  }

  if (e.code === 'KeyG') {
    const res = sim.deployWornBackpack(player.pos.x, player.pos.y, player.pos.z, player.yaw);
    sound.playUI(res.ok ? 'build' : 'warn');
  } else if (e.code === 'KeyE') {
    handleInteract();
  } else if (e.code === 'KeyQ') {
    const res = sim.drinkWater();
    sound.playUI(res.ok ? 'loot' : 'warn');
  } else if (e.code === 'KeyC') {
    const res = sim.eatFood();
    sound.playUI(res.ok ? 'loot' : 'warn');
  } else if (e.code === 'KeyV') {
    const res = sim.cycleFuelMode();
    sound.playUI(res.ok ? 'build' : 'warn');
  } else if (e.code === 'KeyX') {
    const res = sim.useMedkit();
    sound.playUI(res.ok ? 'loot' : 'warn');
  } else if (e.code === 'KeyF') {
    if (currentInteractTarget?.kind === 'construct') {
      player.haltMovement();
      sim.activeBuildModuleId = currentInteractTarget.module.id;
      sound.playConstructTick();
      return;
    }
    const nearHullDist = Math.max(sim.crawler.cols, sim.crawler.rows) * 18 + 26;
    if (!sim.player.onCrawler && sim.player.distanceFromCrawler > nearHullDist) {
      sim.pushNotification('Get closer to your Crawler to weld hull plates.', 'warn');
    } else {
      const res = sim.repairHullWithScrap(12, 40);
      sound.playUI(res.ok ? 'build' : 'warn');
    }
  } else if (e.code === 'KeyR') {
    if (!player.isReloading() && sim.player.magAmmo < sim.player.magSize && sim.player.ammo > 0) {
      player.startReload();
      sound.playUI('loot');
    }
  } else if (e.code === 'KeyH') {
    sound.playHorn();
  } else if (e.code === 'KeyM') {
    sound.toggleMute();
  }
});

window.addEventListener('keyup', (e) => {
  player.keys.delete(e.code);
});

window.addEventListener('blur', () => {
  player.haltMovement();
});

function handleInteract(): void {
  const target = currentInteractTarget;
  if (!target) return;

  player.haltMovement();

  if (target.kind === 'backpack') {
    closeInventoryContext();
    activeBackpackId = target.packId;
    mode = 'inventory';
    exitLock();
    sound.playUI('loot');
  } else if (target.kind === 'cargo_locker') {
    closeInventoryContext();
    cargoLockerOpen = true;
    mode = 'inventory';
    exitLock();
    sound.playUI('loot');
  } else if (target.kind === 'helm') {
    mode = 'helm';
    player.yaw = sim.crawler.yaw;
    player.pitch = -0.08;
    sound.playUI('loot');
  } else if (target.kind === 'construct') {
    if (sim.activeBuildModuleId === target.module.id) {
      sim.activeBuildModuleId = null;
      sound.playUI('loot');
    } else {
      sim.activeBuildModuleId = target.module.id;
      sound.playConstructTick();
    }
  } else if (target.kind === 'plot') {
    buildCol = target.col;
    buildRow = target.row;
    mode = 'build';
    exitLock();
    sound.playUI('loot');
  } else if (target.kind === 'module') {
    if (target.module.type === 'cannon') {
      mode = 'cannon';
      player.mountedCannonId = target.module.id;
      player.cannonYaw = 0;
      player.cannonPitch = 0.04;
      sound.playUI('build');
    } else if (target.module.type === 'armory') {
      mode = 'armory';
      exitLock();
      sound.playUI('loot');
    } else if (target.module.type === 'smithy') {
      mode = 'smithy';
      exitLock();
      sound.playUI('loot');
    } else {
      const res = sim.interactWithModule(target.module);
      sound.playUI(res.ok ? 'loot' : 'warn');
    }
  } else if (target.kind === 'node') {
    // Open searchable Tarkov loot cache grid alongside any nearby deployed backpack!
    closeInventoryContext();
    activeLootNodeId = target.nodeId;
    sim.openHarvestNodeContainer(target.nodeId);
    mode = 'inventory';
    exitLock();
    sound.playUI('loot');
  } else if (target.kind === 'outpost') {
    activeOutpost = target.poi;
    mode = 'trade';
    exitLock();
    sound.playUI('coin');
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const combatCallbacks = {
  onRifleShot() {
    player.triggerShotRecoil();
    sound.playRifleShot();
  },
  onCannonShot() {
    sound.playCannonShot();
  },
  onExplosion() {
    sound.playExplosion();
  },
  onWallBlock() {
    sound.playUI('hit');
  },
  onHitMarker() {
    hud.triggerHitMarker();
    sound.playUI('hit');
  },
  onPlayerDamaged() {
    hud.triggerDamageFlash();
    sound.playUI('warn');
  },
  onPOICleared() {
    sound.playVictoryFanfare();
  },
};

let lastTime = performance.now();
let hudAccum = 0;
let constructFxTimer = 0;

function tick(now: number): void {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const isSimRunning =
    mode === 'foot' ||
    mode === 'helm' ||
    mode === 'cannon' ||
    mode === 'build' ||
    mode === 'armory' ||
    mode === 'smithy' ||
    mode === 'inventory';

  let delta = { crawlerDx: 0, crawlerDy: 0, crawlerDz: 0, crawlerDyaw: 0, gameOverReason: null as string | null };

  if (isSimRunning) {
    const wantsSprint =
      mode === 'foot' &&
      (player.keys.has('ShiftLeft') || player.keys.has('ShiftRight')) &&
      (player.keys.has('KeyW') ||
        player.keys.has('KeyA') ||
        player.keys.has('KeyS') ||
        player.keys.has('KeyD') ||
        player.keys.has('ArrowUp') ||
        player.keys.has('ArrowDown') ||
        player.keys.has('ArrowLeft') ||
        player.keys.has('ArrowRight'));

    delta = sim.step(dt, player.pos.x, player.pos.z, wantsSprint, player.pos.y);
    if (delta.gameOverReason) {
      gameOverReason = delta.gameOverReason;
      mode = 'gameover';
      exitLock();
    }
  }

  player.update(dt, sim, crawlerVisuals, mode, delta, combatAI.enemies);

  // Active Timed Building Construction (~60s welding/riveting on deck scaffolds!)
  if (sim.activeBuildModuleId) {
    const buildMod = sim.crawler.modules.find((m) => m.id === sim.activeBuildModuleId);
    if (!buildMod || mode !== 'foot' || !sim.player.onCrawler) {
      sim.activeBuildModuleId = null;
    } else {
      const tile = sim.getTileLocalCenter(buildMod.col, buildMod.row);
      const tileW = sim.localToWorld(tile.lx, tile.ly, tile.lz);
      const dist = Math.hypot(player.pos.x - tileW.x, player.pos.z - tileW.z);
      if (dist > 18.5) {
        sim.activeBuildModuleId = null;
        sim.pushNotification('Moved away from scaffold — construction paused (progress saved).', 'info', 3.0);
      } else {
        const res = sim.advanceModuleConstruction(buildMod.id, dt);
        constructFxTimer += dt;
        if (constructFxTimer >= 0.65) {
          constructFxTimer = 0;
          sound.playConstructTick();
          const ang = Math.random() * Math.PI * 2;
          entitiesVisuals.spawnExplosion(
            tileW.x + Math.cos(ang) * 5.2,
            tileW.y + 1.5 + Math.random() * 5.5,
            tileW.z + Math.sin(ang) * 5.2,
            0.55,
            0xffc145,
          );
        }
        if (res.completed) {
          sound.playVictoryFanfare();
          entitiesVisuals.spawnExplosion(tileW.x, tileW.y + 4.5, tileW.z, 3.6, 0x38e2b5);
        }
      }
    }
  }

  if (player.firing && player.pointerLocked) {
    if (mode === 'foot' && !player.isReloading()) {
      const shot = combatAI.firePlayerRifle(camera, entitiesVisuals, combatCallbacks);
      if (!shot && sim.player.magAmmo === 0 && sim.player.ammo > 0) {
        player.startReload();
      }
    } else if (mode === 'cannon' && player.mountedCannonId) {
      combatAI.fireManualCannon(player.mountedCannonId, crawlerVisuals, entitiesVisuals, combatCallbacks);
    }
  }

  crawlerVisuals.sync(sim.crawler, dt, mode === 'build', buildCol, buildRow, buildType, buildRotation);
  if (isSimRunning) {
    combatAI.update(dt, player.pos, player.mountedCannonId, crawlerVisuals, entitiesVisuals, combatCallbacks);
  }
  entitiesVisuals.syncNodes(sim.nodes, dt);
  entitiesVisuals.syncBackpacks(sim.deployedBackpacks, dt);
  entitiesVisuals.syncEnemies(combatAI.enemies, dt);
  entitiesVisuals.updateFX(dt);
  desertWorld.update(dt, camera.position, sim.weather, sim.timeOfDay, {
    worldColliders: sim.worldColliders,
    crawler: sim.crawler,
  });

  if (isSimRunning) {
    sound.updateAmbience(
      sim.crawler.throttle,
      sim.hasActiveFuelPower(),
      sim.player.distanceFromCrawler,
      sim.weather.intensity,
      sim.player.sheltered,
    );
  }

  currentInteractTarget = mode === 'foot' ? player.findInteractTarget(sim, crawlerVisuals) : null;

  renderer.render(scene, camera);

  hudAccum += dt;
  const hudInterval = mode === 'foot' || mode === 'helm' || mode === 'cannon' ? 0.066 : 0.016;
  if (hudAccum >= hudInterval) {
    hudAccum = 0;
    hud.render({
      sim,
      mode,
      playerX: player.pos.x,
      playerZ: player.pos.z,
      playerYaw: player.yaw,
      pointerLocked: player.pointerLocked,
      interactTarget: currentInteractTarget,
      activeOutpost,
      activeLootNodeId,
      activeBackpackId,
      cargoLockerOpen,
      heldItem,
      enemies: combatAI.enemies,
      buildCol,
      buildRow,
      buildType,
      buildRotation,
      gameOverReason,
      muted: sound.muted,
      dt: hudInterval,
    });
  }
}

requestAnimationFrame(tick);
}

void bootstrap();
