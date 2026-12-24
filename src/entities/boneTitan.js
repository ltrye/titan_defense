import * as THREE from 'three';
import { TITAN_RAGE } from '../config/constants.js';
import { getTitanMaterialSet } from '../engine/textures.js';
import { cloneTitanModel } from '../engine/modelLoader.js';
import { resolveHumanoidBones, createModelSpaceBoneController } from './bonePoseHelper.js';

function lerp(a, b, t) {
  return a + (b - a) * Math.min(1, t);
}

/**
 * Builds the Bone Titan using colossal_titan.glb as its base, equipped with
 * pure-bone spiked gauntlets, glowing knuckle claws, and spinal bone ridges.
 */
function createColossalBoneTitanRig(height) {
  const asset = cloneTitanModel('bone');
  if (!asset) return null;

  const root = new THREE.Group();
  const s = height / 20.0;
  const { model, rawHeight, minY } = asset;

  const baseScale = height / rawHeight;
  const modelHolder = new THREE.Group();
  model.scale.setScalar(baseScale);
  model.position.y = -minY * baseScale;
  modelHolder.add(model);
  root.add(modelHolder);

  const bones = resolveHumanoidBones(model);
  const boneCtrl = createModelSpaceBoneController(root, bones);

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xf0e7d5,
    roughness: 0.34,
    metalness: 0.14,
    emissive: new THREE.Color(0x3a2410),
    emissiveIntensity: 0.25,
  });

  const boneGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e0,
    roughness: 0.26,
    metalness: 0.22,
    emissive: new THREE.Color(0xff9c2a),
    emissiveIntensity: 0.45,
  });

  root.updateMatrixWorld(true);

  const getInvScale = (bone) => {
    const ws = new THREE.Vector3();
    (bone || model).getWorldScale(ws);
    return 1 / (ws.y || 1);
  };

  // Pure-bone spiked gauntlet & lethal skeletal fist mounted on each hand/forearm
  function attachBoneGauntlet(handBone, foreArmBone, dir) {
    const fistAnchor = new THREE.Object3D();
    const targetBone = handBone || foreArmBone || model;
    const inv = getInvScale(targetBone);

    const gauntlet = new THREE.Group();
    gauntlet.scale.setScalar(inv);
    targetBone.add(gauntlet);

    const armR = 1.15 * s;
    const fistCore = new THREE.Mesh(new THREE.DodecahedronGeometry(armR * 1.65, 1), boneMat);
    fistCore.scale.set(1.08, 1.25, 1.12);
    fistCore.castShadow = true;
    gauntlet.add(fistCore);

    // Glowing ossified knuckle spikes
    for (let f = 0; f < 4; f++) {
      const fx = (-0.72 + f * 0.48) * armR;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(armR * 0.34, armR * 1.75, 5), boneGlowMat);
      spike.position.set(fx, -armR * 0.65, armR * 1.05);
      spike.rotation.x = Math.PI * 0.46;
      gauntlet.add(spike);
    }

    // Pure-bone forearm armor cuff
    if (foreArmBone) {
      const fInv = getInvScale(foreArmBone);
      const cuffGroup = new THREE.Group();
      cuffGroup.scale.setScalar(fInv);
      foreArmBone.add(cuffGroup);

      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(armR * 1.18, armR * 1.28, 4.4 * s, 10),
        boneMat
      );
      cuff.position.y = 1.6 * s;
      cuff.castShadow = true;
      cuffGroup.add(cuff);

      for (let k = 0; k < 3; k++) {
        const crest = new THREE.Mesh(new THREE.ConeGeometry(armR * 0.36, armR * 1.4, 5), boneGlowMat);
        crest.position.set(dir * armR * 1.1, (0.4 + k * 1.3) * s, -armR * 0.25);
        crest.rotation.z = -dir * 1.15;
        cuffGroup.add(crest);
      }
    }

    fistAnchor.position.set(0, -armR * 0.8 * inv, armR * 0.8 * inv);
    targetBone.add(fistAnchor);
    return fistAnchor;
  }

  // Exposed bone spine ridges along the back (iconic in 3rd-person view!)
  if (bones.spine) {
    const sInv = getInvScale(bones.spine);
    const spineGroup = new THREE.Group();
    spineGroup.scale.setScalar(sInv);
    bones.spine.add(spineGroup);
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.42 * s, 1.5 * s, 6), boneMat);
      spike.position.set(0, (-0.5 + i * 1.1) * s, -2.1 * s);
      spike.rotation.x = -Math.PI * 0.44;
      spike.castShadow = true;
      spineGroup.add(spike);
    }
  }

  const leftFistAnchor = attachBoneGauntlet(bones.leftHand, bones.leftForeArm, 1);
  const rightFistAnchor = attachBoneGauntlet(bones.rightHand, bones.rightForeArm, -1);

  const leftFootAnchor = new THREE.Object3D();
  (bones.leftFoot || model).add(leftFootAnchor);
  const rightFootAnchor = new THREE.Object3D();
  (bones.rightFoot || model).add(rightFootAnchor);

  const dummy = new THREE.Object3D();
  return {
    root,
    modelHolder,
    isSkinnedModel: true,
    boneCtrl,
    hipBaseY: 0,
    joints: {
      hips: bones.hips || dummy,
      spine: bones.spine || dummy,
      head: bones.head || dummy,
      leftArm: { shoulder: bones.leftArm || dummy, elbow: bones.leftForeArm || dummy, hand: bones.leftHand || dummy },
      rightArm: { shoulder: bones.rightArm || dummy, elbow: bones.rightForeArm || dummy, hand: bones.rightHand || dummy },
      leftLeg: { hip: bones.leftUpLeg || dummy, knee: bones.leftLeg || dummy, foot: bones.leftFoot || dummy },
      rightLeg: { hip: bones.rightUpLeg || dummy, knee: bones.rightLeg || dummy, foot: bones.rightFoot || dummy },
    },
    fistAnchors: { left: leftFistAnchor, right: rightFistAnchor },
    footAnchors: { left: leftFootAnchor, right: rightFootAnchor },
    boneGlowMat,
  };
}

