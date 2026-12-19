import * as THREE from 'three';
import { WORLD } from '../config/constants.js';
import { createSoldierRig } from './soldierRig.js';

export class PlayerController {
  constructor(scene, camera, canvas) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;

    this.wallHeight = WORLD.WALL_HEIGHT;
    this.rig = createSoldierRig({ isLeader: true });
    this.rig.root.position.set(0, this.wallHeight, 0.6);
    scene.add(this.rig.root);

    // Yaw = 0 faces +Z (toward battlefield)
    this.yaw = 0;
    this.pitch = -0.05;
    this.isZooming = false;
    this.isFiring = false;
    this.isPointerLocked = false;
    this._ignoreMouseUntil = 0;
    this.cameraShake = 0;

    // Weapon runtime state
    this.ammo = 30;
    this.fireCooldown = 0;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.bloom = 0; // 0..1 dynamic spread from continuous fire
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.fovKick = 0;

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
      const locked = document.pointerLockElement === this.canvas;
      if (locked && !this.isPointerLocked) {
        // Discard initial cursor-recenter warp spikes right after acquiring pointer lock
        this._ignoreMouseUntil = performance.now() + 60;
      }
      this.isPointerLocked = locked;
      if (!this.isPointerLocked) {
        this.isFiring = false;
        this.isZooming = false;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked) return;
      if (performance.now() < this._ignoreMouseUntil) return;

      const mx = e.movementX || 0;
      const my = e.movementY || 0;

      // Reject Chromium/OS Pointer Lock warp spikes that cause sudden 180-degree jumps
      const MAX_VALID_DELTA = 220;
      if (Math.abs(mx) > MAX_VALID_DELTA || Math.abs(my) > MAX_VALID_DELTA) {
        return;
      }

      const clampedX = Math.max(-100, Math.min(100, mx));
      const clampedY = Math.max(-100, Math.min(100, my));

