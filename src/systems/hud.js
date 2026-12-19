import * as THREE from 'three';

export class HudController {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      damageFlash: document.getElementById('damage-flash'),
      impactFlash: document.getElementById('impact-flash'),
      rageVignette: document.getElementById('rage-vignette'),
      squadHpText: document.getElementById('squad-hp-text'),
      squadHpFill: document.getElementById('squad-hp-fill'),
      squadCountText: document.getElementById('squad-count-text'),
      gateHpText: document.getElementById('gate-hp-text'),
      gateHpFill: document.getElementById('gate-hp-fill'),
      gateStatusText: document.getElementById('gate-status-text'),
      dayNumber: document.getElementById('day-number'),
      titansLeft: document.getElementById('titans-left'),
      weaponName: document.getElementById('weapon-name'),
      ammoDisplay: document.getElementById('ammo-display'),
      ammoCurrent: document.getElementById('ammo-current'),
      ammoMax: document.getElementById('ammo-max'),
      reloadTrack: document.getElementById('reload-bar-track'),
      reloadFill: document.getElementById('reload-bar-fill'),
      controlsHint: document.getElementById('controls-hint'),
      rageCard: document.getElementById('rage-card'),
      rageLabel: document.getElementById('rage-label'),
      rageStatus: document.getElementById('rage-status'),
      rageFill: document.getElementById('rage-fill'),
      skillPrompt: document.getElementById('titan-skill-prompt'),
      skillPromptTitle: document.getElementById('skill-prompt-title'),
      skillPromptTimer: document.getElementById('skill-prompt-timer'),
      skillPromptFill: document.getElementById('skill-prompt-fill'),
      bossHud: document.getElementById('boss-hud'),
      bossName: document.getElementById('boss-name'),
      bossHpText: document.getElementById('boss-hp-text'),
      bossGhostFill: document.getElementById('boss-ghost-fill'),
      bossHpFill: document.getElementById('boss-hp-fill'),
      bossPhaseText: document.getElementById('boss-phase-text'),
      crosshair: document.getElementById('crosshair'),
      hitmarker: document.getElementById('hitmarker'),
      alertBanner: document.getElementById('alert-banner'),
      floatingLayer: document.getElementById('floating-text-layer'),

      titleOverlay: document.getElementById('title-overlay'),
      pauseOverlay: document.getElementById('pause-overlay'),
      upgradeOverlay: document.getElementById('upgrade-overlay'),
      upgradeCards: document.getElementById('upgrade-cards'),
      clearedDayNum: document.getElementById('cleared-day-num'),
      gameoverOverlay: document.getElementById('gameover-overlay'),
      gameoverReason: document.getElementById('gameover-reason'),
      gameoverStats: document.getElementById('gameover-stats'),

