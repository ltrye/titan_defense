import * as THREE from 'three';
import { getTitanMaterialSet, getIronArmorMaterial } from '../engine/textures.js';

/**
 * Builds a high-detail procedural anatomical Titan rig with PBR textures,
 * sculpted muscle groups, multi-fingered hands, jaw/teeth, named weak-point anchors,
 * and tagged raycast hitboxes.
 */
export function createTitanRig(titanId, config) {
  const root = new THREE.Group();
  const s = config.height / 20.0; // baseline 20m = 1.0 unit scale
  const b = config.build;
  const isIronWall = config.id === 'iron_wall';

  // Clone PBR materials per instance so hit-flash emissive doesn't affect other titans
  const baseMats = getTitanMaterialSet(config.id);
  const skinMat = baseMats.skinMat.clone();
  const muscleMat = baseMats.muscleMat.clone();
  const ironMat = isIronWall ? getIronArmorMaterial().clone() : null;

  const hairMat = new THREE.MeshStandardMaterial({
    color: config.colors.hair,
    roughness: 0.92,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0x260908,
    roughness: 0.9,
  });
  const teethMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc8,
    roughness: 0.45,
  });
  const eyeMat = new THREE.MeshBasicMaterial({
    color: config.colors.eyes,
  });

  const hitMeshes = [];
  const tagMesh = (mesh, partName) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { titanId, partName, isWeakPoint: false };
    hitMeshes.push(mesh);
    return mesh;
  };

  // Proportions in meters
  const legLen = 9.4 * s * b.legLength;
  const thighLen = legLen * 0.52;
  const shinLen = legLen * 0.48;
  const hipY = legLen;

  const torsoH = 6.9 * s;
  const torsoW = 4.4 * s * b.torsoWidth;
  const torsoD = 2.75 * s * b.torsoDepth;

  const armTotal = 8.9 * s * b.armLength;
  const upperArmLen = armTotal * 0.48;
  const forearmLen = armTotal * 0.52;
  const armR = 0.78 * s * b.armThickness;

  // ── Hips / Pelvis ──
  const hips = new THREE.Group();
  hips.position.y = hipY;
  root.add(hips);

  const pelvisMesh = tagMesh(
    new THREE.Mesh(new THREE.SphereGeometry(torsoW * 0.44, 14, 10), skinMat),
    'torso'
  );
  pelvisMesh.scale.set(1.0, 0.52, (torsoD / torsoW) * 0.98);
  hips.add(pelvisMesh);

  // ── Spine / Sculpted Torso ──
  const spine = new THREE.Group();
  spine.position.y = 0.75 * s;
  hips.add(spine);

  // Tapered waist / abdomen
  const abdomen = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(torsoW * 0.42, torsoW * 0.34, torsoH * 0.48, 14), skinMat),
    'torso'
  );
  abdomen.scale.set(1.0, 1.0, 0.68);
  abdomen.position.y = torsoH * 0.24;
  spine.add(abdomen);

  // Sculpted abdominal muscle pads
  for (let row = 0; row < 3; row++) {
    [-0.14, 0.14].forEach((ax) => {
      const abPad = new THREE.Mesh(new THREE.SphereGeometry(0.42 * s * b.torsoWidth, 8, 6), muscleMat);
      abPad.scale.set(1.05, 0.72, 0.52);
      abPad.position.set(ax * torsoW, torsoH * (0.14 + row * 0.13), torsoD * 0.38);
      spine.add(abPad);
    });
  }

  // Broad anatomical ribcage
  const ribcage = tagMesh(
    new THREE.Mesh(new THREE.SphereGeometry(torsoW * 0.54, 16, 12), skinMat),
    'torso'
  );
  ribcage.scale.set(1.02, (torsoH * 0.6) / (torsoW * 0.96), (torsoD * 0.56) / (torsoW * 0.54));
  ribcage.position.set(0, torsoH * 0.68, 0.08 * s);
  spine.add(ribcage);

  // Sculpted pectorals
  [-0.23, 0.23].forEach((px) => {
    const pec = tagMesh(
      new THREE.Mesh(new THREE.SphereGeometry(torsoW * 0.24, 12, 8), muscleMat),
      'torso'
    );
    pec.scale.set(1.18, 0.85, 0.56);
    pec.position.set(px * torsoW, torsoH * 0.76, torsoD * 0.45);
    spine.add(pec);
  });

  // Trapezius & neck column
  const traps = tagMesh(
    new THREE.Mesh(new THREE.ConeGeometry(torsoW * 0.42, torsoH * 0.28, 12), muscleMat),
    'torso'
  );
  traps.scale.set(1.0, 1.0, 0.65);
  traps.position.set(0, torsoH * 0.98, -0.05 * s);
  spine.add(traps);

  const neck = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(0.75 * s * b.headScale, 1.05 * s * b.headScale, 1.3 * s, 10), skinMat),
    'head'
  );
  neck.position.set(0, torsoH + 0.22 * s, 0.08 * s);
  spine.add(neck);

  // Extra rocky shoulder/back ridges for Rock Titan
  if (config.id === 'rock') {
    for (let i = -2; i <= 2; i++) {
      const ridge = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * s, 0), muscleMat);
      ridge.position.set(i * 0.85 * s, torsoH * 0.84 - Math.abs(i) * 0.25 * s, -torsoD * 0.48);
      ridge.scale.set(1.1, 1.35, 0.85);
      spine.add(ridge);
    }
  }

  const torsoAnchor = new THREE.Object3D();
  torsoAnchor.position.set(0, torsoH * 0.66, torsoD * 0.58);
  spine.add(torsoAnchor);

  // ── Sculpted Head (cranium, brow, jaw, teeth, sunken glowing eyes) ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, torsoH + 0.65 * s, 0.16 * s);
  spine.add(headGroup);

  const headR = 1.48 * s * b.headScale;
  const cranium = tagMesh(
    new THREE.Mesh(new THREE.SphereGeometry(headR, 16, 14), skinMat),
    'head'
  );
  cranium.scale.set(0.86, 1.08, 0.98);
  cranium.position.y = headR * 0.96;
  headGroup.add(cranium);

  // Brow ridge
  const brow = new THREE.Mesh(new THREE.CapsuleGeometry(headR * 0.18, headR * 0.78, 6, 8), muscleMat);
  brow.rotation.z = Math.PI / 2;
  brow.position.set(0, headR * 1.18, headR * 0.78);
  headGroup.add(brow);

  // Cheekbones
  [-0.52, 0.52].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.28, 8, 6), skinMat);
    cheek.position.set(cx * headR, headR * 0.78, headR * 0.68);
    headGroup.add(cheek);
  });

  // Lower jaw & roaring mouth cavity
  const jaw = tagMesh(
    new THREE.Mesh(new THREE.CapsuleGeometry(headR * 0.42, headR * 0.44, 6, 10), skinMat),
    'head'
  );
  jaw.rotation.z = Math.PI / 2;
  jaw.position.set(0, headR * 0.26, headR * 0.34);
  headGroup.add(jaw);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(headR * 0.86, headR * 0.36, headR * 0.4), mouthMat);
  mouth.position.set(0, headR * 0.52, headR * 0.76);
  headGroup.add(mouth);

  // Upper & lower teeth rows
  for (let i = -2; i <= 2; i++) {
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(headR * 0.13, headR * 0.12, headR * 0.1), teethMat);
    tTop.position.set(i * headR * 0.16, headR * 0.63, headR * 0.92);
    headGroup.add(tTop);

    const tBot = new THREE.Mesh(new THREE.BoxGeometry(headR * 0.13, headR * 0.11, headR * 0.1), teethMat);
    tBot.position.set(i * headR * 0.16, headR * 0.41, headR * 0.9);
    headGroup.add(tBot);
  }

  // Sunken glowing eyes
  [-0.36, 0.36].forEach((ex) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.19, 8, 6), mouthMat);
    socket.position.set(ex * headR, headR * 1.02, headR * 0.8);
    headGroup.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.1, 8, 6), eyeMat);
    eye.position.set(ex * headR, headR * 1.02, headR * 0.94);
    headGroup.add(eye);
  });

  // Layered hair mane (Attack & Rock Titans; Wall & Iron Wall are flayed colossi)
  if (config.id !== 'wall' && config.id !== 'iron_wall') {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(headR * 1.03, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCap.scale.set(0.9, 1.06, 1.02);
    hairCap.position.set(0, headR * 1.06, -headR * 0.06);
    headGroup.add(hairCap);

    // Trailing locks down the back of the head
    for (let i = -2; i <= 2; i++) {
      const lock = new THREE.Mesh(new THREE.ConeGeometry(headR * 0.28, headR * 1.25, 6), hairMat);
      lock.position.set(i * headR * 0.28, headR * 0.55, -headR * 0.72);
      lock.rotation.x = 0.22;
      headGroup.add(lock);
    }
  }

  const headAnchor = new THREE.Object3D();
  headAnchor.position.set(0, headR * 0.98, 0);
  headGroup.add(headAnchor);

  // ── Sculpted Arms & Multi-Fingered Hands ──
  function buildArm(side) {
    const dir = side === 'left' ? 1 : -1;
    const shoulderName = side === 'left' ? 'leftShoulder' : 'rightShoulder';
    const handName = side === 'left' ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(dir * (torsoW * 0.56 + armR * 0.4), torsoH * 0.88, 0);
    spine.add(shoulder);

    // Sculpted deltoid cap
    const deltoid = tagMesh(
      new THREE.Mesh(new THREE.SphereGeometry(armR * 1.38, 12, 10), muscleMat),
      shoulderName
    );
    deltoid.scale.set(1.05, 1.18, 0.95);
    shoulder.add(deltoid);

    const shoulderAnchor = new THREE.Object3D();
    shoulderAnchor.position.set(dir * armR * 0.5, armR * 0.35, 0);
    shoulder.add(shoulderAnchor);

    // Bicep/tricep capsule
    const upperArm = tagMesh(
      new THREE.Mesh(new THREE.CapsuleGeometry(armR * 0.86, upperArmLen * 0.74, 8, 12), skinMat),
      shoulderName
    );
    upperArm.position.y = -upperArmLen * 0.52;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -upperArmLen;
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(armR * 0.78, 10, 8), skinMat);
    elbow.add(elbowJoint);

    // Tapered forearm
    const forearm = tagMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(armR * 0.84, armR * 0.58, forearmLen, 12), skinMat),
      handName
    );
    forearm.position.y = -forearmLen * 0.5;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.y = -forearmLen;
    elbow.add(hand);

    // Palm
    const palm = tagMesh(
      new THREE.Mesh(new THREE.BoxGeometry(armR * 1.35, armR * 1.45, armR * 0.78), muscleMat),
      handName
    );
    palm.position.y = -armR * 0.65;
    hand.add(palm);

    // 4 fingers + thumb
    for (let f = 0; f < 4; f++) {
      const fx = (-0.48 + f * 0.32) * armR;
      const finger = new THREE.Mesh(
        new THREE.CapsuleGeometry(armR * 0.16, armR * 0.85, 4, 6),
        skinMat
      );
      finger.position.set(fx, -armR * 1.65, armR * 0.14);
      finger.rotation.x = 0.22;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(armR * 0.19, armR * 0.65, 4, 6),
      skinMat
    );
    thumb.position.set(-dir * armR * 0.72, -armR * 0.85, armR * 0.36);
    thumb.rotation.z = dir * 0.65;
    hand.add(thumb);

    const handAnchor = new THREE.Object3D();
    handAnchor.position.set(0, -armR * 0.85, 0);
    hand.add(handAnchor);

    return { shoulder, elbow, hand, shoulderAnchor, handAnchor };
  }

  const leftArm = buildArm('left');
  const rightArm = buildArm('right');

  // Optional boulder held in right hand for Rock Titan
  let heldBoulder = null;
  if (config.id === 'rock') {
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0x5d554d,
      roughness: 0.94,
      flatShading: true,
    });
    heldBoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(2.9, 1), boulderMat);
    heldBoulder.position.set(0, -1.7 * s, 0.9 * s);
    heldBoulder.castShadow = true;
    heldBoulder.visible = false;
    rightArm.hand.add(heldBoulder);
  }

  // ── Sculpted Legs (mutated forged iron armor on Iron Wall boss!) ──
  const damagedKneeNodes = [];
  const damagedKneeHitboxes = [];

  function buildLeg(side) {
    const dir = side === 'left' ? 1 : -1;
    const kneeName = side === 'left' ? 'leftKnee' : 'rightKnee';
    const footName = side === 'left' ? 'leftFoot' : 'rightFoot';
    const legR = 1.02 * s * (0.5 + b.torsoWidth * 0.5);

    const legMainMat = isIronWall ? ironMat : skinMat;
    const legPlateMat = isIronWall ? ironMat : muscleMat;

    const hip = new THREE.Group();
    hip.position.set(dir * torsoW * 0.27, -0.35 * s, 0);
    hips.add(hip);

    const thigh = tagMesh(
      new THREE.Mesh(
        new THREE.CylinderGeometry(legR * (isIronWall ? 1.18 : 1.08), legR * (isIronWall ? 0.96 : 0.8), thighLen, 12),
        legMainMat
      ),
      kneeName
    );
    thigh.position.y = -thighLen * 0.5;
    hip.add(thigh);

    // Extra mutated iron thigh armor band on Iron Wall
    if (isIronWall) {
      const thighGuard = new THREE.Mesh(
        new THREE.BoxGeometry(legR * 2.25, thighLen * 0.65, legR * 2.15),
        ironMat
      );
      thighGuard.position.set(0, -thighLen * 0.45, legR * 0.15);
      thighGuard.castShadow = true;
      hip.add(thighGuard);
    }

    const knee = new THREE.Group();
    knee.position.y = -thighLen;
    hip.add(knee);

    const kneeCap = tagMesh(
      new THREE.Mesh(
        isIronWall
          ? new THREE.DodecahedronGeometry(legR * 1.15, 0)
          : new THREE.SphereGeometry(legR * 0.84, 10, 8),
        legPlateMat
      ),
      kneeName
    );
    kneeCap.scale.set(0.98, 1.08, 1.12);
    knee.add(kneeCap);

    const kneeAnchor = new THREE.Object3D();
    kneeAnchor.position.set(0, 0, legR * 0.88);
    knee.add(kneeAnchor);

    // Iron Wall: Exposed Damaged Knee Core & Generous Hitbox (revealed when boss falls after 2 weak-point breaks!)
    if (isIronWall) {
      const dmgGroup = new THREE.Group();
      dmgGroup.position.set(0, 0, legR * 1.05);
      dmgGroup.visible = false;

      const dmgCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(legR * 0.95, 1),
        new THREE.MeshBasicMaterial({ color: 0xffd24c })
      );
      dmgGroup.add(dmgCore);

      const dmgGlow = new THREE.Mesh(
        new THREE.SphereGeometry(legR * 1.45, 14, 10),
        new THREE.MeshBasicMaterial({
          color: 0xff3d14,
          transparent: true,
          opacity: 0.58,
          depthWrite: false,
        })
      );
      dmgGroup.add(dmgGlow);

      const dmgRing = new THREE.Mesh(
        new THREE.RingGeometry(legR * 1.5, legR * 1.85, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffe466,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
        })
      );
      dmgGroup.add(dmgRing);

      const dmgHitbox = new THREE.Mesh(
        new THREE.SphereGeometry(legR * 2.15, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      dmgHitbox.userData = { titanId, partName: kneeName, isWeakPoint: false, isDamagedKnee: true };
      dmgGroup.add(dmgHitbox);

      knee.add(dmgGroup);
      damagedKneeNodes.push({ group: dmgGroup, core: dmgCore, ring: dmgRing });
      damagedKneeHitboxes.push(dmgHitbox);
    }

    // Muscular upper calf / heavy forged iron greave
    const calf = tagMesh(
      new THREE.Mesh(
        new THREE.CylinderGeometry(legR * (isIronWall ? 1.04 : 0.86), legR * (isIronWall ? 0.92 : 0.58), shinLen, 12),
        legMainMat
      ),
      footName
    );
    calf.position.y = -shinLen * 0.5;
    knee.add(calf);

    if (isIronWall) {
      // Heavy riveted iron shin plate
      const greave = new THREE.Mesh(
        new THREE.BoxGeometry(legR * 2.1, shinLen * 0.82, legR * 2.15),
        ironMat
      );
      greave.position.set(0, -shinLen * 0.52, legR * 0.16);
      greave.castShadow = true;
      knee.add(greave);
    } else {
      const calfMuscle = new THREE.Mesh(new THREE.SphereGeometry(legR * 0.68, 10, 8), muscleMat);
      calfMuscle.scale.set(0.88, 1.45, 0.9);
      calfMuscle.position.set(0, -shinLen * 0.34, -legR * 0.28);
      knee.add(calfMuscle);
    }

    const foot = new THREE.Group();
    foot.position.y = -shinLen;
    knee.add(foot);

    const footArch = tagMesh(
      new THREE.Mesh(
        isIronWall
          ? new THREE.BoxGeometry(legR * 2.5, legR * 1.35, legR * 3.4)
          : new THREE.CapsuleGeometry(legR * 0.62, legR * 1.45, 6, 10),
        legPlateMat
      ),
      footName
    );
    if (!isIronWall) {
      footArch.rotation.x = Math.PI / 2;
      footArch.scale.set(1.15, 1.0, 0.68);
    }
    footArch.position.set(0, legR * (isIronWall ? 0.65 : 0.38), legR * 0.55);
    foot.add(footArch);

    const footAnchor = new THREE.Object3D();
    footAnchor.position.set(0, legR * 0.5, legR * 1.15);
    foot.add(footAnchor);

    return { hip, knee, foot, kneeAnchor, footAnchor };
  }

  const leftLeg = buildLeg('left');
  const rightLeg = buildLeg('right');

  // ── Weak Point Core + Halo + Ring + Generous Hitbox ──
  const wpGroup = new THREE.Group();
  wpGroup.visible = false;

  const wpCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd24c,
  });
  const wpCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(config.weakPointRadius * 0.64, 1),
    wpCoreMat
  );
  wpGroup.add(wpCore);

  const wpHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff3b1f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const wpHalo = new THREE.Mesh(
    new THREE.SphereGeometry(config.weakPointRadius * 1.08, 16, 12),
    wpHaloMat
  );
  wpGroup.add(wpHalo);

  const wpRingMat = new THREE.MeshBasicMaterial({
    color: 0xfff07c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });
  const wpRing = new THREE.Mesh(
    new THREE.RingGeometry(config.weakPointRadius * 1.12, config.weakPointRadius * 1.38, 28),
    wpRingMat
  );
  wpGroup.add(wpRing);

  const wpHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(config.weakPointRadius * 1.35, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  wpHitbox.userData = { titanId, partName: 'weakPoint', isWeakPoint: true };
  wpGroup.add(wpHitbox);

  // Floating Health Bar above Titan head
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 256;
  hpCanvas.height = 48;
  const hpCtx = hpCanvas.getContext('2d');
  const hpTex = new THREE.CanvasTexture(hpCanvas);
  const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, depthTest: false }));
  hpSprite.position.set(0, config.height + 3.2, 0);
  hpSprite.scale.set(9.5 * Math.sqrt(s), 1.8 * Math.sqrt(s), 1);
  hpSprite.renderOrder = 10;
  root.add(hpSprite);

  function updateHealthBar(ratio, isStaggered, name, ghostRatio = ratio) {
    hpCtx.clearRect(0, 0, 256, 48);
    hpCtx.font = 'bold 17px sans-serif';
    hpCtx.textAlign = 'center';
    hpCtx.fillStyle = isStaggered ? '#ffd447' : '#f4eee6';
    hpCtx.fillText(isStaggered ? `${name.toUpperCase()} [STAGGERED]` : name.toUpperCase(), 128, 17);
    hpCtx.fillStyle = 'rgba(15, 12, 10, 0.86)';
    hpCtx.fillRect(14, 24, 228, 17);
    // Delayed trailing chunk bar (shows big chunks of damage melting off)
    const ghostW = Math.max(0, Math.round(222 * Math.max(ratio, ghostRatio)));
    hpCtx.fillStyle = '#fff0b3';
    hpCtx.fillRect(17, 27, ghostW, 11);
    // Actual health bar
    hpCtx.fillStyle = isStaggered ? '#ffbe2e' : '#e03c2f';
    hpCtx.fillRect(17, 27, Math.max(0, Math.round(222 * ratio)), 11);
    hpTex.needsUpdate = true;
  }

  const colorGold = new THREE.Color(0xffd24c);
  const colorHot = new THREE.Color(0xffffff);
  const colorHaloBase = new THREE.Color(0xff3b1f);
  const colorHaloHot = new THREE.Color(0xff9922);

  return {
    root,
    hipBaseY: hipY,
    joints: {
      hips,
      spine,
      head: headGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
    },
    anchors: {
      head: headAnchor,
      torso: torsoAnchor,
      leftShoulder: leftArm.shoulderAnchor,
      rightShoulder: rightArm.shoulderAnchor,
      leftHand: leftArm.handAnchor,
      rightHand: rightArm.handAnchor,
      leftKnee: leftLeg.kneeAnchor,
      rightKnee: rightLeg.kneeAnchor,
      leftFoot: leftLeg.footAnchor,
      rightFoot: rightLeg.footAnchor,
    },
    hitMeshes,
    damagedKnees: {
      hitboxes: damagedKneeHitboxes,
      setExposed(exposed) {
        for (const node of damagedKneeNodes) {
          node.group.visible = exposed;
        }
      },
      animate(dt, cameraPos) {
        const pulse = 1 + Math.sin(performance.now() * 0.018) * 0.16;
        for (const node of damagedKneeNodes) {
          if (!node.group.visible) continue;
          node.core.scale.setScalar(pulse);
          node.core.rotation.y += dt * 5;
          node.ring.lookAt(cameraPos);
          node.ring.rotation.z += dt * 3.5;
        }
      },
    },
    weakPoint: {
      group: wpGroup,
      core: wpCore,
      halo: wpHalo,
      ring: wpRing,
      hitbox: wpHitbox,
      setHeat(scale, heat01) {
        wpGroup.scale.setScalar(scale);
        wpCoreMat.color.copy(colorGold).lerp(colorHot, heat01);
        wpHaloMat.color.copy(colorHaloBase).lerp(colorHaloHot, heat01);
        wpHaloMat.opacity = 0.44 + heat01 * 0.34;
      },
    },
    heldBoulder,
    hpSprite,
    updateHealthBar,
    setHitFlash(intensity) {
      skinMat.emissive.setHex(0xffffff);
      skinMat.emissiveIntensity = intensity * 0.35;
      muscleMat.emissive.setHex(0xff5533);
      muscleMat.emissiveIntensity = intensity * 0.28;
      if (ironMat) {
        ironMat.emissive.setHex(0x88aaff);
        ironMat.emissiveIntensity = intensity * 0.2;
      }
    },
  };
}