/**
 * Fallback procedural Bone Titan rig if colossal_titan.glb is not yet loaded.
 */
function createBoneTitanRig(height) {
  const root = new THREE.Group();
  const s = height / 20.0;

  const baseWallMats = getTitanMaterialSet('wall');
  const fleshMat = baseWallMats.skinMat.clone();
  fleshMat.color = new THREE.Color(0x9e322a);

  const darkTendonMat = new THREE.MeshStandardMaterial({
    color: 0x521c18,
    roughness: 0.7,
    metalness: 0.08,
  });

  // Pure hardened ivory bone material (with subtle warm rage sheen)
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xf0e7d5,
    roughness: 0.36,
    metalness: 0.14,
    emissive: new THREE.Color(0x3a2410),
    emissiveIntensity: 0.22,
  });

  const boneGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e0,
    roughness: 0.28,
    metalness: 0.2,
    emissive: new THREE.Color(0xff9c2a),
    emissiveIntensity: 0.45,
  });

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd24c });

  const legLen = 9.0 * s;
  const thighLen = legLen * 0.52;
  const shinLen = legLen * 0.48;
  const hipY = legLen;

  const torsoH = 6.9 * s;
  const torsoW = 6.0 * s; // Broad colossal Wall Titan shoulders
  const torsoD = 3.5 * s;

  const armTotal = 9.6 * s;
  const upperArmLen = armTotal * 0.45;
  const forearmLen = armTotal * 0.55;
  const armR = 1.08 * s;

  // ── Hips ──
  const hips = new THREE.Group();
  hips.position.y = hipY;
  root.add(hips);

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(torsoW * 0.42, 14, 10), fleshMat);
  pelvis.scale.set(1.0, 0.52, 0.7);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // ── Spine & Ribcage ──
  const spine = new THREE.Group();
  spine.position.y = 0.8 * s;
  hips.add(spine);

  const abdomen = new THREE.Mesh(
    new THREE.CylinderGeometry(torsoW * 0.42, torsoW * 0.33, torsoH * 0.48, 12),
    fleshMat
  );
  abdomen.scale.set(1.0, 1.0, 0.68);
  abdomen.position.y = torsoH * 0.24;
  abdomen.castShadow = true;
  spine.add(abdomen);

  const ribcage = new THREE.Mesh(new THREE.SphereGeometry(torsoW * 0.54, 16, 12), fleshMat);
  ribcage.scale.set(1.02, 0.62, 0.62);
  ribcage.position.set(0, torsoH * 0.68, 0.05 * s);
  ribcage.castShadow = true;
  spine.add(ribcage);

  // Exposed Ivory Spinal Vertebrae down the back (iconic silhouette from 3rd-person camera!)
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.42 * s, 1.45 * s, 6), boneMat);
    spike.position.set(0, torsoH * (0.12 + t * 0.86), -torsoD * (0.48 + Math.sin(t * Math.PI) * 0.12));
    spike.rotation.x = -Math.PI * 0.44;
    spike.castShadow = true;
    spine.add(spike);
  }

  // Exposed Ivory Rib Bands wrapping around the colossal chest
  for (let r = 0; r < 4; r++) {
    const ry = torsoH * (0.42 + r * 0.14);
    const radius = torsoW * (0.44 + (r === 2 ? 0.08 : 0.04));
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.24 * s, 6, 16, Math.PI * 1.45),
      boneMat
    );
    rib.position.set(0, ry, 0.1 * s);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -Math.PI * 0.22;
    rib.scale.set(1.0, 0.65, 1.0);
    spine.add(rib);
  }

  // Heavy bone collarbone plates
  [-1, 1].forEach((dir) => {
    const clavicle = new THREE.Mesh(new THREE.CapsuleGeometry(0.45 * s, torsoW * 0.38, 6, 8), boneMat);
    clavicle.rotation.z = dir * 1.35;
    clavicle.position.set(dir * torsoW * 0.28, torsoH * 0.96, 0.25 * s);
    spine.add(clavicle);
  });

  // ── Head (Skull-armored Wall Titan head) ──
  const head = new THREE.Group();
  head.position.set(0, torsoH + 0.55 * s, 0.18 * s);
  spine.add(head);

  const headR = 1.35 * s;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(headR, 14, 12), fleshMat);
  cranium.scale.set(0.88, 1.08, 0.98);
  cranium.position.y = headR * 0.95;
  cranium.castShadow = true;
  head.add(cranium);

  // Calcified bone skull mask on front of face (+Z)
  const skullMask = new THREE.Mesh(
    new THREE.SphereGeometry(headR * 1.04, 12, 10, 0, Math.PI, 0.12, Math.PI * 0.72),
    boneMat
  );
  skullMask.position.set(0, headR * 0.96, 0.04 * s);
  head.add(skullMask);

  const boneJaw = new THREE.Mesh(new THREE.CapsuleGeometry(headR * 0.44, headR * 0.48, 6, 8), boneMat);
  boneJaw.rotation.z = Math.PI / 2;
  boneJaw.position.set(0, headR * 0.3, headR * 0.38);
  head.add(boneJaw);

  [-0.36, 0.36].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 8, 6), eyeMat);
    eye.position.set(ex * headR, headR * 1.02, headR * 0.94);
    head.add(eye);
  });

  // ── Arms with PURE HARDENED BONE FOREARMS & LETHAL BONE FISTS ──
  function buildBoneArm(side) {
    const dir = side === 'left' ? 1 : -1;

    const shoulder = new THREE.Group();
    shoulder.position.set(dir * (torsoW * 0.56 + armR * 0.4), torsoH * 0.88, 0);
    spine.add(shoulder);

    // Muscular deltoid capped with bone shoulder spikes
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(armR * 1.4, 12, 10), fleshMat);
    deltoid.scale.set(1.05, 1.15, 0.95);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const shoulderBone = new THREE.Mesh(new THREE.ConeGeometry(armR * 0.78, armR * 2.1, 6), boneMat);
    shoulderBone.position.set(dir * armR * 0.7, armR * 0.65, -armR * 0.1);
    shoulderBone.rotation.z = -dir * 0.7;
    shoulder.add(shoulderBone);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(armR * 0.88, upperArmLen * 0.74, 8, 10),
      fleshMat
    );
    upperArm.position.y = -upperArmLen * 0.5;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -upperArmLen;
    shoulder.add(elbow);

    // Jagged bone elbow spur
    const elbowSpur = new THREE.Mesh(new THREE.ConeGeometry(armR * 0.65, armR * 2.1, 6), boneMat);
    elbowSpur.position.set(0, 0.1 * s, -armR * 0.95);
    elbowSpur.rotation.x = -Math.PI * 0.55;
    elbow.add(elbowSpur);

    // PURE BONE FOREARM (thick ossified twin-ridge gauntlet)
    const boneForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(armR * 0.98, armR * 1.12, forearmLen, 10),
      boneMat
    );
    boneForearm.position.y = -forearmLen * 0.5;
    boneForearm.castShadow = true;
    elbow.add(boneForearm);

    // Sharp bone ridges along outer forearm
    for (let k = 0; k < 3; k++) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(armR * 0.36, armR * 1.35, 5), boneGlowMat);
      crest.position.set(dir * armR * 0.95, -forearmLen * (0.25 + k * 0.26), -armR * 0.2);
      crest.rotation.z = -dir * 1.15;
      elbow.add(crest);
    }

    // PURE BONE LETHAL FIST (oversized armored skeletal gauntlet + glowing knuckle spikes)
    const hand = new THREE.Group();
    hand.position.y = -forearmLen;
    elbow.add(hand);

    const boneFistCore = new THREE.Mesh(
      new THREE.DodecahedronGeometry(armR * 1.52, 1),
      boneMat
    );
    boneFistCore.scale.set(1.08, 1.18, 1.12);
    boneFistCore.position.y = -armR * 0.85;
    boneFistCore.castShadow = true;
    hand.add(boneFistCore);

    // 4 Oversized Pure-Bone Knuckle Spikes + Claws
    for (let f = 0; f < 4; f++) {
      const fx = (-0.72 + f * 0.48) * armR;
      const knuckleSpike = new THREE.Mesh(
        new THREE.ConeGeometry(armR * 0.32, armR * 1.55, 5),
        boneGlowMat
      );
      knuckleSpike.position.set(fx, -armR * 1.45, armR * 0.95);
      knuckleSpike.rotation.x = Math.PI * 0.48;
      hand.add(knuckleSpike);

      const claw = new THREE.Mesh(
        new THREE.CapsuleGeometry(armR * 0.24, armR * 0.95, 5, 7),
        boneMat
      );
      claw.position.set(fx, -armR * 1.95, armR * 0.25);
      claw.rotation.x = 0.45;
      hand.add(claw);
    }

    const fistAnchor = new THREE.Object3D();
    fistAnchor.position.set(0, -armR * 1.5, armR * 0.7);
    hand.add(fistAnchor);

    return { shoulder, elbow, hand, fistAnchor };
  }

  const leftArm = buildBoneArm('left');
  const rightArm = buildBoneArm('right');

  // ── Massive Legs ──
  function buildLeg(side) {
    const dir = side === 'left' ? 1 : -1;
    const legR = 1.38 * s;

    const hip = new THREE.Group();
    hip.position.set(dir * torsoW * 0.27, -0.35 * s, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(legR * 1.08, legR * 0.84, thighLen, 10), fleshMat);
    thigh.position.y = -thighLen * 0.5;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -thighLen;
    hip.add(knee);

    // Bone knee-plate armor
    const kneeBone = new THREE.Mesh(new THREE.DodecahedronGeometry(legR * 0.92, 0), boneMat);
    kneeBone.position.set(0, 0, legR * 0.35);
    knee.add(kneeBone);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(legR * 0.88, legR * 0.65, shinLen, 10), darkTendonMat);
    shin.position.y = -shinLen * 0.5;
    shin.castShadow = true;
    knee.add(shin);

    const foot = new THREE.Group();
    foot.position.y = -shinLen;
    knee.add(foot);

    const footMesh = new THREE.Mesh(new THREE.CapsuleGeometry(legR * 0.68, legR * 1.4, 6, 8), boneMat);
    footMesh.rotation.x = Math.PI / 2;
    footMesh.scale.set(1.15, 1.0, 0.7);
    footMesh.position.set(0, legR * 0.4, legR * 0.55);
    foot.add(footMesh);

    const footAnchor = new THREE.Object3D();
    footAnchor.position.set(0, 0.2, legR * 0.6);
    foot.add(footAnchor);

    return { hip, knee, foot, footAnchor };
  }

  const leftLeg = buildLeg('left');
  const rightLeg = buildLeg('right');

  return {
    root,
    hipBaseY: hipY,
    joints: { hips, spine, head, leftArm, rightArm, leftLeg, rightLeg },
    fistAnchors: { left: leftArm.fistAnchor, right: rightArm.fistAnchor },
    footAnchors: { left: leftLeg.footAnchor, right: rightLeg.footAnchor },
    boneGlowMat,
  };
}

