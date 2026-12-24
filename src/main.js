import * as THREE from 'three';
import { BASE_STATS, TITAN_RAGE, WORLD } from './config/constants.js';
import { rollUpgradeChoices, SHOP_ITEMS } from './config/upgrades.js';
import { createSceneContext } from './engine/scene.js';
import { audio } from './engine/audio.js';
import { ParticleSystem } from './engine/particles.js';
import { preloadGameAssets } from './engine/modelLoader.js';
import { createWallTown } from './world/wallTown.js';
import { PlayerController } from './entities/player.js';
import { BoneTitanController } from './entities/boneTitan.js';
import { SquadManager } from './entities/squad.js';
import { ProjectileManager } from './entities/projectiles.js';
import { WaveManager, getTitanSizeScaleForDay } from './systems/waveManager.js';
import { HudController } from './systems/hud.js';
import { TouchControls } from './systems/touchControls.js';

function createFreshRunState() {
  const params = new URLSearchParams(window.location.search);
  const startFullRage = params.get('rage') === '1';
  const startShop = params.get('shop') === '1';
  return {
    day: 1,
    kills: 0,
    gold: startShop ? 420 : 0,
    wallHeight: WORLD.WALL_HEIGHT,
    shopCounts: {},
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
          this.player._triggerJumpOrGasBoost();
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
      onThrowSkill: () => {
        if (this.mode === 'playing') {
          this._tryUseBoneThrowSkill();
        }
      },
    });

    this.state = createFreshRunState();
    this.titans = [];
    this.mode = 'title'; // 'title' | 'playing' | 'paused' | 'upgrade' | 'gameover'
    this.hitstopTimer = 0;
    this.rageActive = false;
    this.rageTimeLeft = 0;

    // Skill 1 (Grab & Throw) 1-second activation window state
    this.grabSkillTimer = 0;
    this.grabSkillTarget = null;
    this.grabSkillCooldown = 0;
    this.lastGrabPromptTitanId = null;

    this._bindUI();
    this._setupShowcaseScene();

    // Preload CC0 3D models (SWAT soldiers, assault rifle, boulder, skinned humanoid Titans, trees & rocks)
    this.assetsPromise = preloadGameAssets().then(() => {
      if (!this.player.rig.isGlbModel) {
        this.player.rebuildRig();
      }
      this.squad.setSoldierCount(this.state.soldierCount);
      this.wallTown.upgradeEnvironmentProps();
    });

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
    this.hud.el.btnStart.addEventListener('click', async () => {
      if (this._startingRun) return;
      this._startingRun = true;
      audio.unlock();
      const origLabel = this.hud.el.btnStart.textContent;
      this.hud.el.btnStart.textContent = 'LOADING TITAN MODELS...';
      try {
        await this.assetsPromise;
        this.startNewRun();
      } finally {
        this.hud.el.btnStart.textContent = origLabel;
        this._startingRun = false;
      }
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

    window.addEventListener('mousedown', (e) => {
      if (e.button === 2 && this.mode === 'playing' && this.rageActive) {
        this._tryUseBoneThrowSkill();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.mode === 'playing') {
          this._pauseGame();
        } else if (this.mode === 'paused') {
          this._resumeGame();
        }
      } else if (e.code === 'KeyQ' && this.mode === 'playing') {
        this._tryActivateTitanRage();
      } else if (e.code === 'KeyF' && this.mode === 'playing' && this.rageActive) {
        this._tryUseBoneThrowSkill();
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
    this.hud.hideResearchDialog();
    this.touchControls.reset();
    this.state = createFreshRunState();
    this.wallTown.setWallHeight(this.state.wallHeight);
    this.wallTown.setTitanTreeScale(1.0);
    this.wallTown.setGateHealthRatio(1);
    this.boneTitan.setDayScale(1.0);
    this.squad.setWallHeight(this.state.wallHeight);
    if (this.squad.soldiers.length !== this.state.soldierCount) {
      this.squad.setSoldierCount(this.state.soldierCount);
    }
    this.player.reset(this.state);
    const params = new URLSearchParams(window.location.search);
    if (params.get('shop') === '1') {
      this.state.day = 4;
      this._openFortressShop();
      return;
    }
    const startBoss = params.get('boss') === '1';
    this._beginDay(startBoss ? 5 : 1);
  }

  _beginDay(day) {
    this.state.day = day;
    // Daily Titan mutation: enemy Titans, Titan Trees, and Player's Bone Titan all grow together!
    const dayScale = getTitanSizeScaleForDay(day);
    this.wallTown.setTitanTreeScale(dayScale);
    this.boneTitan.setDayScale(dayScale);
    this.waves.startDay(day);
    this.mode = 'playing';
    this.hud.showScreen('playing');
    if (day % 5 !== 0) {
      this.hud.showAlert(`DAY ${day} — TITAN MUTATION (${dayScale.toFixed(2)}× SCALE)`, 2600);
    }
    if (!this.touchControls.enabled) {
      this.player.requestPointerLock();
    }
  }

  _handlePlayerSlash({ origin, forward, speed = 0, chargeRatio = 0, clingTitan = null, clingPart = null }) {
    audio.playBonePunch(chargeRatio >= 0.5, chargeRatio >= 0.85);

    const slashCenter = origin.clone().addScaledVector(forward, 4.5);
    this.particles.spawnBurst(slashCenter, {
      count: Math.round(10 + chargeRatio * 14),
      color: chargeRatio >= 0.65 ? 0xffd866 : 0xb8f2ff,
      speed: 18 + chargeRatio * 12,
      size: 0.26 + chargeRatio * 0.18,
      gravity: 4,
      life: 0.2 + chargeRatio * 0.12,
      normal: forward,
      spread: 1.0,
    });

    // Momentum + Charge bonus: 1.0s full charge unleashes up to 2.65x slash damage & 1.55x reach!
    const speedMult = 1 + Math.min(0.65, (speed / 55) * 0.65);
    const chargeMult = 1 + chargeRatio * BASE_STATS.SLASH_CHARGE_DMG_BONUS;
    const slashDmg = Math.round(this.state.playerDamage * speedMult * chargeMult);
    const slashRange = (this.state.rifleRange || BASE_STATS.SLASH_RANGE) * (1 + chargeRatio * 0.55);

    // Find best Titan target (prioritizing active Weak Point or exposed Damaged Knee within slash arc!)
    let bestHit = null;
    let bestPriority = -1;
    let bestDist = Infinity;

    for (const titan of this.titans) {
      if (!titan.alive || titan.state === 'grabbed') continue;
      const isClingingThis = clingTitan && clingTitan.id === titan.id;

      // 1. Check exposed Iron Wall damaged knees
      if (titan.isIronWall && titan.kneesExposed && titan.rig.anchors) {
        for (const kneeKey of ['leftKnee', 'rightKnee']) {
          const anchor = titan.rig.anchors[kneeKey];
          if (!anchor) continue;
          const kp = new THREE.Vector3();
          anchor.getWorldPosition(kp);
          const toK = kp.clone().sub(origin);
          const d = toK.length();
          const dot = d > 0.01 ? toK.dot(forward) / d : 1;
          const reach = isClingingThis ? slashRange + 14 : slashRange + 6;
          if (d <= reach && (isClingingThis || dot > 0.22) && (3 > bestPriority || d < bestDist)) {
            bestPriority = 3;
            bestDist = d;
            bestHit = { titan, partName: kneeKey, point: kp, isWeakPoint: false, isDamagedKnee: true };
          }
        }
      }

      // 2. Check active Weak Point orb (generous melee reach while clinging or flying!)
      if (titan.weakPointActive && titan.rig.weakPoint?.group) {
        const wpPos = new THREE.Vector3();
        titan.rig.weakPoint.group.getWorldPosition(wpPos);
        const toWp = wpPos.clone().sub(origin);
        const d = toWp.length();
        const dot = d > 0.01 ? toWp.dot(forward) / d : 1;
        const wpReach = slashRange + titan.config.weakPointRadius * (isClingingThis ? 2.5 : 1.9);
        if (
          d <= wpReach &&
          (isClingingThis || dot > 0.18) &&
          (2 > bestPriority || (bestPriority === 2 && d < bestDist))
        ) {
          bestPriority = 2;
          bestDist = d;
          bestHit = {
            titan,
            partName: titan.weakPointPart || 'weakPoint',
            point: wpPos,
            isWeakPoint: true,
            isDamagedKnee: false,
          };
        }
      }

      // 3. Direct body slash while clinging onto this Titan (can ALWAYS slash the flesh beneath you!)
      if (isClingingThis && bestPriority < 2) {
        bestPriority = 1;
        bestDist = 0;
        bestHit = {
          titan,
          partName: clingPart || 'torso',
          point: origin.clone().addScaledVector(forward, 1.5),
          isWeakPoint: false,
          isDamagedKnee: false,
        };
      }

      // 4. General aerial Titan body parts / torso
      if (bestPriority < 1) {
        for (const [partName, anchor] of Object.entries(titan.rig.anchors || {})) {
          const ap = new THREE.Vector3();
          anchor.getWorldPosition(ap);
          const toA = ap.clone().sub(origin);
          const d = toA.length();
          const dot = d > 0.01 ? toA.dot(forward) / d : 1;
          const bodyReach = slashRange + titan.config.height * 0.14;
          if (d <= bodyReach && dot > 0.22 && (1 > bestPriority || (bestPriority === 1 && d < bestDist))) {
            bestPriority = 1;
            bestDist = d;
            bestHit = { titan, partName, point: ap, isWeakPoint: false, isDamagedKnee: false };
          }
        }
      }
    }

    if (!bestHit) return;

    const { titan, partName, point, isWeakPoint, isDamagedKnee } = bestHit;
    const worldNormal = forward.clone().negate();
    const impactScale = titan.config.height / 32;

    const res = titan.takeDamage(
      slashDmg,
      partName,
      isWeakPoint,
      point,
      {
        onWeakPointHit: (t, pos, tickDmg, progress) => {
          audio.playWeakPointTick(progress);
          this.particles.spawnWeakPointHit(pos, worldNormal, progress, this.camera.position, impactScale);
          this.hud.showHitmarker('crit');
          this.hud.spawnFloatingDamage(pos, this.camera, `${tickDmg} SLASH!`, true);
          this.player.addCameraShake(0.18 + progress * 0.14);
        },
        onWeakPointShatter: (t, pos, shatterDmg) => {
          audio.playWeakPointHit();
          this.particles.spawnWeakPointShatter(pos, this.camera.position, impactScale);
          this.hud.showHitmarker('shatter');
          this.hud.flashImpact();
          this.hud.vibrate([25, 15, 50]);
          this.hud.spawnFloatingDamage(pos, this.camera, `${shatterDmg} SEVERED!`, true);
          this.player.addCameraShake(0.65);
          this.player.addFovKick(4.8);
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
        },
        onTitanStaggered: (t, pos) => {
          audio.playHeavyImpact();
          this.hud.spawnFloatingDamage(pos, this.camera, 'STAGGERED!', true);
          this.player.addCameraShake(0.5);
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
        },
        onBossWeakPointBreak: (t, pos) => {
          audio.playWeakPointHit();
          this.particles.spawnWeakPointShatter(pos, this.camera.position, impactScale * 0.9);
          this.hud.showHitmarker('shatter');
          this.hud.flashImpact();
          this.hud.vibrate([30, 15, 55]);
          this.hud.spawnFloatingDamage(pos, this.camera, 'BREAK +STAGGER!', true);
          this.player.addCameraShake(0.75);
          this.player.addFovKick(4.2);
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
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
          this.player.addCameraShake(1.15);
          this.player.addFovKick(5.5);
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.08);
        },
        onDamagedKneeHit: (t, pos, kneeDmg) => {
          audio.playKneeCritHit();
          this.particles.spawnWeakPointHit(pos, worldNormal, 0.85, this.camera.position, impactScale * 0.85);
          this.hud.showHitmarker('crit');
          this.hud.spawnFloatingDamage(pos, this.camera, `${kneeDmg} KNEE!`, true);
          this.player.addCameraShake(0.24);
        },
        onTitanKilled: (t) => {
          this._onTitanKilled(t, true);
        },
      },
      this.state.weakPointMultiplier,
      isDamagedKnee,
      { isPlayerSlash: true, chargeRatio }
    );

    if (!res.hitWeakPoint && !res.hitDamagedKnee) {
      if (res.deflected && res.hitIron) {
        audio.playIronClang();
        this.particles.spawnBurst(point, {
          count: 10,
          color: 0xaad4ff,
          speed: 22,
          size: 0.28,
          gravity: 16,
          life: 0.24,
          normal: worldNormal,
          spread: 0.72,
        });
        this.hud.spawnFloatingDamage(point, this.camera, 'IRON', false);
      } else {
        audio.playBodyHit(titan.type === 'rock');
        this.particles.spawnBulletImpact(point, worldNormal, {
          isRock: titan.type === 'rock',
          cameraPos: this.camera.position,
          scale: impactScale,
        });
        this.hud.spawnFloatingDamage(point, this.camera, `${Math.round(res.actualDamage ?? slashDmg)}`, false);
      }
      this.hud.showHitmarker('body');
    }
  }

  _onTitanKilled(titan, byPlayer = false) {
    this.state.kills += 1;
    const goldReward = titan.isIronWall ? 220 : titan.type === 'wall' ? 60 : 35;
    this.state.gold += goldReward;
    audio.playTitanDeath();

    if (byPlayer) {
      this.hud.showHitmarker('shatter');
      this.hud.flashImpact();
      this.hud.vibrate([40, 20, 70]);
      this.player.addCameraShake(0.65);
      this.player.addFovKick(3.8);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.07);
    }

    if (this.rageActive) {
      // Killing a Titan during Titan Rage prolongs remaining rage time!
      const extend = TITAN_RAGE.RAGE_KILL_EXTEND;
      this.rageTimeLeft = Math.min(this.state.rageDuration + extend, this.rageTimeLeft + extend);
      this.hud.spawnFloatingDamage(
        titan.getAimCenter(),
        this.camera,
        `+${extend.toFixed(1)}s RAGE!`,
        true
      );
      this.hud.showAlert(`TITAN SLAIN! +${extend.toFixed(1)}s TITAN RAGE!`, 1800);
    } else if (this.state.rage < this.state.rageMax) {
      // Accumulate Titan Rage on every Titan kill (while not already transformed)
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
    this.grabSkillTimer = 0;
    this.grabSkillTarget = null;
    this.grabSkillCooldown = 0;
    this.lastGrabPromptTitanId = null;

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
    this.grabSkillTimer = 0;
    this.grabSkillTarget = null;
    this.grabSkillCooldown = 0;
    this.lastGrabPromptTitanId = null;
    this.hud.updateThrowSkillPrompt(false);
    this.touchControls.setThrowSkillUi(false);
    this.boneTitan.deactivate();
    this.player.rig.root.visible = true;
    this.touchControls.setRageUi(this.state.rage >= this.state.rageMax, false);
  }

  _damageBoneTitan(sourceType, impactPos) {
    if (!this.rageActive || this.mode !== 'playing') return;
    const penalty =
      sourceType === 'rock' ? TITAN_RAGE.HIT_PENALTY_ROCK : TITAN_RAGE.HIT_PENALTY_ATTACK;
    this.rageTimeLeft = Math.max(0, this.rageTimeLeft - penalty);
    audio.playHeavyImpact();
    this.player.addCameraShake(0.6);
    this.player.addFovKick(2.2);
    this.hud.flashDamage();
    this.particles.spawnDustCloud(impactPos, 2.0);
    const label =
      sourceType === 'rock'
        ? `ROCK TITAN HIT! -${penalty.toFixed(1)}s RAGE!`
        : `ATTACK TITAN HIT! -${penalty.toFixed(1)}s RAGE!`;
    this.hud.showAlert(label, 1700);
    this.hud.spawnFloatingDamage(impactPos, this.camera, `-${penalty.toFixed(1)}s RAGE`, true);

    if (this.rageTimeLeft <= 0) {
      this._endTitanRage(true);
    }
  }

  _updateBoneThrowSkillWindow(dt) {
    if (this.grabSkillCooldown > 0) {
      this.grabSkillCooldown = Math.max(0, this.grabSkillCooldown - dt);
    }

    if (this.boneTitan.isBusyThrowing()) {
      this.hud.updateThrowSkillPrompt(false);
      this.touchControls.setThrowSkillUi(false);
      return;
    }

    const bonePos = this.boneTitan.getPosition();
    let nearestEligible = null;
    let nearestDist = Infinity;

    for (const titan of this.titans) {
      if (!titan.alive || titan.state !== 'stagger') continue;
      // Can ONLY grab & throw Titans with equal or smaller size than Bone Titan
      if (titan.config.height > this.boneTitan.height) continue;
      const dist = Math.hypot(
        titan.root.position.x - bonePos.x,
        titan.root.position.z - bonePos.z
      );
      if (dist <= TITAN_RAGE.GRAB_RANGE && dist < nearestDist) {
        nearestDist = dist;
        nearestEligible = titan;
      }
    }

    if (!nearestEligible) {
      this.lastGrabPromptTitanId = null;
    } else if (
      this.grabSkillTimer <= 0 &&
      this.grabSkillCooldown <= 0 &&
      nearestEligible.id !== this.lastGrabPromptTitanId
    ) {
      // Activate Skill 1 for 1.0 second upon getting near a staggered equal/smaller Titan
      this.grabSkillTimer = TITAN_RAGE.GRAB_WINDOW;
      this.grabSkillTarget = nearestEligible;
      this.lastGrabPromptTitanId = nearestEligible.id;
    }

    if (this.grabSkillTimer > 0) {
      this.grabSkillTimer -= dt;
      const t = this.grabSkillTarget;
      const targetStillValid =
        t &&
        t.alive &&
        t.state === 'stagger' &&
        Math.hypot(t.root.position.x - bonePos.x, t.root.position.z - bonePos.z) <=
          TITAN_RAGE.GRAB_RANGE + 8;

      if (!targetStillValid || this.grabSkillTimer <= 0) {
        this.grabSkillTimer = 0;
        this.grabSkillTarget = null;
      }
    }

    const active = this.grabSkillTimer > 0 && Boolean(this.grabSkillTarget?.alive);
    const isExecute =
      active &&
      this.grabSkillTarget.hp / this.grabSkillTarget.maxHp < TITAN_RAGE.THROW_EXECUTE_THRESHOLD;

    this.hud.updateThrowSkillPrompt(
      active,
      this.grabSkillTimer,
      TITAN_RAGE.GRAB_WINDOW,
      isExecute,
      this.touchControls.enabled
    );
    this.touchControls.setThrowSkillUi(active, isExecute);
  }

  _tryUseBoneThrowSkill() {
    if (this.mode !== 'playing' || !this.rageActive || this.boneTitan.isBusyThrowing()) return;
    if (this.grabSkillTimer <= 0 || !this.grabSkillTarget || !this.grabSkillTarget.alive) return;
    const target = this.grabSkillTarget;
    if (target.config.height > this.boneTitan.height) return;

    this.grabSkillTimer = 0;
    this.grabSkillTarget = null;
    this.grabSkillCooldown = 0.65;
    this.hud.updateThrowSkillPrompt(false);
    this.touchControls.setThrowSkillUi(false);

    const started = this.boneTitan.startGrabThrow(target, (thrownTitan, releasePos) => {
      this._launchThrownTitan(thrownTitan, releasePos);
    });

    if (started) {
      audio.playBonePunch(false, false);
      const isExecute = target.hp / target.maxHp < TITAN_RAGE.THROW_EXECUTE_THRESHOLD;
      this.hud.showAlert(
        isExecute
          ? `SKILL 1 — EXECUTING ${target.config.name.toUpperCase()}!`
          : `SKILL 1 — GRABBED ${target.config.name.toUpperCase()}!`,
        1400
      );
    }
  }

  _launchThrownTitan(thrownTitan, releasePos) {
    const forward = this.boneTitan.getForward();

    // Pick another alive Titan to hurl the grabbed Titan at (preferring one in front of Bone Titan)
    let bestTarget = null;
    let bestScore = -Infinity;
    for (const other of this.titans) {
      if (other === thrownTitan || !other.alive || other.state === 'grabbed') continue;
      const toOther = new THREE.Vector3(
        other.root.position.x - releasePos.x,
        0,
        other.root.position.z - releasePos.z
      );
      const dist = toOther.length();
      if (dist < 4) continue;
      const align = toOther.divideScalar(dist).dot(forward);
      const score = align * 120 - dist * 0.65;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = other;
      }
    }

    let dest;
    if (bestTarget) {
      dest = new THREE.Vector3(
        bestTarget.root.position.x,
        bestTarget.config.height * 0.32,
        bestTarget.root.position.z
      );
    } else {
      dest = new THREE.Vector3(
        Math.max(-64, Math.min(64, releasePos.x + forward.x * 72)),
        0,
        Math.max(18, Math.min(180, releasePos.z + forward.z * 72))
      );
    }

    const horizDist = Math.hypot(dest.x - releasePos.x, dest.z - releasePos.z);
    const flightTime = Math.max(0.52, Math.min(1.05, horizDist / 76));
    const gravity = 54;
    const vx = (dest.x - releasePos.x) / flightTime;
    const vz = (dest.z - releasePos.z) / flightTime;
    const vy = Math.max(
      12,
      (dest.y - releasePos.y + 0.5 * gravity * flightTime * flightTime) / flightTime
    );

    thrownTitan.launchThrown(new THREE.Vector3(vx, vy, vz));
    audio.playBonePunch(false, true);
    this.player.addCameraShake(0.45);
    this.player.addFovKick(2.8);
  }

  _handleThrownTitanImpact(thrownTitan, hitOther, impactPos) {
    this.particles.spawnBonePunchBurst(impactPos, this.camera.position, true);
    this.particles.spawnTitanCollapseImpact(impactPos, thrownTitan.mass * 1.35);
    audio.playBonePunch(true, true);
    audio.playHeavyImpact();
    this.hud.showHitmarker('shatter');
    this.hud.flashImpact();
    this.hud.vibrate([55, 20, 85]);
    this.player.addCameraShake(0.85);
    this.player.addFovKick(4.2);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);

    // Damage & stagger any other Titan struck directly or within crash splash radius
    const impactedOthers = new Set();
    if (hitOther && hitOther.alive) impactedOthers.add(hitOther);
    for (const other of this.titans) {
      if (other === thrownTitan || !other.alive || other.state === 'grabbed') continue;
      const d = Math.hypot(
        other.root.position.x - impactPos.x,
        other.root.position.z - impactPos.z
      );
      if (d <= 21) impactedOthers.add(other);
    }

    for (const other of impactedOthers) {
      const crashDmg = TITAN_RAGE.THROW_IMPACT_DAMAGE;
      const otherPart = other.isIronWall && other.kneesExposed ? 'leftKnee' : 'torso';
      const actualDmg = other.isIronWall && other.kneesExposed ? Math.round(crashDmg / 4.8) : crashDmg;
      const shownDmg = other.isIronWall && !other.kneesExposed ? Math.round(crashDmg * 0.2) : crashDmg;
      other.triggerStagger();
      this.hud.spawnFloatingDamage(
        other.getAimCenter(),
        this.camera,
        `${shownDmg} TITAN CRASH!`,
        true
      );
      other.takeDamage(
        actualDmg,
        otherPart,
        false,
        impactPos,
        { onTitanKilled: (t) => this._onTitanKilled(t, true) },
        this.state.weakPointMultiplier,
        other.isIronWall && other.kneesExposed
      );
    }

    // Thrown Titan outcome: < 25% HP -> instant kill! Otherwise knocked down on ground & stands up later
    const belowExecute =
      thrownTitan.hp / thrownTitan.maxHp < TITAN_RAGE.THROW_EXECUTE_THRESHOLD;

    if (belowExecute) {
      thrownTitan.hp = 0;
      this.hud.spawnFloatingDamage(impactPos, this.camera, 'EXECUTED!', true);
      this.hud.showAlert(`${thrownTitan.config.name.toUpperCase()} EXECUTED BY TITAN THROW!`, 2400);
      thrownTitan.die({ onTitanKilled: (t) => this._onTitanKilled(t, true) });
    } else {
      const selfDmg = TITAN_RAGE.THROW_SELF_DAMAGE;
      this.hud.spawnFloatingDamage(impactPos, this.camera, `${selfDmg} SLAM!`, true);
      const res = thrownTitan.takeDamage(
        selfDmg,
        'torso',
        false,
        impactPos,
        { onTitanKilled: (t) => this._onTitanKilled(t, true) }
      );
      if (!res.killed && thrownTitan.alive) {
        thrownTitan.enterKnockedDown();
        this.hud.showAlert(
          `${thrownTitan.config.name.toUpperCase()} KNOCKED DOWN (${thrownTitan.standupDuration.toFixed(1)}s)!`,
          2000
        );
      }
    }
  }

  _handleBonePunch({ origin, fistPos, forward, isSlam }) {
    const scaleMult = Math.pow(this.boneTitan.dayScale || 1.0, 0.7);
    const reach = (isSlam ? TITAN_RAGE.PUNCH_RANGE * 1.22 : TITAN_RAGE.PUNCH_RANGE) * scaleMult;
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
      if (!titan.alive || titan.state === 'grabbed' || titan.state === 'thrown') continue;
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
      titan.root.position.x = Math.max(-68, Math.min(68, titan.root.position.x + dir.x * knock));
      titan.root.position.z = Math.min(232, titan.root.position.z + Math.max(2, dir.z * knock));
      titan.addStagger(
        titan.staggerMax * (isSlam ? 0.72 : 0.48),
        {
          onTitanStaggered: (t, pos) => this.hud.spawnFloatingDamage(pos, this.camera, 'STAGGERED!', true),
          onBossDowned: (t, pos) => {
            audio.playHeavyImpact();
            this.particles.spawnTitanCollapseImpact(t.root.position.clone(), 2.8);
            this.hud.spawnFloatingDamage(pos, this.camera, 'KNEES DAMAGED!', true);
          },
        },
        impactPos
      );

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
    // Keep active Bone Titan form & remaining rage timer paused across perk/shop selection!
    this.grabSkillTimer = 0;
    this.grabSkillTarget = null;
    this.lastGrabPromptTitanId = null;
    this.hud.updateThrowSkillPrompt(false);
    this.touchControls.setThrowSkillUi(false);

    this.state.gold += 50; // Day survived supply bonus
    this.hitstopTimer = 0;
    this.touchControls.reset();
    this.player.exitPointerLock();
    this.hud.updateBossBar(null);
    this.hud.hideResearchDialog();

    // Every 4th day (Day 4, 8, 12, ...): open the Fortress Shop to upgrade Wall Height, Wall HP, and Garrison!
    if (this.state.day % 4 === 0) {
      this._openFortressShop();
      return;
    }

    this.mode = 'upgrade';
    const choices = rollUpgradeChoices(3);
    this.hud.showUpgrades(this.state.day, choices, (picked) => {
      const prevRageDur = this.state.rageDuration;
      picked.apply(this.state);
      if (this.rageActive && this.state.rageDuration > prevRageDur) {
        this.rageTimeLeft += this.state.rageDuration - prevRageDur;
      }
      this.wallTown.setGateHealthRatio(this.state.gateHp / this.state.gateMaxHp);
      this.squad.setSoldierCount(this.state.soldierCount);
      this.player.ammo = this.state.magSize;
      this.player.isReloading = false;
      this._beginDay(this.state.day + 1);
    });
  }

  _openFortressShop() {
    this.mode = 'shop';
    const nextDay = this.state.day + 1;
    const nextSizeScale = getTitanSizeScaleForDay(nextDay);

    const renderShop = () => {
      // Sample height-gap damage multiplier against a 2x colossal Wall Titan (128m base) on nextDay
      const baseWallTitanH = 128.0;
      const extraGap = (baseWallTitanH * nextSizeScale - this.state.wallHeight) - (baseWallTitanH - WORLD.WALL_HEIGHT);
      const sampleGapMult = Math.max(0.65, 1.0 + extraGap * 0.032);

      this.hud.showShop(
        this.state,
        nextSizeScale,
        sampleGapMult,
        SHOP_ITEMS,
        (item, cost) => {
          if (this.state.gold < cost) return;
          this.state.gold -= cost;
          const prevRageDur = this.state.rageDuration;
          item.apply(this.state);
          if (this.rageActive && this.state.rageDuration > prevRageDur) {
            this.rageTimeLeft += this.state.rageDuration - prevRageDur;
          }
          this.wallTown.setWallHeight(this.state.wallHeight);
          this.wallTown.setGateHealthRatio(this.state.gateHp / this.state.gateMaxHp);
          this.player.setWallHeight(this.state.wallHeight);
          this.squad.setWallHeight(this.state.wallHeight);
          this.squad.setSoldierCount(this.state.soldierCount);
          audio.playRageReady();
          renderShop();
        },
        () => {
          this.player.ammo = this.state.magSize;
          this.player.isReloading = false;
          this._beginDay(nextDay);
        }
      );
    };

    renderShop();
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

        this._updateBoneThrowSkillWindow(rawDt);

        if (this.rageTimeLeft <= 0) {
          this._endTitanRage(true);
        }
      } else {
        const treeAnchors = this.wallTown.getGrappleAnchors();
        this.player.update(rawDt, this.state, {
          isActive: true,
          touchInput: this.touchControls.enabled ? this.touchControls : null,
          treeAnchors,
          titans: this.titans,
          onSlash: (payload) => this._handlePlayerSlash(payload),
          onGasBoost: (pos) => {
            this.particles.spawnBurst(pos, {
              count: 8,
              color: 0xeef6ff,
              speed: 14,
              size: 0.65,
              gravity: -2.0,
              life: 0.35,
              grow: true,
              useSphere: true,
            });
          },
          onGrappleAttach: (anchorPos) => {
            audio.playBodyHit(true);
            this.particles.spawnBurst(anchorPos, {
              count: 6,
              color: 0x7ef5ff,
              speed: 10,
              size: 0.32,
              life: 0.22,
            });
          },
        });

        const reticleState = this.player.isGrappling
          ? 'weakpoint'
          : this.player.grappleTargetPreview
            ? 'titan'
            : 'none';
        this.hud.setReticleState(reticleState);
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
        wallHeight: this.state.wallHeight,
        boneTitanPos: this.rageActive ? this.boneTitan.getPosition() : null,
        boneTitanHeight: this.boneTitan.height,
        allTitans: this.titans,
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
        onWeakPointSpawned: (titan, partKey, partLabel, duration) => {
          this.hud.showResearchDialog(titan, partLabel, duration);
        },
        onGateSlam: (dmg, pos) => this._damageGate(dmg, pos),
        onSquadHit: (dmg, pos, msg) => this._damageSquad(dmg, pos, msg),
        onBoneTitanHit: (sourceType, pos) => this._damageBoneTitan(sourceType, pos),
        onThrownTitanImpact: (thrown, hitOther, pos) =>
          this._handleThrownTitanImpact(thrown, hitOther, pos),
        onThrowRock: (start, target, dmg, targetKind = 'wall') =>
          this.projectiles.spawnBoulder(start, target, dmg, targetKind),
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

      const boneTarget = this.rageActive
        ? { position: this.boneTitan.getPosition(), height: this.boneTitan.height }
        : null;

      this.projectiles.update(
        simDt,
        (impactPos, dmg, hitKind = 'wall') => {
          if (hitKind === 'bone_titan') {
            this._damageBoneTitan('rock', impactPos);
          } else if (hitKind === 'wall') {
            this._damageSquad(dmg, impactPos, 'INCOMING BOULDER IMPACT!');
          } else {
            // Dodged boulder shattered on battlefield ground
            audio.playHeavyImpact();
            this.particles.spawnDustCloud(impactPos, 1.8);
          }
        },
        boneTarget
      );

      const rageReady = this.state.rage >= this.state.rageMax;
      const rageRatio = this.rageActive
        ? Math.max(0, Math.min(1, this.rageTimeLeft / this.state.rageDuration))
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
      this.hud.updateResearchDialog(simDt, this.titans);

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
