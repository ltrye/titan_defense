import * as THREE from 'three';
import { BASE_STATS, TITAN_RAGE } from './config/constants.js';
import { rollUpgradeChoices } from './config/upgrades.js';
import { createSceneContext } from './engine/scene.js';
import { audio } from './engine/audio.js';
import { ParticleSystem } from './engine/particles.js';
import { createWallTown } from './world/wallTown.js';
import { PlayerController } from './entities/player.js';
import { BoneTitanController } from './entities/boneTitan.js';
import { SquadManager } from './entities/squad.js';
import { ProjectileManager } from './entities/projectiles.js';
import { WaveManager } from './systems/waveManager.js';
import { HudController } from './systems/hud.js';
import { TouchControls } from './systems/touchControls.js';

function createFreshRunState() {
  const startFullRage = new URLSearchParams(window.location.search).get('rage') === '1';
  return {
    day: 1,
    kills: 0,
    squadMaxHp: BASE_STATS.SQUAD_MAX_HP,
    squadHp: BASE_STATS.SQUAD_MAX_HP,
    gateMaxHp: BASE_STATS.GATE_MAX_HP,
    gateHp: BASE_STATS.GATE_MAX_HP,
    soldierCount: BASE_STATS.STARTING_SOLDIERS,
    moveSpeed: BASE_STATS.PLAYER_MOVE_SPEED,

    playerDamage: BASE_STATS.RIFLE_DAMAGE,
    weakPointMultiplier: BASE_STATS.WEAK_POINT_MULTIPLIER,
    fireInterval: BASE_STATS.RIFLE_FIRE_INTERVAL,
    magSize: BASE_STATS.RIFLE_MAG_SIZE,
    reloadTime: BASE_STATS.RIFLE_RELOAD_TIME,
    rifleRange: BASE_STATS.RIFLE_RANGE,

    soldierDamage: BASE_STATS.SOLDIER_DAMAGE,
    soldierFireInterval: BASE_STATS.SOLDIER_FIRE_INTERVAL,
    soldierRange: BASE_STATS.SOLDIER_RANGE,

    // Titan Rage (Bone Titan) skill state
    rage: startFullRage ? TITAN_RAGE.MAX_RAGE : 0,
    rageMax: TITAN_RAGE.MAX_RAGE,
    rageDuration: TITAN_RAGE.BASE_DURATION,
    rageGainMult: 1.0,
    bonePunchDamage: TITAN_RAGE.PUNCH_DAMAGE,
  };
}

class TitanDefenseGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = createSceneContext(this.canvas);
    this.scene = this.ctx.scene;
    this.camera = this.ctx.camera;
    this.renderer = this.ctx.renderer;

    this.wallTown = createWallTown(this.scene);
    this.particles = new ParticleSystem(this.scene);
    this.player = new PlayerController(this.scene, this.camera, this.canvas);
    this.boneTitan = new BoneTitanController(this.scene, this.camera);
    this.squad = new SquadManager(this.scene);
    this.projectiles = new ProjectileManager(this.scene);
    this.waves = new WaveManager(this.scene);
    this.hud = new HudController();
    this.autoFireRaycaster = new THREE.Raycaster();
    this.touchControls = new TouchControls(this.canvas, {
      onReload: () => {
        if (this.mode === 'playing' && !this.rageActive) {
          this.player.startReload(this.state, () => audio.playReload());
        }
      },
      onPause: () => {
        if (this.mode === 'playing') {
          this._pauseGame();
        }
      },
      onRage: () => {
        if (this.mode === 'playing') {
          this._tryActivateTitanRage();
        }
      },
    });

    this.state = createFreshRunState();
    this.titans = [];
    this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'upgrade' | 'gameover'
    this.hitstopTimer = 0;
    this.rageActive = false;
    this.rageTimeLeft = 0;

    this._bindUI();
    this._setupShowcaseScene();

    this.lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _setupShowcaseScene() {
    this.squad.setSoldierCount(this.state.soldierCount);
    this.player.reset(this.state);
    this.hud.showScreen('title');
  }

  _pauseGame() {
    this.mode = 'paused';
    this.touchControls.reset();
    this.player.exitPointerLock();
    this.hud.showScreen('paused');
  }

  _resumeGame() {
    audio.unlock();
    this.mode = 'playing';
    this.hud.showScreen('playing');
    if (!this.touchControls.enabled) {
      this.player.requestPointerLock();
    }
  }

  _bindUI() {
    this.hud.el.btnStart.addEventListener('click', () => {
      audio.unlock();
      this.startNewRun();
    });

    this.hud.el.btnResume.addEventListener('click', () => {
      this._resumeGame();
    });

    this.hud.el.btnRestartPause.addEventListener('click', () => {
      audio.unlock();
      this.startNewRun();
    });

    this.hud.el.btnRetry.addEventListener('click', () => {
      audio.unlock();
      this.startNewRun();
    });

    // Clicking canvas during active play re-locks pointer (desktop only)
    this.canvas.addEventListener('click', () => {
      if (this.mode === 'playing' && !this.touchControls.enabled && !this.player.isPointerLocked) {
        audio.unlock();
        this.player.requestPointerLock();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.mode === 'playing') {
          this._pauseGame();
        } else if (this.mode === 'paused') {
          this._resumeGame();
        }
      } else if ((e.code === 'KeyQ' || e.code === 'KeyE') && this.mode === 'playing') {
        this._tryActivateTitanRage();
      }
    });
  }

  _clearEntities() {
    for (const t of this.titans) t.dispose();
    this.titans = [];
    this.projectiles.clear();
    this.particles.clear();
  }

  startNewRun() {
    this._endTitanRage(false);
    this._clearEntities();
    this.touchControls.reset();
    this.state = createFreshRunState();
    this.wallTown.setGateHealthRatio(1);
    this.squad.setSoldierCount(this.state.soldierCount);
    this.player.reset(this.state);
    const startBoss = new URLSearchParams(window.location.search).get('boss') === '1';
    this._beginDay(startBoss ? 6 : 1);
  }

  _beginDay(day) {
    this.state.day = day;
    this.waves.startDay(day);
    this.mode = 'playing';
    this.hud.showScreen('playing');
    if (day % 6 !== 0) {
      this.hud.showAlert(`DAY ${day} — DEFEND THE WALL!`, 2600);
    }
    if (!this.touchControls.enabled) {
      this.player.requestPointerLock();
    }
  }

  _handlePlayerFire() {
    audio.playRifleShot(true);
    const muzzlePos = this.player.getMuzzleWorldPos();
    this.particles.spawnMuzzleFlash(muzzlePos);
    this.particles.spawnShellCasing(
      this.player.getEjectionWorldPos(),
      this.player.getRightDir()
    );

    const raycaster = this.player.getAimRay();
    raycaster.far = this.state.rifleRange;

    // Collect all active titan hitboxes (damaged knee & weak point hitboxes included)
    const targets = [];
    for (const titan of this.titans) {
      if (!titan.alive) continue;
      targets.push(...titan.getRaycastTargets());
    }

    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      // Prioritize exposed damaged knees or weak points if ray passes through closely
      const kneeHit = hits.find((h) => h.object.userData.isDamagedKnee);
      const wpHit = hits.find((h) => h.object.userData.isWeakPoint);
      const hit = kneeHit || wpHit || hits[0];
      const { titanId, partName, isWeakPoint, isDamagedKnee } = hit.object.userData;
      const titan = this.titans.find((t) => t.id === titanId);

      // Compute outward world-space surface normal for directional impact sparks/flesh
      const worldNormal = hit.face
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
        : raycaster.ray.direction.clone().negate();

      this.particles.spawnTracer(
        muzzlePos,
        hit.point,
        isWeakPoint || isDamagedKnee ? 0xffe066 : 0xffe8a8,
        true
      );

      if (titan && titan.alive) {
        const impactScale = titan.config.height / 28;
        const res = titan.takeDamage(
          this.state.playerDamage,
          partName,
          Boolean(isWeakPoint),
          hit.point,
          {
            onWeakPointHit: (t, pos, tickDmg, progress) => {
              audio.playWeakPointTick(progress);
              this.particles.spawnWeakPointHit(
                pos,
                worldNormal,
                progress,
                this.camera.position,
                impactScale
              );
              this.hud.showHitmarker('crit');
              this.hud.spawnFloatingDamage(pos, this.camera, `${tickDmg}`, true);
              this.player.addCameraShake(0.08 + progress * 0.08);
            },
            onWeakPointShatter: (t, pos, shatterDmg) => {
              audio.playWeakPointHit();
              this.particles.spawnWeakPointShatter(pos, this.camera.position, impactScale);
              this.hud.showHitmarker('shatter');
              this.hud.flashImpact();
              this.hud.vibrate([25, 15, 50]);
              this.hud.spawnFloatingDamage(pos, this.camera, `${shatterDmg} SHATTER!`, true);
              this.hud.showAlert(
                `${t.config.name.toUpperCase()} STAGGERED (${t.config.staggerDuration.toFixed(1)}s)!`,
                2200
              );
              this.player.addCameraShake(0.75);
              this.player.addFovKick(4.5);
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
            },
            onBossWeakPointBreak: (t, pos, chipDmg, count, total) => {
              audio.playWeakPointHit();
              this.particles.spawnWeakPointShatter(pos, this.camera.position, impactScale * 0.9);
              this.hud.showHitmarker('shatter');
              this.hud.flashImpact();
              this.hud.vibrate([30, 15, 55]);
              this.hud.spawnFloatingDamage(pos, this.camera, `BREAK ${count}/${total}!`, true);
              this.hud.showAlert(
                `IRON WALL WEAK POINT BROKEN (${count}/${total}) — BREAK 1 MORE TO TOPPLE HIM!`,
                2800
              );
              this.player.addCameraShake(0.8);
              this.player.addFovKick(4.2);
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);
            },
            onBossDowned: (t, pos) => {
              audio.playWeakPointHit();
              audio.playHeavyImpact();
              this.particles.spawnWeakPointShatter(pos, this.camera.position, impactScale);
              this.particles.spawnTitanCollapseImpact(t.root.position.clone(), 2.8);
              this.hud.showHitmarker('shatter');
              this.hud.flashImpact();
              this.hud.vibrate([60, 25, 90]);
              this.hud.spawnFloatingDamage(pos, this.camera, 'KNEES DAMAGED!', true);
              this.hud.showAlert(
                'IRON WALL FELL ON HIS KNEES! SHOOT HIS DAMAGED KNEES NOW!',
                4200
              );
              this.player.addCameraShake(1.15);
              this.player.addFovKick(5.5);
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.08);
            },
            onDamagedKneeHit: (t, pos, kneeDmg) => {
              audio.playKneeCritHit();
              this.particles.spawnWeakPointHit(pos, worldNormal, 0.85, this.camera.position, impactScale * 0.85);
              this.hud.showHitmarker('crit');
              this.hud.spawnFloatingDamage(pos, this.camera, `${kneeDmg} KNEE!`, true);
              this.player.addCameraShake(0.14);
            },
            onTitanKilled: (t) => {
              this._onTitanKilled(t, true);
            },
          },
          this.state.weakPointMultiplier,
          Boolean(isDamagedKnee)
        );

        if (!res.hitWeakPoint && !res.hitDamagedKnee) {
          if (res.deflected) {
            // Mutated iron armor / armored boss deflection feedback
            if (res.hitIron) {
              audio.playIronClang();
              this.particles.spawnBurst(hit.point, {
                count: 9,
                color: 0xaad4ff,
                speed: 22,
                size: 0.28,
                gravity: 16,
                life: 0.24,
                normal: worldNormal,
                spread: 0.72,
              });
              this.hud.spawnFloatingDamage(hit.point, this.camera, 'IRON', false);
            } else {
              audio.playBodyHit(true);
              this.particles.spawnBulletImpact(hit.point, worldNormal, {
                isRock: true,
                cameraPos: this.camera.position,
                scale: impactScale * 0.7,
              });
              this.hud.spawnFloatingDamage(
                hit.point,
                this.camera,
                `${res.actualDamage ?? 2}`,
                false
              );
            }
            this.hud.showHitmarker('body');
          } else {
            audio.playBodyHit(titan.type === 'rock');
            this.particles.spawnBulletImpact(hit.point, worldNormal, {
              isRock: titan.type === 'rock',
              cameraPos: this.camera.position,
              scale: impactScale,
            });
            this.hud.showHitmarker('body');
            this.hud.spawnFloatingDamage(
              hit.point,
              this.camera,
              `${Math.round(this.state.playerDamage)}`,
              false
            );
          }
        }
      }
    } else {
      const missPoint = raycaster.ray.origin
        .clone()
        .addScaledVector(raycaster.ray.direction, 180);
      this.particles.spawnTracer(muzzlePos, missPoint, 0xffe8a8, true);
    }
  }

  _onTitanKilled(titan, byPlayer = false) {
    this.state.kills += 1;
    audio.playTitanDeath();

    if (byPlayer) {
      this.hud.showHitmarker('shatter');
      this.hud.flashImpact();
      this.hud.vibrate([40, 20, 70]);
      this.player.addCameraShake(0.65);
      this.player.addFovKick(3.8);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.07);
    }

    // Accumulate Titan Rage on every Titan kill (while not already transformed)
    if (!this.rageActive && this.state.rage < this.state.rageMax) {
      const baseGain = TITAN_RAGE.RAGE_PER_KILL[titan.type] || 34;
      const gain = baseGain * this.state.rageGainMult;
      const wasReady = this.state.rage >= this.state.rageMax;
      this.state.rage = Math.min(this.state.rageMax, this.state.rage + gain);
      if (!wasReady && this.state.rage >= this.state.rageMax) {
        audio.playRageReady();
        const prompt = this.touchControls.enabled ? 'TAP RAGE' : 'PRESS [Q]';
        this.hud.showAlert(`TITAN RAGE READY! ${prompt} TO UNLEASH BONE TITAN!`, 3200);
      }
    }
  }

  _tryActivateTitanRage() {
    if (this.rageActive || this.state.rage < this.state.rageMax) return;
    this.state.rage = 0;
    this.rageActive = true;
    this.rageTimeLeft = this.state.rageDuration;

    // Hide human leader on the wall & unleash the colossal Bone Titan onto the battlefield!
    this.player.rig.root.visible = false;
    this.player.isZooming = false;
    this.touchControls.isZooming = false;
    this.boneTitan.activate(this.player.rig.root.position.x, this.player.yaw);

    const pos = this.boneTitan.getPosition();
    this.particles.spawnTransformationLightning(pos);
    audio.playTransformation();
    this.hud.flashImpact();
    this.hud.vibrate([70, 30, 100]);
    this.player.addCameraShake(1.15);
    this.player.addFovKick(5.8);
    this.hud.showAlert('TITAN RAGE — BONE TITAN UNLEASHED!', 2600);
  }

  _endTitanRage(withSteam = true) {
    if (!this.rageActive) return;
    if (withSteam) {
      const pos = this.boneTitan.getPosition();
      this.particles.spawnBurst(new THREE.Vector3(pos.x, 16, pos.z), {
        count: 30,
        color: 0xf4efe6,
        speed: 14,
        size: 4.2,
        gravity: -7.5,
        drag: 1.2,
        life: 1.4,
        grow: true,
        useSphere: true,
      });
      this.hud.showAlert('BONE TITAN FORM ENDED — BACK ON THE WALL!', 2000);
    }
    this.rageActive = false;
    this.rageTimeLeft = 0;
    this.boneTitan.deactivate();
    this.player.rig.root.visible = true;
    this.touchControls.setRageUi(this.state.rage >= this.state.rageMax, false);
  }

  _handleBonePunch({ origin, fistPos, forward, isSlam }) {
    const reach = isSlam ? TITAN_RAGE.PUNCH_RANGE * 1.22 : TITAN_RAGE.PUNCH_RANGE;
    const damage = Math.round(this.state.bonePunchDamage * (isSlam ? 1.58 : 1.0));
    let hitCount = 0;

    // Smash any incoming Rock Titan boulders in range
    for (let i = this.projectiles.boulders.length - 1; i >= 0; i--) {
      const b = this.projectiles.boulders[i];
      if (b.mesh.position.distanceTo(fistPos) < 16) {
        this.particles.spawnDustCloud(b.mesh.position.clone(), 1.6);
        this.scene.remove(b.mesh);
        this.projectiles.boulders.splice(i, 1);
      }
    }

    for (const titan of this.titans) {
      if (!titan.alive) continue;
      const toEnemy = new THREE.Vector3(
        titan.root.position.x - origin.x,
        0,
        titan.root.position.z - origin.z
      );
      const dist = toEnemy.length();
      if (dist > reach) continue;

      const dir = dist > 0.01 ? toEnemy.clone().divideScalar(dist) : forward.clone();
      const dot = dir.dot(forward);
      // Generous wide colossal punch arc (or immediate point-blank cleave)
      if (dot < -0.15 && dist > 18) continue;

      hitCount += 1;
      const impactPos = titan
        .getAimCenter()
        .lerp(fistPos, 0.35);

      // Massive knockback away from Bone Titan & wall (reduced on colossal Iron Wall boss)
      const knock = (isSlam ? 18 : 12) * (titan.isIronWall ? 0.3 : 1.0);
      titan.root.position.x = Math.max(-64, Math.min(64, titan.root.position.x + dir.x * knock));
      titan.root.position.z = Math.min(182, titan.root.position.z + Math.max(2, dir.z * knock));
      titan.triggerStagger();

      this.particles.spawnBonePunchBurst(impactPos, this.camera.position, isSlam);

      // Against Iron Wall: lethal when hitting his downed knees; armored heavy hit while standing
      const punchPart = titan.isIronWall && titan.kneesExposed ? 'leftKnee' : 'torso';
      const punchDamage = titan.isIronWall && titan.kneesExposed ? Math.round(damage / 4.8) : damage;
      const shownDamage = titan.isIronWall && !titan.kneesExposed ? Math.round(damage * 0.2) : damage;

      this.hud.spawnFloatingDamage(
        impactPos,
        this.camera,
        `${shownDamage} ${isSlam ? 'BONE SLAM!' : 'BONE CRUSH!'}`,
        true
      );

      titan.takeDamage(
        punchDamage,
        punchPart,
        false,
        impactPos,
        {
          onTitanKilled: (t) => {
            this._onTitanKilled(t, true);
          },
        },
        this.state.weakPointMultiplier,
        titan.isIronWall && titan.kneesExposed
      );
    }

    if (hitCount > 0) {
      audio.playBonePunch(true, isSlam);
      this.hud.showHitmarker('shatter');
      this.hud.flashImpact();
      this.hud.vibrate(isSlam ? [45, 20, 75] : [30, 15, 45]);
      this.player.addCameraShake(isSlam ? 1.1 : 0.8);
      this.player.addFovKick(isSlam ? 5.2 : 3.4);
      this.hitstopTimer = Math.max(this.hitstopTimer, isSlam ? 0.075 : 0.05);
    } else {
      audio.playBonePunch(false, isSlam);
      this.player.addCameraShake(isSlam ? 0.42 : 0.24);
      this.player.addFovKick(isSlam ? 2.0 : 1.1);
      if (isSlam) {
        this.particles.spawnFootstepDust(fistPos, 2.2);
      }
    }
  }

  _handleSoldierShot(titan, muzzlePos, hitPos, damage) {
    audio.playRifleShot(false);
    this.particles.spawnMuzzleFlash(muzzlePos);
    this.particles.spawnTracer(muzzlePos, hitPos, 0xffd990, false);
    this.particles.spawnBurst(hitPos, {
      count: 4,
      color: titan.type === 'rock' ? 0x8a7d70 : 0xc42a22,
      speed: 8,
      size: 0.28,
      life: 0.26,
    });
    titan.takeDamage(damage, 'torso', false, hitPos, {
      onTitanKilled: (t) => {
        this._onTitanKilled(t, false);
      },
    });
  }

  _damageSquad(amount, impactPos, label) {
    if (this.mode !== 'playing') return;
    this.state.squadHp = Math.max(0, this.state.squadHp - amount);
    audio.playHeavyImpact();
    this.player.addCameraShake(0.85);
    this.player.addFovKick(3.2);
    this.hud.flashDamage();
    this.particles.spawnDustCloud(impactPos, 1.8);
    if (label) this.hud.showAlert(label, 1800);

    if (this.state.squadHp <= 0) {
      this._triggerGameOver('SQUAD WIPED OUT');
    }
  }

  _damageGate(amount, impactPos) {
    if (this.mode !== 'playing') return;
    this.state.gateHp = Math.max(0, this.state.gateHp - amount);
    this.wallTown.onGateHit();
    this.wallTown.setGateHealthRatio(this.state.gateHp / this.state.gateMaxHp);
    audio.playHeavyImpact();
    this.player.addCameraShake(1.05);
    this.player.addFovKick(3.8);
    this.hud.vibrate([50, 25, 65]);
    this.particles.spawnDustCloud(impactPos, 2.8);
    this.hud.showAlert('MAIN GATE UNDER ATTACK!', 2000);

    if (this.state.gateHp <= 0) {
      this._triggerGameOver('MAIN GATE BREACHED');
    }
  }

  _triggerGameOver(reason) {
    this._endTitanRage(false);
    this.mode = 'gameover';
    this.hitstopTimer = 0;
    this.touchControls.reset();
    this.player.exitPointerLock();
    this.hud.updateBossBar(null);
    this.hud.showGameOver(reason, this.state.day, this.state.kills);
  }

  _openDayUpgrades() {
    this._endTitanRage(false);
    this.mode = 'upgrade';
    this.hitstopTimer = 0;
    this.touchControls.reset();
    this.player.exitPointerLock();
    this.hud.updateBossBar(null);
    const choices = rollUpgradeChoices(3);
    this.hud.showUpgrades(this.state.day, choices, (picked) => {
      picked.apply(this.state);
      this.wallTown.setGateHealthRatio(this.state.gateHp / this.state.gateMaxHp);
      this.squad.setSoldierCount(this.state.soldierCount);
      this.player.ammo = this.state.magSize;
      this.player.isReloading = false;
      this._beginDay(this.state.day + 1);
    });
  }

  _getReticleTargetState() {
    const targets = [];
    for (const titan of this.titans) {
      if (titan.alive) targets.push(...titan.getRaycastTargets());
    }
    if (targets.length === 0) return 'none';
    this.autoFireRaycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.autoFireRaycaster.far = this.state.rifleRange;
    const hits = this.autoFireRaycaster.intersectObjects(targets, false);
    if (hits.length === 0) return 'none';
    const critTarget = hits.find((h) => h.object.userData.isWeakPoint || h.object.userData.isDamagedKnee);
    return critTarget ? 'weakpoint' : 'titan';
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Brief hitstop time-dilation on Weak Point Shatter / Bone Punch / Titan Kill
    let simDt = rawDt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      simDt = rawDt * 0.08;
    }

    this.wallTown.update(rawDt);
    this.particles.update(simDt);

    if (this.mode === 'playing') {
      if (this.rageActive) {
        this.rageTimeLeft -= rawDt;
        this.hud.setReticleState('none');

        this.boneTitan.update(simDt, this.player, {
          touchInput: this.touchControls.enabled ? this.touchControls : null,
          onPunchImpact: (payload) => this._handleBonePunch(payload),
          onFootstep: (footPos) => {
            this.particles.spawnFootstepDust(footPos, 2.2);
            audio.playTitanStomp(0.65);
            this.player.addCameraShake(0.32);
          },
          onSteam: (pos) => {
            this.particles.spawnBurst(pos, {
              count: 1,
              color: 0xf4efe8,
              speed: 4,
              size: 1.5,
              gravity: -5.2,
              drag: 1.2,
              life: 0.9,
              grow: true,
              useSphere: true,
            });
          },
        });

        if (this.rageTimeLeft <= 0) {
          this._endTitanRage(true);
        }
      } else {
        const reticleState = this._getReticleTargetState();
        this.hud.setReticleState(reticleState);

        const autoFireTrigger =
          this.touchControls.enabled &&
          this.touchControls.autoFire &&
          reticleState !== 'none';

        this.player.update(rawDt, this.state, {
          isActive: true,
          touchInput: this.touchControls.enabled ? this.touchControls : null,
          autoFireTrigger,
          onFire: () => this._handlePlayerFire(),
          onReloadStart: () => audio.playReload(),
        });
      }

      this.waves.update(simDt, this.titans, (msg, isBoss) => {
        this.hud.showAlert(msg, isBoss ? 4200 : 3200);
        if (isBoss) {
          audio.playBossArrival();
          this.player.addCameraShake(0.7);
        }
      });

      const titanContext = {
        playerX: this.player.rig.root.position.x,
        addCameraShake: (amt) => this.player.addCameraShake(amt),
        onBossRecovered: (boss) => {
          audio.playBossArrival();
          this.player.addCameraShake(0.65);
          this.hud.showAlert(
            `${boss.config.name.toUpperCase()} STOOD BACK UP! BREAK 2 WEAK POINTS AGAIN!`,
            3000
          );
        },
        onTitanFootstep: (footPos, mass, distZ) => {
          this.particles.spawnFootstepDust(footPos, mass);
          // Distance-attenuated stomp thud & ground tremor (stronger as giant approaches wall)
          const proximity = Math.max(0.12, 1 - Math.max(0, distZ - 14) / 170);
          const intensity = proximity * (mass * 0.52);
          audio.playTitanStomp(intensity);
          this.player.addCameraShake(intensity * 0.44);
        },
        onTitanGroundCrash: (crashPos, mass, distZ) => {
          this.particles.spawnTitanCollapseImpact(crashPos, mass);
          const proximity = Math.max(0.25, 1 - Math.max(0, distZ - 14) / 180);
          audio.playHeavyImpact();
          this.player.addCameraShake(proximity * mass * 0.55);
          this.player.addFovKick(2.2 * proximity);
        },
        onAmbientSteam: (pos) => {
          this.particles.spawnBurst(pos, {
            count: 2,
            color: 0xf4efe8,
            speed: 3.5,
            size: 1.6,
            gravity: -4.8,
            drag: 1.2,
            life: 1.15,
            grow: true,
            useSphere: true,
          });
        },
        onGateSlam: (dmg, pos) => this._damageGate(dmg, pos),
        onSquadHit: (dmg, pos, msg) => this._damageSquad(dmg, pos, msg),
        onThrowRock: (start, target, dmg) => this.projectiles.spawnBoulder(start, target, dmg),
      };

      for (let i = this.titans.length - 1; i >= 0; i--) {
        const titan = this.titans[i];
        titan.update(simDt, this.camera, titanContext);
        if (titan.shouldRemove) {
          titan.dispose();
          this.titans.splice(i, 1);
        }
      }

      this.squad.update(simDt, this.titans, this.state, {
        onSoldierShot: (titan, muzzle, hit, dmg) =>
          this._handleSoldierShot(titan, muzzle, hit, dmg),
      });

      this.projectiles.update(simDt, (impactPos, dmg) => {
        this._damageSquad(dmg, impactPos, 'INCOMING BOULDER IMPACT!');
      });

      const rageReady = this.state.rage >= this.state.rageMax;
      const rageRatio = this.rageActive
        ? Math.max(0, this.rageTimeLeft / this.state.rageDuration)
        : Math.min(1, this.state.rage / this.state.rageMax);

      if (this.touchControls.enabled) {
        this.touchControls.setRageUi(rageReady, this.rageActive);
      }

      this.hud.updateStats(this.state, this.player, this.waves.getRemainingCount(this.titans), {
        active: this.rageActive,
        ready: rageReady,
        ratio: rageRatio,
        timeLeft: Math.max(0, this.rageTimeLeft),
        isTouch: this.touchControls.enabled,
      });

      const activeBoss = this.titans.find((t) => t.isBoss && t.alive) || null;
      this.hud.updateBossBar(activeBoss);

      if (this.mode === 'playing' && this.waves.isDayCleared(this.titans)) {
        this._openDayUpgrades();
      }
    } else if (this.mode === 'title') {
      // Grand scenic camera sweep overlooking the towering 22.4m wall & battlefield
      const t = now * 0.00022;
      this.camera.position.set(Math.sin(t) * 32, 31, -12);
      this.camera.lookAt(0, 18, 60);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new TitanDefenseGame();
