import * as THREE from 'three';
import { GameSimulation } from '../game/simulation';
import { getTerrainHeight } from '../game/terrain';
import { ControlMode, DECK_HEIGHT, MODULE_DEFS, PlacedModule, POI, TILE_SIZE, WORLD_RADIUS } from '../game/types';
import { CrawlerVisuals } from '../world/crawlerVisuals';

export type InteractTarget =
  | { kind: 'helm'; label: string }
  | { kind: 'module'; module: PlacedModule; label: string }
  | { kind: 'node'; nodeId: string; label: string }
  | { kind: 'outpost'; poi: POI; label: string };

export class PlayerController {
  pos = new THREE.Vector3(0, DECK_HEIGHT + 0.1, 4.5);
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = -0.05;
  grounded = true;
  eyeHeight = 1.75;

  // Cannon turret aim state when manning a cannon
  mountedCannonId: string | null = null;
  cannonYaw = 0;
  cannonPitch = 0.04;

  // Input flags
  keys = new Set<string>();
  pointerLocked = false;
  firing = false;

  // Viewmodel rifle
  weaponGroup = new THREE.Group();
  muzzleFlash: THREE.Mesh;
  private recoil = 0;
  private flashTimer = 0;
  private bobClock = 0;
  private stepTimer = 0;
  private reloadTimer = 0;

  onFootstep?: (onMetal: boolean) => void;

  constructor(private camera: THREE.PerspectiveCamera) {
    this.muzzleFlash = this.buildWeaponViewmodel();
    this.camera.add(this.weaponGroup);
  }

