import * as THREE from 'three';
import { DeployedBackpack } from '../game/inventory';
import { getTerrainHeight } from '../game/terrain';
import { EnemyKind, EnemyState, HarvestNode } from '../game/types';
import { GameAssets, ModelKey } from './assetLoader';
import { ProceduralTextureSet } from './textures';
import { VfxSystem } from './vfxSystem';

export interface ProjectileVisual {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fromPlayer: boolean;
  damage: number;
  splashRadius: number;
  life: number;
  color: number;
  trailTimer: number;
}

export interface EntitiesVisuals {
  syncNodes(nodes: HarvestNode[], dt: number): void;
  syncBackpacks(packs: DeployedBackpack[], dt: number): void;
  syncEnemies(enemies: EnemyState[], dt: number): void;
  spawnProjectile(opts: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    fromPlayer: boolean;
    damage: number;
    splashRadius: number;
    color: number;
    radius: number;
  }): ProjectileVisual;
  spawnExplosion(x: number, y: number, z: number, scale?: number, color?: number): void;
  spawnSparks(
    x: number,
    y: number,
    z: number,
    opts?: { count?: number; color?: number; speed?: number; size?: number; life?: number },
  ): void;
  projectiles: ProjectileVisual[];
  updateFX(dt: number): void;
  removeProjectile(idx: number): void;
}

const NODE_MODEL_KEY: Record<HarvestNode['kind'], ModelKey> = {
  scrap: 'node_scrap',
  timber: 'node_timber',
  alloy: 'node_alloy',
  cloth: 'node_cloth',
  fuel: 'node_fuel',
  water: 'node_water',
  food: 'node_food',
  relic: 'node_relic',
};

const ENEMY_MODEL_KEY: Record<EnemyKind, ModelKey> = {
  raider: 'enemy_raider',
  skiff: 'enemy_skiff',
  stalker: 'enemy_stalker',
  wurm: 'enemy_wurm',
};

