import * as THREE from 'three';
import { BASE_STATS, WORLD } from '../config/constants.js';
import { createSoldierRig } from './soldierRig.js';

export class SquadManager {
  constructor(scene) {
    this.scene = scene;
    this.soldiers = [];
    this.wallHeight = WORLD.WALL_HEIGHT;
  }

  setWallHeight(h) {
    this.wallHeight = h;
    for (const s of this.soldiers) {
      s.rig.root.position.y = h;
    }
  }

  setSoldierCount(count) {
    // Clear old soldiers
    for (const s of this.soldiers) {
      this.scene.remove(s.rig.root);
    }
    this.soldiers = [];

    // Distribute riflemen symmetrically along the wall parapet, leaving center clear for player
    const spread = Math.min(40, 14 + count * 3.4);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      let x = -spread + t * spread * 2;
      if (Math.abs(x) < 3.2) x += x >= 0 ? 3.5 : -3.5;

      const rig = createSoldierRig({ isLeader: false });
      rig.root.position.set(x, this.wallHeight, 1.35 + (i % 2) * 0.3);
      this.scene.add(rig.root);

      this.soldiers.push({
        rig,
        fireTimer: Math.random() * BASE_STATS.SOLDIER_FIRE_INTERVAL,
        yaw: 0,
        pitch: 0,
      });
    }
  }

  update(dt, titans, stats, { onSoldierShot }) {
    const aliveTitans = titans.filter((t) => t.alive);
    const targetPos = new THREE.Vector3();
    const muzzlePos = new THREE.Vector3();

    for (const soldier of this.soldiers) {
      soldier.fireTimer -= dt;

      if (aliveTitans.length === 0) {
        soldier.rig.updateAnim(dt, 0, 0);
        continue;
      }

      // Pick nearest titan within range
      let best = null;
      let bestDist = stats.soldierRange;
      for (const titan of aliveTitans) {
        const d = soldier.rig.root.position.distanceTo(titan.root.position);
        if (d < bestDist) {
          bestDist = d;
          best = titan;
        }
      }

      if (!best) {
        soldier.rig.updateAnim(dt, 0, 0);
        continue;
      }

      best.getAimCenter(targetPos);
      const from = soldier.rig.root.position;
      const dx = targetPos.x - from.x;
      const dy = targetPos.y - (from.y + 1.4);
      const dz = targetPos.z - from.z;
      const horiz = Math.hypot(dx, dz) || 1;

      const desiredYaw = Math.atan2(dx, dz);
      const desiredPitch = Math.atan2(dy, horiz);

      soldier.yaw += (desiredYaw - soldier.yaw) * Math.min(1, dt * 6);
      soldier.pitch += (desiredPitch - soldier.pitch) * Math.min(1, dt * 6);

      soldier.rig.root.rotation.y = soldier.yaw;
      soldier.rig.updateAnim(dt, 0, soldier.pitch);

      if (soldier.fireTimer <= 0) {
        soldier.fireTimer = stats.soldierFireInterval * (0.8 + Math.random() * 0.45);
        soldier.rig.triggerRecoil();
        soldier.rig.muzzle.getWorldPosition(muzzlePos);

        // Add slight spread to hit point
        const hitPoint = targetPos.clone().add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 3.0,
            (Math.random() - 0.5) * 3.0,
            (Math.random() - 0.5) * 1.5
          )
        );
        onSoldierShot(best, muzzlePos.clone(), hitPoint, stats.soldierDamage);
      }
    }
  }
}
