import * as THREE from 'three';
import {
  ENEMY_COLLISION_RADIUS,
  getModuleLocalBoxes,
  pointHitsStaticCollider,
  resolveCircleAABB2D,
  resolveCircleVsStaticCollider,
} from '../game/collision';
import { GameSimulation } from '../game/simulation';
import { getTerrainHeight } from '../game/terrain';
import {
  BOW_APRON,
  DECK_HEIGHT,
  EnemyKind,
  EnemyState,
  getDeckHalfLength,
  getDeckHalfWidth,
  isModuleComplete,
  MODULE_DEFS,
  PlacedModule,
  WEAPON_SPECS,
} from '../game/types';
import { CrawlerVisuals } from '../world/crawlerVisuals';
import { EntitiesVisuals } from '../world/entitiesVisuals';

export interface CombatCallbacks {
  onRifleShot(): void;
  onCannonShot(): void;
  onExplosion(): void;
  onWallBlock(): void;
  onHitMarker(): void;
  onPlayerDamaged(): void;
  onPOICleared?: (poiName: string) => void;
}

/**
 * Exact geometric test: checks whether a point in Crawler-local space hits a completed deck building or Bulwark Wall.
 * Uses the exact same rotated local boxes as physical player collision so visuals and hitboxes align 1:1.
 */
export function hitTestDeckModules(
  sim: GameSimulation,
  lx: number,
  ly: number,
  lz: number,
): PlacedModule | null {
  const relY = ly - DECK_HEIGHT;
  if (relY < -0.4 || relY > 12.5) return null;

  // Test Bulwark Walls first so outer ramparts always intercept fire before interior buildings
  for (const pass of ['wall', 'other'] as const) {
    for (const mod of sim.crawler.modules) {
      if (!isModuleComplete(mod)) continue;
      if (pass === 'wall' && mod.type !== 'wall') continue;
      if (pass === 'other' && (mod.type === 'wall' || !MODULE_DEFS[mod.type].blocksProjectiles)) continue;

      const tile = sim.getTileLocalCenter(mod.col, mod.row);
      const dx = lx - tile.lx;
      const dz = lz - tile.lz;
      const rot = (mod.rotation * Math.PI) / 2;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const rx = dx * cosR - dz * sinR;
      const rz = dx * sinR + dz * cosR;

      const boxes = getModuleLocalBoxes(mod.type);
      for (const box of boxes) {
        if (
          rx >= box.minX - 0.2 &&
          rx <= box.maxX + 0.2 &&
          rz >= box.minZ - 0.2 &&
          rz <= box.maxZ + 0.2 &&
          relY >= box.minY - 0.2 &&
          relY <= box.maxY + 0.35
        ) {
          return mod;
        }
      }
    }
  }

  return null;
}

export class CombatAISystem {
  enemies: EnemyState[] = [];
  private nextEnemySeq = 1;
  private rifleCooldown = 0;
  private manualCannonCooldown = 0;
  private roamSpawnTimer = 58;

  constructor(private sim: GameSimulation) {
    this.seedInitialEnemies();
  }

  getPOIGarrisonCounts(poiId: string): { alive: number; total: number; boss: EnemyState | null } {
    let alive = 0;
    let total = 0;
    let boss: EnemyState | null = null;
    for (const e of this.enemies) {
      if (e.poiId !== poiId) continue;
      total += 1;
      if (e.state !== 'dead') {
        alive += 1;
        if (e.isBoss) boss = e;
      }
    }
    return { alive, total, boss };
  }

