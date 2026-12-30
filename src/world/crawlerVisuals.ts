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
import { ProceduralTextureSet } from './textures';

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

export function createCrawlerVisuals(scene: THREE.Scene, textures: ProceduralTextureSet): CrawlerVisuals {
  const root = new THREE.Group();
  scene.add(root);

  const chassisGroup = new THREE.Group();
  const plotPadsGroup = new THREE.Group();
  const modulesGroup = new THREE.Group();
  const gridOverlayGroup = new THREE.Group();
  const exhaustGroup = new THREE.Group();
  root.add(chassisGroup, plotPadsGroup, modulesGroup, gridOverlayGroup, exhaustGroup);

  // Materials
  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rustPlate, roughness: 0.78, metalness: 0.52 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.7, metalness: 0.65 });
  const streetMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.85, metalness: 0.42 });
  const streetStripeMat = new THREE.MeshBasicMaterial({ color: 0xd99b38, transparent: true, opacity: 0.6 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: textures.hazard, roughness: 0.68, metalness: 0.35 });
  const corrugatedMat = new THREE.MeshStandardMaterial({ map: textures.corrugated, roughness: 0.75, metalness: 0.5 });
  const tarpMat = new THREE.MeshStandardMaterial({ map: textures.canvasTarp, roughness: 0.9, side: THREE.DoubleSide });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x875c36, roughness: 0.88, metalness: 0.05 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x593a21, roughness: 0.9, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89b3c, roughness: 0.45, metalness: 0.75 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0x8fa3b0, roughness: 0.38, metalness: 0.82 });
  const redCrossMat = new THREE.MeshBasicMaterial({ color: 0xee3b2b });
  const blueTankMat = new THREE.MeshStandardMaterial({ color: 0x2f7eb8, roughness: 0.5, metalness: 0.35 });
  const yellowTankMat = new THREE.MeshStandardMaterial({ color: 0xd9a226, roughness: 0.5, metalness: 0.4 });
  const treadMat = new THREE.MeshStandardMaterial({ map: textures.tread, roughness: 0.88, metalness: 0.35 });
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const hearthMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
  const armoryGlowMat = new THREE.MeshBasicMaterial({ color: 0xff7043 });
  const solarCellMat = new THREE.MeshStandardMaterial({
    color: 0x152b4f,
    emissive: 0x091a36,
    roughness: 0.22,
    metalness: 0.78,
  });
  const solarGlowMat = new THREE.MeshBasicMaterial({ color: 0x38e2ff });

  const helmLocalPos = new THREE.Vector3(0, DECK_HEIGHT, -50);
  const cargoLockerLocalPos = new THREE.Vector3(10.5, DECK_HEIGHT, 40);
  const cannonRefs = new Map<string, CannonVisualRef>();
  const wheelMeshes: THREE.Mesh[] = [];
  const exhaustStacks: THREE.Vector3[] = [];
  const sailMeshes: THREE.Mesh[] = [];
  const hearthMeshes: THREE.Mesh[] = [];

  interface SmokePuff {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }
  const smokePuffs: SmokePuff[] = [];
  const smokeGeo = new THREE.DodecahedronGeometry(2.1, 0);
  let smokeTimer = 0;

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

    const halfW = getDeckHalfWidth(cols);
    const halfL = getDeckHalfLength(rows);
    const deckW = halfW * 2;
    const deckL = halfL * 2;
    const gridW = cols * TILE_SIZE;
    const gridL = rows * TILE_SIZE;
    const bowApron = BOW_APRON;

    // 1. MEGALITHIC STEEL MAIN DECK PLATE (300% scale: 86m x 86m Mk I up to 158m x 158m Mk V!)
    const deckTex = textures.deckSteel.clone();
    deckTex.needsUpdate = true;
    deckTex.repeat.set(Math.round(deckW / 6), Math.round(deckL / 6));
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.72, metalness: 0.55 });

    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 2.4, deckL), deckMat);
    mainDeck.position.set(0, DECK_HEIGHT - 1.2, 0);
    mainDeck.castShadow = true;
    mainDeck.receiveShadow = true;
    chassisGroup.add(mainDeck);

    // 1b. Broad City-Carrier Deck Avenues (10m-wide interior streets + 9.5m outer perimeter boulevards!)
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
      chassisGroup.add(sideProm);

      const fbProm = new THREE.Mesh(new THREE.PlaneGeometry(deckW - 1.6, promW), streetMat);
      fbProm.rotation.x = -Math.PI / 2;
      fbProm.position.set(0, DECK_HEIGHT + 0.018, side * (halfL - promW / 2 - 0.5));
      chassisGroup.add(fbProm);
    }

    // Forward Command Bridge Apron (16m deep, 44m wide!)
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

    // 2. TITANIC TWIN CATERPILLAR TRACK PODS (13m tall, 11.5m wide!)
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
        new THREE.CylinderGeometry(trackHeight * 0.5, trackHeight * 0.5, trackWidth + 0.4, 16),
        treadMat,
      );
      frontDrum.rotation.z = Math.PI / 2;
      frontDrum.position.set(0, 0, -(trackLength - 9.0) / 2);
      frontDrum.castShadow = true;
      pod.add(frontDrum);
      wheelMeshes.push(frontDrum);

      const rearDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(trackHeight * 0.5, trackHeight * 0.5, trackWidth + 0.4, 16),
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

      const wheelCount = Math.max(6, rows * 3 + 2);
      for (let w = 0; w < wheelCount; w++) {
        const wz = -trackLength * 0.38 + (w / (wheelCount - 1)) * trackLength * 0.76;
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, trackWidth + 1.0, 12), darkSteelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(0, -trackHeight * 0.24, wz);
        pod.add(wheel);
        wheelMeshes.push(wheel);
      }

      for (let st = -1; st <= 1; st++) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 6.2, 8), brassMat);
        strut.position.set(-side * 2.1, trackHeight * 0.68, st * (deckL * 0.34));
        pod.add(strut);
      }

      chassisGroup.add(pod);
    }

    // 3. TWIN COLOSSAL INDUSTRIAL EXHAUST STACKS (22m tall!)
    for (const side of [-1, 1]) {
      const exX = side * (halfW - 2.6);
      const exZ = halfL - 2.4;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.55, 22, 10), darkSteelMat);
      pipe.position.set(exX, DECK_HEIGHT + 9.5, exZ);
      pipe.castShadow = true;
      chassisGroup.add(pipe);
      exhaustStacks.push(new THREE.Vector3(exX, DECK_HEIGHT + 21.0, exZ));
    }

    // 4. SOARING 42m CRAWLER BEACON MAST & BANNER (spotted miles across rolling dunes!)
    const mastX = -Math.min(halfW - 4.0, 17.5);
    const mastZ = -halfL - bowApron + 3.2;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 42, 8), rustMat);
    mast.position.set(mastX, DECK_HEIGHT + 21, mastZ);
    mast.castShadow = true;
    chassisGroup.add(mast);
    const mastLamp = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffb338 }),
    );
    mastLamp.position.set(mastX, DECK_HEIGHT + 42.8, mastZ);
    chassisGroup.add(mastLamp);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(11.0, 4.4),
      new THREE.MeshBasicMaterial({ color: 0xd9532f, side: THREE.DoubleSide }),
    );
    flag.position.set(mastX + 5.6, DECK_HEIGHT + 38.2, mastZ);
    chassisGroup.add(flag);
    sailMeshes.push(flag);

    // 5. HUMAN-SCALED HELM COMMAND CONSOLE INSIDE A GRAND BRIDGE PAVILION
    const helmZ = -halfL - bowApron * 0.56;
    helmLocalPos.set(0, DECK_HEIGHT, helmZ);
    const helmGroup = new THREE.Group();
    helmGroup.position.set(0, DECK_HEIGHT, helmZ);

    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.3, 1.5), darkSteelMat);
    consoleBase.position.y = 0.65;
    consoleBase.castShadow = true;
    helmGroup.add(consoleBase);

    const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.42, 4.8), rustMat);
    canopyTop.position.set(0, 4.2, -0.3);
    canopyTop.castShadow = true;
    helmGroup.add(canopyTop);
    for (const [sx, sz] of [[-3.2, -2.2], [3.2, -2.2], [-3.2, 1.6], [3.2, 1.6]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 6), darkSteelMat);
      post.position.set(sx, 2.1, sz);
      helmGroup.add(post);
    }

    const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 8, 16), brassMat);
    wheelRing.position.set(0, 1.44, 0.5);
    wheelRing.rotation.x = 0.45;
    helmGroup.add(wheelRing);

    const dashGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.34, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xffa733 }),
    );
    dashGlow.position.set(-0.82, 1.34, 0.24);
    dashGlow.rotation.x = -0.6;
    helmGroup.add(dashGlow);

    const throttleLever = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.58, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xd93b2b }),
    );
    throttleLever.position.set(0.98, 1.45, 0.12);
    helmGroup.add(throttleLever);

    chassisGroup.add(helmGroup);

    // 6. PERIMETER SAFETY RAILINGS (human-height 1.25m railings bounding the 86m-158m outer promenade!)
    const railH = 1.25;
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, deckL), darkSteelMat);
      rail.position.set(side * (halfW - 0.22), DECK_HEIGHT + railH, 0);
      chassisGroup.add(rail);
      for (let z = -halfL; z <= halfL; z += 7.5) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, railH, 0.22), darkSteelMat);
        post.position.set(side * (halfW - 0.22), DECK_HEIGHT + railH / 2, z);
        chassisGroup.add(post);
      }
    }
    const rearSideLen = Math.max(0.5, halfW - RAMP_HALF_WIDTH);
    for (const side of [-1, 1]) {
      const rRail = new THREE.Mesh(new THREE.BoxGeometry(rearSideLen, 0.15, 0.22), darkSteelMat);
      rRail.position.set(side * (RAMP_HALF_WIDTH + rearSideLen / 2), DECK_HEIGHT + railH, halfL - 0.22);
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
      chassisGroup.add(curb);
    }

    // 8. DECK CARGO INTAKE LOCKER (Positioned beside the grand rear boarding ramp!)
    const lockerX = RAMP_HALF_WIDTH + 3.0;
    const lockerZ = halfL - 2.4;
    cargoLockerLocalPos.set(lockerX, DECK_HEIGHT, lockerZ);
    const lockerGroup = new THREE.Group();
    lockerGroup.position.set(lockerX, DECK_HEIGHT, lockerZ);

    const lockerBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.85, 1.5), darkSteelMat);
    lockerBody.position.y = 0.925;
    lockerBody.castShadow = true;
    lockerGroup.add(lockerBody);

    const lockerTrim = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.28, 1.58), hazardMat);
    lockerTrim.position.y = 1.88;
    lockerGroup.add(lockerTrim);

    const lockerScreen = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.56, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x38e2b5 }),
    );
    lockerScreen.position.set(0, 1.25, -0.78);
    lockerGroup.add(lockerScreen);

    chassisGroup.add(lockerGroup);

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

        // Visible corner build-plot anchor bollards framing each 23m building pad inside the 36m city block!
        for (const [cx, cz] of [[-11.2, -11.2], [11.2, -11.2], [-11.2, 11.2], [11.2, 11.2]]) {
          const peg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.95), hazardMat);
          peg.position.set(lx + cx, DECK_HEIGHT + 0.32, lz + cz);
          plotPadsGroup.add(peg);
        }
        // Center blueprint ring on empty plot
        const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.1, 24), anchorMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(lx, DECK_HEIGHT + 0.05, lz);
        plotPadsGroup.add(ring);
      }
    }
  }

  function createModuleMesh(mod: PlacedModule, preview = false): THREE.Group {
    const g = new THREE.Group();
    const wrapMat = <T extends THREE.Material>(m: T): THREE.Material => {
      if (!preview) return m;
      return new THREE.MeshBasicMaterial({
        color: 0x4df0c0,
        transparent: true,
        opacity: 0.44,
      });
    };

    if (mod.type === 'cannon') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 1.8, 10), wrapMat(rustMat));
      base.position.y = 0.9;
      base.castShadow = !preview;
      g.add(base);

      const yawGroup = new THREE.Group();
      yawGroup.position.y = 1.85;

      const turretHousing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 4.4), wrapMat(corrugatedMat));
      turretHousing.position.set(0, 0.95, 0.4);
      turretHousing.castShadow = !preview;
      yawGroup.add(turretHousing);

      const pitchGroup = new THREE.Group();
      pitchGroup.position.set(0, 1.15, -1.5);

      for (const bx of [-0.65, 0.65]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 5.8, 10), wrapMat(darkSteelMat));
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0, -2.6);
        barrel.castShadow = !preview;
        pitchGroup.add(barrel);

        const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.7, 8), wrapMat(brassMat));
        muzzleBrake.rotation.x = Math.PI / 2;
        muzzleBrake.position.set(bx, 0, -5.5);
        pitchGroup.add(muzzleBrake);
      }

      const muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0, 0, -6.0);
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
    } else if (mod.type === 'wall') {
      // Heavy Armored Bulwark Rampart along the -Z facing edge (rotatable to shield any side!)
      const mainWall = new THREE.Mesh(new THREE.BoxGeometry(9.4, 3.8, 1.75), wrapMat(corrugatedMat));
      mainWall.position.set(0, 1.9, -3.55);
      mainWall.castShadow = !preview;
      mainWall.receiveShadow = !preview;
      g.add(mainWall);

      // Timber & Steel Reinforcement Ribbing
      for (const sx of [-3.6, -1.2, 1.2, 3.6]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.3, 2.4), wrapMat(rustMat));
        strut.position.set(sx, 1.65, -2.25);
        strut.castShadow = !preview;
        g.add(strut);
      }

      // Elevated Firing Catwalk behind the rampart
      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.35, 2.6), wrapMat(woodDarkMat));
      catwalk.position.set(0, 1.35, -1.25);
      g.add(catwalk);

      // Slanted Overhead Blast & Sandstorm Visor
      const visor = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.28, 4.4), wrapMat(rustMat));
      visor.position.set(0, 3.95, -1.8);
      visor.rotation.x = 0.14;
      visor.castShadow = !preview;
      g.add(visor);
    } else if (mod.type === 'house') {
      // Building-Scale Desert Crew Quarters / Recovery House
      const floor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.25, 8.2), wrapMat(woodDarkMat));
      floor.position.set(0, 0.125, 0);
      g.add(floor);

      // Slanted Corrugated Roof + Shaded Front Porch Overhang
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.35, 9.0), wrapMat(corrugatedMat));
      roof.position.set(0, 4.05, 0.2);
      roof.rotation.x = -0.1;
      roof.castShadow = !preview;
      g.add(roof);

      // Timber Cabin Walls (Back, Left, Right, Front framing around wide open doorway)
      const backW = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.7, 0.4), wrapMat(woodMat));
      backW.position.set(0, 1.95, -3.7);
      backW.castShadow = !preview;
      g.add(backW);

      for (const sx of [-3.8, 3.8]) {
        const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.7, 7.6), wrapMat(woodMat));
        sideW.position.set(sx, 1.95, 0);
        sideW.castShadow = !preview;
        g.add(sideW);
      }

      // Front door flanking walls + doorway header lintel framing the 2.5m walk-in doorway
      for (const fx of [-2.55, 2.55]) {
        const frontW = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.7, 0.4), wrapMat(woodMat));
        frontW.position.set(fx, 1.95, 3.6);
        frontW.castShadow = !preview;
        g.add(frontW);
      }
      const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.85, 0.48), wrapMat(woodDarkMat));
      doorLintel.position.set(0, 3.4, 3.6);
      g.add(doorLintel);

      // Warm Glowing Porch Lantern
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), wrapMat(lanternMat));
      lantern.position.set(1.6, 3.1, 4.05);
      g.add(lantern);

      // Cozy Interior Bunk Bed + Desert Blanket + Supply Table
      const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 4.2), wrapMat(woodDarkMat));
      bedFrame.position.set(-2.2, 0.5, -1.2);
      g.add(bedFrame);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.25, 3.6), wrapMat(tarpMat));
      blanket.position.set(-2.2, 0.95, -1.2);
      g.add(blanket);

      const table = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 1.4), wrapMat(woodDarkMat));
      table.position.set(2.1, 0.6, -2.1);
      g.add(table);

      // Small Roof Vent Chimney
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 2.1, 8), wrapMat(darkSteelMat));
      chimney.position.set(-2.5, 4.9, -2.4);
      g.add(chimney);
    } else if (mod.type === 'armory') {
      // Reinforced Weaponsmithing Armory with Rifle Racks, Ammo Crates & Ordnance Bench
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.4, 8.2), wrapMat(rustMat));
      roof.position.set(0, 4.15, 0);
      roof.castShadow = !preview;
      g.add(roof);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.9, 0.5), wrapMat(corrugatedMat));
      backWall.position.set(0, 1.95, -3.8);
      backWall.castShadow = !preview;
      g.add(backWall);

      for (const sx of [-4.0, 4.0]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.9, 7.6), wrapMat(rustMat));
        sideWall.position.set(sx, 1.95, 0);
        sideWall.castShadow = !preview;
        g.add(sideWall);
      }

      // Heavy Steel Weapons Workbench
      const bench = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.15, 1.6), wrapMat(darkSteelMat));
      bench.position.set(0, 0.6, -2.3);
      g.add(bench);

      // Mounted Rifle Rack on Back Wall (4 visible rifles/lances!)
      const rack = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.8, 0.25), wrapMat(woodDarkMat));
      rack.position.set(0, 2.35, -3.45);
      g.add(rack);
      for (const rx of [-1.6, -0.55, 0.55, 1.6]) {
        const gun = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), wrapMat(alloyMat));
        gun.position.set(rx, 2.35, -3.25);
        g.add(gun);
      }

      // Stacked Ordnance Ammo Crates
      for (const [cx, cz] of [[-2.6, 1.5], [2.6, 1.2], [2.6, 2.6]]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.2), wrapMat(hazardMat));
        crate.position.set(cx, 0.5, cz);
        g.add(crate);
      }

      // Orange Armory Roof Sign Light
      const sign = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.3), wrapMat(armoryGlowMat));
      sign.position.set(0, 4.6, 3.9);
      g.add(sign);
    } else if (mod.type === 'smithy') {
      // Open-Sided Blazing Desert Smithy Forge, Iron Anvil, Chimney & Armor Stand
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.35, 8.2), wrapMat(corrugatedMat));
      canopy.position.set(0, 4.35, 0);
      canopy.castShadow = !preview;
      g.add(canopy);

      for (const [px, pz] of [[-3.9, -3.7], [3.9, -3.7], [-3.9, 3.7], [3.9, 3.7]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.35, 0.45), wrapMat(darkSteelMat));
        post.position.set(px, 2.18, pz);
        g.add(post);
      }

      // Blazing Coal Forge Hearth + Towering Chimney Hood
      const hearthBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 2.6), wrapMat(rustMat));
      hearthBase.position.set(-1.8, 0.7, -2.0);
      hearthBase.castShadow = !preview;
      g.add(hearthBase);

      const coals = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 1.6), wrapMat(hearthMat));
      coals.position.set(-1.8, 1.5, -2.0);
      g.add(coals);
      if (!preview) hearthMeshes.push(coals);

      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.75, 4.6, 4), wrapMat(darkSteelMat));
      hood.position.set(-1.8, 4.5, -2.0);
      hood.rotation.y = Math.PI / 4;
      hood.castShadow = !preview;
      g.add(hood);

      // Heavy Forging Anvil on Timber Stump + Forging Hammer
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.85, 8), wrapMat(woodDarkMat));
      stump.position.set(0.6, 0.42, 0.6);
      g.add(stump);
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.7), wrapMat(alloyMat));
      anvil.position.set(0.6, 1.1, 0.6);
      g.add(anvil);
      const hammerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.08), wrapMat(woodMat));
      hammerHandle.position.set(0.7, 1.42, 0.58);
      hammerHandle.rotation.y = 0.4;
      g.add(hammerHandle);
      const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.32), wrapMat(darkSteelMat));
      hammerHead.position.set(0.45, 1.44, 0.48);
      hammerHead.rotation.y = 0.4;
      g.add(hammerHead);

      // Quenching Water Barrel
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.25, 10), wrapMat(blueTankMat));
      barrel.position.set(-1.9, 0.62, 1.5);
      g.add(barrel);

      // Armor Mannequin Stand with Forged Cuirass
      const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 6), wrapMat(woodMat));
      standPost.position.set(2.5, 1.1, -1.6);
      g.add(standPost);
      const cuirass = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.65), wrapMat(alloyMat));
      cuirass.position.set(2.5, 1.65, -1.6);
      g.add(cuirass);
    } else if (mod.type === 'medbay') {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.4, 8.4), wrapMat(tarpMat));
      roof.position.set(0, 3.9, 0);
      roof.castShadow = !preview;
      g.add(roof);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.7, 0.4), wrapMat(tarpMat));
      backWall.position.set(0, 1.85, -3.9);
      backWall.castShadow = !preview;
      g.add(backWall);

      for (const sx of [-3.9, 3.9]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.7, 8.0), wrapMat(corrugatedMat));
        sideWall.position.set(sx, 1.85, 0);
        sideWall.castShadow = !preview;
        g.add(sideWall);
      }

      const crossH = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.65, 0.3), wrapMat(redCrossMat));
      crossH.position.set(0, 4.6, 4.1);
      g.add(crossH);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.4, 0.3), wrapMat(redCrossMat));
      crossV.position.set(0, 4.6, 4.1);
      g.add(crossV);

      const cot = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 4.0), wrapMat(tarpMat));
      cot.position.set(-1.8, 0.45, -1.0);
      g.add(cot);
      const medCabinet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 1.0), wrapMat(darkSteelMat));
      medCabinet.position.set(2.2, 1.05, -2.5);
      g.add(medCabinet);
    } else if (mod.type === 'condenser') {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 9.2, 8), wrapMat(darkSteelMat));
      mast.position.set(0, 4.6, 0);
      mast.castShadow = !preview;
      g.add(mast);

      for (let i = 0; i < 2; i++) {
        const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.6), wrapMat(tarpMat));
        sail.position.set(0, 6.2, 0);
        sail.rotation.y = (i * Math.PI) / 2 + 0.4;
        sail.castShadow = !preview;
        g.add(sail);
        if (!preview) sailMeshes.push(sail);
      }

      for (const tx of [-2.3, 2.3]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 3.2, 12), wrapMat(blueTankMat));
        tank.position.set(tx, 1.6, 1.6);
        tank.castShadow = !preview;
        g.add(tank);
      }
    } else if (mod.type === 'refinery') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 7.6, 10), wrapMat(rustMat));
      tower.position.set(-1.6, 3.8, -1.2);
      tower.castShadow = !preview;
      g.add(tower);

      const fuelDrum1 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3.6, 12), wrapMat(yellowTankMat));
      fuelDrum1.position.set(2.1, 1.8, -1.2);
      fuelDrum1.castShadow = !preview;
      g.add(fuelDrum1);

      const fuelDrum2 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3.6, 12), wrapMat(yellowTankMat));
      fuelDrum2.position.set(2.1, 1.8, 2.3);
      fuelDrum2.castShadow = !preview;
      g.add(fuelDrum2);

      const furnace = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.4, 2.0), wrapMat(hearthMat));
      furnace.position.set(-1.6, 1.1, 2.1);
      g.add(furnace);
    } else if (mod.type === 'cargo') {
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.9, 7.2), wrapMat(rustMat));
      c1.position.set(-2.2, 1.45, 0);
      c1.castShadow = !preview;
      g.add(c1);

      const c2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 5.4), wrapMat(corrugatedMat));
      c2.position.set(2.2, 1.3, -0.6);
      c2.castShadow = !preview;
      g.add(c2);

      for (const gx of [-4.1, 4.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.6, 0.45), wrapMat(hazardMat));
        leg.position.set(gx, 2.8, 0);
        g.add(leg);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.6, 0.7), wrapMat(hazardMat));
      beam.position.set(0, 5.6, 0);
      g.add(beam);
    } else if (mod.type === 'solar') {
      // Central Battery Capacitor Bank matching [-2.8..2.8, -2.6..2.6] solid collider
      const batteryBank = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.5, 4.0), wrapMat(darkSteelMat));
      batteryBank.position.set(0, 0.75, 0);
      batteryBank.castShadow = !preview;
      batteryBank.receiveShadow = !preview;
      g.add(batteryBank);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 4.2), wrapMat(hazardMat));
      trim.position.set(0, 1.55, 0);
      g.add(trim);

      // Glowing Cyan Charge Indicator Strips on Front & Back of Battery Core
      for (const sz of [-2.04, 2.04]) {
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 0.08), wrapMat(solarGlowMat));
        gauge.position.set(0, 1.0, sz);
        g.add(gauge);
      }

      // 4 Steel Support Stanchions holding the angled Solar Rack overhead
      for (const [px, pz] of [[-2.1, -1.8], [2.1, -1.8], [-2.1, 1.8], [2.1, 1.8]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.8, 8), wrapMat(rustMat));
        post.position.set(px, 1.4, pz);
        post.castShadow = !preview;
        g.add(post);
      }

      // Elevated 2x2 Tilted Photovoltaic Mirror Panel Array
      const rack = new THREE.Group();
      rack.position.set(0, 3.1, 0);
      rack.rotation.x = 0.24;

      const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.16, 7.2), wrapMat(alloyMat));
      rackFrame.castShadow = !preview;
      rack.add(rackFrame);

      for (const px of [-2.0, 2.0]) {
        for (const pz of [-1.75, 1.75]) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 3.15), wrapMat(solarCellMat));
          panel.position.set(px, 0.12, pz);
          panel.castShadow = !preview;
          rack.add(panel);

          // Metallic busbar grid lines across each photovoltaic cell
          const bar = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.04, 0.08), wrapMat(alloyMat));
          bar.position.set(px, 0.19, pz);
          rack.add(bar);
        }
      }

      g.add(rack);
    }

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

    // 4 Corner Industrial Scaffolding Towers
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

    // Perimeter Steel Crossbeams at mid & top levels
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

    // Overhead World-Space Construction Progress Bar floating above the scaffold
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
    hearthMeshes.length = 0;
    constructionRefs.clear();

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
      } else {
        // Under-Construction Site: Industrial Scaffolding + Progressively Rising Structure!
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
        const lz = -deckL / 2 + (r + 0.5) * TILE_SIZE;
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
  }

  let windPhase = 0;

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

      // Smoothly animate rising structures, world-space progress bars & amber strobes on active construction sites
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

      textures.tread.offset.y = -(crawler.treadOffset * 0.22) % 1;
      const wheelRotDelta = crawler.speed * dt * 0.65;
      for (const w of wheelMeshes) {
        w.rotation.x -= wheelRotDelta;
      }

      for (let i = 0; i < sailMeshes.length; i++) {
        sailMeshes[i].rotation.z = Math.sin(windPhase * 2.6 + i) * 0.06;
      }

      // Subtle glowing forge pulse on Smithy hearths
      const emberScale = 1 + Math.sin(windPhase * 6.5) * 0.06;
      for (const h of hearthMeshes) {
        h.scale.set(1, emberScale, 1);
      }

      // Fuel-Mode-Aware Exhaust Smoke Plumes (zero smoke on Solar Electric or Fusion Drive!)
      const hasCombustionFuel =
        (crawler.fuelMode === 'gasoline' && crawler.fuel > 0.1) ||
        (crawler.fuelMode === 'biofuel' && crawler.biofuel > 0.1);
      const rate = crawler.throttle === 0 ? 0.48 : 0.12 / Math.max(1, Math.abs(crawler.throttle));
      smokeTimer += dt;
      if (smokeTimer >= rate && exhaustStacks.length > 0 && hasCombustionFuel) {
        smokeTimer = 0;
        for (const stack of exhaustStacks) {
          const puffMat = new THREE.MeshBasicMaterial({
            color:
              crawler.fuelMode === 'biofuel'
                ? 0x7a7664
                : crawler.throttle === 3
                  ? 0x262423
                  : 0x5c554c,
            transparent: true,
            opacity: 0.46,
          });
          const puff = new THREE.Mesh(smokeGeo, puffMat);
          puff.position.copy(stack);
          exhaustGroup.add(puff);
          smokePuffs.push({
            mesh: puff,
            vx: (Math.random() - 0.5) * 1.2,
            vy: 2.6 + Math.abs(crawler.throttle) * 1.1,
            vz: 1.5 + Math.abs(crawler.speed) * 0.5,
            life: 0,
            maxLife: 2.2,
          });
        }
      }

      for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const p = smokePuffs[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          exhaustGroup.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          smokePuffs.splice(i, 1);
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const frac = p.life / p.maxLife;
        p.mesh.scale.setScalar(0.8 + frac * 2.8);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.42;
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
