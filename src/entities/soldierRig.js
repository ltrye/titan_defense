import * as THREE from 'three';
import { getFabricMaterial } from '../engine/textures.js';
import { cloneSoldierModel, cloneRifleModel } from '../engine/modelLoader.js';

function createGlbSoldierRig({ isLeader = false } = {}) {
  const soldierAsset = cloneSoldierModel();
  if (!soldierAsset) return null;

  const root = new THREE.Group();
  const { model, animations } = soldierAsset;
  // Quaternius SWAT is 1.82m tall with feet at y = 0, facing +Z
  root.add(model);

  // Subtle commander styling for the Player Leader vs. green-olive tactical squad
  model.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (isLeader) {
        if (mat.name === 'Visor') {
          mat.color.setHex(0xd9a73e);
          mat.metalness = 0.78;
          mat.roughness = 0.22;
        }
      } else if (mat.name === 'Swat') {
        mat.color.offsetHSL(0.06, -0.05, 0.02);
      }
    }
  });

  // Heroic commander cape on Leader's back
  let cape = null;
  if (isLeader) {
    const capeMat = getFabricMaterial(0x9e211e, 0.88);
    capeMat.side = THREE.DoubleSide;
    cape = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.88, 2, 4), capeMat);
    cape.position.set(0, 1.12, -0.22);
    cape.rotation.x = 0.16;
    cape.castShadow = true;
    root.add(cape);
  }

  // Weapon pivot mounted at right-shoulder/chest aiming height so vertical pitch & recoil track cleanly
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(-0.22, 1.36, 0.16);
  root.add(weaponPivot);

  const rifleGroup = new THREE.Group();
  rifleGroup.position.set(0.02, 0.0, 0.34);
  weaponPivot.add(rifleGroup);

  const rifleModel = cloneRifleModel();
  if (rifleModel) {
    rifleGroup.add(rifleModel);
  } else {
    const fallbackGun = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.1, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x24282e, metalness: 0.7, roughness: 0.38 })
    );
    rifleGroup.add(fallbackGun);
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.04, 0.82);
  rifleGroup.add(muzzle);

  const ejectionPort = new THREE.Object3D();
  ejectionPort.position.set(-0.05, 0.04, 0.12);
  rifleGroup.add(ejectionPort);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffe484,
    transparent: true,
    opacity: 0.92,
  });
  const muzzleFlashMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
  muzzleFlashMesh.scale.set(0.9, 0.9, 2.2);
  muzzleFlashMesh.visible = false;
  muzzle.add(muzzleFlashMesh);

  let muzzleLight = null;
  if (isLeader) {
    muzzleLight = new THREE.PointLight(0xffb84d, 0, 8);
    muzzle.add(muzzleLight);
  }

  // Setup skeletal AnimationMixer for Quaternius SWAT animations
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of animations) {
    const shortName = clip.name.includes('|') ? clip.name.split('|').pop() : clip.name;
    actions[shortName] = mixer.clipAction(clip);
  }

  const idleAction = actions.Idle_Gun_Pointing || actions.Idle_Gun || actions.Idle;
  const runAction = actions.Run_Shoot || actions.Run || actions.Walk;
  const shootAction = actions.Idle_Gun_Shoot || actions.Gun_Shoot;
  let currentAction = null;

  function fadeTo(nextAction, duration = 0.16) {
    if (!nextAction || nextAction === currentAction) return;
    nextAction.reset().fadeIn(duration).play();
    if (currentAction) currentAction.fadeOut(duration);
    currentAction = nextAction;
  }

  if (idleAction) {
    idleAction.play();
    currentAction = idleAction;
  }

  return {
    root,
    isGlbModel: true,
    weaponPivot,
    rifleGroup,
    muzzle,
    ejectionPort,
    recoil: 0,
    flashTimer: 0,
    shootAnimTimer: 0,
    triggerRecoil() {
      this.recoil = 1.0;
      this.flashTimer = 0.045;
      this.shootAnimTimer = 0.22;
      muzzleFlashMesh.visible = true;
      muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
      if (muzzleLight) muzzleLight.intensity = 3.2;
    },
    updateAnim(dt, speed, aimPitch) {
      if (this.recoil > 0) {
        this.recoil = Math.max(0, this.recoil - dt * 13);
      }
      if (this.flashTimer > 0) {
        this.flashTimer -= dt;
        if (this.flashTimer <= 0) {
          muzzleFlashMesh.visible = false;
          if (muzzleLight) muzzleLight.intensity = 0;
        }
      }
      if (this.shootAnimTimer > 0) {
        this.shootAnimTimer -= dt;
      }

      this.rifleGroup.position.z = 0.34 - this.recoil * 0.11;
      this.weaponPivot.rotation.x = -aimPitch - this.recoil * 0.08;

      if (speed > 0.25 && runAction) {
        fadeTo(runAction, 0.14);
        if (cape) cape.rotation.x = 0.32 + Math.sin(performance.now() * 0.015) * 0.12;
      } else if (this.shootAnimTimer > 0 && shootAction) {
        fadeTo(shootAction, 0.08);
        if (cape) cape.rotation.x = 0.16 + Math.sin(performance.now() * 0.004) * 0.04;
      } else if (idleAction) {
        fadeTo(idleAction, 0.18);
        if (cape) cape.rotation.x = 0.16 + Math.sin(performance.now() * 0.003) * 0.04;
      }

      mixer.update(dt);
    },
  };
}

