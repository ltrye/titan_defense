import * as THREE from 'three';

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { canvas: c, ctx: c.getContext('2d', { willReadFrequently: true }) };
}

function makeSeededRand(seedInit = 1337) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Converts a grayscale height canvas into a true tangent-space RGB normal map via 3x3 Sobel filter.
 * Seamless wrapping on all edges so tiled PBR textures never show seams!
 */
function heightCanvasToNormalCanvas(heightCanvas, strength = 2.6) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d', { willReadFrequently: true });
  const src = hCtx.getImageData(0, 0, w, h).data;

  const { canvas: outCanvas, ctx: outCtx } = makeCanvas(w);
  outCanvas.height = h;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates seamless grayscale value-noise / FBM into a height canvas.
 */
function paintSeamlessFbm(ctx, size, seedInit, baseVal = 128, amplitude = 55, octaves = 3, stretchY = 1) {
  const rand = makeSeededRand(seedInit);
  ctx.fillStyle = `rgb(${baseVal},${baseVal},${baseVal})`;
  ctx.fillRect(0, 0, size, size);

  for (let oct = 0; oct < octaves; oct++) {
    const count = 240 * (oct + 1);
    const maxR = (size * 0.14) / (oct + 1);
    const amp = amplitude / (oct + 1);
    for (let i = 0; i < count; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = 2 + rand() * maxR;
      const ry = rx * stretchY;
      const v = Math.max(0, Math.min(255, Math.round(baseVal + (rand() - 0.5) * 2 * amp)));
      const a = 0.22 / (oct * 0.5 + 1);
      ctx.fillStyle = `rgba(${v},${v},${v},${a.toFixed(3)})`;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = cx + ox;
          const py = cy + oy;
          if (px + rx < 0 || px - rx > size || py + ry < 0 || py - ry > size) continue;
          ctx.beginPath();
          ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function toTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const cache = new Map();

/**
 * Weathered cut-stone flagstone paving for the flat top walkway of the Megawall
 * (mirrors the worn, beveled ancient sandstone/granite slabs in the reference scene).
 */
export function getWallFlagstoneMaterial(repeatX = 48, repeatY = 2.4) {
  const key = `wall_flagstone_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 512;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(4041);

  // Dark mortar base
  dCtx.fillStyle = '#4f4a43';
  dCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#242424';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#f2f2f2';
  rCtx.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;
  const gap = 5;

  for (let row = 0; row < rows; row++) {
    const cols = 4 + (row % 2);
    const colW = size / cols;
    const offsetX = (row % 2) * (colW * 0.45);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offsetX + gap * 0.5;
      const y = row * rowH + gap * 0.5;
      const w = colW - gap;
      const h = rowH - gap;

      // Subtle stone-to-stone warm grey / ochre weathering variance
      const tone = 152 + Math.round((rand() - 0.5) * 32);
      const r = Math.min(235, tone + Math.round(rand() * 14));
      const g = Math.min(230, tone + Math.round(rand() * 8 - 2));
      const b = Math.min(220, tone - 8 + Math.round(rand() * 8));

      dCtx.fillStyle = `rgb(${r},${g},${b})`;
      dCtx.fillRect(x, y, w, h);

      // Soft sunlit bevel & worn center highlight
      const grad = dCtx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, 'rgba(240,234,222,0.18)');
      grad.addColorStop(0.5, 'rgba(190,182,170,0.0)');
      grad.addColorStop(1, 'rgba(55,50,44,0.22)');
      dCtx.fillStyle = grad;
      dCtx.fillRect(x, y, w, h);

      // Height block with beveled edge
      const hv = 175 + Math.round((rand() - 0.5) * 30);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x + 3, y + 3, w - 6, h - 6);
      hCtx.strokeStyle = `rgb(${hv - 55},${hv - 55},${hv - 55})`;
      hCtx.lineWidth = 4;
      hCtx.strokeRect(x + 2, y + 2, w - 4, h - 4);

      // Roughness: stone face moderately rough (0.72..0.86), worn polish lower than mortar
      const rv = 185 + Math.round((rand() - 0.5) * 34);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x + 2, y + 2, w - 4, h - 4);
    }
  }

  // Fine surface pitting, cracks & lichen/dust weathering
  for (let i = 0; i < 2400; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 1 + rand() * 5;
    const dark = rand() > 0.45;
    dCtx.fillStyle = dark ? 'rgba(65,58,48,0.14)' : 'rgba(225,218,205,0.12)';
    dCtx.fillRect(px, py, pr, pr * 0.8);
    hCtx.fillStyle = dark ? 'rgba(60,60,60,0.18)' : 'rgba(220,220,220,0.14)';
    hCtx.fillRect(px, py, pr, pr * 0.8);
  }

  // Subtle weathered stone cracks
  for (let i = 0; i < 18; i++) {
    let cx = rand() * size;
    let cy = rand() * size;
    dCtx.strokeStyle = 'rgba(42,38,34,0.5)';
    dCtx.lineWidth = 1.2;
    hCtx.strokeStyle = 'rgba(20,20,20,0.75)';
    hCtx.lineWidth = 1.6;
    dCtx.beginPath();
    hCtx.beginPath();
    dCtx.moveTo(cx, cy);
    hCtx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (rand() - 0.5) * 38;
      cy += (rand() - 0.5) * 38;
      dCtx.lineTo(cx, cy);
      hCtx.lineTo(cx, cy);
    }
    dCtx.stroke();
    hCtx.stroke();
  }

  const normalC = heightCanvasToNormalCanvas(hC, 3.0);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, repeatX, repeatY, true),
    normalMap: toTexture(normalC, repeatX, repeatY, false),
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: toTexture(rC, repeatX, repeatY, false),
    roughness: 1.0,
    metalness: 0.03,
  });
  cache.set(key, mat);
  return mat;
}

/**
 * Monumental sheer vertical stone masonry for the towering Megawall face & vertical ribs.
 */
export function getWallFaceMasonryMaterial(repeatX = 18, repeatY = 2.5) {
  const key = `wall_face_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 512;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(5521);

  dCtx.fillStyle = '#5a564f';
  dCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#2c2c2c';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#efefef';
  rCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const rowH = size / rows;
  const gap = 3.5;

  for (let row = 0; row < rows; row++) {
    const cols = 5;
    const colW = size / cols;
    const offsetX = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offsetX + gap * 0.5;
      const y = row * rowH + gap * 0.5;
      const w = colW - gap;
      const h = rowH - gap;

      const base = 148 + Math.round((rand() - 0.5) * 26);
      dCtx.fillStyle = `rgb(${base + 6},${base + 2},${base - 6})`;
      dCtx.fillRect(x, y, w, h);

      const hv = 178 + Math.round((rand() - 0.5) * 24);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x + 2, y + 2, w - 4, h - 4);

      const rv = 205 + Math.round((rand() - 0.5) * 28);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, w, h);
    }
  }

  // Vertical rain-wash & subtle cliff moss weathering streaks
  for (let i = 0; i < 65; i++) {
    const sx = rand() * size;
    const sw = 4 + rand() * 14;
    const sh = 60 + rand() * 240;
    const sy = rand() * size;
    const isMoss = rand() > 0.72;
    dCtx.fillStyle = isMoss ? 'rgba(72,88,54,0.16)' : 'rgba(54,50,45,0.14)';
    dCtx.fillRect(sx, sy, sw, sh);
    if (sy + sh > size) dCtx.fillRect(sx, sy - size, sw, sh);
  }

  // Mineral grain
  for (let i = 0; i < 2000; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const v = rand() > 0.5 ? 'rgba(230,224,212,0.12)' : 'rgba(42,38,34,0.15)';
    dCtx.fillStyle = v;
    dCtx.fillRect(px, py, 2 + rand() * 4, 2 + rand() * 4);
    hCtx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.16)' : 'rgba(50,50,50,0.16)';
    hCtx.fillRect(px, py, 2 + rand() * 4, 2 + rand() * 4);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.7);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, repeatX, repeatY, true),
    normalMap: toTexture(normalC, repeatX, repeatY, false),
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: toTexture(rC, repeatX, repeatY, false),
    roughness: 1.0,
    metalness: 0.03,
  });
  cache.set(key, mat);
  return mat;
}

