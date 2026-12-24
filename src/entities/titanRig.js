import * as THREE from 'three';
import { getTitanMaterialSet, getIronArmorMaterial } from '../engine/textures.js';
import { cloneTitanModel, cloneBoulderModel } from '../engine/modelLoader.js';
import { resolveHumanoidBones, createModelSpaceBoneController } from './bonePoseHelper.js';

let _titanContactShadowMat = null;
function getTitanContactShadowMat() {
  if (_titanContactShadowMat) return _titanContactShadowMat;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(18, 24, 18, 0.56)');
  g.addColorStop(0.55, 'rgba(22, 28, 22, 0.28)');
  g.addColorStop(1, 'rgba(22, 28, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  _titanContactShadowMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  return _titanContactShadowMat;
}

function createSkinnedTitanRig(titanId, config) {
  const asset = cloneTitanModel(config.id);
  if (!asset) return null;

  const root = new THREE.Group();
  const s = config.height / 20.0;
  const isIronWall = config.id === 'iron_wall';
  const isColossal = config.id === 'wall' || isIronWall;
  const { model, materials, rawHeight, minY } = asset;

  const ironMat = isIronWall ? getIronArmorMaterial() : null;

  // Lightweight grounded contact shadow disc beneath colossal Titan feet
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(config.height * 0.58, config.height * 0.58),
    getTitanContactShadowMat()
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.12;
  root.add(shadowDisc);

  // Scale model to exact Titan height and align feet flush on y = 0 using actual skeleton bones
  const baseScale = config.height / rawHeight;
  const widthMult = isIronWall ? 1.12 : 1.0;
  const depthMult = isIronWall ? 1.08 : 1.0;

  const modelHolder = new THREE.Group();
  model.scale.set(baseScale * widthMult, baseScale, baseScale * depthMult);
  model.position.y = -minY * baseScale;
  modelHolder.add(model);
  root.add(modelHolder);

  // Resolve canonical humanoid skeleton bones (works across Mixamo & Blender rigs)
  const bones = resolveHumanoidBones(model);

  // Measure actual world Y of feet & head in bind pose to guarantee zero ground clipping!
  root.updateMatrixWorld(true);
  if (bones.leftFoot || bones.rightFoot) {
    const lf = new THREE.Vector3();
    const rf = new THREE.Vector3();
    const footYs = [];
    if (bones.leftFoot) {
      bones.leftFoot.getWorldPosition(lf);
      footYs.push(lf.y);
    }
    if (bones.rightFoot) {
      bones.rightFoot.getWorldPosition(rf);
      footYs.push(rf.y);
    }
    const minFootY = Math.min(...footYs);
    if (bones.head) {
      const hp = new THREE.Vector3();
      bones.head.getWorldPosition(hp);
      const boneSpanY = hp.y - minFootY;
      // If local geometry boundingBox disagreed with actual skeleton height, rescale accurately
      if (boneSpanY > 0.5 && (boneSpanY < config.height * 0.65 || boneSpanY > config.height * 1.15)) {
        const fixMult = (config.height * 0.88) / boneSpanY;
        model.scale.multiplyScalar(fixMult);
        root.updateMatrixWorld(true);
        footYs.length = 0;
        if (bones.leftFoot) {
          bones.leftFoot.getWorldPosition(lf);
          footYs.push(lf.y);
        }
        if (bones.rightFoot) {
          bones.rightFoot.getWorldPosition(rf);
          footYs.push(rf.y);
        }
      }
    }
    const finalFootY = Math.min(...footYs);
    // Foot ankle bone sits ~3.5% of Titan height above the sole of the foot
    const soleTargetY = config.height * 0.035;
    model.position.y += soleTargetY - finalFootY;
    root.updateMatrixWorld(true);
  }

  const boneCtrl = createModelSpaceBoneController(root, bones);

  // Measure actual world scale of skeleton bones for accurately sized attachments/hitboxes
  root.updateMatrixWorld(true);
  const refBone = bones.spine || bones.hips || model;
  const boneWorldScale = new THREE.Vector3();
  refBone.getWorldScale(boneWorldScale);
  const invS = 1 / (boneWorldScale.y || 1);

  const hitMeshes = [];
  const invisHitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });

  function attachPart(boneKey, partName, radiusMeters, offsetMeters = [0, 0, 0]) {
    const parent = bones[boneKey] || model;
    const parentScale = new THREE.Vector3();
    parent.getWorldScale(parentScale);
    const localInv = 1 / (parentScale.y || boneWorldScale.y || 1);

    const anchor = new THREE.Object3D();
    anchor.position.set(offsetMeters[0] * localInv, offsetMeters[1] * localInv, offsetMeters[2] * localInv);
    parent.add(anchor);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(radiusMeters * localInv, 8, 6),
      invisHitMat
    );
    hitSphere.userData = { titanId, partName, isWeakPoint: false };
    anchor.add(hitSphere);
    hitMeshes.push(hitSphere);
    return anchor;
  }

  const anchors = {
    head: attachPart('head', 'head', 2.4 * s, [0, 0.5 * s, 0.3 * s]),
    torso: attachPart('spine', 'torso', 3.8 * s, [0, 0.5 * s, 0]),
    hips: attachPart('hips', 'hips', 3.4 * s, [0, 0, 0.3 * s]),
    leftShoulder: attachPart('leftShoulder', 'leftShoulder', 2.2 * s, [0, 0, 0]),
    rightShoulder: attachPart('rightShoulder', 'rightShoulder', 2.2 * s, [0, 0, 0]),
    leftHand: attachPart('leftHand', 'leftHand', 2.0 * s, [0, 0, 0]),
    rightHand: attachPart('rightHand', 'rightHand', 2.0 * s, [0, 0, 0]),
    leftKnee: attachPart('leftLeg', 'leftKnee', 2.3 * s, [0, 0, 0.4 * s]),
    rightKnee: attachPart('rightLeg', 'rightKnee', 2.3 * s, [0, 0, 0.4 * s]),
    leftFoot: attachPart('leftFoot', 'leftFoot', 2.2 * s, [0, 0, 0]),
    rightFoot: attachPart('rightFoot', 'rightFoot', 2.2 * s, [0, 0, 0]),
  };

  // Extra upper-chest & thigh hitboxes for generous, accurate hit detection
  attachPart('chest', 'torso', 3.6 * s, [0, 0.3 * s, 0]);
  attachPart('leftUpLeg', 'leftLeg', 2.2 * s, [0, 0, 0]);
  attachPart('rightUpLeg', 'rightLeg', 2.2 * s, [0, 0, 0]);

  // Rock Titan held boulder in right hand (shown during windup)
  let heldBoulder = null;
  if (config.id === 'rock') {
    const handBone = bones.rightHand || model;
    const handScale = new THREE.Vector3();
    handBone.getWorldScale(handScale);
    const handInv = 1 / (handScale.y || 1);

    const boulderWrap = new THREE.Group();
    const bModel = cloneBoulderModel(2.55);
    if (bModel) {
      bModel.scale.multiplyScalar(handInv);
      boulderWrap.add(bModel);
    } else {
      const rockMesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.4 * handInv, 1),
        new THREE.MeshStandardMaterial({ color: 0x625a52, roughness: 0.92, flatShading: true })
      );
      boulderWrap.add(rockMesh);
    }
    boulderWrap.visible = false;
    anchors.rightHand.add(boulderWrap);
    heldBoulder = boulderWrap;
  }

  // Iron Wall Boss: heavy mutated forged-iron leg armor plates + glowing damaged knees
  const damagedKneeNodes = [];
  const damagedKneeHitboxes = [];
  if (isIronWall && ironMat) {
    const addIronPlate = (boneKey, w, h, d, yOff = 0) => {
      const bone = bones[boneKey];
      if (!bone) return;
      const bs = new THREE.Vector3();
      bone.getWorldScale(bs);
      const bInv = 1 / (bs.y || invS);
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(w * bInv, h * bInv, d * bInv),
        ironMat
      );
      plate.position.y = yOff * bInv;
      plate.castShadow = true;
      plate.receiveShadow = true;
      bone.add(plate);
    };
    const addIronKneeCap = (boneKey, radius) => {
      const bone = bones[boneKey];
      if (!bone) return;
      const bs = new THREE.Vector3();
      bone.getWorldScale(bs);
      const bInv = 1 / (bs.y || invS);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(radius * bInv, 12, 10),
        ironMat
      );
      cap.scale.set(1.05, 1.0, 1.15);
      cap.castShadow = true;
      cap.receiveShadow = true;
      bone.add(cap);
    };
    addIronPlate('leftUpLeg', 2.8 * s, 4.8 * s, 2.8 * s, 0);
    addIronPlate('rightUpLeg', 2.8 * s, 4.8 * s, 2.8 * s, 0);
    addIronKneeCap('leftLeg', 2.1 * s);
    addIronKneeCap('rightLeg', 2.1 * s);
    addIronPlate('leftLeg', 2.6 * s, 4.8 * s, 2.8 * s, 0);
    addIronPlate('rightLeg', 2.6 * s, 4.8 * s, 2.8 * s, 0);
    addIronPlate('leftFoot', 3.0 * s, 1.6 * s, 4.2 * s, 0);
    addIronPlate('rightFoot', 3.0 * s, 1.6 * s, 4.2 * s, 0);

    // Damaged exposed knee cores (visible when Iron Wall falls to knees on Stagger Bar fill)
    for (const side of ['leftKnee', 'rightKnee']) {
      const kneeBone = side === 'leftKnee' ? bones.leftLeg : bones.rightLeg;
      const bs = new THREE.Vector3();
      (kneeBone || model).getWorldScale(bs);
      const kScale = 1 / (bs.y || invS);

      const kneeGroup = new THREE.Group();
      kneeGroup.visible = false;
      const kCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.7 * s * kScale, 1),
        new THREE.MeshBasicMaterial({ color: 0x56f0ff })
      );
      const kHalo = new THREE.Mesh(
        new THREE.SphereGeometry(2.45 * s * kScale, 14, 10),
        new THREE.MeshBasicMaterial({
          color: 0xff6b2b,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        })
      );
      const kRing = new THREE.Mesh(
        new THREE.RingGeometry(2.55 * s * kScale, 3.1 * s * kScale, 24),
        new THREE.MeshBasicMaterial({
          color: 0x8ef7ff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.94,
        })
      );
      const kHit = new THREE.Mesh(
        new THREE.SphereGeometry(3.5 * s * kScale, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      kHit.userData = { titanId, partName: side, isWeakPoint: false, isDamagedKnee: true };
      kneeGroup.add(kCore, kHalo, kRing, kHit);
      anchors[side].add(kneeGroup);
      damagedKneeNodes.push({ group: kneeGroup, core: kCore, ring: kRing });
      damagedKneeHitboxes.push(kHit);
    }
  }

  // Weak Point Core + Halo + Ring + Generous Hitbox
  const wpGroup = new THREE.Group();
  wpGroup.visible = false;
  const wpInner = new THREE.Group();
  wpInner.scale.setScalar(invS);
  wpGroup.add(wpInner);

  const wpCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd24c });
  const wpCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(config.weakPointRadius * 0.64, 1),
    wpCoreMat
  );
  wpInner.add(wpCore);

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
  wpInner.add(wpHalo);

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
  wpInner.add(wpRing);

  const wpHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(config.weakPointRadius * 1.35, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  wpHitbox.userData = { titanId, partName: 'weakPoint', isWeakPoint: true };
  wpInner.add(wpHitbox);

  // Floating Health + Stagger Bar above Titan head
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 256;
  hpCanvas.height = 58;
  const hpCtx = hpCanvas.getContext('2d');
  const hpTex = new THREE.CanvasTexture(hpCanvas);
  const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, depthTest: false }));
  hpSprite.position.set(0, config.height + 3.4, 0);
  hpSprite.scale.set(9.5 * Math.sqrt(s), 2.15 * Math.sqrt(s), 1);
  hpSprite.renderOrder = 10;
  root.add(hpSprite);

  function updateHealthBar(ratio, isStaggered, name, ghostRatio = ratio, staggerRatio = 0) {
    hpCtx.clearRect(0, 0, 256, 58);
    hpCtx.font = 'bold 16px sans-serif';
    hpCtx.textAlign = 'center';
    hpCtx.fillStyle = isStaggered ? '#ffd447' : '#f4eee6';
    hpCtx.fillText(isStaggered ? `${name.toUpperCase()} [STAGGERED]` : name.toUpperCase(), 128, 16);
    hpCtx.fillStyle = 'rgba(15, 12, 10, 0.86)';
    hpCtx.fillRect(14, 22, 228, 15);
    const ghostW = Math.max(0, Math.round(222 * Math.max(ratio, ghostRatio)));
    hpCtx.fillStyle = '#fff0b3';
    hpCtx.fillRect(17, 25, ghostW, 9);
    hpCtx.fillStyle = isStaggered ? '#ffbe2e' : '#e03c2f';
    hpCtx.fillRect(17, 25, Math.max(0, Math.round(222 * ratio)), 9);
    hpCtx.fillStyle = 'rgba(15, 12, 10, 0.86)';
    hpCtx.fillRect(14, 40, 228, 10);
    const stagW = Math.max(0, Math.min(222, Math.round(222 * (isStaggered ? 1 : staggerRatio))));
    hpCtx.fillStyle = isStaggered ? '#fff08a' : '#f5b82e';
    hpCtx.fillRect(17, 42, stagW, 6);
    hpTex.needsUpdate = true;
  }

  const colorGold = new THREE.Color(0xffd24c);
  const colorHot = new THREE.Color(0xffffff);
  const colorHaloBase = new THREE.Color(0xff3b1f);
  const colorHaloHot = new THREE.Color(0xff9922);

  // Dummy joint handles so any legacy code inspecting rig.joints never throws
  const dummy = new THREE.Object3D();
  const dummyArm = { shoulder: bones.leftArm || dummy, elbow: bones.leftForeArm || dummy, hand: bones.leftHand || dummy };
  const dummyArmR = { shoulder: bones.rightArm || dummy, elbow: bones.rightForeArm || dummy, hand: bones.rightHand || dummy };
  const dummyLegL = { hip: bones.leftUpLeg || dummy, knee: bones.leftLeg || dummy, foot: bones.leftFoot || dummy };
  const dummyLegR = { hip: bones.rightUpLeg || dummy, knee: bones.rightLeg || dummy, foot: bones.rightFoot || dummy };

  /**
   * Drives the GLB's real skeleton bones procedurally in model space.
   * Colossal Titans (Wall & Iron Wall) use a heavy, giant, rigid stomping style.
   */
  function updateProceduralPose(dt, poseState, params = {}) {
    const {
      animTime = 0,
      stompDrop = 0,
      windupT = 0,
      flinch = null,
    } = params;

    boneCtrl.clearImpulses();
    let targetHolderY = 0;

    if (poseState === 'walk') {
      const curSin = Math.sin(animTime);
      const curCos = Math.cos(animTime);

      if (isColossal) {
        // Giant, rigid, lumbering colossal stomp (inspired by the original Wall Titan feel)
        const legSwing = curSin * (isIronWall ? 0.25 : 0.34);
        const kneeL = Math.max(0, -curSin) * (isIronWall ? 0.28 : 0.38);
        const kneeR = Math.max(0, curSin) * (isIronWall ? 0.28 : 0.38);

        boneCtrl.setPose('leftUpLeg', -legSwing, 0, 0, dt * 7);
        boneCtrl.setPose('rightUpLeg', legSwing, 0, 0, dt * 7);
        boneCtrl.setPose('leftLeg', kneeL, 0, 0, dt * 7);
        boneCtrl.setPose('rightLeg', kneeR, 0, 0, dt * 7);

        // Rigid upright torso with heavy weight-transfer sway
        boneCtrl.setPose('spine', 0.06, curSin * 0.04, curCos * 0.055, dt * 5);
        boneCtrl.setPose('chest', 0.04, 0, curCos * 0.03, dt * 5);
        boneCtrl.setPose('head', 0.06, 0, 0, dt * 6);

        // Heavy stiff colossal arms swinging slightly out from broad shoulders
        boneCtrl.setPose('leftArm', legSwing * 0.55, 0, 0.08, dt * 5);
        boneCtrl.setPose('rightArm', -legSwing * 0.55, 0, -0.08, dt * 5);
        boneCtrl.setPose('leftForeArm', -0.18, 0, 0, dt * 5);
        boneCtrl.setPose('rightForeArm', -0.18, 0, 0, dt * 5);

        targetHolderY = Math.abs(curSin) * (config.height * 0.015) - stompDrop * 0.75;
      } else if (config.id === 'attack') {
        // Fast predatory Cyclops sprint
        const legSwing = curSin * 0.64;
        boneCtrl.setPose('leftUpLeg', -legSwing, 0, 0, dt * 11);
        boneCtrl.setPose('rightUpLeg', legSwing, 0, 0, dt * 11);
        boneCtrl.setPose('leftLeg', Math.max(0, -curSin) * 0.78, 0, 0, dt * 11);
        boneCtrl.setPose('rightLeg', Math.max(0, curSin) * 0.78, 0, 0, dt * 11);

        boneCtrl.setPose('spine', 0.22, curSin * 0.14, curCos * 0.05, dt * 9);
        boneCtrl.setPose('chest', 0.10, curSin * 0.08, 0, dt * 9);
        boneCtrl.setPose('head', -0.14, 0, 0, dt * 9);

        boneCtrl.setPose('leftArm', legSwing * 0.75 - 0.22, 0, 0.10, dt * 10);
        boneCtrl.setPose('rightArm', -legSwing * 0.75 - 0.22, 0, -0.10, dt * 10);
        boneCtrl.setPose('leftForeArm', -0.52, 0, 0, dt * 9);
        boneCtrl.setPose('rightForeArm', -0.52, 0, 0, dt * 9);

        targetHolderY = Math.abs(curSin) * (config.height * 0.026) - stompDrop * 0.5;
      } else {
        // Rock Titan heavy hunched lope
        const legSwing = curSin * 0.48;
        boneCtrl.setPose('leftUpLeg', -legSwing, 0, 0, dt * 9);
        boneCtrl.setPose('rightUpLeg', legSwing, 0, 0, dt * 9);
        boneCtrl.setPose('leftLeg', Math.max(0, -curSin) * 0.58, 0, 0, dt * 9);
        boneCtrl.setPose('rightLeg', Math.max(0, curSin) * 0.58, 0, 0, dt * 9);

        boneCtrl.setPose('spine', 0.18, curSin * 0.10, curCos * 0.07, dt * 7);
        boneCtrl.setPose('chest', 0.10, 0, 0, dt * 7);
        boneCtrl.setPose('head', -0.10, 0, 0, dt * 8);

        boneCtrl.setPose('leftArm', legSwing * 0.65 - 0.15, 0, 0.12, dt * 8);
        boneCtrl.setPose('rightArm', -legSwing * 0.65 - 0.15, 0, -0.12, dt * 8);
        boneCtrl.setPose('leftForeArm', -0.38, 0, 0, dt * 8);
        boneCtrl.setPose('rightForeArm', -0.38, 0, 0, dt * 8);

        targetHolderY = Math.abs(curSin) * (config.height * 0.02) - stompDrop * 0.6;
      }
    } else if (poseState === 'idle') {
      const breathe = Math.sin(animTime) * 0.03;
      boneCtrl.setPose('leftUpLeg', 0, 0, 0, dt * 6);
      boneCtrl.setPose('rightUpLeg', 0, 0, 0, dt * 6);
      boneCtrl.setPose('leftLeg', 0.08, 0, 0, dt * 6);
      boneCtrl.setPose('rightLeg', 0.08, 0, 0, dt * 6);
      boneCtrl.setPose('spine', 0.06 + breathe, 0, 0, dt * 5);
      boneCtrl.setPose('chest', breathe, 0, 0, dt * 5);
      boneCtrl.setPose('head', 0, 0, 0, dt * 6);
      boneCtrl.setPose('leftArm', -0.16, 0, 0.08, dt * 5);
      boneCtrl.setPose('rightArm', -0.16, 0, -0.08, dt * 5);
      boneCtrl.setPose('leftForeArm', -0.22, 0, 0, dt * 5);
      boneCtrl.setPose('rightForeArm', -0.22, 0, 0, dt * 5);
    } else if (poseState === 'windup') {
      const ease = windupT * windupT;
      boneCtrl.setPose('leftUpLeg', -0.12, 0, 0, dt * 6);
      boneCtrl.setPose('rightUpLeg', 0.12, 0, 0, dt * 6);
      boneCtrl.setPose('leftLeg', 0.16, 0, 0, dt * 6);
      boneCtrl.setPose('rightLeg', 0.16, 0, 0, dt * 6);

      if (isColossal) {
        // Towering slow two-handed colossal raise
        boneCtrl.setPose('spine', -0.24 * ease, 0, 0, dt * 6);
        boneCtrl.setPose('chest', -0.12 * ease, 0, 0, dt * 6);
        boneCtrl.setPose('leftArm', -2.55 * ease, 0, 0.18 * ease, dt * 7);
        boneCtrl.setPose('rightArm', -2.55 * ease, 0, -0.18 * ease, dt * 7);
        boneCtrl.setPose('leftForeArm', -0.25 * ease, 0, 0, dt * 7);
        boneCtrl.setPose('rightForeArm', -0.25 * ease, 0, 0, dt * 7);
      } else if (config.id === 'attack') {
        boneCtrl.setPose('spine', 0.22, -0.48, 0, dt * 9);
        boneCtrl.setPose('rightArm', -1.65, 0, -0.55, dt * 10);
        boneCtrl.setPose('rightForeArm', -0.65, 0, 0, dt * 10);
        boneCtrl.setPose('leftArm', -0.45, 0, 0.22, dt * 8);
      } else {
        // Rock Titan overhead boulder cock-back
        boneCtrl.setPose('spine', -0.18, -0.55, 0, dt * 8);
        boneCtrl.setPose('rightArm', -2.45, 0, -0.18, dt * 9);
        boneCtrl.setPose('rightForeArm', -0.62, 0, 0, dt * 9);
        boneCtrl.setPose('leftArm', -0.75, 0, 0.28, dt * 8);
      }
    } else if (poseState === 'recover') {
      if (isColossal) {
        boneCtrl.setPose('spine', 0.38, 0, 0, dt * 14);
        boneCtrl.setPose('chest', 0.18, 0, 0, dt * 14);
        boneCtrl.setPose('leftArm', -0.42, 0, 0.08, dt * 16);
        boneCtrl.setPose('rightArm', -0.42, 0, -0.08, dt * 16);
        boneCtrl.setPose('leftForeArm', -0.12, 0, 0, dt * 14);
        boneCtrl.setPose('rightForeArm', -0.12, 0, 0, dt * 14);
      } else if (config.id === 'attack') {
        boneCtrl.setPose('spine', 0.26, 0.52, 0, dt * 15);
        boneCtrl.setPose('rightArm', -0.95, 0, 0.45, dt * 16);
        boneCtrl.setPose('rightForeArm', -0.15, 0, 0, dt * 16);
      } else {
        boneCtrl.setPose('spine', 0.28, 0.45, 0, dt * 14);
        boneCtrl.setPose('rightArm', -0.38, 0, 0.18, dt * 18);
        boneCtrl.setPose('rightForeArm', -0.05, 0, 0, dt * 16);
      }
    } else if (poseState === 'stagger') {
      const sway = Math.sin(performance.now() * 0.008) * 0.16;
      boneCtrl.setPose('spine', -0.22, sway * 0.5, sway, dt * 6);
      boneCtrl.setPose('head', -0.28, -sway, 0, dt * 6);
      boneCtrl.setPose('leftArm', -0.55, 0, 0.45, dt * 6);
      boneCtrl.setPose('rightArm', -0.55, 0, -0.45, dt * 6);
      boneCtrl.setPose('leftUpLeg', -0.16, 0, 0, dt * 6);
      boneCtrl.setPose('rightUpLeg', -0.16, 0, 0, dt * 6);
      boneCtrl.setPose('leftLeg', 0.34, 0, 0, dt * 6);
      boneCtrl.setPose('rightLeg', 0.34, 0, 0, dt * 6);
      targetHolderY = -config.height * 0.04;
    } else if (poseState === 'downed') {
      // Iron Wall Boss kneeling down to expose damaged knees
      const heave = Math.sin(performance.now() * 0.006) * 0.05;
      boneCtrl.setPose('leftUpLeg', -0.85, 0, 0, dt * 6);
      boneCtrl.setPose('rightUpLeg', -0.85, 0, 0, dt * 6);
      boneCtrl.setPose('leftLeg', 1.50, 0, 0, dt * 6);
      boneCtrl.setPose('rightLeg', 1.50, 0, 0, dt * 6);
      boneCtrl.setPose('spine', 0.38 + heave, 0, 0, dt * 5);
      boneCtrl.setPose('chest', 0.16, 0, 0, dt * 5);
      boneCtrl.setPose('head', 0.32, 0, 0, dt * 6);
      boneCtrl.setPose('leftArm', -0.48, 0, 0.32, dt * 5);
      boneCtrl.setPose('rightArm', -0.48, 0, -0.32, dt * 5);
      targetHolderY = -config.height * 0.28;
    } else if (poseState === 'grabbed') {
      const flail = Math.sin(performance.now() * 0.025) * 0.65;
      boneCtrl.setPose('leftArm', -1.55 + flail, 0, 0.35, dt * 16);
      boneCtrl.setPose('rightArm', -1.55 - flail, 0, -0.35, dt * 16);
      boneCtrl.setPose('leftUpLeg', flail * 0.55, 0, 0, dt * 16);
      boneCtrl.setPose('rightUpLeg', -flail * 0.55, 0, 0, dt * 16);
    }

    // Apply bounded localized recoil impulses on struck body parts
    if (flinch) {
      boneCtrl.setImpulse('head', -flinch.head, 0, 0);
      boneCtrl.setImpulse('spine', -flinch.torso, 0, 0);
      boneCtrl.setImpulse('leftArm', flinch.leftArm, 0, 0);
      boneCtrl.setImpulse('rightArm', flinch.rightArm, 0, 0);
      boneCtrl.setImpulse('leftUpLeg', flinch.leftLeg, 0, 0);
      boneCtrl.setImpulse('rightUpLeg', flinch.rightLeg, 0, 0);
    }

    boneCtrl.commit();
    modelHolder.position.y += (targetHolderY - modelHolder.position.y) * Math.min(1, dt * 9);
  }

  return {
    root,
    modelHolder,
    isSkinnedModel: true,
    hipBaseY: 0,
    joints: {
      hips: bones.hips || dummy,
      spine: bones.spine || dummy,
      head: bones.head || dummy,
      leftArm: dummyArm,
      rightArm: dummyArmR,
      leftLeg: dummyLegL,
      rightLeg: dummyLegR,
    },
    anchors,
    hitMeshes,
    damagedKnees: {
      hitboxes: damagedKneeHitboxes,
      setExposed(exposed) {
        for (const node of damagedKneeNodes) node.group.visible = exposed;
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
      setHeat(scale, progress) {
        wpGroup.scale.setScalar(scale);
        wpCoreMat.color.lerpColors(colorGold, colorHot, progress);
        wpHaloMat.color.lerpColors(colorHaloBase, colorHaloHot, progress);
        wpHaloMat.opacity = 0.45 + progress * 0.42;
      },
    },
    heldBoulder,
    hpSprite,
    updateHealthBar,
    updateProceduralPose,
    setHitFlash() {
      // Blood & impact particles provide hit feedback without tinting the Titan model orange
    },
  };
}

