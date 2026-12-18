import * as THREE from 'three';
import { WEAK_POINT, WORLD } from '../config/constants.js';
import { pickWeightedWeakPoint } from '../config/titans.js';
import { createTitanRig } from './titanRig.js';

let nextTitanId = 1;

function lerp(a, b, t) {
  return a + (b - a) * Math.min(1, t);
}

export class Titan {
  constructor(scene, config, spawnPos, dayScale = 1.0) {
    this.id = nextTitanId++;
    this.scene = scene;
    this.config = config;
    this.type = config.id;

    this.dayScale = dayScale;
    this.maxHp = Math.round(config.maxHp * dayScale);
    this.hp = this.maxHp;
    this.alive = true;
    this.shouldRemove = false;

    this.rig = createTitanRig(this.id, config);
    this.root = this.rig.root;
    this.root.position.copy(spawnPos);
    // Face the wall (-Z direction); local +Z is forward, so rotation.y = Math.PI
    this.root.rotation.y = Math.PI;
    scene.add(this.root);

    // State machine: 'move' | 'windup' | 'recover' | 'stagger' | 'dead'
    this.state = 'move';
    this.stateTimer = 0;
    this.attackCooldown = 0.6 + Math.random() * 0.8;
    this.animTime = Math.random() * Math.PI * 2;
    this.staggerTimer = 0;
    this.deathTimer = 0;
    this.hitFlash = 0;
    this.targetX = config.targetType === 'gate' ? (Math.random() - 0.5) * 4.5 : (Math.random() - 0.5) * 62;
    this.stopZ =
      config.id === 'rock'
        ? config.minThrowRange + Math.random() * (config.attackRange - config.minThrowRange)
        : config.attackRange;

    // Weak point lifecycle: appears every 8-10s, lasts 4s, has internal hidden HP
    this.weakPointActive = false;
    this.weakPointPart = null;
    this.weakPointMaxHp = config.weakPointHp || 70;
    this.weakPointHp = this.weakPointMaxHp;
    this.wpHitPop = 0;
    this.weakPointTimer =
      WEAK_POINT.INITIAL_MIN_DELAY +
      Math.random() * (WEAK_POINT.INITIAL_MAX_DELAY - WEAK_POINT.INITIAL_MIN_DELAY);

    this.rig.updateHealthBar(1, false, config.name);
  }

  getRaycastTargets() {
    if (!this.alive) return [];
    if (this.weakPointActive) {
      return [this.rig.weakPoint.hitbox, ...this.rig.hitMeshes];
    }
    return this.rig.hitMeshes;
  }

  getAimCenter(out = new THREE.Vector3()) {
    return out.set(
      this.root.position.x,
      this.root.position.y + this.config.height * 0.58,
      this.root.position.z
    );
  }

  getWeakPointWorldPos(out = new THREE.Vector3()) {
    if (!this.weakPointActive) return null;
    this.rig.weakPoint.group.getWorldPosition(out);
    return out;
  }

  spawnWeakPoint() {
    const part = pickWeightedWeakPoint(this.config.weakPointWeights);
    const anchor = this.rig.anchors[part] || this.rig.anchors.torso;
    if (this.rig.weakPoint.group.parent) {
      this.rig.weakPoint.group.parent.remove(this.rig.weakPoint.group);
    }
    anchor.add(this.rig.weakPoint.group);
    this.rig.weakPoint.group.position.set(0, 0, 0);
    this.rig.weakPoint.group.visible = true;
    this.weakPointActive = true;
    this.weakPointPart = part;
    this.weakPointMaxHp = Math.round((this.config.weakPointHp || 70) * Math.sqrt(this.dayScale));
    this.weakPointHp = this.weakPointMaxHp;
    this.wpHitPop = 0;
    this.rig.weakPoint.setHeat(1.0, 0);
    this.weakPointTimer = WEAK_POINT.ACTIVE_DURATION;
  }

  clearWeakPoint() {
    this.weakPointActive = false;
    this.weakPointPart = null;
    this.wpHitPop = 0;
    this.rig.weakPoint.group.visible = false;
    this.rig.weakPoint.setHeat(1.0, 0);
    this.weakPointTimer =
      WEAK_POINT.MIN_COOLDOWN +
      Math.random() * (WEAK_POINT.MAX_COOLDOWN - WEAK_POINT.MIN_COOLDOWN);
  }

