import * as THREE from 'three';
import { WORLD, ODM_GEAR } from '../config/constants.js';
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
    this.isGrapplingInput = false;
    this.isFiring = false;
    this.isZooming = false;
    this.isPointerLocked = false;
    this._ignoreMouseUntil = 0;
    this.cameraShake = 0;
    this.fovKick = 0;

    // ODM Grapple & Aerial Flight physics state
    this.velocity = new THREE.Vector3();
    this.onGround = true;
    this.isGrappling = false;
    this.grapplePoint = new THREE.Vector3();
    this.grappleTargetPreview = null; // { pos, kind } for HUD & 3D lock ring
    this.ropeLength = 0;
    this.gasBoostCooldown = 0;
    this.speed = 0;

    // Twin-Blade Slash state
    this.slashCooldown = 0;
    this.slashAnimTimer = 0;
    this.slashSide = 1;
    this._slashRequested = false;

    // Legacy HUD compatibility fields
    this.ammo = 30;
    this.isReloading = false;
    this.reloadTimer = 0;

    this.keys = new Set();
    this.raycaster = new THREE.Raycaster();

    // Attach ODM Grapple Suit visuals (hip canisters, twin blades, slash arc, cable, lock ring)
    this._attachOdmGearVisuals();
    this._createCableAndReticle();
    this._bindEvents();
  }

  _attachOdmGearVisuals() {
    const suitGroup = new THREE.Group();
    suitGroup.name = 'OdmSuitGear';

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xd4dde6,
      metalness: 0.82,
      roughness: 0.22,
    });
    const canisterMat = new THREE.MeshStandardMaterial({
      color: 0x3b444f,
      metalness: 0.72,
      roughness: 0.35,
    });
    const bladeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xeef8ff,
      metalness: 0.9,
      roughness: 0.15,
      emissive: new THREE.Color(0x38b6ff),
      emissiveIntensity: 0.28,
    });

    // Dual hip ODM gas & winch canisters
    for (const side of [-1, 1]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.72), canisterMat);
      box.position.set(side * 0.34, 0.96, -0.04);
      box.rotation.x = 0.14;
      box.castShadow = true;
      suitGroup.add(box);

      // Twin ultrahard steel blades held ready at sides
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 1.38), bladeGlowMat);
      blade.position.set(side * 0.48, 1.12, 0.56);
      blade.rotation.y = side * -0.18;
      blade.castShadow = true;
      suitGroup.add(blade);
    }

    // Sweeping Twin-Blade Slash Arc VFX (flashes bright cyan-white on LMB slash)
    const arcGeo = new THREE.RingGeometry(1.4, 3.6, 20, 1, -Math.PI * 0.42, Math.PI * 0.84);
    this._slashArcMat = new THREE.MeshBasicMaterial({
      color: 0x9be8ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this._slashArcMesh = new THREE.Mesh(arcGeo, this._slashArcMat);
    this._slashArcMesh.position.set(0, 1.25, 1.6);
    this._slashArcMesh.rotation.x = Math.PI / 2;
    this._slashArcMesh.visible = false;
    suitGroup.add(this._slashArcMesh);

    this.rig.root.add(suitGroup);
    this._odmGearGroup = suitGroup;
    if (this.rig.rifleGroup) {
      this.rig.rifleGroup.visible = false;
    }
  }

  _createCableAndReticle() {
    // Steel grapple anchor cable
    const cableGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const cableMat = new THREE.LineBasicMaterial({
      color: 0xdce8f5,
      transparent: true,
      opacity: 0.92,
    });
    this._cableLine = new THREE.Line(cableGeo, cableMat);
    this._cableLine.frustumCulled = false;
    this._cableLine.visible = false;
    this.scene.add(this._cableLine);

    // 3D cyan lock-on ring showing which Titan Tree / Titan point will be anchored
    const ringGeo = new THREE.RingGeometry(1.1, 1.65, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4ef2ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthTest: false,
    });
    this._anchorReticle = new THREE.Mesh(ringGeo, ringMat);
    this._anchorReticle.renderOrder = 15;
    this._anchorReticle.visible = false;
    this.scene.add(this._anchorReticle);
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space' && this.isPointerLocked) {
        e.preventDefault();
        this._triggerJumpOrGasBoost();
      }
      if (e.code === 'KeyE') {
        this.isGrapplingInput = true;
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE') {
        this.isGrapplingInput = false;
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (locked && !this.isPointerLocked) {
        this._ignoreMouseUntil = performance.now() + 60;
      }
      this.isPointerLocked = locked;
      if (!this.isPointerLocked) {
        this.isFiring = false;
        this.isGrapplingInput = false;
        this.isZooming = false;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked) return;
      if (performance.now() < this._ignoreMouseUntil) return;

      const mx = e.movementX || 0;
      const my = e.movementY || 0;

      const MAX_VALID_DELTA = 220;
      if (Math.abs(mx) > MAX_VALID_DELTA || Math.abs(my) > MAX_VALID_DELTA) return;

      const clampedX = Math.max(-100, Math.min(100, mx));
      const clampedY = Math.max(-100, Math.min(100, my));

      const sens = 0.0021;
      this.yaw -= clampedX * sens;
      this.pitch -= clampedY * sens;
      this.pitch = Math.max(-1.05, Math.min(1.05, this.pitch));
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.isFiring = true;
        this._slashRequested = true;
      }
      if (e.button === 2) {
        this.isGrapplingInput = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.isFiring = false;
      if (e.button === 2) this.isGrapplingInput = false;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _triggerJumpOrGasBoost() {
    if (this.onGround) {
      this.velocity.y = 22;
      this.onGround = false;
      this.addFovKick(2.5);
      this._pendingGasBoostVfx = true;
      return;
    }
    if (this.gasBoostCooldown <= 0) {
      const lookDir = this.getLookDir();
      const boostVel = lookDir.multiplyScalar(ODM_GEAR.GAS_BOOST_SPEED);
      boostVel.y = Math.max(boostVel.y, 14);
      this.velocity.lerp(boostVel, 0.72);
      this.gasBoostCooldown = ODM_GEAR.GAS_BOOST_COOLDOWN;
      this.addFovKick(4.5);
      this.addCameraShake(0.22);
      this._pendingGasBoostVfx = true;
    }
  }

  requestPointerLock() {
    if (!this.canvas.requestPointerLock) return;
    try {
      const promise = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => this.canvas.requestPointerLock());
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
    const wasOnWall = this.onGround && Math.abs(this.rig.root.position.z) <= 4.2;
    this.wallHeight = h;
    if (wasOnWall) {
      this.rig.root.position.y = h;
    }
  }

  reset(stats) {
    this._lastStats = stats;
    this.wallHeight = stats?.wallHeight || WORLD.WALL_HEIGHT;
    this.rig.root.position.set(0, this.wallHeight, 0.6);
    this.velocity.set(0, 0, 0);
    this.onGround = true;
    this.isGrappling = false;
    this.isGrapplingInput = false;
    this.grappleTargetPreview = null;
    this.yaw = 0;
    this.pitch = -0.05;
    this.slashCooldown = 0;
    this.slashAnimTimer = 0;
    this.gasBoostCooldown = 0;
    this.fovKick = 0;
    this.cameraShake = 0;
    this._cableLine.visible = false;
    this._anchorReticle.visible = false;

    // Immediately snap camera behind player on reset so Play never lingers on the Title Showcase angle
    this.camera.position.set(0.85, this.wallHeight + 2.15, -3.8);
    this.camera.lookAt(0, this.wallHeight + 1.5, 45);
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
    this._attachOdmGearVisuals();
    this.scene.add(this.rig.root);
  }

  addCameraShake(amount) {
    this.cameraShake = Math.min(1.35, this.cameraShake + amount);
  }

  addFovKick(deg) {
    this.fovKick = Math.min(8.5, this.fovKick + deg);
  }

  startReload() {
    // ODM Twin-Blades don't need magazine reload
  }

  getLookDir(out = new THREE.Vector3()) {
    return out
      .set(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      )
      .normalize();
  }

  getRightDir(out = new THREE.Vector3()) {
    return out.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
  }

  getMuzzleWorldPos(out = new THREE.Vector3()) {
    return out.copy(this.rig.root.position).add(new THREE.Vector3(0, 1.25, 0));
  }

  _findBestAnchor(treeAnchors, titans) {
    const origin = this.rig.root.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    const lookDir = this.getLookDir();
    const maxRange = ODM_GEAR.GRAPPLE_RANGE;

    let best = null;
    let bestScore = -Infinity;

    const consider = (x, y, z, kind, bonus = 0) => {
      const dx = x - origin.x;
      const dy = y - origin.y;
      const dz = z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 6 || dist > maxRange) return;
      const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) / dist;
      if (dot < 0.62) return; // Generous Spider-Man aim-assist cone (~51 deg)
      const score = dot * 120 - dist * 0.22 + bonus;
      if (score > bestScore) {
        bestScore = score;
        best = { pos: new THREE.Vector3(x, y, z), kind };
      }
    };

    // 1. Towering Titan Trees (primary swing anchors!)
    if (treeAnchors) {
      for (const a of treeAnchors) {
        consider(a.x, a.y, a.z, 'tree', 8);
      }
    }

    // 2. Active Titans (upper torso / shoulders / weak point — lets you zip straight in to slash!)
    if (titans) {
      for (const t of titans) {
        if (!t.alive) continue;
        const tp = t.root.position;
        consider(tp.x, t.config.height * 0.72, tp.z, 'titan', 14);
        if (t.weakPointActive && t.rig.weakPoint?.group) {
          const wp = new THREE.Vector3();
          t.rig.weakPoint.group.getWorldPosition(wp);
          consider(wp.x, wp.y, wp.z, 'weakpoint', 24);
        }
      }
    }

    // 3. Wall parapet anchors (lets you zip back up onto the Wall anytime!)
    for (let wx = -50; wx <= 50; wx += 14) {
      consider(wx, this.wallHeight + 1.2, 2.8, 'wall', 2);
    }

    return best;
  }

  update(
    dt,
    stats,
    {
      onSlash,
      onGasBoost,
      onGrappleAttach,
      isActive,
      touchInput = null,
      treeAnchors = [],
      titans = [],
    }
  ) {
    this._lastStats = stats;

    // Mobile touch drag-to-aim
    if (isActive && touchInput) {
      const { dx, dy } = touchInput.consumeLookDelta();
      if (dx !== 0 || dy !== 0) {
        this.yaw -= dx * 0.0052;
        this.pitch -= dy * 0.0052;
        this.pitch = Math.max(-1.05, Math.min(1.05, this.pitch));
      }
    }

    if (this.gasBoostCooldown > 0) this.gasBoostCooldown = Math.max(0, this.gasBoostCooldown - dt);
    if (this.slashCooldown > 0) this.slashCooldown = Math.max(0, this.slashCooldown - dt);

    // Emit gas boost steam puff if triggered
    if (this._pendingGasBoostVfx) {
      this._pendingGasBoostVfx = false;
      onGasBoost?.(this.rig.root.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
    }

    // Update slash arc animation
    if (this.slashAnimTimer > 0) {
      this.slashAnimTimer = Math.max(0, this.slashAnimTimer - dt);
      const p = this.slashAnimTimer / 0.18;
      this._slashArcMesh.visible = p > 0;
      this._slashArcMat.opacity = p * 0.85;
      this._slashArcMesh.rotation.z = this.slashSide * (0.45 - (1 - p) * 1.4);
      this._slashArcMesh.scale.setScalar(0.85 + (1 - p) * 0.65);
    } else if (this._slashArcMesh) {
      this._slashArcMesh.visible = false;
    }

    const wantsGrapple = isActive && (this.isGrapplingInput || Boolean(touchInput?.isZooming));
    const bestAnchor = isActive ? this._findBestAnchor(treeAnchors, titans) : null;
    this.grappleTargetPreview = bestAnchor;

    // Manage grapple attach / release
    if (wantsGrapple) {
      if (!this.isGrappling && bestAnchor) {
        this.isGrappling = true;
        this.grapplePoint.copy(bestAnchor.pos);
        this.ropeLength = this.rig.root.position.distanceTo(this.grapplePoint);
        this.onGround = false;
        // Immediate heroic upward/forward tug on hook attach!
        const toAnchor = this.grapplePoint.clone().sub(this.rig.root.position).normalize();
        this.velocity.addScaledVector(toAnchor, 14);
        this.velocity.y = Math.max(this.velocity.y, 8);
        this.addFovKick(3.2);
        onGrappleAttach?.(this.grapplePoint.clone());
      }
    } else {
      this.isGrappling = false;
    }

    // Horizontal directional input (WASD + mobile joystick)
    const forwardXZ = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const rightXZ = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const inputDir = new THREE.Vector3();

    if (isActive) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputDir.add(forwardXZ);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputDir.sub(forwardXZ);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputDir.add(rightXZ);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputDir.sub(rightXZ);

      if (touchInput && (Math.abs(touchInput.moveX) > 0.08 || Math.abs(touchInput.moveY) > 0.08)) {
        inputDir.addScaledVector(rightXZ, touchInput.moveX);
        inputDir.addScaledVector(forwardXZ, touchInput.moveY);
      }
      if (inputDir.lengthSq() > 1) inputDir.normalize();
    }

    const pos = this.rig.root.position;
    let moveSpeed = 0;

    if (this.isGrappling) {
      // Spider-Man / ODM pendulum swing + reel-in physics!
      const toAnchor = this.grapplePoint.clone().sub(pos);
      const dist = Math.max(1.0, toAnchor.length());
      const dirToAnchor = toAnchor.multiplyScalar(1 / dist);

      const reelMult = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.45 : 1.0;
      const reelForce = (stats.odmReelSpeed || ODM_GEAR.REEL_ACCEL) * reelMult;
      this.velocity.addScaledVector(dirToAnchor, reelForce * dt);

      // Swing steering with WASD around the anchor
      if (inputDir.lengthSq() > 0.01) {
        this.velocity.addScaledVector(inputDir, ODM_GEAR.SWING_STEER_ACCEL * dt);
      }

      // Gravity creates natural pendulum arc
      this.velocity.y -= ODM_GEAR.GRAVITY * 0.72 * dt;

      // Keep rope taut as you swing past the anchor
      const radialSpeed = this.velocity.dot(dirToAnchor);
      if (dist > this.ropeLength && radialSpeed < 0) {
        this.velocity.addScaledVector(dirToAnchor, -radialSpeed * 0.85);
      }
      this.ropeLength = Math.min(this.ropeLength, dist);

      // Auto-release gently when arriving right next to anchor so you vault cleanly over it
      if (dist < 4.8) {
        this.isGrappling = false;
        this.velocity.y = Math.max(this.velocity.y, 12);
      }
    } else if (this.onGround) {
      // Ground / Wall Parapet walking
      const walkSpeed = stats.moveSpeed || 14.0;
      this.velocity.x = inputDir.x * walkSpeed;
      this.velocity.z = inputDir.z * walkSpeed;
      this.velocity.y = 0;
      moveSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    } else {
      // Airborne free-flight (Spider-Man airtime + air control)
      this.velocity.y -= ODM_GEAR.GRAVITY * dt;
      if (inputDir.lengthSq() > 0.01) {
        this.velocity.addScaledVector(inputDir, 22 * dt);
      }
      const drag = Math.max(0, 1 - ODM_GEAR.AIR_DRAG * dt);
      this.velocity.x *= drag;
      this.velocity.z *= drag;
    }

    // Cap max aerial velocity for controllable exhilarating flight
    const curSpd = this.velocity.length();
    if (curSpd > ODM_GEAR.MAX_AIR_SPEED) {
      this.velocity.multiplyScalar(ODM_GEAR.MAX_AIR_SPEED / curSpd);
    }
    this.speed = this.velocity.length();

    // Integrate position
    const prevY = pos.y;
    pos.addScaledVector(this.velocity, dt);

    // Battlefield & Wall collision/landing
    const onWallXZ =
      Math.abs(pos.x) <= WORLD.WALL_WIDTH * 0.5 + 1.0 &&
      pos.z >= -WORLD.WALL_DEPTH * 0.5 - 0.5 &&
      pos.z <= WORLD.WALL_DEPTH * 0.5 + 0.8;

    if (onWallXZ && prevY >= this.wallHeight - 1.2 && pos.y <= this.wallHeight && this.velocity.y <= 0) {
      pos.y = this.wallHeight;
      this.velocity.y = 0;
      this.onGround = true;
    } else if (pos.y <= 0) {
      pos.y = 0;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      // Walked off the edge of the wall? Start falling/flying!
      if (this.onGround && pos.y > 0.5 && !onWallXZ) {
        this.onGround = false;
      }
    }

    // World bounds (huge playable Titan Tree forest!)
    pos.x = Math.max(-105, Math.min(105, pos.x));
    pos.z = Math.max(-2.5, Math.min(205, pos.z));
    pos.y = Math.min(165, pos.y);

    // ── Twin-Blade Slash Attack (LMB click or mobile SLASH button) ──
    const wantsSlash =
      isActive &&
      (this._slashRequested || this.isFiring || Boolean(touchInput?.isFiring));
    this._slashRequested = false;

    if (wantsSlash && this.slashCooldown <= 0) {
      this.slashCooldown = stats.fireInterval || 0.3;
      this.slashAnimTimer = 0.18;
      this.slashSide *= -1;

      const lookDir = this.getLookDir();
      // Crisp forward air-lunge toward aim direction on slash!
      if (!this.onGround) {
        this.velocity.addScaledVector(lookDir, ODM_GEAR.SLASH_LUNGE_SPEED * 0.45);
      }
      this.addFovKick(2.8);
      this.addCameraShake(0.16);

      onSlash?.({
        origin: pos.clone().add(new THREE.Vector3(0, 1.25, 0)),
        forward: lookDir,
        speed: this.speed,
        slashSide: this.slashSide,
      });
    }

    // Character orientation & subtle aerial banking tilt
    this.rig.root.rotation.y = this.yaw;
    if (!this.onGround) {
      const sideVel = this.velocity.dot(rightXZ);
      this.rig.root.rotation.z = THREE.MathUtils.lerp(
        this.rig.root.rotation.z,
        THREE.MathUtils.clamp(-sideVel * 0.012, -0.42, 0.42),
        Math.min(1, dt * 8)
      );
      this.rig.root.rotation.x = THREE.MathUtils.lerp(
        this.rig.root.rotation.x,
        THREE.MathUtils.clamp(this.speed * 0.007, 0, 0.35),
        Math.min(1, dt * 8)
      );
    } else {
      this.rig.root.rotation.z = THREE.MathUtils.lerp(this.rig.root.rotation.z, 0, Math.min(1, dt * 12));
      this.rig.root.rotation.x = THREE.MathUtils.lerp(this.rig.root.rotation.x, 0, Math.min(1, dt * 12));
    }

    if (this.rig.updateAnim) {
      this.rig.updateAnim(dt, moveSpeed, this.pitch);
    }

    // Update live Grapple Cable & 3D Anchor Lock Reticle
    if (this.isGrappling) {
      const hipOrigin = pos.clone().add(new THREE.Vector3(0, 1.05, 0));
      const positions = this._cableLine.geometry.attributes.position.array;
      positions[0] = hipOrigin.x;
      positions[1] = hipOrigin.y;
      positions[2] = hipOrigin.z;
      positions[3] = this.grapplePoint.x;
      positions[4] = this.grapplePoint.y;
      positions[5] = this.grapplePoint.z;
      this._cableLine.geometry.attributes.position.needsUpdate = true;
      this._cableLine.visible = true;
    } else {
      this._cableLine.visible = false;
    }

    if (isActive && (this.isGrappling || bestAnchor)) {
      const lockPos = this.isGrappling ? this.grapplePoint : bestAnchor.pos;
      this._anchorReticle.position.copy(lockPos);
      this._anchorReticle.lookAt(this.camera.position);
      const dist = lockPos.distanceTo(this.camera.position);
      this._anchorReticle.scale.setScalar(Math.max(0.8, dist * 0.028));
      this._anchorReticle.material.color.setHex(
        this.isGrappling ? 0xffe066 : bestAnchor?.kind === 'weakpoint' ? 0xff7733 : 0x4ef2ff
      );
      this._anchorReticle.visible = true;
    } else {
      this._anchorReticle.visible = false;
    }

    // Dynamic third-person ODM flight camera
    this._updateCamera(dt);
  }

  _updateCamera(dt) {
    this.fovKick += (0 - this.fovKick) * Math.min(1, dt * 11);
    const speedFov = Math.min(16, this.speed * 0.28);
    const targetFov = 66 + speedFov + this.fovKick;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
    this.camera.updateProjectionMatrix();

    const lookDir = this.getLookDir();
    const rightVec = this.getRightDir();

    const pos = this.rig.root.position;
    const camDist = this.onGround ? 4.4 : 6.4;
    const camHeight = this.onGround ? 2.15 : 2.55;
    const camRight = 0.85;

    const camPos = new THREE.Vector3(pos.x, pos.y + camHeight, pos.z)
      .addScaledVector(rightVec, camRight)
      .addScaledVector(lookDir, -camDist);

    camPos.y = Math.max(1.2, camPos.y);

    let shakeRoll = 0;
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
      const p = this.cameraShake * this.cameraShake;
      const t = performance.now() * 0.055;
      camPos.x += Math.sin(t * 1.7) * p * 0.22;
      camPos.y += Math.cos(t * 2.3) * p * 0.18;
      shakeRoll = Math.sin(t * 1.3) * p * 0.014;
    }

    this.camera.position.lerp(camPos, Math.min(1, dt * 18));
    const lookTarget = pos
      .clone()
      .add(new THREE.Vector3(0, 1.55, 0))
      .addScaledVector(lookDir, 65);
    this.camera.lookAt(lookTarget);
    if (shakeRoll !== 0) this.camera.rotateZ(shakeRoll);
  }
}
