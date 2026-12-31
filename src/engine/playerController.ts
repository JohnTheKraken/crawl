import * as THREE from 'three';
import {
  ENEMY_COLLISION_RADIUS,
  PLAYER_RADIUS,
  resolveCircleAABB2D,
  resolveCircleVsStaticCollider,
  resolveDeckCollisionsLocal,
} from '../game/collision';
import { GameSimulation } from '../game/simulation';
import { getTerrainHeight } from '../game/terrain';
import {
  BOW_APRON,
  ControlMode,
  DECK_HEIGHT,
  EnemyState,
  getDeckHalfLength,
  getDeckHalfWidth,
  isModuleComplete,
  MODULE_DEFS,
  PlacedModule,
  POI,
  RAMP_HALF_WIDTH,
  RAMP_LENGTH,
  WeaponId,
  WORLD_RADIUS,
} from '../game/types';
import { CrawlerVisuals } from '../world/crawlerVisuals';

export type InteractTarget =
  | { kind: 'backpack'; packId: string; label: string }
  | { kind: 'cargo_locker'; label: string }
  | { kind: 'helm'; label: string }
  | { kind: 'construct'; module: PlacedModule; label: string }
  | { kind: 'module'; module: PlacedModule; label: string }
  | { kind: 'plot'; col: number; row: number; label: string }
  | { kind: 'node'; nodeId: string; label: string }
  | { kind: 'outpost'; poi: POI; label: string };

export class PlayerController {
  pos = new THREE.Vector3(0, DECK_HEIGHT + 0.1, 5.2);
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = -0.05;
  grounded = true;
  eyeHeight = 1.75;

  mountedCannonId: string | null = null;
  cannonYaw = 0;
  cannonPitch = 0.04;

  keys = new Set<string>();
  pointerLocked = false;
  firing = false;

  weaponGroup = new THREE.Group();
  muzzleFlash: THREE.Mesh;
  private builtWeaponId: WeaponId | null = null;
  private recoil = 0;
  private flashTimer = 0;
  private bobClock = 0;
  private bobAmp = 0;
  private sprintBlend = 0;
  private stepTimer = 0;
  private reloadTimer = 0;

  onFootstep?: (onMetal: boolean) => void;

