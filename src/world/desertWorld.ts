import * as THREE from 'three';
import { getTerrainHeight } from '../game/terrain';
import { POI, WeatherState, WORLD_RADIUS } from '../game/types';
import { ProceduralTextureSet } from './textures';

export interface DesertWorld {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  sunDisc: THREE.Mesh;
  beaconLights: THREE.Mesh[];
  update(dt: number, cameraPos: THREE.Vector3, weather: WeatherState, timeOfDay: number): void;
}

export function createDesertWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  pois: POI[],
): DesertWorld {
  const group = new THREE.Group();
  scene.add(group);

  // Atmospheric Desert Fog & Sky Color
  const fog = new THREE.FogExp2(0xe4b986, 0.0017);
  scene.fog = fog;
  scene.background = new THREE.Color(0xdca874);

  // Sun + Hemisphere Bounce Lighting
  const hemiLight = new THREE.HemisphereLight(0xffe6bd, 0x8f5d32, 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d0, 2.15);
  sunLight.position.set(160, 210, -110);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 520;
  const shadowSpan = 120;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Blazing Desert Sun Disc
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(28, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff5cc, fog: false }),
  );
  scene.add(sunDisc);

  // High-resolution displaced desert terrain mesh
  const terrainSize = WORLD_RADIUS * 2.15;
  const segments = 200;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cLow = new THREE.Color(0xc58d52);
  const cMid = new THREE.Color(0xdba86e);
  const cHigh = new THREE.Color(0xa8643c); // Red-rock canyon rim
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    if (y > 14) {
      tmpColor.copy(cMid).lerp(cHigh, Math.min(1, (y - 14) / 22));
    } else {
      const t = Math.max(0, Math.min(1, (y + 6) / 16));
      tmpColor.copy(cLow).lerp(cMid, t);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.sand,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Scenic Mesas, Boulders, Ancient Rib Bones & Rusted Pylons across the basin
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9b5d3b, roughness: 0.92, metalness: 0.05 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe3d7be, roughness: 0.85, metalness: 0.02 });
  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rustPlate, roughness: 0.82, metalness: 0.45 });

  // Distant sandstone mesas for horizon silhouettes & navigation landmarks
  const mesaCoords: Array<[number, number, number, number]> = [
    [-460, -410, 68, 42],
    [490, -390, 82, 54],
    [470, 440, 74, 48],
    [-480, 420, 90, 58],
    [0, -560, 95, 52],
    [570, 40, 64, 38],
    [-550, -60, 72, 46],
    [220, 460, 55, 34],
  ];
  for (const [mx, mz, rad, h] of mesaCoords) {
    const my = getTerrainHeight(mx, mz);
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.65, rad, h, 7), rockMat);
    mesa.position.set(mx, my + h * 0.42, mz);
    mesa.rotation.y = (mx + mz) * 0.01;
    mesa.castShadow = true;
    mesa.receiveShadow = true;
    group.add(mesa);
  }

  // Scattered sandstone spires, desert boulders, and ancient leviathan ribs
  for (let i = 0; i < 65; i++) {
    const ang = i * 2.39996;
    const dist = 75 + ((i * 83) % (WORLD_RADIUS - 150));
    const rx = Math.cos(ang) * dist;
    const rz = Math.sin(ang) * dist;
    // Keep clear of POIs
    if (pois.some((p) => Math.hypot(p.x - rx, p.z - rz) < p.radius + 18)) continue;
    const ry = getTerrainHeight(rx, rz);

    if (i % 9 === 0) {
      // Giant bleached desert leviathan ribcage arc
      const ribGroup = new THREE.Group();
      ribGroup.position.set(rx, ry, rz);
      ribGroup.rotation.y = ang;
      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(6 + r * 0.5, 0.45, 6, 14, Math.PI * 0.72), boneMat);
        rib.position.set(0, -1.2, r * 3.8);
        rib.rotation.z = -0.3;
        rib.castShadow = true;
        ribGroup.add(rib);
      }
      group.add(ribGroup);
    } else if (i % 7 === 0) {
      // Tilted rusted desert power pylon
      const pylon = new THREE.Group();
      pylon.position.set(rx, ry, rz);
      pylon.rotation.set(0.16, ang, 0.12);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.65, 16, 6), rustMat);
      pole.position.y = 7.5;
      pole.castShadow = true;
      pylon.add(pole);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(7, 0.45, 0.45), rustMat);
      cross.position.y = 13.5;
      pylon.add(cross);
      group.add(pylon);
    } else {
      const s = 1.6 + (i % 5) * 1.1;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.position.set(rx, ry + s * 0.35, rz);
      rock.scale.set(1.2, 0.7, 1.0);
      rock.rotation.set(i, i * 0.7, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
  }

  // Build 3D Structures for Every POI (Outposts, Wrecks, Oases, Raider Camps)
  const beaconLights: THREE.Mesh[] = [];
  const tarpMat = new THREE.MeshStandardMaterial({ map: textures.canvasTarp, roughness: 0.9, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshStandardMaterial({ map: textures.corrugated, roughness: 0.7, metalness: 0.5 });

  for (const poi of pois) {
    const py = getTerrainHeight(poi.x, poi.z);
    const poiGroup = new THREE.Group();
    poiGroup.position.set(poi.x, py, poi.z);

    if (poi.kind === 'outpost') {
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
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.4, 36, 4), rustMat);
      tower.position.set(-9, 18, -7);
      tower.castShadow = true;
      poiGroup.add(tower);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(1.4, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x4ef2a1 }),
      );
      beacon.position.set(-9, 36.8, -7);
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
        new THREE.CylinderGeometry(0.2, 0.2, 11, 6),
        new THREE.MeshBasicMaterial({ color: 0xf39c12, transparent: true, opacity: 0.45 }),
      );
      flare.position.set(0, 8, 0);
      poiGroup.add(flare);
      beaconLights.push(flare);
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
    update(dt: number, cameraPos: THREE.Vector3, weather: WeatherState, timeOfDay: number) {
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
        cameraPos.x + sunHoriz * 1.4,
        Math.max(-40, sunHeight * 1.3),
        cameraPos.z - 420,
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
      fog.density = 0.00145 + stormI * 0.0155; // Blinding haboob visibility drop!

      sunLight.intensity = (0.7 + dayFactor * 1.65) * (1 - stormI * 0.62);
      hemiLight.intensity = (0.45 + dayFactor * 0.55) * (1 - stormI * 0.35);

      // Animate drifting desert sand particles (gentle breeze -> furious storm sheet)
      const windSpeed = 5 + stormI * 44;
      const wx = Math.cos(weather.windAngle) * windSpeed * dt;
      const wz = Math.sin(weather.windAngle) * windSpeed * dt;
      const pos = dustGeo.attributes.position as THREE.BufferAttribute;

      for (let i = 0; i < particleCount; i++) {
        let ox = pOffsets[i * 3] + wx;
        let oy = pOffsets[i * 3 + 1] + Math.sin(pulseClock * 2 + i) * 0.6 * dt;
        let oz = pOffsets[i * 3 + 2] + wz;
        if (ox > 45) ox -= 90;
        if (ox < -45) ox += 90;
        if (oz > 45) oz -= 90;
        if (oz < -45) oz += 90;
        if (oy > 24) oy -= 26;
        if (oy < -2) oy += 26;

        pOffsets[i * 3] = ox;
        pOffsets[i * 3 + 1] = oy;
        pOffsets[i * 3 + 2] = oz;

        pos.setXYZ(i, cameraPos.x + ox, cameraPos.y + oy, cameraPos.z + oz);
      }
      pos.needsUpdate = true;
      dustMat.opacity = 0.22 + stormI * 0.68;
      dustMat.size = 0.38 + stormI * 0.85;

      // Pulse POI beacons so landmarks catch the eye across the dunes
      const s = 0.85 + Math.sin(pulseClock * 4.2) * 0.25;
      for (const b of beaconLights) {
        b.scale.setScalar(s);
      }
    },
  };
}