  private spawnEnemy(
    kind: EnemyKind,
    x: number,
    z: number,
    opts?: { poiId?: string; isBoss?: boolean; bossTitle?: string },
  ): EnemyState {
    const specs: Record<EnemyKind, { hp: number; speed: number }> = {
      raider: { hp: 55, speed: 5.4 },
      skiff: { hp: 135, speed: 12.5 },
      stalker: { hp: 75, speed: 8.8 },
      wurm: { hp: 280, speed: 9.2 },
    };
    const spec = specs[kind];
    const hpMult = opts?.isBoss ? 2.3 : 1.0;
    const speedMult = opts?.isBoss ? 1.12 : 1.0;
    const maxHp = Math.round(spec.hp * hpMult);
    const e: EnemyState = {
      id: `enemy_${this.nextEnemySeq++}`,
      kind,
      x,
      y: getTerrainHeight(x, z),
      z,
      yaw: Math.random() * Math.PI * 2,
      hp: maxHp,
      maxHp,
      speed: spec.speed * speedMult,
      attackCooldown: 1 + Math.random() * 1.5,
      state: 'patrol',
      homeX: x,
      homeZ: z,
      hitFlash: 0,
      orbitDir: Math.random() > 0.5 ? 1 : -1,
      poiId: opts?.poiId,
      isBoss: opts?.isBoss,
      bossTitle: opts?.bossTitle,
    };
    this.enemies.push(e);
    return e;
  }

  private seedInitialEnemies(): void {
    this.enemies = [];
    for (const poi of this.sim.pois) {
      if (poi.kind === 'caravan') {
        this.spawnEnemy('stalker', poi.x + 16, poi.z + 10, { poiId: poi.id });
        this.spawnEnemy('stalker', poi.x - 14, poi.z - 8, {
          poiId: poi.id,
          isBoss: true,
          bossTitle: poi.bossName ?? 'Dune Stalker Alpha',
        });
      } else if (poi.kind === 'raid_site') {
        this.spawnEnemy('raider', poi.x + 10, poi.z - 8, { poiId: poi.id });
        this.spawnEnemy('raider', poi.x - 12, poi.z - 10, { poiId: poi.id });
        this.spawnEnemy('skiff', poi.x - 24, poi.z + 14, {
          poiId: poi.id,
          isBoss: true,
          bossTitle: poi.bossName ?? '"Jackal" Skiff Gunner',
        });
      } else if (poi.kind === 'fortress') {
        this.spawnEnemy('raider', poi.x - 16, poi.z + 14, { poiId: poi.id });
        this.spawnEnemy('raider', poi.x + 16, poi.z + 14, { poiId: poi.id });
        this.spawnEnemy('raider', poi.x - 10, poi.z - 16, { poiId: poi.id });
        this.spawnEnemy('skiff', poi.x + 44, poi.z + 36, { poiId: poi.id });
        this.spawnEnemy('raider', poi.x, poi.z - 6, {
          poiId: poi.id,
          isBoss: true,
          bossTitle: poi.bossName ?? 'Warlord Korr the Ironclad',
        });
      } else if (poi.kind === 'raider_camp') {
        this.spawnEnemy('raider', poi.x + 10, poi.z + 8, { poiId: poi.id });
        this.spawnEnemy('raider', poi.x - 11, poi.z - 6, { poiId: poi.id });
        this.spawnEnemy('skiff', poi.x + 24, poi.z - 14, {
          poiId: poi.id,
          isBoss: true,
          bossTitle: poi.bossName ?? 'Scorch Captain Vex',
        });
      } else if (poi.kind === 'cave') {
        this.spawnEnemy('stalker', poi.x + 5, poi.z + 6, { poiId: poi.id });
        this.spawnEnemy('stalker', poi.x - 5, poi.z - 4, { poiId: poi.id });
        this.spawnEnemy('stalker', poi.x, poi.z - 8, {
          poiId: poi.id,
          isBoss: true,
          bossTitle: poi.bossName ?? 'Brood Matriarch Stalker',
        });
      } else if (poi.kind === 'wreck') {
        this.spawnEnemy('raider', poi.x + 15, poi.z - 11, { poiId: poi.id });
        this.spawnEnemy('stalker', poi.x - 16, poi.z + 12, { poiId: poi.id });
        this.spawnEnemy('raider', poi.x + 4, poi.z + 14, {
          poiId: poi.id,
          isBoss: true,
          bossTitle: poi.bossName ?? 'Wreck-Baron Scrapper',
        });
      } else if (poi.kind === 'oasis') {
        this.spawnEnemy('stalker', poi.x + 13, poi.z + 9, { poiId: poi.id });
        this.spawnEnemy('stalker', poi.x - 14, poi.z - 11, {
          poiId: poi.id,
          isBoss: true,
          bossTitle: poi.bossName ?? 'Oasis Dune-Bull Stalker',
        });
      }
    }
    // Deep-desert Apex Sand Wurms patrolling outer rolling dune seas
    this.spawnEnemy('wurm', -960, -1720, { isBoss: true, bossTitle: 'Apex Sand Wurm — North Basin' });
    this.spawnEnemy('wurm', 1840, -820, { isBoss: true, bossTitle: 'Apex Sand Wurm — East Ridge' });
  }