  private buildWeaponViewmodel(): THREE.Mesh {
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.55, metalness: 0.78 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc48f36, roughness: 0.4, metalness: 0.75 });
    const gripWood = new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.85 });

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

    const flash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd266 }),
    );
    flash.position.set(0, 0.025, -0.78);
    flash.visible = false;
    this.weaponGroup.add(flash);

    this.weaponGroup.position.set(0.28, -0.25, -0.38);
    return flash;
  }

  resetOnDeck(sim: GameSimulation): void {
    const startWorld = sim.localToWorld(0, DECK_HEIGHT + 0.05, 4.2);
    this.pos.set(startWorld.x, startWorld.y, startWorld.z);
    this.vel.set(0, 0, 0);
    this.yaw = sim.crawler.yaw;
    this.pitch = -0.04;
    this.grounded = true;
    this.mountedCannonId = null;
    sim.player.onCrawler = true;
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

  /**
   * Computes Crawler deck/ramp surface elevation at a world XZ coordinate if the player is over the deck or ramp.
   */
  private getCrawlerSupportY(sim: GameSimulation, wx: number, wz: number): { onSurface: boolean; surfaceY: number } {
    const local = sim.worldToLocal(wx, this.pos.y, wz);
    const halfW = (sim.crawler.cols * TILE_SIZE) / 2;
    const halfL = (sim.crawler.rows * TILE_SIZE) / 2;
    const bowApron = 4.2;
    const rampLen = 9.2;

    // 1. Main deck + forward helm apron
    const onMainDeck =
      Math.abs(local.lx) <= halfW + 0.35 &&
      local.lz >= -halfL - bowApron - 0.25 &&
      local.lz <= halfL + 0.25;

    if (onMainDeck) {
      // Account for crawler pitch & roll tilt on deck height
      const tiltOffset = -local.lz * Math.sin(sim.crawler.pitch) + local.lx * Math.sin(sim.crawler.roll);
      return { onSurface: true, surfaceY: sim.crawler.y + DECK_HEIGHT + tiltOffset };
    }

    // 2. Rear hydraulic boarding ramp (smooth incline from DECK_HEIGHT down to desert floor!)
    if (Math.abs(local.lx) <= 2.9 && local.lz > halfL && local.lz <= halfL + rampLen + 0.6) {
      const t = Math.max(0, Math.min(1, (local.lz - halfL) / rampLen));
      const rampY = sim.crawler.y + DECK_HEIGHT * (1 - t);
      return { onSurface: true, surfaceY: rampY };
    }

    return { onSurface: false, surfaceY: -9999 };
  }

  update(
    dt: number,
    sim: GameSimulation,
    crawlerVisuals: CrawlerVisuals,
    mode: ControlMode,
    delta: { crawlerDx: number; crawlerDy: number; crawlerDz: number; crawlerDyaw: number },
  ): { isSprinting: boolean } {
    const safeDt = Math.min(0.05, dt);

    // Reload timer completion
    if (this.reloadTimer > 0) {
      this.reloadTimer -= safeDt;
      if (this.reloadTimer <= 0) {
        const needed = sim.player.magSize - sim.player.magAmmo;
        const loaded = Math.min(needed, sim.player.ammo);
        sim.player.magAmmo += loaded;
        sim.player.ammo -= loaded;
      }
    }

    // Carry player smoothly with the colossal Crawler whenever riding aboard!
    if (sim.player.onCrawler || mode === 'helm' || mode === 'cannon' || mode === 'build') {
      const prevCx = sim.crawler.x - delta.crawlerDx;
      const prevCz = sim.crawler.z - delta.crawlerDz;
      const rx = this.pos.x - prevCx;
      const rz = this.pos.z - prevCz;
      const c = Math.cos(delta.crawlerDyaw);
      const s = Math.sin(delta.crawlerDyaw);
      // Note: Three.js Y-rotation maps (x, z) -> (x cos + z sin, -x sin + z cos)
      const rotX = rx * c + rz * s;
      const rotZ = -rx * s + rz * c;
      this.pos.x = sim.crawler.x + rotX;
      this.pos.z = sim.crawler.z + rotZ;
      this.pos.y += delta.crawlerDy;
      this.yaw += delta.crawlerDyaw;
    }

    let isSprinting = false;

    if (mode === 'helm') {
      // Standing at the Forward Helm Console overlooking the desert dunes!
      const helmWorld = sim.localToWorld(
        crawlerVisuals.helmLocalPos.x,
        crawlerVisuals.helmLocalPos.y,
        crawlerVisuals.helmLocalPos.z + 1.15,
      );
      this.pos.set(helmWorld.x, helmWorld.y, helmWorld.z);
      sim.player.onCrawler = true;
      this.weaponGroup.visible = false;

      // Steering with A/D while at the helm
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

    // Release crawler steering when not at Helm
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

      // Directional horizontal movement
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
      isSprinting = wantsSprint && sim.player.stamina > 3;

      const moveSpeed = isSprinting ? 9.6 : 5.6;
      const targetVx = move.x * moveSpeed;
      const targetVz = move.z * moveSpeed;

      const control = this.grounded ? 14 : 4;
      this.vel.x += (targetVx - this.vel.x) * Math.min(1, safeDt * control);
      this.vel.z += (targetVz - this.vel.z) * Math.min(1, safeDt * control);

      // Jump
      if (this.keys.has('Space') && this.grounded) {
        this.vel.y = 7.4;
        this.grounded = false;
      }

      // Gravity
      this.vel.y -= 20.5 * safeDt;

      // Integrate position
      this.pos.x += this.vel.x * safeDt;
      this.pos.z += this.vel.z * safeDt;
      this.pos.y += this.vel.y * safeDt;

      // Keep inside desert basin
      const dist = Math.hypot(this.pos.x, this.pos.z);
      if (dist > WORLD_RADIUS - 25) {
        const s = (WORLD_RADIUS - 25) / dist;
        this.pos.x *= s;
        this.pos.z *= s;
      }

      // Determine ground vs. Crawler deck/ramp surface
      const terrainY = getTerrainHeight(this.pos.x, this.pos.z);
      const support = this.getCrawlerSupportY(sim, this.pos.x, this.pos.z);

      // Snap to Crawler deck/ramp if above it (or stepping onto the ramp base)
      const canStandOnCrawler =
        support.onSurface &&
        this.pos.y >= support.surfaceY - 1.35 &&
        this.vel.y <= 0.6;

      if (canStandOnCrawler && support.surfaceY >= terrainY - 0.5) {
        if (this.pos.y <= support.surfaceY + 0.15) {
          this.pos.y = support.surfaceY;
          this.vel.y = 0;
          this.grounded = true;
          sim.player.onCrawler = true;
        }
      } else {
        if (this.pos.y <= terrainY) {
          this.pos.y = terrainY;
          this.vel.y = 0;
          this.grounded = true;
          sim.player.onCrawler = false;
        } else if (!support.onSurface) {
          sim.player.onCrawler = false;
        }
      }

      // Prevent walking through Crawler's massive side tracks when on the desert floor
      if (!sim.player.onCrawler) {
        const local = sim.worldToLocal(this.pos.x, this.pos.y, this.pos.z);
        const halfW = (sim.crawler.cols * TILE_SIZE) / 2 + 1.1;
        const halfL = (sim.crawler.rows * TILE_SIZE) / 2 + 0.5;
        const inFrontBody = Math.abs(local.lx) < halfW && local.lz > -halfL - 4.5 && local.lz < halfL;
        if (inFrontBody && this.pos.y < sim.crawler.y + DECK_HEIGHT - 1.2) {
          // Gently push outward to nearest side
          const pushX = halfW - Math.abs(local.lx);
          const pushZFront = Math.abs(local.lz - (-halfL - 4.5));
          const pushZBack = Math.abs(halfL - local.lz);
          let newLx = local.lx;
          let newLz = local.lz;
          if (pushX <= pushZFront && pushX <= pushZBack) {
            newLx = local.lx >= 0 ? halfW : -halfW;
          } else if (pushZFront < pushZBack) {
            newLz = -halfL - 4.5;
          } else {
            newLz = halfL + 0.4;
          }
          const pushed = sim.localToWorld(newLx, 0, newLz);
          this.pos.x = pushed.x;
          this.pos.z = pushed.z;
        }
      }

      // Footsteps & head bob
      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      let bobY = 0;
      if (this.grounded && horizSpeed > 0.6) {
        const rate = isSprinting ? 13 : 8.5;
        this.bobClock += safeDt * rate;
        bobY = Math.sin(this.bobClock) * (isSprinting ? 0.08 : 0.045);
        this.stepTimer -= safeDt * (isSprinting ? 1.55 : 1.0);
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.48;
          this.onFootstep?.(sim.player.onCrawler);
        }
      } else {
        this.bobClock = 0;
      }

      this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight + bobY, this.pos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = 0;

      // Animate first-person Scrap Carbine viewmodel
      this.recoil = Math.max(0, this.recoil - safeDt * 7.5);
      if (this.flashTimer > 0) {
        this.flashTimer -= safeDt;
        this.muzzleFlash.visible = true;
        this.muzzleFlash.rotation.z += safeDt * 25;
      } else {
        this.muzzleFlash.visible = false;
      }

      const reloadDip = this.reloadTimer > 0 ? Math.sin((this.reloadTimer / 1.15) * Math.PI) * -0.18 : 0;
      this.weaponGroup.position.set(
        0.28 + Math.cos(this.bobClock * 0.5) * 0.012,
        -0.25 + Math.abs(Math.sin(this.bobClock * 0.5)) * -0.014 + reloadDip,
        -0.38 + this.recoil * 0.09,
      );
      this.weaponGroup.rotation.x = this.recoil * 0.16 + reloadDip * 1.4;
      this.weaponGroup.rotation.y = isSprinting ? 0.22 : 0;
    } else if (mode === 'build') {
      // Elevated tactical architect camera overlooking the Crawler deck!
      this.weaponGroup.visible = false;
      const distBack = Math.max(sim.crawler.cols, sim.crawler.rows) * TILE_SIZE * 0.85 + 10;
      const camLocal = new THREE.Vector3(0, DECK_HEIGHT + distBack * 0.92, distBack * 0.62);
      const camW = sim.localToWorld(camLocal.x, camLocal.y, camLocal.z);
      const lookW = sim.localToWorld(0, DECK_HEIGHT + 1, 0);
      this.camera.position.set(camW.x, camW.y, camW.z);
      this.camera.lookAt(lookW.x, lookW.y, lookW.z);
    } else if (mode === 'title') {
      // Sweeping heroic showcase orbit around the Crawler in the golden desert!
      this.weaponGroup.visible = false;
      const t = performance.now() * 0.00018;
      const orbitR = 36;
      this.camera.position.set(
        sim.crawler.x + Math.cos(t) * orbitR,
        sim.crawler.y + 16,
        sim.crawler.z + Math.sin(t) * orbitR,
      );
      this.camera.lookAt(sim.crawler.x, sim.crawler.y + 6, sim.crawler.z);
    }

    return { isSprinting };
  }

  /**
   * Finds the closest interactable object in range of the player (Helm, Module, Loot Node, or Outpost).
   */
  findInteractTarget(sim: GameSimulation, crawlerVisuals: CrawlerVisuals): InteractTarget | null {
    // 1. Check Helm Console
    if (sim.player.onCrawler) {
      const helmW = sim.localToWorld(
        crawlerVisuals.helmLocalPos.x,
        crawlerVisuals.helmLocalPos.y + 1.2,
        crawlerVisuals.helmLocalPos.z,
      );
      const dHelm = Math.hypot(this.pos.x - helmW.x, this.pos.z - helmW.z);
      if (dHelm < 4.4) {
        return { kind: 'helm', label: '[E] Take Helm — Pilot Crawler' };
      }

      // 2. Check interactive deck modules
      let bestMod: PlacedModule | null = null;
      let bestModDist = 5.4;
      for (const mod of sim.crawler.modules) {
        const def = MODULE_DEFS[mod.type];
        if (!def.interactPrompt) continue;
        const tile = sim.getTileLocalCenter(mod.col, mod.row);
        const w = sim.localToWorld(tile.lx, tile.ly, tile.lz);
        const d = Math.hypot(this.pos.x - w.x, this.pos.z - w.z);
        if (d < bestModDist) {
          bestModDist = d;
          bestMod = mod;
        }
      }
      if (bestMod) {
        return {
          kind: 'module',
          module: bestMod,
          label: MODULE_DEFS[bestMod.type].interactPrompt!,
        };
      }
    }

    // 3. Check nearby harvestable desert caches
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
            ? `Salvage Steel (+${node.amount})`
            : node.kind === 'fuel'
              ? `Diesel Drums (+${node.amount}L)`
              : node.kind === 'water'
                ? `Water Cache (+${node.amount}L)`
                : 'Old-World Relic Core';
        bestNodeLabel = `[E] Scavenge ${name}`;
      }
    }
    if (bestNodeId) {
      return { kind: 'node', nodeId: bestNodeId, label: bestNodeLabel };
    }

    // 4. Check Outpost Trade Terminals
    for (const poi of sim.pois) {
      if (poi.kind !== 'outpost') continue;
      const d = Math.hypot(this.pos.x - poi.x, this.pos.z - poi.z);
      if (d < 22) {
        return { kind: 'outpost', poi, label: `[E] Trade & Contracts — ${poi.name}` };
      }
    }

    return null;
  }
}
