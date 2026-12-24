import * as THREE from 'three';
import { WEAK_POINT, WORLD } from '../config/constants.js';
import { pickWeightedWeakPoint, WEAK_POINT_LABELS } from '../config/titans.js';
import { createTitanRig } from './titanRig.js';

let nextTitanId = 1;

function lerp(a, b, t) {
  return a + (b - a) * Math.min(1, t);
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

export class Titan {
  constructor(scene, config, spawnPos, dayScale = 1.0) {
    this.id = nextTitanId++;
    this.scene = scene;
    this.config = config;
    this.type = config.id;
    this.mass = config.mass || 5.0;

    this.dayScale = dayScale;
    this.isBoss = Boolean(config.isBoss);
    this.isIronWall = config.id === 'iron_wall';
    this.maxHp = Math.round(config.maxHp * dayScale);
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.ghostDelay = 0;
    this.alive = true;
    this.shouldRemove = false;

    // Stagger Bar system (all Titans including Iron Wall Boss stagger/topple when stagger bar fills!)
    this.staggerMax = Math.round((config.staggerMax || 440) * Math.sqrt(dayScale));
    this.stagger = 0;
    this.staggerDecayDelay = 0;
    this.downedTimer = 0;
    this.kneesExposed = false;

    this.rig = createTitanRig(this.id, config);
    this.root = this.rig.root;
    this.root.position.copy(spawnPos);
    // Face the wall (-Z direction); local +Z is forward, so rotation.y = Math.PI
    this.root.rotation.y = Math.PI;
    scene.add(this.root);

    // State machine: 'move' | 'windup' | 'recover' | 'stagger' | 'downed' | 'dead'
    this.state = 'move';
    this.stateTimer = 0;
    this.attackCooldown = 0.8 + Math.random() * 1.0;
    this.animTime = Math.random() * Math.PI * 2;
    this.staggerTimer = 0;
    this.deathTimer = 0;
    this.deathCrashed = false;
    this.hitFlash = 0;
    this.steamTimer = Math.random() * 0.4;

    // Localized non-accumulating hit-recoil offsets per body part
    this._flinch = {
      head: 0,
      torso: 0,
      leftArm: 0,
      rightArm: 0,
      leftLeg: 0,
      rightLeg: 0,
    };
    this._appliedFlinch = {
      head: 0,
      torso: 0,
      leftArm: 0,
      rightArm: 0,
      leftLeg: 0,
      rightLeg: 0,
    };
    this.stompDrop = 0;

    // Dedicated wide horizontal lane across the 320m megawall so Titans NEVER march single-file!
    this.laneX = this.isBoss
      ? 0
      : typeof config.laneX === 'number' && Number.isFinite(config.laneX)
        ? config.laneX
        : Math.max(-128, Math.min(128, spawnPos.x * 0.82));
    this.targetX = this.laneX;
    this.stopZ = config.attackRange;

    // Weak point lifecycle: lasts 8-10s before relocating to another body part
    this.weakPointActive = false;
    this.weakPointPart = null;
    this.lastWeakPointPart = null;
    this.weakPointDuration = WEAK_POINT.ACTIVE_DURATION;
    this.weakPointMaxHp = config.weakPointHp || 60;
    this.weakPointHp = this.weakPointMaxHp;
    this.wpHitPop = 0;
    this.weakPointTimer = this.isBoss
      ? 1.4
      : WEAK_POINT.INITIAL_MIN_DELAY +
        Math.random() * (WEAK_POINT.INITIAL_MAX_DELAY - WEAK_POINT.INITIAL_MIN_DELAY);

    // Reusable vector pool & per-frame cache for zero-GC world-space body collision capsules
    this._capsulePts = Array.from({ length: 16 }, () => new THREE.Vector3());
    this._capsuleCacheTime = -1;
    this._cachedCapsules = [];

    this.rig.updateHealthBar(1, false, config.name, 1);
  }

  /**
   * Returns live articulated world-space body capsules for solid player collision & climbing!
   * Cached once per frame (12ms window) to avoid redundant skeleton matrix traversals.
   */
  getBodyCapsules() {
    if (!this.alive || this.state === 'grabbed' || this.state === 'thrown') return [];
    const now = performance.now();
    if (now - this._capsuleCacheTime < 12 && this._cachedCapsules.length) {
      return this._cachedCapsules;
    }
    this._capsuleCacheTime = now;

    const a = this.rig.anchors;
    if (!a) return [];
    const H = this.config.height;
    const p = this._capsulePts;

    const getP = (idx, key, fallbackY) => {
      if (a[key]) {
        a[key].getWorldPosition(p[idx]);
      } else {
        p[idx].set(this.root.position.x, this.root.position.y + fallbackY, this.root.position.z);
      }
      return p[idx];
    };

    const lf = getP(0, 'leftFoot', H * 0.04);
    const lk = getP(1, 'leftKnee', H * 0.27);
    const rf = getP(2, 'rightFoot', H * 0.04);
    const rk = getP(3, 'rightKnee', H * 0.27);
    const hips = getP(4, 'hips', H * 0.50);
    const torso = getP(5, 'torso', H * 0.68);
    const head = getP(6, 'head', H * 0.90);
    const ls = getP(7, 'leftShoulder', H * 0.78);
    const lh = getP(8, 'leftHand', H * 0.46);
    const rs = getP(9, 'rightShoulder', H * 0.78);
    const rh = getP(10, 'rightHand', H * 0.46);

    const chestTop = p[11].copy(ls).add(rs).multiplyScalar(0.5);
    const lHip = p[12].copy(hips).lerp(lk, 0.22);
    const rHip = p[13].copy(hips).lerp(rk, 0.22);

    const wMult = this.isIronWall ? 1.12 : 1.0;
    this._cachedCapsules = [
      { part: 'leftFoot', a: lf, b: lk, radius: H * 0.056 * wMult },
      { part: 'leftKnee', a: lk, b: lHip, radius: H * 0.068 * wMult },
      { part: 'rightFoot', a: rf, b: rk, radius: H * 0.056 * wMult },
      { part: 'rightKnee', a: rk, b: rHip, radius: H * 0.068 * wMult },
      { part: 'hips', a: hips, b: torso, radius: H * 0.115 * wMult },
      { part: 'torso', a: torso, b: chestTop, radius: H * 0.125 * wMult },
      { part: 'head', a: chestTop, b: head, radius: H * 0.072 * wMult },
      { part: 'leftShoulder', a: ls, b: lh, radius: H * 0.048 * wMult },
      { part: 'rightShoulder', a: rs, b: rh, radius: H * 0.048 * wMult },
    ];
    return this._cachedCapsules;
  }

  getRaycastTargets() {
    if (!this.alive) return [];
    const list = [];
    if (this.kneesExposed && this.rig.damagedKnees?.hitboxes?.length) {
      list.push(...this.rig.damagedKnees.hitboxes);
    }
    if (this.weakPointActive) {
      list.push(this.rig.weakPoint.hitbox);
    }
    list.push(...this.rig.hitMeshes);
    return list;
  }

  getAimCenter(out = new THREE.Vector3()) {
    return out.set(
      this.root.position.x,
      this.root.position.y + this.config.height * (this.kneesExposed ? 0.32 : 0.58),
      this.root.position.z
    );
  }

  getWeakPointWorldPos(out = new THREE.Vector3()) {
    if (!this.weakPointActive) return null;
    this.rig.weakPoint.group.getWorldPosition(out);
    return out;
  }

  spawnWeakPoint(context = null) {
    const part = pickWeightedWeakPoint(this.config.weakPointWeights, this.lastWeakPointPart);
    const anchor = this.rig.anchors[part] || this.rig.anchors.torso;
    if (this.rig.weakPoint.group.parent) {
      this.rig.weakPoint.group.parent.remove(this.rig.weakPoint.group);
    }
    anchor.add(this.rig.weakPoint.group);
    this.rig.weakPoint.group.position.set(0, 0, 0);
    this.rig.weakPoint.group.visible = true;
    this.weakPointActive = true;
    this.weakPointPart = part;
    this.lastWeakPointPart = part;
    this.weakPointMaxHp = Math.round((this.config.weakPointHp || 60) * Math.sqrt(this.dayScale));
    this.weakPointHp = this.weakPointMaxHp;
    this.wpHitPop = 0;
    this.rig.weakPoint.setHeat(1.0, 0);

    // Weak point lasts between 8 and 10 seconds before relocating to another part!
    const minDur = WEAK_POINT.ACTIVE_MIN_DURATION || 8.0;
    const maxDur = WEAK_POINT.ACTIVE_MAX_DURATION || 10.0;
    const duration = minDur + Math.random() * (maxDur - minDur);
    this.weakPointDuration = duration;
    this.weakPointTimer = duration;

    const partLabel = WEAK_POINT_LABELS[part] || part;
    context?.onWeakPointSpawned?.(this, part, partLabel, duration);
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

  _applyHitFlinch(partName, strength = 1.0) {
    const massDamp = 1 / Math.sqrt(this.mass);
    const s = strength * massDamp;
    if (partName === 'head') {
      this._flinch.head = Math.min(0.28, this._flinch.head + 0.14 * s);
    } else if (partName === 'leftShoulder' || partName === 'leftHand') {
      this._flinch.leftArm = Math.min(0.32, this._flinch.leftArm + 0.16 * s);
    } else if (partName === 'rightShoulder' || partName === 'rightHand') {
      this._flinch.rightArm = Math.min(0.32, this._flinch.rightArm + 0.16 * s);
    } else if (partName === 'leftKnee' || partName === 'leftFoot') {
      this._flinch.leftLeg = Math.min(0.22, this._flinch.leftLeg + 0.12 * s);
    } else if (partName === 'rightKnee' || partName === 'rightFoot') {
      this._flinch.rightLeg = Math.min(0.22, this._flinch.rightLeg + 0.12 * s);
    } else {
      this._flinch.torso = Math.min(0.14, this._flinch.torso + 0.07 * s);
    }
  }

  takeDamage(
    baseDamage,
    hitPart,
    isWeakPointHit,
    hitPos,
    callbacks,
    weakPointMultiplier = 14.0,
    isDamagedKneeHit = false,
    options = null
  ) {
    if (!this.alive) {
      return { killed: false, hitWeakPoint: false, shattered: false, hitDamagedKnee: false, deflected: false };
    }

    const isLegPart =
      hitPart === 'leftKnee' ||
      hitPart === 'rightKnee' ||
      hitPart === 'leftFoot' ||
      hitPart === 'rightFoot';
    const isPlayerSlash = Boolean(options?.isPlayerSlash);
    const chargeRatio = options?.chargeRatio ?? 0;
    // Non-weak-point attacks deal only 1% (tap) to 2% (full 1s charge) of the Titan's max HP!
    const nonWeakCapDmg = isPlayerSlash
      ? Math.max(1, Math.round(this.maxHp * (0.01 + chargeRatio * 0.01)))
      : Math.max(1, Math.min(Math.round(baseDamage), Math.round(this.maxHp * 0.002)));

    // ── IRON WALL BOSS SPECIAL MECHANICS ──
    if (this.isIronWall) {
      this.hitFlash = 1.0;
      this.ghostDelay = 0.22;

      // Phase 2: Kneeling / Downed -> attacking his damaged knees deals massive damage!
      if (this.kneesExposed) {
        const hitKnee = isDamagedKneeHit || hitPart === 'leftKnee' || hitPart === 'rightKnee';
        if (hitKnee) {
          const kneeDmg = Math.max(
            Math.round(baseDamage * 5.2),
            Math.round(this.maxHp * (0.075 + chargeRatio * 0.065))
          );
          this.hp = Math.max(0, this.hp - kneeDmg);
          this._applyHitFlinch('torso', 1.4);
          callbacks?.onDamagedKneeHit?.(this, hitPos, kneeDmg);

          if (this.hp <= 0) {
            this.die(callbacks);
            return { killed: true, hitWeakPoint: false, shattered: false, hitDamagedKnee: true, deflected: false, actualDamage: kneeDmg };
          }
          this.rig.updateHealthBar(this.hp / this.maxHp, true, this.config.name, this.ghostHp / this.maxHp);
          return { killed: false, hitWeakPoint: false, shattered: false, hitDamagedKnee: true, deflected: false, actualDamage: kneeDmg };
        }

        // Non-knee hit while downed deals only ~1% glancing damage
        const chipDmg = Math.max(1, Math.round(nonWeakCapDmg * 0.5));
        this.hp = Math.max(0, this.hp - chipDmg);
        if (this.hp <= 0) {
          this.die(callbacks);
          return { killed: true, hitWeakPoint: false, shattered: false, hitDamagedKnee: false, deflected: true, hitIron: isLegPart, actualDamage: chipDmg };
        }
        this.rig.updateHealthBar(this.hp / this.maxHp, true, this.config.name, this.ghostHp / this.maxHp);
        return { killed: false, hitWeakPoint: false, shattered: false, hitDamagedKnee: false, deflected: true, hitIron: isLegPart, actualDamage: chipDmg };
      }

      // Phase 1: Standing Armored -> fill Stagger Bar via weak point breaks to topple onto knees!
      const hitActiveWeakPoint =
        this.weakPointActive && (isWeakPointHit || hitPart === this.weakPointPart);

      if (hitActiveWeakPoint) {
        this._applyHitFlinch(this.weakPointPart || hitPart, 1.5);
        this.weakPointHp -= baseDamage;
        this.wpHitPop = Math.min(0.7, this.wpHitPop + 0.4);
        const progress = Math.min(1, 1 - Math.max(0, this.weakPointHp) / this.weakPointMaxHp);

        if (this.weakPointHp <= 0) {
          const breakChip = Math.round(this.maxHp * (0.08 + chargeRatio * 0.04));
          this.hp = Math.max(1, this.hp - breakChip);
          const wpPos = new THREE.Vector3();
          this.rig.weakPoint.group.getWorldPosition(wpPos);
          this.clearWeakPoint();

          const downed = this.addStagger(this.staggerMax * 0.48, callbacks, wpPos);
          if (!downed) {
            callbacks?.onBossWeakPointBreak?.(this, wpPos, breakChip);
          }

          this._syncHealthBar();
          return { killed: false, hitWeakPoint: true, shattered: true, hitDamagedKnee: false, deflected: false, actualDamage: breakChip };
        } else {
          const tickDmg = Math.max(20, Math.round(this.maxHp * (0.025 + chargeRatio * 0.015)));
          this.hp = Math.max(1, this.hp - tickDmg);
          this.addStagger(baseDamage * 0.55, callbacks, hitPos);
          callbacks?.onWeakPointHit?.(this, hitPos, tickDmg, progress);
          this._syncHealthBar();
          return { killed: false, hitWeakPoint: true, shattered: false, hitDamagedKnee: false, deflected: false, actualDamage: tickDmg };
        }
      }

      // Non-weak-point hit while Iron Wall is standing -> iron legs deflect; upper body deals only 1-2% HP
      const armorDmg = isLegPart ? Math.max(1, Math.round(this.maxHp * 0.004)) : nonWeakCapDmg;
      this.hp = Math.max(0, this.hp - armorDmg);
      this._applyHitFlinch(hitPart, 0.35);
      if (!isLegPart) {
        this.addStagger(baseDamage * 0.28, callbacks, hitPos);
      }
      if (this.hp <= 0) {
        this.die(callbacks);
        return { killed: true, hitWeakPoint: false, shattered: false, hitDamagedKnee: false, deflected: true, hitIron: isLegPart, actualDamage: armorDmg };
      }
      this._syncHealthBar();
      return { killed: false, hitWeakPoint: false, shattered: false, hitDamagedKnee: false, deflected: true, hitIron: isLegPart, actualDamage: armorDmg };
    }

    // ── COLOSSAL WALL TITAN ──
    const hitActiveWeakPoint =
      this.weakPointActive && (isWeakPointHit || hitPart === this.weakPointPart);

    this.hitFlash = 1.0;
    this.ghostDelay = 0.22;

    if (hitActiveWeakPoint) {
      this._applyHitFlinch(this.weakPointPart || hitPart, 1.8);
      this.weakPointHp -= baseDamage;
      this.wpHitPop = Math.min(0.7, this.wpHitPop + 0.4);
      const progress = Math.min(1, 1 - Math.max(0, this.weakPointHp) / this.weakPointMaxHp);

      if (this.weakPointHp <= 0) {
        // Weak Point SHATTERED -> huge damage burst (18%-24% of maxHp scaled with upgrades) + massive stagger surge!
        const multBoost = Math.max(1, weakPointMultiplier / 6.4);
        const shatterDmg = Math.max(
          Math.round(baseDamage * weakPointMultiplier),
          Math.round(this.maxHp * (0.18 + chargeRatio * 0.06) * Math.sqrt(multBoost))
        );
        this.hp = Math.max(0, this.hp - shatterDmg);
        const wpPos = new THREE.Vector3();
        this.rig.weakPoint.group.getWorldPosition(wpPos);
        this.clearWeakPoint();
        callbacks?.onWeakPointShatter?.(this, wpPos, shatterDmg);

        if (this.hp <= 0) {
          this.die(callbacks);
          return { killed: true, hitWeakPoint: true, shattered: true, hitDamagedKnee: false, deflected: false, actualDamage: shatterDmg };
        }
        this.addStagger(this.staggerMax * 0.56, callbacks, wpPos);
        this._syncHealthBar();
        return { killed: false, hitWeakPoint: true, shattered: true, hitDamagedKnee: false, deflected: false, actualDamage: shatterDmg };
      } else {
        // Weak Point hit (not yet broken): strong damage + stagger gain
        const tickDmg = Math.max(
          Math.round(baseDamage * 2.4),
          Math.round(this.maxHp * (0.065 + chargeRatio * 0.035))
        );
        this.hp = Math.max(0, this.hp - tickDmg);
        callbacks?.onWeakPointHit?.(this, hitPos, tickDmg, progress);

        if (this.hp <= 0) {
          this.die(callbacks);
          return { killed: true, hitWeakPoint: true, shattered: false, hitDamagedKnee: false, deflected: false, actualDamage: tickDmg };
        }
        this.addStagger(baseDamage * 0.65, callbacks, hitPos);
        this._syncHealthBar();
        return { killed: false, hitWeakPoint: true, shattered: false, hitDamagedKnee: false, deflected: false, actualDamage: tickDmg };
      }
    }

    // Non-weak-point body hit: deals ONLY 1-2% of Titan max HP (encourages climbing to the weak point!)
    this._applyHitFlinch(hitPart, 0.7);
    const finalDamage = nonWeakCapDmg;
    this.hp = Math.max(0, this.hp - finalDamage);

    if (this.hp <= 0) {
      this.die(callbacks);
      return { killed: true, hitWeakPoint: false, shattered: false, hitDamagedKnee: false, deflected: false, actualDamage: finalDamage };
    }

    this.addStagger(baseDamage * 0.32, callbacks, hitPos);
    this._syncHealthBar();
    return { killed: false, hitWeakPoint: false, shattered: false, hitDamagedKnee: false, deflected: false, actualDamage: finalDamage };
  }

  _syncHealthBar() {
    this.rig.updateHealthBar(
      this.hp / this.maxHp,
      this.state === 'stagger' || this.state === 'downed' || this.state === 'knocked_down',
      this.config.name,
      this.ghostHp / this.maxHp,
      this.stagger / this.staggerMax
    );
  }

  addStagger(amount, callbacks = null, hitPos = null) {
    if (
      !this.alive ||
      this.state === 'stagger' ||
      this.state === 'downed' ||
      this.state === 'grabbed' ||
      this.state === 'thrown' ||
      this.state === 'knocked_down'
    ) {
      return false;
    }
    this.stagger = Math.min(this.staggerMax, this.stagger + amount);
    this.staggerDecayDelay = 3.2;

    if (this.stagger >= this.staggerMax) {
      this.stagger = 0;
      const pos = hitPos || this.getAimCenter();
      if (this.isIronWall) {
        this.triggerDowned();
        callbacks?.onBossDowned?.(this, pos);
      } else {
        this.triggerStagger();
        callbacks?.onTitanStaggered?.(this, pos);
      }
      return true;
    }
    return false;
  }

  triggerDowned() {
    this.state = 'downed';
    this.downedTimer = this.config.downedDuration || 9.0;
    this.stagger = 0;
    this.kneesExposed = true;
    this.clearWeakPoint();
    this.rig.damagedKnees?.setExposed(true);
    this._syncHealthBar();
  }

  triggerStagger() {
    if (this.state === 'downed') return;
    this.state = 'stagger';
    this.stagger = 0;
    this.staggerTimer = this.config.staggerDuration;
    this._flinch.torso = 0.14;
    this._flinch.head = 0.22;
    if (this.rig.heldBoulder) {
      this.rig.heldBoulder.visible = false;
    }
    this.rig.updateHealthBar(this.hp / this.maxHp, true, this.config.name, this.ghostHp / this.maxHp);
  }

  _stripAppliedFlinch() {
    if (this.rig.isSkinnedModel) return;
    const j = this.rig.joints;
    const a = this._appliedFlinch;
    j.head.rotation.x += a.head;
    j.spine.rotation.x += a.torso;
    j.leftArm.shoulder.rotation.x -= a.leftArm;
    j.rightArm.shoulder.rotation.x -= a.rightArm;
    j.leftLeg.knee.rotation.x -= a.leftLeg;
    j.rightLeg.knee.rotation.x -= a.rightLeg;
    a.head = 0;
    a.torso = 0;
    a.leftArm = 0;
    a.rightArm = 0;
    a.leftLeg = 0;
    a.rightLeg = 0;
  }

  _applyCurrentFlinch() {
    if (this.rig.isSkinnedModel) return;
    const j = this.rig.joints;
    const f = this._flinch;
    const a = this._appliedFlinch;
    a.head = f.head;
    a.torso = f.torso;
    a.leftArm = f.leftArm;
    a.rightArm = f.rightArm;
    a.leftLeg = f.leftLeg;
    a.rightLeg = f.rightLeg;

    // Each hit part only kicks backward slightly (never spins spine.rotation.y!)
    j.head.rotation.x -= a.head;
    j.spine.rotation.x -= a.torso;
    j.leftArm.shoulder.rotation.x += a.leftArm;
    j.rightArm.shoulder.rotation.x += a.rightArm;
    j.leftLeg.knee.rotation.x += a.leftLeg;
    j.rightLeg.knee.rotation.x += a.rightLeg;
  }

  die(callbacks) {
    this.alive = false;
    this.state = 'dead';
    this.deathTimer = 0;
    this.deathCrashed = false;
    this.kneesExposed = false;
    this.rig.damagedKnees?.setExposed(false);
    this.clearWeakPoint();
    if (this.rig.heldBoulder) this.rig.heldBoulder.visible = false;
    this.rig.hpSprite.visible = false;
    callbacks?.onTitanKilled?.(this);
  }

  setGrabbed() {
    this.state = 'grabbed';
    this.clearWeakPoint();
    if (this.rig.heldBoulder) this.rig.heldBoulder.visible = false;
    this.root.rotation.x = 0;
    this.root.rotation.z = 0;
  }

  launchThrown(velocity) {
    this.state = 'thrown';
    this.throwVel = velocity.clone();
    this.throwAge = 0;
  }

  enterKnockedDown() {
    this.state = 'knocked_down';
    // Standup time depends on Titan size (base ~2s+, larger titans take longer to stand up)
    this.standupDuration = Math.max(2.0, 1.0 + (this.config.height / 25.0) * 1.15);
    this.standupTimer = this.standupDuration;
    this.root.position.y = 0;
    this.root.rotation.x = -Math.PI * 0.48;
    this.root.rotation.z = 0;
    this.rig.updateHealthBar(this.hp / this.maxHp, true, this.config.name, this.ghostHp / this.maxHp);
  }

  update(dt, camera, context) {
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 7);
      this.rig.setHitFlash(this.hitFlash);
    }

    // Delayed chunk-bar catch-up drain & slow stagger decay if untouched
    let barDirty = false;
    if (this.alive && this.ghostHp > this.hp) {
      if (this.ghostDelay > 0) {
        this.ghostDelay -= dt;
      } else {
        this.ghostHp = Math.max(this.hp, this.ghostHp - this.maxHp * 0.55 * dt);
        barDirty = true;
      }
    }
    if (this.alive && this.stagger > 0 && this.state !== 'stagger' && this.state !== 'downed') {
      if (this.staggerDecayDelay > 0) {
        this.staggerDecayDelay -= dt;
      } else {
        this.stagger = Math.max(0, this.stagger - this.staggerMax * 0.045 * dt);
        barDirty = true;
      }
    }
    if (barDirty) {
      this._syncHealthBar();
    }

    // Strip previous frame's recoil offset before running base animation (prevents ANY accumulation)
    this._stripAppliedFlinch();

    // Smoothly spring localized part recoil back to 0
    const decay = Math.min(1, dt * 13);
    this._flinch.head = lerp(this._flinch.head, 0, decay);
    this._flinch.torso = lerp(this._flinch.torso, 0, decay);
    this._flinch.leftArm = lerp(this._flinch.leftArm, 0, decay);
    this._flinch.rightArm = lerp(this._flinch.rightArm, 0, decay);
    this._flinch.leftLeg = lerp(this._flinch.leftLeg, 0, decay);
    this._flinch.rightLeg = lerp(this._flinch.rightLeg, 0, decay);
    this.stompDrop = lerp(this.stompDrop, 0, dt * 9);

    if (!this.alive) {
      this.deathTimer += dt;
      const fallDur = 1.05 + this.mass * 0.28;
      const p = Math.min(1, this.deathTimer / fallDur);
      const easeIn = p * p;
      this.root.rotation.x = -easeIn * (Math.PI * 0.49);
      this.root.rotation.z = lerp(this.root.rotation.z, 0, dt * 6);
      this.root.position.y = Math.max(-this.config.height * 0.04, this.root.position.y - 38 * dt);

      if (p >= 1 && !this.deathCrashed) {
        this.deathCrashed = true;
        const crashPos = this.root.position
          .clone()
          .add(new THREE.Vector3(0, 0.5, this.config.height * 0.45));
        context.onTitanGroundCrash?.(crashPos, this.mass, this.root.position.z);
      }

      if (this.deathTimer > fallDur + 2.4) {
        this.shouldRemove = true;
      }
      return;
    }

    // ── SKILL 1 STATES: GRABBED / THROWN / KNOCKED_DOWN ──
    if (this.state === 'grabbed') {
      if (this.rig.isSkinnedModel && this.rig.updateProceduralPose) {
        this.rig.updateProceduralPose(dt, 'grabbed', { flinch: this._flinch });
        return;
      }
      const flail = Math.sin(performance.now() * 0.025) * 0.65;
      const j = this.rig.joints;
      j.leftArm.shoulder.rotation.x = -1.6 + flail;
      j.rightArm.shoulder.rotation.x = -1.6 - flail;
      j.leftLeg.hip.rotation.x = flail * 0.6;
      j.rightLeg.hip.rotation.x = -flail * 0.6;
      return;
    }

    if (this.state === 'thrown') {
      this.throwAge += dt;
      this.throwVel.y -= 54 * dt;
      this.root.position.addScaledVector(this.throwVel, dt);
      this.root.position.x = Math.max(-72, Math.min(72, this.root.position.x));
      this.root.position.z = Math.max(12, Math.min(188, this.root.position.z));
      this.root.rotation.x -= dt * 4.8;
      this.root.rotation.z += dt * 2.6;

      // Check mid-air collision against another alive enemy Titan
      let hitOther = null;
      if (this.throwAge > 0.08 && context.allTitans) {
        for (const other of context.allTitans) {
          if (other === this || !other.alive || other.state === 'grabbed') continue;
          const distXZ = Math.hypot(
            other.root.position.x - this.root.position.x,
            other.root.position.z - this.root.position.z
          );
          if (distXZ < 18.5 && this.root.position.y < other.config.height * 0.95) {
            hitOther = other;
            break;
          }
        }
      }

      if (hitOther || this.root.position.y <= 0.15 || this.throwAge > 3.0) {
        const impactPos = this.root.position.clone();
        impactPos.y = Math.max(2, impactPos.y);
        this.root.position.y = 0;
        context.onThrownTitanImpact?.(this, hitOther, impactPos);
      }
      return;
    }

    if (this.state === 'knocked_down') {
      this.standupTimer -= dt;
      // Stay flat on ground, then smoothly rise up during the final 0.7s
      if (this.standupTimer > 0.7) {
        this.root.rotation.x = lerp(this.root.rotation.x, -Math.PI * 0.48, dt * 8);
        this.root.rotation.z = lerp(this.root.rotation.z, 0, dt * 8);
        this.root.position.y = lerp(this.root.position.y, 0, dt * 10);
      } else {
        const riseT = 1 - Math.max(0, this.standupTimer) / 0.7;
        this.root.rotation.x = -(1 - riseT) * (Math.PI * 0.48);
        this.root.rotation.z = 0;
      }
      if (this.standupTimer <= 0) {
        this.root.rotation.x = 0;
        this.root.rotation.z = 0;
        this.state = 'move';
        this.rig.updateHealthBar(this.hp / this.maxHp, false, this.config.name, this.ghostHp / this.maxHp);
      }
      return;
    }

    // Colossal Wall / Iron Wall ambient rising furnace steam
    if (this.type === 'wall' || this.isIronWall) {
      this.steamTimer -= dt;
      if (this.steamTimer <= 0) {
        this.steamTimer = this.isIronWall ? 0.16 : 0.22 + Math.random() * 0.2;
        const shoulderPos = new THREE.Vector3();
        (Math.random() < 0.5 ? this.rig.anchors.leftShoulder : this.rig.anchors.rightShoulder)
          .getWorldPosition(shoulderPos);
        context.onAmbientSteam?.(shoulderPos);
      }
    }

    // Downed / Kneeling Boss Phase (damaged knees exposed!)
    if (this.state === 'downed') {
      this.downedTimer -= dt;
      this._animateDowned(dt);
      this.rig.damagedKnees?.animate(dt, camera.position);
      this._applyCurrentFlinch();
      if (this.downedTimer <= 0) {
        this.state = 'move';
        this.kneesExposed = false;
        this.rig.damagedKnees?.setExposed(false);
        this.weakPointTimer = 1.8;
        context.onBossRecovered?.(this);
        this.rig.updateHealthBar(this.hp / this.maxHp, false, this.config.name, this.ghostHp / this.maxHp);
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
        // After 8-10s, immediately relocate the weak point to a different body part!
        this.spawnWeakPoint(context);
      }
    } else if (this.weakPointTimer <= 0) {
      this.spawnWeakPoint(context);
    }

    // Stagger state
    if (this.state === 'stagger') {
      this.staggerTimer -= dt;
      this._animateStagger(dt);
      this._applyCurrentFlinch();
      if (this.staggerTimer <= 0) {
        this.state = 'move';
        this.rig.updateHealthBar(
          this.hp / this.maxHp,
          false,
          this.config.name,
          this.ghostHp / this.maxHp
        );
      }
      return;
    }

    // ── TARGETING: Colossal Wall Titans clash with an active Bone Titan if within melee proximity ──
    const distToBone = context.boneTitanPos
      ? Math.hypot(
          context.boneTitanPos.x - this.root.position.x,
          context.boneTitanPos.z - this.root.position.z
        )
      : Infinity;
    const targetBoneTitan = Boolean(context.boneTitanPos) && !this.isIronWall && distToBone < 110;

    let targetX = this.laneX;
    let targetZ = this.stopZ;

    if (targetBoneTitan) {
      targetX = context.boneTitanPos.x;
      targetZ = context.boneTitanPos.z;
    } else {
      // Hold dedicated wide lane across the 320m megawall so Titans NEVER converge into a single line!
      this.targetX = this.laneX;
      targetX = this.laneX;
    }

    const dx = targetX - this.root.position.x;
    const dz = targetZ - this.root.position.z;
    const distToTarget = Math.hypot(dx, dz);

    // Smoothly turn toward target (local +Z is forward)
    let targetYaw;
    if (targetBoneTitan) {
      targetYaw = Math.atan2(dx, dz);
    } else {
      const forwardDist = Math.max(8, this.root.position.z - 2);
      targetYaw = Math.PI - Math.atan2(dx, forwardDist);
    }
    this.root.rotation.y = lerpAngle(
      this.root.rotation.y,
      targetYaw,
      dt * (4.5 / Math.sqrt(this.mass))
    );

    const inAttackRange = targetBoneTitan
      ? distToTarget <= 54.0
      : this.root.position.z <= this.stopZ + 0.5;

    if (this.state === 'move') {
      if (!inAttackRange) {
        const moveStep = this.config.speed * dt;
        if (targetBoneTitan && distToTarget > 0.1) {
          this.root.position.x += (dx / distToTarget) * moveStep;
          this.root.position.z += (dz / distToTarget) * moveStep;
        } else {
          this.root.position.z -= moveStep;
          this.root.position.x += Math.sign(dx) * Math.min(Math.abs(dx), moveStep * 0.45);
        }
        // Strong Titan-to-Titan separation so 128m colossi keep wide majestic spacing
        if (context.allTitans) {
          for (const other of context.allTitans) {
            if (other === this || !other.alive || other.state === 'grabbed' || other.state === 'thrown') continue;
            const sepX = this.root.position.x - other.root.position.x;
            const sepZ = this.root.position.z - other.root.position.z;
            const sepDist = Math.hypot(sepX, sepZ);
            const minSep = 68.0;
            if (sepDist > 0.01 && sepDist < minSep) {
              const push = ((minSep - sepDist) / minSep) * 14.0 * dt;
              this.root.position.x += (sepX / sepDist) * push;
              this.root.position.z += (sepZ / sepDist) * push * 0.35;
            }
          }
        }
        this.root.position.x = Math.max(-210, Math.min(210, this.root.position.x));
        this.root.position.z = Math.max(20, Math.min(510, this.root.position.z));
        this._animateWalk(dt, context);
      } else {
        // In attack range
        this._animateIdle(dt);
        this.attackCooldown -= dt;
        if (this.attackCooldown <= 0) {
          this.state = 'windup';
          this.stateTimer = 0;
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
      if (this.stateTimer >= 0.68) {
        this.state = 'move';
        this.attackCooldown = this.config.attackCooldown * (0.85 + Math.random() * 0.3);
      }
    }

    // Apply bounded localized recoil ONLY to the affected hit body part
    this._applyCurrentFlinch();
  }

  getHeightGapDamageMult(wallHeight = WORLD.WALL_HEIGHT) {
    const baseHeight = this.config.baseHeight || this.config.height;
    const baseGap = baseHeight - WORLD.WALL_HEIGHT;
    const curGap = this.config.height - wallHeight;
    const extraGap = curGap - baseGap;
    // Day 1 baseline: extraGap = 0 -> exact 1.0x damage; larger gap deals more damage
    return Math.max(0.65, 1.0 + extraGap * 0.032);
  }

  _executeAttack(context) {
    const wallHeight = context.wallHeight || WORLD.WALL_HEIGHT;
    const heightMult = this.getHeightGapDamageMult(wallHeight);
    const scaledDamage = Math.max(1, Math.round(this.config.damage * heightMult));

    if (context.boneTitanPos && !this.isIronWall) {
      const dist = Math.hypot(
        context.boneTitanPos.x - this.root.position.x,
        context.boneTitanPos.z - this.root.position.z
      );
      if (dist <= 34) {
        context.onBoneTitanHit?.(
          'wall',
          context.boneTitanPos.clone().add(new THREE.Vector3(0, 28, 0))
        );
        return;
      }
    }

    // Slam the Main Gate
    const gateImpactY = (WORLD.GATE_HEIGHT * (wallHeight / WORLD.WALL_HEIGHT)) * 0.5;
    context.onGateSlam(
      scaledDamage,
      new THREE.Vector3(this.root.position.x * 0.4, gateImpactY, WORLD.WALL_DEPTH / 2 + 1)
    );
  }

  _animateWalk(dt, context) {
    // Slower stride cadence for colossal giants sells massive rigid inertia & weight
    const strideRate = this.isIronWall ? 1.1 : 1.55;
    const prevSin = Math.sin(this.animTime);
    this.animTime += dt * strideRate;
    const curSin = Math.sin(this.animTime);

    // Detect heavy foot plant at each zero-crossing of the stride cycle
    if ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0)) {
      const footAnchor = curSin >= 0 ? this.rig.anchors.leftFoot : this.rig.anchors.rightFoot;
      const footPos = new THREE.Vector3();
      footAnchor.getWorldPosition(footPos);
      this.stompDrop = this.config.height * 0.032; // heavy downward hip settle on impact
      context.onTitanFootstep?.(footPos, this.mass, this.root.position.z);
    }

    if (this.rig.isSkinnedModel && this.rig.updateProceduralPose) {
      this.rig.updateProceduralPose(dt, 'walk', {
        animTime: this.animTime,
        stompDrop: this.stompDrop,
        flinch: this._flinch,
      });
      return;
    }

    const swing = curSin * (this.type === 'attack' ? 0.72 : this.isIronWall ? 0.36 : 0.46);
    const j = this.rig.joints;

    j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, swing, dt * 10);
    j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, -swing, dt * 10);
    j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, Math.max(0, -swing * 0.85), dt * 10);
    j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, Math.max(0, swing * 0.85), dt * 10);

    j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -swing * 0.72, dt * 7);
    j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, swing * 0.72, dt * 7);
    j.leftArm.elbow.rotation.x = lerp(j.leftArm.elbow.rotation.x, -0.38, dt * 7);
    j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.38, dt * 7);

    const forwardLean = this.type === 'attack' ? 0.24 : 0.1;
    j.spine.rotation.x = lerp(j.spine.rotation.x, forwardLean, dt * 6);
    j.spine.rotation.y = lerp(j.spine.rotation.y, 0, dt * 8);
    j.spine.rotation.z = lerp(j.spine.rotation.z, Math.cos(this.animTime) * (this.type === 'wall' || this.isIronWall ? 0.09 : 0.06), dt * 7);
    j.head.rotation.x = lerp(j.head.rotation.x, 0.05, dt * 8);

    // Weighted hip bob minus downward stomp settle
    const bob = Math.abs(curSin) * (this.config.height * 0.022) - this.stompDrop;
    j.hips.position.y = lerp(j.hips.position.y, this.rig.hipBaseY + bob, dt * 12);
  }

  _animateIdle(dt) {
    this.animTime += dt * 2.1;
    if (this.rig.isSkinnedModel && this.rig.updateProceduralPose) {
      this.rig.updateProceduralPose(dt, 'idle', {
        animTime: this.animTime,
        flinch: this._flinch,
      });
      return;
    }
    const j = this.rig.joints;
    j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, 0, dt * 6);
    j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, 0, dt * 6);
    j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, 0.08, dt * 6);
    j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, 0.08, dt * 6);
    j.spine.rotation.x = lerp(j.spine.rotation.x, 0.06 + Math.sin(this.animTime) * 0.03, dt * 5);
    j.spine.rotation.y = lerp(j.spine.rotation.y, 0, dt * 8);
    j.head.rotation.x = lerp(j.head.rotation.x, 0, dt * 8);
    j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.2, dt * 5);
    j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.2, dt * 5);
    j.hips.position.y = lerp(j.hips.position.y, this.rig.hipBaseY, dt * 8);
  }

  _animateAttackWindup(t, dt) {
    if (this.rig.isSkinnedModel && this.rig.updateProceduralPose) {
      this.rig.updateProceduralPose(dt, 'windup', {
        windupT: t,
        flinch: this._flinch,
      });
      return;
    }
    const j = this.rig.joints;
    // Cubic ease-in anticipation for heavy telegraphing
    const ease = t * t;
    if (this.type === 'wall' || this.isIronWall) {
      j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -2.85 * ease, dt * 8);
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -2.85 * ease, dt * 8);
      j.spine.rotation.x = lerp(j.spine.rotation.x, -0.3 * ease, dt * 6);
    } else if (this.type === 'attack') {
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -1.75, dt * 10);
      j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.8, dt * 10);
      j.spine.rotation.y = lerp(j.spine.rotation.y, -0.5, dt * 8);
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.3, dt * 8);
    } else if (this.type === 'rock') {
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -2.6, dt * 8);
      j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, -0.7, dt * 8);
      j.spine.rotation.y = lerp(j.spine.rotation.y, -0.6, dt * 7);
      j.spine.rotation.x = lerp(j.spine.rotation.x, -0.22, dt * 7);
    }
  }

  _animateAttackRecover(dt) {
    if (this.rig.isSkinnedModel && this.rig.updateProceduralPose) {
      this.rig.updateProceduralPose(dt, 'recover', { flinch: this._flinch });
      return;
    }
    const j = this.rig.joints;
    if (this.type === 'wall' || this.isIronWall) {
      j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.35, dt * 18);
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.35, dt * 18);
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.45, dt * 16);
    } else if (this.type === 'attack') {
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -1.0, dt * 16);
      j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, 0.68, dt * 16);
      j.spine.rotation.y = lerp(j.spine.rotation.y, 0.55, dt * 16);
    } else if (this.type === 'rock') {
      j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.35, dt * 18);
      j.rightArm.elbow.rotation.x = lerp(j.rightArm.elbow.rotation.x, 0.0, dt * 16);
      j.spine.rotation.y = lerp(j.spine.rotation.y, 0.45, dt * 16);
      j.spine.rotation.x = lerp(j.spine.rotation.x, 0.28, dt * 14);
    }
  }

  _animateDowned(dt) {
    if (this.rig.isSkinnedModel && this.rig.updateProceduralPose) {
      this.rig.updateProceduralPose(dt, 'downed', { flinch: this._flinch });
      return;
    }
    const j = this.rig.joints;
    const heave = Math.sin(performance.now() * 0.006) * 0.05;
    // Crash heavily onto both knees — damaged knees jut forward in clear view of the wall!
    j.hips.position.y = lerp(j.hips.position.y, this.rig.hipBaseY * 0.44, dt * 6);
    j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, -0.85, dt * 6);
    j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, -0.85, dt * 6);
    j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, 1.55, dt * 6);
    j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, 1.55, dt * 6);

    j.spine.rotation.x = lerp(j.spine.rotation.x, 0.45 + heave, dt * 5);
    j.spine.rotation.y = lerp(j.spine.rotation.y, 0, dt * 6);
    j.spine.rotation.z = lerp(j.spine.rotation.z, 0, dt * 6);
    j.head.rotation.x = lerp(j.head.rotation.x, 0.35, dt * 6);

    // Colossal arms slump downward to the ground
    j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.55, dt * 5);
    j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.55, dt * 5);
    j.leftArm.shoulder.rotation.z = lerp(j.leftArm.shoulder.rotation.z, 0.35, dt * 5);
    j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.35, dt * 5);
  }

  _animateStagger(dt) {
    if (this.rig.isSkinnedModel && this.rig.updateProceduralPose) {
      this.rig.updateProceduralPose(dt, 'stagger', { flinch: this._flinch });
      return;
    }
    const j = this.rig.joints;
    const wobble = Math.sin(performance.now() * 0.012) * 0.16;
    j.hips.position.y = lerp(j.hips.position.y, this.rig.hipBaseY * 0.8, dt * 8);
    j.leftLeg.hip.rotation.x = lerp(j.leftLeg.hip.rotation.x, -0.48, dt * 8);
    j.rightLeg.hip.rotation.x = lerp(j.rightLeg.hip.rotation.x, -0.48, dt * 8);
    j.leftLeg.knee.rotation.x = lerp(j.leftLeg.knee.rotation.x, 0.9, dt * 8);
    j.rightLeg.knee.rotation.x = lerp(j.rightLeg.knee.rotation.x, 0.9, dt * 8);

    j.spine.rotation.x = lerp(j.spine.rotation.x, -0.35, dt * 7);
    j.spine.rotation.y = lerp(j.spine.rotation.y, 0, dt * 8);
    j.spine.rotation.z = lerp(j.spine.rotation.z, wobble, dt * 9);
    j.head.rotation.x = lerp(j.head.rotation.x, -0.48, dt * 8);

    j.leftArm.shoulder.rotation.x = lerp(j.leftArm.shoulder.rotation.x, -0.4 + wobble, dt * 7);
    j.rightArm.shoulder.rotation.x = lerp(j.rightArm.shoulder.rotation.x, -0.4 - wobble, dt * 7);
    j.leftArm.shoulder.rotation.z = lerp(j.leftArm.shoulder.rotation.z, 0.48, dt * 7);
    j.rightArm.shoulder.rotation.z = lerp(j.rightArm.shoulder.rotation.z, -0.48, dt * 7);
  }

  dispose() {
    this.scene.remove(this.root);
    if (this.rig.isSkinnedModel) {
      // Preserve shared cached FBX geometries across Titan instances
      this.root.traverse((obj) => {
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      return;
    }
    this.root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