  firePlayerRifle(
    camera: THREE.PerspectiveCamera,
    entities: EntitiesVisuals,
    cb: CombatCallbacks,
  ): boolean {
    if (this.rifleCooldown > 0) return false;
    if (this.sim.player.magAmmo <= 0) return false;

    const spec = WEAPON_SPECS[this.sim.player.equippedWeapon];
    this.rifleCooldown = spec.fireRate;
    this.sim.player.magAmmo -= 1;
    cb.onRifleShot();

    const origin = new THREE.Vector3();
    const baseDir = new THREE.Vector3(0, 0, -1);
    camera.getWorldPosition(origin);
    baseDir.applyQuaternion(camera.quaternion).normalize();

    for (let i = 0; i < spec.pellets; i++) {
      const dir = baseDir.clone();
      if (spec.spread > 0) {
        dir.x += (Math.random() - 0.5) * spec.spread * 2;
        dir.y += (Math.random() - 0.5) * spec.spread * 2;
        dir.z += (Math.random() - 0.5) * spec.spread * 2;
        dir.normalize();
      }
      entities.spawnProjectile({
        x: origin.x + dir.x * 1.1,
        y: origin.y - 0.1 + dir.y * 1.1,
        z: origin.z + dir.z * 1.1,
        vx: dir.x * spec.projectileSpeed,
        vy: dir.y * spec.projectileSpeed,
        vz: dir.z * spec.projectileSpeed,
        fromPlayer: true,
        damage: spec.damage,
        splashRadius: spec.splashRadius,
        color: spec.projectileColor,
        radius: spec.projectileRadius,
      });
    }
    return true;
  }

