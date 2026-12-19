import * as THREE from 'three';
import { WORLD } from '../config/constants.js';

export function createWallTown(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // Materials
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x6f744c,
    roughness: 0.96,
    metalness: 0.02,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x877459,
    roughness: 0.95,
  });
  const wallStoneMat = new THREE.MeshStandardMaterial({
    color: 0x9b9589,
    roughness: 0.88,
    metalness: 0.04,
  });
  const wallTrimMat = new THREE.MeshStandardMaterial({
    color: 0x777166,
    roughness: 0.85,
  });
  const gateWoodMat = new THREE.MeshStandardMaterial({
    color: 0x523420,
    roughness: 0.84,
  });
  const gateIronMat = new THREE.MeshStandardMaterial({
    color: 0x35393e,
    roughness: 0.55,
    metalness: 0.5,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x8c3c2b,
    roughness: 0.82,
  });
  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xd9cdb8,
    roughness: 0.9,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xffa833,
    emissiveIntensity: 0.5,
  });

  // 1. Ground plane (Battlefield + Town)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Dirt road leading straight to the Main Gate
  const road = new THREE.Mesh(new THREE.PlaneGeometry(16, 220), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.03, 95);
  road.receiveShadow = true;
  group.add(road);

  // 2. Main Tall Fortified Wall (left wing, right wing, and arch above the gate)
  const H = WORLD.WALL_HEIGHT;
  const D = WORLD.WALL_DEPTH;
  const W = WORLD.WALL_WIDTH;
  const GW = WORLD.GATE_WIDTH;
  const GH = WORLD.GATE_HEIGHT;

  const wingWidth = (W - GW) / 2;
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, H, D), wallStoneMat);
  leftWing.position.set(-(GW / 2 + wingWidth / 2), H / 2, 0);
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  group.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, H, D), wallStoneMat);
  rightWing.position.set(GW / 2 + wingWidth / 2, H / 2, 0);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  group.add(rightWing);

  // Lintel above the Main Gate
  const lintelHeight = H - GH;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(GW, lintelHeight, D), wallStoneMat);
  lintel.position.set(0, GH + lintelHeight / 2, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);

  // Buttresses along outer face for scale and depth
  for (let x = -W / 2 + 6; x <= W / 2 - 6; x += 14) {
    if (Math.abs(x) < GW / 2 + 2) continue;
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(2.6, H - 0.8, 2.2), wallTrimMat);
    buttress.position.set(x, (H - 0.8) / 2, D / 2 + 0.8);
    buttress.castShadow = true;
    buttress.receiveShadow = true;
    group.add(buttress);
  }

  // Gatehouse framing pillars
  [-GW / 2 - 1.4, GW / 2 + 1.4].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(3.2, H + 1.8, D + 2.4), wallTrimMat);
    pillar.position.set(px, (H + 1.8) / 2, 0.4);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
  });

  // Parapet walkway trim & front battlements (crenellations)
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.85, 0.7), wallTrimMat);
  frontLip.position.set(0, H + 0.42, D / 2 - 0.35);
  frontLip.castShadow = true;
  frontLip.receiveShadow = true;
  group.add(frontLip);

  const backLip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.75, 0.55), wallTrimMat);
  backLip.position.set(0, H + 0.37, -D / 2 + 0.28);
  backLip.castShadow = true;
  backLip.receiveShadow = true;
  group.add(backLip);

  for (let x = -W / 2 + 1.5; x <= W / 2 - 1.5; x += 3.6) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 0.75), wallTrimMat);
    merlon.position.set(x, H + 1.12, D / 2 - 0.35);
    merlon.castShadow = true;
    group.add(merlon);
  }

  // Flanking corner bastions / watchtowers to frame the wall
  [-W / 2 - 4, W / 2 + 4].forEach((tx) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(11, H + 7, 11), wallStoneMat);
    tower.position.set(tx, (H + 7) / 2, 0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 6.5, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(tx, H + 10.2, 0);
    roof.castShadow = true;
    group.add(roof);
  });

  // Side perimeter walls curving back around the town
  [-W / 2 - 4, W / 2 + 4].forEach((sx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(D, H, 95), wallStoneMat);
    sideWall.position.set(sx, H / 2, -52);
    sideWall.receiveShadow = true;
    group.add(sideWall);
  });

  // Horizontal masonry courses along outer wall face for dramatic vertical scale
  [H * 0.25, H * 0.5, H * 0.75].forEach((cy) => {
    const course = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.5, D + 0.35), wallTrimMat);
    course.position.set(0, cy, 0);
    group.add(course);
  });

  // Crimson Garrison banners hanging down the towering outer wall (scale reference cues)
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x8f1d1b,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  [-24, -12, 12, 24].forEach((bx) => {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 7.2), bannerMat);
    banner.position.set(bx, H - 5.2, D / 2 + 0.14);
    group.add(banner);
  });

  // 3. The Main Gate (destructible centerpiece)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, D / 2 - 0.9);
  group.add(gateGroup);

  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(GW / 2 - 0.15, GH, 1.1), gateWoodMat);
  leftDoor.position.set(-GW / 4, GH / 2, 0);
  leftDoor.castShadow = true;
  leftDoor.receiveShadow = true;
  gateGroup.add(leftDoor);

  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(GW / 2 - 0.15, GH, 1.1), gateWoodMat);
  rightDoor.position.set(GW / 4, GH / 2, 0);
  rightDoor.castShadow = true;
  rightDoor.receiveShadow = true;
  gateGroup.add(rightDoor);

  // Heavy iron cross-bands on the gate (scaled with GH)
  [0.18, 0.42, 0.66, 0.88].forEach((frac) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(GW - 0.4, 0.65, 1.35), gateIronMat);
    band.position.set(0, GH * frac, 0);
    gateGroup.add(band);
  });

  // Glowing damage cracks (hidden until gate is damaged)
  const crackMat = new THREE.MeshBasicMaterial({ color: 0x1a0e0a });
  const cracks = [];
  for (let i = 0; i < 6; i++) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.6 + (i % 3) * 1.4, 1.45), crackMat);
    crack.position.set(-4.5 + i * 1.8, GH * (0.22 + (i % 3) * 0.24), 0.05);
    crack.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.25 + (i % 3) * 0.18);
    crack.visible = false;
    gateGroup.add(crack);
    cracks.push(crack);
  }

  // 4. Town Houses behind the wall (z < -10)
  const houseConfigs = [
    [-28, -20, 9, 7, 8], [-15, -24, 11, 8.5, 9], [16, -22, 10, 8, 8],
    [30, -19, 9, 7, 7], [-36, -38, 12, 9, 10], [-18, -42, 10, 7.5, 9],
    [0, -45, 14, 11, 12], [20, -40, 11, 8, 9], [36, -36, 10, 7.5, 8],
    [-26, -62, 13, 9.5, 10], [8, -66, 12, 9, 10], [28, -60, 11, 8.5, 9],
  ];
  for (const [hx, hz, hw, hh, hd] of houseConfigs) {
    const hGroup = new THREE.Group();
    hGroup.position.set(hx, 0, hz);

    const body = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), plasterMat);
    body.position.y = hh / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    hGroup.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(hw, hd) * 0.78, hh * 0.65, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = hh + hh * 0.32;
    roof.castShadow = true;
    hGroup.add(roof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.2), windowMat);
    win.position.set(0, hh * 0.55, hd / 2 + 0.08);
    hGroup.add(win);

    group.add(hGroup);
  }

  // 5. Battlefield props: scattered rocks, pine trees, and distant mountains
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b665d, roughness: 0.92 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.9 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x355033, roughness: 0.88 });

  // Deterministic pseudo-random for clean consistent scenery
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 34; i++) {
    const rx = (rand() - 0.5) * 190;
    const rz = 24 + rand() * 145;
    if (Math.abs(rx) < 13) continue; // keep road clear
    const s = 1.1 + rand() * 2.4;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    rock.position.set(rx, s * 0.45, rz);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  for (let i = 0; i < 42; i++) {
    const tx = (rand() - 0.5) * 210;
    const tz = 30 + rand() * 150;
    if (Math.abs(tx) < 18) continue;
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    const scale = 0.85 + rand() * 0.8;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * scale, 0.55 * scale, 3.5 * scale, 6), trunkMat);
    trunk.position.y = 1.75 * scale;
    tree.add(trunk);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3 * scale, 7.5 * scale, 7), foliageMat);
    cone.position.y = 6.5 * scale;
    cone.castShadow = true;
    tree.add(cone);

    group.add(tree);
  }

  // Distant mountain ridge silhouette along the horizon
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x5c5856, roughness: 0.98 });
  for (let i = -5; i <= 5; i++) {
    const h = 38 + (Math.abs(i * 19) % 35);
    const r = 34 + (Math.abs(i * 11) % 24);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), ridgeMat);
    peak.position.set(i * 42 + (i % 2) * 12, h / 2 - 2, 215 + Math.abs(i) * 4);
    group.add(peak);
  }

  let gateShakeTimer = 0;

  return {
    group,
    gatePosition: new THREE.Vector3(0, GH * 0.45, D / 2),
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
      if (gateShakeTimer > 0) {
        gateShakeTimer = Math.max(0, gateShakeTimer - dt);
        const mag = gateShakeTimer * 0.9;
        gateGroup.position.x = (Math.random() - 0.5) * mag;
        gateGroup.position.z = D / 2 - 0.9 + (Math.random() - 0.5) * mag;
      } else {
        gateGroup.position.set(0, 0, D / 2 - 0.9);
      }
    },
  };
}
