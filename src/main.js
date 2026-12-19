import * as THREE from 'three';
import { BASE_STATS } from './config/constants.js';
import { rollUpgradeChoices } from './config/upgrades.js';
import { createSceneContext } from './engine/scene.js';
import { audio } from './engine/audio.js';
import { ParticleSystem } from './engine/particles.js';
import { createWallTown } from './world/wallTown.js';
import { PlayerController } from './entities/player.js';
import { SquadManager } from './entities/squad.js';
import { ProjectileManager } from './entities/projectiles.js';
import { WaveManager } from './systems/waveManager.js';
import { HudController } from './systems/hud.js';
import { TouchControls } from './systems/touchControls.js';

function createFreshRunState() {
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
    this.squad = new SquadManager(this.scene);
    this.projectiles = new ProjectileManager(this.scene);
    this.waves = new WaveManager(this.scene);
    this.hud = new HudController();
    this.autoFireRaycaster = new THREE.Raycaster();
    this.touchControls = new TouchControls(this.canvas, {
      onReload: () => {
        if (this.mode === 'playing') {
          this.player.startReload(this.state, () => audio.playReload());
        }
      },
      onPause: () => {
        if (this.mode === 'playing') {
          this._pauseGame();
        }
      },
    });

    this.state = createFreshRunState();
    this.titans = [];
    this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'upgrade' | 'gameover'
    this.hitstopTimer = 0;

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
    this._clearEntities();
    this.touchControls.reset();
    this.state = createFreshRunState();
    this.wallTown.setGateHealthRatio(1);
    this.squad.setSoldierCount(this.state.soldierCount);
    this.player.reset(this.state);
    this._beginDay(1);
  }

  _beginDay(day) {
    this.state.day = day;
    this.waves.startDay(day);
    this.mode = 'playing';
    this.hud.showScreen('playing');
    this.hud.showAlert(`DAY ${day} — DEFEND THE WALL!`, 2600);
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

    // Collect all active titan hitboxes (weak point hitboxes included)
    const targets = [];
    for (const titan of this.titans) {
      if (!titan.alive) continue;
      targets.push(...titan.getRaycastTargets());
    }

    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      // Prioritize a weak-point hit if the ray passes through both weak point & limb closely
      const wpHit = hits.find((h) => h.object.userData.isWeakPoint);
      const hit = wpHit || hits[0];
      const { titanId, partName, isWeakPoint } = hit.object.userData;
      const titan = this.titans.find((t) => t.id === titanId);

      // Compute outward world-space surface normal for directional impact sparks/flesh
      const worldNormal = hit.face
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
        : raycaster.ray.direction.clone().negate();

      this.particles.spawnTracer(muzzlePos, hit.point, isWeakPoint ? 0xffe066 : 0xffe8a8, true);

      if (titan && titan.alive) {
        const impactScale = titan.config.height / 28;
        const res = titan.takeDamage(
          this.state.playerDamage,
          partName,
          isWeakPoint,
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
            onTitanKilled: (t) => {
              this.state.kills += 1;
              audio.playTitanDeath();
              this.hud.showHitmarker('shatter');
              this.hud.flashImpact();
              this.hud.vibrate([40, 20, 70]);
              this.player.addCameraShake(0.65);
              this.player.addFovKick(3.8);
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.07);
            },
          },
          this.state.weakPointMultiplier
        );

        if (!res.hitWeakPoint) {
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
    } else {
      const missPoint = raycaster.ray.origin
        .clone()
        .addScaledVector(raycaster.ray.direction, 180);
      this.particles.spawnTracer(muzzlePos, missPoint, 0xffe8a8, true);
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
      onTitanKilled: () => {
        this.state.kills += 1;
        audio.playTitanDeath();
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
    this.mode = 'gameover';
    this.hitstopTimer = 0;
    this.touchControls.reset();
    this.player.exitPointerLock();
    this.hud.showGameOver(reason, this.state.day, this.state.kills);
  }

  _openDayUpgrades() {
    this.mode = 'upgrade';
    this.hitstopTimer = 0;
    this.touchControls.reset();
    this.player.exitPointerLock();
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
    const wp = hits.find((h) => h.object.userData.isWeakPoint);
    return wp ? 'weakpoint' : 'titan';
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Brief hitstop time-dilation on Weak Point Shatter / Titan Kill for massive impact weight
    let simDt = rawDt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      simDt = rawDt * 0.08;
    }

    this.wallTown.update(rawDt);
    this.particles.update(simDt);

    if (this.mode === 'playing') {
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

      this.waves.update(simDt, this.titans, (msg) => this.hud.showAlert(msg, 3200));

      const titanContext = {
        playerX: this.player.rig.root.position.x,
        addCameraShake: (amt) => this.player.addCameraShake(amt),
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

      this.hud.updateStats(this.state, this.player, this.waves.getRemainingCount(this.titans));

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
