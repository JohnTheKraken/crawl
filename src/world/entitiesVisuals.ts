import * as THREE from 'three';
import { getTerrainHeight } from '../game/terrain';
import { EnemyState, HarvestNode } from '../game/types';
import { ProceduralTextureSet } from './textures';

export interface ProjectileVisual {
  mesh: THREE.Mesh;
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
}

interface ExplosionFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface EntitiesVisuals {
  syncNodes(nodes: HarvestNode[], dt: number): void;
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
  projectiles: ProjectileVisual[];
  updateFX(dt: number): void;
  removeProjectile(idx: number): void;
}

export function createEntitiesVisuals(scene: THREE.Scene, textures: ProceduralTextureSet): EntitiesVisuals {
  const nodeGroup = new THREE.Group();
  const enemyGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  scene.add(nodeGroup, enemyGroup, fxGroup);

  const nodeMeshes = new Map<string, THREE.Group>();
  const enemyMeshes = new Map<string, THREE.Group>();
  const projectiles: ProjectileVisual[] = [];
  const explosions: ExplosionFX[] = [];

  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rustPlate, roughness: 0.78, metalness: 0.5 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x996b3d, roughness: 0.88, metalness: 0.05 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0x8ea9ba, roughness: 0.32, metalness: 0.86 });
  const clothMat = new THREE.MeshStandardMaterial({ map: textures.canvasTarp, color: 0xe6d3b3, roughness: 0.92 });
  const fuelMat = new THREE.MeshStandardMaterial({ color: 0xe6a825, roughness: 0.45, metalness: 0.35 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2ba4dc, roughness: 0.35, metalness: 0.25 });
  const relicMat = new THREE.MeshStandardMaterial({
    color: 0xffd75e,
    emissive: 0xb87710,
    roughness: 0.25,
    metalness: 0.85,
  });

  function createNodeMesh(node: HarvestNode): THREE.Group {
    const g = new THREE.Group();
    const y = getTerrainHeight(node.x, node.z);
    g.position.set(node.x, y, node.z);

    if (node.kind === 'scrap') {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 1.4), rustMat);
      p1.position.set(0, 0.45, 0);
      p1.rotation.y = 0.4;
      p1.castShadow = true;
      g.add(p1);
      const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.2, 8), rustMat);
      p2.rotation.z = Math.PI / 2;
      p2.position.set(0.4, 0.95, 0.2);
      g.add(p2);
    } else if (node.kind === 'timber') {
      for (let i = 0; i < 4; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.26, 0.42), timberMat);
        plank.position.set((i % 2 - 0.5) * 0.45, 0.2 + Math.floor(i / 2) * 0.28, (i % 3 - 1) * 0.25);
        plank.rotation.y = 0.25 + i * 0.12;
        plank.castShadow = true;
        g.add(plank);
      }
    } else if (node.kind === 'alloy') {
      for (const [dx, dy, dz] of [[-0.45, 0.3, 0], [0.45, 0.3, 0.15], [0, 0.8, 0.05]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 1.35), alloyMat);
        bar.position.set(dx, dy, dz);
        bar.rotation.y = 0.3;
        bar.castShadow = true;
        g.add(bar);
      }
    } else if (node.kind === 'cloth') {
      for (const [dx, dz, rot] of [[-0.45, 0, 0.2], [0.45, 0.2, -0.35], [0, -0.45, 1.1]]) {
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.55, 10), clothMat);
        roll.rotation.z = Math.PI / 2;
        roll.rotation.y = rot;
        roll.position.set(dx, 0.36, dz);
        roll.castShadow = true;
        g.add(roll);
      }
    } else if (node.kind === 'fuel') {
      for (const [dx, dz] of [[-0.45, 0], [0.45, 0.2], [0, -0.5]]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 10), fuelMat);
        drum.position.set(dx, 0.65, dz);
        drum.castShadow = true;
        g.add(drum);
      }
    } else if (node.kind === 'water') {
      const cistern = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 1.45, 10), waterMat);
      cistern.position.y = 0.72;
      cistern.castShadow = true;
      g.add(cistern);
    } else if (node.kind === 'relic') {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), relicMat);
      core.position.y = 1.45;
      core.castShadow = true;
      g.add(core);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 7.5, 6),
        new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.38 }),
      );
      beam.position.y = 4.2;
      g.add(beam);
    }

    // Subtle colored ground ring so loot stays readable across sandy dunes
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
                  : 0xffe066;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.7, 16),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    g.add(ring);

    return g;
  }

  function createEnemyMesh(enemy: EnemyState): THREE.Group {
    const g = new THREE.Group();

    if (enemy.kind === 'raider') {
      // Wasteland Raider Marauder (Red hood/scarf, scrap armor, desert rifle)
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.48, 1.35, 8),
        new THREE.MeshStandardMaterial({ color: 0x8c2f23, roughness: 0.85 }),
      );
      body.position.y = 1.05;
      body.castShadow = true;
      g.add(body);

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x3d3632, roughness: 0.7 }),
      );
      head.position.y = 1.95;
      g.add(head);

      const goggles = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.14, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xff9f1c }),
      );
      goggles.position.set(0, 1.98, -0.26);
      g.add(goggles);

      const rifle = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.16, 1.35),
        new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.7 }),
      );
      rifle.position.set(0.36, 1.35, -0.55);
      g.add(rifle);
    } else if (enemy.kind === 'skiff') {
      // Fast Spiked Raider Sand-Skiff Desert Buggy
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 4.8), rustMat);
      chassis.position.y = 1.05;
      chassis.castShadow = true;
      g.add(chassis);

      const cage = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 1.1, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x992b1f, roughness: 0.75 }),
      );
      cage.position.set(0, 2.0, 0.2);
      cage.castShadow = true;
      g.add(cage);

      const turret = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 2.1, 6),
        new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.7 }),
      );
      turret.rotation.x = Math.PI / 2;
      turret.position.set(0, 2.7, -0.9);
      g.add(turret);

      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.9 });
      for (const [wx, wz] of [[-1.45, -1.5], [1.45, -1.5], [-1.45, 1.5], [1.45, 1.5]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.45, 10), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.68, wz);
        g.add(w);
      }
    } else if (enemy.kind === 'stalker') {
      // Chitinous 6-Legged Dune Stalker Desert Predator
      const chitinMat = new THREE.MeshStandardMaterial({ color: 0x4b3526, roughness: 0.55, metalness: 0.2 });
      const carapace = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), chitinMat);
      carapace.scale.set(1.0, 0.65, 1.55);
      carapace.position.y = 1.15;
      carapace.castShadow = true;
      g.add(carapace);

      const eyes = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.25, 0.35),
        new THREE.MeshBasicMaterial({ color: 0xffb703 }),
      );
      eyes.position.set(0, 1.25, -1.55);
      g.add(eyes);

      for (let side of [-1, 1]) {
        for (let l = -1; l <= 1; l++) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 0.2), chitinMat);
          leg.position.set(side * 1.25, 0.75, l * 0.85);
          leg.rotation.z = -side * 0.55;
          g.add(leg);
        }
      }
    } else if (enemy.kind === 'wurm') {
      // Apex Segmented Sand Wurm Leviathan
      const skinMat = new THREE.MeshStandardMaterial({ color: 0x73492e, roughness: 0.8 });
      for (let seg = 0; seg < 6; seg++) {
        const rad = 2.1 - seg * 0.22;
        const ring = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 10), skinMat);
        ring.position.set(0, 1.8 + Math.sin(seg * 0.8) * 1.1, seg * 2.3);
        ring.castShadow = true;
        g.add(ring);
      }
      const maw = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.35, 8, 12),
        new THREE.MeshBasicMaterial({ color: 0xff5a26 }),
      );
      maw.position.set(0, 1.9, -1.8);
      g.add(maw);
    }

    return g;
  }

  let clock = 0;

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
        if (!node.harvested && node.kind === 'relic') {
          mesh.children[0].rotation.y += dt * 1.6;
          mesh.children[0].position.y = 1.45 + Math.sin(clock * 2.8) * 0.22;
        }
      }
    },

    syncEnemies(enemies: EnemyState[], dt: number) {
      const aliveIds = new Set<string>();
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

        // Subtle locomotion bob
        if (e.kind === 'stalker') {
          mesh.position.y += Math.abs(Math.sin(clock * 10 + e.x)) * 0.25;
        } else if (e.kind === 'wurm') {
          mesh.position.y += Math.sin(clock * 3.5) * 0.6;
        }

        // Hit flash pulse
        if (e.hitFlash > 0) {
          mesh.scale.setScalar(1.0 + e.hitFlash * 0.14);
        } else {
          mesh.scale.setScalar(1.0);
        }
      }

      for (const [id, mesh] of enemyMeshes.entries()) {
        if (!aliveIds.has(id)) {
          enemyGroup.remove(mesh);
          enemyMeshes.delete(id);
        }
      }
      void dt;
    },

    spawnProjectile(opts) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(opts.radius, 8, 8),
        new THREE.MeshBasicMaterial({ color: opts.color }),
      );
      mesh.position.set(opts.x, opts.y, opts.z);
      fxGroup.add(mesh);

      const proj: ProjectileVisual = {
        mesh,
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
      };
      projectiles.push(proj);
      return proj;
    },

    removeProjectile(idx: number) {
      const p = projectiles[idx];
      if (!p) return;
      fxGroup.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
      projectiles.splice(idx, 1);
    },

    spawnExplosion(x: number, y: number, z: number, scale = 4.5, color = 0xff7b24) {
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.0, 1),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
      );
      mesh.position.set(x, y, z);
      fxGroup.add(mesh);
      explosions.push({ mesh, life: 0, maxLife: 0.48, maxScale: scale });
    },

    updateFX(dt: number) {
      for (let i = explosions.length - 1; i >= 0; i--) {
        const ex = explosions[i];
        ex.life += dt;
        if (ex.life >= ex.maxLife) {
          fxGroup.remove(ex.mesh);
          (ex.mesh.material as THREE.Material).dispose();
          explosions.splice(i, 1);
          continue;
        }
        const t = ex.life / ex.maxLife;
        ex.mesh.scale.setScalar(0.5 + t * ex.maxScale);
        (ex.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      }
    },
  };
}
