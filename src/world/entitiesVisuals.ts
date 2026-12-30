import * as THREE from 'three';
import { DeployedBackpack } from '../game/inventory';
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
  projectiles: ProjectileVisual[];
  updateFX(dt: number): void;
  removeProjectile(idx: number): void;
}

export function createEntitiesVisuals(scene: THREE.Scene, textures: ProceduralTextureSet): EntitiesVisuals {
  const nodeGroup = new THREE.Group();
  const packGroup = new THREE.Group();
  const enemyGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  scene.add(nodeGroup, packGroup, enemyGroup, fxGroup);

  const nodeMeshes = new Map<string, THREE.Group>();
  const packMeshes = new Map<string, THREE.Group>();
  const enemyMeshes = new Map<string, THREE.Group>();
  const projectiles: ProjectileVisual[] = [];
  const explosions: ExplosionFX[] = [];

  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rustPlate, roughness: 0.78, metalness: 0.5 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x996b3d, roughness: 0.88, metalness: 0.05 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0x8ea9ba, roughness: 0.32, metalness: 0.86 });
  const clothMat = new THREE.MeshStandardMaterial({ map: textures.canvasTarp, color: 0xe6d3b3, roughness: 0.92 });
  const fuelMat = new THREE.MeshStandardMaterial({ color: 0xe6a825, roughness: 0.45, metalness: 0.35 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2ba4dc, roughness: 0.35, metalness: 0.25 });
  const foodMat = new THREE.MeshStandardMaterial({ color: 0xc97b42, roughness: 0.84, metalness: 0.08 });
  const jerkyMat = new THREE.MeshStandardMaterial({ color: 0x7d3622, roughness: 0.9, metalness: 0.04 });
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
    } else if (node.kind === 'food') {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.95, 1.15), foodMat);
      crate.position.set(-0.2, 0.48, 0);
      crate.rotation.y = 0.25;
      crate.castShadow = true;
      g.add(crate);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.65, 0.8), jerkyMat);
      pack.position.set(0.55, 0.34, 0.35);
      pack.rotation.y = -0.35;
      pack.castShadow = true;
      g.add(pack);
      const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.65, 8), clothMat);
      sack.position.set(-0.15, 1.25, -0.05);
      g.add(sack);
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
                  : node.kind === 'food'
                    ? 0xe69d5c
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

  const hpBars = new Map<string, { barBg: THREE.Mesh; barFill: THREE.Mesh }>();

  function createEnemyMesh(enemy: EnemyState): THREE.Group {
    const g = new THREE.Group();
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.55, metalness: 0.75 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4a3425, roughness: 0.88 });
    const crimsonCloth = new THREE.MeshStandardMaterial({ color: 0x992e22, roughness: 0.85 });

    if (enemy.kind === 'raider') {
      // Articulated Wasteland Raider Marauder (boots, legs, armored vest, cloak, arms, helmet + glowing visor, rifle)
      for (const lx of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.82, 0.24), leatherMat);
        leg.position.set(lx, 0.41, 0);
        leg.castShadow = true;
        g.add(leg);
      }
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.42), crimsonCloth);
      torso.position.set(0, 1.18, 0);
      torso.castShadow = true;
      g.add(torso);

      const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.48), darkMetal);
      chestPlate.position.set(0, 1.24, -0.02);
      g.add(chestPlate);

      const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.08), crimsonCloth);
      cloak.position.set(0, 1.05, 0.26);
      cloak.rotation.x = 0.14;
      g.add(cloak);

      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), leatherMat);
      shoulderL.position.set(-0.44, 1.22, -0.14);
      shoulderL.rotation.x = 0.55;
      g.add(shoulderL);

      const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), leatherMat);
      shoulderR.position.set(0.42, 1.22, -0.2);
      shoulderR.rotation.x = 0.85;
      g.add(shoulderR);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), darkMetal);
      head.position.set(0, 1.82, 0);
      head.castShadow = true;
      g.add(head);

      const goggles = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.12, 0.16),
        new THREE.MeshBasicMaterial({ color: 0xffa62b }),
      );
      goggles.position.set(0, 1.84, -0.22);
      g.add(goggles);

      const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 1.25), darkMetal);
      rifle.position.set(0.34, 1.28, -0.68);
      g.add(rifle);
    } else if (enemy.kind === 'skiff') {
      // Tight, Grounded Spiked Raider Sand-Skiff Desert Buggy
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 4.7), rustMat);
      body.position.set(0, 0.98, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 1.7), crimsonCloth);
      hood.position.set(0, 1.48, -1.35);
      hood.rotation.x = 0.14;
      hood.castShadow = true;
      g.add(hood);

      // Front Ramming Bumper + Spikes
      const ram = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 0.35), darkMetal);
      ram.position.set(0, 0.85, -2.5);
      g.add(ram);
      for (const sx of [-1.05, 0, 1.05]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 5), darkMetal);
        spike.rotation.x = -Math.PI / 2;
        spike.position.set(sx, 0.85, -2.95);
        g.add(spike);
      }

      // Open Roll Cage & Gunner
      for (const [rx, rz] of [[-1.05, -0.3], [1.05, -0.3], [-1.05, 1.6], [1.05, 1.6]]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 6), darkMetal);
        bar.position.set(rx, 2.0, rz);
        g.add(bar);
      }
      const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 2.0), crimsonCloth);
      roofFrame.position.set(0, 2.65, 0.65);
      g.add(roofFrame);

      const gunner = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.0, 8), leatherMat);
      gunner.position.set(0, 1.95, 0.65);
      g.add(gunner);

      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 8), darkMetal);
      turret.rotation.x = Math.PI / 2;
      turret.position.set(0, 2.85, -0.55);
      g.add(turret);

      const headlights = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.2, 0.12),
        new THREE.MeshBasicMaterial({ color: 0xffd166 }),
      );
      headlights.position.set(0, 1.15, -2.38);
      g.add(headlights);

      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.92 });
      for (const [wx, wz] of [[-1.45, -1.55], [1.45, -1.55], [-1.45, 1.55], [1.45, 1.55]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 12), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.7, wz);
        w.castShadow = true;
        g.add(w);
      }
    } else if (enemy.kind === 'stalker') {
      // Grounded Chitinous 6-Legged Dune Stalker with Mandibles & Armored Abdomen
      const chitinMat = new THREE.MeshStandardMaterial({ color: 0x4b3526, roughness: 0.52, metalness: 0.25 });
      const plateMat = new THREE.MeshStandardMaterial({ color: 0x6b4b34, roughness: 0.6 });

      const thorax = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), chitinMat);
      thorax.scale.set(1.0, 0.62, 1.25);
      thorax.position.set(0, 0.95, -0.2);
      thorax.castShadow = true;
      g.add(thorax);

      const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), plateMat);
      abdomen.scale.set(0.9, 0.7, 1.35);
      abdomen.position.set(0, 1.05, 1.25);
      abdomen.castShadow = true;
      g.add(abdomen);

      // Glowing Eye Cluster & Curved Mandibles
      const eyes = new THREE.Mesh(
        new THREE.BoxGeometry(0.78, 0.22, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xffb703 }),
      );
      eyes.position.set(0, 1.08, -1.35);
      g.add(eyes);

      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.75, 5), darkMetal);
        fang.rotation.x = -Math.PI / 2;
        fang.rotation.z = side * 0.25;
        fang.position.set(side * 0.42, 0.78, -1.6);
        g.add(fang);

        for (let l = -1; l <= 1; l++) {
          // Upper femur + grounded lower tibia
          const upper = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.18, 0.2), chitinMat);
          upper.position.set(side * 1.05, 0.95, l * 0.85);
          upper.rotation.z = side * 0.28;
          g.add(upper);

          const lower = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.18), plateMat);
          lower.position.set(side * 1.52, 0.48, l * 0.85);
          lower.rotation.z = -side * 0.18;
          g.add(lower);
        }
      }
    } else if (enemy.kind === 'wurm') {
      // Apex Armored Segmented Sand Wurm with Dorsal Spines & Glowing Maw
      const skinMat = new THREE.MeshStandardMaterial({ color: 0x73492e, roughness: 0.78 });
      const spineMat = new THREE.MeshStandardMaterial({ color: 0x3b271b, roughness: 0.65 });
      for (let seg = 0; seg < 7; seg++) {
        const rad = 2.15 - seg * 0.2;
        const ring = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), skinMat);
        const sy = Math.max(rad * 0.75, 1.85 + Math.sin(seg * 0.8) * 0.85);
        ring.position.set(0, sy, seg * 2.15);
        ring.castShadow = true;
        g.add(ring);

        const spine = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 5), spineMat);
        spine.position.set(0, sy + rad * 0.95, seg * 2.15);
        g.add(spine);
      }
      const maw = new THREE.Mesh(
        new THREE.TorusGeometry(1.55, 0.38, 8, 14),
        new THREE.MeshBasicMaterial({ color: 0xff5a26 }),
      );
      maw.position.set(0, 1.9, -1.75);
      g.add(maw);
    }

    // Distinct Glowing Warlord/Champion Crest above Boss enemies so POI leaders stand out unmistakably!
    if (enemy.isBoss) {
      const crestY = enemy.kind === 'skiff' ? 3.5 : enemy.kind === 'wurm' ? 4.8 : 2.35;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(enemy.kind === 'skiff' ? 1.15 : 0.62, 0.09, 6, 14),
        new THREE.MeshBasicMaterial({ color: 0xffc83b }),
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, crestY, 0);
      g.add(halo);

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshBasicMaterial({ color: 0xff4230 }),
      );
      diamond.position.set(0, crestY + 0.55, 0);
      g.add(diamond);
    }

    // Crisp World-Space Floating HP Bar (shown once enemy takes damage, always shown for Bosses)
    const barY = (enemy.kind === 'wurm' ? 5.2 : enemy.kind === 'skiff' ? 3.8 : 2.55) + (enemy.isBoss ? 1.05 : 0);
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
    const tierColor =
      dp.backpack.tier === 'expedition' ? 0xb5892b : dp.backpack.tier === 'hauler' ? 0x2f6e5e : 0x876a49;
    const canvasMat = new THREE.MeshStandardMaterial({
      map: textures.canvasTarp,
      color: tierColor,
      roughness: 0.9,
    });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.85 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: 0xc99c3c, roughness: 0.35, metalness: 0.8 });

    // Main padded tactical rucksack body (slightly tilted back as if resting upright on the sand)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.42), canvasMat);
    body.position.set(0, 0.42, 0);
    body.rotation.x = -0.14;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Top folding flap lid + brass buckle clasp
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.46), leatherMat);
    lid.position.set(0, 0.84, -0.05);
    lid.rotation.x = -0.14;
    lid.castShadow = true;
    g.add(lid);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), buckleMat);
    buckle.position.set(0, 0.68, -0.26);
    g.add(buckle);

    // Side utility pouches
    for (const sx of [-0.41, 0.41]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.28), leatherMat);
      pouch.position.set(sx, 0.34, 0.02);
      pouch.castShadow = true;
      g.add(pouch);
    }

    // Rolled desert bedroll strapped across the top
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.72, 10), clothMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.96, 0.04);
    roll.castShadow = true;
    g.add(roll);

    // Dual leather shoulder straps along the back
    for (const sx of [-0.2, 0.2]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.06), leatherMat);
      strap.position.set(sx, 0.42, 0.23);
      strap.rotation.x = -0.14;
      g.add(strap);
    }

    // Subtle ground highlight ring so deployed packs are unmistakable on dunes & deck
    const ringColor = dp.backpack.tier === 'expedition' ? 0xffd75e : dp.backpack.tier === 'hauler' ? 0x38e2b5 : 0xf0a43b;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 18),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);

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
          mesh.position.y += Math.abs(Math.sin(clock * 10 + e.x)) * 0.18;
        } else if (e.kind === 'wurm') {
          mesh.position.y += Math.sin(clock * 3.5) * 0.35;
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
          hpBars.delete(id);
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
