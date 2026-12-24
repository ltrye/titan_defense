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
      skillSlashBtn: document.getElementById('skill-slash-btn'),
      skillSlashRing: document.getElementById('skill-slash-ring'),
      skillSlashCd: document.getElementById('skill-slash-cd'),
      skillSlashText: document.getElementById('skill-slash-text'),
      skillRageBtn: document.getElementById('skill-rage-btn'),
      skillRageRing: document.getElementById('skill-rage-ring'),
      skillRageText: document.getElementById('skill-rage-text'),
      skillPrompt: document.getElementById('titan-skill-prompt'),
      skillPromptTitle: document.getElementById('skill-prompt-title'),
      skillPromptTimer: document.getElementById('skill-prompt-timer'),
      skillPromptFill: document.getElementById('skill-prompt-fill'),
      bossHud: document.getElementById('boss-hud'),
      bossName: document.getElementById('boss-name'),
      bossHpText: document.getElementById('boss-hp-text'),
      bossGhostFill: document.getElementById('boss-ghost-fill'),
      bossHpFill: document.getElementById('boss-hp-fill'),
      bossStaggerFill: document.getElementById('boss-stagger-fill'),
      bossPhaseText: document.getElementById('boss-phase-text'),
      crosshair: document.getElementById('crosshair'),
      hitmarker: document.getElementById('hitmarker'),
      alertBanner: document.getElementById('alert-banner'),
      researchDialog: document.getElementById('research-dialog'),
      researchText: document.getElementById('research-text'),
      researchTimer: document.getElementById('research-timer'),
      researchBarFill: document.getElementById('research-bar-fill'),
      floatingLayer: document.getElementById('floating-text-layer'),

      titleOverlay: document.getElementById('title-overlay'),
      pauseOverlay: document.getElementById('pause-overlay'),
      upgradeOverlay: document.getElementById('upgrade-overlay'),
      upgradeCards: document.getElementById('upgrade-cards'),
      clearedDayNum: document.getElementById('cleared-day-num'),
      shopOverlay: document.getElementById('shop-overlay'),
      shopDayNum: document.getElementById('shop-day-num'),
      shopGoldVal: document.getElementById('shop-gold-val'),
      shopWallHeight: document.getElementById('shop-wall-height'),
      shopTitanScale: document.getElementById('shop-titan-scale'),
      shopGapMult: document.getElementById('shop-gap-mult'),
      shopGrid: document.getElementById('shop-grid'),
      btnShopContinue: document.getElementById('btn-shop-continue'),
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
    this._researchDuration = 0;
    this._researchRemaining = 0;
    this._researchTitanId = null;
  }

  showResearchDialog(titan, partLabel, duration = 9.0) {
    if (!this.el.researchDialog || !this.el.researchText) return;
    const titanName = titan?.config?.name || 'Titan';
    const isBoss = Boolean(titan?.isBoss);
    this._researchTitanId = titan?.id ?? null;
    this._researchDuration = Math.max(1, duration);
    this._researchRemaining = this._researchDuration;

    const line = isBoss
      ? `Captain, ${titanName} weak point detected on <b>${partLabel}</b>!`
      : `Captain, weak point found on the ${titanName}'s <b>${partLabel}</b>!`;
    this.el.researchText.innerHTML = line;
    if (this.el.researchTimer) {
      this.el.researchTimer.textContent = `${this._researchRemaining.toFixed(1)}s`;
    }
    if (this.el.researchBarFill) {
      this.el.researchBarFill.style.width = '100%';
    }
    this.el.researchDialog.classList.remove('hidden');
  }

  updateResearchDialog(dt, titans = []) {
    if (!this.el.researchDialog || this._researchRemaining <= 0) return;
    const tracked = titans.find((t) => t.id === this._researchTitanId);
    if (tracked && (!tracked.alive || !tracked.weakPointActive)) {
      this.hideResearchDialog();
      return;
    }
    this._researchRemaining = Math.max(0, this._researchRemaining - dt);
    if (this._researchRemaining <= 0) {
      this.hideResearchDialog();
      return;
    }
    if (this.el.researchTimer) {
      this.el.researchTimer.textContent = `${this._researchRemaining.toFixed(1)}s`;
    }
    if (this.el.researchBarFill) {
      const pct = Math.max(0, Math.min(100, (this._researchRemaining / this._researchDuration) * 100));
      this.el.researchBarFill.style.width = `${pct}%`;
    }
  }

  hideResearchDialog() {
    this._researchRemaining = 0;
    this._researchTitanId = null;
    if (this.el.researchDialog) {
      this.el.researchDialog.classList.add('hidden');
    }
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
    if (this.el.shopOverlay) {
      this.el.shopOverlay.classList.toggle('hidden', mode !== 'shop');
    }
    this.el.gameoverOverlay.classList.toggle('hidden', mode !== 'gameover');
    this.el.hud.classList.toggle('hidden', mode === 'title');
  }

  setReticleState(state) {
    this.el.crosshair.classList.toggle('on-titan', state === 'titan');
    this.el.crosshair.classList.toggle('on-weakpoint', state === 'weakpoint');
  }

  updateStats(state, player, titansRemaining, rageInfo = null) {
    const squadPct = Math.max(0, Math.min(100, (state.squadHp / state.squadMaxHp) * 100));
    this.el.squadHpText.textContent = `${Math.ceil(state.squadHp)}`;
    this.el.squadHpFill.style.width = `${squadPct}%`;
    this.el.squadCountText.textContent = `×${state.soldierCount + 1}`;

    const gatePct = Math.max(0, Math.min(100, (state.gateHp / state.gateMaxHp) * 100));
    this.el.gateHpText.textContent = `${Math.ceil(state.gateHp)}`;
    this.el.gateHpFill.style.width = `${gatePct}%`;
    this.el.gateStatusText.textContent = '';

    this.el.dayNumber.textContent = String(state.day);
    this.el.titansLeft.textContent = String(titansRemaining);

    const inBoneMode = Boolean(rageInfo?.active);

    // 1. Round Slash Skill Icon (1.0s cooldown sweep + 1.0s charge ring)
    if (this.el.skillSlashBtn) {
      const cdMax = Math.max(0.1, player.slashCooldownMax || 1.0);
      const cdLeft = Math.max(0, player.slashCooldown || 0);
      const cdRatio = Math.min(1, cdLeft / cdMax);
      const charging = !inBoneMode && Boolean(player.isChargingSlash);
      const chargePct = Math.round((player.slashCharge || 0) * 100);

      this.el.skillSlashBtn.classList.toggle('charging', charging);
      this.el.skillSlashBtn.classList.toggle('on-cooldown', !inBoneMode && cdLeft > 0.02);

      if (this.el.skillSlashCd) {
        const deg = Math.round(cdRatio * 360);
        this.el.skillSlashCd.style.background =
          !inBoneMode && cdLeft > 0.02
            ? `conic-gradient(rgba(8, 10, 14, 0.78) ${deg}deg, transparent ${deg}deg)`
            : 'none';
      }
      if (this.el.skillSlashRing) {
        const ringDeg = charging ? Math.round((player.slashCharge || 0) * 360) : Math.round((1 - cdRatio) * 360);
        const ringCol = charging && chargePct >= 85 ? '#ffd447' : charging ? '#66e8ff' : '#4ec9ff';
        this.el.skillSlashRing.style.background = `conic-gradient(${ringCol} ${ringDeg}deg, rgba(255,255,255,0.12) ${ringDeg}deg)`;
      }
      if (this.el.skillSlashText) {
        if (inBoneMode) {
          this.el.skillSlashText.textContent = 'PUNCH';
        } else if (charging) {
          this.el.skillSlashText.textContent = `${chargePct}%`;
        } else if (cdLeft > 0.05) {
          this.el.skillSlashText.textContent = `${cdLeft.toFixed(1)}s`;
        } else {
          this.el.skillSlashText.textContent = '';
        }
      }
    }

    // 2. Round Titan Rage Skill Icon (radial progress + ready pulse + active countdown)
    if (rageInfo && this.el.skillRageBtn) {
      const pct = Math.max(0, Math.min(100, rageInfo.ratio * 100));
      const deg = Math.round((pct / 100) * 360);
      const ringCol = rageInfo.active ? '#fff0b3' : rageInfo.ready ? '#ffd447' : '#ff6b2b';
      if (this.el.skillRageRing) {
        this.el.skillRageRing.style.background = `conic-gradient(${ringCol} ${deg}deg, rgba(255,255,255,0.12) ${deg}deg)`;
      }
      this.el.skillRageBtn.classList.toggle('ready', rageInfo.ready && !rageInfo.active);
      this.el.skillRageBtn.classList.toggle('active', rageInfo.active);
      if (this.el.skillRageText) {
        this.el.skillRageText.textContent = rageInfo.active
          ? `${rageInfo.timeLeft.toFixed(1)}s`
          : `${Math.floor(pct)}%`;
      }
      if (this.el.rageVignette) {
        this.el.rageVignette.classList.toggle('active', rageInfo.active);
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
    this.el.bossName.textContent = boss.config.name.toUpperCase();
    this.el.bossHpText.textContent = `${Math.ceil(boss.hp)}`;

    const hpPct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
    const ghostPct = Math.max(hpPct, Math.min(100, (boss.ghostHp / boss.maxHp) * 100));
    const staggerPct = boss.kneesExposed
      ? 100
      : Math.max(0, Math.min(100, (boss.stagger / Math.max(1, boss.staggerMax)) * 100));

    this.el.bossHpFill.style.width = `${hpPct}%`;
    this.el.bossGhostFill.style.width = `${ghostPct}%`;
    if (this.el.bossStaggerFill) {
      this.el.bossStaggerFill.style.width = `${staggerPct}%`;
    }

    if (boss.kneesExposed) {
      this.el.bossPhaseText.textContent = `SHOOT KNEES · ${Math.max(0, boss.downedTimer).toFixed(1)}s`;
    } else {
      this.el.bossPhaseText.textContent = `STAGGER ${Math.floor(staggerPct)}%`;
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
    const keyHint = isTouch ? 'THROW' : '[F]';
    this.el.skillPromptTitle.textContent = isExecute ? `${keyHint} EXECUTE` : `${keyHint} THROW`;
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

  showAlert() {
    // Notifications disabled in minimalist HUD overhaul to keep gameplay unobstructed
    if (this.el.alertBanner) {
      this.el.alertBanner.classList.add('hidden');
    }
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

  showShop(state, nextSizeScale, sampleGapMult, items, onBuy, onContinue) {
    if (!this.el.shopOverlay) return;
    this.el.shopDayNum.textContent = String(state.day);
    this.el.shopGoldVal.textContent = String(Math.floor(state.gold));
    this.el.shopWallHeight.textContent = `${state.wallHeight.toFixed(1)}m`;
    this.el.shopTitanScale.textContent = `${nextSizeScale.toFixed(2)}×`;
    this.el.shopGapMult.textContent = `${sampleGapMult.toFixed(2)}×`;
    this.el.btnShopContinue.textContent = `CONTINUE TO DAY ${state.day + 1}`;
    this.el.btnShopContinue.onclick = () => onContinue();

    this.el.shopGrid.innerHTML = '';
    for (const item of items) {
      const cost = item.getCost(state);
      const canAfford = state.gold >= cost;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        item.id === 'wall_height' || item.id === 'wall_health'
          ? 'shop-item featured'
          : 'shop-item';
      btn.disabled = !canAfford;
      btn.innerHTML = `
        <div>
          <div class="shop-item-tag">${item.tag}</div>
          <div class="shop-item-title">${item.title}</div>
          <div class="shop-item-desc">${item.getDesc(state)}</div>
        </div>
        <div class="shop-item-price">${cost}G</div>
      `;
      btn.addEventListener('click', () => onBuy(item, cost));
      this.el.shopGrid.appendChild(btn);
    }

    this.showScreen('shop');
  }

  showGameOver(reason, day, kills) {
    this.el.gameoverReason.textContent = reason;
    this.el.gameoverStats.textContent = `Survived until Day ${day} \u2022 ${kills} Titans Slain`;
    this.showScreen('gameover');
  }
}
