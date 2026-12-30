import * as THREE from 'three';
import {
  generateScenicProps,
  getModuleLocalBoxes,
  pointHitsStaticCollider,
  SCENIC_MESAS,
  SolidCollider,
} from '../game/collision';
import { getTerrainHeight } from '../game/terrain';
import {
  BOW_APRON,
  CrawlerState,
  DECK_HEIGHT,
  getDeckHalfLength,
  getDeckHalfWidth,
  isModuleComplete,
  POI,
  TILE_SIZE,
  WeatherState,
  WORLD_RADIUS,
} from '../game/types';
import { ProceduralTextureSet } from './textures';

export interface StormObstacleContext {
  worldColliders: SolidCollider[];
  crawler: CrawlerState;
}

export interface DesertWorld {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  sunDisc: THREE.Mesh;
  beaconLights: THREE.Mesh[];
  update(
    dt: number,
    cameraPos: THREE.Vector3,
    weather: WeatherState,
    timeOfDay: number,
    stormObstacles?: StormObstacleContext,
  ): void;
}

export function createDesertWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  pois: POI[],
): DesertWorld {
  const group = new THREE.Group();
  scene.add(group);

  // Atmospheric Desert Fog & Sky Color (vast 7.2 km horizon when clear, blinding in haboobs)
  const fog = new THREE.FogExp2(0xe4b986, 0.00046);
  scene.fog = fog;
  scene.background = new THREE.Color(0xdca874);

  // Sun + Hemisphere Bounce Lighting
  const hemiLight = new THREE.HemisphereLight(0xffe6bd, 0x8f5d32, 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d0, 2.2);
  sunLight.position.set(220, 290, -160);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 760;
  const shadowSpan = 220;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Blazing Desert Sun Disc
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(76, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff5cc, fog: false }),
  );
  scene.add(sunDisc);

  // High-resolution displaced vast desert terrain mesh (7.2 km+ rolling dune sea!)
  const terrainSize = WORLD_RADIUS * 2.12;
  const segments = 280;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cValley = new THREE.Color(0xae723f); // Deep sunken valley ochre
  const cMid = new THREE.Color(0xdba86e); // Warm golden dune slope
  const cCrest = new THREE.Color(0xf0c78b); // Sun-bleached rolling dune crest
  const cRim = new THREE.Color(0x9e5936); // Red-rock outer canyon rim
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    if (y > 48) {
      tmpColor.copy(cCrest).lerp(cRim, Math.min(1, (y - 48) / 48));
    } else if (y > 12) {
      tmpColor.copy(cMid).lerp(cCrest, Math.min(1, (y - 12) / 36));
    } else {
      const t = Math.max(0, Math.min(1, (y + 32) / 44));
      tmpColor.copy(cValley).lerp(cMid, t);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const sandTex = textures.sand.clone();
  sandTex.needsUpdate = true;
  sandTex.repeat.set(340, 340);

  const terrainMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Scenic Mesas, Boulders, Ancient Rib Bones & Rusted Pylons (1:1 synced with collision.ts)
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9b5d3b, roughness: 0.92, metalness: 0.05 });
  const sandstoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x7a472c, roughness: 0.94, metalness: 0.04 });
  const adobeMat = new THREE.MeshStandardMaterial({ color: 0xc28f5b, roughness: 0.9, metalness: 0.04 });
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x69594a, roughness: 0.95, metalness: 0.08 });
  const charredMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.92, metalness: 0.3 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7d5533, roughness: 0.9, metalness: 0.04 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe3d7be, roughness: 0.85, metalness: 0.02 });
  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rustPlate, roughness: 0.82, metalness: 0.45 });
  const waterTowerMat = new THREE.MeshStandardMaterial({ color: 0x2a7eb8, roughness: 0.5, metalness: 0.35 });
  const fuelSiloMat = new THREE.MeshStandardMaterial({ color: 0xdca528, roughness: 0.5, metalness: 0.4 });
  const warmWindowMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

  for (const m of SCENIC_MESAS) {
    const my = getTerrainHeight(m.x, m.z);
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(m.radius * 0.65, m.radius, m.height, 8), rockMat);
    mesa.position.set(m.x, my + m.height * 0.42, m.z);
    mesa.rotation.y = (m.x + m.z) * 0.01;
    mesa.castShadow = true;
    mesa.receiveShadow = true;
    group.add(mesa);
  }

  const scenicProps = generateScenicProps(pois);
  for (let i = 0; i < scenicProps.length; i++) {
    const prop = scenicProps[i];
    const ry = getTerrainHeight(prop.x, prop.z);

    if (prop.kind === 'ribs') {
      const ribGroup = new THREE.Group();
      ribGroup.position.set(prop.x, ry, prop.z);
      ribGroup.rotation.y = prop.angle;
      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(6.8 + r * 0.55, 0.5, 6, 14, Math.PI * 0.72), boneMat);
        rib.position.set(0, -1.2, r * 4.2);
        rib.rotation.z = -0.3;
        rib.castShadow = true;
        ribGroup.add(rib);
      }
      group.add(ribGroup);
    } else if (prop.kind === 'pylon') {
      const pylon = new THREE.Group();
      pylon.position.set(prop.x, ry, prop.z);
      pylon.rotation.set(0.14, prop.angle, 0.1);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.75, 19, 6), rustMat);
      pole.position.y = 9.0;
      pole.castShadow = true;
      pylon.add(pole);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.5, 0.5), rustMat);
      cross.position.y = 16.0;
      pylon.add(cross);
      group.add(pylon);
    } else {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(prop.radius, 0), rockMat);
      rock.position.set(prop.x, ry + prop.radius * 0.35, prop.z);
      rock.scale.set(1.05, 0.78, 1.0);
      rock.rotation.set(i, i * 0.7, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
  }

  // Build 3D Structures for Every POI (Major Towns, Outposts, Wrecks, Caravans, Raid Sites, Fortresses, Caves, Oases, Raider Camps)
  const beaconLights: THREE.Mesh[] = [];
  const tarpMat = new THREE.MeshStandardMaterial({ map: textures.canvasTarp, roughness: 0.9, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshStandardMaterial({ map: textures.corrugated, roughness: 0.7, metalness: 0.5 });

  for (const poi of pois) {
    const py = getTerrainHeight(poi.x, poi.z);
    const poiGroup = new THREE.Group();
    poiGroup.position.set(poi.x, py, poi.z);

    if (poi.kind === 'town') {
      // SPRAWLING 120m x 120m MAJOR DESERT TOWN (1:1 aligned with collision.ts!)
      // 1. Paved Octagonal Central Plaza + Grand Cross-Avenue Boulevards
      const plaza = new THREE.Mesh(new THREE.CylinderGeometry(36, 39, 0.8, 8), plazaMat);
      plaza.position.y = 0.2;
      plaza.receiveShadow = true;
      poiGroup.add(plaza);

      const aveNS = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 124), plazaMat);
      aveNS.position.y = 0.15;
      aveNS.receiveShadow = true;
      poiGroup.add(aveNS);

      const aveEW = new THREE.Mesh(new THREE.BoxGeometry(124, 0.6, 16), plazaMat);
      aveEW.position.y = 0.15;
      aveEW.receiveShadow = true;
      poiGroup.add(aveEW);

      // 2. Outer City Walls with 4 Wide Monumental Gateways (N, S, E, W)
      for (const [dx, dz, w, d] of [
        [-60, -34, 4.4, 52],
        [-60, 34, 4.4, 52],
        [60, -34, 4.4, 52],
        [60, 34, 4.4, 52],
        [-34, -60, 52, 4.4],
        [34, -60, 52, 4.4],
        [-34, 60, 52, 4.4],
        [34, 60, 52, 4.4],
      ]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 10.5, d), sandstoneDarkMat);
        wall.position.set(dx, 5.25, dz);
        wall.castShadow = true;
        wall.receiveShadow = true;
        poiGroup.add(wall);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.9, d + 0.5), rustMat);
        trim.position.set(dx, 10.9, dz);
        poiGroup.add(trim);
      }

      // 4 Towering Gate Arch Lintels spanning the 16m roadways
      for (const [gx, gz, gw, gd] of [
        [0, -60, 18, 4.8],
        [0, 60, 18, 4.8],
        [-60, 0, 4.8, 18],
        [60, 0, 4.8, 18],
      ]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(gw, 2.4, gd), rustMat);
        arch.position.set(gx, 11.4, gz);
        arch.castShadow = true;
        poiGroup.add(arch);
      }

      // 4 Corner Guard Bastion Towers
      for (const [bx, bz] of [[-60, -60], [60, -60], [-60, 60], [60, 60]]) {
        const bastion = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.8, 18, 8), rockMat);
        bastion.position.set(bx, 9, bz);
        bastion.castShadow = true;
        poiGroup.add(bastion);

        const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), warmWindowMat);
        lamp.position.set(bx, 18.8, bz);
        poiGroup.add(lamp);
      }

      // 3. Town Hall / Guild Exchange (NW) + Soaring 52m City Radio Spire!
      const townHall = new THREE.Mesh(new THREE.BoxGeometry(18, 12, 14), adobeMat);
      townHall.position.set(-24, 6, -24);
      townHall.castShadow = true;
      townHall.receiveShadow = true;
      poiGroup.add(townHall);
      const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(19.2, 1.1, 15.2), rustMat);
      hallRoof.position.set(-24, 12.4, -24);
      poiGroup.add(hallRoof);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 3.2, 52, 6), rustMat);
      spire.position.set(-28, 26, -28);
      spire.castShadow = true;
      poiGroup.add(spire);
      const cityBeacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.6, 0),
        new THREE.MeshBasicMaterial({ color: 0xffe066 }),
      );
      cityBeacon.position.set(-28, 53.5, -28);
      poiGroup.add(cityBeacon);
      beaconLights.push(cityBeacon);

      // 4. Grand Market Pavilion (NE) + Canvas Bazaar Awning + Trade Broker Kiosk
      const market = new THREE.Mesh(new THREE.BoxGeometry(19, 8.2, 14), steelMat);
      market.position.set(25, 4.1, -24);
      market.castShadow = true;
      poiGroup.add(market);
      const marketCanopy = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), tarpMat);
      marketCanopy.rotation.x = -Math.PI / 2 + 0.1;
      marketCanopy.position.set(18, 7.6, -15);
      poiGroup.add(marketCanopy);

      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 1.8), steelMat);
      kiosk.position.set(11, 1.8, -12);
      poiGroup.add(kiosk);
      const kioskScreen = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 1.1, 0.2),
        new THREE.MeshBasicMaterial({ color: 0x38ef7d }),
      );
      kioskScreen.position.set(11, 2.3, -11.0);
      poiGroup.add(kioskScreen);

      // 5. Mechanic's Garage & Fuel Depot (SW) + Twin Yellow Gasoline Silos
      const garage = new THREE.Mesh(new THREE.BoxGeometry(18, 7.5, 13), rustMat);
      garage.position.set(-26, 3.75, 24);
      garage.castShadow = true;
      poiGroup.add(garage);
      for (const sz of [20, 28]) {
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 11, 12), fuelSiloMat);
        silo.position.set(-38, 5.5, sz);
        silo.castShadow = true;
        poiGroup.add(silo);
      }

      // 6. Aquifer Water Tower & Cistern Hall (SE)
      const cisternBase = new THREE.Mesh(new THREE.BoxGeometry(14, 7.0, 14), adobeMat);
      cisternBase.position.set(26, 3.5, 26);
      cisternBase.castShadow = true;
      poiGroup.add(cisternBase);
      const waterTank = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 8.5, 14), waterTowerMat);
      waterTank.position.set(26, 12.2, 26);
      waterTank.castShadow = true;
      poiGroup.add(waterTank);

      // 7. Drifter's Inn & Tavern (West Avenue) + Glowing Windows
      const inn = new THREE.Mesh(new THREE.BoxGeometry(13, 10.0, 22), woodMat);
      inn.position.set(-44, 5.0, 0);
      inn.castShadow = true;
      poiGroup.add(inn);
      for (const wz of [-6, 0, 6]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.8, 2.4), warmWindowMat);
        win.position.set(-37.4, 5.5, wz);
        poiGroup.add(win);
      }

      // 8. Refinery Foundry Row (East Avenue) + Twin Smokestacks
      const foundry = new THREE.Mesh(new THREE.BoxGeometry(13, 9.5, 22), steelMat);
      foundry.position.set(44, 4.75, 0);
      foundry.castShadow = true;
      poiGroup.add(foundry);
      for (const fz of [-5, 5]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 18, 8), charredMat);
        stack.position.set(45, 14, fz);
        stack.castShadow = true;
        poiGroup.add(stack);
      }

      // 9. North & South Bazaar Shophouses + Street Lanterns lining the Main Avenues
      for (const [sx, sz] of [[-22, -47], [22, -47], [-22, 48], [22, 48]]) {
        const shop = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 9), adobeMat);
        shop.position.set(sx, 3.25, sz);
        shop.castShadow = true;
        poiGroup.add(shop);
        const awning = new THREE.Mesh(new THREE.BoxGeometry(15, 0.25, 4.0), tarpMat);
        awning.position.set(sx, 4.2, sz > 0 ? sz - 5.5 : sz + 5.5);
        poiGroup.add(awning);
      }

      for (const [lx, lz] of [[-10, -28], [10, -28], [-10, 28], [10, 28], [-28, -10], [28, -10]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 7.5, 6), rustMat);
        pole.position.set(lx, 3.75, lz);
        poiGroup.add(pole);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), warmWindowMat);
        bulb.position.set(lx, 7.6, lz);
        poiGroup.add(bulb);
      }
    } else if (poi.kind === 'outpost') {
      // Raised sandstone / steel trading plaza
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(20, 23, 1.4, 10), steelMat);
      pad.position.y = 0.4;
      pad.receiveShadow = true;
      poiGroup.add(pad);

      // Main Trade Bunker
      const bunker = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 9), rustMat);
      bunker.position.set(-4, 3.2, -3);
      bunker.castShadow = true;
      bunker.receiveShadow = true;
      poiGroup.add(bunker);

      // Market Canvas Awning
      const awning = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), tarpMat);
      awning.rotation.x = -Math.PI / 2 + 0.12;
      awning.position.set(4, 5.2, 3);
      awning.castShadow = true;
      poiGroup.add(awning);

      // Awning Support Poles
      for (const [px, pz] of [[-2, 7], [10, 7], [10, -1]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 5.2, 6), rustMat);
        pole.position.set(px, 2.8, pz);
        poiGroup.add(pole);
      }

      // Glowing Trade Terminal Kiosk
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 1.4), steelMat);
      kiosk.position.set(4, 2.1, 3.5);
      poiGroup.add(kiosk);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.9, 0.15),
        new THREE.MeshBasicMaterial({ color: 0x38ef7d }),
      );
      screen.position.set(4, 2.5, 4.22);
      poiGroup.add(screen);

      // Towering Radio Beacon Spire (visible from across the desert!)
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.4, 38, 4), rustMat);
      tower.position.set(-9, 19, -7);
      tower.castShadow = true;
      poiGroup.add(tower);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(1.7, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x4ef2a1 }),
      );
      beacon.position.set(-9, 38.8, -7);
      poiGroup.add(beacon);
      beaconLights.push(beacon);
    } else if (poi.kind === 'wreck') {
      // Half-buried rusted leviathan hull
      const hull = new THREE.Mesh(new THREE.BoxGeometry(18, 7.5, 11), rustMat);
      hull.position.set(0, 2.0, 0);
      hull.rotation.set(0.22, 0.5, -0.18);
      hull.castShadow = true;
      hull.receiveShadow = true;
      poiGroup.add(hull);

      const rib = new THREE.Mesh(new THREE.BoxGeometry(9, 11, 2.5), steelMat);
      rib.position.set(6, 3.8, -5);
      rib.rotation.set(-0.2, 0.8, 0.35);
      rib.castShadow = true;
      poiGroup.add(rib);

      // Amber salvage marker flare
      const flare = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 13, 6),
        new THREE.MeshBasicMaterial({ color: 0xf39c12, transparent: true, opacity: 0.45 }),
      );
      flare.position.set(0, 8, 0);
      poiGroup.add(flare);
      beaconLights.push(flare);
    } else if (poi.kind === 'caravan') {
      // Dead Caravan: 3 overturned weathered merchant wagons + tattered canvas + spilled crates + pack-beast bones
      const wagons: Array<[number, number, number, number]> = [
        [-7, -4, 0.35, 0.28],
        [4, 2, -0.5, -0.35],
        [14, -7, 0.8, 0.22],
      ];
      for (const [dx, dz, rotY, tiltZ] of wagons) {
        const wg = new THREE.Group();
        wg.position.set(dx, 1.2, dz);
        wg.rotation.y = rotY;
        wg.rotation.z = tiltZ;

        const bed = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.4, 3.0), woodMat);
        bed.castShadow = true;
        bed.receiveShadow = true;
        wg.add(bed);

        const canopy = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 6.2, 8, 1, true, 0, Math.PI), tarpMat);
        canopy.rotation.z = Math.PI / 2;
        canopy.position.y = 0.7;
        canopy.castShadow = true;
        wg.add(canopy);

        for (const [wx, wz] of [[-2.1, -1.6], [2.1, -1.6], [-2.1, 1.6], [2.1, 1.6]]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.28, 10), woodMat);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, -0.75, wz);
          wg.add(wheel);
        }
        poiGroup.add(wg);
      }

      // Bleached desert beast ribs + tattered trade pennant pole so dead caravans read from a distance
      for (let r = 0; r < 3; r++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.16, 6, 10, Math.PI * 0.75), boneMat);
        rib.position.set(-1.5 + r * 1.1, -0.2, 7.2);
        rib.rotation.y = 0.4;
        poiGroup.add(rib);
      }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 11, 6), woodMat);
      mast.position.set(4, 5.5, 2);
      poiGroup.add(mast);
      const pennant = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.1),
        new THREE.MeshBasicMaterial({ color: 0xe8b44c, side: THREE.DoubleSide }),
      );
      pennant.position.set(5.6, 10.2, 2);
      poiGroup.add(pennant);
      beaconLights.push(pennant);
    } else if (poi.kind === 'raid_site') {
      // Raid Leftovers: 2 burned-out charred skiff/wagon hulks + broken barricade posts + glowing ember beacon
      for (const [dx, dz, rot] of [[-6, 3, 0.7], [8, -4, -0.4]]) {
        const hulk = new THREE.Group();
        hulk.position.set(dx, 1.1, dz);
        hulk.rotation.set(0.12, rot, -0.18);

        const chassis = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.6, 2.9), charredMat);
        chassis.castShadow = true;
        chassis.receiveShadow = true;
        hulk.add(chassis);

        const hood = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 2.4), rustMat);
        hood.position.set(-1.2, 1.1, 0);
        hood.rotation.z = 0.25;
        hulk.add(hood);

        poiGroup.add(hulk);
      }

      // Scattered splintered road spikes & smoldering amber flare plume
      for (let s = 0; s < 6; s++) {
        const sa = s * 1.05;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 2.8, 5), charredMat);
        post.position.set(Math.cos(sa) * 11, 1.1, Math.sin(sa) * 11);
        post.rotation.z = 0.35;
        poiGroup.add(post);
      }
      const ember = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.1, 0),
        new THREE.MeshBasicMaterial({ color: 0xff6b2b }),
      );
      ember.position.set(1, 2.2, -0.5);
      poiGroup.add(ember);
      beaconLights.push(ember);
    } else if (poi.kind === 'fortress') {
      // Massive 68m x 68m Desert Fortress Citadel: 4 huge walls with open N/S gates, corner bastions & 22m keep!
      for (const [dx, dz, w, d] of [
        [-34, 0, 5.6, 68],
        [34, 0, 5.6, 68],
        [-20, -34, 29, 5.6],
        [20, -34, 29, 5.6],
        [-20, 34, 29, 5.6],
        [20, 34, 29, 5.6],
      ]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 13.5, d), sandstoneDarkMat);
        wall.position.set(dx, 6.75, dz);
        wall.castShadow = true;
        wall.receiveShadow = true;
        poiGroup.add(wall);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.1, d + 0.6), rustMat);
        cap.position.set(dx, 13.9, dz);
        poiGroup.add(cap);
      }

      // 4 Towering Corner Watch Bastions
      for (const [bx, bz] of [[-34, -34], [34, -34], [-34, 34], [34, 34]]) {
        const bastion = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.4, 19.5, 8), rockMat);
        bastion.position.set(bx, 9.75, bz);
        bastion.castShadow = true;
        poiGroup.add(bastion);
      }

      // Central Fortified Keep + High War Signal Spire
      const keep = new THREE.Mesh(new THREE.BoxGeometry(15.0, 21.5, 13.0), rustMat);
      keep.position.set(0, 10.75, -10);
      keep.castShadow = true;
      keep.receiveShadow = true;
      poiGroup.add(keep);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 22, 6), steelMat);
      spire.position.set(0, 32, -10);
      poiGroup.add(spire);

      const signal = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.4, 0),
        new THREE.MeshBasicMaterial({ color: 0xff3b2f }),
      );
      signal.position.set(0, 44, -10);
      poiGroup.add(signal);
      beaconLights.push(signal);
    } else if (poi.kind === 'cave') {
      // Natural Sandstone Desert Cave (twin pillars + rear rock wall + sweeping roof arch -> shelters from sandstorms!)
      for (const px of [-10, 10]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.4, 13.5, 8), rockMat);
        pillar.position.set(px, 6.2, 2);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        poiGroup.add(pillar);
      }

      const rearWall = new THREE.Mesh(new THREE.BoxGeometry(23, 13.5, 7.0), sandstoneDarkMat);
      rearWall.position.set(0, 6.4, -10.5);
      rearWall.castShadow = true;
      rearWall.receiveShadow = true;
      poiGroup.add(rearWall);

      // Sweeping Overhanging Sandstone Cavern Canopy Roof
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(27, 4.2, 21), rockMat);
      canopy.position.set(0, 13.4, -3.5);
      canopy.rotation.x = 0.08;
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      poiGroup.add(canopy);

      const ridge = new THREE.Mesh(new THREE.DodecahedronGeometry(9.5, 0), rockMat);
      ridge.scale.set(1.6, 0.55, 1.15);
      ridge.position.set(0, 16.5, -5.0);
      ridge.castShadow = true;
      poiGroup.add(ridge);

      // Cool Mineral Seep Puddle & Subtle Cyan Lantern inside the cavern mouth
      const seep = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.5, 0.2, 12),
        new THREE.MeshStandardMaterial({ color: 0x26a6b8, emissive: 0x0a3c48, roughness: 0.2 }),
      );
      seep.position.set(-2.5, 0.12, -3.0);
      poiGroup.add(seep);

      const caveMarker = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x5be3ff }),
      );
      caveMarker.position.set(0, 11.2, 5.2);
      poiGroup.add(caveMarker);
      beaconLights.push(caveMarker);
    } else if (poi.kind === 'oasis') {
      // Shimmering desert mineral water pool
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(12, 13, 0.4, 18),
        new THREE.MeshStandardMaterial({
          color: 0x1ea8b8,
          emissive: 0x0a4a55,
          roughness: 0.15,
          metalness: 0.2,
        }),
      );
      water.position.y = 0.05;
      poiGroup.add(water);

      // Scrub Desert Palms around the spring
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.9 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.8 });
      for (let t = 0; t < 6; t++) {
        const ta = (t / 6) * Math.PI * 2 + 0.3;
        const tx = Math.cos(ta) * 13.5;
        const tz = Math.sin(ta) * 13.5;
        const palm = new THREE.Group();
        palm.position.set(tx, 0, tz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.42, 7.5, 6), trunkMat);
        trunk.position.y = 3.6;
        trunk.rotation.z = (t % 2 === 0 ? 1 : -1) * 0.14;
        trunk.castShadow = true;
        palm.add(trunk);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.2, 6), leafMat);
        crown.position.y = 7.6;
        crown.castShadow = true;
        palm.add(crown);
        poiGroup.add(palm);
      }
    } else if (poi.kind === 'raider_camp') {
      // Circular scrap spike barricade & watchtower
      for (let s = 0; s < 10; s++) {
        const sa = (s / 10) * Math.PI * 2;
        if (s === 0 || s === 5) continue; // Gate openings
        const wall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.6, 0.9), steelMat);
        wall.position.set(Math.cos(sa) * 16, 1.8, Math.sin(sa) * 16);
        wall.rotation.y = -sa + Math.PI / 2;
        wall.castShadow = true;
        poiGroup.add(wall);
      }
      const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 12, 4), rustMat);
      tower.position.set(0, 6, 0);
      tower.castShadow = true;
      poiGroup.add(tower);
      const fireBeacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.4, 0),
        new THREE.MeshBasicMaterial({ color: 0xff4d2e }),
      );
      fireBeacon.position.set(0, 14, 0);
      poiGroup.add(fireBeacon);
      beaconLights.push(fireBeacon);
    }

    // Subtle Atmospheric Landmark Signal Column & Desert Pennant Banner so each of the 9 rare POIs
    // draws the eye across the rolling dunes from far away!
    const signalColor =
      poi.kind === 'town'
        ? 0xffe066
        : poi.kind === 'outpost'
          ? 0x38e2b5
          : poi.kind === 'fortress' || poi.kind === 'raider_camp'
            ? 0xff4532
            : poi.kind === 'raid_site' || poi.kind === 'wreck'
              ? 0xff8c2b
              : poi.kind === 'cave' || poi.kind === 'oasis'
                ? 0x4de0ff
                : 0xf4c430;
    const beamH = poi.kind === 'town' ? 95 : poi.kind === 'fortress' ? 82 : 58;
    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 2.2, beamH, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: signalColor,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beamMesh.position.set(0, beamH * 0.5 + 4, 0);
    poiGroup.add(beamMesh);

    // Tall Desert Pennant Pole at the POI entrance
    const bannerOffset = Math.min(poi.radius * 0.55, 24);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 13, 6), steelMat);
    pole.position.set(bannerOffset, 6.5, bannerOffset * 0.4);
    pole.castShadow = true;
    poiGroup.add(pole);

    const pennant = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 2.2),
      new THREE.MeshStandardMaterial({
        color: signalColor,
        emissive: signalColor,
        emissiveIntensity: 0.22,
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    pennant.position.set(bannerOffset + 2.3, 11.4, bannerOffset * 0.4);
    poiGroup.add(pennant);

    group.add(poiGroup);
  }

  // Dynamic Sand & Dust Particle Cloud orbiting the camera
  const particleCount = 1300;
  const pPositions = new Float32Array(particleCount * 3);
  const pOffsets = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pOffsets[i * 3] = (Math.random() - 0.5) * 90;
    pOffsets[i * 3 + 1] = Math.random() * 26 - 2;
    pOffsets[i * 3 + 2] = (Math.random() - 0.5) * 90;
    pPositions[i * 3] = pOffsets[i * 3];
    pPositions[i * 3 + 1] = pOffsets[i * 3 + 1];
    pPositions[i * 3 + 2] = pOffsets[i * 3 + 2];
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xe6b87d,
    size: 0.48,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);

  const clearSky = new THREE.Color(0xdca874);
  const duskSky = new THREE.Color(0xb86a42);
  const nightSky = new THREE.Color(0x28324a);
  const stormSky = new THREE.Color(0xa65324);
  const currentSky = new THREE.Color();

  let pulseClock = 0;

  return {
    group,
    sunLight,
    hemiLight,
    fog,
    sunDisc,
    beaconLights,
    update(
      dt: number,
      cameraPos: THREE.Vector3,
      weather: WeatherState,
      timeOfDay: number,
      stormObstacles?: StormObstacleContext,
    ) {
      pulseClock += dt;

      // Sun arc across desert sky
      const sunAngle = timeOfDay * Math.PI * 2;
      const sunHeight = Math.sin(sunAngle) * 260;
      const sunHoriz = Math.cos(sunAngle) * 320;
      const dayFactor = Math.max(0.18, Math.sin(sunAngle) * 0.8 + 0.35);

      sunLight.position.set(
        cameraPos.x + sunHoriz * 0.65,
        Math.max(45, sunHeight),
        cameraPos.z - 180,
      );
      sunLight.target.position.set(cameraPos.x, cameraPos.y, cameraPos.z);
      sunLight.target.updateMatrixWorld();

      sunDisc.position.set(
        cameraPos.x + sunHoriz * 3.2,
        Math.max(-80, sunHeight * 2.5),
        cameraPos.z - 1400,
      );

      // Blend sky & fog based on time of day + Sandstorm intensity
      if (dayFactor > 0.65) {
        currentSky.copy(clearSky);
      } else if (dayFactor > 0.32) {
        currentSky.copy(duskSky).lerp(clearSky, (dayFactor - 0.32) / 0.33);
      } else {
        currentSky.copy(nightSky).lerp(duskSky, (dayFactor - 0.18) / 0.14);
      }

      const stormI = weather.intensity;
      currentSky.lerp(stormSky, stormI * 0.88);
      (scene.background as THREE.Color).copy(currentSky);
      fog.color.copy(currentSky);
      fog.density = 0.00046 + stormI * 0.0165; // Monumental 7.2 km clear-sky visibility; blinding in haboobs!

      sunLight.intensity = (0.7 + dayFactor * 1.65) * (1 - stormI * 0.62);
      hemiLight.intensity = (0.45 + dayFactor * 0.55) * (1 - stormI * 0.35);

      // Pre-filter nearby static world obstacles & Crawler geometry for real 3D sandstorm particle collision!
      const nearbyCols: SolidCollider[] = [];
      let checkCrawler = false;
      let cosC = 1;
      let sinC = 0;
      let cHalfW = 0;
      let cHalfL = 0;
      let gridW = 0;
      let gridL = 0;
      const crawler = stormObstacles?.crawler;

      if (stormObstacles && stormI > 0.04) {
        for (const col of stormObstacles.worldColliders) {
          const cx = col.kind === 'circle' ? col.x : col.cx;
          const cz = col.kind === 'circle' ? col.z : col.cz;
          const pad = col.kind === 'circle' ? col.radius : Math.max(col.halfW, col.halfD);
          if (Math.abs(cx - cameraPos.x) < 52 + pad && Math.abs(cz - cameraPos.z) < 52 + pad) {
            nearbyCols.push(col);
          }
        }
        if (crawler) {
          const cSpan = Math.max(getDeckHalfWidth(crawler.cols), getDeckHalfLength(crawler.rows)) + 55;
          if (Math.hypot(crawler.x - cameraPos.x, crawler.z - cameraPos.z) < cSpan) {
            checkCrawler = true;
            cosC = Math.cos(crawler.yaw);
            sinC = Math.sin(crawler.yaw);
            cHalfW = getDeckHalfWidth(crawler.cols) + 3.4;
            cHalfL = getDeckHalfLength(crawler.rows) + 1.2;
            gridW = crawler.cols * TILE_SIZE;
            gridL = crawler.rows * TILE_SIZE;
          }
        }
      }

      // Animate drifting desert sand particles — colliding with solid rocks, walls, buildings & Crawler hull!
      const windSpeed = 5 + stormI * 44;
      const dirX = Math.cos(weather.windAngle);
      const dirZ = Math.sin(weather.windAngle);
      const perpX = -dirZ;
      const perpZ = dirX;
      const wx = dirX * windSpeed * dt;
      const wz = dirZ * windSpeed * dt;
      const pos = dustGeo.attributes.position as THREE.BufferAttribute;

      for (let i = 0; i < particleCount; i++) {
        let ox = pOffsets[i * 3] + wx;
        let oy = pOffsets[i * 3 + 1] + Math.sin(pulseClock * 2 + i) * 0.6 * dt;
        let oz = pOffsets[i * 3 + 2] + wz;

        let respawnUpwind = false;
        if (ox > 45 || ox < -45 || oz > 45 || oz < -45) {
          respawnUpwind = true;
        }
        if (oy > 24) oy -= 26;
        if (oy < -2) oy += 26;

        // Real 3D particle-vs-obstacle collision: sand slams into solid objects and stops instead of passing through!
        if (!respawnUpwind && stormObstacles && stormI > 0.04) {
          const px = cameraPos.x + ox;
          const py = cameraPos.y + oy;
          const pz = cameraPos.z + oz;

          for (let j = 0; j < nearbyCols.length; j++) {
            if (pointHitsStaticCollider(px, py, pz, nearbyCols[j])) {
              respawnUpwind = true;
              break;
            }
          }

          if (!respawnUpwind && checkCrawler && crawler) {
            const dxC = px - crawler.x;
            const dzC = pz - crawler.z;
            const lx = dxC * cosC - dzC * sinC;
            const lz = dxC * sinC + dzC * cosC;
            const ly = py - crawler.y;

            // Collide with colossal Crawler hull & caterpillar tracks
            if (ly >= 0 && ly <= DECK_HEIGHT && Math.abs(lx) <= cHalfW && lz >= -cHalfL - BOW_APRON && lz <= cHalfL) {
              respawnUpwind = true;
            } else if (ly > DECK_HEIGHT && ly <= DECK_HEIGHT + 13) {
              // Collide with completed deck buildings & Bulwark Walls!
              const relY = ly - DECK_HEIGHT;
              for (let m = 0; m < crawler.modules.length; m++) {
                const mod = crawler.modules[m];
                if (!isModuleComplete(mod)) continue;
                const tileX = -gridW / 2 + (mod.col + 0.5) * TILE_SIZE;
                const tileZ = -gridL / 2 + (mod.row + 0.5) * TILE_SIZE;
                const mx = lx - tileX;
                const mz = lz - tileZ;
                if (Math.abs(mx) > 13 || Math.abs(mz) > 13) continue;
                const rot = (mod.rotation * Math.PI) / 2;
                const cosM = Math.cos(rot);
                const sinM = Math.sin(rot);
                const rx = mx * cosM - mz * sinM;
                const rz = mx * sinM + mz * cosM;
                const boxes = getModuleLocalBoxes(mod.type);
                for (let b = 0; b < boxes.length; b++) {
                  const box = boxes[b];
                  if (
                    relY >= box.minY &&
                    relY <= box.maxY &&
                    rx >= box.minX &&
                    rx <= box.maxX &&
                    rz >= box.minZ &&
                    rz <= box.maxZ
                  ) {
                    respawnUpwind = true;
                    break;
                  }
                }
                if (respawnUpwind) break;
              }
            }
          }
        }

        if (respawnUpwind) {
          // Recycle cleanly to the upwind face so every solid object casts a true, calm 3D wind-shadow behind it!
          const spread = (Math.random() - 0.5) * 84;
          const depth = 38 + Math.random() * 7;
          ox = -dirX * depth + perpX * spread;
          oz = -dirZ * depth + perpZ * spread;
          oy = Math.random() * 26 - 2;
        }

        pOffsets[i * 3] = ox;
        pOffsets[i * 3 + 1] = oy;
        pOffsets[i * 3 + 2] = oz;

        pos.setXYZ(i, cameraPos.x + ox, cameraPos.y + oy, cameraPos.z + oz);
      }
      pos.needsUpdate = true;
      dustMat.opacity = 0.22 + stormI * 0.68;
      dustMat.size = 0.38 + stormI * 0.85;

      // Pulse POI beacons so landmarks catch the eye across the vast dunes
      const s = 0.85 + Math.sin(pulseClock * 4.2) * 0.25;
      for (const b of beaconLights) {
        b.scale.setScalar(s);
      }
    },
  };
}
