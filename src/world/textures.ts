import * as THREE from 'three';

export interface ProceduralTextureSet {
  sand: THREE.CanvasTexture;
  deckSteel: THREE.CanvasTexture;
  rustPlate: THREE.CanvasTexture;
  hazard: THREE.CanvasTexture;
  tread: THREE.CanvasTexture;
  canvasTarp: THREE.CanvasTexture;
  corrugated: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createProceduralTextures(): ProceduralTextureSet {
  // 1. Wind-rippled golden desert sand
  const [sandC, sandCtx] = makeCanvas(256, 256);
  sandCtx.fillStyle = '#d4a36a';
  sandCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const wave = Math.sin((y / 256) * Math.PI * 18) * 0.5 + 0.5;
    sandCtx.fillStyle = wave > 0.5 ? 'rgba(245, 210, 158, 0.18)' : 'rgba(155, 102, 52, 0.16)';
    sandCtx.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 4500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * 256;
    const py = Math.abs(y) * 256;
    sandCtx.fillStyle = i % 2 === 0 ? 'rgba(255,235,195,0.22)' : 'rgba(120,76,36,0.22)';
    sandCtx.fillRect(px, py, 2, 1);
  }
  const sand = configureTexture(sandC, 75, 75);

  // 2. Riveted steel deck grating (1 tile = 10m x 10m)
  const [deckC, deckCtx] = makeCanvas(256, 256);
  deckCtx.fillStyle = '#474c52';
  deckCtx.fillRect(0, 0, 256, 256);
  // Subtle diamond tread pattern
  deckCtx.strokeStyle = 'rgba(255,255,255,0.06)';
  deckCtx.lineWidth = 2;
  for (let i = -256; i < 512; i += 24) {
    deckCtx.beginPath();
    deckCtx.moveTo(i, 0);
    deckCtx.lineTo(i + 256, 256);
    deckCtx.stroke();
    deckCtx.beginPath();
    deckCtx.moveTo(i + 256, 0);
    deckCtx.lineTo(i, 256);
    deckCtx.stroke();
  }
  // Dust & rust patina patches
  for (let i = 0; i < 120; i++) {
    const rx = ((i * 73) % 240) + 8;
    const ry = ((i * 139) % 240) + 8;
    deckCtx.fillStyle = i % 3 === 0 ? 'rgba(182, 126, 68, 0.16)' : 'rgba(122, 62, 34, 0.15)';
    deckCtx.beginPath();
    deckCtx.arc(rx, ry, 6 + (i % 14), 0, Math.PI * 2);
    deckCtx.fill();
  }
  // Heavy bolted tile frame border
  deckCtx.strokeStyle = '#26292d';
  deckCtx.lineWidth = 10;
  deckCtx.strokeRect(5, 5, 246, 246);
  deckCtx.strokeStyle = 'rgba(225, 168, 72, 0.45)';
  deckCtx.lineWidth = 2;
  deckCtx.strokeRect(14, 14, 228, 228);
  // Corner rivets
  deckCtx.fillStyle = '#8b929a';
  for (let r = 24; r <= 232; r += 34) {
    deckCtx.fillRect(r, 18, 4, 4);
    deckCtx.fillRect(r, 234, 4, 4);
    deckCtx.fillRect(18, r, 4, 4);
    deckCtx.fillRect(234, r, 4, 4);
  }
  const deckSteel = configureTexture(deckC, 1, 1);

  // 3. Weathered desert rust plate
  const [rustC, rustCtx] = makeCanvas(256, 256);
  rustCtx.fillStyle = '#6f4e37';
  rustCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    rustCtx.fillStyle = i % 3 === 0 ? 'rgba(166, 86, 42, 0.35)' : i % 3 === 1 ? 'rgba(65, 55, 50, 0.3)' : 'rgba(205, 152, 92, 0.22)';
    rustCtx.fillRect(x, y, 14 + (i % 28), 8 + (i % 18));
  }
  rustCtx.strokeStyle = 'rgba(25, 20, 18, 0.55)';
  rustCtx.lineWidth = 3;
  rustCtx.strokeRect(4, 4, 248, 120);
  rustCtx.strokeRect(4, 132, 248, 120);
  const rustPlate = configureTexture(rustC, 1, 1);

  // 4. Industrial hazard stripes
  const [hazC, hazCtx] = makeCanvas(128, 128);
  hazCtx.fillStyle = '#d99b26';
  hazCtx.fillRect(0, 0, 128, 128);
  hazCtx.fillStyle = '#1e1f22';
  for (let i = -128; i < 256; i += 32) {
    hazCtx.beginPath();
    hazCtx.moveTo(i, 0);
    hazCtx.lineTo(i + 16, 0);
    hazCtx.lineTo(i - 48, 128);
    hazCtx.lineTo(i - 64, 128);
    hazCtx.closePath();
    hazCtx.fill();
  }
  // Grime overlay
  hazCtx.fillStyle = 'rgba(130, 88, 46, 0.28)';
  hazCtx.fillRect(0, 0, 128, 128);
  const hazard = configureTexture(hazC, 4, 1);

  // 5. Heavy caterpillar track tread cleats (scrollable along Y)
  const [trC, trCtx] = makeCanvas(128, 256);
  trCtx.fillStyle = '#25272a';
  trCtx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 32) {
    trCtx.fillStyle = '#3a3d42';
    trCtx.fillRect(6, y + 4, 116, 20);
    trCtx.fillStyle = '#585c62';
    trCtx.fillRect(10, y + 8, 48, 6);
    trCtx.fillRect(70, y + 8, 48, 6);
    // Sand packed in grooves
    trCtx.fillStyle = 'rgba(196, 148, 92, 0.45)';
    trCtx.fillRect(0, y + 26, 128, 6);
  }
  const tread = configureTexture(trC, 1, 5);

  // 6. Sun-bleached desert canvas tarp
  const [tarC, tarCtx] = makeCanvas(128, 128);
  tarCtx.fillStyle = '#d8c29d';
  tarCtx.fillRect(0, 0, 128, 128);
  tarCtx.strokeStyle = 'rgba(120, 95, 65, 0.16)';
  for (let i = 0; i < 128; i += 4) {
    tarCtx.beginPath();
    tarCtx.moveTo(i, 0);
    tarCtx.lineTo(i, 128);
    tarCtx.stroke();
    tarCtx.beginPath();
    tarCtx.moveTo(0, i);
    tarCtx.lineTo(128, i);
    tarCtx.stroke();
  }
  const canvasTarp = configureTexture(tarC, 2, 2);

  // 7. Corrugated sheet metal
  const [corC, corCtx] = makeCanvas(128, 128);
  for (let x = 0; x < 128; x += 8) {
    corCtx.fillStyle = '#5a5f64';
    corCtx.fillRect(x, 0, 4, 128);
    corCtx.fillStyle = '#3c4045';
    corCtx.fillRect(x + 4, 0, 4, 128);
  }
  corCtx.fillStyle = 'rgba(150, 82, 38, 0.25)';
  corCtx.fillRect(0, 64, 128, 64);
  const corrugated = configureTexture(corC, 2, 1);

  return { sand, deckSteel, rustPlate, hazard, tread, canvasTarp, corrugated };
}