export function createSoldierRig({ isLeader = false } = {}) {
  const glbRig = createGlbSoldierRig({ isLeader });
  if (glbRig) return glbRig;

  const root = new THREE.Group();

  const coatMat = getFabricMaterial(isLeader ? 0x263242 : 0x3b453c, 0.86);
  const armorMat = new THREE.MeshStandardMaterial({
    color: isLeader ? 0x1d232b : 0x2c332d,
    roughness: 0.55,
    metalness: 0.28,
  });
  const capeMat = getFabricMaterial(isLeader ? 0x9e211e : 0x2a5434, 0.88);
  capeMat.side = THREE.DoubleSide;

  const pantsMat = getFabricMaterial(0x4b4a44, 0.9);
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x241d17,
    roughness: 0.72,
    metalness: 0.12,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xdcb090,
    roughness: 0.74,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: isLeader ? 0x222933 : 0x333c33,
    roughness: 0.48,
    metalness: 0.32,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x111820,
    roughness: 0.18,
    metalness: 0.8,
  });
  const gunMetalMat = new THREE.MeshStandardMaterial({
    color: 0x24282e,
    roughness: 0.38,
    metalness: 0.72,
  });
  const gunGripMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1f,
    roughness: 0.82,
    metalness: 0.12,
  });

  function makeLeg(xOffset) {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.86, 0);
    root.add(leg);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 6, 8), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    leg.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), armorMat);
    kneePad.position.set(0, -0.4, 0.05);
    kneePad.scale.set(0.95, 1.0, 0.7);
    leg.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, 0.36, 8), bootMat);
    shin.position.y = -0.62;
    shin.castShadow = true;
    leg.add(shin);

    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.12, 5, 8), bootMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.8, 0.05);
    leg.add(boot);

    return leg;
  }

  const leftLeg = makeLeg(0.14);
  const rightLeg = makeLeg(-0.14);

  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.88, 0);
  root.add(upperBody);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.62, 12), coatMat);
  torso.scale.set(1.12, 1.0, 0.72);
  torso.position.y = 0.31;
  torso.castShadow = true;
  upperBody.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.3), armorMat);
  vest.position.set(0, 0.36, 0.01);
  vest.castShadow = true;
  upperBody.add(vest);

  [-0.12, 0, 0.12].forEach((px) => {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.07), coatMat);
    pouch.position.set(px, 0.24, 0.17);
    upperBody.add(pouch);
  });

  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.82, 2, 4), capeMat);
  cape.position.set(0, 0.24, -0.18);
  cape.rotation.x = 0.16;
  cape.castShadow = true;
  upperBody.add(cape);

  const pauldronMat = isLeader
    ? new THREE.MeshStandardMaterial({ color: 0xd9ad46, metalness: 0.62, roughness: 0.32 })
    : armorMat;
  [-0.26, 0.26].forEach((sx) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), pauldronMat);
    p.scale.set(1.0, 0.8, 1.15);
    p.position.set(sx, 0.56, 0);
    upperBody.add(p);
  });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 8), skinMat);
  neck.position.set(0, 0.66, 0);
  upperBody.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
  head.scale.set(0.92, 1.08, 0.98);
  head.position.set(0, 0.81, 0);
  head.castShadow = true;
  upperBody.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmet.position.set(0, 0.83, -0.01);
  helmet.castShadow = true;
  upperBody.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.08), visorMat);
  visor.position.set(0, 0.83, 0.13);
  upperBody.add(visor);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(-0.24, 0.48, 0.1);
  upperBody.add(weaponPivot);

  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 6, 8), coatMat);
  rightArm.rotation.x = Math.PI / 2;
  rightArm.position.set(0.02, -0.04, 0.18);
  weaponPivot.add(rightArm);

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.4, 6, 8), coatMat);
  leftArm.rotation.x = Math.PI / 2;
  leftArm.rotation.z = 0.42;
  leftArm.position.set(0.28, -0.06, 0.28);
  weaponPivot.add(leftArm);

  const rifleGroup = new THREE.Group();
  rifleGroup.position.set(0.04, 0.02, 0.36);
  weaponPivot.add(rifleGroup);

  const rifleModel = cloneRifleModel();
  if (rifleModel) {
    rifleGroup.add(rifleModel);
  } else {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.28), gunGripMat);
    stock.position.set(0, -0.015, -0.24);
    rifleGroup.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.095, 0.34), gunMetalMat);
    receiver.position.set(0, 0.01, 0.04);
    rifleGroup.add(receiver);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.055), gunGripMat);
    grip.position.set(0, -0.075, -0.06);
    grip.rotation.x = 0.25;
    rifleGroup.add(grip);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.19, 0.068), gunGripMat);
    mag.position.set(0, -0.11, 0.12);
    mag.rotation.x = -0.18;
    rifleGroup.add(mag);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.072, 0.32), gunGripMat);
    handguard.position.set(0, 0.015, 0.36);
    rifleGroup.add(handguard);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.32, 8), gunMetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.64);
    rifleGroup.add(barrel);

    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.07, 8), gunMetalMat);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.02, 0.81);
    rifleGroup.add(brake);

    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.055, 0.11), gunMetalMat);
    optic.position.set(0, 0.08, 0.05);
    rifleGroup.add(optic);
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, 0.86);
  rifleGroup.add(muzzle);

  const ejectionPort = new THREE.Object3D();
  ejectionPort.position.set(-0.04, 0.03, 0.08);
  rifleGroup.add(ejectionPort);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffe484,
    transparent: true,
    opacity: 0.92,
  });
  const muzzleFlashMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
  muzzleFlashMesh.scale.set(0.9, 0.9, 2.2);
  muzzleFlashMesh.visible = false;
  muzzle.add(muzzleFlashMesh);

  let muzzleLight = null;
  if (isLeader) {
    muzzleLight = new THREE.PointLight(0xffb84d, 0, 8);
    muzzle.add(muzzleLight);
  }

  return {
    root,
    leftLeg,
    rightLeg,
    upperBody,
    cape,
    weaponPivot,
    rifleGroup,
    muzzle,
    ejectionPort,
    recoil: 0,
    flashTimer: 0,
    walkPhase: 0,
    triggerRecoil() {
      this.recoil = 1.0;
      this.flashTimer = 0.045;
      muzzleFlashMesh.visible = true;
      muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
      if (muzzleLight) muzzleLight.intensity = 3.2;
    },
    updateAnim(dt, speed, aimPitch) {
      if (this.recoil > 0) {
        this.recoil = Math.max(0, this.recoil - dt * 13);
      }
      if (this.flashTimer > 0) {
        this.flashTimer -= dt;
        if (this.flashTimer <= 0) {
          muzzleFlashMesh.visible = false;
          if (muzzleLight) muzzleLight.intensity = 0;
        }
      }

      this.rifleGroup.position.z = 0.36 - this.recoil * 0.11;
      this.weaponPivot.rotation.x = -aimPitch - this.recoil * 0.08;

      if (speed > 0.2) {
        this.walkPhase += dt * 11;
        const s = Math.sin(this.walkPhase) * 0.55;
        this.leftLeg.rotation.x = s;
        this.rightLeg.rotation.x = -s;
        this.cape.rotation.x = 0.28 + Math.abs(s) * 0.22;
      } else {
        this.leftLeg.rotation.x *= 0.85;
        this.rightLeg.rotation.x *= 0.85;
        this.cape.rotation.x = 0.16 + Math.sin(performance.now() * 0.003) * 0.04;
      }
    },
  };
}
