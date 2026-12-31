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
import { GameAssets } from './assetLoader';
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
  _textures: ProceduralTextureSet,
  pois: POI[],
  assets: GameAssets,
): DesertWorld {
  const group = new THREE.Group();
  scene.add(group);

  // Atmospheric Desert Fog & Sky Color (vast 7.2 km horizon when clear, blinding in haboobs)
  const fog = new THREE.FogExp2(0xe4b986, 0.00046);
  scene.fog = fog;
  scene.background = new THREE.Color(0xdca874);

  // Atmospheric Desert Sky Dome with Horizon Heat Haze & Solar Corona Glow
  const skyUniforms = {
    uZenith: { value: new THREE.Color(0x4a739e) },
    uHorizon: { value: new THREE.Color(0xeab880) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.5, -0.7).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1c4) },
    uStorm: { value: 0.0 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(3600, 28, 18),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uStorm;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));
          float sunDot = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 12.0) * 0.42 * (1.0 - uStorm * 0.75);
          float core = pow(sunDot, 160.0) * 1.6 * (1.0 - uStorm * 0.85);
          col += uSunColor * (halo + core);
          // Dusty warm haze band near desert horizon
          float haze = exp(-abs(vDir.y) * 9.5) * (0.35 + uStorm * 0.55);
          col = mix(col, uHorizon, clamp(haze, 0.0, 0.92));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // Sun + Hemisphere Bounce Lighting (balanced with Cycles Nishita HDRI IBL!)
  const hemiLight = new THREE.HemisphereLight(0xffe6bd, 0x8f5d32, 0.42);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d0, 2.35);
  sunLight.position.set(220, 290, -160);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 25;
  sunLight.shadow.camera.far = 620;
  const shadowSpan = 135;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.00025;
  sunLight.shadow.normalBias = 0.09;
  sunLight.shadow.radius = 3.5;
  sunLight.shadow.intensity = 0.88;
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

  const terrainMat = assets.makePbrMaterial('sand_dunes', {
    repeatX: 340,
    repeatY: 340,
    vertexColors: true,
    metalness: 0.02,
    roughness: 1.0,
    normalScale: 1.45,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Full 512px PBR Materials (Albedo + Roughness + Normal Maps) for Desert Structures & POIs
  const rockMat = assets.makePbrMaterial('rock_sandstone', { repeatX: 3, repeatY: 3, color: 0xecc4a8, metalness: 0.04, normalScale: 1.4 });
  const sandstoneDarkMat = assets.makePbrMaterial('rock_sandstone', { repeatX: 4, repeatY: 2, color: 0xb68b72, metalness: 0.04, normalScale: 1.45 });
  const plazaMat = assets.makePbrMaterial('adobe_stone', { repeatX: 12, repeatY: 12, color: 0xa2907e, metalness: 0.06, normalScale: 1.25 });
  const charredMat = assets.makePbrMaterial('metal_rust', { repeatX: 2, repeatY: 2, color: 0x3e3632, metalness: 0.32, normalScale: 1.2 });
  const woodMat = assets.makePbrMaterial('wood_desert', { repeatX: 2, repeatY: 2, color: 0xdcb894, metalness: 0.04, normalScale: 1.15 });
  const rustMat = assets.makePbrMaterial('metal_rust', { repeatX: 3, repeatY: 2, color: 0xe8cab2, metalness: 0.48, normalScale: 1.2 });
  const fuelSiloMat = assets.makePbrMaterial('metal_gunmetal', { repeatX: 2, repeatY: 2, color: 0xe2a828, metalness: 0.44, normalScale: 0.85, useAlbedo: false });
  const warmWindowMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

  for (const m of SCENIC_MESAS) {
    const my = getTerrainHeight(m.x, m.z);
    const mesa = assets.cloneModel('world_mesa');
    if (mesa) {
      mesa.position.set(m.x, my - 4.0, m.z);
      mesa.scale.set(m.radius, m.height, m.radius);
      mesa.rotation.y = (m.x + m.z) * 0.01;
      group.add(mesa);
    } else {
      const fb = new THREE.Mesh(new THREE.CylinderGeometry(m.radius * 0.65, m.radius, m.height, 8), rockMat);
      fb.position.set(m.x, my + m.height * 0.42, m.z);
      group.add(fb);
    }
  }

  const scenicProps = generateScenicProps(pois);
  for (let i = 0; i < scenicProps.length; i++) {
    const prop = scenicProps[i];
    const ry = getTerrainHeight(prop.x, prop.z);

    if (prop.kind === 'ribs') {
      const ribs = assets.cloneModel('world_leviathan_ribs');
      if (ribs) {
        ribs.position.set(prop.x, ry, prop.z);
        ribs.rotation.y = prop.angle;
        group.add(ribs);
      }
    } else if (prop.kind === 'pylon') {
      const pylon = assets.cloneModel('world_rusted_pylon');
      if (pylon) {
        pylon.position.set(prop.x, ry - 0.3, prop.z);
        pylon.rotation.set(0.14, prop.angle, 0.1);
        group.add(pylon);
      }
    } else {
      const rock = assets.cloneModel('world_rock_boulder');
      if (rock) {
        rock.position.set(prop.x, ry - prop.radius * 0.08, prop.z);
        rock.scale.setScalar(prop.radius);
        rock.rotation.set(0, prop.angle + i * 0.7, 0);
        group.add(rock);
      }
    }
  }

  // Build 3D Structures for Every POI (upgraded with UV-mapped PBR Blender GLBs!)
  const beaconLights: THREE.Mesh[] = [];
  const tarpMat = assets.makePbrMaterial('fabric_canvas', { repeatX: 3, repeatY: 3, color: 0xf4e4c8, metalness: 0.02, normalScale: 0.95, side: THREE.DoubleSide });
  const steelMat = assets.makePbrMaterial('metal_corrugated', { repeatX: 3, repeatY: 2, color: 0xdcd6d0, metalness: 0.54, normalScale: 1.3 });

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

      // 4 Corner Guard Bastion Towers (Blender Citadel Bastions!)
      for (const [bx, bz] of [[-60, -60], [60, -60], [-60, 60], [60, 60]]) {
        const bastion = assets.cloneModel('world_fortress_bastion');
        if (bastion) {
          bastion.position.set(bx, 0, bz);
          poiGroup.add(bastion);
        }
      }

      // 3. Blender Desert Guild Town Hall (NW) + Soaring 52m Blender City Radio Spire!
      const townHall = assets.cloneModel('world_town_hall');
      if (townHall) {
        townHall.position.set(-24, 0, -24);
        poiGroup.add(townHall);
      }
      const spire = assets.cloneModel('world_radio_spire');
      if (spire) {
        spire.position.set(-28, 0, -28);
        spire.scale.set(1.25, 1.35, 1.25);
        poiGroup.add(spire);
      }
      const cityBeacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.6, 0),
        new THREE.MeshBasicMaterial({ color: 0xffe066 }),
      );
      cityBeacon.position.set(-28, 54.5, -28);
      poiGroup.add(cityBeacon);
      beaconLights.push(cityBeacon);

      // 4. Blender Grand Market Pavilion (NE) + Canvas Bazaar Awning + Trade Broker Kiosk
      const market = assets.cloneModel('world_town_market');
      if (market) {
        market.position.set(25, 0, -24);
        poiGroup.add(market);
      }
      const marketCanopy = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), tarpMat);
      marketCanopy.rotation.x = -Math.PI / 2 + 0.1;
      marketCanopy.position.set(18, 7.6, -15);
      poiGroup.add(marketCanopy);

      const townKiosk = assets.cloneModel('world_trade_kiosk');
      if (townKiosk) {
        townKiosk.position.set(11, 0.4, -12);
        poiGroup.add(townKiosk);
      }

      // 5. Blender Mechanic's Garage & Fuel Depot (SW) + Twin Yellow Gasoline Silos
      const garage = assets.cloneModel('world_town_garage');
      if (garage) {
        garage.position.set(-26, 0, 24);
        poiGroup.add(garage);
      }
      for (const sz of [20, 28]) {
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 11, 14), fuelSiloMat);
        silo.position.set(-38, 5.5, sz);
        silo.castShadow = true;
        silo.receiveShadow = true;
        poiGroup.add(silo);
      }

      // 6. Blender Aquifer Water Tower & Cistern Hall (SE)
      const waterTower = assets.cloneModel('world_town_watertower');
      if (waterTower) {
        waterTower.position.set(26, 0, 26);
        poiGroup.add(waterTower);
      }

      // 7. Blender Two-Story Drifter's Inn & Tavern (West Avenue)
      const inn = assets.cloneModel('world_town_inn');
      if (inn) {
        inn.position.set(-44, 0, 0);
        poiGroup.add(inn);
      }

      // 8. Blender Refinery Foundry Row (East Avenue) + Twin Smokestacks
      const foundry = assets.cloneModel('world_town_foundry');
      if (foundry) {
        foundry.position.set(44, 0, 0);
        poiGroup.add(foundry);
      }

      // 9. Blender North & South Bazaar Shophouses + Street Lanterns lining the Main Avenues
      for (const [sx, sz] of [[-22, -47], [22, -47], [-22, 48], [22, 48]]) {
        const shop = assets.cloneModel('world_town_shop');
        if (shop) {
          shop.position.set(sx, 0, sz);
          if (sz > 0) shop.rotation.y = Math.PI;
          poiGroup.add(shop);
        }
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
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(20, 23, 1.4, 12), plazaMat);
      pad.position.y = 0.4;
      pad.receiveShadow = true;
      poiGroup.add(pad);

      // Blender Armored Frontier Trade Bunker
      const bunker = assets.cloneModel('world_outpost_bunker');
      if (bunker) {
        bunker.position.set(-4, 0.8, -3);
        poiGroup.add(bunker);
      }

      // Market Canvas Awning
      const awning = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), tarpMat);
      awning.rotation.x = -Math.PI / 2 + 0.12;
      awning.position.set(4, 5.2, 3);
      awning.castShadow = true;
      poiGroup.add(awning);

      for (const [px, pz] of [[-2, 7], [10, 7], [10, -1]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 5.2, 6), rustMat);
        pole.position.set(px, 2.8, pz);
        poiGroup.add(pole);
      }

      // Blender Glowing Trade Terminal Kiosk
      const kiosk = assets.cloneModel('world_trade_kiosk');
      if (kiosk) {
        kiosk.position.set(4, 1.0, 3.5);
        poiGroup.add(kiosk);
      }

      // Towering Blender Radio Beacon Spire
      const tower = assets.cloneModel('world_radio_spire');
      if (tower) {
        tower.position.set(-9, 0.5, -7);
        poiGroup.add(tower);
      }

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(1.7, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x4ef2a1 }),
      );
      beacon.position.set(-9, 40.5, -7);
      poiGroup.add(beacon);
      beaconLights.push(beacon);
    } else if (poi.kind === 'wreck') {
      const wreck = assets.cloneModel('world_wreck_hulk');
      if (wreck) {
        poiGroup.add(wreck);
      }

      const flare = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 13, 6),
        new THREE.MeshBasicMaterial({ color: 0xf39c12, transparent: true, opacity: 0.45 }),
      );
      flare.position.set(0, 8, 0);
      poiGroup.add(flare);
      beaconLights.push(flare);
    } else if (poi.kind === 'caravan') {
      const wagons: Array<[number, number, number, number]> = [
        [-7, -4, 0.35, 0.24],
        [4, 2, -0.5, -0.28],
        [14, -7, 0.8, 0.18],
      ];
      for (const [dx, dz, rotY, tiltZ] of wagons) {
        const wg = assets.cloneModel('world_caravan_wagon');
        if (wg) {
          wg.position.set(dx, 0.1, dz);
          wg.rotation.y = rotY;
          wg.rotation.z = tiltZ;
          poiGroup.add(wg);
        }
      }

      const ribs = assets.cloneModel('world_leviathan_ribs');
      if (ribs) {
        ribs.position.set(-1.5, 0, 7.2);
        ribs.scale.setScalar(0.36);
        ribs.rotation.y = 0.4;
        poiGroup.add(ribs);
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
      for (const [dx, dz, rot] of [[-6, 3, 0.7], [8, -4, -0.4]]) {
        const hulk = assets.cloneModel('world_raid_hulk');
        if (hulk) {
          hulk.position.set(dx, 0.1, dz);
          hulk.rotation.y = rot;
          poiGroup.add(hulk);
        }
      }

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

      for (const [bx, bz] of [[-34, -34], [34, -34], [-34, 34], [34, 34]]) {
        const bastion = assets.cloneModel('world_fortress_bastion');
        if (bastion) {
          bastion.position.set(bx, 0, bz);
          poiGroup.add(bastion);
        }
      }

      // Blender Citadel Warlord Keep + Radio Signal Spire
      const keep = assets.cloneModel('world_fortress_keep');
      if (keep) {
        keep.position.set(0, 0, -10);
        poiGroup.add(keep);
      }

      const spire = assets.cloneModel('world_radio_spire');
      if (spire) {
        spire.position.set(0, 21.0, -10);
        spire.scale.set(0.65, 0.65, 0.65);
        poiGroup.add(spire);
      }

      const signal = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.4, 0),
        new THREE.MeshBasicMaterial({ color: 0xff3b2f }),
      );
      signal.position.set(0, 46, -10);
      poiGroup.add(signal);
      beaconLights.push(signal);
    } else if (poi.kind === 'cave') {
      for (const px of [-10, 10]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.4, 13.5, 10), rockMat);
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

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(27, 4.2, 21), rockMat);
      canopy.position.set(0, 13.4, -3.5);
      canopy.rotation.x = 0.08;
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      poiGroup.add(canopy);

      const ridge = assets.cloneModel('world_rock_boulder');
      if (ridge) {
        ridge.position.set(0, 13.5, -5.0);
        ridge.scale.set(14.5, 5.5, 10.5);
        poiGroup.add(ridge);
      }

      const seep = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.5, 0.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x26a6b8, emissive: 0x0a3c48, roughness: 0.15, metalness: 0.2 }),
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
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(12, 13, 0.4, 24),
        new THREE.MeshStandardMaterial({
          color: 0x1ea8b8,
          emissive: 0x0a4a55,
          roughness: 0.12,
          metalness: 0.28,
        }),
      );
      water.position.y = 0.05;
      poiGroup.add(water);

      for (let t = 0; t < 6; t++) {
        const ta = (t / 6) * Math.PI * 2 + 0.3;
        const tx = Math.cos(ta) * 13.5;
        const tz = Math.sin(ta) * 13.5;
        const palm = assets.cloneModel('world_desert_palm');
        if (palm) {
          palm.position.set(tx, -0.2, tz);
          palm.rotation.y = ta + 1.2;
          palm.scale.setScalar(0.92 + (t % 3) * 0.14);
          poiGroup.add(palm);
        }
      }
    } else if (poi.kind === 'raider_camp') {
      // Circular scrap spike barricade & Blender Raider Watchtower
      for (let s = 0; s < 10; s++) {
        const sa = (s / 10) * Math.PI * 2;
        if (s === 0 || s === 5) continue;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.6, 0.9), steelMat);
        wall.position.set(Math.cos(sa) * 16, 1.8, Math.sin(sa) * 16);
        wall.rotation.y = -sa + Math.PI / 2;
        wall.castShadow = true;
        wall.receiveShadow = true;
        poiGroup.add(wall);
      }
      const tower = assets.cloneModel('world_camp_tower');
      if (tower) {
        poiGroup.add(tower);
      }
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
    map: assets.vfx.sandWisp ?? undefined,
    color: 0xe6b87d,
    size: 1.45,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);

  const clearSky = new THREE.Color(0xdca874);
  const duskSky = new THREE.Color(0xb86a42);
  const nightSky = new THREE.Color(0x28324a);
  const stormSky = new THREE.Color(0xa65324);
  const zenithClear = new THREE.Color(0x466d98);
  const zenithDusk = new THREE.Color(0x482f4e);
  const zenithNight = new THREE.Color(0x0f1628);
  const currentSky = new THREE.Color();
  const currentZenith = new THREE.Color();

  const sunNoonColor = new THREE.Color(0xfff4da);
  const sunGoldenColor = new THREE.Color(0xffb463);
  const sunNightColor = new THREE.Color(0x6d89c4);
  const shadowTexelWorld = (shadowSpan * 2) / 2048;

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
      skyDome.position.copy(cameraPos);

      // Sun arc across desert sky with texel-snapped shadow target (eliminates soft-shadow shimmer!)
      const sunAngle = timeOfDay * Math.PI * 2;
      const sunHeight = Math.sin(sunAngle) * 260;
      const sunHoriz = Math.cos(sunAngle) * 320;
      const dayFactor = Math.max(0.18, Math.sin(sunAngle) * 0.8 + 0.35);

      const snapX = Math.round(cameraPos.x / shadowTexelWorld) * shadowTexelWorld;
      const snapZ = Math.round(cameraPos.z / shadowTexelWorld) * shadowTexelWorld;
      const snapY = Math.round(cameraPos.y / shadowTexelWorld) * shadowTexelWorld;

      sunLight.position.set(
        snapX + sunHoriz * 0.65,
        snapY + Math.max(58, sunHeight),
        snapZ - 180,
      );
      sunLight.target.position.set(snapX, snapY, snapZ);
      sunLight.target.updateMatrixWorld();

      sunDisc.position.set(
        cameraPos.x + sunHoriz * 3.2,
        Math.max(-80, sunHeight * 2.5),
        cameraPos.z - 1400,
      );

      // Blend sky, fog, and sunlight warmth based on time of day + Sandstorm intensity
      if (dayFactor > 0.65) {
        currentSky.copy(clearSky);
        currentZenith.copy(zenithClear);
        sunLight.color.copy(sunGoldenColor).lerp(sunNoonColor, Math.min(1, (dayFactor - 0.65) / 0.35));
      } else if (dayFactor > 0.32) {
        const t = (dayFactor - 0.32) / 0.33;
        currentSky.copy(duskSky).lerp(clearSky, t);
        currentZenith.copy(zenithDusk).lerp(zenithClear, t);
        sunLight.color.copy(sunGoldenColor);
      } else {
        const t = (dayFactor - 0.18) / 0.14;
        currentSky.copy(nightSky).lerp(duskSky, t);
        currentZenith.copy(zenithNight).lerp(zenithDusk, t);
        sunLight.color.copy(sunNightColor).lerp(sunGoldenColor, t);
      }

      const stormI = weather.intensity;
      currentSky.lerp(stormSky, stormI * 0.88);
      currentZenith.lerp(stormSky, stormI * 0.82);
      (scene.background as THREE.Color).copy(currentSky);
      fog.color.copy(currentSky);
      fog.density = 0.00046 + stormI * 0.0165;

      skyUniforms.uHorizon.value.copy(currentSky);
      skyUniforms.uZenith.value.copy(currentZenith);
      skyUniforms.uSunDir.value.set(sunHoriz * 3.2, Math.max(-80, sunHeight * 2.5), -1400).normalize();
      skyUniforms.uStorm.value = stormI;

      // Physically-balanced HDRI IBL + Direct Sun + Storm-Diffused Soft Shadows
      scene.environmentIntensity = (0.18 + dayFactor * 0.36) * (1 - stormI * 0.38);
      scene.environmentRotation.y = sunAngle * 0.25;

      sunLight.intensity = (0.65 + dayFactor * 1.95) * (1 - stormI * 0.66);
      hemiLight.intensity = (0.12 + dayFactor * 0.16) * (1 - stormI * 0.35);
      sunLight.shadow.intensity = 0.92 * (1 - stormI * 0.68);
      sunLight.shadow.radius = 4.5 + stormI * 4.5;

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
      dustMat.opacity = 0.28 + stormI * 0.68;
      dustMat.size = 1.15 + stormI * 2.25;

      // Pulse POI beacons so landmarks catch the eye across the vast dunes
      const s = 0.85 + Math.sin(pulseClock * 4.2) * 0.25;
      for (const b of beaconLights) {
        b.scale.setScalar(s);
      }
    },
  };
}
