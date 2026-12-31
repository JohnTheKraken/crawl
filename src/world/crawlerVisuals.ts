import * as THREE from 'three';
import {
  BOW_APRON,
  CrawlerState,
  DECK_HEIGHT,
  getDeckHalfLength,
  getDeckHalfWidth,
  isModuleComplete,
  MODULE_DEFS,
  MODULE_SCALE,
  ModuleType,
  PlacedModule,
  RAMP_HALF_WIDTH,
  RAMP_LENGTH,
  TILE_SIZE,
} from '../game/types';
import { GameAssets, ModelKey } from './assetLoader';
import { ProceduralTextureSet } from './textures';
import { VfxSystem } from './vfxSystem';

export interface CannonVisualRef {
  moduleId: string;
  turretYawGroup: THREE.Group;
  barrelPitchGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  seatPoint: THREE.Object3D;
}

export interface CrawlerVisuals {
  root: THREE.Group;
  helmLocalPos: THREE.Vector3;
  cargoLockerLocalPos: THREE.Vector3;
  cannonRefs: Map<string, CannonVisualRef>;
  sync(
    crawler: CrawlerState,
    dt: number,
    buildMode: boolean,
    selectedCol: number,
    selectedRow: number,
    previewType: ModuleType,
    previewRotation: number,
  ): void;
  getCannonMuzzleWorld(moduleId: string): { pos: THREE.Vector3; dir: THREE.Vector3 } | null;
  getCannonSeatWorld(moduleId: string): THREE.Vector3 | null;
  setCannonAim(moduleId: string, localYaw: number, pitch: number): void;
}

const SIMPLE_MODULE_KEY: Partial<Record<ModuleType, ModelKey>> = {
  wall: 'mod_wall',
  house: 'mod_house',
  armory: 'mod_armory',
  smithy: 'mod_smithy',
  medbay: 'mod_medbay',
  refinery: 'mod_refinery',
  cargo: 'mod_cargo',
  solar: 'mod_solar',
};