  constructor(private camera: THREE.PerspectiveCamera) {
    this.muzzleFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd266 }),
    );
    this.rebuildWeaponViewmodel('carbine');
    this.camera.add(this.weaponGroup);
  }

  private rebuildWeaponViewmodel(weaponId: WeaponId): void {
    while (this.weaponGroup.children.length > 0) {
      this.weaponGroup.remove(this.weaponGroup.children[0]);
    }
    this.builtWeaponId = weaponId;

    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.55, metalness: 0.78 });
    const alloy = new THREE.MeshStandardMaterial({ color: 0x8ea9ba, roughness: 0.35, metalness: 0.85 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc48f36, roughness: 0.4, metalness: 0.75 });
    const gripWood = new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.85 });

    if (weaponId === 'scattergun') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.38), gunMetal);
      body.position.set(0, 0, -0.08);
      this.weaponGroup.add(body);
      for (const bx of [-0.032, 0.032]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.42, 8), gunMetal);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0.03, -0.44);
        this.weaponGroup.add(barrel);
      }
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.2), gripWood);
      pump.position.set(0, -0.04, -0.36);
      this.weaponGroup.add(pump);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.24), gripWood);
      stock.position.set(0, -0.05, 0.18);
      this.weaponGroup.add(stock);
      (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(0xffa838);
      this.muzzleFlash.position.set(0, 0.03, -0.68);
    } else if (weaponId === 'rail_lance') {
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.52), alloy);
      receiver.position.set(0, 0, -0.14);
      this.weaponGroup.add(receiver);
      for (const rx of [-0.032, 0.032]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.64), gunMetal);
        rail.position.set(rx, 0.03, -0.64);
        this.weaponGroup.add(rail);
      }
      const coreGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.028, 0.56),
        new THREE.MeshBasicMaterial({ color: 0x4df0ff }),
      );
      coreGlow.position.set(0, 0.03, -0.58);
      this.weaponGroup.add(coreGlow);
      (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(0x4df0ff);
      this.muzzleFlash.position.set(0, 0.03, -0.98);
    } else if (weaponId === 'plasma_repeater') {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.5), gunMetal);
      chassis.position.set(0, 0, -0.14);
      this.weaponGroup.add(chassis);
      const cell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, 0.24, 10),
        new THREE.MeshBasicMaterial({ color: 0xff5a26 }),
      );
      cell.rotation.x = Math.PI / 2;
      cell.position.set(0, 0.03, -0.44);
      this.weaponGroup.add(cell);
      const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.34), brass);
      shroud.position.set(0, 0.075, -0.42);
      this.weaponGroup.add(shroud);
      (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(0xff5a26);
      this.muzzleFlash.position.set(0, 0.03, -0.68);
    } else {
      // Classic Scrap Carbine
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.44), gunMetal);
      receiver.position.set(0, 0, -0.1);
      this.weaponGroup.add(receiver);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.48, 8), gunMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.025, -0.5);
      this.weaponGroup.add(barrel);
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), brass);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, 0.025, -0.34);
      this.weaponGroup.add(coil);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.24), gripWood);
      stock.position.set(0, -0.04, 0.18);
      this.weaponGroup.add(stock);
      (this.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(0xffd266);
      this.muzzleFlash.position.set(0, 0.025, -0.78);
    }

    this.muzzleFlash.visible = false;
    this.weaponGroup.add(this.muzzleFlash);
    this.weaponGroup.position.set(0.28, -0.25, -0.38);
  }

  resetOnDeck(sim: GameSimulation): void {
    // Spawn on the broad 14m central steel avenue looking forward toward the Command Bridge & rolling dunes!
    const startWorld = sim.localToWorld(0, DECK_HEIGHT + 0.05, 16.0);
    this.pos.set(startWorld.x, startWorld.y, startWorld.z);
    this.vel.set(0, 0, 0);
    this.yaw = sim.crawler.yaw;
    this.pitch = -0.04;
    this.grounded = true;
    this.mountedCannonId = null;
    this.bobClock = 0;
    this.bobAmp = 0;
    this.sprintBlend = 0;
    sim.player.onCrawler = true;
    sim.player.isSprinting = false;
    sim.player.sprintExhausted = false;
    this.rebuildWeaponViewmodel(sim.player.equippedWeapon);
  }

  triggerShotRecoil(): void {
    this.recoil = 1.0;
    this.flashTimer = 0.06;
  }

  startReload(): void {
    this.reloadTimer = 1.15;
  }

  isReloading(): boolean {
    return this.reloadTimer > 0;
  }

  handleMouseMove(dx: number, dy: number, mode: ControlMode): void {
    if (!this.pointerLocked) return;
    const sens = 0.0022;
    if (mode === 'cannon') {
      this.cannonYaw -= dx * sens * 0.85;
      this.cannonPitch = Math.max(-0.24, Math.min(0.42, this.cannonPitch - dy * sens * 0.85));
    } else if (mode === 'foot' || mode === 'helm') {
      this.yaw -= dx * sens;
      this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - dy * sens));
    }
  }

  private getCrawlerSupportY(sim: GameSimulation, wx: number, wz: number): { onSurface: boolean; surfaceY: number } {
    const local = sim.worldToLocal(wx, this.pos.y, wz);
    const halfW = getDeckHalfWidth(sim.crawler.cols);
    const halfL = getDeckHalfLength(sim.crawler.rows);
    const bowApron = BOW_APRON;
    const rampLen = RAMP_LENGTH;

    const onMainDeck =
      Math.abs(local.lx) <= halfW + 0.45 &&
      local.lz >= -halfL - bowApron - 0.35 &&
      local.lz <= halfL + 0.35;

    if (onMainDeck) {
      const tiltOffset = -local.lz * Math.sin(sim.crawler.pitch) + local.lx * Math.sin(sim.crawler.roll);
      return { onSurface: true, surfaceY: sim.crawler.y + DECK_HEIGHT + tiltOffset };
    }

    if (Math.abs(local.lx) <= RAMP_HALF_WIDTH + 0.25 && local.lz > halfL && local.lz <= halfL + rampLen + 1.2) {
      const t = Math.max(0, Math.min(1, (local.lz - halfL) / rampLen));
      const terrainY = getTerrainHeight(wx, wz);
      const topY = sim.crawler.y + DECK_HEIGHT - halfL * Math.sin(sim.crawler.pitch);
      const rampY = topY * (1 - t) + terrainY * t;
      return { onSurface: true, surfaceY: rampY };
    }

    return { onSurface: false, surfaceY: -9999 };
  }

  /**
   * Resolves player against ALL solid deck buildings (preserving walk-in doorways),
   * the Helm console, and perimeter deck railings.
   */
  private resolveDeckCollisions(sim: GameSimulation, crawlerVisuals: CrawlerVisuals): void {
    const local = sim.worldToLocal(this.pos.x, this.pos.y, this.pos.z);
    const res = resolveDeckCollisionsLocal(
      local.lx,
      local.ly,
      local.lz,
      PLAYER_RADIUS,
      sim.crawler.cols,
      sim.crawler.rows,
      sim.crawler.modules,
      crawlerVisuals.helmLocalPos.z,
    );
    if (res.hit) {
      const world = sim.localToWorld(res.lx, local.ly, res.lz);
      this.pos.x = world.x;
      this.pos.z = world.z;
    }
  }

  /**
   * Resolves player against all static desert world obstacles (mesas, rocks, pylons, wrecks,
   * outpost bunkers, trade kiosks, palm trunks, raider camp walls) and solid enemy bodies.
   */
  private resolveWorldAndEnemyCollisions(sim: GameSimulation, enemies: EnemyState[]): void {
    // 1. Static desert world obstacles
    for (const col of sim.worldColliders) {
      const res = resolveCircleVsStaticCollider(
        this.pos.x,
        this.pos.y,
        this.pos.z,
        PLAYER_RADIUS,
        this.eyeHeight,
        col,
      );
      if (res.hit) {
        this.pos.x = res.x;
        this.pos.z = res.z;
      }
    }

    // 2. Live enemies (solid body separation so you never pass through Raiders, Stalkers, Skiffs, or Wurms!)
    for (const e of enemies) {
      if (e.state === 'dead') continue;
      // Skip if player is high up on the Crawler deck above a ground enemy
      if (Math.abs(this.pos.y - e.y) > 3.2) continue;

      const enemyR = ENEMY_COLLISION_RADIUS[e.kind];
      const minDist = PLAYER_RADIUS + enemyR;
      const dx = this.pos.x - e.x;
      const dz = this.pos.z - e.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 1e-4 ? dx / dist : 1;
        const nz = dist > 1e-4 ? dz / dist : 0;
        const overlap = minDist - dist;
        // Heavy vehicles/wurms push player fully; lighter raiders share push
        const playerShare = e.kind === 'raider' ? 0.65 : 0.9;
        this.pos.x += nx * overlap * playerShare;
        this.pos.z += nz * overlap * playerShare;
        e.x -= nx * overlap * (1 - playerShare);
        e.z -= nz * overlap * (1 - playerShare);
      }
    }
  }

  update(
    dt: number,
    sim: GameSimulation,
    crawlerVisuals: CrawlerVisuals,
    mode: ControlMode,
    delta: { crawlerDx: number; crawlerDy: number; crawlerDz: number; crawlerDyaw: number },
    enemies: EnemyState[] = [],
  ): { isSprinting: boolean } {
    const safeDt = Math.min(0.05, dt);

    if (this.builtWeaponId !== sim.player.equippedWeapon) {
      this.rebuildWeaponViewmodel(sim.player.equippedWeapon);
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer -= safeDt;
      if (this.reloadTimer <= 0) {
        const needed = sim.player.magSize - sim.player.magAmmo;
        const loaded = Math.min(needed, sim.player.ammo);
        sim.player.magAmmo += loaded;
        sim.player.ammo -= loaded;
      }
    }

    if (
      sim.player.onCrawler ||
      mode === 'helm' ||
      mode === 'cannon' ||
      mode === 'build' ||
      mode === 'armory' ||
      mode === 'smithy' ||
      mode === 'inventory'
    ) {
      const prevCx = sim.crawler.x - delta.crawlerDx;
      const prevCz = sim.crawler.z - delta.crawlerDz;
      const rx = this.pos.x - prevCx;
      const rz = this.pos.z - prevCz;
      const c = Math.cos(delta.crawlerDyaw);
      const s = Math.sin(delta.crawlerDyaw);
      const rotX = rx * c + rz * s;
      const rotZ = -rx * s + rz * c;
      this.pos.x = sim.crawler.x + rotX;
      this.pos.z = sim.crawler.z + rotZ;
      this.pos.y += delta.crawlerDy;
      this.yaw += delta.crawlerDyaw;
    }

    let isSprinting = false;

    if (mode === 'helm') {
      const helmWorld = sim.localToWorld(
        crawlerVisuals.helmLocalPos.x,
        crawlerVisuals.helmLocalPos.y,
        crawlerVisuals.helmLocalPos.z + 1.15,
      );
      this.pos.set(helmWorld.x, helmWorld.y, helmWorld.z);
      sim.player.onCrawler = true;
      this.weaponGroup.visible = false;

      let turn = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) turn += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) turn -= 1;
      sim.crawler.turnInput = turn;

      this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight + 0.35, this.pos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = 0;
      return { isSprinting: false };
    }

    sim.crawler.turnInput = 0;

    if (mode === 'cannon' && this.mountedCannonId) {
      crawlerVisuals.setCannonAim(this.mountedCannonId, this.cannonYaw, this.cannonPitch);
      const seat = crawlerVisuals.getCannonSeatWorld(this.mountedCannonId);
      if (seat) {
        this.camera.position.copy(seat);
        const mod = sim.crawler.modules.find((m) => m.id === this.mountedCannonId);
        const baseYaw = sim.crawler.yaw + ((mod?.rotation ?? 0) * Math.PI) / 2;
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = baseYaw + this.cannonYaw;
        this.camera.rotation.x = this.cannonPitch;
        this.camera.rotation.z = 0;
      }
      sim.player.onCrawler = true;
      this.weaponGroup.visible = false;
      return { isSprinting: false };
    }

    if (mode === 'foot') {
      this.weaponGroup.visible = true;

      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const move = new THREE.Vector3();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

      const wantsMove = move.lengthSq() > 0.001;
      if (wantsMove) move.normalize();

      const wantsSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && wantsMove;
      isSprinting = wantsSprint && sim.player.isSprinting;

      const moveSpeed = (isSprinting ? 9.6 : 5.6) * sim.getCarrySpeedMultiplier();
      const targetVx = move.x * moveSpeed;
      const targetVz = move.z * moveSpeed;

      const control = this.grounded ? 14 : 4;
      this.vel.x += (targetVx - this.vel.x) * Math.min(1, safeDt * control);
      this.vel.z += (targetVz - this.vel.z) * Math.min(1, safeDt * control);

      const wasGrounded = this.grounded;
      let jumpedThisFrame = false;
      if (this.keys.has('Space') && this.grounded) {
        this.vel.y = 7.4;
        this.grounded = false;
        jumpedThisFrame = true;
      }

      this.vel.y -= 20.5 * safeDt;
      this.pos.x += this.vel.x * safeDt;
      this.pos.z += this.vel.z * safeDt;
      this.pos.y += this.vel.y * safeDt;

      const dist = Math.hypot(this.pos.x, this.pos.z);
      if (dist > WORLD_RADIUS - 25) {
        const s = (WORLD_RADIUS - 25) / dist;
        this.pos.x *= s;
        this.pos.z *= s;
      }

      const terrainY = getTerrainHeight(this.pos.x, this.pos.z);
      const support = this.getCrawlerSupportY(sim, this.pos.x, this.pos.z);
      const slopeStick = wasGrounded && !jumpedThisFrame ? 0.45 : 0.15;

      const canStandOnCrawler =
        support.onSurface &&
        this.pos.y >= support.surfaceY - 1.35 &&
        this.vel.y <= 0.6;

      if (canStandOnCrawler && support.surfaceY >= terrainY - 0.5) {
        if (this.pos.y <= support.surfaceY + slopeStick) {
          this.pos.y = support.surfaceY;
          this.vel.y = 0;
          this.grounded = true;
          sim.player.onCrawler = true;
        } else {
          this.grounded = false;
        }
      } else {
        if (this.pos.y <= terrainY + (wasGrounded && !jumpedThisFrame ? 0.45 : 0)) {
          this.pos.y = terrainY;
          this.vel.y = 0;
          this.grounded = true;
          sim.player.onCrawler = false;
        } else {
          this.grounded = false;
          if (!support.onSurface) {
            sim.player.onCrawler = false;
          }
        }
      }

      if (sim.player.onCrawler) {
        this.resolveDeckCollisions(sim, crawlerVisuals);
      } else {
        // Solid Crawler track pods & underbelly collision when on the desert floor
        const local = sim.worldToLocal(this.pos.x, this.pos.y, this.pos.z);
        const halfW = getDeckHalfWidth(sim.crawler.cols) + 3.8;
        const halfL = getDeckHalfLength(sim.crawler.rows) + 1.5;
        if (this.pos.y < sim.crawler.y + DECK_HEIGHT - 2.0) {
          const trackRes = resolveCircleAABB2D(
            local.lx,
            local.lz,
            PLAYER_RADIUS,
            -halfW,
            halfW,
            -halfL - BOW_APRON - 1.2,
            halfL,
          );
          if (trackRes.hit) {
            const pushed = sim.localToWorld(trackRes.x, 0, trackRes.z);
            this.pos.x = pushed.x;
            this.pos.z = pushed.z;
          }
        }
        // Solid desert rocks, mesas, towns, wrecks, outposts, camp walls, AND enemies!
        this.resolveWorldAndEnemyCollisions(sim, enemies);
      }

      this.sprintBlend += ((isSprinting ? 1 : 0) - this.sprintBlend) * Math.min(1, safeDt * 10);

      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      const isWalking = this.grounded && horizSpeed > 0.6;
      const targetBobAmp = isWalking ? 0.045 + this.sprintBlend * 0.035 : 0;
      this.bobAmp += (targetBobAmp - this.bobAmp) * Math.min(1, safeDt * 12);

      if (isWalking) {
        const rate = 8.5 + this.sprintBlend * 4.5;
        this.bobClock += safeDt * rate;
        this.stepTimer -= safeDt * (1.0 + this.sprintBlend * 0.55);
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.48;
          this.onFootstep?.(sim.player.onCrawler);
        }
      }
      const bobY = Math.sin(this.bobClock) * this.bobAmp;

      this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight + bobY, this.pos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = 0;

      this.recoil = Math.max(0, this.recoil - safeDt * 7.5);
      if (this.flashTimer > 0) {
        this.flashTimer -= safeDt;
        this.muzzleFlash.visible = true;
        this.muzzleFlash.rotation.z += safeDt * 25;
      } else {
        this.muzzleFlash.visible = false;
      }

      const reloadDip = this.reloadTimer > 0 ? Math.sin((this.reloadTimer / 1.15) * Math.PI) * -0.18 : 0;
      const bobScale = this.bobAmp / 0.08;
      this.weaponGroup.position.set(
        0.28 + Math.cos(this.bobClock * 0.5) * 0.012 * bobScale,
        -0.25 + Math.abs(Math.sin(this.bobClock * 0.5)) * -0.014 * bobScale + reloadDip,
        -0.38 + this.recoil * 0.09,
      );
      this.weaponGroup.rotation.x = this.recoil * 0.16 + reloadDip * 1.4;
      this.weaponGroup.rotation.y = this.sprintBlend * 0.22;
    } else if (mode === 'build') {
      this.weaponGroup.visible = false;
      const maxSpan = Math.max(getDeckHalfWidth(sim.crawler.cols), getDeckHalfLength(sim.crawler.rows)) * 2;
      const distBack = maxSpan * 0.92 + 18;
      const camLocal = new THREE.Vector3(0, DECK_HEIGHT + distBack * 0.92, distBack * 0.66);
      const camW = sim.localToWorld(camLocal.x, camLocal.y, camLocal.z);
      const lookW = sim.localToWorld(0, DECK_HEIGHT + 2, 0);
      this.camera.position.set(camW.x, camW.y, camW.z);
      this.camera.lookAt(lookW.x, lookW.y, lookW.z);
    } else if (mode === 'title') {
      this.weaponGroup.visible = false;
      const t = performance.now() * 0.00018;
      const orbitR = 115;
      this.camera.position.set(
        sim.crawler.x + Math.cos(t) * orbitR,
        sim.crawler.y + 52,
        sim.crawler.z + Math.sin(t) * orbitR,
      );
      this.camera.lookAt(sim.crawler.x, sim.crawler.y + 18, sim.crawler.z);
    }

    return { isSprinting };
  }

  findInteractTarget(sim: GameSimulation, crawlerVisuals: CrawlerVisuals): InteractTarget | null {
    // 0. Deployed Backpacks on the ground or Crawler deck (yours OR abandoned drifter packs!)
    let bestPackId: string | null = null;
    let bestPackLabel = '';
    let bestPackDist = 3.8;
    for (const dp of sim.deployedBackpacks) {
      const d = Math.hypot(this.pos.x - dp.x, this.pos.z - dp.z);
      if (d < bestPackDist && Math.abs(this.pos.y - dp.y) < 2.6) {
        bestPackDist = d;
        bestPackId = dp.backpack.id;
        bestPackLabel = sim.wornBackpack
          ? `[E] Loot / Swap ${dp.backpack.ownerLabel} (${dp.backpack.cols}×${dp.backpack.rows})`
          : `[E] Open / Put On ${dp.backpack.name} (${dp.backpack.ownerLabel})`;
      }
    }
    if (bestPackId) {
      return { kind: 'backpack', packId: bestPackId, label: bestPackLabel };
    }

    if (sim.player.onCrawler) {
      // 1. Helm Console
      const helmW = sim.localToWorld(
        crawlerVisuals.helmLocalPos.x,
        crawlerVisuals.helmLocalPos.y + 1.2,
        crawlerVisuals.helmLocalPos.z,
      );
      const dHelm = Math.hypot(this.pos.x - helmW.x, this.pos.z - helmW.z);
      if (dHelm < 4.6) {
        return { kind: 'helm', label: '[E] Take Helm — Pilot Crawler' };
      }

      // 1b. Deck Cargo Intake Locker beside rear boarding ramp
      const lockerW = sim.localToWorld(
        crawlerVisuals.cargoLockerLocalPos.x,
        crawlerVisuals.cargoLockerLocalPos.y + 0.8,
        crawlerVisuals.cargoLockerLocalPos.z,
      );
      const dLocker = Math.hypot(this.pos.x - lockerW.x, this.pos.z - lockerW.z);
      if (dLocker < 4.4) {
        return { kind: 'cargo_locker', label: '[E] Crawler Cargo Locker — Offload Backpack' };
      }

      // 2a. Nearby Under-Construction Deck Scaffolding (press [E] to start/pause timed ~60s construction!)
      let bestBuildMod: PlacedModule | null = null;
      let bestBuildDist = 16.5;
      for (const mod of sim.crawler.modules) {
        if (isModuleComplete(mod)) continue;
        const tile = sim.getTileLocalCenter(mod.col, mod.row);
        const w = sim.localToWorld(tile.lx, tile.ly, tile.lz);
        const d = Math.hypot(this.pos.x - w.x, this.pos.z - w.z);
        if (d < bestBuildDist) {
          bestBuildDist = d;
          bestBuildMod = mod;
        }
      }
      if (bestBuildMod) {
        const def = MODULE_DEFS[bestBuildMod.type];
        const pct = Math.round((bestBuildMod.buildProgress / Math.max(1, bestBuildMod.buildDuration)) * 100);
        const rem = Math.ceil(Math.max(0, bestBuildMod.buildDuration - bestBuildMod.buildProgress));
        const active = sim.activeBuildModuleId === bestBuildMod.id;
        return {
          kind: 'construct',
          module: bestBuildMod,
          label: active
            ? `[E] Pause Constructing ${def.name} (${pct}% · ${rem}s left)`
            : `[E] Construct ${def.name} (${pct}% · ${rem}s left) — Start Welding`,
        };
      }

      // 2b. Completed Interactive Deck Buildings (Cannon, House, Armory, Smithy, Medbay, Condenser, Refinery, Cargo Silo)
      let bestMod: PlacedModule | null = null;
      let bestModDist = 14.5;
      for (const mod of sim.crawler.modules) {
        if (!isModuleComplete(mod)) continue;
        const def = MODULE_DEFS[mod.type];
        if (!def.interactPrompt && mod.type !== 'cargo') continue;
        const tile = sim.getTileLocalCenter(mod.col, mod.row);
        const w = sim.localToWorld(tile.lx, tile.ly, tile.lz);
        const d = Math.hypot(this.pos.x - w.x, this.pos.z - w.z);
        if (d < bestModDist) {
          bestModDist = d;
          bestMod = mod;
        }
      }
      if (bestMod) {
        if (bestMod.type === 'cargo') {
          return { kind: 'cargo_locker', label: '[E] Cargo Silo — Offload Backpack to Crawler' };
        }
        return {
          kind: 'module',
          module: bestMod,
          label: MODULE_DEFS[bestMod.type].interactPrompt!,
        };
      }

      // 3. Standing directly on an EMPTY deck plot pad (not out on the streets!) -> prompt to build right on that plot!
      const local = sim.worldToLocal(this.pos.x, this.pos.y, this.pos.z);
      const plot = sim.getTileAtLocal(local.lx, local.lz);
      if (plot && !sim.getModuleAt(plot.col, plot.row)) {
        return {
          kind: 'plot',
          col: plot.col,
          row: plot.row,
          label: `[E] Build on Deck Plot [${plot.col + 1}, ${plot.row + 1}]`,
        };
      }
    }

    // 4. Nearby searchable desert caches (opens Tarkov Loot Grid!)
    let bestNodeId: string | null = null;
    let bestNodeLabel = '';
    let bestNodeDist = 5.2;
    for (const node of sim.nodes) {
      if (node.harvested) continue;
      const d = Math.hypot(this.pos.x - node.x, this.pos.z - node.z);
      if (d < bestNodeDist) {
        bestNodeDist = d;
        bestNodeId = node.id;
        const name =
          node.kind === 'scrap'
            ? 'Salvage Steel Pile'
            : node.kind === 'timber'
              ? 'Desert Timber Stack'
              : node.kind === 'alloy'
                ? 'Hardened Alloy Crate'
                : node.kind === 'cloth'
                  ? 'Woven Canvas Cache'
                  : node.kind === 'fuel'
                    ? 'Gasoline Jerrycan Stash'
                    : node.kind === 'water'
                      ? 'Desert Water Cache'
                      : node.kind === 'food'
                        ? 'Desert Ration Crate'
                        : 'Old-World Relic Vault';
        bestNodeLabel = `[E] Search ${name}`;
      }
    }
    if (bestNodeId) {
      return { kind: 'node', nodeId: bestNodeId, label: bestNodeLabel };
    }

    // 5. Frontier Outpost & Major Desert Town Trade Brokers
    for (const poi of sim.pois) {
      if (poi.kind !== 'outpost' && poi.kind !== 'town') continue;
      const d = Math.hypot(this.pos.x - poi.x, this.pos.z - poi.z);
      const interactR = poi.kind === 'town' ? 42 : 24;
      if (d < interactR) {
        return {
          kind: 'outpost',
          poi,
          label:
            poi.kind === 'town'
              ? `[E] Town Broker & Contracts — ${poi.name}`
              : `[E] Trade & Contracts — ${poi.name}`,
        };
      }
    }

    return null;
  }
}