  fireManualCannon(
    moduleId: string,
    crawlerVisuals: CrawlerVisuals,
    entities: EntitiesVisuals,
    cb: CombatCallbacks,
  ): boolean {
    if (this.manualCannonCooldown > 0) return false;
    const muzzle = crawlerVisuals.getCannonMuzzleWorld(moduleId);
    if (!muzzle) return false;

    this.manualCannonCooldown = 0.92;
    cb.onCannonShot();

    const shellSpeed = 95;
    entities.spawnProjectile({
      x: muzzle.pos.x,
      y: muzzle.pos.y,
      z: muzzle.pos.z,
      vx: muzzle.dir.x * shellSpeed,
      vy: muzzle.dir.y * shellSpeed + 3.5,
      vz: muzzle.dir.z * shellSpeed,
      fromPlayer: true,
      damage: 85,
      splashRadius: 9.5,
      color: 0xff8c2b,
      radius: 0.36,
    });
    entities.spawnExplosion(muzzle.pos.x, muzzle.pos.y, muzzle.pos.z, 1.8, 0xffd266);
    return true;
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    mountedCannonId: string | null,
    crawlerVisuals: CrawlerVisuals,
    entities: EntitiesVisuals,
    cb: CombatCallbacks,
  ): void {
    const safeDt = Math.min(0.06, dt);
    if (this.rifleCooldown > 0) this.rifleCooldown -= safeDt;
    if (this.manualCannonCooldown > 0) this.manualCannonCooldown -= safeDt;

    const crawler = this.sim.crawler;

    // 1. Periodic desert ambush spawner
    this.roamSpawnTimer -= safeDt;
    if (this.roamSpawnTimer <= 0) {
      this.roamSpawnTimer = 68;
      const aliveCount = this.enemies.filter((e) => e.state !== 'dead').length;
      if (aliveCount < 18) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 125 + Math.random() * 55;
        const sx = crawler.x + Math.cos(ang) * dist;
        const sz = crawler.z + Math.sin(ang) * dist;
        const safe = !this.sim.pois.some((p) => p.kind === 'outpost' && Math.hypot(p.x - sx, p.z - sz) < 55);
        if (safe) {
          const roll = Math.random();
          if (roll < 0.45) {
            this.spawnEnemy('skiff', sx, sz);
            this.sim.pushNotification('Raider Sand-Skiff spotted approaching on the dunes!', 'warn', 4.5);
          } else if (roll < 0.85) {
            this.spawnEnemy('stalker', sx, sz);
            this.spawnEnemy('stalker', sx + 6, sz - 5);
          } else {
            this.spawnEnemy('raider', sx, sz);
            this.spawnEnemy('raider', sx - 5, sz + 4);
          }
        }
      }
    }

