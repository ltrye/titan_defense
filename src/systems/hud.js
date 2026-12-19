import * as THREE from 'three';

export class HudController {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      damageFlash: document.getElementById('damage-flash'),
      impactFlash: document.getElementById('impact-flash'),
      squadHpText: document.getElementById('squad-hp-text'),
      squadHpFill: document.getElementById('squad-hp-fill'),
      squadCountText: document.getElementById('squad-count-text'),
      gateHpText: document.getElementById('gate-hp-text'),
      gateHpFill: document.getElementById('gate-hp-fill'),
      gateStatusText: document.getElementById('gate-status-text'),
      dayNumber: document.getElementById('day-number'),
      titansLeft: document.getElementById('titans-left'),
      ammoCurrent: document.getElementById('ammo-current'),
      ammoMax: document.getElementById('ammo-max'),
      reloadTrack: document.getElementById('reload-bar-track'),
      reloadFill: document.getElementById('reload-bar-fill'),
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

  updateStats(state, player, titansRemaining) {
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

    this.el.ammoCurrent.textContent = String(player.ammo);
    this.el.ammoMax.textContent = String(state.magSize);

    if (player.isReloading) {
      this.el.reloadTrack.classList.remove('hidden');
      const pct = Math.max(0, Math.min(100, (1 - player.reloadTimer / state.reloadTime) * 100));
      this.el.reloadFill.style.width = `${pct}%`;
    } else {
      this.el.reloadTrack.classList.add('hidden');
    }

    const zoomed = player.activeZoom ?? player.isZooming;
    this.el.crosshair.classList.toggle('zoomed', zoomed);
    const bloomPx = Math.round((player.bloom || 0) * (zoomed ? 6 : 15));
    this.el.crosshair.style.setProperty('--bloom', `${bloomPx}px`);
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