      const sens = this.isZooming ? 0.0011 : 0.002;
      this.yaw -= clampedX * sens;
      this.pitch -= clampedY * sens;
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
    if (!this.canvas.requestPointerLock) return;
    try {
      // Request raw unadjusted mouse movement to avoid OS acceleration & warp glitches
      const promise = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          this.canvas.requestPointerLock();
        });
      }
    } catch {
      this.canvas.requestPointerLock();
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  setWallHeight(h) {
    this.wallHeight = h;
    this.rig.root.position.y = h;
  }

  reset(stats) {
    this._lastStats = stats;
    this.wallHeight = stats?.wallHeight || WORLD.WALL_HEIGHT;
    this.rig.root.position.set(0, this.wallHeight, 0.6);
    this.yaw = 0;
    this.pitch = -0.05;
    this.ammo = stats.magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.bloom = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.fovKick = 0;
    this.cameraShake = 0;
  }

  rebuildRig() {
    const pos = this.rig.root.position.clone();
    const rotY = this.rig.root.rotation.y;
    const vis = this.rig.root.visible;
    this.scene.remove(this.rig.root);
    this.rig = createSoldierRig({ isLeader: true });
    this.rig.root.position.copy(pos);
    this.rig.root.rotation.y = rotY;
    this.rig.root.visible = vis;
    this.scene.add(this.rig.root);
  }

  addCameraShake(amount) {
    this.cameraShake = Math.min(1.35, this.cameraShake + amount);
  }

  addFovKick(deg) {
    this.fovKick = Math.min(6.5, this.fovKick + deg);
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

  getEjectionWorldPos(out = new THREE.Vector3()) {
    return this.rig.ejectionPort.getWorldPosition(out);
  }

  getRightDir(out = new THREE.Vector3()) {
    return out.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
  }

  getAimRay() {
    // Apply subtle realistic full-auto spread cone (tighter while ADS/zooming)
    const baseSpread = this.activeZoom ? 0.0022 : 0.0065;
    const bloomSpread = this.bloom * (this.activeZoom ? 0.01 : 0.024);
    const totalSpread = baseSpread + bloomSpread;

    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * totalSpread;
    const ndcX = Math.cos(angle) * radius;
    const ndcY = Math.sin(angle) * radius;

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    return this.raycaster;
  }

  update(dt, stats, { onFire, onReloadStart, isActive, touchInput = null, autoFireTrigger = false }) {
    this._lastStats = stats;

    // Effective zoom combines desktop RMB and mobile ZOOM toggle
    const zooming = this.isZooming || Boolean(touchInput?.isZooming);
    this.activeZoom = zooming;

    // Apply mobile touch drag-to-aim deltas
    if (isActive && touchInput) {
      const { dx, dy } = touchInput.consumeLookDelta();
      if (dx !== 0 || dy !== 0) {
        const touchSens = zooming ? 0.0026 : 0.0052;
        this.yaw -= dx * touchSens;
        this.pitch -= dy * touchSens;
        this.pitch = Math.max(-0.85, Math.min(0.82, this.pitch));
      }
    }

    // Movement along the wall parapet (WASD + mobile virtual joystick)
    let moveSpeed = 0;
    if (isActive) {
      const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const move = new THREE.Vector3();

      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

      if (touchInput && (Math.abs(touchInput.moveX) > 0.08 || Math.abs(touchInput.moveY) > 0.08)) {
        move.addScaledVector(right, touchInput.moveX);
        move.addScaledVector(forward, touchInput.moveY);
      }

      const moveLen = move.length();
      if (moveLen > 0.01) {
        const clampedFactor = Math.min(1, moveLen);
        move.normalize().multiplyScalar(stats.moveSpeed * clampedFactor * dt);
        this.rig.root.position.add(move);
        moveSpeed = stats.moveSpeed * clampedFactor;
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
      this.rig.root.position.y = this.wallHeight;
    }

    // Smoothly recover recoil, bloom, & FOV punch between shots
    this.bloom = Math.max(0, this.bloom - dt * 2.5);
    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 12);
    this.recoilYaw += (0 - this.recoilYaw) * Math.min(1, dt * 12);
    this.fovKick += (0 - this.fovKick) * Math.min(1, dt * 14);

    // Reloading
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo = stats.magSize;
      }
    }

    // Full-auto continuous firing (mouse LMB, mobile FIRE button, or mobile AUTO-FIRE on target)
    const firingNow = this.isFiring || Boolean(touchInput?.isFiring) || autoFireTrigger;
    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }
    if (isActive && firingNow && !this.isReloading && this.fireCooldown <= 0) {
      if (this.ammo > 0) {
        this.ammo -= 1;
        this.fireCooldown = stats.fireInterval;
        this.rig.triggerRecoil();

        // Tactile punchy assault rifle recoil + snappy FOV kick
        const kickScale = zooming ? 0.52 : 1.0;
        this.recoilPitch = Math.min(0.075, this.recoilPitch + 0.013 * kickScale);
        this.recoilYaw += (Math.random() - 0.5) * 0.009 * kickScale;
        this.bloom = Math.min(1.0, this.bloom + (zooming ? 0.1 : 0.16));
        this.addCameraShake(zooming ? 0.12 : 0.18);
        this.addFovKick(zooming ? 0.65 : 1.25);

        onFire?.();
        if (this.ammo === 0) {
          this.startReload(stats, onReloadStart);
        }
      } else {
        this.startReload(stats, onReloadStart);
      }
    }

    const effectiveYaw = this.yaw + this.recoilYaw;
    const effectivePitch = Math.max(-0.85, Math.min(0.84, this.pitch + this.recoilPitch));

    // Rotate leader to match aim yaw
    this.rig.root.rotation.y = effectiveYaw;
    this.rig.updateAnim(dt, moveSpeed, effectivePitch);

    // Third-person over-the-shoulder camera with FOV kickback
    const targetFov = (zooming ? 35 : 62) + this.fovKick;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 16);
    this.camera.updateProjectionMatrix();

    const pos = this.rig.root.position;
    const shoulderDist = zooming ? 2.5 : 4.5;
    const shoulderRight = zooming ? 0.72 : 1.05;
    const shoulderHeight = zooming ? 2.05 : 2.35;

    const lookDir = new THREE.Vector3(
      Math.sin(effectiveYaw) * Math.cos(effectivePitch),
      Math.sin(effectivePitch),
      Math.cos(effectiveYaw) * Math.cos(effectivePitch)
    ).normalize();

    const rightVec = new THREE.Vector3(-Math.cos(effectiveYaw), 0, Math.sin(effectiveYaw));

    const camPos = new THREE.Vector3(pos.x, pos.y + shoulderHeight, pos.z)
      .addScaledVector(rightVec, shoulderRight)
      .addScaledVector(lookDir, -shoulderDist);

    // Keep camera above wall parapet floor
    camPos.y = Math.max(WORLD.WALL_HEIGHT + 0.9, camPos.y);

    // Trauma-squared organic camera shake (scaled to 50% intensity for comfortable readability)
    let shakeRoll = 0;
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.5);
      const shakePower = this.cameraShake * this.cameraShake;
      const t = performance.now() * 0.048;
      camPos.x += Math.sin(t * 1.7) * shakePower * 0.22;
      camPos.y += Math.cos(t * 2.3) * shakePower * 0.21;
      shakeRoll = Math.sin(t * 1.3) * shakePower * 0.016;
    }

    this.camera.position.copy(camPos);
    const lookTarget = camPos.clone().addScaledVector(lookDir, 60);
    this.camera.lookAt(lookTarget);
    if (shakeRoll !== 0) {
      this.camera.rotateZ(shakeRoll);
    }
  }
}
