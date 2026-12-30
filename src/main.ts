import * as THREE from 'three';
import './style.css';
import { SoundEngine } from './audio/soundEngine';
import { CombatAISystem } from './engine/combatAI';
import { InteractTarget, PlayerController } from './engine/playerController';
import { GameSimulation } from './game/simulation';
import { ArmorId, ControlMode, ModuleType, POI, QuestId, WEAPON_ORDER, WeaponId } from './game/types';
import { GameHUD } from './ui/hud';
import { createCrawlerVisuals } from './world/crawlerVisuals';
import { createDesertWorld } from './world/desertWorld';
import { createEntitiesVisuals } from './world/entitiesVisuals';
import { createProceduralTextures } from './world/textures';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.15, 1100);
scene.add(camera);

const textures = createProceduralTextures();
const sound = new SoundEngine();

let sim = new GameSimulation();
let desertWorld = createDesertWorld(scene, textures, sim.pois);
let crawlerVisuals = createCrawlerVisuals(scene, textures);
let entitiesVisuals = createEntitiesVisuals(scene, textures);
let combatAI = new CombatAISystem(sim);
const player = new PlayerController(camera);
player.resetOnDeck(sim);

let mode: ControlMode = 'title';
let activeOutpost: POI | null = null;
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
  if (document.pointerLockElement) {
    document.exitPointerLock?.();
  }
}

function resetWholeGame(): void {
  scene.clear();
  scene.add(camera);

  sim = new GameSimulation();
  desertWorld = createDesertWorld(scene, textures, sim.pois);
  crawlerVisuals = createCrawlerVisuals(scene, textures);
  entitiesVisuals = createEntitiesVisuals(scene, textures);
  combatAI = new CombatAISystem(sim);
  player.resetOnDeck(sim);
  activeOutpost = null;
  buildCol = 1;
  buildRow = 0;
  buildType = 'cannon';
  buildRotation = 0;
  gameOverReason = null;
  mode = 'foot';
  requestLock();
  sim.pushNotification(
    'Walk onto any open deck plot [E] or press [B] to construct Cannons, Walls, Houses, Armories, or Smithies!',
    'info',
    7.5,
  );
}

const hud = new GameHUD(uiRoot, {
  onStartGame() {
    sound.unlock();
    mode = 'foot';
    player.resetOnDeck(sim);
    requestLock();
    sim.pushNotification(
      'Welcome aboard! Walk onto an empty deck plot [E] or press [B] to build a Cannon, Bulwark Wall, House, Armory, or Smithy.',
      'info',
      7.5,
    );
  },
  onRestartGame() {
    resetWholeGame();
  },
  onCloseModal() {
    mode = 'foot';
    activeOutpost = null;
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
  if (e.button !== 0) return;
  if (!player.pointerLocked) return;
  player.firing = true;
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) player.firing = false;
});

window.addEventListener('keydown', (e) => {
  player.keys.add(e.code);

  if (mode === 'title' || mode === 'gameover') return;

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
    if (mode === 'build' || mode === 'armory' || mode === 'smithy' || mode === 'trade' || mode === 'ledger') {
      mode = 'foot';
      activeOutpost = null;
      requestLock();
    } else if (mode === 'helm' || mode === 'cannon') {
      mode = 'foot';
      player.mountedCannonId = null;
    } else if (mode === 'paused') {
      mode = 'foot';
      requestLock();
    } else if (mode === 'foot') {
      mode = 'paused';
      exitLock();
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
    } else if (e.code === 'KeyE') {
      mode = 'foot';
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

  if (e.code === 'KeyE') {
    handleInteract();
  } else if (e.code === 'KeyQ') {
    const res = sim.drinkWater();
    sound.playUI(res.ok ? 'loot' : 'warn');
  } else if (e.code === 'KeyX') {
    const res = sim.useMedkit();
    sound.playUI(res.ok ? 'loot' : 'warn');
  } else if (e.code === 'KeyF') {
    if (!sim.player.onCrawler && sim.player.distanceFromCrawler > 18) {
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

function handleInteract(): void {
  const target = currentInteractTarget;
  if (!target) return;

  if (target.kind === 'helm') {
    mode = 'helm';
    player.yaw = sim.crawler.yaw;
    player.pitch = -0.08;
    sound.playUI('loot');
  } else if (target.kind === 'plot') {
    // Directly open Deck Plot Architect centered on the exact plot the player is standing on!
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
    const res = sim.harvestNode(target.nodeId);
    sound.playUI(res.ok ? 'loot' : 'warn');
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
};

let lastTime = performance.now();
let hudAccum = 0;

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
    mode === 'smithy';

  let delta = { crawlerDx: 0, crawlerDy: 0, crawlerDz: 0, crawlerDyaw: 0, gameOverReason: null as string | null };

  if (isSimRunning) {
    const sprintHeld =
      mode === 'foot' &&
      (player.keys.has('ShiftLeft') || player.keys.has('ShiftRight')) &&
      (player.keys.has('KeyW') || player.keys.has('KeyA') || player.keys.has('KeyS') || player.keys.has('KeyD')) &&
      sim.player.stamina > 3;

    delta = sim.step(dt, player.pos.x, player.pos.z, sprintHeld);
    if (delta.gameOverReason) {
      gameOverReason = delta.gameOverReason;
      mode = 'gameover';
      exitLock();
    }
  }

  player.update(dt, sim, crawlerVisuals, mode, delta, combatAI.enemies);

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
  entitiesVisuals.syncEnemies(combatAI.enemies, dt);
  entitiesVisuals.updateFX(dt);
  desertWorld.update(dt, camera.position, sim.weather, sim.timeOfDay);

  if (isSimRunning) {
    sound.updateAmbience(
      sim.crawler.throttle,
      sim.crawler.fuel > 0.1,
      sim.player.distanceFromCrawler,
      sim.weather.intensity,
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
