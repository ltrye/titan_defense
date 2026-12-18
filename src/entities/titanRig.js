import * as THREE from 'three';

/**
 * Builds a procedural articulated Titan rig with hierarchical joints,
 * named anchor nodes for Weak Point attachment, and tagged hitbox meshes.
 */
export function createTitanRig(titanId, config) {
  const root = new THREE.Group();
  const s = config.height / 20.0; // baseline 20m = 1.0 unit scale
  const b = config.build;

  const skinMat = new THREE.MeshStandardMaterial({
    color: config.colors.skin,
    roughness: 0.78,
    metalness: 0.05,
    flatShading: true,
  });
  const muscleMat = new THREE.MeshStandardMaterial({
    color: config.colors.muscle,
    roughness: 0.72,
    metalness: 0.08,
    flatShading: true,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: config.colors.hair,
    roughness: 0.9,
    flatShading: true,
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

  const torsoH = 6.8 * s;
  const torsoW = 4.6 * s * b.torsoWidth;
  const torsoD = 2.9 * s * b.torsoDepth;

  const armTotal = 8.8 * s * b.armLength;
  const upperArmLen = armTotal * 0.48;
  const forearmLen = armTotal * 0.52;
  const armR = 0.82 * s * b.armThickness;

  // Hips (pelvis root)
  const hips = new THREE.Group();
  hips.position.y = hipY;
  root.add(hips);

  const pelvisMesh = tagMesh(
    new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.84, 1.8 * s, torsoD * 0.85), muscleMat),
    'torso'
  );
  hips.add(pelvisMesh);

  // Spine / Chest
  const spine = new THREE.Group();
  spine.position.y = 0.9 * s;
  hips.add(spine);

  const lowerTorso = tagMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(torsoW * 0.46, torsoW * 0.38, torsoH * 0.48, 8), muscleMat),
    'torso'
  );
  lowerTorso.position.y = torsoH * 0.24;
  spine.add(lowerTorso);

  const chestMesh = tagMesh(
    new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH * 0.58, torsoD), skinMat),
    'torso'
  );
  chestMesh.position.y = torsoH * 0.72;
  spine.add(chestMesh);

  // Rib/muscle armor plates for Wall Titan or silhouette detail
  const chestPlate = tagMesh(
    new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.85, torsoH * 0.34, torsoD * 1.12), muscleMat),
    'torso'
  );
  chestPlate.position.y = torsoH * 0.75;
  spine.add(chestPlate);

  const torsoAnchor = new THREE.Object3D();
  torsoAnchor.position.set(0, torsoH * 0.65, torsoD * 0.52);
  spine.add(torsoAnchor);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, torsoH + 0.35 * s, 0.2 * s);
  spine.add(headGroup);

  const headR = 1.55 * s * b.headScale;
  const cranium = tagMesh(
    new THREE.Mesh(new THREE.DodecahedronGeometry(headR, 1), skinMat),
    'head'
  );
  cranium.position.y = headR * 0.95;
  cranium.scale.set(0.92, 1.12, 1.0);
  headGroup.add(cranium);

  const jaw = tagMesh(
    new THREE.Mesh(new THREE.BoxGeometry(headR * 1.15, headR * 0.75, headR * 1.05), muscleMat),
    'head'
  );
  jaw.position.set(0, headR * 0.3, headR * 0.28);
  headGroup.add(jaw);

  // Hair cap
  const hair = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.04, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, headR * 1.12, -headR * 0.08);
  headGroup.add(hair);

  // Glowing eyes (facing -Z in local rig space? Wait: Titans face -Z when walking from +Z to z=0,
  // OR we rotate root.rotation.y = Math.PI so local +Z is forward! Let's make local +Z = forward!)
  [-0.42, 0.42].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(headR * 0.3, headR * 0.16, headR * 0.2), eyeMat);
    eye.position.set(ex * headR, headR * 1.02, headR * 0.88);
    headGroup.add(eye);
  });

  const headAnchor = new THREE.Object3D();
  headAnchor.position.set(0, headR * 0.95, 0);
  headGroup.add(headAnchor);

  // Helper to build an arm chain
  function buildArm(side) {
    const dir = side === 'left' ? 1 : -1; // local +Z is forward, so +X is left
    const shoulderName = side === 'left' ? 'leftShoulder' : 'rightShoulder';
    const handName = side === 'left' ? 'leftHand' : 'rightHand';

    const shoulder = new THREE.Group();
    shoulder.position.set(dir * (torsoW * 0.56 + armR * 0.45), torsoH * 0.9, 0);
    spine.add(shoulder);

    const deltoid = tagMesh(
      new THREE.Mesh(new THREE.DodecahedronGeometry(armR * 1.48, 0), muscleMat),
      shoulderName
    );
    shoulder.add(deltoid);

    const shoulderAnchor = new THREE.Object3D();
    shoulderAnchor.position.set(dir * armR * 0.4, armR * 0.35, 0);
    shoulder.add(shoulderAnchor);

    const upperArm = tagMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(armR * 1.02, armR * 0.86, upperArmLen, 7), skinMat),
      shoulderName
    );
    upperArm.position.y = -upperArmLen * 0.5;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -upperArmLen;
    shoulder.add(elbow);

    const forearm = tagMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(armR * 0.88, armR * 0.72, forearmLen, 7), skinMat),
      handName
    );
    forearm.position.y = -forearmLen * 0.5;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.y = -forearmLen;
    elbow.add(hand);

    const fist = tagMesh(
      new THREE.Mesh(new THREE.BoxGeometry(armR * 1.7, armR * 2.1, armR * 1.6), muscleMat),
      handName
    );
    fist.position.y = -armR * 0.75;
    hand.add(fist);

    const handAnchor = new THREE.Object3D();
    handAnchor.position.set(0, -armR * 0.7, 0);
    hand.add(handAnchor);

    return { shoulder, elbow, hand, shoulderAnchor, handAnchor };
  }

  const leftArm = buildArm('left');
  const rightArm = buildArm('right');

  // Optional boulder held in right hand for Rock Titan
  let heldBoulder = null;
  if (config.id === 'rock') {
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0x625a52,
      roughness: 0.94,
      flatShading: true,
    });
    heldBoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), boulderMat);
    heldBoulder.position.set(0, -1.6 * s, 0.8 * s);
    heldBoulder.castShadow = true;
    heldBoulder.visible = false;
    rightArm.hand.add(heldBoulder);
  }

  // Helper to build a leg chain
  function buildLeg(side) {
    const dir = side === 'left' ? 1 : -1;
    const kneeName = side === 'left' ? 'leftKnee' : 'rightKnee';
    const footName = side === 'left' ? 'leftFoot' : 'rightFoot';
    const legR = 1.05 * s * (0.5 + b.torsoWidth * 0.5);

    const hip = new THREE.Group();
    hip.position.set(dir * torsoW * 0.28, -0.4 * s, 0);
    hips.add(hip);

    const thigh = tagMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(legR * 1.08, legR * 0.88, thighLen, 7), skinMat),
      kneeName
    );
    thigh.position.y = -thighLen * 0.5;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -thighLen;
    hip.add(knee);

    const kneeCap = tagMesh(
      new THREE.Mesh(new THREE.DodecahedronGeometry(legR * 0.98, 0), muscleMat),
      kneeName
    );
    knee.add(kneeCap);

    const kneeAnchor = new THREE.Object3D();
    kneeAnchor.position.set(0, 0, legR * 0.72);
    knee.add(kneeAnchor);

    const shin = tagMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(legR * 0.86, legR * 0.7, shinLen, 7), skinMat),
      footName
    );
    shin.position.y = -shinLen * 0.5;
    knee.add(shin);

    const foot = new THREE.Group();
    foot.position.y = -shinLen;
    knee.add(foot);

    const footMesh = tagMesh(
      new THREE.Mesh(new THREE.BoxGeometry(legR * 1.75, legR * 0.95, legR * 2.8), muscleMat),
      footName
    );
    footMesh.position.set(0, legR * 0.35, legR * 0.55);
    foot.add(footMesh);

    const footAnchor = new THREE.Object3D();
    footAnchor.position.set(0, legR * 0.5, legR * 1.1);
    foot.add(footAnchor);

    return { hip, knee, foot, kneeAnchor, footAnchor };
  }

  const leftLeg = buildLeg('left');
  const rightLeg = buildLeg('right');

  // Weak Point Visual + Generous Hitbox (attached dynamically to active anchor)
  const wpGroup = new THREE.Group();
  wpGroup.visible = false;

  const wpCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffeb55,
  });
  const wpCore = new THREE.Mesh(new THREE.OctahedronGeometry(config.weakPointRadius * 0.65, 1), wpCoreMat);
  wpGroup.add(wpCore);

  const wpHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff2e1f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const wpHalo = new THREE.Mesh(new THREE.SphereGeometry(config.weakPointRadius * 1.1, 14, 10), wpHaloMat);
  wpGroup.add(wpHalo);

  const wpRingMat = new THREE.MeshBasicMaterial({
    color: 0xfff07c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const wpRing = new THREE.Mesh(
    new THREE.RingGeometry(config.weakPointRadius * 1.12, config.weakPointRadius * 1.38, 24),
    wpRingMat
  );
  wpGroup.add(wpRing);

  // Slightly generous invisible hitbox sphere for responsive weak-point sniping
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

  function updateHealthBar(ratio, isStaggered, name) {
    hpCtx.clearRect(0, 0, 256, 48);
    // Title
    hpCtx.font = 'bold 16px sans-serif';
    hpCtx.textAlign = 'center';
    hpCtx.fillStyle = isStaggered ? '#ffd447' : '#f4eee6';
    hpCtx.fillText(isStaggered ? `${name.toUpperCase()} [STAGGERED]` : name.toUpperCase(), 128, 17);
    // Track
    hpCtx.fillStyle = 'rgba(15, 12, 10, 0.8)';
    hpCtx.fillRect(14, 24, 228, 16);
    // Fill
    hpCtx.fillStyle = isStaggered ? '#ffbe2e' : '#e03c2f';
    hpCtx.fillRect(17, 27, Math.max(0, Math.round(222 * ratio)), 10);
    hpTex.needsUpdate = true;
  }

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
    weakPoint: {
      group: wpGroup,
      core: wpCore,
      halo: wpHalo,
      ring: wpRing,
      hitbox: wpHitbox,
    },
    heldBoulder,
    hpSprite,
    updateHealthBar,
    setHitFlash(intensity) {
      skinMat.emissive.setHex(0xffffff);
      skinMat.emissiveIntensity = intensity * 0.45;
      muscleMat.emissive.setHex(0xff5533);
      muscleMat.emissiveIntensity = intensity * 0.35;
    },
  };
}