export function createCrawlerVisuals(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  assets: GameAssets,
  vfx: VfxSystem,
): CrawlerVisuals {
  const root = new THREE.Group();
  scene.add(root);

  const chassisGroup = new THREE.Group();
  const plotPadsGroup = new THREE.Group();
  const modulesGroup = new THREE.Group();
  const gridOverlayGroup = new THREE.Group();
  root.add(chassisGroup, plotPadsGroup, modulesGroup, gridOverlayGroup);

  // Full 512px PBR Materials (Albedo + Roughness + Tangent-Space Normal Maps) for Crawler Hull, Deck & Roads
  const rustMat = assets.makePbrMaterial('metal_rust', { repeatX: 3, repeatY: 3, color: 0xebd0ba, metalness: 0.56, normalScale: 1.2 });
  const darkSteelMat = assets.makePbrMaterial('metal_gunmetal', { repeatX: 2, repeatY: 2, color: 0x6e757e, metalness: 0.76, normalScale: 0.95 });
  const streetMat = assets.makePbrMaterial('metal_gunmetal', { repeatX: 4, repeatY: 16, color: 0x5c626a, metalness: 0.52, normalScale: 0.85 });
  const streetStripeMat = new THREE.MeshBasicMaterial({ color: 0xd99b38, transparent: true, opacity: 0.72 });
  const hazardMat = assets.makePbrMaterial('metal_hazard', { repeatX: 4, repeatY: 1, metalness: 0.42, normalScale: 0.95 });
  const brassMat = assets.makePbrMaterial('metal_brass', { repeatX: 2, repeatY: 2, color: 0xf0d8a8, metalness: 0.84, normalScale: 0.75 });
  const treadMat = assets.makePbrMaterial('metal_tread', { repeatX: 1, repeatY: 5, metalness: 0.48, normalScale: 1.45 });

  const helmLocalPos = new THREE.Vector3(0, DECK_HEIGHT, -50);
  const cargoLockerLocalPos = new THREE.Vector3(10.5, DECK_HEIGHT, 40);
  const cannonRefs = new Map<string, CannonVisualRef>();
  const wheelMeshes: THREE.Object3D[] = [];
  const exhaustStacks: THREE.Vector3[] = [];
  const trackDustAnchors: THREE.Vector3[] = [];
  const sailMeshes: THREE.Object3D[] = [];
  const smithyForgeLocals: THREE.Vector3[] = [];

  let smokeTimer = 0;
  let treadDustTimer = 0;
  let emberTimer = 0;
  let builtCols = -1;
  let builtRows = -1;
  let builtModuleSignature = '';
  let lastBuildMode = false;
  let lastSelKey = '';

  function clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  function rebuildChassis(cols: number, rows: number) {
    clearGroup(chassisGroup);
    wheelMeshes.length = 0;
    exhaustStacks.length = 0;
    trackDustAnchors.length = 0;

    const halfW = getDeckHalfWidth(cols);
    const halfL = getDeckHalfLength(rows);
    const deckW = halfW * 2;
    const deckL = halfL * 2;
    const gridW = cols * TILE_SIZE;
    const gridL = rows * TILE_SIZE;
    const bowApron = BOW_APRON;

    // 1. MEGALITHIC STEEL MAIN DECK PLATE (512px PBR Diamond-Plate Grating + Normal & Roughness Maps!)
    const deckMat = assets.makePbrMaterial('metal_deck', {
      repeatX: Math.round(deckW / 6),
      repeatY: Math.round(deckL / 6),
      color: 0xd0d6dc,
      metalness: 0.62,
      normalScale: 1.35,
    });

    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 2.4, deckL), deckMat);
    mainDeck.position.set(0, DECK_HEIGHT - 1.2, 0);
    mainDeck.castShadow = true;
    mainDeck.receiveShadow = true;
    chassisGroup.add(mainDeck);

    // 1b. Broad City-Carrier Deck Avenues
    const streetW = 10.0;
    for (let c = 1; c < cols; c++) {
      const sx = -gridW / 2 + c * TILE_SIZE;
      const lane = new THREE.Mesh(new THREE.PlaneGeometry(streetW, deckL - 2.0), streetMat);
      lane.rotation.x = -Math.PI / 2;
      lane.position.set(sx, DECK_HEIGHT + 0.02, 0);
      lane.receiveShadow = true;
      chassisGroup.add(lane);

      for (const offset of [-0.35, 0.35]) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.22, deckL - 6.0), streetStripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(sx + offset, DECK_HEIGHT + 0.03, 0);
        chassisGroup.add(stripe);
      }
    }
    for (let r = 1; r < rows; r++) {
      const sz = -gridL / 2 + r * TILE_SIZE;
      const lane = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 2.0, streetW), streetMat);
      lane.rotation.x = -Math.PI / 2;
      lane.position.set(0, DECK_HEIGHT + 0.02, sz);
      lane.receiveShadow = true;
      chassisGroup.add(lane);

      for (const offset of [-0.35, 0.35]) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 6.0, 0.22), streetStripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(0, DECK_HEIGHT + 0.03, sz + offset);
        chassisGroup.add(stripe);
      }
    }
    const promW = 9.2;
    for (const side of [-1, 1]) {
      const sideProm = new THREE.Mesh(new THREE.PlaneGeometry(promW, deckL - 1.6), streetMat);
      sideProm.rotation.x = -Math.PI / 2;
      sideProm.position.set(side * (halfW - promW / 2 - 0.5), DECK_HEIGHT + 0.018, 0);
      sideProm.receiveShadow = true;
      chassisGroup.add(sideProm);

      const fbProm = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 1.6, promW), streetMat);
      fbProm.rotation.x = -Math.PI / 2;
      fbProm.position.set(0, DECK_HEIGHT + 0.018, side * (halfL - promW / 2 - 0.5));
      fbProm.receiveShadow = true;
      chassisGroup.add(fbProm);
    }

    // Forward Command Bridge Apron
    const apronW = Math.min(deckW, 44);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(apronW, 2.4, bowApron), rustMat);
    apron.position.set(0, DECK_HEIGHT - 1.2, -halfL - bowApron / 2);
    apron.castShadow = true;
    apron.receiveShadow = true;
    chassisGroup.add(apron);

    // Massive Front Hazard Ram-Bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(deckW + 3.6, 4.4, 3.2), hazardMat);
    bumper.position.set(0, DECK_HEIGHT - 1.6, -halfL - bowApron - 1.0);
    bumper.castShadow = true;
    chassisGroup.add(bumper);

    // Colossal Under-Deck Structural Hull Subframe
    const underbelly = new THREE.Mesh(new THREE.BoxGeometry(deckW * 0.74, 7.2, deckL * 0.88), darkSteelMat);
    underbelly.position.set(0, DECK_HEIGHT - 5.6, 0);
    underbelly.castShadow = true;
    chassisGroup.add(underbelly);

    // 2. TITANIC TWIN CATERPILLAR TRACK PODS WITH BLENDER BOGIE ROAD-WHEELS
    const trackWidth = 11.5;
    const trackHeight = 13.0;
    const trackLength = deckL + bowApron + 11.0;
    const trackOffsetX = halfW - 3.6;

    for (const side of [-1, 1]) {
      const pod = new THREE.Group();
      pod.position.set(side * trackOffsetX, trackHeight / 2, -bowApron * 0.35);

      const core = new THREE.Mesh(new THREE.BoxGeometry(trackWidth, trackHeight, trackLength - 9.0), treadMat);
      core.castShadow = true;
      core.receiveShadow = true;
      pod.add(core);

      const frontDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(trackHeight * 0.5, trackHeight * 0.5, trackWidth + 0.4, 18),
        treadMat,
      );
      frontDrum.rotation.z = Math.PI / 2;
      frontDrum.position.set(0, 0, -(trackLength - 9.0) / 2);
      frontDrum.castShadow = true;
      pod.add(frontDrum);
      wheelMeshes.push(frontDrum);

      const rearDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(trackHeight * 0.5, trackHeight * 0.5, trackWidth + 0.4, 18),
        treadMat,
      );
      rearDrum.rotation.z = Math.PI / 2;
      rearDrum.position.set(0, 0, (trackLength - 9.0) / 2);
      rearDrum.castShadow = true;
      pod.add(rearDrum);
      wheelMeshes.push(rearDrum);

      const fender = new THREE.Mesh(new THREE.BoxGeometry(trackWidth + 2.2, 2.0, trackLength - 3.0), rustMat);
      fender.position.set(side * 0.8, trackHeight * 0.52, 0);
      fender.castShadow = true;
      pod.add(fender);

      // Detailed Blender Armored Track Bogie Road-Wheels
      const wheelCount = Math.max(6, rows * 3 + 2);
      for (let w = 0; w < wheelCount; w++) {
        const wz = -trackLength * 0.38 + (w / (wheelCount - 1)) * trackLength * 0.76;
        const bogie = assets.cloneModel('crawler_track_bogie');
        if (bogie) {
          bogie.position.set(0, -trackHeight * 0.24, wz);
          pod.add(bogie);
          wheelMeshes.push(bogie);
        } else {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, trackWidth + 1.0, 12), darkSteelMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(0, -trackHeight * 0.24, wz);
          pod.add(wheel);
          wheelMeshes.push(wheel);
        }
      }

      for (let st = -1; st <= 1; st++) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 6.2, 10), brassMat);
        strut.position.set(-side * 2.1, trackHeight * 0.68, st * (deckL * 0.34));
        pod.add(strut);
      }

      chassisGroup.add(pod);
      // Track dust emission anchors behind & along outer treads
      trackDustAnchors.push(
        new THREE.Vector3(side * (trackOffsetX + 2.5), 1.4, halfL + 4.5),
        new THREE.Vector3(side * (trackOffsetX + 3.5), 1.4, 0),
      );
    }

    // 3. TWIN COLOSSAL BLENDER INDUSTRIAL EXHAUST STACKS (22m tall!)
    for (const side of [-1, 1]) {
      const exX = side * (halfW - 2.6);
      const exZ = halfL - 2.4;
      const stack = assets.cloneModel('crawler_exhaust_stack');
      if (stack) {
        stack.position.set(exX, DECK_HEIGHT, exZ);
        chassisGroup.add(stack);
      } else {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.55, 22, 10), darkSteelMat);
        pipe.position.set(exX, DECK_HEIGHT + 9.5, exZ);
        chassisGroup.add(pipe);
      }
      exhaustStacks.push(new THREE.Vector3(exX, DECK_HEIGHT + 21.6, exZ));
    }

    // 4. SOARING 42m BLENDER CRAWLER LATTICE BEACON MAST & FLUTTERING BANNER
    const mastX = -Math.min(halfW - 4.0, 17.5);
    const mastZ = -halfL - bowApron + 3.2;
    const mast = assets.cloneModel('crawler_beacon_mast');
    if (mast) {
      mast.position.set(mastX, DECK_HEIGHT, mastZ);
      chassisGroup.add(mast);
    }
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xd94525, roughness: 0.85, side: THREE.DoubleSide }),
    );
    flag.position.set(mastX + 6.0, DECK_HEIGHT + 37.8, mastZ);
    chassisGroup.add(flag);
    sailMeshes.push(flag);

    // 5. BLENDER COMMAND BRIDGE PAVILION & HELM CONSOLE
    const helmZ = -halfL - bowApron * 0.56;
    helmLocalPos.set(0, DECK_HEIGHT, helmZ);
    const helmModel = assets.cloneModel('crawler_helm_bridge');
    if (helmModel) {
      helmModel.position.set(0, DECK_HEIGHT, helmZ);
      chassisGroup.add(helmModel);
    }

    // 6. PERIMETER SAFETY RAILINGS
    const railH = 1.25;
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, deckL), darkSteelMat);
      rail.position.set(side * (halfW - 0.22), DECK_HEIGHT + railH, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      chassisGroup.add(rail);
      for (let z = -halfL; z <= halfL; z += 7.5) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, railH, 0.22), darkSteelMat);
        post.position.set(side * (halfW - 0.22), DECK_HEIGHT + railH / 2, z);
        post.castShadow = true;
        post.receiveShadow = true;
        chassisGroup.add(post);
      }
    }
    const rearSideLen = Math.max(0.5, halfW - RAMP_HALF_WIDTH);
    for (const side of [-1, 1]) {
      const rRail = new THREE.Mesh(new THREE.BoxGeometry(rearSideLen, 0.15, 0.22), darkSteelMat);
      rRail.position.set(side * (RAMP_HALF_WIDTH + rearSideLen / 2), DECK_HEIGHT + railH, halfL - 0.22);
      rRail.castShadow = true;
      rRail.receiveShadow = true;
      chassisGroup.add(rRail);
    }

    // 7. MONUMENTAL 36m REAR HYDRAULIC BOARDING RAMP (15m wide!)
    const rampHorizLen = RAMP_LENGTH;
    const rampSlopeLen = Math.hypot(rampHorizLen, DECK_HEIGHT);
    const rampAngle = Math.atan2(DECK_HEIGHT, rampHorizLen);

    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(RAMP_HALF_WIDTH * 1.92, 0.9, rampSlopeLen), hazardMat);
    rampMesh.position.set(0, DECK_HEIGHT / 2 - 0.35, halfL + rampHorizLen / 2);
    rampMesh.rotation.x = rampAngle;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    chassisGroup.add(rampMesh);

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, rampSlopeLen), darkSteelMat);
      curb.position.set(side * (RAMP_HALF_WIDTH - 0.3), DECK_HEIGHT / 2 + 0.35, halfL + rampHorizLen / 2);
      curb.rotation.x = rampAngle;
      curb.castShadow = true;
      curb.receiveShadow = true;
      chassisGroup.add(curb);
    }

    // 8. BLENDER DECK CARGO INTAKE LOCKER TERMINAL
    const lockerX = RAMP_HALF_WIDTH + 3.0;
    const lockerZ = halfL - 2.4;
    cargoLockerLocalPos.set(lockerX, DECK_HEIGHT, lockerZ);
    const lockerModel = assets.cloneModel('crawler_cargo_locker');
    if (lockerModel) {
      lockerModel.position.set(lockerX, DECK_HEIGHT, lockerZ);
      chassisGroup.add(lockerModel);
    }

    builtCols = cols;
    builtRows = rows;
  }

  function rebuildEmptyPlotPads(crawler: CrawlerState) {
    clearGroup(plotPadsGroup);
    const gridW = crawler.cols * TILE_SIZE;
    const gridL = crawler.rows * TILE_SIZE;
    const anchorMat = new THREE.MeshBasicMaterial({ color: 0xf0a43b, transparent: true, opacity: 0.55 });

    for (let r = 0; r < crawler.rows; r++) {
      for (let c = 0; c < crawler.cols; c++) {
        if (crawler.modules.some((m) => m.col === c && m.row === r)) continue;
        const lx = -gridW / 2 + (c + 0.5) * TILE_SIZE;
        const lz = -gridL / 2 + (r + 0.5) * TILE_SIZE;

        for (const [cx, cz] of [[-11.2, -11.2], [11.2, -11.2], [-11.2, 11.2], [11.2, 11.2]]) {
          const peg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.95), hazardMat);
          peg.position.set(lx + cx, DECK_HEIGHT + 0.32, lz + cz);
          plotPadsGroup.add(peg);
        }
        const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.1, 24), anchorMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(lx, DECK_HEIGHT + 0.05, lz);
        plotPadsGroup.add(ring);
      }
    }
  }

  function createModuleMesh(mod: PlacedModule, preview = false): THREE.Group {
    const g = new THREE.Group();
    const cloneOpts = { previewHologram: preview, castShadow: !preview, receiveShadow: !preview };

    if (mod.type === 'cannon') {
      const base = assets.cloneModel('mod_cannon_base', cloneOpts);
      if (base) g.add(base);

      const yawGroup = new THREE.Group();
      yawGroup.position.y = 1.85;
      const turret = assets.cloneModel('mod_cannon_turret', cloneOpts);
      if (turret) yawGroup.add(turret);

      const pitchGroup = new THREE.Group();
      pitchGroup.position.set(0, 1.15, -1.5);
      const barrels = assets.cloneModel('mod_cannon_barrels', cloneOpts);
      if (barrels) pitchGroup.add(barrels);

      const muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0, 0, -6.15);
      pitchGroup.add(muzzlePoint);
      yawGroup.add(pitchGroup);

      const seatPoint = new THREE.Object3D();
      seatPoint.position.set(0, 2.35, 1.2);
      yawGroup.add(seatPoint);

      g.add(yawGroup);

      if (!preview) {
        cannonRefs.set(mod.id, {
          moduleId: mod.id,
          turretYawGroup: yawGroup,
          barrelPitchGroup: pitchGroup,
          muzzlePoint,
          seatPoint,
        });
      }
      return g;
    }

    if (mod.type === 'condenser') {
      const base = assets.cloneModel('mod_condenser', cloneOpts);
      if (base) g.add(base);
      const sails = assets.cloneModel('mod_condenser_sails', cloneOpts);
      if (sails) {
        sails.position.set(0, 6.4, 0);
        g.add(sails);
        if (!preview) sailMeshes.push(sails);
      }
      return g;
    }

    const key = SIMPLE_MODULE_KEY[mod.type];
    if (key) {
      const model = assets.cloneModel(key, cloneOpts);
      if (model) {
        g.add(model);
        return g;
      }
    }

    // Fallback box if an asset failed to load
    const fb = new THREE.Mesh(
      new THREE.BoxGeometry(6, 4, 6),
      new THREE.MeshStandardMaterial({ color: 0x6f5540, roughness: 0.75 }),
    );
    fb.position.y = 2;
    g.add(fb);
    return g;
  }

  const constructionRefs = new Map<
    string,
    { buildingMesh: THREE.Group; strobeMeshes: THREE.Mesh[]; progressBarFill: THREE.Mesh }
  >();

  function createConstructionScaffold(): {
    scaffold: THREE.Group;
    strobes: THREE.Mesh[];
    progressBarFill: THREE.Mesh;
  } {
    const scaffold = new THREE.Group();
    const strobes: THREE.Mesh[] = [];
    const postGeo = new THREE.BoxGeometry(0.45, 9.6, 0.45);
    const beamHGeo = new THREE.BoxGeometry(19.6, 0.36, 0.36);
    const beamDGeo = new THREE.BoxGeometry(0.36, 0.36, 19.6);
    const strobeGeo = new THREE.SphereGeometry(0.55, 8, 8);
    const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });

    for (const sx of [-9.6, 9.6]) {
      for (const sz of [-9.6, 9.6]) {
        const post = new THREE.Mesh(postGeo, hazardMat);
        post.position.set(sx, 4.8, sz);
        post.castShadow = true;
        scaffold.add(post);

        const strobe = new THREE.Mesh(strobeGeo, strobeMat.clone());
        strobe.position.set(sx, 9.9, sz);
        scaffold.add(strobe);
        strobes.push(strobe);
      }
    }

    for (const hy of [3.2, 8.8]) {
      for (const sz of [-9.6, 9.6]) {
        const b = new THREE.Mesh(beamHGeo, darkSteelMat);
        b.position.set(0, hy, sz);
        scaffold.add(b);
      }
      for (const sx of [-9.6, 9.6]) {
        const b = new THREE.Mesh(beamDGeo, darkSteelMat);
        b.position.set(sx, hy, 0);
        scaffold.add(b);
      }
    }

    const barBg = new THREE.Mesh(
      new THREE.BoxGeometry(14.0, 1.05, 0.35),
      new THREE.MeshBasicMaterial({ color: 0x111318 }),
    );
    barBg.position.set(0, 11.4, 0);
    scaffold.add(barBg);

    const progressBarFill = new THREE.Mesh(
      new THREE.BoxGeometry(13.4, 0.7, 0.42),
      new THREE.MeshBasicMaterial({ color: 0x38e2b5 }),
    );
    progressBarFill.position.set(0, 11.4, 0);
    scaffold.add(progressBarFill);

    return { scaffold, strobes, progressBarFill };
  }

  function rebuildModules(crawler: CrawlerState) {
    clearGroup(modulesGroup);
    cannonRefs.clear();
    smithyForgeLocals.length = 0;
    constructionRefs.clear();
    // Preserve only the mast flag in sailMeshes
    while (sailMeshes.length > 1) sailMeshes.pop();

    const deckW = crawler.cols * TILE_SIZE;
    const deckL = crawler.rows * TILE_SIZE;

    for (const mod of crawler.modules) {
      const lx = -deckW / 2 + (mod.col + 0.5) * TILE_SIZE;
      const lz = -deckL / 2 + (mod.row + 0.5) * TILE_SIZE;
      const complete = isModuleComplete(mod);

      if (complete) {
        const mesh = createModuleMesh(mod, false);
        mesh.position.set(lx, DECK_HEIGHT, lz);
        mesh.rotation.y = (mod.rotation * Math.PI) / 2;
        mesh.scale.setScalar(MODULE_SCALE);
        modulesGroup.add(mesh);

        if (mod.type === 'smithy') {
          const rot = (mod.rotation * Math.PI) / 2;
          const fx = -1.8 * MODULE_SCALE;
          const fz = -2.0 * MODULE_SCALE;
          const rx = fx * Math.cos(rot) + fz * Math.sin(rot);
          const rz = -fx * Math.sin(rot) + fz * Math.cos(rot);
          smithyForgeLocals.push(new THREE.Vector3(lx + rx, DECK_HEIGHT + 1.8 * MODULE_SCALE, lz + rz));
        }
      } else {
        const siteGroup = new THREE.Group();
        siteGroup.position.set(lx, DECK_HEIGHT, lz);

        const { scaffold, strobes, progressBarFill } = createConstructionScaffold();
        siteGroup.add(scaffold);

        const pct = mod.buildDuration > 0 ? Math.max(0, Math.min(1, mod.buildProgress / mod.buildDuration)) : 1;
        const buildingMesh = createModuleMesh(mod, true);
        buildingMesh.rotation.y = (mod.rotation * Math.PI) / 2;
        buildingMesh.scale.set(MODULE_SCALE, MODULE_SCALE * (0.12 + 0.88 * pct), MODULE_SCALE);
        siteGroup.add(buildingMesh);

        progressBarFill.scale.x = Math.max(0.03, pct);
        progressBarFill.position.x = -(1 - Math.max(0.03, pct)) * 6.7;

        modulesGroup.add(siteGroup);
        constructionRefs.set(mod.id, { buildingMesh, strobeMeshes: strobes, progressBarFill });
      }
    }
    rebuildEmptyPlotPads(crawler);
  }

  function rebuildGridOverlay(
    crawler: CrawlerState,
    buildMode: boolean,
    selectedCol: number,
    selectedRow: number,
    previewType: ModuleType,
    previewRotation: number,
  ) {
    clearGroup(gridOverlayGroup);
    if (!buildMode) return;

    const deckW = crawler.cols * TILE_SIZE;
    const deckL = crawler.rows * TILE_SIZE;

    for (let r = 0; r < crawler.rows; r++) {
      for (let c = 0; c < crawler.cols; c++) {
        const lx = -deckW / 2 + (c + 0.5) * TILE_SIZE;
        const lz = -gridL_helper(crawler.rows) / 2 + (r + 0.5) * TILE_SIZE;
        const existingMod = crawler.modules.find((m) => m.col === c && m.row === r);
        const occupied = Boolean(existingMod);
        const isUnderBuild = existingMod ? !isModuleComplete(existingMod) : false;
        const isSelected = c === selectedCol && r === selectedRow;

        const color = isSelected
          ? occupied
            ? isUnderBuild
              ? 0xf4c430
              : 0xff5a36
            : 0x38ffbe
          : occupied
            ? isUnderBuild
              ? 0x38e2b5
              : 0xffa733
            : 0x3da9fc;
        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(TILE_SIZE - 12, TILE_SIZE - 12),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: isSelected ? 0.34 : 0.16,
            side: THREE.DoubleSide,
          }),
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(lx, DECK_HEIGHT + 0.12, lz);
        gridOverlayGroup.add(pad);

        if (isSelected && !occupied) {
          const ghost = createModuleMesh(
            {
              id: 'preview',
              type: previewType,
              col: c,
              row: r,
              rotation: previewRotation,
              hp: MODULE_DEFS[previewType].maxHp,
              maxHp: MODULE_DEFS[previewType].maxHp,
              cooldown: 0,
              buildProgress: 0,
              buildDuration: 0,
            },
            true,
          );
          ghost.position.set(lx, DECK_HEIGHT + 0.08, lz);
          ghost.rotation.y = (previewRotation * Math.PI) / 2;
          ghost.scale.setScalar(MODULE_SCALE);
          gridOverlayGroup.add(ghost);
        }
      }
    }
    void deckL;
  }

  function gridL_helper(rows: number): number {
    return rows * TILE_SIZE;
  }

  let windPhase = 0;
  const tmpWorld = new THREE.Vector3();

  return {
    root,
    helmLocalPos,
    cargoLockerLocalPos,
    cannonRefs,
    sync(
      crawler: CrawlerState,
      dt: number,
      buildMode: boolean,
      selectedCol: number,
      selectedRow: number,
      previewType: ModuleType,
      previewRotation: number,
    ) {
      windPhase += dt;

      if (crawler.cols !== builtCols || crawler.rows !== builtRows) {
        rebuildChassis(crawler.cols, crawler.rows);
        builtModuleSignature = '';
      }

      const modSig = crawler.modules
        .map((m) => `${m.id}:${m.type}:${m.col},${m.row},${m.rotation}:${isModuleComplete(m) ? 1 : 0}`)
        .join('|');
      if (modSig !== builtModuleSignature) {
        rebuildModules(crawler);
        builtModuleSignature = modSig;
        lastSelKey = '';
      }

      const strobePulse = 0.65 + 0.35 * Math.sin(windPhase * 7.5);
      for (const mod of crawler.modules) {
        if (isModuleComplete(mod)) continue;
        const ref = constructionRefs.get(mod.id);
        if (!ref) continue;
        const pct = mod.buildDuration > 0 ? Math.max(0, Math.min(1, mod.buildProgress / mod.buildDuration)) : 1;
        ref.buildingMesh.scale.set(MODULE_SCALE, MODULE_SCALE * (0.12 + 0.88 * pct), MODULE_SCALE);
        const fillScale = Math.max(0.03, pct);
        ref.progressBarFill.scale.x = fillScale;
        ref.progressBarFill.position.x = -(1 - fillScale) * 6.7;
        for (const s of ref.strobeMeshes) {
          s.scale.setScalar(strobePulse);
        }
      }

      const selKey = `${buildMode}:${selectedCol}:${selectedRow}:${previewType}:${previewRotation}`;
      if (buildMode !== lastBuildMode || selKey !== lastSelKey) {
        rebuildGridOverlay(crawler, buildMode, selectedCol, selectedRow, previewType, previewRotation);
        lastBuildMode = buildMode;
        lastSelKey = selKey;
      }

      root.position.set(crawler.x, crawler.y, crawler.z);
      root.rotation.order = 'YXZ';
      root.rotation.set(crawler.pitch, crawler.yaw, crawler.roll);
      root.updateMatrixWorld();

      const treadOffY = -(crawler.treadOffset * 0.22) % 1;
      textures.tread.offset.y = treadOffY;
      if (treadMat.map) treadMat.map.offset.y = treadOffY;
      if (treadMat.normalMap) treadMat.normalMap.offset.y = treadOffY;
      if (treadMat.roughnessMap) treadMat.roughnessMap.offset.y = treadOffY;
      const wheelRotDelta = crawler.speed * dt * 0.65;
      for (const w of wheelMeshes) {
        w.rotation.x -= wheelRotDelta;
      }

      // Spin condenser turbine vanes & flutter mast banner
      for (let i = 0; i < sailMeshes.length; i++) {
        if (i === 0) {
          sailMeshes[i].rotation.y = Math.sin(windPhase * 3.1) * 0.14;
        } else {
          sailMeshes[i].rotation.y += dt * 0.95;
        }
      }

      // 1. Cycles Volumetric Diesel Exhaust Plumes (world-space so plumes trail behind moving Crawler!)
      const hasCombustionFuel =
        (crawler.fuelMode === 'gasoline' && crawler.fuel > 0.1) ||
        (crawler.fuelMode === 'biofuel' && crawler.biofuel > 0.1);
      const rate = crawler.throttle === 0 ? 0.34 : 0.11 / Math.max(1, Math.abs(crawler.throttle));
      smokeTimer += dt;
      if (smokeTimer >= rate && exhaustStacks.length > 0 && hasCombustionFuel) {
        smokeTimer = 0;
        const puffColor =
          crawler.fuelMode === 'biofuel'
            ? 0x9e9882
            : crawler.throttle === 3
              ? 0x2a2623
              : 0x5c5349;
        for (const stack of exhaustStacks) {
          tmpWorld.copy(stack).applyMatrix4(root.matrixWorld);
          vfx.spawnSmoke(
            tmpWorld.x,
            tmpWorld.y,
            tmpWorld.z,
            (Math.random() - 0.5) * 1.8,
            4.2 + Math.abs(crawler.throttle) * 1.6,
            (Math.random() - 0.5) * 1.8,
            {
              color: puffColor,
              startScale: 4.2,
              endScale: 14.5,
              life: 2.8,
              opacity: 0.44,
            },
          );
        }
      }

      // 2. Colossal Track Tread Dust Plumes as Crawler grinds across sand dunes!
      if (Math.abs(crawler.speed) > 0.65 && trackDustAnchors.length > 0) {
        treadDustTimer += dt;
        const dustInterval = Math.max(0.14, 0.42 - Math.abs(crawler.speed) * 0.015);
        if (treadDustTimer >= dustInterval) {
          treadDustTimer = 0;
          for (const anchor of trackDustAnchors) {
            tmpWorld.copy(anchor).applyMatrix4(root.matrixWorld);
            vfx.spawnSmoke(
              tmpWorld.x + (Math.random() - 0.5) * 3.5,
              tmpWorld.y + 0.5,
              tmpWorld.z + (Math.random() - 0.5) * 3.5,
              (Math.random() - 0.5) * 2.5,
              2.2 + Math.random() * 1.8,
              (Math.random() - 0.5) * 2.5,
              {
                color: 0xdba972,
                startScale: 5.5,
                endScale: 17.0,
                life: 2.4,
                opacity: 0.34,
              },
            );
          }
        }
      }

      // 3. Rising Glowing Forge Embers from active Smithy hearths!
      if (smithyForgeLocals.length > 0) {
        emberTimer += dt;
        if (emberTimer >= 0.28) {
          emberTimer = 0;
          for (const loc of smithyForgeLocals) {
            tmpWorld.copy(loc).applyMatrix4(root.matrixWorld);
            vfx.spawnSparks(tmpWorld.x, tmpWorld.y, tmpWorld.z, {
              count: 2,
              color: 0xff7b24,
              speed: 2.4,
              size: 0.38,
              life: 0.85,
              upwardBias: 1.2,
            });
          }
        }
      }
    },

    getCannonMuzzleWorld(moduleId: string) {
      const ref = cannonRefs.get(moduleId);
      if (!ref) return null;
      root.updateMatrixWorld(true);
      const pos = new THREE.Vector3();
      ref.muzzlePoint.getWorldPosition(pos);
      const dir = new THREE.Vector3(0, 0, -1);
      const quat = new THREE.Quaternion();
      ref.barrelPitchGroup.getWorldQuaternion(quat);
      dir.applyQuaternion(quat).normalize();
      return { pos, dir };
    },

    getCannonSeatWorld(moduleId: string) {
      const ref = cannonRefs.get(moduleId);
      if (!ref) return null;
      root.updateMatrixWorld(true);
      const pos = new THREE.Vector3();
      ref.seatPoint.getWorldPosition(pos);
      return pos;
    },

    setCannonAim(moduleId: string, localYaw: number, pitch: number) {
      const ref = cannonRefs.get(moduleId);
      if (!ref) return;
      ref.turretYawGroup.rotation.y = localYaw;
      ref.barrelPitchGroup.rotation.x = Math.max(-0.28, Math.min(0.45, pitch));
    },
  };
}