export function createEntitiesVisuals(
  scene: THREE.Scene,
  _textures: ProceduralTextureSet,
  assets: GameAssets,
  vfx: VfxSystem,
): EntitiesVisuals {
  const nodeGroup = new THREE.Group();
  const packGroup = new THREE.Group();
  const enemyGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  scene.add(nodeGroup, packGroup, enemyGroup, fxGroup);

  const nodeMeshes = new Map<string, THREE.Group>();
  const packMeshes = new Map<string, THREE.Group>();
  const enemyMeshes = new Map<string, THREE.Group>();
  const bossCrests = new Map<string, THREE.Object3D>();
  const projectiles: ProjectileVisual[] = [];
  const hpBars = new Map<string, { barBg: THREE.Mesh; barFill: THREE.Mesh }>();

  const tracerCoreGeo = new THREE.CylinderGeometry(0.14, 0.08, 1.0, 8);
  tracerCoreGeo.rotateX(Math.PI / 2);

  function createNodeMesh(node: HarvestNode): THREE.Group {
    const g = new THREE.Group();
    const y = getTerrainHeight(node.x, node.z);
    g.position.set(node.x, y, node.z);

    const model = assets.cloneModel(NODE_MODEL_KEY[node.kind]);
    if (model) {
      g.add(model);
    } else {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.0, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xb87a3d, roughness: 0.7 }),
      );
      fallback.position.y = 0.5;
      g.add(fallback);
    }

    if (node.kind === 'relic') {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.24, 9.0, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffe066,
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      beam.position.y = 4.6;
      g.add(beam);
    }

    // Readable glowing ground ring across sandy dunes
    const ringColor =
      node.kind === 'scrap'
        ? 0xd68942
        : node.kind === 'timber'
          ? 0xc48b52
          : node.kind === 'alloy'
            ? 0x8ad4ff
            : node.kind === 'cloth'
              ? 0xf2e1c4
              : node.kind === 'fuel'
                ? 0xf4c430
                : node.kind === 'water'
                  ? 0x3ec6ff
                  : node.kind === 'food'
                    ? 0xe69d5c
                    : 0xffe066;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.72, 20),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    g.add(ring);

    return g;
  }

  function createEnemyMesh(enemy: EnemyState): THREE.Group {
    const g = new THREE.Group();

    const model = assets.cloneModel(ENEMY_MODEL_KEY[enemy.kind]);
    if (model) {
      g.add(model);
    } else {
      const fallback = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.5, 1.2, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x8f2d22, roughness: 0.7 }),
      );
      fallback.position.y = 1.0;
      g.add(fallback);
    }

    // Ornate Blender Warlord Champion Crest above Boss enemies
    if (enemy.isBoss) {
      const crestY = enemy.kind === 'skiff' ? 3.7 : enemy.kind === 'wurm' ? 5.2 : 2.55;
      const crest = assets.cloneModel('enemy_boss_crest', { castShadow: false, receiveShadow: false });
      if (crest) {
        crest.position.set(0, crestY, 0);
        if (enemy.kind === 'skiff' || enemy.kind === 'wurm') {
          crest.scale.setScalar(1.45);
        }
        g.add(crest);
        bossCrests.set(enemy.id, crest);
      }
    }

    // World-Space Floating HP Bar (shown once damaged, always shown for Bosses)
    const barY = (enemy.kind === 'wurm' ? 5.6 : enemy.kind === 'skiff' ? 4.2 : 2.8) + (enemy.isBoss ? 1.1 : 0);
    const barW = (enemy.kind === 'wurm' ? 4.2 : enemy.kind === 'skiff' ? 2.8 : 1.6) * (enemy.isBoss ? 1.45 : 1.0);
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(barW, enemy.isBoss ? 0.3 : 0.22),
      new THREE.MeshBasicMaterial({ color: 0x1a120d, side: THREE.DoubleSide }),
    );
    barBg.position.set(0, barY, 0);
    barBg.visible = Boolean(enemy.isBoss);
    g.add(barBg);

    const barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(barW - 0.08, enemy.isBoss ? 0.2 : 0.14),
      new THREE.MeshBasicMaterial({ color: enemy.isBoss ? 0xffb703 : 0xff4d36, side: THREE.DoubleSide }),
    );
    barFill.position.set(0, barY, 0.02);
    barFill.visible = Boolean(enemy.isBoss);
    g.add(barFill);

    hpBars.set(enemy.id, { barBg, barFill });
    return g;
  }

  function createBackpackMesh(dp: DeployedBackpack): THREE.Group {
    const g = new THREE.Group();
    const key: ModelKey =
      dp.backpack.tier === 'expedition'
        ? 'backpack_expedition'
        : dp.backpack.tier === 'hauler'
          ? 'backpack_hauler'
          : 'backpack_scavenger';
    const model = assets.cloneModel(key);
    if (model) {
      g.add(model);
    }

    const ringColor = dp.backpack.tier === 'expedition' ? 0xffd75e : dp.backpack.tier === 'hauler' ? 0x38e2b5 : 0xf0a43b;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 20),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);

    return g;
  }

  let clock = 0;
  let dustTimer = 0;

  return {
    projectiles,

    syncNodes(nodes: HarvestNode[], dt: number) {
      clock += dt;
      for (const node of nodes) {
        let mesh = nodeMeshes.get(node.id);
        if (!mesh) {
          mesh = createNodeMesh(node);
          nodeMeshes.set(node.id, mesh);
          nodeGroup.add(mesh);
        }
        mesh.visible = !node.harvested;
        if (!node.harvested && node.kind === 'relic' && mesh.children[0]) {
          mesh.children[0].rotation.y += dt * 1.4;
          mesh.children[0].position.y = Math.sin(clock * 2.6) * 0.18;
        }
      }
    },

    syncBackpacks(packs: DeployedBackpack[], _dt: number) {
      const activeIds = new Set<string>();
      for (const dp of packs) {
        const key = `${dp.backpack.id}:${dp.backpack.tier}`;
        activeIds.add(key);
        let mesh = packMeshes.get(key);
        if (!mesh) {
          mesh = createBackpackMesh(dp);
          packMeshes.set(key, mesh);
          packGroup.add(mesh);
        }
        mesh.position.set(dp.x, dp.y, dp.z);
        mesh.rotation.y = dp.yaw;
      }

      for (const [key, mesh] of packMeshes.entries()) {
        if (!activeIds.has(key)) {
          packGroup.remove(mesh);
          packMeshes.delete(key);
        }
      }
    },

    syncEnemies(enemies: EnemyState[], dt: number) {
      const aliveIds = new Set<string>();
      dustTimer += dt;
      const emitDust = dustTimer >= 0.22;
      if (emitDust) dustTimer = 0;

      for (const e of enemies) {
        if (e.state === 'dead') continue;
        aliveIds.add(e.id);
        let mesh = enemyMeshes.get(e.id);
        if (!mesh) {
          mesh = createEnemyMesh(e);
          enemyMeshes.set(e.id, mesh);
          enemyGroup.add(mesh);
        }
        mesh.position.set(e.x, e.y, e.z);
        mesh.rotation.y = e.yaw;

        if (e.kind === 'stalker') {
          mesh.position.y += Math.abs(Math.sin(clock * 10 + e.x)) * 0.16;
        } else if (e.kind === 'wurm') {
          mesh.position.y += Math.sin(clock * 3.5) * 0.35;
        } else if (e.kind === 'raider' && e.state !== 'patrol') {
          mesh.position.y += Math.abs(Math.sin(clock * 9 + e.x)) * 0.08;
        }

        // Kick up Blender volumetric sand dust trails behind racing Skiffs & burrowing Wurms!
        if (emitDust && (e.kind === 'skiff' || e.kind === 'wurm') && e.state !== 'patrol') {
          const backX = Math.sin(e.yaw) * (e.kind === 'wurm' ? 3.5 : 2.6);
          const backZ = Math.cos(e.yaw) * (e.kind === 'wurm' ? 3.5 : 2.6);
          vfx.spawnSmoke(
            e.x + backX + (Math.random() - 0.5) * 1.4,
            e.y + 0.65,
            e.z + backZ + (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.5) * 1.5,
            1.4 + Math.random() * 1.0,
            (Math.random() - 0.5) * 1.5,
            {
              color: 0xd9a870,
              startScale: e.kind === 'wurm' ? 3.2 : 1.7,
              endScale: e.kind === 'wurm' ? 6.8 : 4.2,
              life: 1.25,
              opacity: 0.42,
            },
          );
        }

        const crest = bossCrests.get(e.id);
        if (crest) {
          crest.rotation.y += dt * 1.8;
        }

        const baseScale = e.isBoss ? 1.32 : 1.0;
        if (e.hitFlash > 0) {
          mesh.scale.setScalar(baseScale * (1.0 + e.hitFlash * 0.12));
        } else {
          mesh.scale.setScalar(baseScale);
        }

        const bar = hpBars.get(e.id);
        if (bar) {
          const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
          const showBar = Boolean(e.isBoss) || ratio < 0.999;
          bar.barBg.visible = showBar;
          bar.barFill.visible = showBar;
          if (showBar) {
            bar.barFill.scale.x = Math.max(0.02, ratio);
          }
        }
      }

      for (const [id, mesh] of enemyMeshes.entries()) {
        if (!aliveIds.has(id)) {
          enemyGroup.remove(mesh);
          enemyMeshes.delete(id);
          bossCrests.delete(id);
          hpBars.delete(id);
        }
      }
    },

    spawnProjectile(opts) {
      const boltGroup = new THREE.Group();
      const len = Math.max(0.95, opts.radius * 5.8);
      const core = new THREE.Mesh(
        tracerCoreGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      core.scale.set(opts.radius * 3.5, opts.radius * 3.5, len);
      boltGroup.add(core);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: assets.vfx.sparkStreak ?? undefined,
          color: opts.color,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      halo.scale.setScalar(Math.max(0.75, opts.radius * 5.4));
      boltGroup.add(halo);

      boltGroup.position.set(opts.x, opts.y, opts.z);
      boltGroup.lookAt(opts.x + opts.vx, opts.y + opts.vy, opts.z + opts.vz);
      fxGroup.add(boltGroup);

      const proj: ProjectileVisual = {
        mesh: boltGroup,
        x: opts.x,
        y: opts.y,
        z: opts.z,
        vx: opts.vx,
        vy: opts.vy,
        vz: opts.vz,
        fromPlayer: opts.fromPlayer,
        damage: opts.damage,
        splashRadius: opts.splashRadius,
        life: 3.5,
        color: opts.color,
        trailTimer: 0,
      };
      projectiles.push(proj);
      return proj;
    },

    removeProjectile(idx: number) {
      const p = projectiles[idx];
      if (!p) return;
      fxGroup.remove(p.mesh);
      p.mesh.traverse((child) => {
        const m = (child as THREE.Mesh).material;
        if (m) {
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else m.dispose();
        }
      });
      projectiles.splice(idx, 1);
    },

    spawnExplosion(x: number, y: number, z: number, scale = 4.5, color = 0xff7b24) {
      vfx.spawnExplosion(x, y, z, scale, color);
    },

    spawnSparks(x, y, z, opts) {
      vfx.spawnSparks(x, y, z, opts);
    },

    updateFX(dt: number) {
      // Orient projectiles along velocity & emit smoke/spark trails for artillery shells
      for (const p of projectiles) {
        p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
        if (p.splashRadius > 0.5) {
          p.trailTimer += dt;
          if (p.trailTimer >= 0.045) {
            p.trailTimer = 0;
            vfx.spawnSmoke(p.x, p.y, p.z, 0, 0.8, 0, {
              color: 0xb8a28c,
              startScale: 0.7,
              endScale: 2.2,
              life: 0.55,
              opacity: 0.36,
            });
          }
        }
      }
      vfx.update(dt);
    },
  };
}