/**
 * Builds a Titan rig — uses the uploaded rigged GLB models (colossal_titan, attack_titan, rock_titan)
 * with model-space procedural skeletal animation, falling back to procedural geometry if not loaded.
 */
export function createTitanRig(titanId, config) {
  const skinned = createSkinnedTitanRig(titanId, config);
  if (skinned) return skinned;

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

  // Floating Health + Stagger Bar above Titan head
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 256;
  hpCanvas.height = 58;
  const hpCtx = hpCanvas.getContext('2d');
  const hpTex = new THREE.CanvasTexture(hpCanvas);
  const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, depthTest: false }));
  hpSprite.position.set(0, config.height + 3.4, 0);
  hpSprite.scale.set(9.5 * Math.sqrt(s), 2.15 * Math.sqrt(s), 1);
  hpSprite.renderOrder = 10;
  root.add(hpSprite);

  function updateHealthBar(ratio, isStaggered, name, ghostRatio = ratio, staggerRatio = 0) {
    hpCtx.clearRect(0, 0, 256, 58);
    hpCtx.font = 'bold 16px sans-serif';
    hpCtx.textAlign = 'center';
    hpCtx.fillStyle = isStaggered ? '#ffd447' : '#f4eee6';
    hpCtx.fillText(isStaggered ? `${name.toUpperCase()} [STAGGERED]` : name.toUpperCase(), 128, 16);
    // HP bar
    hpCtx.fillStyle = 'rgba(15, 12, 10, 0.86)';
    hpCtx.fillRect(14, 22, 228, 15);
    const ghostW = Math.max(0, Math.round(222 * Math.max(ratio, ghostRatio)));
    hpCtx.fillStyle = '#fff0b3';
    hpCtx.fillRect(17, 25, ghostW, 9);
    hpCtx.fillStyle = isStaggered ? '#ffbe2e' : '#e03c2f';
    hpCtx.fillRect(17, 25, Math.max(0, Math.round(222 * ratio)), 9);
    // Stagger bar underneath HP
    hpCtx.fillStyle = 'rgba(15, 12, 10, 0.86)';
    hpCtx.fillRect(14, 40, 228, 10);
    const stagW = Math.max(0, Math.min(222, Math.round(222 * (isStaggered ? 1 : staggerRatio))));
    hpCtx.fillStyle = isStaggered ? '#fff08a' : '#f5b82e';
    hpCtx.fillRect(17, 42, stagW, 6);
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