  takeDamage(baseDamage, hitPart, isWeakPointHit, hitPos, callbacks, weakPointMultiplier = 14.0) {
    if (!this.alive) return { killed: false, hitWeakPoint: false, shattered: false };

    const hitActiveWeakPoint =
      this.weakPointActive && (isWeakPointHit || hitPart === this.weakPointPart);

    this.hitFlash = 1.0;

    if (hitActiveWeakPoint) {
      // Drain internal hidden weak-point HP and pop weak-point scale up for clear hit feedback
      this.weakPointHp -= baseDamage;
      this.wpHitPop = Math.min(0.65, this.wpHitPop + 0.36);
      const progress = Math.min(1, 1 - Math.max(0, this.weakPointHp) / this.weakPointMaxHp);

      if (this.weakPointHp <= 0) {
        // Weak Point SHATTERED -> massive burst damage + stagger!
        const shatterDmg = Math.round(baseDamage * weakPointMultiplier);
        this.hp = Math.max(0, this.hp - shatterDmg);
        const wpPos = new THREE.Vector3();
        this.rig.weakPoint.group.getWorldPosition(wpPos);
        this.clearWeakPoint();
        this.triggerStagger();
        callbacks?.onWeakPointShatter?.(this, wpPos, shatterDmg);

        if (this.hp <= 0) {
          this.die(callbacks);
          return { killed: true, hitWeakPoint: true, shattered: true };
        }
        this.rig.updateHealthBar(this.hp / this.maxHp, true, this.config.name);
        return { killed: false, hitWeakPoint: true, shattered: true };
      } else {
        // Weak Point damaged (not yet broken): deals boosted damage & swells up
        const tickDmg = Math.round(baseDamage * 2.4);
        this.hp = Math.max(0, this.hp - tickDmg);
        callbacks?.onWeakPointHit?.(this, hitPos, tickDmg, progress);

        if (this.hp <= 0) {
          this.die(callbacks);
          return { killed: true, hitWeakPoint: true, shattered: false };
        }
        this.rig.updateHealthBar(this.hp / this.maxHp, this.state === 'stagger', this.config.name);
        return { killed: false, hitWeakPoint: true, shattered: false };
      }
    }

    // Standard non-weak-point body hit
    const finalDamage = Math.round(baseDamage);
    this.hp = Math.max(0, this.hp - finalDamage);

    if (this.hp <= 0) {
      this.die(callbacks);
      return { killed: true, hitWeakPoint: false, shattered: false };
    }

    this.rig.updateHealthBar(this.hp / this.maxHp, this.state === 'stagger', this.config.name);
    return { killed: false, hitWeakPoint: false, shattered: false };
  }

  triggerStagger() {
    this.state = 'stagger';
    this.staggerTimer = this.config.staggerDuration;
    if (this.rig.heldBoulder) {
      this.rig.heldBoulder.visible = false;
    }
    this.rig.updateHealthBar(this.hp / this.maxHp, true, this.config.name);
  }

  die(callbacks) {
    this.alive = false;
    this.state = 'dead';
    this.deathTimer = 0;
    this.clearWeakPoint();
    if (this.rig.heldBoulder) this.rig.heldBoulder.visible = false;
    this.rig.hpSprite.visible = false;
    callbacks?.onTitanKilled?.(this);
  }

