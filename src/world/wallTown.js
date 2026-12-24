import * as THREE from 'three';
import { WORLD } from '../config/constants.js';
import { cloneTreeModel, cloneRockModel } from '../engine/modelLoader.js';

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

  // 1. Ground plane (2x wider & 2x longer Battlefield + Town + The Mist)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1240, 1320), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = 210;
  ground.receiveShadow = true;
  group.add(ground);

  // Dirt road leading out of The Mist straight to the Main Gate
  const road = new THREE.Mesh(new THREE.PlaneGeometry(20, 520), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.03, 250);
  road.receiveShadow = true;
  group.add(road);

  // 2. Main Tall Fortified Wall (split into vertical masonry + top parapet for clean dynamic height upgrades)
  const H = WORLD.WALL_HEIGHT;
  const D = WORLD.WALL_DEPTH;
  const W = WORLD.WALL_WIDTH;
  const GW = WORLD.GATE_WIDTH;
  const GH = WORLD.GATE_HEIGHT;

  const wallVerticalGroup = new THREE.Group();
  const wallTopGroup = new THREE.Group();
  group.add(wallVerticalGroup, wallTopGroup);

  const wingWidth = (W - GW) / 2;
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, H, D), wallStoneMat);
  leftWing.position.set(-(GW / 2 + wingWidth / 2), H / 2, 0);
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  wallVerticalGroup.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, H, D), wallStoneMat);
  rightWing.position.set(GW / 2 + wingWidth / 2, H / 2, 0);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  wallVerticalGroup.add(rightWing);

  // Lintel above the Main Gate
  const lintelHeight = H - GH;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(GW, lintelHeight, D), wallStoneMat);
  lintel.position.set(0, GH + lintelHeight / 2, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  wallVerticalGroup.add(lintel);

  // Buttresses along outer face for scale and depth
  for (let x = -W / 2 + 6; x <= W / 2 - 6; x += 14) {
    if (Math.abs(x) < GW / 2 + 2) continue;
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(2.6, H - 0.8, 2.2), wallTrimMat);
    buttress.position.set(x, (H - 0.8) / 2, D / 2 + 0.8);
    buttress.castShadow = true;
    buttress.receiveShadow = true;
    wallVerticalGroup.add(buttress);
  }

  // Gatehouse framing pillars
  [-GW / 2 - 1.4, GW / 2 + 1.4].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(3.2, H + 1.8, D + 2.4), wallTrimMat);
    pillar.position.set(px, (H + 1.8) / 2, 0.4);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    wallVerticalGroup.add(pillar);
  });

  // Parapet walkway trim & front battlements (crenellations)
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.85, 0.7), wallTrimMat);
  frontLip.position.set(0, H + 0.42, D / 2 - 0.35);
  frontLip.castShadow = true;
  frontLip.receiveShadow = true;
  wallTopGroup.add(frontLip);

  const backLip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.75, 0.55), wallTrimMat);
  backLip.position.set(0, H + 0.37, -D / 2 + 0.28);
  backLip.castShadow = true;
  backLip.receiveShadow = true;
  wallTopGroup.add(backLip);

  for (let x = -W / 2 + 1.5; x <= W / 2 - 1.5; x += 3.6) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.85, 0.75), wallTrimMat);
    merlon.position.set(x, H + 1.12, D / 2 - 0.35);
    merlon.castShadow = true;
    wallTopGroup.add(merlon);
  }

  // Flanking corner bastions / watchtowers to frame the wall
  [-W / 2 - 4, W / 2 + 4].forEach((tx) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(11, H + 7, 11), wallStoneMat);
    tower.position.set(tx, (H + 7) / 2, 0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    wallVerticalGroup.add(tower);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 6.5, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(tx, H + 10.2, 0);
    roof.castShadow = true;
    wallTopGroup.add(roof);
  });

  // Side perimeter walls curving back around the town
  [-W / 2 - 4, W / 2 + 4].forEach((sx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(D, H, 95), wallStoneMat);
    sideWall.position.set(sx, H / 2, -52);
    sideWall.receiveShadow = true;
    wallVerticalGroup.add(sideWall);
  });

  // Horizontal masonry courses along outer wall face for dramatic vertical scale
  [H * 0.25, H * 0.5, H * 0.75].forEach((cy) => {
    const course = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.5, D + 0.35), wallTrimMat);
    course.position.set(0, cy, 0);
    wallVerticalGroup.add(course);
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
    wallTopGroup.add(banner);
  });

  // 3. The Main Gate (destructible centerpiece)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, D / 2 - 0.9);
  wallVerticalGroup.add(gateGroup);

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

  // 5. Battlefield props: 3D CC0 rocks & trees (upgradable once GLBs finish loading)
  const envPropsGroup = new THREE.Group();
  group.add(envPropsGroup);

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b665d, roughness: 0.92 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.9 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x355033, roughness: 0.88 });

  // Deterministic pseudo-random for clean consistent scenery
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rockPlacements = [];
  for (let i = 0; i < 42; i++) {
    const rx = (rand() - 0.5) * 200;
    const rz = 20 + rand() * 155;
    if (Math.abs(rx) < 12) continue; // keep road clear
    rockPlacements.push({
      x: rx,
      z: rz,
      scale: 2.2 + rand() * 3.8,
      rotY: rand() * Math.PI * 2,
      variant: Math.floor(rand() * 3),
    });
  }

  // ── God Pillars: thin, towering lamp-post-like iron/stone anchor pylons built by the Garrison ──
  const pillarStoneMat = new THREE.MeshStandardMaterial({
    color: 0x625d56,
    roughness: 0.88,
    metalness: 0.08,
  });
  const pillarIronMat = new THREE.MeshStandardMaterial({
    color: 0x2d333b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const pillarRingMat = new THREE.MeshStandardMaterial({
    color: 0x8f9aa6,
    roughness: 0.32,
    metalness: 0.85,
  });
  const pillarBeaconMat = new THREE.MeshBasicMaterial({
    color: 0xffd97a,
  });

  // Shared thin lamp-post pillar geometries (shaft normalized to height = 1.0 -> scaled cleanly on Y!)
  const pillarPlinthGeo = new THREE.CylinderGeometry(1.15, 1.85, 2.8, 8);
  const pillarShaftGeo = new THREE.CylinderGeometry(0.32, 0.56, 1.0, 8);
  const pillarRingGeo = new THREE.TorusGeometry(0.95, 0.14, 6, 14);
  const pillarCrossArmGeo = new THREE.BoxGeometry(3.4, 0.24, 0.24);
  const pillarLanternGeo = new THREE.OctahedronGeometry(0.75, 0);

  function createGodPillar(baseHeight) {
    const pillar = new THREE.Group();

    // Stone pedestal base (fixed width/height on ground)
    const plinth = new THREE.Mesh(pillarPlinthGeo, pillarStoneMat);
    plinth.position.y = 1.4;
    pillar.add(plinth);

    // Thin towering lamp-post steel shaft (scales vertically with height)
    const shaft = new THREE.Mesh(pillarShaftGeo, pillarIronMat);
    shaft.scale.set(1, baseHeight, 1);
    shaft.position.y = baseHeight * 0.5;
    pillar.add(shaft);

    // Mid-upper ODM grapple ring (58% height)
    const midRing = new THREE.Mesh(pillarRingGeo, pillarRingMat);
    midRing.rotation.x = Math.PI / 2;
    midRing.position.y = baseHeight * 0.58;
    pillar.add(midRing);

    // Top lamp-post crossbar + anchor ring + glowing beacon lantern (100% height)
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
    lantern.position.y = 0.75;
    topCap.add(lantern);

    pillar.add(topCap);

    return { group: pillar, shaft, midRing, topCap, topRing };
  }

  // 15 God Pillars (2x LESS dense than previous 30 trees!) spread cleanly across the 2x valley
  const pillarPlacements = [];
  // 8 inner corridor God Pillars flanking the long approach road (~92m spacing)
  for (let z = 62; z <= 350; z += 92) {
    for (const side of [-1, 1]) {
      pillarPlacements.push({
        x: side * (34 + rand() * 14),
        z: z + (rand() - 0.5) * 16,
        baseHeight: 54 + rand() * 12,
      });
    }
  }
  // 7 outer valley God Pillars for wide flanking swings
  for (let i = 0; i < 7; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    pillarPlacements.push({
      x: side * (95 + rand() * 75),
      z: 75 + i * 44 + (rand() - 0.5) * 18,
      baseHeight: 56 + rand() * 14,
    });
  }

  // Original small woodland trees (~8.5m - 15.5m) scattered across the 2x valley floor for scale contrast
  const smallTreePlacements = [];
  for (let i = 0; i < 52; i++) {
    const tx = (rand() - 0.5) * 390;
    const tz = 26 + rand() * 340;
    if (Math.abs(tx) < 18) continue;
    smallTreePlacements.push({
      x: tx,
      z: tz,
      scale: 2.8 + rand() * 2.1,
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

    // 1. Valley rocks
    for (const rp of rockPlacements) {
      const rockGlb = cloneRockModel(rp.variant);
      if (rockGlb) {
        rockGlb.position.set(rp.x, -0.08, rp.z);
        rockGlb.rotation.y = rp.rotY;
        rockGlb.scale.set(rp.scale, rp.scale * (0.85 + (rp.variant % 2) * 0.2), rp.scale);
        rockGlb.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = true;
          }
        });
        envPropsGroup.add(rockGlb);
      } else {
        const s = rp.scale * 0.5;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
        rock.position.set(rp.x, s * 0.45, rp.z);
        rock.rotation.set(rp.rotY, rp.rotY * 0.7, rp.rotY * 0.3);
        rock.receiveShadow = true;
        envPropsGroup.add(rock);
      }
    }

    // 2. Original small woodland trees (non-grappleable scenery, zero shadow stall)
    for (const tp of smallTreePlacements) {
      const treeGlb = cloneTreeModel(tp.variant);
      if (treeGlb) {
        treeGlb.position.set(tp.x, 0, tp.z);
        treeGlb.rotation.y = tp.rotY;
        treeGlb.scale.setScalar(tp.scale);
        treeGlb.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false;
            o.receiveShadow = false;
          }
        });
        envPropsGroup.add(treeGlb);
      } else {
        const tree = new THREE.Group();
        tree.position.set(tp.x, 0, tp.z);
        const s = tp.scale * 0.34;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.55 * s, 3.5 * s, 6), trunkMat);
        trunk.position.y = 1.75 * s;
        tree.add(trunk);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3 * s, 7.5 * s, 7), foliageMat);
        cone.position.y = 6.5 * s;
        tree.add(cone);
        envPropsGroup.add(tree);
      }
    }

    // 3. Towering thin lamp-post God Pillars (ODM Grapple Anchors!)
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

  // 6. Mild Low-Lying Ground Mist / Valley Fog (enhances dramatic sense of height from the 22.4m wall)
  function createMistTexture(isWisp = false) {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    if (isWisp) {
      // Soft radial mist puff for low-lying volumetric wisps
      const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
      grad.addColorStop(0.0, 'rgba(246, 224, 198, 0.55)');
      grad.addColorStop(0.45, 'rgba(235, 206, 178, 0.26)');
      grad.addColorStop(0.78, 'rgba(220, 185, 155, 0.07)');
      grad.addColorStop(1.0, 'rgba(220, 185, 155, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    } else {
      // Seamless drifting cloud-bank pattern for horizontal ground mist strata
      let mSeed = 1337;
      const mRand = () => {
        mSeed = (mSeed * 1664525 + 1013904223) % 4294967296;
        return mSeed / 4294967296;
      };
      for (let i = 0; i < 42; i++) {
        const cx = mRand() * size;
        const cy = mRand() * size;
        const r = 68 + mRand() * 115;
        const alpha = 0.08 + mRand() * 0.14;
        // Tile across edges for seamless wrapping
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const grad = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.08, cx + ox, cy + oy, r);
            grad.addColorStop(0, `rgba(248, 225, 198, ${alpha.toFixed(3)})`);
            grad.addColorStop(0.55, `rgba(232, 198, 168, ${(alpha * 0.45).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(220, 182, 148, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = isWisp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = isWisp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    return tex;
  }

  const mistLayers = [];
  const layerConfigs = [
    { y: 1.4, opacity: 0.34, repeatX: 3.2, repeatY: 2.6, speedX: 0.012, speedY: -0.005, color: 0xebd0b5 },
    { y: 4.1, opacity: 0.24, repeatX: 2.4, repeatY: 2.0, speedX: -0.009, speedY: 0.006, color: 0xe4c2a2 },
    { y: 7.4, opacity: 0.13, repeatX: 1.8, repeatY: 1.5, speedX: 0.007, speedY: 0.004, color: 0xdcb492 },
  ];

  for (const cfg of layerConfigs) {
    const tex = createMistTexture(false);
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
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(380, 235), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(0, cfg.y, 122);
    plane.renderOrder = 2;
    group.add(plane);
    mistLayers.push({ tex, speedX: cfg.speedX, speedY: cfg.speedY });
  }

  // Soft volumetric low-altitude mist wisps drifting over the valley floor & wall base
  const wispTex = createMistTexture(true);
  const mistWisps = [];
  for (let i = 0; i < 24; i++) {
    const mat = new THREE.SpriteMaterial({
      map: wispTex,
      color: 0xe8c9ab,
      transparent: true,
      opacity: 0.14 + rand() * 0.1,
      depthWrite: false,
      fog: true,
    });
    const sprite = new THREE.Sprite(mat);
    const wx = (rand() - 0.5) * 210;
    const wz = 14 + rand() * 165;
    const wy = 2.6 + rand() * 4.8;
    const scaleX = 28 + rand() * 34;
    const scaleY = 9 + rand() * 9;
    sprite.position.set(wx, wy, wz);
    sprite.scale.set(scaleX, scaleY, 1);
    sprite.renderOrder = 3;
    group.add(sprite);
    mistWisps.push({
      sprite,
      baseY: wy,
      driftX: (rand() > 0.5 ? 1 : -1) * (1.2 + rand() * 1.8),
      phase: rand() * Math.PI * 2,
    });
  }

  // 7. "The Mist" — Mysterious Towering Fog Bank on the Horizon where Titans Emerge!
  function createMistWallTexture() {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    // Base dense mist gradient: thicker near valley floor, fading softly into the dusk sky
    const baseGrad = ctx.createLinearGradient(0, h, 0, 0);
    baseGrad.addColorStop(0.0, 'rgba(230, 198, 174, 0.92)');
    baseGrad.addColorStop(0.42, 'rgba(218, 186, 168, 0.72)');
    baseGrad.addColorStop(0.75, 'rgba(195, 168, 162, 0.28)');
    baseGrad.addColorStop(1.0, 'rgba(180, 158, 158, 0.0)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Billowing cloud puffs seamlessly tiled horizontally
    let s2 = 9001;
    const r2 = () => {
      s2 = (s2 * 1664525 + 1013904223) % 4294967296;
      return s2 / 4294967296;
    };
    for (let i = 0; i < 36; i++) {
      const cx = r2() * w;
      const cy = h * (0.28 + r2() * 0.65);
      const rad = 36 + r2() * 72;
      const alpha = 0.14 + r2() * 0.2;
      for (const ox of [-w, 0, w]) {
        const g = ctx.createRadialGradient(cx + ox, cy, rad * 0.1, cx + ox, cy, rad);
        g.addColorStop(0, `rgba(246, 224, 206, ${alpha.toFixed(3)})`);
        g.addColorStop(0.6, `rgba(218, 188, 172, ${(alpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, 'rgba(200, 174, 162, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  const mistWallCurtains = [];
  const curtainConfigs = [
    { z: 360, h: 95, opacity: 0.34, speedX: 0.011, color: 0xe6cbb6 },
    { z: 404, h: 120, opacity: 0.52, speedX: -0.008, color: 0xdcc0ae },
    { z: 448, h: 145, opacity: 0.72, speedX: 0.006, color: 0xd0b4a6 },
  ];

  for (const cfg of curtainConfigs) {
    const tex = createMistWallTexture();
    tex.repeat.set(4.5, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: cfg.color,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(920, cfg.h), mat);
    curtain.position.set(0, cfg.h * 0.46, cfg.z);
    curtain.renderOrder = 4;
    group.add(curtain);
    mistWallCurtains.push({ tex, speedX: cfg.speedX });
  }

  // Churning volumetric mist banks along the front edge of The Mist (z = 352..452)
  for (let i = 0; i < 20; i++) {
    const mat = new THREE.SpriteMaterial({
      map: wispTex,
      color: 0xe2c4b0,
      transparent: true,
      opacity: 0.24 + rand() * 0.16,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    const wx = (rand() - 0.5) * 520;
    const wz = 352 + rand() * 100;
    const wy = 18 + rand() * 38;
    const scaleX = 110 + rand() * 75;
    const scaleY = 48 + rand() * 36;
    sprite.position.set(wx, wy, wz);
    sprite.scale.set(scaleX, scaleY, 1);
    sprite.renderOrder = 5;
    group.add(sprite);
    mistWisps.push({
      sprite,
      baseY: wy,
      driftX: (rand() > 0.5 ? 1 : -1) * (1.5 + rand() * 2.2),
      phase: rand() * Math.PI * 2,
    });
  }

  // Distant mountain ridge silhouette looming behind The Mist
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x5c5856, roughness: 0.98 });
  for (let i = -7; i <= 7; i++) {
    const h = 76 + (Math.abs(i * 19) % 58);
    const r = 68 + (Math.abs(i * 11) % 38);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), ridgeMat);
    peak.position.set(i * 76 + (i % 2) * 18, h / 2 - 2, 520 + Math.abs(i) * 8);
    group.add(peak);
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
      // Drift low-lying ground mist strata, The Mist horizon curtains, and valley wisps
      for (const layer of mistLayers) {
        layer.tex.offset.x = (layer.tex.offset.x + layer.speedX * dt) % 1;
        layer.tex.offset.y = (layer.tex.offset.y + layer.speedY * dt) % 1;
      }
      for (const c of mistWallCurtains) {
        c.tex.offset.x = (c.tex.offset.x + c.speedX * dt) % 1;
      }
      for (const w of mistWisps) {
        w.phase += dt * 0.45;
        w.sprite.position.x += w.driftX * dt;
        w.sprite.position.y = w.baseY + Math.sin(w.phase) * 0.9;
        if (w.sprite.position.x > 135) w.sprite.position.x = -135;
        if (w.sprite.position.x < -135) w.sprite.position.x = 135;
      }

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
