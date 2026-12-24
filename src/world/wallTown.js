import * as THREE from 'three';
import { WORLD } from '../config/constants.js';
import { cloneTreeModel, cloneRockModel } from '../engine/modelLoader.js';
import {
  getWallFlagstoneMaterial,
  getWallFaceMasonryMaterial,
  getWallTrimStoneMaterial,
  getValleyMeadowMaterial,
  getDirtTrailMaterial,
  getRiverWaterMaterial,
  getGateWoodMaterial,
  getForgedIronMaterial,
  getPlasterMaterial,
  getRoofTileMaterial,
  getRockMaterial,
} from '../engine/textures.js';

function makeSeededRand(seedInit = 42) {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Generates a realistic fluffy daytime cumulus cloud billboard texture
 * (bright sunlit white puffy dome top + subtle cool blue-grey underside).
 */
function createCumulusCloudTexture(variant = 0) {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const rand = makeSeededRand(8100 + variant * 137);
  const puffs = [];

  const puffCount = 14 + (variant % 3) * 3;
  for (let i = 0; i < puffCount; i++) {
    const t = i / (puffCount - 1);
    const spread = (t - 0.5) * 0.72 + (rand() - 0.5) * 0.14;
    const arch = Math.cos(spread * Math.PI * 1.15);
    const cx = w * (0.5 + spread);
    const cy = h * (0.64 - Math.max(0, arch) * (0.18 + rand() * 0.24));
    const r = (18 + Math.max(0, arch) * 27) * (0.75 + rand() * 0.45);
    puffs.push({ cx, cy, r });
  }

  puffs.sort((a, b) => b.cy - a.cy);

  for (const p of puffs) {
    const shadowGrad = ctx.createRadialGradient(
      p.cx - p.r * 0.1,
      p.cy + p.r * 0.28,
      p.r * 0.12,
      p.cx,
      p.cy + p.r * 0.15,
      p.r
    );
    shadowGrad.addColorStop(0.0, 'rgba(182, 198, 218, 0.52)');
    shadowGrad.addColorStop(0.65, 'rgba(198, 212, 228, 0.24)');
    shadowGrad.addColorStop(1.0, 'rgba(210, 222, 236, 0.0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.arc(p.cx, p.cy + p.r * 0.14, p.r, 0, Math.PI * 2);
    ctx.fill();

    const lightGrad = ctx.createRadialGradient(
      p.cx + p.r * 0.14,
      p.cy - p.r * 0.22,
      p.r * 0.08,
      p.cx,
      p.cy - p.r * 0.05,
      p.r * 0.94
    );
    lightGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
    lightGrad.addColorStop(0.55, 'rgba(248, 251, 255, 0.72)');
    lightGrad.addColorStop(0.85, 'rgba(232, 240, 248, 0.22)');
    lightGrad.addColorStop(1.0, 'rgba(232, 240, 248, 0.0)');
    ctx.fillStyle = lightGrad;
    ctx.beginPath();
    ctx.arc(p.cx, p.cy - p.r * 0.04, p.r * 0.94, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates cool pale-blue/white daytime valley mist textures.
 */
function createDayMistTexture(isWisp = false) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  if (isWisp) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0.0, 'rgba(236, 245, 252, 0.62)');
    grad.addColorStop(0.45, 'rgba(218, 232, 244, 0.28)');
    grad.addColorStop(0.78, 'rgba(202, 219, 235, 0.08)');
    grad.addColorStop(1.0, 'rgba(202, 219, 235, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    const mRand = makeSeededRand(1337);
    for (let i = 0; i < 32; i++) {
      const cx = mRand() * size;
      const cy = mRand() * size;
      const r = 34 + mRand() * 58;
      const alpha = 0.08 + mRand() * 0.13;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const grad = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.08, cx + ox, cy + oy, r);
          grad.addColorStop(0, `rgba(235, 244, 252, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(214, 229, 242, ${(alpha * 0.45).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(200, 218, 234, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = isWisp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = isWisp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  return tex;
}

function createDayMistWallTexture() {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const baseGrad = ctx.createLinearGradient(0, h, 0, 0);
  baseGrad.addColorStop(0.0, 'rgba(222, 235, 246, 0.90)');
  baseGrad.addColorStop(0.38, 'rgba(214, 229, 243, 0.66)');
  baseGrad.addColorStop(0.72, 'rgba(206, 223, 240, 0.24)');
  baseGrad.addColorStop(1.0, 'rgba(202, 220, 238, 0.0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  const r2 = makeSeededRand(9001);
  for (let i = 0; i < 28; i++) {
    const cx = r2() * w;
    const cy = h * (0.28 + r2() * 0.65);
    const rad = 19 + r2() * 38;
    const alpha = 0.14 + r2() * 0.18;
    for (const ox of [-w, 0, w]) {
      const g = ctx.createRadialGradient(cx + ox, cy, rad * 0.1, cx + ox, cy, rad);
      g.addColorStop(0, `rgba(242, 248, 255, ${alpha.toFixed(3)})`);
      g.addColorStop(0.6, `rgba(218, 233, 245, ${(alpha * 0.45).toFixed(3)})`);
      g.addColorStop(1, 'rgba(204, 222, 238, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx + ox, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Builds sculpted rolling green foothills & gentle terrain swells around the outer valley flanks
 * and beyond the mist, smoothly pinned to y = 0 across the playable Titan march plain.
 */
function buildRollingFoothillsMesh(meadowMat) {
  const geo = new THREE.PlaneGeometry(2400, 1800, 72, 56);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMeadow = new THREE.Color(0x889e56);
  const cSunHill = new THREE.Color(0xa6b868);
  const cSlope = new THREE.Color(0x667d47);
  const cRock = new THREE.Color(0x7c867e);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + 420;
    pos.setZ(i, z);

    const edgeX = Math.max(0, (Math.abs(x) - 215) / 170);
    const edgeZ = Math.max(0, (z - 465) / 210);
    const rearWallFade = z < 16 ? Math.max(0, (Math.abs(x) - 180) / 140) * Math.max(0, 1 + z / 320) : 1;
    const hillMask = Math.min(1, Math.hypot(edgeX, edgeZ)) * rearWallFade;

    let h = 0;
    if (hillMask > 0.001) {
      const smooth = hillMask * hillMask * (3 - 2 * hillMask);
      const n1 = Math.sin(x * 0.0085 + z * 0.0062) * 0.5 + 0.5;
      const n2 = Math.cos(x * 0.017 - z * 0.013 + 1.4) * 0.5 + 0.5;
      const n3 = Math.sin(x * 0.036 + z * 0.029) * 0.5 + 0.5;
      const ridge = n1 * 0.56 + n2 * 0.30 + n3 * 0.14;
      h = smooth * (10 + ridge * 58);
      if (z > 540) h += ((z - 540) / 420) * (18 + ridge * 46);
    }

    pos.setY(i, hillMask > 0.005 ? h : 0);

    if (h < 10) {
      tmp.copy(cMeadow);
    } else if (h < 34) {
      tmp.lerpColors(cSunHill, cSlope, (h - 10) / 24);
    } else {
      tmp.lerpColors(cSlope, cRock, Math.min(1, (h - 34) / 36));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const hillMat = meadowMat.clone();
  hillMat.vertexColors = true;
  hillMat.roughness = 0.96;
  const mesh = new THREE.Mesh(geo, hillMat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a continuous snow-capped alpine mountain range wrapping along the far horizon.
 */
function buildAlpineMountainRange() {
  const geo = new THREE.PlaneGeometry(2900, 340, 96, 14);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(0x6e859c);
  const cCliff = new THREE.Color(0x5b718a);
  const cSnow = new THREE.Color(0xf0f6fc);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const localZ = pos.getZ(i);
    const arcZ = 780 + Math.abs(x) * 0.11 + localZ;
    pos.setZ(i, arcZ);

    const zProfile = 1 - Math.abs(localZ) / 170;
    const ridgeMask = Math.pow(Math.max(0, zProfile), 1.35);

    const p1 = Math.abs(Math.sin(x * 0.0048 + 0.7));
    const p2 = Math.abs(Math.cos(x * 0.0115 - 1.1));
    const p3 = Math.abs(Math.sin(x * 0.025 + localZ * 0.02));
    const jagged = Math.pow(p1 * 0.55 + p2 * 0.30 + p3 * 0.15, 1.35);
    const h = ridgeMask * (58 + jagged * 168);

    pos.setY(i, h - 6);

    const snowFactor = THREE.MathUtils.smoothstep(h, 88, 152);
    tmp.lerpColors(cBase, cCliff, THREE.MathUtils.smoothstep(h, 20, 95));
    tmp.lerp(cSnow, snowFactor);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: false,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a sinuous sunlit valley creek ribbon that catches blue sky reflections.
 */
function buildValleyStream(points, width, waterMat) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segs = 36;
  const pts = curve.getPoints(segs);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const p = pts[i];
    const tangent = curve.getTangent(i / segs);
    const perpX = -tangent.z;
    const perpZ = tangent.x;
    const len = Math.hypot(perpX, perpZ) || 1;
    const nx = (perpX / len) * (width * 0.5);
    const nz = (perpZ / len) * (width * 0.5);

    positions.push(p.x - nx, 0.05, p.z - nz);
    positions.push(p.x + nx, 0.05, p.z + nz);
    uvs.push(0, i / 4);
    uvs.push(1, i / 4);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, waterMat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Batches an array of placements of a cloned GLB prototype into InstancedMeshes (1 draw call per submesh!).
 */
function buildInstancedGlbGroup(prototypeRoot, placements, castShadow = false, receiveShadow = false) {
  if (!prototypeRoot || !placements.length) return null;
  prototypeRoot.updateMatrixWorld(true);

  const subMeshes = [];
  prototypeRoot.traverse((o) => {
    if (o.isMesh && o.geometry) {
      subMeshes.push({
        geometry: o.geometry,
        material: o.material,
        localMatrix: o.matrixWorld.clone(),
      });
    }
  });
  if (!subMeshes.length) return null;

  const container = new THREE.Group();
  const dummy = new THREE.Object3D();
  const finalMat = new THREE.Matrix4();

  for (const sub of subMeshes) {
    const inst = new THREE.InstancedMesh(sub.geometry, sub.material, placements.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummy.position.set(p.x, p.y || 0, p.z);
      dummy.rotation.set(0, p.rotY || 0, 0);
      dummy.scale.set(p.sx ?? p.scale, p.sy ?? p.scale, p.sz ?? p.scale);
      dummy.updateMatrix();
      finalMat.multiplyMatrices(dummy.matrix, sub.localMatrix);
      inst.setMatrixAt(i, finalMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    container.add(inst);
  }
  return container;
}

export function createWallTown(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const dayEnvMap = scene.userData?.dayEnvMap || null;

  // ── Full Realistic PBR Material Set ──
  const meadowMat = getValleyMeadowMaterial(44, 44);
  const roadMat = getDirtTrailMaterial(2, 30);
  const waterMat = getRiverWaterMaterial();
  if (dayEnvMap) waterMat.envMap = dayEnvMap;
  const wallFaceMat = getWallFaceMasonryMaterial(22, 2.2);
  const wallWingFaceMat = getWallFaceMasonryMaterial(3.2, 2.2);
  const wallFlagstoneMat = getWallFlagstoneMaterial(46, 1.5);
  const wallWingTopMat = getWallFlagstoneMaterial(6.5, 1.5);
  const wallTrimMat = getWallTrimStoneMaterial(14, 1);
  const gateWoodMat = getGateWoodMaterial();
  const gateIronMat = getForgedIronMaterial(0x2e343c, 0.85, 0.42);
  const pillarStoneMat = getWallTrimStoneMaterial(2, 1);
  const pillarIronMat = getForgedIronMaterial(0x363e48, 0.86, 0.36);
  const pillarRingMat = getForgedIronMaterial(0x98a4b2, 0.9, 0.24);
  if (dayEnvMap) {
    gateIronMat.envMap = dayEnvMap;
    pillarIronMat.envMap = dayEnvMap;
    pillarRingMat.envMap = dayEnvMap;
  }
  const pillarBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffc65c,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.1,
  });
  const roofMat = getRoofTileMaterial();
  const plasterMat = getPlasterMaterial();
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x5c7c98,
    roughness: 0.15,
    metalness: 0.25,
    envMap: dayEnvMap,
    envMapIntensity: 1.4,
  });
  const rockMat = getRockMaterial();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3929, roughness: 0.92, metalness: 0.02 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x3b5c34, roughness: 0.86, metalness: 0.02 });

  // 1. Unified Massive Sunlit Valley Floor + Rolling Foothills (zero overlapping double-terrain overdraw!)
  const terrain = buildRollingFoothillsMesh(meadowMat);
  group.add(terrain);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(18, 520), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.03, 255);
  road.receiveShadow = true;
  group.add(road);

  group.add(
    buildValleyStream(
      [
        new THREE.Vector3(92, 0, 48),
        new THREE.Vector3(124, 0, 128),
        new THREE.Vector3(98, 0, 218),
        new THREE.Vector3(148, 0, 315),
        new THREE.Vector3(128, 0, 430),
      ],
      8.5,
      waterMat
    )
  );
  group.add(
    buildValleyStream(
      [
        new THREE.Vector3(-118, 0, 74),
        new THREE.Vector3(-156, 0, 168),
        new THREE.Vector3(-124, 0, 274),
        new THREE.Vector3(-175, 0, 385),
      ],
      6.5,
      waterMat
    )
  );

  // 2. Monumental Long, Level, Flat-Topped Megawall
  // (No castle battlements/merlons, no protruding watchtowers or big blocky towers!)
  const H = WORLD.WALL_HEIGHT;
  const D = WORLD.WALL_DEPTH;
  const W = WORLD.WALL_WIDTH;
  const GW = WORLD.GATE_WIDTH;
  const GH = WORLD.GATE_HEIGHT;

  const wallVerticalGroup = new THREE.Group();
  const wallTopGroup = new THREE.Group();
  group.add(wallVerticalGroup, wallTopGroup);

  const wingWidth = (W - GW) / 2;

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, H, D), wallFaceMat);
  leftWing.position.set(-(GW / 2 + wingWidth / 2), H / 2, 0);
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  wallVerticalGroup.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, H, D), wallFaceMat);
  rightWing.position.set(GW / 2 + wingWidth / 2, H / 2, 0);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  wallVerticalGroup.add(rightWing);

  const lintelHeight = H - GH;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(GW, lintelHeight, D), wallFaceMat);
  lintel.position.set(0, GH + lintelHeight / 2, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  wallVerticalGroup.add(lintel);

  // Smooth flat flagstone-paved top walkway across the entire playable span (completely level!)
  const topWalkway = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.36, D + 0.25), wallFlagstoneMat);
  topWalkway.position.set(0, H - 0.16, 0);
  topWalkway.receiveShadow = true;
  wallTopGroup.add(topWalkway);

  // Subtle low flush beveled stone curb along outer & inner walkway edges (no sticking-up castle blocks!)
  const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.24, 0.55), wallTrimMat);
  frontCurb.position.set(0, H + 0.11, D / 2 - 0.22);
  frontCurb.receiveShadow = true;
  wallTopGroup.add(frontCurb);

  const backCurb = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.22, 0.45), wallTrimMat);
  backCurb.position.set(0, H + 0.10, -D / 2 + 0.22);
  backCurb.receiveShadow = true;
  wallTopGroup.add(backCurb);

  // Collect all vertical buttress rib transforms (central wall + both curving horizon wings) into 1 InstancedMesh!
  const ribTransforms = [];
  for (let x = -W / 2 + 6; x <= W / 2 - 6; x += 11) {
    if (Math.abs(x) < GW / 2 + 2.5) continue;
    ribTransforms.push({ x, z: D / 2 + 0.52, rotY: 0 });
  }

  // Subtle flush stone frame flanking the recessed Main Gate
  const gateFrameGeo = new THREE.BoxGeometry(1.6, GH + 0.8, 0.95);
  [-GW / 2 - 0.75, GW / 2 + 0.75].forEach((px) => {
    const frame = new THREE.Mesh(gateFrameGeo, wallTrimMat);
    frame.position.set(px, (GH + 0.8) / 2, D / 2 + 0.28);
    frame.receiveShadow = true;
    wallVerticalGroup.add(frame);
  });
  const gateHeader = new THREE.Mesh(new THREE.BoxGeometry(GW + 3.1, 1.1, 1.05), wallTrimMat);
  gateHeader.position.set(0, GH + 0.55, D / 2 + 0.28);
  gateHeader.receiveShadow = true;
  wallVerticalGroup.add(gateHeader);

  // Sweeping Long Curved Horizon Continuation Walls (extending >1,400m into the misty foothills on BOTH sides!)
  const segCount = 14;
  const segLen = 44;
  const segBodyGeo = new THREE.BoxGeometry(segLen + 0.8, H, D);
  const segTopGeo = new THREE.BoxGeometry(segLen + 0.9, 0.36, D + 0.24);
  const segCurbGeo = new THREE.BoxGeometry(segLen + 0.9, 0.24, 0.55);

  const wingSegTransforms = [];
  for (const side of [-1, 1]) {
    let curX = side * (W / 2);
    let curZ = 0;
    let heading = 0;

    for (let i = 0; i < segCount; i++) {
      heading += side * 0.052;
      const dx = Math.cos(heading) * segLen * side;
      const dz = Math.sin(Math.abs(heading)) * segLen;
      const midX = curX + dx * 0.5;
      const midZ = curZ + dz * 0.5;
      const rotY = -heading;
      wingSegTransforms.push({ x: midX, z: midZ, rotY });

      // World-space rib positions along this curved continuation segment
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const outZ = D / 2 + 0.52;
      for (let rOff = -segLen * 0.36; rOff <= segLen * 0.36; rOff += 11) {
        ribTransforms.push({
          x: midX + rOff * cosR + outZ * sinR,
          z: midZ - rOff * sinR + outZ * cosR,
          rotY,
        });
      }

      curX += dx;
      curZ += dz;
    }
  }

  // Batch all 28 curved wall wing bodies, tops, curbs & all ~140 vertical ribs into 4 InstancedMeshes!
  const dummy = new THREE.Object3D();
  const instWingBody = new THREE.InstancedMesh(segBodyGeo, wallWingFaceMat, wingSegTransforms.length);
  const instWingTop = new THREE.InstancedMesh(segTopGeo, wallWingTopMat, wingSegTransforms.length);
  const instWingCurb = new THREE.InstancedMesh(segCurbGeo, wallTrimMat, wingSegTransforms.length);
  instWingBody.receiveShadow = true;

  for (let i = 0; i < wingSegTransforms.length; i++) {
    const t = wingSegTransforms[i];
    dummy.position.set(t.x, H / 2, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instWingBody.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, H - 0.16, t.z);
    dummy.updateMatrix();
    instWingTop.setMatrixAt(i, dummy.matrix);

    const outCurb = D / 2 - 0.22;
    dummy.position.set(t.x + outCurb * Math.sin(t.rotY), H + 0.11, t.z + outCurb * Math.cos(t.rotY));
    dummy.updateMatrix();
    instWingCurb.setMatrixAt(i, dummy.matrix);
  }
  instWingBody.instanceMatrix.needsUpdate = true;
  instWingTop.instanceMatrix.needsUpdate = true;
  instWingCurb.instanceMatrix.needsUpdate = true;
  wallVerticalGroup.add(instWingBody);
  wallTopGroup.add(instWingTop, instWingCurb);

  const ribGeo = new THREE.BoxGeometry(1.45, H - 0.5, 1.35);
  const instRibs = new THREE.InstancedMesh(ribGeo, wallTrimMat, ribTransforms.length);
  instRibs.receiveShadow = true;
  for (let i = 0; i < ribTransforms.length; i++) {
    const r = ribTransforms[i];
    dummy.position.set(r.x, (H - 0.5) / 2, r.z);
    dummy.rotation.set(0, r.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instRibs.setMatrixAt(i, dummy.matrix);
  }
  instRibs.instanceMatrix.needsUpdate = true;
  wallVerticalGroup.add(instRibs);

  // 3. The Recessed Main Gate (destructible centerpiece)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, D / 2 - 0.85);
  wallVerticalGroup.add(gateGroup);

  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(GW / 2 - 0.14, GH, 1.1), gateWoodMat);
  leftDoor.position.set(-GW / 4, GH / 2, 0);
  leftDoor.castShadow = true;
  leftDoor.receiveShadow = true;
  gateGroup.add(leftDoor);

  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(GW / 2 - 0.14, GH, 1.1), gateWoodMat);
  rightDoor.position.set(GW / 4, GH / 2, 0);
  rightDoor.castShadow = true;
  rightDoor.receiveShadow = true;
  gateGroup.add(rightDoor);

  [0.16, 0.40, 0.64, 0.86].forEach((frac) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(GW - 0.4, 0.68, 1.32), gateIronMat);
    band.position.set(0, GH * frac, 0);
    gateGroup.add(band);
  });

  const crackMat = new THREE.MeshBasicMaterial({ color: 0x1a0e0a });
  const cracks = [];
  for (let i = 0; i < 6; i++) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.2 + (i % 3) * 1.5, 1.45), crackMat);
    crack.position.set(-5.2 + i * 2.05, GH * (0.22 + (i % 3) * 0.24), 0.05);
    crack.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.25 + (i % 3) * 0.18);
    crack.visible = false;
    gateGroup.add(crack);
    cracks.push(crack);
  }

  // 4. Town Houses nestled behind the wall (z < -14)
  const houseConfigs = [
    [-34, -22, 10, 7.5, 8], [-18, -26, 11, 8.5, 9], [18, -24, 10, 8, 8],
    [35, -21, 9, 7, 7], [-54, -36, 12, 9, 10], [-24, -44, 10, 7.5, 9],
    [0, -48, 15, 11.5, 12], [24, -42, 11, 8, 9], [52, -34, 10, 7.5, 8],
    [-38, -64, 13, 9.5, 10], [10, -68, 12, 9, 10], [38, -62, 11, 8.5, 9],
    [-78, -32, 12, 8.5, 9], [78, -34, 12, 8.5, 9],
  ];
  for (const [hx, hz, hw, hh, hd] of houseConfigs) {
    const hGroup = new THREE.Group();
    hGroup.position.set(hx, 0, hz);

    const body = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), plasterMat);
    body.position.y = hh / 2;
    body.receiveShadow = true;
    hGroup.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(hw, hd) * 0.78, hh * 0.65, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = hh + hh * 0.32;
    hGroup.add(roof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.2), windowMat);
    win.position.set(0, hh * 0.55, hd / 2 + 0.08);
    hGroup.add(win);

    group.add(hGroup);
  }

  // 5. Battlefield Scenery: Instanced Tiny Woodland Groves, Rocks & 15 Thin God Pillars
  const envPropsGroup = new THREE.Group();
  group.add(envPropsGroup);

  const rand = makeSeededRand(42);

  const rockPlacements = [];
  for (let i = 0; i < 42; i++) {
    const rx = (rand() - 0.5) * 390;
    const rz = 22 + rand() * 340;
    if (Math.abs(rx) < 13) continue;
    const sc = 0.9 + rand() * 1.8;
    const v = Math.floor(rand() * 3);
    rockPlacements.push({
      x: rx,
      y: -0.05,
      z: rz,
      scale: sc,
      sx: sc,
      sy: sc * (0.8 + (v % 2) * 0.2),
      sz: sc,
      rotY: rand() * Math.PI * 2,
      variant: v,
    });
  }

  const pillarPlinthGeo = new THREE.CylinderGeometry(1.1, 1.8, 2.8, 8);
  const pillarShaftGeo = new THREE.CylinderGeometry(0.32, 0.54, 1.0, 8);
  const pillarRingGeo = new THREE.TorusGeometry(0.95, 0.14, 6, 14);
  const pillarCrossArmGeo = new THREE.BoxGeometry(3.4, 0.24, 0.24);
  const pillarLanternGeo = new THREE.OctahedronGeometry(0.72, 0);

  function createGodPillar(baseHeight) {
    const pillar = new THREE.Group();

    const plinth = new THREE.Mesh(pillarPlinthGeo, pillarStoneMat);
    plinth.position.y = 1.4;
    plinth.receiveShadow = true;
    pillar.add(plinth);

    const shaft = new THREE.Mesh(pillarShaftGeo, pillarIronMat);
    shaft.scale.set(1, baseHeight, 1);
    shaft.position.y = baseHeight * 0.5;
    pillar.add(shaft);

    const midRing = new THREE.Mesh(pillarRingGeo, pillarRingMat);
    midRing.rotation.x = Math.PI / 2;
    midRing.position.y = baseHeight * 0.58;
    pillar.add(midRing);

    const topCap = new THREE.Group();
    topCap.position.y = baseHeight;

    const topRing = new THREE.Mesh(pillarRingGeo, pillarRingMat);
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = -baseHeight * 0.14;
    topCap.add(topRing);

    const crossArm = new THREE.Mesh(pillarCrossArmGeo, pillarIronMat);
    crossArm.position.y = -0.35;
    topCap.add(crossArm);

    const lantern = new THREE.Mesh(pillarLanternGeo, pillarBeaconMat);
    lantern.position.y = 0.72;
    topCap.add(lantern);

    pillar.add(topCap);

    return { group: pillar, shaft, midRing, topCap, topRing };
  }

  // 15 thin towering God Pillars (2x lower density) scaled to reach 128m Wall Titans & 165m Iron Wall
  const pillarPlacements = [];
  for (let z = 64; z <= 354; z += 92) {
    for (const side of [-1, 1]) {
      pillarPlacements.push({
        x: side * (42 + rand() * 18),
        z: z + (rand() - 0.5) * 16,
        baseHeight: 112 + rand() * 24,
      });
    }
  }
  for (let i = 0; i < 7; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    pillarPlacements.push({
      x: side * (112 + rand() * 82),
      z: 78 + i * 44 + (rand() - 0.5) * 18,
      baseHeight: 118 + rand() * 28,
    });
  }

  // Tiny lush woodland tree groves (~2.6m - 5.2m tall!) batched via InstancedMesh for 100x faster rendering!
  const tinyTreePlacements = [];
  const groveCount = 24;
  for (let g = 0; g < groveCount; g++) {
    const gx = (rand() - 0.5) * 410;
    const gz = 22 + rand() * 385;
    if (Math.abs(gx) < 22) continue;
    const treesInGrove = 5 + Math.floor(rand() * 5);
    for (let t = 0; t < treesInGrove; t++) {
      const angle = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * (12 + rand() * 16);
      const tx = gx + Math.cos(angle) * dist;
      const tz = gz + Math.sin(angle) * dist;
      if (Math.abs(tx) < 15 || tz < 16) continue;
      tinyTreePlacements.push({
        x: tx,
        y: 0,
        z: tz,
        scale: 0.72 + rand() * 0.68,
        rotY: rand() * Math.PI * 2,
        variant: Math.floor(rand() * 3),
      });
    }
  }
  for (let i = 0; i < 36; i++) {
    const tx = (rand() - 0.5) * 420;
    const tz = 18 + rand() * 390;
    if (Math.abs(tx) < 16) continue;
    tinyTreePlacements.push({
      x: tx,
      y: 0,
      z: tz,
      scale: 0.68 + rand() * 0.62,
      rotY: rand() * Math.PI * 2,
      variant: Math.floor(rand() * 3),
    });
  }

  let currentPillarScale = 1.0;
  const godPillarNodes = [];

  function populateEnvironmentProps() {
    while (envPropsGroup.children.length > 0) {
      envPropsGroup.remove(envPropsGroup.children[0]);
    }
    godPillarNodes.length = 0;

    // 1. Valley rocks (InstancedMesh per variant -> ~3 draw calls total!)
    const rockBuckets = [[], [], []];
    for (const rp of rockPlacements) rockBuckets[rp.variant % 3].push(rp);
    let usedRockGlb = false;
    for (let v = 0; v < 3; v++) {
      const proto = cloneRockModel(v);
      if (proto && rockBuckets[v].length) {
        const instGroup = buildInstancedGlbGroup(proto, rockBuckets[v], false, true);
        if (instGroup) {
          envPropsGroup.add(instGroup);
          usedRockGlb = true;
        }
      }
    }
    if (!usedRockGlb && rockPlacements.length) {
      const instRock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.55, 0), rockMat, rockPlacements.length);
      instRock.receiveShadow = true;
      for (let i = 0; i < rockPlacements.length; i++) {
        const rp = rockPlacements[i];
        dummy.position.set(rp.x, rp.scale * 0.22, rp.z);
        dummy.rotation.set(rp.rotY, rp.rotY * 0.7, rp.rotY * 0.3);
        dummy.scale.setScalar(rp.scale);
        dummy.updateMatrix();
        instRock.setMatrixAt(i, dummy.matrix);
      }
      instRock.instanceMatrix.needsUpdate = true;
      envPropsGroup.add(instRock);
    }

    // 2. Tiny woodland tree groves (InstancedMesh per variant -> ~6 draw calls for 180+ trees!)
    const treeBuckets = [[], [], []];
    for (const tp of tinyTreePlacements) treeBuckets[tp.variant % 3].push(tp);
    let usedTreeGlb = false;
    for (let v = 0; v < 3; v++) {
      const proto = cloneTreeModel(v);
      if (proto && treeBuckets[v].length) {
        const instGroup = buildInstancedGlbGroup(proto, treeBuckets[v], false, false);
        if (instGroup) {
          envPropsGroup.add(instGroup);
          usedTreeGlb = true;
        }
      }
    }
    if (!usedTreeGlb && tinyTreePlacements.length) {
      const instTrunks = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.11, 0.18, 1.1, 6),
        trunkMat,
        tinyTreePlacements.length
      );
      const instCrowns = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.75, 2.4, 7),
        foliageMat,
        tinyTreePlacements.length
      );
      for (let i = 0; i < tinyTreePlacements.length; i++) {
        const tp = tinyTreePlacements[i];
        dummy.position.set(tp.x, 0.55 * tp.scale, tp.z);
        dummy.rotation.set(0, tp.rotY, 0);
        dummy.scale.setScalar(tp.scale);
        dummy.updateMatrix();
        instTrunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tp.x, 2.05 * tp.scale, tp.z);
        dummy.updateMatrix();
        instCrowns.setMatrixAt(i, dummy.matrix);
      }
      instTrunks.instanceMatrix.needsUpdate = true;
      instCrowns.instanceMatrix.needsUpdate = true;
      envPropsGroup.add(instTrunks, instCrowns);
    }

    // 3. Towering thin lamp-post God Pillars (ODM Grapple Anchors)
    for (const pp of pillarPlacements) {
      const curH = pp.baseHeight * currentPillarScale;
      const parts = createGodPillar(curH);
      parts.group.position.set(pp.x, 0, pp.z);
      envPropsGroup.add(parts.group);
      godPillarNodes.push({
        ...parts,
        x: pp.x,
        z: pp.z,
        baseHeight: pp.baseHeight,
      });
    }
  }

  populateEnvironmentProps();

  // 6. Subtle Cool Daytime Low-Valley Mist & "The Mist" Horizon Haze
  const mistLayers = [];
  const layerConfigs = [
    { y: 1.6, opacity: 0.15, repeatX: 3.4, repeatY: 2.8, speedX: 0.009, speedY: -0.004, color: 0xdfecf6 },
  ];

  for (const cfg of layerConfigs) {
    const tex = createDayMistTexture(false);
    tex.repeat.set(cfg.repeatX, cfg.repeatY);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: cfg.color,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(580, 340), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(0, cfg.y, 260);
    plane.renderOrder = 2;
    group.add(plane);
    mistLayers.push({ tex, speedX: cfg.speedX, speedY: cfg.speedY });
  }

  const mistWallCurtains = [];
  const curtainConfigs = [
    { z: 390, h: 86, opacity: 0.28, speedX: 0.009, color: 0xe3eff8 },
    { z: 455, h: 120, opacity: 0.48, speedX: -0.006, color: 0xd6e6f4 },
  ];

  for (const cfg of curtainConfigs) {
    const tex = createDayMistWallTexture();
    tex.repeat.set(5.5, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: cfg.color,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1480, cfg.h), mat);
    curtain.position.set(0, cfg.h * 0.44, cfg.z);
    curtain.renderOrder = 4;
    group.add(curtain);
    mistWallCurtains.push({ tex, speedX: cfg.speedX });
  }

  const wispTex = createDayMistTexture(true);
  const mistWisps = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: wispTex,
      color: 0xe4eff8,
      transparent: true,
      opacity: 0.20 + rand() * 0.14,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    const wx = (rand() - 0.5) * 760;
    const wz = 365 + rand() * 135;
    const wy = 14 + rand() * 28;
    const scaleX = 135 + rand() * 85;
    const scaleY = 44 + rand() * 32;
    sprite.position.set(wx, wy, wz);
    sprite.scale.set(scaleX, scaleY, 1);
    sprite.renderOrder = 5;
    group.add(sprite);
    mistWisps.push({
      sprite,
      baseY: wy,
      driftX: (rand() > 0.5 ? 1 : -1) * (1.2 + rand() * 1.8),
      phase: rand() * Math.PI * 2,
      boundX: 420,
    });
  }

  // 7. Distant Snow-Capped Alpine Mountain Range wrapping around the horizon
  const alpineMountains = buildAlpineMountainRange();
  group.add(alpineMountains);

  // 8. Fluffy Daytime Cumulus Clouds drifting across the bright blue sky
  const cloudTextures = [
    createCumulusCloudTexture(0),
    createCumulusCloudTexture(1),
    createCumulusCloudTexture(2),
  ];
  const skyClouds = [];
  const cloudRand = makeSeededRand(5051);
  for (let i = 0; i < 14; i++) {
    const tex = cloudTextures[i % cloudTextures.length];
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.90 + cloudRand() * 0.08,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    const angle = (i / 14) * Math.PI * 2 + (cloudRand() - 0.5) * 0.22;
    const dist = 620 + cloudRand() * 440;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist + 180;
    const cy = 225 + cloudRand() * 155;
    const sw = 210 + cloudRand() * 185;
    const sh = sw * (0.45 + cloudRand() * 0.1);
    sprite.position.set(cx, cy, cz);
    sprite.scale.set(sw, sh, 1);
    sprite.renderOrder = 1;
    group.add(sprite);
    skyClouds.push({
      sprite,
      speedX: 2.2 + cloudRand() * 3.0,
    });
  }

  let gateShakeTimer = 0;

  return {
    group,
    gatePosition: new THREE.Vector3(0, GH * 0.45, D / 2),
    setWallHeight(newHeight) {
      const targetH = Math.max(H, newHeight);
      const ratio = targetH / H;
      wallVerticalGroup.scale.y = ratio;
      wallTopGroup.position.y = targetH - H;
      this.gatePosition.y = GH * ratio * 0.45;
    },
    setTitanTreeScale(daySizeScale) {
      currentPillarScale = Math.max(1.0, daySizeScale || 1.0);
      for (const p of godPillarNodes) {
        const curH = p.baseHeight * currentPillarScale;
        p.shaft.scale.set(1, curH, 1);
        p.shaft.position.y = curH * 0.5;
        p.midRing.position.y = curH * 0.58;
        p.topCap.position.y = curH;
        p.topRing.position.y = -curH * 0.14;
      }
    },
    getGrappleAnchors() {
      const anchors = [];
      for (const p of godPillarNodes) {
        const curH = p.baseHeight * currentPillarScale;
        anchors.push(
          { x: p.x, y: curH * 0.58, z: p.z, kind: 'pillar' },
          { x: p.x, y: curH * 0.88, z: p.z, kind: 'pillar' }
        );
      }
      return anchors;
    },
    upgradeEnvironmentProps() {
      populateEnvironmentProps();
    },
    onGateHit() {
      gateShakeTimer = 0.35;
    },
    setGateHealthRatio(ratio) {
      const damaged = 1 - Math.max(0, Math.min(1, ratio));
      const visibleCount = Math.floor(damaged * cracks.length + 0.05);
      cracks.forEach((c, idx) => {
        c.visible = idx < visibleCount && damaged > 0.1;
      });
      if (ratio <= 0) {
        leftDoor.rotation.y = -0.85;
        rightDoor.rotation.y = 0.9;
      } else {
        leftDoor.rotation.y = 0;
        rightDoor.rotation.y = 0;
      }
    },
    update(dt) {
      for (const layer of mistLayers) {
        layer.tex.offset.x = (layer.tex.offset.x + layer.speedX * dt) % 1;
        layer.tex.offset.y = (layer.tex.offset.y + layer.speedY * dt) % 1;
      }
      for (const c of mistWallCurtains) {
        c.tex.offset.x = (c.tex.offset.x + c.speedX * dt) % 1;
      }
      for (const w of mistWisps) {
        w.phase += dt * 0.42;
        w.sprite.position.x += w.driftX * dt;
        w.sprite.position.y = w.baseY + Math.sin(w.phase) * 0.9;
        if (w.sprite.position.x > w.boundX) w.sprite.position.x = -w.boundX;
        if (w.sprite.position.x < -w.boundX) w.sprite.position.x = w.boundX;
      }
      for (const cl of skyClouds) {
        cl.sprite.position.x += cl.speedX * dt;
        if (cl.sprite.position.x > 1150) cl.sprite.position.x = -1150;
      }

      if (gateShakeTimer > 0) {
        gateShakeTimer = Math.max(0, gateShakeTimer - dt);
        const mag = gateShakeTimer * 0.9;
        gateGroup.position.x = (Math.random() - 0.5) * mag;
        gateGroup.position.z = D / 2 - 0.85 + (Math.random() - 0.5) * mag;
      } else {
        gateGroup.position.set(0, 0, D / 2 - 0.85);
      }
    },
  };
}
