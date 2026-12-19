import * as THREE from 'three';

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { canvas: c, ctx: c.getContext('2d') };
}

function createSeamlessNoise(ctx, size, baseHex, variance, streakY = 1) {
  const base = new THREE.Color(baseHex);
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);

  let seed = 1337 + br * 17 + bg * 31;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = (2 + rand() * 8);
    const h = (2 + rand() * 14) * streakY;
    const delta = (rand() - 0.5) * variance;
    const r = Math.max(0, Math.min(255, Math.round(br + delta)));
    const g = Math.max(0, Math.min(255, Math.round(bg + delta * 0.85)));
    const b = Math.max(0, Math.min(255, Math.round(bb + delta * 0.8)));
    ctx.fillStyle = `rgba(${r},${g},${b},0.35)`;
    ctx.fillRect(x, y, w, h);
  }
}

function toTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const cache = new Map();

export function getTitanMaterialSet(type) {
  if (cache.has(type)) return cache.get(type);

  const size = 256;

  if (type === 'wall' || type === 'iron_wall') {
    // Colossal flayed muscle fibers with pale sinew striations & dark crevices
    const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
    const { canvas: bumpC, ctx: bCtx } = makeCanvas(size);

    createSeamlessNoise(dCtx, size, 0x8d2820, 42, 2.8);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Striated muscle bundles + pale tendon lines
    for (let x = 0; x < size; x += 6) {
      const wave = Math.sin(x * 0.14) * 18;
      dCtx.strokeStyle = x % 18 === 0 ? 'rgba(225, 195, 175, 0.42)' : 'rgba(62, 14, 12, 0.55)';
      dCtx.lineWidth = x % 18 === 0 ? 2.2 : 1.5;
      dCtx.beginPath();
      dCtx.moveTo(x, 0);
      dCtx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
      dCtx.stroke();

      bCtx.strokeStyle = x % 18 === 0 ? '#d8d8d8' : '#303030';
      bCtx.lineWidth = 2.5;
      bCtx.beginPath();
      bCtx.moveTo(x, 0);
      bCtx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
      bCtx.stroke();
    }

    const map = toTexture(diffC, 2, 2, true);
    const bumpMap = toTexture(bumpC, 2, 2, false);

    const skinMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.24,
      roughness: 0.62,
      metalness: 0.06,
    });

    const muscleMat = new THREE.MeshStandardMaterial({
      color: 0xd8c3b4,
      bumpMap,
      bumpScale: 0.16,
      roughness: 0.72,
      metalness: 0.04,
    });

    const res = { skinMat, muscleMat };
    cache.set(type, res);
    return res;
  }

  if (type === 'rock') {
    // Cracked basalt/granite armor plates over dark earthy hide
    const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
    const { canvas: bumpC, ctx: bCtx } = makeCanvas(size);

    createSeamlessNoise(dCtx, size, 0x62574d, 48, 1.0);
    createSeamlessNoise(bCtx, size, 0x808080, 75, 1.0);

    // Craggy rock fissures
    let s = 91;
    const rand = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    for (let i = 0; i < 38; i++) {
      let cx = rand() * size;
      let cy = rand() * size;
      dCtx.strokeStyle = 'rgba(28, 24, 20, 0.7)';
      dCtx.lineWidth = 1.6;
      bCtx.strokeStyle = '#181818';
      bCtx.lineWidth = 2.2;
      dCtx.beginPath();
      bCtx.beginPath();
      dCtx.moveTo(cx, cy);
      bCtx.moveTo(cx, cy);
      for (let step = 0; step < 5; step++) {
        cx += (rand() - 0.5) * 44;
        cy += (rand() - 0.5) * 44;
        dCtx.lineTo(cx, cy);
        bCtx.lineTo(cx, cy);
      }
      dCtx.stroke();
      bCtx.stroke();
    }

    const map = toTexture(diffC, 2, 2, true);
    const bumpMap = toTexture(bumpC, 2, 2, false);

    const skinMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.32,
      roughness: 0.9,
      metalness: 0.05,
    });
    const muscleMat = new THREE.MeshStandardMaterial({
      color: 0x3b332d,
      bumpMap,
      bumpScale: 0.25,
      roughness: 0.94,
    });

    const res = { skinMat, muscleMat };
    cache.set(type, res);
    return res;
  }

  // Default: Attack Titan (organic taut skin with subtle veins & muscle tension)
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(size);

  createSeamlessNoise(dCtx, size, 0xc78f71, 26, 1.6);
  createSeamlessNoise(bCtx, size, 0x808080, 34, 1.8);

  // Subtle anatomical veins / muscle contour shading
  for (let i = 0; i < 24; i++) {
    const x = (i / 24) * size;
    dCtx.strokeStyle = 'rgba(135, 62, 48, 0.18)';
    dCtx.lineWidth = 1.4;
    dCtx.beginPath();
    dCtx.moveTo(x, 0);
    dCtx.bezierCurveTo(x + 12, size * 0.4, x - 12, size * 0.7, x, size);
    dCtx.stroke();
  }

  const map = toTexture(diffC, 2, 2, true);
  const bumpMap = toTexture(bumpC, 2, 2, false);

  const skinMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.12,
    roughness: 0.68,
    metalness: 0.03,
  });

  const muscleMat = new THREE.MeshStandardMaterial({
    color: 0x9c4c3c,
    bumpMap,
    bumpScale: 0.18,
    roughness: 0.64,
    metalness: 0.05,
  });

  const res = { skinMat, muscleMat };
  cache.set(type, res);
  return res;
}