      btnStart: document.getElementById('btn-start'),
      btnResume: document.getElementById('btn-resume'),
      btnRestartPause: document.getElementById('btn-restart-pause'),
      btnRetry: document.getElementById('btn-retry'),
    };

    this.alertTimeout = null;
    this.hitmarkerTimeout = null;
    this.flashTimeout = null;
    this.impactTimeout = null;
  }

  vibrate(pattern) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // ignore unsupported browsers
      }
    }
  }

  showScreen(mode) {
    this.el.titleOverlay.classList.toggle('hidden', mode !== 'title');
    this.el.pauseOverlay.classList.toggle('hidden', mode !== 'paused');
    this.el.upgradeOverlay.classList.toggle('hidden', mode !== 'upgrade');
    this.el.gameoverOverlay.classList.toggle('hidden', mode !== 'gameover');
    this.el.hud.classList.toggle('hidden', mode === 'title');
  }

  setReticleState(state) {
    this.el.crosshair.classList.toggle('on-titan', state === 'titan');
    this.el.crosshair.classList.toggle('on-weakpoint', state === 'weakpoint');
  }

  updateStats(state, player, titansRemaining, rageInfo = null) {
    const squadPct = Math.max(0, Math.min(100, (state.squadHp / state.squadMaxHp) * 100));
    this.el.squadHpText.textContent = `${Math.ceil(state.squadHp)} / ${Math.ceil(state.squadMaxHp)}`;
    this.el.squadHpFill.style.width = `${squadPct}%`;
    this.el.squadCountText.textContent = `1 Leader + ${state.soldierCount} Riflemen`;

    const gatePct = Math.max(0, Math.min(100, (state.gateHp / state.gateMaxHp) * 100));
    this.el.gateHpText.textContent = `${Math.ceil(state.gateHp)} / ${Math.ceil(state.gateMaxHp)}`;
    this.el.gateHpFill.style.width = `${gatePct}%`;
    this.el.gateStatusText.textContent =
      gatePct > 65 ? 'FORTIFIED' : gatePct > 30 ? 'DAMAGED' : 'CRITICAL!';

    this.el.dayNumber.textContent = String(state.day);
    this.el.titansLeft.textContent = String(titansRemaining);

    const inBoneMode = Boolean(rageInfo?.active);
    if (inBoneMode) {
      this.el.weaponName.textContent = 'PURE BONE FISTS';
      this.el.ammoCurrent.textContent = 'LETHAL';
      this.el.ammoMax.textContent = '';
      const sep = this.el.ammoDisplay.querySelector('.ammo-sep');
      if (sep) sep.style.display = 'none';
      this.el.reloadTrack.classList.add('hidden');
      this.el.controlsHint.innerHTML =
        '<span><b>WASD</b> Stomp</span><span><b>LMB</b> Bone Punch</span><span><b>F</b> Titan Throw</span><span><b>ESC</b> Pause</span>';
    } else {
      this.el.weaponName.textContent = 'ASSAULT RIFLE';
      this.el.ammoCurrent.textContent = String(player.ammo);
      this.el.ammoMax.textContent = String(state.magSize);
      const sep = this.el.ammoDisplay.querySelector('.ammo-sep');
      if (sep) sep.style.display = '';
      this.el.controlsHint.innerHTML =
        '<span><b>WASD</b> Move</span><span><b>LMB</b> Fire</span><span><b>RMB</b> Zoom</span><span><b>R</b> Reload</span><span><b>Q</b> Titan Rage</span><span><b>ESC</b> Pause</span>';

      if (player.isReloading) {
        this.el.reloadTrack.classList.remove('hidden');
        const pct = Math.max(0, Math.min(100, (1 - player.reloadTimer / state.reloadTime) * 100));
        this.el.reloadFill.style.width = `${pct}%`;
      } else {
        this.el.reloadTrack.classList.add('hidden');
      }
    }

    // Titan Rage Gauge & Vignette
    if (rageInfo && this.el.rageCard) {
      const pct = Math.max(0, Math.min(100, rageInfo.ratio * 100));
      this.el.rageFill.style.width = `${pct}%`;
      this.el.rageCard.classList.toggle('ready', rageInfo.ready && !rageInfo.active);
      this.el.rageCard.classList.toggle('active', rageInfo.active);
      this.el.rageVignette.classList.toggle('active', rageInfo.active);

      if (rageInfo.active) {
        this.el.rageLabel.textContent = 'BONE TITAN';
        this.el.rageStatus.textContent = `${rageInfo.timeLeft.toFixed(1)}s`;
      } else if (rageInfo.ready) {
        this.el.rageLabel.textContent = 'TITAN RAGE READY';
        this.el.rageStatus.textContent = rageInfo.isTouch ? 'TAP RAGE' : 'PRESS [Q]';
      } else {
        this.el.rageLabel.textContent = 'TITAN RAGE';
        this.el.rageStatus.textContent = `${Math.floor(pct)}%`;
      }
    }

    const zoomed = !inBoneMode && (player.activeZoom ?? player.isZooming);
    this.el.crosshair.classList.toggle('zoomed', zoomed);
    this.el.crosshair.classList.toggle('hidden', inBoneMode);
    const bloomPx = Math.round((player.bloom || 0) * (zoomed ? 6 : 15));
    this.el.crosshair.style.setProperty('--bloom', `${bloomPx}px`);
  }

  updateBossBar(boss) {
    if (!this.el.bossHud) return;
    if (!boss || !boss.alive) {
      this.el.bossHud.classList.add('hidden');
      this.el.bossHud.classList.remove('exposed');
      document.body.classList.remove('boss-active');
      return;
    }

    document.body.classList.add('boss-active');
    this.el.bossHud.classList.remove('hidden');
    this.el.bossHud.classList.toggle('exposed', boss.kneesExposed);
    this.el.bossName.textContent = `BOSS: ${boss.config.name.toUpperCase()}`;
    this.el.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${Math.ceil(boss.maxHp)}`;

    const hpPct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    const ghostPct = Math.max(hpPct, Math.min(100, (boss.ghostHp / boss.maxHp) * 100));
    this.el.bossHpFill.style.width = `${hpPct}%`;
    this.el.bossGhostFill.style.width = `${ghostPct}%`;

    if (boss.kneesExposed) {
      this.el.bossPhaseText.textContent = `DAMAGED KNEES EXPOSED! SHOOT HIS KNEES NOW (${Math.max(0, boss.downedTimer).toFixed(1)}s)`;
    } else {
      this.el.bossPhaseText.textContent = `IRON ARMOR • BREAK ${boss.breaksToDown} UPPER WEAK POINTS (${boss.weakPointsBroken}/${boss.breaksToDown})`;
    }
  }

  updateThrowSkillPrompt(active, timeLeft = 0, maxTime = 1.0, isExecute = false, isTouch = false) {
    if (!this.el.skillPrompt) return;
    if (!active || timeLeft <= 0) {
      this.el.skillPrompt.classList.add('hidden');
      this.el.skillPrompt.classList.remove('execute');
      return;
    }
    this.el.skillPrompt.classList.remove('hidden');
    this.el.skillPrompt.classList.toggle('execute', isExecute);
    const keyHint = isTouch ? 'TAP THROW' : '[F]';
    this.el.skillPromptTitle.textContent = isExecute
      ? `SKILL 1 ${keyHint} — EXECUTE THROW!`
      : `SKILL 1 ${keyHint} — GRAB & THROW`;
    this.el.skillPromptTimer.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
    const pct = Math.max(0, Math.min(100, (timeLeft / maxTime) * 100));
    this.el.skillPromptFill.style.width = `${pct}%`;
  }

  showHitmarker(tier = 'body') {
    const hm = this.el.hitmarker;
    hm.classList.remove('active', 'crit', 'shatter');
    void hm.offsetWidth; // reflow
    hm.classList.add('active');
    if (tier === 'crit' || tier === true) hm.classList.add('crit');
    if (tier === 'shatter') hm.classList.add('shatter');
    clearTimeout(this.hitmarkerTimeout);
    const dur = tier === 'shatter' ? 300 : tier === 'crit' || tier === true ? 170 : 105;
    this.hitmarkerTimeout = setTimeout(() => {
      hm.classList.remove('active', 'crit', 'shatter');
    }, dur);
  }

  flashImpact() {
    const el = this.el.impactFlash;
    if (!el) return;
    el.classList.add('active');
    clearTimeout(this.impactTimeout);
    this.impactTimeout = setTimeout(() => el.classList.remove('active'), 110);
  }

  flashDamage() {
    const el = this.el.damageFlash;
    el.classList.add('active');
    this.vibrate([35, 25, 45]);
    clearTimeout(this.flashTimeout);
    this.flashTimeout = setTimeout(() => el.classList.remove('active'), 260);
  }

  showAlert(message, durationMs = 3000) {
    this.el.alertBanner.textContent = message;
    this.el.alertBanner.classList.remove('hidden');
    clearTimeout(this.alertTimeout);
    this.alertTimeout = setTimeout(() => {
      this.el.alertBanner.classList.add('hidden');
    }, durationMs);
  }

  spawnFloatingDamage(worldPos, camera, text, isCrit = false) {
    const projected = worldPos.clone().project(camera);
    if (projected.z > 1) return; // behind camera
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;

    const node = document.createElement('div');
    node.className = isCrit ? 'float-dmg crit' : 'float-dmg';
    node.textContent = text;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    this.el.floatingLayer.appendChild(node);

    setTimeout(() => node.remove(), isCrit ? 900 : 620);
  }

  showUpgrades(dayCleared, choices, onSelect) {
    this.el.clearedDayNum.textContent = String(dayCleared);
    this.el.upgradeCards.innerHTML = '';

    for (const upgrade of choices) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-tag">${upgrade.tag}</div>
        <div class="upgrade-title">${upgrade.title}</div>
        <div class="upgrade-desc">${upgrade.description}</div>
      `;
      card.addEventListener('click', () => onSelect(upgrade));
      this.el.upgradeCards.appendChild(card);
    }

    this.showScreen('upgrade');
  }

  showGameOver(reason, day, kills) {
    this.el.gameoverReason.textContent = reason;
    this.el.gameoverStats.textContent = `Survived until Day ${day} \u2022 ${kills} Titans Slain`;
    this.showScreen('gameover');
  }
}
