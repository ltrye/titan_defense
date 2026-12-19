import * as THREE from 'three';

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

  spawnBoulder(startPos, targetPos, damage) {
    const mesh = new THREE.Mesh(this.boulderGeo, this.boulderMat);
    mesh.position.copy(startPos);
    mesh.castShadow = true;
    this.scene.add(mesh);

    // Compute parabolic velocity to land at targetPos in ~1.65s
    const flightTime = 1.65;
    const gravity = 28;
    const vx = (targetPos.x - startPos.x) / flightTime;
    const vz = (targetPos.z - startPos.z) / flightTime;
    const vy = (targetPos.y - startPos.y + 0.5 * gravity * flightTime * flightTime) / flightTime;

    this.boulders.push({
      mesh,
      vel: new THREE.Vector3(vx, vy, vz),
      gravity,
      damage,
      targetPos: targetPos.clone(),
      age: 0,
      maxAge: flightTime + 0.35,
    });
  }

  update(dt, onImpact) {
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      b.age += dt;
      b.vel.y -= b.gravity * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += 3.5 * dt;
      b.mesh.rotation.z += 2.2 * dt;

      // Impact when reaching wall plane or ground
      if (b.mesh.position.z <= 2.4 || b.mesh.position.y <= 1.2 || b.age >= b.maxAge) {
        onImpact(b.mesh.position.clone(), b.damage);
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