  update(dt, camera, context) {
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 6);
      this.rig.setHitFlash(this.hitFlash);
    }

    if (!this.alive) {
      this.deathTimer += dt;
      // Topple backward onto battlefield
      const p = Math.min(1, this.deathTimer / 1.35);
      this.root.rotation.x = -p * (Math.PI * 0.48);
      this.root.position.y = -p * 1.4;
      if (this.deathTimer > 3.2) {
        this.shouldRemove = true;
      }
      return;
    }

    // Weak point timer & hit scale-up feedback
    this.weakPointTimer -= dt;
    if (this.weakPointActive) {
      this.wpHitPop = Math.max(0, this.wpHitPop - dt * 2.5);
      const progress = Math.min(1, 1 - Math.max(0, this.weakPointHp) / this.weakPointMaxHp);
      const pulseSpeed = 0.014 + progress * 0.018;
      const pulse = 1 + Math.sin(performance.now() * pulseSpeed) * (0.12 + progress * 0.08);
      const totalScale = (1.0 + progress * 0.65 + this.wpHitPop) * pulse;

      this.rig.weakPoint.setHeat(totalScale, progress);
      this.rig.weakPoint.core.rotation.y += dt * (4 + progress * 6);
      this.rig.weakPoint.core.rotation.x += dt * (2.5 + progress * 4);
      this.rig.weakPoint.ring.lookAt(camera.position);
      this.rig.weakPoint.ring.rotation.z += dt * (3 + progress * 5);
      if (this.weakPointTimer <= 0) {
        this.clearWeakPoint();
      }
    } else if (this.weakPointTimer <= 0) {
      this.spawnWeakPoint();
    }

    // Stagger state
    if (this.state === 'stagger') {
      this.staggerTimer -= dt;
      this._animateStagger(dt);
      if (this.staggerTimer <= 0) {
        this.state = 'move';
        this.rig.updateHealthBar(this.hp / this.maxHp, false, this.config.name);
      }
      return;
    }

    // Pick horizontal target (Attack Titan tracks player/soldiers on wall; Wall Titan aims for gate x=0)
    if (this.config.targetType === 'squad') {
      this.targetX = lerp(this.targetX, context.playerX, dt * 0.55);
      this.targetX = Math.max(-WORLD.WALL_WALK_X_LIMIT + 4, Math.min(WORLD.WALL_WALK_X_LIMIT - 4, this.targetX));
    } else if (this.config.targetType === 'gate') {
      this.targetX = 0;
    }

    const dx = this.targetX - this.root.position.x;
    const dz = this.stopZ - this.root.position.z;
    const distToStop = Math.abs(this.root.position.z - this.stopZ);

    // Smoothly turn toward target (local +Z is forward; Math.PI faces -Z toward the wall)
    const forwardDist = Math.max(4, this.root.position.z - 2);
    const offsetAngle = Math.atan2(dx, forwardDist);
    const targetYaw = Math.PI - offsetAngle;
    this.root.rotation.y = lerp(this.root.rotation.y, targetYaw, dt * 4.5);

    if (this.state === 'move') {
      if (this.root.position.z > this.stopZ + 0.5) {
        const moveStep = this.config.speed * dt;
        this.root.position.z -= moveStep;
        this.root.position.x += Math.sign(dx) * Math.min(Math.abs(dx), moveStep * 0.65);
        this._animateWalk(dt, context);
      } else {
        // In attack range
        this._animateIdle(dt);
        this.attackCooldown -= dt;
        if (this.attackCooldown <= 0) {
          this.state = 'windup';
          this.stateTimer = 0;
          if (this.rig.heldBoulder) {
            this.rig.heldBoulder.visible = true;
          }
        }
      }
    } else if (this.state === 'windup') {
      this.stateTimer += dt;
      const t = Math.min(1, this.stateTimer / this.config.attackWindup);
      this._animateAttackWindup(t, dt);
      if (this.stateTimer >= this.config.attackWindup) {
        this._executeAttack(context);
        this.state = 'recover';
        this.stateTimer = 0;
      }
    } else if (this.state === 'recover') {
      this.stateTimer += dt;
      this._animateAttackRecover(dt);
      if (this.stateTimer >= 0.65) {
        this.state = 'move';
        this.attackCooldown = this.config.attackCooldown * (0.85 + Math.random() * 0.3);
      }
    }
  }

  _executeAttack(context) {
    if (this.type === 'wall') {
      // Slam the Main Gate
      context.onGateSlam(this.config.damage, new THREE.Vector3(this.root.position.x * 0.4, 6, WORLD.WALL_DEPTH / 2 + 1));
    } else if (this.type === 'attack') {
      // Swipe across the wall parapet at soldiers
      context.onSquadHit(this.config.damage, new THREE.Vector3(this.root.position.x, WORLD.WALL_HEIGHT + 1, 1.5), 'Attack Titan swipe!');
    } else if (this.type === 'rock') {
      // Hurl boulder from right hand toward wall soldiers
      const startPos = new THREE.Vector3();
      this.rig.anchors.rightHand.getWorldPosition(startPos);
      if (this.rig.heldBoulder) {
        this.rig.heldBoulder.visible = false;
      }
      const targetPos = new THREE.Vector3(
        context.playerX + (Math.random() - 0.5) * 14,
        WORLD.WALL_HEIGHT + 1.2,
        0.5
      );
      context.onThrowRock(startPos, targetPos, this.config.damage);
    }
  }

  _animateWalk(dt, context) {
    const strideRate = this.type === 'attack' ? 5.6 : this.type === 'wall' ? 2.4 : 3.6;
    const prevSin = Math.sin(this.animTime);
    this.animTime += dt * strideRate;
    const curSin = Math.sin(this.animTime);

    // Subtle ground shake on Wall Titan footsteps
    if (this.type === 'wall' && ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0))) {
      context.addCameraShake(0.22);
    }

    const swing = curSin * (this.type === 'attack' ? 0.72 : 0.48);
    const j = this.rig.joints;

    j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, swing, dt * 10);
    j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, -swing, dt * 10);
    j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, Math.max(0, -swing * 0.8), dt * 10);
    j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, Math.max(0, swing * 0.8), dt * 10);

    j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -swing * 0.75, dt * 8);
    j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, swing * 0.75, dt * 8);
    j.leftArm.elbow.rotation.x = lerp(j.leftArm.elbow.rotation.x, -0.35, dt * 8);
    j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.35, dt * 8);

    const forwardLean = this.type === 'attack' ? 0.22 : 0.08;
    j.spine.rotation.x = lerp(j.spine.rotation.x, forwardLean, dt * 6);
    j.spine.rotation.z = lerp(j.spine.rotation.z, Math.cos(this.animTime) * 0.06, dt * 8);
    j.hips.position.y = lerp(
      j.hips.position.y,
      this.rig.hipBaseY + Math.abs(curSin) * (this.config.height * 0.025),
      dt * 12
    );
  }

  _animateIdle(dt) {
    this.animTime += dt * 2.4;
    const j = this.rig.joints;
    j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, 0, dt * 6);
    j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, 0, dt * 6);
    j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, 0.08, dt * 6);
    j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, 0.08, dt * 6);
    j.spine.rotation.x = lerp(j.spine.rotation.x, 0.06 + Math.sin(this.animTime) * 0.03, dt * 5);
    j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.2, dt * 5);
    j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.2, dt * 5);
    j.hips.position.y = lerp(j.hips.position.y, this.rig.hipBaseY, dt * 8);
  }

  _animateAttackWindup(t, dt) {
    const j = this.rig.joints;
    if (this.type === 'wall') {
      // Raise both colossal arms high overhead to slam the gate
      j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -2.75 * t, dt * 8);
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -2.75 * t, dt * 8);
      j.spine.rotation.x = lerp(j.spine.rotation.x, -0.25 * t, dt * 6);
    } else if (this.type === 'attack') {
      // Pull right arm wide and lean forward for a fast parapet swipe
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -1.65, dt * 10);
      j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.75, dt * 10);
      j.spine.rotation.y = lerp(j.spine.rotation.y, -0.45, dt * 8);
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.28, dt * 8);
    } else if (this.type === 'rock') {
      // Wind long right arm far back to hurl boulder
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -2.5, dt * 8);
      j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.65, dt * 8);
      j.spine.rotation.y = lerp(j.spine.rotation.y, -0.55, dt * 7);
      j.spine.rotation.x = lerp(j.spine.rotation.x, -0.18, dt * 7);
    }
  }

  _animateAttackRecover(dt) {
    const j = this.rig.joints;
    if (this.type === 'wall') {
      // Slam downward onto gate
      j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.35, dt * 16);
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.35, dt * 16);
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.42, dt * 14);
    } else if (this.type === 'attack') {
      // Follow-through swipe across wall
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -1.0, dt * 14);
      j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, 0.65, dt * 14);
      j.spine.rotation.y = lerp(j.spine.rotation.y, 0.5, dt * 14);
    } else if (this.type === 'rock') {
      // Follow-through throw forward
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.35, dt * 16);
      j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, 0.0, dt * 14);
      j.spine.rotation.y = lerp(j.spine.rotation.y, 0.4, dt * 14);
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.25, dt * 12);
    }
  }

  _animateStagger(dt) {
    const j = this.rig.joints;
    const wobble = Math.sin(performance.now() * 0.012) * 0.14;
    // Knees buckle, torso recoils backward, arms drop & flail
    j.hips.position.y = lerp(j.hips.position.y, this.rig.hipBaseY * 0.82, dt * 8);
    j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, -0.45, dt * 8);
    j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, -0.45, dt * 8);
    j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, 0.85, dt * 8);
    j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, 0.85, dt * 8);

    j.spine.rotation.x = lerp(j.spine.rotation.x, -0.32, dt * 7);
    j.spine.rotation.z = lerp(j.spine.rotation.z, wobble, dt * 9);
    j.head.rotation.x = lerp(j.head.rotation.x, -0.45, dt * 8);

    j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.4 + wobble, dt * 7);
    j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.4 - wobble, dt * 7);
    j.leftArm.shoulder.rotation.z = lerp(j.leftArm.shoulder.rotation.z, 0.45, dt * 7);
    j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.45, dt * 7);
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
