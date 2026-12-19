export class TouchControls {
  constructor(canvas, { onReload, onPause, onRage, onThrowSkill } = {}) {
    this.canvas = canvas;
    this.onReload = onReload;
    this.onPause = onPause;
    this.onRage = onRage;
    this.onThrowSkill = onThrowSkill;

    this.enabled = false;
    this.moveX = 0; // -1 left .. +1 right
    this.moveY = 0; // -1 back .. +1 forward
    this.isFiring = false;
    this.isZooming = false;
    this.autoFire = false;

    this._lookDeltaX = 0;
    this._lookDeltaY = 0;

    this._moveTouchId = null;
    this._aimTouchId = null;
    this._aimLastX = 0;
    this._aimLastY = 0;

    this._fireTouchId = null;
    this._fireLastX = 0;
    this._fireLastY = 0;

    this.el = {
      joystickZone: document.getElementById('touch-joystick-zone'),
      joystickBase: document.getElementById('touch-joystick-base'),
      joystickKnob: document.getElementById('touch-joystick-knob'),
      fireBtn: document.getElementById('touch-fire'),
      zoomBtn: document.getElementById('touch-zoom'),
      reloadBtn: document.getElementById('touch-reload'),
      autoFireBtn: document.getElementById('touch-autofire'),
      rageBtn: document.getElementById('touch-rage'),
      throwBtn: document.getElementById('touch-throw'),
      pauseBtn: document.getElementById('touch-pause'),
    };

    this._detectAndBind();
  }

  _activateTouchMode() {
    if (this.enabled) return;
    this.enabled = true;
    document.body.classList.add('touch-device');
  }

  _detectAndBind() {
    const forceTouch = new URLSearchParams(window.location.search).get('touch') === '1';
    const isCoarse =
      forceTouch ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

    if (isCoarse) {
      this._activateTouchMode();
    } else {
      // Activate automatically on first touch for hybrid laptops/tablets
      window.addEventListener(
        'touchstart',
        () => this._activateTouchMode(),
        { once: true, passive: true }
      );
    }

    this._bindJoystick();
    this._bindCanvasAim();
    this._bindButtons();
  }

  _bindJoystick() {
    const zone = this.el.joystickZone;
    const knob = this.el.joystickKnob;
    if (!zone || !knob) return;

    const maxRadius = 42;

    const updateFromTouch = (touch) => {
      const rect = this.el.joystickBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }

      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.moveX = dx / maxRadius;
      this.moveY = -dy / maxRadius; // up on screen = forward (+1)
    };

    const resetJoystick = () => {
      this._moveTouchId = null;
      this.moveX = 0;
      this.moveY = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };

    zone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this._activateTouchMode();
        if (this._moveTouchId !== null) return;
        const t = e.changedTouches[0];
        this._moveTouchId = t.identifier;
        updateFromTouch(t);
      },
      { passive: false }
    );

    zone.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === this._moveTouchId) {
            updateFromTouch(t);
            break;
          }
        }
      },
      { passive: false }
    );

    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._moveTouchId) {
          resetJoystick();
          break;
        }
      }
    };
    zone.addEventListener('touchend', onEnd, { passive: true });
    zone.addEventListener('touchcancel', onEnd, { passive: true });
  }

  _bindCanvasAim() {
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this._activateTouchMode();
        if (this._aimTouchId !== null) return;
        const t = e.changedTouches[0];
        this._aimTouchId = t.identifier;
        this._aimLastX = t.clientX;
        this._aimLastY = t.clientY;
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === this._aimTouchId) {
            const dx = t.clientX - this._aimLastX;
            const dy = t.clientY - this._aimLastY;
            this._aimLastX = t.clientX;
            this._aimLastY = t.clientY;
            this._lookDeltaX += dx;
            this._lookDeltaY += dy;
            break;
          }
        }
      },
      { passive: false }
    );

    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this._aimTouchId) {
          this._aimTouchId = null;
          break;
        }
      }
    };
    this.canvas.addEventListener('touchend', onEnd, { passive: true });
    this.canvas.addEventListener('touchcancel', onEnd, { passive: true });
  }

  _bindButtons() {
    const { fireBtn, zoomBtn, reloadBtn, autoFireBtn, rageBtn, throwBtn, pauseBtn } = this.el;

    if (throwBtn) {
      throwBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.onThrowSkill?.();
        },
        { passive: false }
      );
    }

    if (rageBtn) {
      rageBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.onRage?.();
        },
        { passive: false }
      );
    }

    // FIRE button: hold to spray + drag thumb on fire button to aim simultaneously
    if (fireBtn) {
      fireBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this._activateTouchMode();
          const t = e.changedTouches[0];
          this._fireTouchId = t.identifier;
          this._fireLastX = t.clientX;
          this._fireLastY = t.clientY;
          this.isFiring = true;
          fireBtn.classList.add('active');
        },
        { passive: false }
      );

      fireBtn.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this._fireTouchId) {
              const dx = t.clientX - this._fireLastX;
              const dy = t.clientY - this._fireLastY;
              this._fireLastX = t.clientX;
              this._fireLastY = t.clientY;
              this._lookDeltaX += dx;
              this._lookDeltaY += dy;
              break;
            }
          }
        },
        { passive: false }
      );

      const onFireEnd = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this._fireTouchId) {
            this._fireTouchId = null;
            this.isFiring = false;
            fireBtn.classList.remove('active');
            break;
          }
        }
      };
      fireBtn.addEventListener('touchend', onFireEnd, { passive: true });
      fireBtn.addEventListener('touchcancel', onFireEnd, { passive: true });
    }

    if (zoomBtn) {
      zoomBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.isZooming = !this.isZooming;
          zoomBtn.classList.toggle('active', this.isZooming);
        },
        { passive: false }
      );
    }

    if (autoFireBtn) {
      autoFireBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.autoFire = !this.autoFire;
          autoFireBtn.classList.toggle('active', this.autoFire);
        },
        { passive: false }
      );
    }

    if (reloadBtn) {
      reloadBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.onReload?.();
        },
        { passive: false }
      );
    }

    if (pauseBtn) {
      pauseBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.onPause?.();
        },
        { passive: false }
      );
    }
  }

  consumeLookDelta() {
    const dx = this._lookDeltaX;
    const dy = this._lookDeltaY;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    return { dx, dy };
  }

  setRageUi(isReady, isActive) {
    if (this.el.rageBtn) {
      this.el.rageBtn.classList.toggle('ready', isReady && !isActive);
      this.el.rageBtn.classList.toggle('active', isActive);
    }
    if (this.el.fireBtn) {
      this.el.fireBtn.textContent = isActive ? 'PUNCH' : 'FIRE';
      this.el.fireBtn.classList.toggle('bone-mode', isActive);
    }
  }

  setThrowSkillUi(active, isExecute = false) {
    if (this.el.throwBtn) {
      this.el.throwBtn.classList.toggle('hidden', !active);
      this.el.throwBtn.textContent = isExecute ? 'KILL' : 'THROW';
    }
  }

  reset() {
    this._moveTouchId = null;
    this._aimTouchId = null;
    this._fireTouchId = null;
    this.moveX = 0;
    this.moveY = 0;
    this.isFiring = false;
    this.isZooming = false;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    if (this.el.joystickKnob) this.el.joystickKnob.style.transform = 'translate(0px, 0px)';
    if (this.el.fireBtn) this.el.fireBtn.classList.remove('active');
    if (this.el.zoomBtn) this.el.zoomBtn.classList.remove('active');
  }
}