    // 2. Update All Enemy AI
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - safeDt * 5);
      if (e.attackCooldown > 0) e.attackCooldown -= safeDt;

      const dPlayer = Math.hypot(playerPos.x - e.x, playerPos.z - e.z);
      const dCrawler = Math.hypot(crawler.x - e.x, crawler.z - e.z);
      const aggroRange = e.kind === 'skiff' ? 145 : e.kind === 'wurm' ? 120 : 88;

      const targetPlayer = !this.sim.player.onCrawler && dPlayer < dCrawler + 15;
      const tx = targetPlayer ? playerPos.x : crawler.x;
      const tz = targetPlayer ? playerPos.z : crawler.z;
      // Aim at deck/building height when targeting the Crawler so Bulwark Walls genuinely block incoming rounds!
      const ty = targetPlayer ? playerPos.y + 1.1 : crawler.y + DECK_HEIGHT + 1.6;
      const targetDist = Math.hypot(tx - e.x, tz - e.z);

      if (Math.min(dPlayer, dCrawler) < aggroRange) {
        e.state = 'chase';
      } else if (Math.min(dPlayer, dCrawler) > aggroRange + 45) {
        e.state = 'patrol';
      }

      if (e.state === 'patrol') {
        const dx = e.homeX - e.x;
        const dz = e.homeZ - e.z;
        const dHome = Math.hypot(dx, dz);
        if (dHome > 18) {
          e.yaw = Math.atan2(-dx, -dz);
          e.x += (dx / dHome) * e.speed * 0.45 * safeDt;
          e.z += (dz / dHome) * e.speed * 0.45 * safeDt;
        } else {
          e.yaw += 0.4 * e.orbitDir * safeDt;
          e.x += -Math.sin(e.yaw) * e.speed * 0.25 * safeDt;
          e.z += -Math.cos(e.yaw) * e.speed * 0.25 * safeDt;
        }
      } else if (e.kind === 'skiff') {
        const desiredDist = 42;
        const toTargetAngle = Math.atan2(-(tx - e.x), -(tz - e.z));
        const radialAdjust = targetDist > desiredDist + 8 ? 0.35 : targetDist < desiredDist - 8 ? -0.35 : 0;
        const moveAngle = toTargetAngle + e.orbitDir * (Math.PI / 2 - radialAdjust);
        e.yaw = moveAngle;
        e.x += -Math.sin(moveAngle) * e.speed * safeDt;
        e.z += -Math.cos(moveAngle) * e.speed * safeDt;

        if (targetDist < 85 && e.attackCooldown <= 0) {
          e.attackCooldown = 2.4;
          const dx = tx - e.x;
          const dy = ty - (e.y + 2.4);
          const dz = tz - e.z;
          const len = Math.max(1, Math.hypot(dx, dy, dz));
          entities.spawnProjectile({
            x: e.x,
            y: e.y + 2.4,
            z: e.z,
            vx: (dx / len) * 68,
            vy: (dy / len) * 68,
            vz: (dz / len) * 68,
            fromPlayer: false,
            damage: targetPlayer ? 11 : 18,
            splashRadius: 0,
            color: 0xff4d36,
            radius: 0.24,
          });
        }
      } else if (e.kind === 'raider') {
        const dx = tx - e.x;
        const dz = tz - e.z;
        e.yaw = Math.atan2(-dx, -dz);
        if (targetDist > 26) {
          e.x += (dx / targetDist) * e.speed * safeDt;
          e.z += (dz / targetDist) * e.speed * safeDt;
        } else {
          e.x += (-dz / targetDist) * e.speed * 0.45 * e.orbitDir * safeDt;
          e.z += (dx / targetDist) * e.speed * 0.45 * e.orbitDir * safeDt;
        }
        if (targetDist < 68 && e.attackCooldown <= 0) {
          e.attackCooldown = 1.9 + Math.random() * 0.6;
          const dy = ty - (e.y + 1.5);
          const len = Math.max(1, Math.hypot(dx, dy, dz));
          entities.spawnProjectile({
            x: e.x,
            y: e.y + 1.5,
            z: e.z,
            vx: (dx / len) * 62,
            vy: (dy / len) * 62,
            vz: (dz / len) * 62,
            fromPlayer: false,
            damage: targetPlayer ? 9 : 10,
            splashRadius: 0,
            color: 0xff623d,
            radius: 0.16,
          });
        }
      } else {
        const dx = tx - e.x;
        const dz = tz - e.z;
        const stopDist = targetPlayer
          ? 2.8
          : Math.max(getDeckHalfWidth(crawler.cols), getDeckHalfLength(crawler.rows)) + 9.5;
        e.yaw = Math.atan2(-dx, -dz);
        if (targetDist > stopDist) {
          e.x += (dx / targetDist) * e.speed * safeDt;
          e.z += (dz / targetDist) * e.speed * safeDt;
        } else if (e.attackCooldown <= 0) {
          e.attackCooldown = e.kind === 'wurm' ? 1.8 : 1.35;
          if (targetPlayer) {
            this.sim.damagePlayer(e.kind === 'wurm' ? 22 : 12);
            cb.onPlayerDamaged();
          } else {
            this.sim.damageCrawlerHull(e.kind === 'wurm' ? 36 : 14);
          }
        }
      }

      // Enforce solid Enemy vs Crawler Tracks/Chassis collision so enemies never drive/clip through your rig!
      const enemyRadius = ENEMY_COLLISION_RADIUS[e.kind];
      const localE = this.sim.worldToLocal(e.x, e.y, e.z);
      const cHalfW = getDeckHalfWidth(crawler.cols) + 3.8;
      const cHalfL = getDeckHalfLength(crawler.rows) + 1.5;
      const crawlerPush = resolveCircleAABB2D(
        localE.lx,
        localE.lz,
        enemyRadius,
        -cHalfW,
        cHalfW,
        -cHalfL - BOW_APRON - 1.2,
        cHalfL + 0.8,
      );
      if (crawlerPush.hit) {
        const pushedW = this.sim.localToWorld(crawlerPush.x, 0, crawlerPush.z);
        e.x = pushedW.x;
        e.z = pushedW.z;
      }

      // Enforce solid Enemy vs Static World Obstacles (mesas, rocks, wrecks, outpost bunkers, camp walls)
      for (const col of this.sim.worldColliders) {
        const colRes = resolveCircleVsStaticCollider(e.x, e.y, e.z, enemyRadius, 2.5, col);
        if (colRes.hit) {
          e.x = colRes.x;
          e.z = colRes.z;
        }
      }

      e.y = getTerrainHeight(e.x, e.z);
    }

    // 2b. Solid Enemy-vs-Enemy separation so Raiders, Stalkers & Skiffs fan out cleanly instead of stacking
    for (let a = 0; a < this.enemies.length; a++) {
      const ea = this.enemies[a];
      if (ea.state === 'dead') continue;
      const ra = ENEMY_COLLISION_RADIUS[ea.kind];
      for (let b = a + 1; b < this.enemies.length; b++) {
        const eb = this.enemies[b];
        if (eb.state === 'dead') continue;
        const rb = ENEMY_COLLISION_RADIUS[eb.kind];
        const minDist = ra + rb;
        const dx = eb.x - ea.x;
        const dz = eb.z - ea.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const nx = d > 1e-4 ? dx / d : 1;
          const nz = d > 1e-4 ? dz / d : 0;
          const halfOverlap = (minDist - d) * 0.5;
          ea.x -= nx * halfOverlap;
          ea.z -= nz * halfOverlap;
          eb.x += nx * halfOverlap;
          eb.z += nz * halfOverlap;
        }
      }
    }

    // 3. Autonomous Defense Assist for Completed Unmanned Deck Cannons
    for (const mod of crawler.modules) {
      if (mod.type !== 'cannon' || mod.id === mountedCannonId || !isModuleComplete(mod)) continue;

      const tile = this.sim.getTileLocalCenter(mod.col, mod.row);
      const cw = this.sim.localToWorld(tile.lx, tile.ly + 2.5, tile.lz);

      let nearest: EnemyState | null = null;
      let nearestDist = 115;
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        const d = Math.hypot(e.x - cw.x, e.z - cw.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = e;
        }
      }

      if (nearest) {
        const worldAngle = Math.atan2(-(nearest.x - cw.x), -(nearest.z - cw.z));
        const baseYaw = crawler.yaw + (mod.rotation * Math.PI) / 2;
        const localYaw = worldAngle - baseYaw;
        const dy = nearest.y + 1.4 - cw.y;
        const pitch = Math.atan2(dy, nearestDist);
        crawlerVisuals.setCannonAim(mod.id, localYaw, pitch);

        if (mod.cooldown <= 0) {
          mod.cooldown = 3.1;
          const muzzle = crawlerVisuals.getCannonMuzzleWorld(mod.id);
          if (muzzle) {
            cb.onCannonShot();
            const dx = nearest.x - muzzle.pos.x;
            const dY = nearest.y + 1.2 - muzzle.pos.y;
            const dz = nearest.z - muzzle.pos.z;
            const len = Math.max(1, Math.hypot(dx, dY, dz));
            entities.spawnProjectile({
              x: muzzle.pos.x,
              y: muzzle.pos.y,
              z: muzzle.pos.z,
              vx: (dx / len) * 86,
              vy: (dY / len) * 86 + 2.2,
              vz: (dz / len) * 86,
              fromPlayer: true,
              damage: 58,
              splashRadius: 7.0,
              color: 0xffa838,
              radius: 0.3,
            });
          }
        }
      }
    }

    // 4. Advance Projectiles & Resolve Collisions (including physical Bulwark Wall, Building & World Obstacle Blocking!)
    for (let i = entities.projectiles.length - 1; i >= 0; i--) {
      const p = entities.projectiles[i];
      p.life -= safeDt;
      if (p.splashRadius > 2.5) {
        p.vy -= 14.5 * safeDt;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;
      p.mesh.position.set(p.x, p.y, p.z);

      let hit = false;
      const groundY = getTerrainHeight(p.x, p.z);

      // Solid static world obstacles (mesas, rocks, wrecks, outpost bunkers, raider camp barricades) block ALL projectiles
      for (const col of this.sim.worldColliders) {
        if (pointHitsStaticCollider(p.x, p.y, p.z, col)) {
          hit = true;
          if (p.splashRadius <= 0) {
            entities.spawnExplosion(p.x, p.y, p.z, 1.0, 0xdba86e);
          }
          break;
        }
      }

      if (!hit && p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const hitRadius = ENEMY_COLLISION_RADIUS[e.kind] * (e.isBoss ? 1.3 : 1.0) + 0.55;
          const d = Math.hypot(p.x - e.x, p.y - (e.y + 1.35), p.z - e.z);
          if (d < hitRadius) {
            hit = true;
            if (p.splashRadius <= 0) {
              this.applyDamageToEnemy(e, p.damage, cb);
            }
            break;
          }
        }
      } else if (!hit) {
        const local = this.sim.worldToLocal(p.x, p.y, p.z);
        const hitModule = hitTestDeckModules(this.sim, local.lx, local.ly, local.lz);
        if (hitModule) {
          hit = true;
          const res = this.sim.damageModule(hitModule.id, p.damage);
          if (res.wasWall) {
            entities.spawnExplosion(p.x, p.y, p.z, 1.4, 0xffe082);
            cb.onWallBlock();
          } else {
            entities.spawnExplosion(p.x, p.y, p.z, 2.2, 0xff7b24);
          }
        } else {
          const dPlayer = Math.hypot(p.x - playerPos.x, p.y - (playerPos.y + 1.1), p.z - playerPos.z);
          if (dPlayer < 1.35) {
            hit = true;
            this.sim.damagePlayer(p.damage);
            cb.onPlayerDamaged();
          } else {
            const halfW = getDeckHalfWidth(crawler.cols);
            const halfL = getDeckHalfLength(crawler.rows);
            if (Math.abs(local.lx) < halfW && Math.abs(local.lz) < halfL && local.ly > 0 && local.ly < DECK_HEIGHT) {
              hit = true;
              this.sim.damageCrawlerHull(p.damage);
              entities.spawnExplosion(p.x, p.y, p.z, 2.0, 0xff9b42);
            }
          }
        }
      }

      if (p.y <= groundY) {
        hit = true;
      }

      if (hit || p.life <= 0) {
        if (hit && p.splashRadius > 0) {
          entities.spawnExplosion(p.x, Math.max(p.y, groundY + 0.5), p.z, Math.max(2.0, p.splashRadius * 0.65), 0xff7315);
          cb.onExplosion();
          for (const e of this.enemies) {
            if (e.state === 'dead') continue;
            const d = Math.hypot(e.x - p.x, e.z - p.z);
            if (d <= p.splashRadius) {
              const falloff = 1 - (d / p.splashRadius) * 0.45;
              this.applyDamageToEnemy(e, p.damage * falloff, cb);
            }
          }
        }
        entities.removeProjectile(i);
      }
    }
  }

  private applyDamageToEnemy(e: EnemyState, dmg: number, cb: CombatCallbacks): void {
    e.hp -= dmg;
    e.hitFlash = 1.0;
    e.state = 'chase';
    cb.onHitMarker();
    if (e.hp <= 0) {
      e.state = 'dead';
      this.sim.registerEnemyDefeated(e.kind, Boolean(e.isBoss), e.bossTitle);
      if (e.poiId) {
        const remaining = this.enemies.filter((other) => other.poiId === e.poiId && other.state !== 'dead').length;
        if (remaining === 0) {
          const poi = this.sim.pois.find((p) => p.id === e.poiId);
          if (poi && this.sim.markPOICleared(poi.id)) {
            cb.onPOICleared?.(poi.name);
          }
        }
      }
    }
  }
}
