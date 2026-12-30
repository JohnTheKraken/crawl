import * as THREE from 'three';
import {
  CrawlerState,
  DECK_HEIGHT,
  MODULE_DEFS,
  ModuleType,
  PlacedModule,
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
  cannonRefs: Map<string, CannonVisualRef>;
  sync(crawler: CrawlerState, dt: number, buildMode: boolean, selectedCol: number, selectedRow: number, previewType: ModuleType): void;
  getCannonMuzzleWorld(moduleId: string): { pos: THREE.Vector3; dir: THREE.Vector3 } | null;
  getCannonSeatWorld(moduleId: string): THREE.Vector3 | null;
  setCannonAim(moduleId: string, localYaw: number, pitch: number): void;
}

export function createCrawlerVisuals(scene: THREE.Scene, textures: ProceduralTextureSet): CrawlerVisuals {
  const root = new THREE.Group();
  scene.add(root);

  const chassisGroup = new THREE.Group();
  const modulesGroup = new THREE.Group();
  const gridOverlayGroup = new THREE.Group();
  const exhaustGroup = new THREE.Group();
  root.add(chassisGroup, modulesGroup, gridOverlayGroup, exhaustGroup);

  // Materials
  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rustPlate, roughness: 0.78, metalness: 0.52 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.7, metalness: 0.65 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: textures.hazard, roughness: 0.68, metalness: 0.35 });
  const corrugatedMat = new THREE.MeshStandardMaterial({ map: textures.corrugated, roughness: 0.75, metalness: 0.5 });
  const tarpMat = new THREE.MeshStandardMaterial({ map: textures.canvasTarp, roughness: 0.9, side: THREE.DoubleSide });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89b3c, roughness: 0.45, metalness: 0.75 });
  const redCrossMat = new THREE.MeshBasicMaterial({ color: 0xee3b2b });
  const blueTankMat = new THREE.MeshStandardMaterial({ color: 0x2f7eb8, roughness: 0.5, metalness: 0.35 });
  const yellowTankMat = new THREE.MeshStandardMaterial({ color: 0xd9a226, roughness: 0.5, metalness: 0.4 });
  const treadMat = new THREE.MeshStandardMaterial({ map: textures.tread, roughness: 0.88, metalness: 0.35 });

  const helmLocalPos = new THREE.Vector3(0, DECK_HEIGHT, -12);
  const cannonRefs = new Map<string, CannonVisualRef>();
  const wheelMeshes: THREE.Mesh[] = [];
  const exhaustStacks: THREE.Vector3[] = [];
  const sailMeshes: THREE.Mesh[] = [];

  // Diesel exhaust smoke puffs
  interface SmokePuff {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }
  const smokePuffs: SmokePuff[] = [];
  const smokeGeo = new THREE.DodecahedronGeometry(0.65, 0);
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

    const deckW = cols * TILE_SIZE;
    const deckL = rows * TILE_SIZE;
    const bowApron = 4.2; // Extra front deck bridge overhang for Helm Console!

    // 1. Massive Steel Main Deck Plate (tiled with deckSteel texture per 10m grid)
    const deckTex = textures.deckSteel.clone();
    deckTex.needsUpdate = true;
    deckTex.repeat.set(cols, rows);
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.72, metalness: 0.55 });

    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.75, deckL), deckMat);
    mainDeck.position.set(0, DECK_HEIGHT - 0.375, 0);
    mainDeck.castShadow = true;
    mainDeck.receiveShadow = true;
    chassisGroup.add(mainDeck);

    // Forward Helm Bridge Apron (extends forward toward -Z so all 2x2..4x4 tiles stay free for modules!)
    const apron = new THREE.Mesh(new THREE.BoxGeometry(Math.min(deckW, 14), 0.75, bowApron), rustMat);
    apron.position.set(0, DECK_HEIGHT - 0.375, -deckL / 2 - bowApron / 2);
    apron.castShadow = true;
    apron.receiveShadow = true;
    chassisGroup.add(apron);

    // Front Heavy Hazard Bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(deckW + 1.2, 1.3, 1.1), hazardMat);
    bumper.position.set(0, DECK_HEIGHT - 0.4, -deckL / 2 - bowApron - 0.35);
    bumper.castShadow = true;
    chassisGroup.add(bumper);

    // Under-Deck Steel Subframe & Diesel Engine Belly
    const underbelly = new THREE.Mesh(new THREE.BoxGeometry(deckW * 0.76, 1.9, deckL * 0.88), darkSteelMat);
    underbelly.position.set(0, DECK_HEIGHT - 1.55, 0);
    underbelly.castShadow = true;
    chassisGroup.add(underbelly);

    // 2. COLOSSAL TWIN CATERPILLAR TRACK PODS (Left & Right)
    const trackWidth = 3.4;
    const trackHeight = 3.5;
    const trackLength = deckL + bowApron + 3.2;
    const trackOffsetX = deckW / 2 - 1.2;

    for (const side of [-1, 1]) {
      const pod = new THREE.Group();
      pod.position.set(side * trackOffsetX, trackHeight / 2, -bowApron * 0.35);

      // Outer armored track skirt housing
      const core = new THREE.Mesh(new THREE.BoxGeometry(trackWidth, trackHeight, trackLength - 2.6), treadMat);
      core.castShadow = true;
      core.receiveShadow = true;
      pod.add(core);

      // Sloped front & rear sprocket drums
      const frontDrum = new THREE.Mesh(new THREE.CylinderGeometry(trackHeight * 0.5, trackHeight * 0.5, trackWidth + 0.15, 14), treadMat);
      frontDrum.rotation.z = Math.PI / 2;
      frontDrum.position.set(0, 0, -(trackLength - 2.6) / 2);
      frontDrum.castShadow = true;
      pod.add(frontDrum);
      wheelMeshes.push(frontDrum);

      const rearDrum = new THREE.Mesh(new THREE.CylinderGeometry(trackHeight * 0.5, trackHeight * 0.5, trackWidth + 0.15, 14), treadMat);
      rearDrum.rotation.z = Math.PI / 2;
      rearDrum.position.set(0, 0, (trackLength - 2.6) / 2);
      rearDrum.castShadow = true;
      pod.add(rearDrum);
      wheelMeshes.push(rearDrum);

      // Industrial side mudguard / armored fender
      const fender = new THREE.Mesh(new THREE.BoxGeometry(trackWidth + 0.6, 0.55, trackLength - 1.0), rustMat);
      fender.position.set(side * 0.25, trackHeight * 0.52, 0);
      fender.castShadow = true;
      pod.add(fender);

      // Heavy Road Wheels along the bottom bogie
      const wheelCount = Math.max(4, rows * 2 + 1);
      for (let w = 0; w < wheelCount; w++) {
        const wz = -trackLength * 0.38 + (w / (wheelCount - 1)) * trackLength * 0.76;
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, trackWidth + 0.35, 10), darkSteelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(0, -trackHeight * 0.24, wz);
        pod.add(wheel);
        wheelMeshes.push(wheel);
      }

      // Hydraulic Suspension Struts connecting track pod to deck
      for (let st = -1; st <= 1; st++) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.8, 8), brassMat);
        strut.position.set(-side * 0.6, trackHeight * 0.65, st * (deckL * 0.34));
        pod.add(strut);
      }

      chassisGroup.add(pod);
    }

    // 3. TWIN TALL DIESEL EXHAUST STACKS (Rear corners)
    for (const side of [-1, 1]) {
      const exX = side * (deckW / 2 - 0.8);
      const exZ = deckL / 2 - 0.7;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 6.2, 8), darkSteelMat);
      pipe.position.set(exX, DECK_HEIGHT + 2.4, exZ);
      pipe.castShadow = true;
      chassisGroup.add(pipe);
      exhaustStacks.push(new THREE.Vector3(exX, DECK_HEIGHT + 5.7, exZ));
    }

    // 4. HIGH-VISIBILITY CRAWLER BEACON MAST (So you can spot your rig from 500m across the dunes!)
    const mastX = -Math.min(deckW / 2 - 1.2, 5.5);
    const mastZ = -deckL / 2 - bowApron + 1.1;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 12.5, 6), rustMat);
    mast.position.set(mastX, DECK_HEIGHT + 6.2, mastZ);
    mast.castShadow = true;
    chassisGroup.add(mast);
    const mastLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffb338 }),
    );
    mastLamp.position.set(mastX, DECK_HEIGHT + 12.6, mastZ);
    chassisGroup.add(mastLamp);
    // Fluttering Desert Pennant Flag
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.3), new THREE.MeshBasicMaterial({ color: 0xd9532f, side: THREE.DoubleSide }));
    flag.position.set(mastX + 1.65, DECK_HEIGHT + 11.4, mastZ);
    chassisGroup.add(flag);
    sailMeshes.push(flag);

    // 5. HELM CONTROL CONSOLE (Forward Bow Apron)
    const helmZ = -deckL / 2 - bowApron * 0.52;
    helmLocalPos.set(0, DECK_HEIGHT, helmZ);
    const helmGroup = new THREE.Group();
    helmGroup.position.set(0, DECK_HEIGHT, helmZ);

    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.25, 1.3), darkSteelMat);
    consoleBase.position.y = 0.625;
    consoleBase.castShadow = true;
    helmGroup.add(consoleBase);

    // Armored windshield cage posts
    const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 2.4), rustMat);
    canopyTop.position.set(0, 3.0, -0.2);
    canopyTop.castShadow = true;
    helmGroup.add(canopyTop);
    for (const sx of [-1.9, 1.9]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.0, 6), darkSteelMat);
      post.position.set(sx, 1.5, -1.2);
      helmGroup.add(post);
    }

    // Ship-style Steering Wheel & Brass Throttle Lever
    const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 16), brassMat);
    wheelRing.position.set(0, 1.38, 0.42);
    wheelRing.rotation.x = 0.45;
    helmGroup.add(wheelRing);

    const dashGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.28, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xffa733 }),
    );
    dashGlow.position.set(-0.7, 1.3, 0.2);
    dashGlow.rotation.x = -0.6;
    helmGroup.add(dashGlow);

    const throttleLever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), new THREE.MeshStandardMaterial({ color: 0xd93b2b }));
    throttleLever.position.set(0.85, 1.4, 0.1);
    helmGroup.add(throttleLever);

    chassisGroup.add(helmGroup);

    // 6. PERIMETER SAFETY RAILINGS (With 5.6m Wide Rear Ramp Opening)
    const railH = 1.15;
    // Left & Right side railings
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, deckL), darkSteelMat);
      rail.position.set(side * (deckW / 2 - 0.15), DECK_HEIGHT + railH, 0);
      chassisGroup.add(rail);
      for (let z = -deckL / 2; z <= deckL / 2; z += 5) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, railH, 0.16), darkSteelMat);
        post.position.set(side * (deckW / 2 - 0.15), DECK_HEIGHT + railH / 2, z);
        chassisGroup.add(post);
      }
    }
    // Rear railings flanking the central boarding ramp opening
    const rampHalfW = 2.8;
    const rearSideLen = Math.max(0.5, deckW / 2 - rampHalfW);
    for (const side of [-1, 1]) {
      const rRail = new THREE.Mesh(new THREE.BoxGeometry(rearSideLen, 0.12, 0.16), darkSteelMat);
      rRail.position.set(side * (rampHalfW + rearSideLen / 2), DECK_HEIGHT + railH, deckL / 2 - 0.15);
      chassisGroup.add(rRail);
    }

    // 7. GIANT REAR HYDRAULIC BOARDING RAMP (Walk smoothly between desert sand and the 4.4m deck!)
    const rampHorizLen = 9.2;
    const rampSlopeLen = Math.hypot(rampHorizLen, DECK_HEIGHT);
    const rampAngle = Math.atan2(DECK_HEIGHT, rampHorizLen);

    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, rampSlopeLen), hazardMat);
    rampMesh.position.set(0, DECK_HEIGHT / 2 - 0.15, deckL / 2 + rampHorizLen / 2);
    rampMesh.rotation.x = rampAngle;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    chassisGroup.add(rampMesh);

    // Ramp side guide curbs
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.45, rampSlopeLen), darkSteelMat);
      curb.position.set(side * 2.55, DECK_HEIGHT / 2 + 0.15, deckL / 2 + rampHorizLen / 2);
      curb.rotation.x = rampAngle;
      chassisGroup.add(curb);
    }

    builtCols = cols;
    builtRows = rows;
  }

  function createModuleMesh(mod: PlacedModule, preview = false): THREE.Group {
    const g = new THREE.Group();
    const wrapMat = <T extends THREE.Material>(m: T): THREE.Material => {
      if (!preview) return m;
      return new THREE.MeshBasicMaterial({
        color: 0x4df0c0,
        wireframe: false,
        transparent: true,
        opacity: 0.42,
      });
    };

    if (mod.type === 'cannon') {
      // Heavy Armored Barbette & Rotating Twin-Barrel Desert Artillery Turret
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
      // Massive Corrugated Fortress Bulwark + Parapet + Firing Slits
      const mainWall = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.6, 1.6), wrapMat(corrugatedMat));
      mainWall.position.set(0, 1.8, -3.5);
      mainWall.castShadow = !preview;
      mainWall.receiveShadow = !preview;
      g.add(mainWall);

      // Angled Armor Buttresses
      for (const sx of [-3.4, 0, 3.4]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.0, 2.4), wrapMat(rustMat));
        strut.position.set(sx, 1.5, -2.2);
        strut.castShadow = !preview;
        g.add(strut);
      }

      // Elevated Firing Catwalk behind the wall
      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.4, 2.6), wrapMat(darkSteelMat));
      catwalk.position.set(0, 1.4, -1.2);
      g.add(catwalk);

      // Overhead Slanted Storm Canopy Shield
      const visor = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.25, 4.4), wrapMat(rustMat));
      visor.position.set(0, 3.75, -1.8);
      visor.rotation.x = 0.14;
      visor.castShadow = !preview;
      g.add(visor);
    } else if (mod.type === 'medbay') {
      // Enclosed Building-Scale Desert Field Clinic (Walk-In Shelter!)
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

      // Glowing Medical Red Cross Sign on top
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.65, 0.3), wrapMat(redCrossMat));
      crossH.position.set(0, 4.6, 4.1);
      g.add(crossH);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.4, 0.3), wrapMat(redCrossMat));
      crossV.position.set(0, 4.6, 4.1);
      g.add(crossV);

      // Interior Field Cot & Warm Medical Console
      const cot = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 4.0), wrapMat(tarpMat));
      cot.position.set(-1.8, 0.45, -1.0);
      g.add(cot);
      const medCabinet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 1.0), wrapMat(darkSteelMat));
      medCabinet.position.set(2.2, 1.05, -2.5);
      g.add(medCabinet);
    } else if (mod.type === 'condenser') {
      // Towering Moisture Vapor-Catcher Sails & Blue Water Cisterns
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 9.2, 8), wrapMat(darkSteelMat));
      mast.position.set(0, 4.6, 0);
      mast.castShadow = !preview;
      g.add(mast);

      // Cross spars & billowing collector sails
      for (let i = 0; i < 2; i++) {
        const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.6), wrapMat(tarpMat));
        sail.position.set(0, 6.2, 0);
        sail.rotation.y = (i * Math.PI) / 2 + 0.4;
        sail.castShadow = !preview;
        g.add(sail);
        if (!preview) sailMeshes.push(sail);
      }

      // Dual Pressurized Water Cistern Tanks
      for (const tx of [-2.3, 2.3]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 3.2, 12), wrapMat(blueTankMat));
        tank.position.set(tx, 1.6, 1.6);
        tank.castShadow = !preview;
        g.add(tank);
      }
    } else if (mod.type === 'refinery') {
      // Diesel Fuel Cracker Tower, Yellow Reserve Silos & Furnace Glow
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

      const furnace = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 1.4, 2.0),
        wrapMat(new THREE.MeshBasicMaterial({ color: 0xff6b1a })),
      );
      furnace.position.set(-1.6, 1.1, 2.1);
      g.add(furnace);
    } else if (mod.type === 'cargo') {
      // Stacked Armored Salvage Containers & Yellow Gantry Frame
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.9, 7.2), wrapMat(rustMat));
      c1.position.set(-2.2, 1.45, 0);
      c1.castShadow = !preview;
      g.add(c1);

      const c2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 5.4), wrapMat(corrugatedMat));
      c2.position.set(2.2, 1.3, -0.6);
      c2.castShadow = !preview;
      g.add(c2);

      // Overhead Yellow Gantry Arch
      for (const gx of [-4.1, 4.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.6, 0.45), wrapMat(hazardMat));
        leg.position.set(gx, 2.8, 0);
        g.add(leg);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.6, 0.7), wrapMat(hazardMat));
      beam.position.set(0, 5.6, 0);
      g.add(beam);
    } else if (mod.type === 'workshop') {
      // Repair Bay Welding Gantry, Spare Hull Plating Rack & Workbench
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.35, 7.6), wrapMat(corrugatedMat));
      roof.position.set(0, 4.4, 0);
      roof.castShadow = !preview;
      g.add(roof);

      for (const [px, pz] of [[-3.8, -3.5], [3.8, -3.5], [-3.8, 3.5], [3.8, 3.5]]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, 0.4), wrapMat(hazardMat));
        col.position.set(px, 2.2, pz);
        g.add(col);
      }

      const bench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.2, 1.8), wrapMat(darkSteelMat));
      bench.position.set(0, 0.6, -2.1);
      g.add(bench);

      const weldBeacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.9, 0.9),
        wrapMat(new THREE.MeshBasicMaterial({ color: 0x3bf0d8 })),
      );
      weldBeacon.position.set(0, 1.65, -2.1);
      g.add(weldBeacon);
    }

    return g;
  }

  function rebuildModules(crawler: CrawlerState) {
    clearGroup(modulesGroup);
    cannonRefs.clear();

    const deckW = crawler.cols * TILE_SIZE;
    const deckL = crawler.rows * TILE_SIZE;

    for (const mod of crawler.modules) {
      const lx = -deckW / 2 + (mod.col + 0.5) * TILE_SIZE;
      const lz = -deckL / 2 + (mod.row + 0.5) * TILE_SIZE;
      const mesh = createModuleMesh(mod, false);
      mesh.position.set(lx, DECK_HEIGHT, lz);
      mesh.rotation.y = (mod.rotation * Math.PI) / 2;
      modulesGroup.add(mesh);
    }
  }

  function rebuildGridOverlay(
    crawler: CrawlerState,
    buildMode: boolean,
    selectedCol: number,
    selectedRow: number,
    previewType: ModuleType,
  ) {
    clearGroup(gridOverlayGroup);
    if (!buildMode) return;

    const deckW = crawler.cols * TILE_SIZE;
    const deckL = crawler.rows * TILE_SIZE;

    for (let r = 0; r < crawler.rows; r++) {
      for (let c = 0; c < crawler.cols; c++) {
        const lx = -deckW / 2 + (c + 0.5) * TILE_SIZE;
        const lz = -deckL / 2 + (r + 0.5) * TILE_SIZE;
        const occupied = crawler.modules.some((m) => m.col === c && m.row === r);
        const isSelected = c === selectedCol && r === selectedRow;

        const color = isSelected ? (occupied ? 0xff5a36 : 0x38ffbe) : occupied ? 0xffa733 : 0x3da9fc;
        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(TILE_SIZE - 0.6, TILE_SIZE - 0.6),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: isSelected ? 0.34 : 0.16,
            side: THREE.DoubleSide,
          }),
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(lx, DECK_HEIGHT + 0.08, lz);
        gridOverlayGroup.add(pad);

        if (isSelected && !occupied) {
          const ghost = createModuleMesh(
            {
              id: 'preview',
              type: previewType,
              col: c,
              row: r,
              rotation: 0,
              hp: MODULE_DEFS[previewType].maxHp,
              maxHp: MODULE_DEFS[previewType].maxHp,
              cooldown: 0,
            },
            true,
          );
          ghost.position.set(lx, DECK_HEIGHT + 0.05, lz);
          gridOverlayGroup.add(ghost);
        }
      }
    }
  }

  let windPhase = 0;

  return {
    root,
    helmLocalPos,
    cannonRefs,
    sync(
      crawler: CrawlerState,
      dt: number,
      buildMode: boolean,
      selectedCol: number,
      selectedRow: number,
      previewType: ModuleType,
    ) {
      windPhase += dt;

      if (crawler.cols !== builtCols || crawler.rows !== builtRows) {
        rebuildChassis(crawler.cols, crawler.rows);
        builtModuleSignature = ''; // Force module reposition on expanded grid!
      }

      const modSig = crawler.modules.map((m) => `${m.id}:${m.type}:${m.col},${m.row},${m.rotation}`).join('|');
      if (modSig !== builtModuleSignature) {
        rebuildModules(crawler);
        builtModuleSignature = modSig;
        lastSelKey = '';
      }

      const selKey = `${buildMode}:${selectedCol}:${selectedRow}:${previewType}`;
      if (buildMode !== lastBuildMode || selKey !== lastSelKey) {
        rebuildGridOverlay(crawler, buildMode, selectedCol, selectedRow, previewType);
        lastBuildMode = buildMode;
        lastSelKey = selKey;
      }

      // Position & tilt the colossal Crawler rig over the desert dunes
      root.position.set(crawler.x, crawler.y, crawler.z);
      root.rotation.order = 'YXZ';
      root.rotation.set(crawler.pitch, crawler.yaw, crawler.roll);

      // Animate scrolling caterpillar treads & bogie wheels
      textures.tread.offset.y = -(crawler.treadOffset * 0.22) % 1;
      const wheelRotDelta = crawler.speed * dt * 0.65;
      for (const w of wheelMeshes) {
        w.rotation.x -= wheelRotDelta;
      }

      // Subtle breeze sway on condenser sails & pennant flag
      for (let i = 0; i < sailMeshes.length; i++) {
        sailMeshes[i].rotation.z = Math.sin(windPhase * 2.6 + i) * 0.06;
      }

      // Diesel Exhaust Smoke Plumes (thick and vigorous when moving, idling haze when parked)
      const rate = crawler.throttle === 0 ? 0.45 : 0.12 / Math.max(1, Math.abs(crawler.throttle));
      smokeTimer += dt;
      if (smokeTimer >= rate && exhaustStacks.length > 0 && crawler.fuel > 0.1) {
        smokeTimer = 0;
        for (const stack of exhaustStacks) {
          const puffMat = new THREE.MeshBasicMaterial({
            color: crawler.throttle === 3 ? 0x262423 : 0x5c554c,
            transparent: true,
            opacity: 0.48,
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
