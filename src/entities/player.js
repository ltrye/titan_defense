import * as THREE from 'three';
import { WORLD } from '../config/constants.js';
import { createSoldierRig } from './soldierRig.js';

export class PlayerController {
  constructor(scene, camera, canvas) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;

    this.rig = createSoldierRig({ isLeader: true });
    this.rig.root.position.set(0, WORLD.WALL_HEIGHT, 0.6);
    scene.add(this.rig.root);

    // Yaw = 0 faces +Z (toward battlefield)
    this.yaw = 0;
    this.pitch = -0.05;
    this.isZooming = false;
    this.isFiring = false;
    this.isPointerLocked = false;
    this.cameraShake = 0;

    // Weapon runtime state
    this.ammo = 12;
    this.fireCooldown = 0;
    this.isReloading = false;
    this.reloadTimer = 0;

    this.keys = new Set();
    this.raycaster = new THREE.Raycaster();

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyR') {
        this.startReload(this._lastStats);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      if (!this.isPointerLocked) {
        this.isFiring = false;
        this.isZooming = false;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked) return;
      const sens = this.isZooming ? 0.0011 : 0.0021;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = Math.max(-0.85, Math.min(0.82, this.pitch));
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.isFiring = true;
      if (e.button === 2) this.isZooming = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.isFiring = false;
      if (e.button === 2) this.isZooming = false;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  requestPointerLock() {
    if (this.canvas.requestPointerLock) {
      this.canvas.requestPointerLock();
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  reset(stats) {
    this._lastStats = stats;
    this.rig.root.position.set(0, WORLD.WALL_HEIGHT, 0.6);
    this.yaw = 0;
    this.pitch = -0.05;
    this.ammo = stats.magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.cameraShake = 0;
  }

  addCameraShake(amount) {
    this.cameraShake = Math.min(1.1, this.cameraShake + amount);
  }

  startReload(stats, onReloadStart) {
    if (!stats || this.isReloading || this.ammo >= stats.magSize) return;
    this.isReloading = true;
    this.reloadTimer = stats.reloadTime;
    onReloadStart?.();
  }

  getMuzzleWorldPos(out = new THREE.Vector3()) {
    return this.rig.muzzle.getWorldPosition(out);
  }

  getAimRay() {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    return this.raycaster;
  }

  update(dt, stats, { onFire, onReloadStart, isActive }) {
    this._lastStats = stats;

    // Movement along the wall parapet
    let moveSpeed = 0;
    if (isActive) {
      const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const move = new THREE.Vector3();

      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(stats.moveSpeed * dt);
        this.rig.root.position.add(move);
        moveSpeed = stats.moveSpeed;
      }

      // Clamp to wall top walkway
      this.rig.root.position.x = Math.max(
        -WORLD.WALL_WALK_X_LIMIT,
        Math.min(WORLD.WALL_WALK_X_LIMIT, this.rig.root.position.x)
      );
      this.rig.root.position.z = Math.max(
        WORLD.WALL_WALK_Z_MIN,
        Math.min(WORLD.WALL_WALK_Z_MAX, this.rig.root.position.z)
      );
      this.rig.root.position.y = WORLD.WALL_HEIGHT;
    }

    // Rotate leader to match aim yaw
    this.rig.root.rotation.y = this.yaw;
    this.rig.updateAnim(dt, moveSpeed, this.pitch);

    // Reloading
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo = stats.magSize;
      }
    }

    // Firing
    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }
    if (isActive && this.isFiring && !this.isReloading && this.fireCooldown <= 0) {
      if (this.ammo > 0) {
        this.ammo -= 1;
        this.fireCooldown = stats.fireInterval;
        this.rig.triggerRecoil();
        this.addCameraShake(0.08);
        onFire?.();
        if (this.ammo === 0) {
          this.startReload(stats, onReloadStart);
        }
      } else {
        this.startReload(stats, onReloadStart);
      }
    }

    // Third-person over-the-shoulder camera
    const targetFov = this.isZooming ? 34 : 60;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
    this.camera.updateProjectionMatrix();

    const pos = this.rig.root.position;
    const shoulderDist = this.isZooming ? 2.5 : 4.5;
    const shoulderRight = this.isZooming ? 0.72 : 1.05;
    const shoulderHeight = this.isZooming ? 2.05 : 2.35;

    const lookDir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();

    const rightVec = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));

    const camPos = new THREE.Vector3(pos.x, pos.y + shoulderHeight, pos.z)
      .addScaledVector(rightVec, shoulderRight)
      .addScaledVector(lookDir, -shoulderDist);

    // Keep camera above wall parapet floor
    camPos.y = Math.max(WORLD.WALL_HEIGHT + 0.9, camPos.y);

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
      const s = this.cameraShake * 0.25;
      camPos.x += (Math.random() - 0.5) * s;
      camPos.y += (Math.random() - 0.5) * s;
    }

    this.camera.position.copy(camPos);
    const lookTarget = camPos.clone().addScaledVector(lookDir, 60);
    this.camera.lookAt(lookTarget);
  }
}
