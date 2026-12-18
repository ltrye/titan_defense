import * as THREE from 'three';

export function createSoldierRig({ isLeader = false } = {}) {
  const root = new THREE.Group();

  const coatMat = new THREE.MeshStandardMaterial({
    color: isLeader ? 0x2e3b4e : 0x454f44,
    roughness: 0.85,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: isLeader ? 0xa32622 : 0x2f5a38,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0xd8d0c0,
    roughness: 0.9,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x352418,
    roughness: 0.85,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe2b695,
    roughness: 0.8,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: isLeader ? 0x1e1a18 : 0x3a2b20,
    roughness: 0.9,
  });
  const rifleWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c381f,
    roughness: 0.8,
  });
  const rifleMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2c3035,
    roughness: 0.45,
    metalness: 0.65,
  });

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(0.14, 0.85, 0);
  root.add(leftLeg);
  const lThigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.2), pantsMat);
  lThigh.position.y = -0.22;
  lThigh.castShadow = true;
  leftLeg.add(lThigh);
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.42, 0.24), bootMat);
  lBoot.position.set(0, -0.64, 0.02);
  lBoot.castShadow = true;
  leftLeg.add(lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(-0.14, 0.85, 0);
  root.add(rightLeg);
  const rThigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.2), pantsMat);
  rThigh.position.y = -0.22;
  rThigh.castShadow = true;
  rightLeg.add(rThigh);
  const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.42, 0.24), bootMat);
  rBoot.position.set(0, -0.64, 0.02);
  rBoot.castShadow = true;
  rightLeg.add(rBoot);

  // Upper body (pitches with aim)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.88, 0);
  root.add(upperBody);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), coatMat);
  torso.position.y = 0.31;
  torso.castShadow = true;
  upperBody.add(torso);

  // Cloak / Cape on the back (-Z in local space; local +Z is forward)
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.06), capeMat);
  cape.position.set(0, 0.28, -0.17);
  cape.rotation.x = 0.14;
  cape.castShadow = true;
  upperBody.add(cape);

  // Leader shoulder gold crest
  if (isLeader) {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b84b, metalness: 0.6, roughness: 0.35 });
    [-0.27, 0.27].forEach((sx) => {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.32), goldMat);
      pauldron.position.set(sx, 0.58, 0);
      upperBody.add(pauldron);
    });
  }

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), skinMat);
  head.position.set(0, 0.8, 0);
  head.castShadow = true;
  upperBody.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), hairMat);
  hair.position.set(0, 0.94, -0.02);
  upperBody.add(hair);

  // Aiming Arms + Garrison Rifle (local +Z is forward)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(-0.24, 0.48, 0.1);
  upperBody.add(weaponPivot);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.45), coatMat);
  rightArm.position.set(0.02, -0.04, 0.18);
  weaponPivot.add(rightArm);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.5), coatMat);
  leftArm.position.set(0.34, -0.05, 0.25);
  leftArm.rotation.y = -0.45;
  weaponPivot.add(leftArm);

  const rifleGroup = new THREE.Group();
  rifleGroup.position.set(0.04, 0.02, 0.36);
  weaponPivot.add(rifleGroup);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.55), rifleWoodMat);
  stock.position.set(0, -0.02, -0.08);
  rifleGroup.add(stock);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.92, 6), rifleMetalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.03, 0.42);
  rifleGroup.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.03, 0.92);
  rifleGroup.add(muzzle);

  return {
    root,
    leftLeg,
    rightLeg,
    upperBody,
    cape,
    weaponPivot,
    rifleGroup,
    muzzle,
    recoil: 0,
    walkPhase: 0,
    triggerRecoil() {
      this.recoil = 1.0;
    },
    updateAnim(dt, speed, aimPitch) {
      if (this.recoil > 0) {
        this.recoil = Math.max(0, this.recoil - dt * 8.5);
      }
      this.rifleGroup.position.z = 0.36 - this.recoil * 0.16;
      this.weaponPivot.rotation.x = -aimPitch - this.recoil * 0.12;

      if (speed > 0.2) {
        this.walkPhase += dt * 11;
        const s = Math.sin(this.walkPhase) * 0.55;
        this.leftLeg.rotation.x = s;
        this.rightLeg.rotation.x = -s;
        this.cape.rotation.x = 0.28 + Math.abs(s) * 0.2;
      } else {
        this.leftLeg.rotation.x *= 0.85;
        this.rightLeg.rotation.x *= 0.85;
        this.cape.rotation.x = 0.14 + Math.sin(performance.now() * 0.003) * 0.04;
      }
    },
  };
}