export function getWallTrimStoneMaterial(repeatX = 12, repeatY = 1) {
  const key = `wall_trim_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(7013);

  dCtx.fillStyle = '#8b857a';
  dCtx.fillRect(0, 0, size, size);
  paintSeamlessFbm(hCtx, size, 7014, 145, 50, 3, 1);
  paintSeamlessFbm(rCtx, size, 7015, 210, 26, 2, 1);

  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = (rand() - 0.5) * 34;
    dCtx.fillStyle = `rgba(${138 + d},${132 + d},${121 + d},0.35)`;
    dCtx.fillRect(x, y, 2 + rand() * 6, 2 + rand() * 8);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.2);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, repeatX, repeatY, true),
    normalMap: toTexture(normalC, repeatX, repeatY, false),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: toTexture(rC, repeatX, repeatY, false),
    roughness: 1.0,
    metalness: 0.04,
  });
  cache.set(key, mat);
  return mat;
}

/**
 * Lush sunlit rolling valley meadow PBR texture (multi-tone sunlit grasses, olive wild meadows,
 * subtle earth glades, micro-blade normal detail & organic roughness variation).
 */
export function getValleyMeadowMaterial(repeatX = 28, repeatY = 28) {
  const key = `valley_meadow_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 512;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(9923);

  // Base sunlit alpine valley meadow green (matches reference image sunlit rolling plains)
  dCtx.fillStyle = '#6f8546';
  dCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dedede';
  rCtx.fillRect(0, 0, size, size);

  // Broad natural meadow patches: sunlit yellow-green fields, deep forest moss, dry rocky grass
  const patchPalette = [
    [130, 152, 76],  // sunlit warm meadow grass
    [94, 118, 60],   // lush valley green
    [76, 102, 52],   // deep shaded grass
    [142, 138, 86],  // dry golden highland grass
    [114, 108, 78],  // rocky soil peek-through
  ];

  for (let i = 0; i < 140; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 24 + rand() * 72;
    const pal = patchPalette[Math.floor(rand() * patchPalette.length)];
    const alpha = 0.22 + rand() * 0.25;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const g = dCtx.createRadialGradient(px, py, r * 0.1, px, py, r);
        g.addColorStop(0, `rgba(${pal[0]},${pal[1]},${pal[2]},${alpha.toFixed(3)})`);
        g.addColorStop(1, `rgba(${pal[0]},${pal[1]},${pal[2]},0)`);
        dCtx.fillStyle = g;
        dCtx.beginPath();
        dCtx.arc(px, py, r, 0, Math.PI * 2);
        dCtx.fill();
      }
    }
  }

  // Crisp grass-tuft & wild turf micro-detail for both albedo and normal height
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 6;
    const bright = rand() > 0.48;
    dCtx.fillStyle = bright ? 'rgba(165,186,104,0.22)' : 'rgba(54,74,36,0.24)';
    dCtx.fillRect(x, y, 1.8, len);

    hCtx.fillStyle = bright ? 'rgba(218,218,218,0.32)' : 'rgba(42,42,42,0.32)';
    hCtx.fillRect(x, y, 2, len);

    rCtx.fillStyle = bright ? 'rgba(205,205,205,0.25)' : 'rgba(242,242,242,0.25)';
    rCtx.fillRect(x, y, 3, len);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.0);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, repeatX, repeatY, true),
    normalMap: toTexture(normalC, repeatX, repeatY, false),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: toTexture(rC, repeatX, repeatY, false),
    roughness: 1.0,
    metalness: 0.01,
  });
  cache.set(key, mat);
  return mat;
}

