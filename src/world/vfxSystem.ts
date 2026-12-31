import * as THREE from 'three';
import { VfxTextureSet } from './assetLoader';

interface FlipbookFX {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  tex: THREE.Texture;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  vy: number;
}

interface ShockwaveFX {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  rotSpeed: number;
}

interface SparkParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface FlashLightFX {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  peakIntensity: number;
}

export interface VfxSystem {
  group: THREE.Group;
  spawnExplosion(x: number, y: number, z: number, scale?: number, color?: number): void;
  spawnSparks(
    x: number,
    y: number,
    z: number,
    opts?: { count?: number; color?: number; speed?: number; size?: number; life?: number; upwardBias?: number },
  ): void;
  spawnSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    opts?: { color?: number; startScale?: number; endScale?: number; life?: number; opacity?: number },
  ): void;
  spawnMuzzleBurst(x: number, y: number, z: number, color?: number, scale?: number): void;
  update(dt: number): void;
}

export function createVfxSystem(scene: THREE.Scene, vfxTex: VfxTextureSet): VfxSystem {
  const group = new THREE.Group();
  scene.add(group);

  const flipbooks: FlipbookFX[] = [];
  const shockwaves: ShockwaveFX[] = [];
  const smokes: SmokeParticle[] = [];
  const sparks: SparkParticle[] = [];
  const lights: FlashLightFX[] = [];

  const ringGeo = new THREE.PlaneGeometry(2.0, 2.0);
  ringGeo.rotateX(-Math.PI / 2);

  // Pool of dynamic point lights so explosions & cannon fire dramatically light the deck & dunes without GC stutter
  const lightPool: THREE.PointLight[] = [];
  for (let i = 0; i < 6; i++) {
    const pt = new THREE.PointLight(0xff9c38, 0, 32, 1.6);
    pt.visible = false;
    group.add(pt);
    lightPool.push(pt);
  }

  function triggerFlashLight(x: number, y: number, z: number, color: number, intensity: number, dist: number, duration: number) {
    let chosen = lightPool.find((l) => !l.visible);
    if (!chosen && lights.length > 0) {
      // Recycle oldest active light
      const oldest = lights.shift()!;
      chosen = oldest.light;
    }
    if (!chosen) return;
    chosen.color.setHex(color);
    chosen.intensity = intensity;
    chosen.distance = dist;
    chosen.position.set(x, y, z);
    chosen.visible = true;
    lights.push({ light: chosen, life: 0, maxLife: duration, peakIntensity: intensity });
  }

  function spawnSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    opts?: { color?: number; startScale?: number; endScale?: number; life?: number; opacity?: number },
  ) {
    // Hard cap active smoke particles to maintain silky 60fps
    if (smokes.length > 180) {
      const old = smokes.shift()!;
      group.remove(old.sprite);
      old.mat.dispose();
    }
    const mat = new THREE.SpriteMaterial({
      map: vfxTex.smokePuff ?? undefined,
      color: opts?.color ?? 0x8a7964,
      transparent: true,
      opacity: opts?.opacity ?? 0.48,
      depthWrite: false,
      rotation: Math.random() * Math.PI * 2,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    const startScale = opts?.startScale ?? 2.0;
    sprite.scale.setScalar(startScale);
    group.add(sprite);

    smokes.push({
      sprite,
      mat,
      vx,
      vy,
      vz,
      life: 0,
      maxLife: opts?.life ?? 2.0,
      startScale,
      endScale: opts?.endScale ?? startScale * 2.8,
      baseOpacity: opts?.opacity ?? 0.48,
      rotSpeed: (Math.random() - 0.5) * 0.9,
    });
  }

  function spawnSparks(
    x: number,
    y: number,
    z: number,
    opts?: { count?: number; color?: number; speed?: number; size?: number; life?: number; upwardBias?: number },
  ) {
    const count = opts?.count ?? 8;
    const color = opts?.color ?? 0xffc84a;
    const speed = opts?.speed ?? 7.5;
    const size = opts?.size ?? 0.42;
    const maxLife = opts?.life ?? 0.52;
    const upward = opts?.upwardBias ?? 0.45;

    for (let i = 0; i < count; i++) {
      if (sparks.length > 220) {
        const old = sparks.shift()!;
        group.remove(old.sprite);
        old.mat.dispose();
      }
      const mat = new THREE.SpriteMaterial({
        map: vfxTex.sparkStreak ?? undefined,
        color,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(x, y, z);
      const s = size * (0.65 + Math.random() * 0.75);
      sprite.scale.set(s, s, 1);
      group.add(sprite);

      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.7 + upward;
      const spd = speed * (0.45 + Math.random() * 0.95);
      sparks.push({
        sprite,
        mat,
        vx: Math.cos(theta) * Math.cos(phi) * spd,
        vy: Math.sin(phi) * spd + 1.5,
        vz: Math.sin(theta) * Math.cos(phi) * spd,
        gravity: 14.5,
        life: 0,
        maxLife: maxLife * (0.65 + Math.random() * 0.65),
        baseScale: s,
      });
    }
  }

  function spawnMuzzleBurst(x: number, y: number, z: number, color = 0xffcb52, scale = 1.6) {
    const mat = new THREE.SpriteMaterial({
      map: vfxTex.muzzleFlash ?? vfxTex.sparkStreak ?? undefined,
      color,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      rotation: Math.random() * Math.PI * 2,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    group.add(sprite);

    // Reuse spark list with zero gravity & short flash life
    sparks.push({
      sprite,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      life: 0,
      maxLife: 0.09,
      baseScale: scale,
    });
    triggerFlashLight(x, y, z, color, 8.0 * Math.min(3, scale), 26, 0.12);
  }

  function spawnExplosion(x: number, y: number, z: number, scale = 4.5, color = 0xff8b2e) {
    const isSmallSpark = scale < 1.1;

    if (isSmallSpark) {
      // Welding/impact spark shower + crisp flash!
      spawnSparks(x, y, z, {
        count: 10,
        color,
        speed: 5.5,
        size: 0.45 * Math.max(0.6, scale),
        life: 0.45,
        upwardBias: 0.5,
      });
      spawnMuzzleBurst(x, y, z, color, scale * 1.45);
      return;
    }

    // 1. Cycles 4x4 Animated 3D Volumetric Fireball Flipbook!
    if (vfxTex.explosionFlipbook) {
      const tex = vfxTex.explosionFlipbook.clone();
      tex.needsUpdate = true;
      tex.repeat.set(0.25, 0.25);
      tex.offset.set(0, 0.75);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: color === 0xff7b24 ? 0xffffff : color,
        transparent: true,
        opacity: 1.0,
        depthWrite: false,
        rotation: Math.random() * Math.PI * 2,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(x, y + scale * 0.25, z);
      sprite.scale.setScalar(scale * 1.3);
      group.add(sprite);
      flipbooks.push({
        sprite,
        mat,
        tex,
        life: 0,
        maxLife: 0.78,
        startScale: scale * 1.35,
        endScale: scale * 3.1,
        vy: 1.8 + scale * 0.35,
      });
    }

    // 2. Expanding Ground/Air Radial Shockwave Ring (rendered in Blender Cycles)
    if (vfxTex.shockwaveRing) {
      const swMat = new THREE.MeshBasicMaterial({
        map: vfxTex.shockwaveRing,
        color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const swMesh = new THREE.Mesh(ringGeo, swMat);
      swMesh.position.set(x, y + 0.22, z);
      swMesh.scale.setScalar(scale * 0.3);
      group.add(swMesh);
      shockwaves.push({
        mesh: swMesh,
        mat: swMat,
        life: 0,
        maxLife: 0.42,
        maxScale: scale * 2.4,
      });
    }

    // 3. Incandescent Spark & Shrapnel Burst
    spawnSparks(x, y + 0.4, z, {
      count: Math.min(22, Math.max(8, Math.round(scale * 3.2))),
      color: 0xffd268,
      speed: 7.5 + scale * 2.2,
      size: 0.35 + scale * 0.08,
      life: 0.65,
      upwardBias: 0.6,
    });

    // 4. Rising Billowy Desert Dust / Soot Plume
    for (let i = 0; i < 3; i++) {
      spawnSmoke(
        x + (Math.random() - 0.5) * scale * 0.5,
        y + 0.6 + Math.random() * scale * 0.35,
        z + (Math.random() - 0.5) * scale * 0.5,
        (Math.random() - 0.5) * 2.4,
        2.6 + Math.random() * 2.2,
        (Math.random() - 0.5) * 2.4,
        {
          color: 0x4a3d33,
          startScale: scale * 0.9,
          endScale: scale * 2.8,
          life: 1.55 + Math.random() * 0.6,
          opacity: 0.55,
        },
      );
    }

    // 5. Dynamic Warm Blast PointLight
    triggerFlashLight(x, y + 1.4, z, color, 16.0 + scale * 5.0, 20 + scale * 7, 0.34);
  }

  return {
    group,
    spawnExplosion,
    spawnSparks,
    spawnSmoke,
    spawnMuzzleBurst,

    update(dt: number) {
      // 1. Update 4x4 Explosion Flipbooks
      for (let i = flipbooks.length - 1; i >= 0; i--) {
        const fb = flipbooks[i];
        fb.life += dt;
        if (fb.life >= fb.maxLife) {
          group.remove(fb.sprite);
          fb.tex.dispose();
          fb.mat.dispose();
          flipbooks.splice(i, 1);
          continue;
        }
        const t = fb.life / fb.maxLife;
        const frame = Math.min(15, Math.floor(t * 16));
        const col = frame % 4;
        const row = Math.floor(frame / 4);
        fb.tex.offset.set(col * 0.25, 0.75 - row * 0.25);
        fb.sprite.position.y += fb.vy * dt * (1 - t * 0.6);
        fb.sprite.scale.setScalar(fb.startScale + (fb.endScale - fb.startScale) * Math.pow(t, 0.65));
        fb.mat.opacity = t > 0.72 ? (1 - t) / 0.28 : 1.0;
      }

      // 2. Update Shockwave Rings
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          group.remove(sw.mesh);
          sw.mat.dispose();
          shockwaves.splice(i, 1);
          continue;
        }
        const t = sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(0.4 + Math.pow(t, 0.55) * sw.maxScale);
        sw.mat.opacity = (1 - t) * 0.82;
      }

      // 3. Update Volumetric Smoke & Dust Puffs
      for (let i = smokes.length - 1; i >= 0; i--) {
        const sm = smokes[i];
        sm.life += dt;
        if (sm.life >= sm.maxLife) {
          group.remove(sm.sprite);
          sm.mat.dispose();
          smokes.splice(i, 1);
          continue;
        }
        const t = sm.life / sm.maxLife;
        sm.sprite.position.x += sm.vx * dt;
        sm.sprite.position.y += sm.vy * dt;
        sm.sprite.position.z += sm.vz * dt;
        sm.vx *= Math.max(0, 1 - dt * 0.5);
        sm.vz *= Math.max(0, 1 - dt * 0.5);
        sm.mat.rotation += sm.rotSpeed * dt;
        sm.sprite.scale.setScalar(sm.startScale + (sm.endScale - sm.startScale) * Math.pow(t, 0.75));
        // Soft fade-in + smooth fade-out
        const fadeIn = Math.min(1, t / 0.14);
        const fadeOut = 1 - Math.pow(t, 1.3);
        sm.mat.opacity = sm.baseOpacity * fadeIn * fadeOut;
      }

      // 4. Update Incandescent Sparks & Muzzle Bursts
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          group.remove(sp.sprite);
          sp.mat.dispose();
          sparks.splice(i, 1);
          continue;
        }
        const t = sp.life / sp.maxLife;
        sp.vy -= sp.gravity * dt;
        sp.sprite.position.x += sp.vx * dt;
        sp.sprite.position.y += sp.vy * dt;
        sp.sprite.position.z += sp.vz * dt;
        sp.mat.opacity = 1 - Math.pow(t, 1.4);
        sp.sprite.scale.setScalar(sp.baseScale * (1 - t * 0.55));
      }

      // 5. Update Dynamic Flash PointLights
      for (let i = lights.length - 1; i >= 0; i--) {
        const fl = lights[i];
        fl.life += dt;
        if (fl.life >= fl.maxLife) {
          fl.light.visible = false;
          fl.light.intensity = 0;
          lights.splice(i, 1);
          continue;
        }
        const t = fl.life / fl.maxLife;
        fl.light.intensity = fl.peakIntensity * Math.pow(1 - t, 1.8);
      }
    },
  };
}