export class BoneTitanController {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.baseHeight = TITAN_RAGE.BONE_TITAN_HEIGHT;
    this.dayScale = 1.0;
    this.height = this.baseHeight;
    this.rig = createBoneTitanRig(this.baseHeight);
    this.root = this.rig.root;
    this.root.visible = false;
    scene.add(this.root);

    this.active = false;
    this.yaw = 0; // 0 faces +Z (out onto battlefield)
    this.pitch = -0.14;
    this.animTime = 0;
    this.stompDrop = 0;

    // Punch state machine: 'idle' | 'windup' | 'strike' | 'recover'
    this.punchState = 'idle';
    this.punchTimer = 0;
    this.punchCooldown = 0;
    this.comboIndex = 0; // 0: right cross, 1: left hook, 2: double-bone slam
    this.didDeliverHit = false;
  }

  setDayScale(scale = 1.0) {
    this.dayScale = Math.max(1.0, scale || 1.0);
    this.height = this.baseHeight * this.dayScale;
    if (this.root) {
      this.root.scale.setScalar(this.dayScale);
    }
  }

  _ensureColossalRig() {
    if (this.rig && this.rig.isSkinnedModel) return;
    const colossalRig = createColossalBoneTitanRig(this.baseHeight);
    if (!colossalRig) return;
    const wasVisible = this.root.visible;
    const pos = this.root.position.clone();
    const rotY = this.root.rotation.y;
    this.scene.remove(this.root);
    this.rig = colossalRig;
    this.root = this.rig.root;
    this.root.position.copy(pos);
    this.root.rotation.y = rotY;
    this.root.scale.setScalar(this.dayScale);
    this.root.visible = wasVisible;
    this.scene.add(this.root);
  }

  activate(spawnX, yaw = 0, dayScale = this.dayScale) {
    this.setDayScale(dayScale);
    this._ensureColossalRig();
    this.root.scale.setScalar(this.dayScale);
    this.active = true;
    this.root.visible = true;
    this.root.position.set(Math.max(-44, Math.min(44, spawnX)), 0, 22);
    this.yaw = yaw;
    this.pitch = -0.14;
    this.root.rotation.y = this.yaw;
    this.punchState = 'idle';
    this.punchTimer = 0;
    this.punchCooldown = 0.2;
    this.comboIndex = 0;
    this.didDeliverHit = false;
    this.stompDrop = 0;

    // Skill 1: Grab & Throw state
    this.throwState = 'none'; // 'none' | 'lift' | 'hurl'
    this.throwTimer = 0;
    this.grabbedTitan = null;
    this.onThrowRelease = null;
  }

  deactivate() {
    if (this.grabbedTitan && this.grabbedTitan.alive && this.grabbedTitan.state === 'grabbed') {
      this.grabbedTitan.enterKnockedDown();
    }
    this.grabbedTitan = null;
    this.onThrowRelease = null;
    this.throwState = 'none';
    this.active = false;
    this.root.visible = false;
    this.punchState = 'idle';
  }

  startGrabThrow(titan, onThrowRelease) {
    if (!this.active || this.throwState !== 'none' || !titan || !titan.alive) return false;
    this.punchState = 'idle';
    this.throwState = 'lift';
    this.throwTimer = 0;
    this.grabbedTitan = titan;
    this.onThrowRelease = onThrowRelease;
    titan.setGrabbed();
    return true;
  }

  isBusyThrowing() {
    return this.throwState !== 'none';
  }

  getPosition(out = new THREE.Vector3()) {
    return out.copy(this.root.position);
  }

  getForward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
  }

  update(dt, player, { touchInput = null, onPunchImpact, onFootstep, onSteam }) {
    if (!this.active) return;

    // Sync look angles from player's mouse / touch drag
    if (touchInput) {
      const { dx, dy } = touchInput.consumeLookDelta();
      if (dx !== 0 || dy !== 0) {
        player.yaw -= dx * 0.0046;
        player.pitch = Math.max(-0.55, Math.min(0.45, player.pitch - dy * 0.0042));
      }
    }
    this.yaw = player.yaw;
    this.pitch = Math.max(-0.55, Math.min(0.45, player.pitch));

    // Smoothly turn the colossal Bone Titan toward aim yaw
    this.root.rotation.y = lerp(this.root.rotation.y, this.yaw, dt * 8);

    // Move Bone Titan across the battlefield (WASD + mobile joystick)
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (player.keys.has('KeyW') || player.keys.has('ArrowUp')) move.add(forward);
    if (player.keys.has('KeyS') || player.keys.has('ArrowDown')) move.sub(forward);
    if (player.keys.has('KeyD') || player.keys.has('ArrowRight')) move.add(right);
    if (player.keys.has('KeyA') || player.keys.has('ArrowLeft')) move.sub(right);

    if (touchInput && (Math.abs(touchInput.moveX) > 0.08 || Math.abs(touchInput.moveY) > 0.08)) {
      move.addScaledVector(right, touchInput.moveX);
      move.addScaledVector(forward, touchInput.moveY);
    }

    let isMoving = false;
    const moveLen = move.length();
    if (moveLen > 0.01) {
      isMoving = true;
      const clamped = Math.min(1, moveLen);
      const speedMult = this.throwState === 'lift' ? 0.5 : 1.0;
      move.normalize().multiplyScalar(TITAN_RAGE.MOVE_SPEED * speedMult * clamped * dt);
      this.root.position.add(move);
    }

    // Keep Bone Titan in front of the wall on the 2x larger battlefield
    this.root.position.x = Math.max(-165, Math.min(165, this.root.position.x));
    this.root.position.z = Math.max(14, Math.min(390, this.root.position.z));
    this.root.position.y = 0;

    // Pulse molten rage glow on pure bone fists
    this.rig.boneGlowMat.emissiveIntensity = 0.42 + Math.sin(performance.now() * 0.014) * 0.2;

    // Occasional steam off bone fists
    if (Math.random() < dt * 7) {
      const fPos = new THREE.Vector3();
      (Math.random() < 0.5 ? this.rig.fistAnchors.left : this.rig.fistAnchors.right).getWorldPosition(fPos);
      onSteam?.(fPos);
    }

    // ── SKILL 1: GRAB & THROW STATE MACHINE ──
    if (this.throwState === 'lift') {
      this.throwTimer += dt;
      if (this.grabbedTitan && this.grabbedTitan.alive) {
        const fistPos = new THREE.Vector3();
        this.rig.fistAnchors.right.getWorldPosition(fistPos);
        this.grabbedTitan.root.position.lerp(
          new THREE.Vector3(fistPos.x, Math.max(4, fistPos.y - this.grabbedTitan.config.height * 0.45), fistPos.z),
          Math.min(1, dt * 18)
        );
      }
      if (this.throwTimer >= 0.36) {
        this.throwState = 'hurl';
        this.throwTimer = 0;
        const releasePos = new THREE.Vector3();
        this.rig.fistAnchors.right.getWorldPosition(releasePos);
        const grabbed = this.grabbedTitan;
        const cb = this.onThrowRelease;
        this.grabbedTitan = null;
        this.onThrowRelease = null;
        if (grabbed && grabbed.alive) {
          cb?.(grabbed, releasePos);
        }
      }
    } else if (this.throwState === 'hurl') {
      this.throwTimer += dt;
      if (this.throwTimer >= 0.24) {
        this.throwState = 'none';
        this.punchCooldown = 0.16;
      }
    } else {
      // Punch trigger (LMB or Mobile FIRE/PUNCH button)
      const wantsPunch = player.isFiring || Boolean(touchInput?.isFiring);
      if (this.punchCooldown > 0) this.punchCooldown -= dt;

      if (this.punchState === 'idle' && wantsPunch && this.punchCooldown <= 0) {
        this.punchState = 'windup';
        this.punchTimer = 0;
        this.didDeliverHit = false;
      }

      // Advance punch combo state machine
      if (this.punchState === 'windup') {
        const dur = this.comboIndex === 2 ? 0.2 : 0.13;
        this.punchTimer += dt;
        if (this.punchTimer >= dur) {
          this.punchState = 'strike';
          this.punchTimer = 0;
        }
      } else if (this.punchState === 'strike') {
        this.punchTimer += dt;
        if (!this.didDeliverHit && this.punchTimer >= 0.05) {
          this.didDeliverHit = true;
          const isSlam = this.comboIndex === 2;
          const fistPos = new THREE.Vector3();
          if (isSlam) {
            const l = new THREE.Vector3();
            const r = new THREE.Vector3();
            this.rig.fistAnchors.left.getWorldPosition(l);
            this.rig.fistAnchors.right.getWorldPosition(r);
            fistPos.copy(l).add(r).multiplyScalar(0.5);
          } else {
            const anchor = this.comboIndex === 0 ? this.rig.fistAnchors.right : this.rig.fistAnchors.left;
            anchor.getWorldPosition(fistPos);
          }
          onPunchImpact?.({
            origin: this.root.position.clone(),
            fistPos,
            forward: this.getForward(),
            isSlam,
          });
        }
        if (this.punchTimer >= 0.16) {
          this.punchState = 'recover';
          this.punchTimer = 0;
        }
      } else if (this.punchState === 'recover') {
        this.punchTimer += dt;
        if (this.punchTimer >= 0.18) {
          this.punchState = 'idle';
          this.punchCooldown = this.comboIndex === 2 ? 0.34 : 0.16;
          this.comboIndex = (this.comboIndex + 1) % 3;
        }
      }
    }

    this._animateBody(dt, isMoving, onFootstep);
    this._updateCamera(dt, player);
  }

  _animateBody(dt, isMoving, onFootstep) {
    if (this.rig.isSkinnedModel && this.rig.boneCtrl) {
      this._animateSkinnedBody(dt, isMoving, onFootstep);
      return;
    }

    const j = this.rig.joints;
    this.stompDrop = lerp(this.stompDrop, 0, dt * 10);

    // Legs walk vs idle stance
    if (isMoving) {
      const prevSin = Math.sin(this.animTime);
      this.animTime += dt * 4.4;
      const curSin = Math.sin(this.animTime);
      if ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0)) {
        const footPos = new THREE.Vector3();
        (curSin >= 0 ? this.rig.footAnchors.left : this.rig.footAnchors.right).getWorldPosition(footPos);
        this.stompDrop = this.height * 0.03;
        onFootstep?.(footPos);
      }

      const swing = curSin * 0.62;
      j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, swing, dt * 10);
      j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, -swing, dt * 10);
      j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, Math.max(0, -swing * 0.8), dt * 10);
      j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, Math.max(0, swing * 0.8), dt * 10);
      j.hips.position.y = lerp(
        j.hips.position.y,
        this.rig.hipBaseY + Math.abs(curSin) * (this.height * 0.024) - this.stompDrop,
        dt * 12
      );
    } else {
      j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, -0.1, dt * 8);
      j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, 0.1, dt * 8);
      j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, 0.18, dt * 8);
      j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, 0.18, dt * 8);
      j.hips.position.y = lerp(j.hips.position.y, this.rig.hipBaseY, dt * 8);
    }

    // Skill 1 Grab & Throw animations take priority over punches
    if (this.throwState === 'lift') {
      j.spine.rotation.x = lerp(j.spine.rotation.x, -0.22, dt * 16);
      j.spine.rotation.y = lerp(j.spine.rotation.y, -0.55, dt * 16);
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -2.75, dt * 18);
      j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.3, dt * 16);
      j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.35, dt * 16);
      j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.6, dt * 12);
      return;
    } else if (this.throwState === 'hurl') {
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.36, dt * 24);
      j.spine.rotation.y = lerp(j.spine.rotation.y, 0.55, dt * 24);
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.45, dt * 28);
      j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.05, dt * 24);
      return;
    }

    // Upper body & lethal pure-bone punch animation
    if (this.punchState === 'idle') {
      // Wide brawler guard stance — massive pure-bone forearms & spiked fists frame the view
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.12, dt * 8);
      j.spine.rotation.y = lerp(j.spine.rotation.y, 0, dt * 8);
      j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.68, dt * 9);
      j.leftArm.shoulder.rotation.z = lerp(j.leftArm.shoulder.rotation.z, 0.48, dt * 9);
      j.leftArm.elbow.rotation.x = lerp(j.leftArm.elbow.rotation.x, -0.82, dt * 9);
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.72, dt * 9);
      j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.48, dt * 9);
      j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.82, dt * 9);
    } else if (this.punchState === 'windup') {
      if (this.comboIndex === 0) {
        // Right haymaker cock back
        j.spine.rotation.y = lerp(j.spine.rotation.y, -0.65, dt * 22);
        j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -1.25, dt * 22);
        j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.85, dt * 22);
        j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -1.1, dt * 20);
      } else if (this.comboIndex === 1) {
        // Left hook cock back
        j.spine.rotation.y = lerp(j.spine.rotation.y, 0.65, dt * 22);
        j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -1.25, dt * 22);
        j.leftArm.shoulder.rotation.z = lerp(j.leftArm.shoulder.rotation.z, 0.85, dt * 22);
        j.leftArm.elbow.rotation.x = lerp(j.leftArm.elbow.rotation.x, -1.1, dt * 20);
      } else {
        // Double-Bone Overhead Slam raise
        j.spine.rotation.x = lerp(j.spine.rotation.x, -0.28, dt * 18);
        j.spine.rotation.y = lerp(j.spine.rotation.y, 0, dt * 18);
        j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -2.75, dt * 18);
        j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -2.75, dt * 18);
        j.leftArm.elbow.rotation.x = lerp(j.leftArm.elbow.rotation.x, -0.4, dt * 18);
        j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.4, dt * 18);
      }
    } else if (this.punchState === 'strike' || this.punchState === 'recover') {
      if (this.comboIndex === 0) {
        // Explosive right bone fist thrust forward
        j.spine.rotation.y = lerp(j.spine.rotation.y, 0.58, dt * 28);
        j.spine.rotation.x = lerp(j.spine.rotation.x, 0.28, dt * 24);
        j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -1.58, dt * 30);
        j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, 0.35, dt * 28);
        j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.1, dt * 28);
      } else if (this.comboIndex === 1) {
        // Explosive left bone hook sweep
        j.spine.rotation.y = lerp(j.spine.rotation.y, -0.58, dt * 28);
        j.spine.rotation.x = lerp(j.spine.rotation.x, 0.28, dt * 24);
        j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -1.58, dt * 30);
        j.leftArm.shoulder.rotation.z = lerp(j.leftArm.shoulder.rotation.z, -0.35, dt * 28);
        j.leftArm.elbow.rotation.x = lerp(j.leftArm.elbow.rotation.x, -0.1, dt * 28);
      } else {
        // Crushing Double-Bone Slam forward
        j.spine.rotation.x = lerp(j.spine.rotation.x, 0.45, dt * 26);
        j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.85, dt * 28);
        j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.85, dt * 28);
        j.leftArm.elbow.rotation.x = lerp(j.leftArm.elbow.rotation.x, -0.15, dt * 26);
        j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.15, dt * 26);
      }
    }
  }

  _animateSkinnedBody(dt, isMoving, onFootstep) {
    const bc = this.rig.boneCtrl;
    this.stompDrop = lerp(this.stompDrop, 0, dt * 10);
    let targetHolderY = 0;

    // Legs: heavy giant colossal stomp when moving, grounded brawler stance when idle
    if (isMoving) {
      const prevSin = Math.sin(this.animTime);
      this.animTime += dt * 3.8;
      const curSin = Math.sin(this.animTime);
      if ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0)) {
        const footPos = new THREE.Vector3();
        (curSin >= 0 ? this.rig.footAnchors.left : this.rig.footAnchors.right).getWorldPosition(footPos);
        this.stompDrop = this.height * 0.025;
        onFootstep?.(footPos);
      }
      const swing = curSin * 0.45;
      bc.setPose('leftUpLeg', -swing, 0, 0, dt * 9);
      bc.setPose('rightUpLeg', swing, 0, 0, dt * 9);
      bc.setPose('leftLeg', Math.max(0, -curSin) * 0.52, 0, 0, dt * 9);
      bc.setPose('rightLeg', Math.max(0, curSin) * 0.52, 0, 0, dt * 9);
      targetHolderY = Math.abs(curSin) * (this.height * 0.018) - this.stompDrop * 0.7;
    } else {
      bc.setPose('leftUpLeg', -0.08, 0, 0, dt * 8);
      bc.setPose('rightUpLeg', 0.08, 0, 0, dt * 8);
      bc.setPose('leftLeg', 0.14, 0, 0, dt * 8);
      bc.setPose('rightLeg', 0.14, 0, 0, dt * 8);
    }

    // Skill 1 Grab & Throw takes priority over punches
    if (this.throwState === 'lift') {
      bc.setPose('spine', -0.22, -0.5, 0, dt * 16);
      bc.setPose('rightArm', -2.55, 0, -0.25, dt * 18);
      bc.setPose('rightForeArm', -0.35, 0, 0, dt * 16);
      bc.setPose('leftArm', -0.55, 0, 0.25, dt * 12);
    } else if (this.throwState === 'hurl') {
      bc.setPose('spine', 0.34, 0.52, 0, dt * 24);
      bc.setPose('rightArm', -0.45, 0, 0.2, dt * 28);
      bc.setPose('rightForeArm', -0.05, 0, 0, dt * 24);
    } else if (this.punchState === 'idle') {
      bc.setPose('spine', 0.10, 0, 0, dt * 8);
      bc.setPose('leftArm', -0.62, 0, 0.26, dt * 9);
      bc.setPose('leftForeArm', -0.78, 0, 0, dt * 9);
      bc.setPose('rightArm', -0.66, 0, -0.26, dt * 9);
      bc.setPose('rightForeArm', -0.78, 0, 0, dt * 9);
    } else if (this.punchState === 'windup') {
      if (this.comboIndex === 0) {
        bc.setPose('spine', 0.05, -0.58, 0, dt * 22);
        bc.setPose('rightArm', -1.18, 0, -0.65, dt * 22);
        bc.setPose('rightForeArm', -1.05, 0, 0, dt * 20);
      } else if (this.comboIndex === 1) {
        bc.setPose('spine', 0.05, 0.58, 0, dt * 22);
        bc.setPose('leftArm', -1.18, 0, 0.65, dt * 22);
        bc.setPose('leftForeArm', -1.05, 0, 0, dt * 20);
      } else {
        bc.setPose('spine', -0.26, 0, 0, dt * 18);
        bc.setPose('leftArm', -2.6, 0, 0.22, dt * 18);
        bc.setPose('rightArm', -2.6, 0, -0.22, dt * 18);
        bc.setPose('leftForeArm', -0.35, 0, 0, dt * 18);
        bc.setPose('rightForeArm', -0.35, 0, 0, dt * 18);
      }
    } else if (this.punchState === 'strike' || this.punchState === 'recover') {
      if (this.comboIndex === 0) {
        bc.setPose('spine', 0.26, 0.55, 0, dt * 26);
        bc.setPose('rightArm', -1.52, 0, 0.25, dt * 30);
        bc.setPose('rightForeArm', -0.1, 0, 0, dt * 28);
      } else if (this.comboIndex === 1) {
        bc.setPose('spine', 0.26, -0.55, 0, dt * 26);
        bc.setPose('leftArm', -1.52, 0, -0.25, dt * 30);
        bc.setPose('leftForeArm', -0.1, 0, 0, dt * 28);
      } else {
        bc.setPose('spine', 0.42, 0, 0, dt * 26);
        bc.setPose('leftArm', -0.82, 0, 0.12, dt * 28);
        bc.setPose('rightArm', -0.82, 0, -0.12, dt * 28);
        bc.setPose('leftForeArm', -0.15, 0, 0, dt * 26);
        bc.setPose('rightForeArm', -0.15, 0, 0, dt * 26);
      }
    }

    bc.commit();
    this.rig.modelHolder.position.y += (targetHolderY - this.rig.modelHolder.position.y) * Math.min(1, dt * 10);
  }

  _updateCamera(dt, player) {
    // Dynamic wide colossal FOV + punch kicks
    player.fovKick += (0 - player.fovKick) * Math.min(1, dt * 12);
    const targetFov = 72 + player.fovKick * 0.7;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
    this.camera.updateProjectionMatrix();

    const pos = this.root.position;
    const lookDir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();
    const rightVec = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));

    // Towering over-the-shoulder vantage behind Bone Titan's massive shoulders (scales with daily growth)
    const camDist = 32 * this.dayScale;
    const camHeight = this.height * 0.94;
    const camRight = 6.5 * this.dayScale;

    const camPos = new THREE.Vector3(pos.x, camHeight, pos.z)
      .addScaledVector(rightVec, camRight)
      .addScaledVector(lookDir, -camDist);

    camPos.y = Math.max(8, camPos.y);

    // Camera shake scaled down to 50% for smooth readability
    let shakeRoll = 0;
    if (player.cameraShake > 0) {
      player.cameraShake = Math.max(0, player.cameraShake - dt * 2.4);
      const p = player.cameraShake * player.cameraShake;
      const t = performance.now() * 0.048;
      camPos.x += Math.sin(t * 1.7) * p * 0.7;
      camPos.y += Math.cos(t * 2.3) * p * 0.6;
      shakeRoll = Math.sin(t * 1.3) * p * 0.018;
    }

    this.camera.position.lerp(camPos, Math.min(1, dt * 12));
    const lookTarget = pos
      .clone()
      .add(new THREE.Vector3(0, this.height * 0.62, 0))
      .addScaledVector(lookDir, 68);
    this.camera.lookAt(lookTarget);
    if (shakeRoll !== 0) this.camera.rotateZ(shakeRoll);
  }
}