export function getIronArmorMaterial() {
  const key = 'mutated_iron_armor';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(size);

  createSeamlessNoise(dCtx, size, 0x3b4048, 30, 1.4);
  createSeamlessNoise(bCtx, size, 0x808080, 62, 1.4);

  // Forged iron plate seams & hammered metallic striations
  for (let y = 0; y < size; y += 32) {
    dCtx.strokeStyle = 'rgba(18, 20, 24, 0.85)';
    dCtx.lineWidth = 3;
    dCtx.beginPath();
    dCtx.moveTo(0, y);
    dCtx.lineTo(size, y);
    dCtx.stroke();

    bCtx.strokeStyle = '#141414';
    bCtx.lineWidth = 4;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();

    // Metallic sheen highlights along plate edges
    dCtx.strokeStyle = 'rgba(155, 168, 185, 0.35)';
    dCtx.lineWidth = 1.5;
    dCtx.beginPath();
    dCtx.moveTo(0, y + 3);
    dCtx.lineTo(size, y + 3);
    dCtx.stroke();
  }

  for (let x = 0; x < size; x += 64) {
    dCtx.strokeStyle = 'rgba(20, 22, 26, 0.7)';
    dCtx.lineWidth = 2.5;
    dCtx.beginPath();
    dCtx.moveTo(x, 0);
    dCtx.lineTo(x, size);
    dCtx.stroke();
  }

  const map = toTexture(diffC, 2, 2, true);
  const bumpMap = toTexture(bumpC, 2, 2, false);

  const mat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.34,
    roughness: 0.36,
    metalness: 0.82,
  });
  cache.set(key, mat);
  return mat;
}

export function getFabricMaterial(hexColor, roughness = 0.85) {
  const key = `fabric_${hexColor}_${roughness}`;
  if (cache.has(key)) return cache.get(key);

  const size = 128;
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#989898';
  for (let y = 0; y < size; y += 4) {
    for (let x = (y % 8 === 0 ? 0 : 2); x < size; x += 4) {
      bCtx.fillRect(x, y, 2, 2);
    }
  }
  const bumpMap = toTexture(bumpC, 3, 3, false);
  const mat = new THREE.MeshStandardMaterial({
    color: hexColor,
    bumpMap,
    bumpScale: 0.04,
    roughness,
    metalness: 0.04,
  });
  cache.set(key, mat);
  return mat;
}
