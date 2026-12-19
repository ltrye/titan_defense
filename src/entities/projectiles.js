import * as THREE from 'three';
import { cloneBoulderModel } from '../engine/modelLoader.js';

export class ProjectileManager {
  constructor(scene) {
    this.scene = scene;
    this.boulders = [];
    this.boulderGeo = new THREE.DodecahedronGeometry(2.85, 1);
    this.boulderMat = new THREE.MeshStandardMaterial({
      color: 0x625a52,
      roughness: 0.92,
      flatShading: true,
    });
  }

  spawnBoulder(startPos, targetPos, damage, targetKind = 'wall') {
    const mesh = cloneBoulderModel(2.85) || new THREE.Mesh(this.boulderGeo, this.boulderMat);
    mesh.position.copy(startPos);
    mesh.castShadow = true;
    this.scene.add(mesh);

    // Compute parabolic velocity to land at targetPos
    const dist = startPos.distanceTo(targetPos);
    const flightTime = Math.max(0.85, Math.min(1.65, dist / 52));
    const gravity = 28;
    const vx = (targetPos.x - startPos.x) / flightTime;
    const vz = (targetPos.z - startPos.z) / flightTime;
    const vy = (targetPos.y - startPos.y + 0.5 * gravity * flightTime * flightTime) / flightTime;

    this.boulders.push({
      mesh,
      vel: new THREE.Vector3(vx, vy, vz),
      gravity,
      damage,
      targetKind,
      targetPos: targetPos.clone(),
      age: 0,
      maxAge: flightTime + 0.5,
    });
  }

  update(dt, onImpact, boneTarget = null) {
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      b.age += dt;
      b.vel.y -= b.gravity * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += 3.5 * dt;
      b.mesh.rotation.z += 2.2 * dt;

      // Check direct hit against active Bone Titan on the battlefield
      if (boneTarget && b.age > 0.15) {
        const dx = b.mesh.position.x - boneTarget.position.x;
        const dz = b.mesh.position.z - boneTarget.position.z;
        const horizDist = Math.hypot(dx, dz);
        if (horizDist < 12.5 && b.mesh.position.y >= 1 && b.mesh.position.y <= boneTarget.height * 0.98) {
          onImpact(b.mesh.position.clone(), b.damage, 'bone_titan');
          this.scene.remove(b.mesh);
          this.boulders.splice(i, 1);
          continue;
        }
      }

      // Impact with wall parapet
      if (b.mesh.position.z <= 3.2) {
        onImpact(b.mesh.position.clone(), b.damage, 'wall');
        this.scene.remove(b.mesh);
        this.boulders.splice(i, 1);
        continue;
      }

      // Impact with battlefield ground (e.g. dodged boulder aimed at Bone Titan)
      if (b.mesh.position.y <= 1.4 || b.age >= b.maxAge) {
        const hitKind = b.targetKind === 'wall' ? 'wall' : 'ground';
        onImpact(b.mesh.position.clone(), hitKind === 'ground' ? 0 : b.damage, hitKind);
        this.scene.remove(b.mesh);
        this.boulders.splice(i, 1);
      }
    }
  }

  clear() {
    for (const b of this.boulders) {
      this.scene.remove(b.mesh);
    }
    this.boulders = [];
  }
}