/**
 * Compacted dirt & gravel approach road PBR material.
 */
export function getDirtTrailMaterial(repeatX = 2, repeatY = 32) {
  const key = `dirt_trail_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(3121);

  dCtx.fillStyle = '#9a896c';
  dCtx.fillRect(0, 0, size, size);
  paintSeamlessFbm(hCtx, size, 3122, 128, 52, 3, 1.4);
  paintSeamlessFbm(rCtx, size, 3123, 224, 24, 2, 1);

  // Wheel tracks along road
  dCtx.fillStyle = 'rgba(112,96,72,0.28)';
  dCtx.fillRect(size * 0.22, 0, size * 0.14, size);
  dCtx.fillRect(size * 0.64, 0, size * 0.14, size);

  // Pebbles & gritty gravel
  for (let i = 0; i < 2000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 3.5;
    const bright = rand() > 0.5;
    dCtx.fillStyle = bright ? 'rgba(195,180,152,0.34)' : 'rgba(85,72,54,0.34)';
    dCtx.fillRect(x, y, s, s);
    hCtx.fillStyle = bright ? 'rgba(235,235,235,0.4)' : 'rgba(38,38,38,0.4)';
    hCtx.fillRect(x, y, s, s);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.4);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, repeatX, repeatY, true),
    normalMap: toTexture(normalC, repeatX, repeatY, false),
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: toTexture(rC, repeatX, repeatY, false),
    roughness: 1.0,
    metalness: 0.02,
  });
  cache.set(key, mat);
  return mat;
}

/**
 * Sparkling sunlit valley stream / creek water PBR material (catches blue daytime sky IBL!).
 */
export function getRiverWaterMaterial() {
  const key = 'valley_river_water';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  paintSeamlessFbm(hCtx, size, 8821, 128, 45, 3, 2.4);
  const normalC = heightCanvasToNormalCanvas(hC, 1.3);

  const mat = new THREE.MeshStandardMaterial({
    color: 0x5c8eb3,
    normalMap: toTexture(normalC, 6, 18, false),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.08,
    metalness: 0.16,
    envMapIntensity: 1.55,
  });
  cache.set(key, mat);
  return mat;
}

/**
 * Heavy weathered oak gate planks PBR material.
 */
export function getGateWoodMaterial() {
  const key = 'gate_wood_pbr';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(6119);

  dCtx.fillStyle = '#5a3d28';
  dCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#888888';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  const planks = 8;
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const tone = (rand() - 0.5) * 26;
    dCtx.fillStyle = `rgb(${94 + tone},${64 + tone * 0.7},${42 + tone * 0.5})`;
    dCtx.fillRect(x + 2, 0, pw - 3, size);
    // Dark seam between heavy planks
    dCtx.fillStyle = '#24160d';
    dCtx.fillRect(x, 0, 2.5, size);
    hCtx.fillStyle = '#181818';
    hCtx.fillRect(x, 0, 3, size);
  }

  // Vertical wood grain streaks
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 18 + rand() * 55;
    const dark = rand() > 0.45;
    dCtx.fillStyle = dark ? 'rgba(34,20,10,0.22)' : 'rgba(138,104,74,0.16)';
    dCtx.fillRect(x, y, 1.5, h);
    hCtx.fillStyle = dark ? 'rgba(55,55,55,0.25)' : 'rgba(190,190,190,0.22)';
    hCtx.fillRect(x, y, 1.5, h);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.5);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, 2, 2, true),
    normalMap: toTexture(normalC, 2, 2, false),
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: toTexture(rC, 2, 2, false),
    roughness: 1.0,
    metalness: 0.04,
  });
  cache.set(key, mat);
  return mat;
}

/**
 * Brushed/hammered forged dark steel PBR material (God Pillars, anchor rings, gate iron bands).
 */
export function getForgedIronMaterial(hexColor = 0x3b424c, metalness = 0.84, roughnessBase = 0.38) {
  const key = `forged_iron_${hexColor}_${metalness}_${roughnessBase}`;
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(8211 + hexColor);

  const base = new THREE.Color(hexColor);
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  dCtx.fillStyle = `rgb(${br},${bg},${bb})`;
  dCtx.fillRect(0, 0, size, size);
  paintSeamlessFbm(hCtx, size, 8212, 128, 42, 3, 1.6);

  const rMid = Math.round(roughnessBase * 255);
  paintSeamlessFbm(rCtx, size, 8213, rMid, 40, 2, 1.5);

  // Subtle brushed metal scratches & rivets
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 8 + rand() * 34;
    const bright = rand() > 0.5;
    dCtx.fillStyle = bright ? 'rgba(210,220,235,0.12)' : 'rgba(18,22,28,0.16)';
    dCtx.fillRect(x, y, w, 1.3);
    rCtx.fillStyle = bright ? 'rgba(70,70,70,0.22)' : 'rgba(175,175,175,0.2)';
    rCtx.fillRect(x, y, w, 1.5);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 1.9);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, 2, 4, true),
    normalMap: toTexture(normalC, 2, 4, false),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: toTexture(rC, 2, 4, false),
    roughness: 1.0,
    metalness,
    envMapIntensity: 1.25,
  });
  cache.set(key, mat);
  return mat;
}

export function getPlasterMaterial() {
  const key = 'town_plaster_pbr';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const rand = makeSeededRand(4411);

  dCtx.fillStyle = '#ddd3c0';
  dCtx.fillRect(0, 0, size, size);
  paintSeamlessFbm(hCtx, size, 4412, 128, 35, 2, 1);

  // Half-timbered framing beams
  dCtx.fillStyle = '#5c4330';
  dCtx.fillRect(0, 0, size, 12);
  dCtx.fillRect(0, size * 0.5, size, 10);
  dCtx.fillRect(0, 0, 12, size);
  dCtx.fillRect(size * 0.5, 0, 10, size);

  for (let i = 0; i < 600; i++) {
    dCtx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.1)' : 'rgba(120,108,92,0.1)';
    dCtx.fillRect(rand() * size, rand() * size, 4, 4);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 1.4);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, 1, 1, true),
    normalMap: toTexture(normalC, 1, 1, false),
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.88,
    metalness: 0.02,
  });
  cache.set(key, mat);
  return mat;
}

export function getRoofTileMaterial() {
  const key = 'town_roof_tile_pbr';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const rand = makeSeededRand(4519);

  dCtx.fillStyle = '#924432';
  dCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 16) {
    for (let x = 0; x < size; x += 24) {
      const off = ((y / 16) % 2) * 12;
      const d = (rand() - 0.5) * 26;
      dCtx.fillStyle = `rgb(${150 + d},${70 + d * 0.6},${52 + d * 0.5})`;
      dCtx.fillRect((x + off) % size, y + 1, 22, 13);
      hCtx.fillStyle = '#c8c8c8';
      hCtx.fillRect((x + off) % size, y + 2, 21, 11);
    }
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.2);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, 3, 3, true),
    normalMap: toTexture(normalC, 3, 3, false),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.78,
    metalness: 0.04,
  });
  cache.set(key, mat);
  return mat;
}

export function getRockMaterial() {
  const key = 'valley_rock_pbr';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(6221);

  dCtx.fillStyle = '#76746b';
  dCtx.fillRect(0, 0, size, size);
  paintSeamlessFbm(hCtx, size, 6222, 128, 72, 3, 1);
  paintSeamlessFbm(rCtx, size, 6223, 215, 32, 2, 1);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = (rand() - 0.5) * 44;
    dCtx.fillStyle = `rgba(${118 + d},${116 + d},${108 + d},0.35)`;
    dCtx.fillRect(x, y, 2 + rand() * 8, 2 + rand() * 8);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.8);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, 2, 2, true),
    normalMap: toTexture(normalC, 2, 2, false),
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: toTexture(rC, 2, 2, false),
    roughness: 1.0,
    metalness: 0.04,
  });
  cache.set(key, mat);
  return mat;
}

/**
 * High-detail striated flayed muscle normal & roughness maps to enrich Colossal Titan PBR shading
 * in crisp daylight (applied when GLB sub-meshes lack normal/roughness detail maps).
 */
export function getTitanFleshDetailMaps() {
  const key = 'titan_flesh_detail_maps';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a8a8a8'; // moist exposed sinew ~0.65 roughness
  rCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 5) {
    const wave = Math.sin(x * 0.16) * 16;
    const isTendon = x % 15 === 0;
    hCtx.strokeStyle = isTendon ? '#e0e0e0' : '#323232';
    hCtx.lineWidth = isTendon ? 2.4 : 1.8;
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
    hCtx.stroke();

    // Pale tendons slightly rougher/drier than glossy wet red muscle fibers
    rCtx.strokeStyle = isTendon ? '#d4d4d4' : '#858585';
    rCtx.lineWidth = 2.2;
    rCtx.beginPath();
    rCtx.moveTo(x, 0);
    rCtx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
    rCtx.stroke();
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.2);
  const res = {
    normalMap: toTexture(normalC, 4, 4, false),
    roughnessMap: toTexture(rC, 4, 4, false),
  };
  cache.set(key, res);
  return res;
}

/**
 * Porous ivory ossified bone PBR material for the Player's Bone Titan gauntlets & spine ridges.
 */
export function getBoneArmorMaterial(glowing = false) {
  const key = glowing ? 'bone_armor_glow_pbr' : 'bone_armor_pbr';
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(7729);

  dCtx.fillStyle = glowing ? '#f8eed9' : '#e6dcc6';
  dCtx.fillRect(0, 0, size, size);
  paintSeamlessFbm(hCtx, size, 7730, 128, 48, 3, 2.0);
  paintSeamlessFbm(rCtx, size, 7731, glowing ? 92 : 122, 34, 2, 1.5);

  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    dCtx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.22)' : 'rgba(135,118,92,0.22)';
    dCtx.fillRect(x, y, 2, 6 + rand() * 14);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.1);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, 2, 2, true),
    normalMap: toTexture(normalC, 2, 2, false),
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: toTexture(rC, 2, 2, false),
    roughness: 1.0,
    metalness: glowing ? 0.18 : 0.1,
    emissive: new THREE.Color(glowing ? 0xff9829 : 0x2c1b0c),
    emissiveIntensity: glowing ? 0.42 : 0.14,
    envMapIntensity: 1.15,
  });
  cache.set(key, mat);
  return mat;
}

export function getTitanMaterialSet(type) {
  if (cache.has(type)) return cache.get(type);

  const size = 256;
  const { canvas: diffC, ctx: dCtx } = makeCanvas(size);
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(1449);

  // Colossal flayed muscle fibers with pale sinew striations & dark crevices
  dCtx.fillStyle = '#8b2f26';
  dCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a2a2a2';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = (rand() - 0.5) * 40;
    dCtx.fillStyle = `rgba(${138 + d},${46 + d * 0.5},${38 + d * 0.4},0.35)`;
    dCtx.fillRect(x, y, 3 + rand() * 6, 6 + rand() * 16);
  }

  for (let x = 0; x < size; x += 6) {
    const wave = Math.sin(x * 0.14) * 18;
    const isTendon = x % 18 === 0;
    dCtx.strokeStyle = isTendon ? 'rgba(225, 200, 182, 0.48)' : 'rgba(58, 16, 14, 0.58)';
    dCtx.lineWidth = isTendon ? 2.2 : 1.6;
    dCtx.beginPath();
    dCtx.moveTo(x, 0);
    dCtx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
    dCtx.stroke();

    hCtx.strokeStyle = isTendon ? '#e2e2e2' : '#2a2a2a';
    hCtx.lineWidth = 2.4;
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
    hCtx.stroke();

    rCtx.strokeStyle = isTendon ? '#d0d0d0' : '#808080';
    rCtx.lineWidth = 2.2;
    rCtx.beginPath();
    rCtx.moveTo(x, 0);
    rCtx.bezierCurveTo(x + wave, size * 0.33, x - wave, size * 0.66, x, size);
    rCtx.stroke();
  }

  const map = toTexture(diffC, 2, 2, true);
  const normalMap = toTexture(heightCanvasToNormalCanvas(hC, 2.5), 2, 2, false);
  const roughnessMap = toTexture(rC, 2, 2, false);

  const skinMat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
  });

  const muscleMat = new THREE.MeshStandardMaterial({
    color: 0xd8c3b4,
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.7,
    metalness: 0.04,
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
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  const { canvas: rC, ctx: rCtx } = makeCanvas(size);
  const rand = makeSeededRand(9012);

  dCtx.fillStyle = '#3b414a';
  dCtx.fillRect(0, 0, size, size);
  paintSeamlessFbm(hCtx, size, 9013, 132, 55, 3, 1.3);
  paintSeamlessFbm(rCtx, size, 9014, 96, 46, 2, 1.3);

  // Forged iron plate seams & hammered metallic striations
  for (let y = 0; y < size; y += 32) {
    dCtx.strokeStyle = 'rgba(18, 20, 24, 0.88)';
    dCtx.lineWidth = 3;
    dCtx.beginPath();
    dCtx.moveTo(0, y);
    dCtx.lineTo(size, y);
    dCtx.stroke();

    hCtx.strokeStyle = '#141414';
    hCtx.lineWidth = 4;
    hCtx.beginPath();
    hCtx.moveTo(0, y);
    hCtx.lineTo(size, y);
    hCtx.stroke();

    dCtx.strokeStyle = 'rgba(170, 185, 205, 0.42)';
    dCtx.lineWidth = 1.5;
    dCtx.beginPath();
    dCtx.moveTo(0, y + 3);
    dCtx.lineTo(size, y + 3);
    dCtx.stroke();

    rCtx.strokeStyle = '#484848';
    rCtx.lineWidth = 2;
    rCtx.beginPath();
    rCtx.moveTo(0, y + 3);
    rCtx.lineTo(size, y + 3);
    rCtx.stroke();
  }

  for (let x = 0; x < size; x += 64) {
    dCtx.strokeStyle = 'rgba(20, 22, 26, 0.72)';
    dCtx.lineWidth = 2.5;
    dCtx.beginPath();
    dCtx.moveTo(x, 0);
    dCtx.lineTo(x, size);
    dCtx.stroke();
    hCtx.strokeStyle = '#1a1a1a';
    hCtx.lineWidth = 3;
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x, size);
    hCtx.stroke();
  }

  for (let i = 0; i < 600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    dCtx.fillStyle = rand() > 0.5 ? 'rgba(190,205,220,0.12)' : 'rgba(16,18,22,0.18)';
    dCtx.fillRect(x, y, 4 + rand() * 14, 1.5);
  }

  const normalC = heightCanvasToNormalCanvas(hC, 2.8);
  const mat = new THREE.MeshStandardMaterial({
    map: toTexture(diffC, 2, 2, true),
    normalMap: toTexture(normalC, 2, 2, false),
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: toTexture(rC, 2, 2, false),
    roughness: 1.0,
    metalness: 0.88,
    envMapIntensity: 1.35,
  });
  cache.set(key, mat);
  return mat;
}

export function getFabricMaterial(hexColor, roughness = 0.85) {
  const key = `fabric_${hexColor}_${roughness}`;
  if (cache.has(key)) return cache.get(key);

  const size = 128;
  const { canvas: hC, ctx: hCtx } = makeCanvas(size);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#b4b4b4';
  for (let y = 0; y < size; y += 4) {
    for (let x = (y % 8 === 0 ? 0 : 2); x < size; x += 4) {
      hCtx.fillRect(x, y, 2, 2);
    }
  }
  const normalMap = toTexture(heightCanvasToNormalCanvas(hC, 1.4), 4, 4, false);
  const mat = new THREE.MeshStandardMaterial({
    color: hexColor,
    normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness,
    metalness: 0.04,
  });
  cache.set(key, mat);
  return mat;
}
