class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this._noiseCache = new Map();
    this._lastStompTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // Master compressor + gain keeps loud impacts & rapid fire punchy without clipping
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.14;

        this.master = this.ctx.createGain();
        this.master.gain.value = 0.92;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _noiseBuffer(duration) {
    const key = Math.round(duration * 1000);
    if (this._noiseCache.has(key)) return this._noiseCache.get(key);
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseCache.set(key, buffer);
    return buffer;
  }

  /**
   * 3-band heavy anti-titan assault rifle gunshot:
   * sub-bass chamber thump + crisp metallic transient + outdoor valley tail.
   */
  playRifleShot(isPlayer = true) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    if (!isPlayer) {
      // Distant allied rifle crack
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer(0.07);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150 * jitter, now);
      filter.Q.value = 1.1;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.035, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      src.connect(filter).connect(g).connect(this.master);
      src.start(now);
      return;
    }

    // 1. Sub-bass chest thump (145Hz -> 36Hz)
    const bass = this.ctx.createOscillator();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(145 * jitter, now);
    bass.frequency.exponentialRampToValueAtTime(36, now + 0.085);
    const bassG = this.ctx.createGain();
    bassG.gain.setValueAtTime(0.38, now);
    bassG.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    bass.connect(bassG).connect(this.master);
    bass.start(now);
    bass.stop(now + 0.095);

    // 2. Sharp mechanical bolt & muzzle crack
    const crack = this.ctx.createBufferSource();
    crack.buffer = this._noiseBuffer(0.065);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2100 * jitter, now);
    hp.Q.value = 0.7;
    const crackG = this.ctx.createGain();
    crackG.gain.setValueAtTime(0.32, now);
    crackG.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    crack.connect(hp).connect(crackG).connect(this.master);
    crack.start(now);

    // 3. Outdoor wall-valley echo tail (gives weight & space)
    const tail = this.ctx.createBufferSource();
    tail.buffer = this._noiseBuffer(0.22);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(880 * jitter, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + 0.21);
    const tailG = this.ctx.createGain();
    tailG.gain.setValueAtTime(0.11, now + 0.015);
    tailG.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    tail.connect(lp).connect(tailG).connect(this.master);
    tail.start(now + 0.015);
  }

  /**
   * Distinct material impact: meaty flesh thud vs stony granite ricochet crack.
   */
  playBodyHit(isRock = false) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const jitter = 0.9 + Math.random() * 0.2;

    if (isRock) {
      // Stony armor impact + subtle ricochet ping
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1120 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.065);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.13, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(bp).connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.075);
    } else {
      // Meaty heavy flesh thwack
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(175 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.075);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.085);

      const slap = this.ctx.createBufferSource();
      slap.buffer = this._noiseBuffer(0.045);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 720 * jitter;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.14, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      slap.connect(lp).connect(sg).connect(this.master);
      slap.start(now);
    }
  }

  /**
   * High-metallic clang/ricochet when bullets strike Iron Wall's mutated iron armor.
   */
  playIronClang() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    [1480, 2190].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.11);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.13 : 0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(bp).connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.13);
    });
  }

  /**
   * Visceral crunch when drilling Iron Wall's exposed damaged knees while downed.
   */
  playKneeCritHit() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(190 * jitter, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.26, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    sub.connect(sg).connect(this.master);
    sub.start(now);
    sub.stop(now + 0.1);

    const ring = this.ctx.createOscillator();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(760 * jitter, now);
    ring.frequency.exponentialRampToValueAtTime(980 * jitter, now + 0.08);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.16, now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    ring.connect(rg).connect(this.master);
    ring.start(now);
    ring.stop(now + 0.095);
  }

  /**
   * Deep apocalyptic cinematic brass braam when a Boss Titan arrives on Day 6/12/18.
   */
  playBossArrival() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    [55, 82.4, 110].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 1.6);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 1.6);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.65);
      osc.connect(lp).connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + 1.7);
    });
  }

  /**
   * Escalating resonant ping as bullets drill a Weak Point toward shatter.
   */
  playWeakPointTick(progress01 = 0) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const p = Math.min(1, Math.max(0, progress01));
    const freq = 620 + p * 820;

    // Crystalline high harmonic
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.085);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18 + p * 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);

    // Punchy meaty crunch underneath
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160 + p * 40, now);
    sub.frequency.exponentialRampToValueAtTime(55, now + 0.07);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.2, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    sub.connect(sg).connect(this.master);
    sub.start(now);
    sub.stop(now + 0.08);
  }

  /**
   * Massive Weak Point Shatter: crystalline break + sub-bass drop + colossal Titan stagger roar.
   */
  playWeakPointHit() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;

    // 1. Sub-bass shockwave boom
    const boom = this.ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(110, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.5, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    boom.connect(bg).connect(this.master);
    boom.start(now);
    boom.stop(now + 0.46);

    // 2. Crisp harmonic shatter chord
    [920, 1380, 1840].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.24, now + 0.28);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now + idx * 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g).connect(this.master);
      osc.start(now + idx * 0.025);
      osc.stop(now + 0.34);
    });

    // 3. Colossal Titan stagger roar/groan
    const groan = this.ctx.createOscillator();
    groan.type = 'sawtooth';
    groan.frequency.setValueAtTime(105, now + 0.05);
    groan.frequency.exponentialRampToValueAtTime(38, now + 0.65);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now + 0.05);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.65);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.24, now + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    groan.connect(filter).connect(g2).connect(this.master);
    groan.start(now + 0.05);
    groan.stop(now + 0.7);
  }

  /**
   * Deep distance-attenuated colossal footstep thud when a Titan steps.
   */
  playTitanStomp(intensity = 0.5) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (now - this._lastStompTime < 0.14) return; // prevent overlapping audio mud
    this._lastStompTime = now;

    const vol = Math.min(0.45, Math.max(0.04, intensity * 0.34));
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(64, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.32);

    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this._noiseBuffer(0.24);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(vol * 0.65, now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    rumble.connect(lp).connect(rg).connect(this.master);
    rumble.start(now);
  }

  playTitanDeath() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const roar = this.ctx.createOscillator();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(92, now);
    roar.frequency.exponentialRampToValueAtTime(28, now + 0.9);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    roar.connect(lp).connect(g).connect(this.master);
    roar.start(now);
    roar.stop(now + 0.95);
  }

  playHeavyImpact() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(88, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.52);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.48, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.56);

    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.42);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.3, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter).connect(ng).connect(this.master);
    src.start(now);
  }

  playRageReady() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    // Deep war-horn chord signaling Titan Rage ready
    [146.8, 220, 293.6].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(750, now);
      lp.frequency.exponentialRampToValueAtTime(300, now + 0.65);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.04);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.04 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
      osc.connect(lp).connect(g).connect(this.master);
      osc.start(now + idx * 0.04);
      osc.stop(now + 0.7);
    });
  }

  playTransformation() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;

    // 1. Sky lightning strike crack
    const crack = this.ctx.createBufferSource();
    crack.buffer = this._noiseBuffer(0.75);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.7);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.55, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    crack.connect(bp).connect(cg).connect(this.master);
    crack.start(now);

    // 2. Seismic sub-bass thunderbolt shockwave
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.9);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.65, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    sub.connect(sg).connect(this.master);
    sub.start(now);
    sub.stop(now + 0.98);

    // 3. Colossal Bone Titan awakening roar
    const roar = this.ctx.createOscillator();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(75, now + 0.12);
    roar.frequency.linearRampToValueAtTime(135, now + 0.36);
    roar.frequency.exponentialRampToValueAtTime(42, now + 1.15);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, now + 0.12);
    lp.frequency.exponentialRampToValueAtTime(180, now + 1.15);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, now + 0.12);
    rg.gain.linearRampToValueAtTime(0.36, now + 0.25);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    roar.connect(lp).connect(rg).connect(this.master);
    roar.start(now + 0.12);
    roar.stop(now + 1.22);
  }

  playBonePunch(hitEnemy = false, isSlam = false) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    // Massive air-cleave whoosh
    const whoosh = this.ctx.createBufferSource();
    whoosh.buffer = this._noiseBuffer(0.24);
    const wf = this.ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.setValueAtTime(320 * jitter, now);
    wf.frequency.exponentialRampToValueAtTime(980, now + 0.1);
    wf.frequency.exponentialRampToValueAtTime(180, now + 0.24);
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.28, now);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    whoosh.connect(wf).connect(wg).connect(this.master);
    whoosh.start(now);

    if (!hitEnemy) return;

    // Bone-shattering heavy melee impact crunch + seismic bass drop
    const bass = this.ctx.createOscillator();
    bass.type = 'sine';
    bass.frequency.setValueAtTime((isSlam ? 115 : 98) * jitter, now);
    bass.frequency.exponentialRampToValueAtTime(22, now + (isSlam ? 0.55 : 0.38));
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(isSlam ? 0.65 : 0.52, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + (isSlam ? 0.58 : 0.4));
    bass.connect(bg).connect(this.master);
    bass.start(now);
    bass.stop(now + 0.6);

    // Calcified bone crack transient
    const crack = this.ctx.createBufferSource();
    crack.buffer = this._noiseBuffer(0.14);
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = (isSlam ? 1650 : 1400) * jitter;
    cf.Q.value = 1.2;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(isSlam ? 0.48 : 0.36, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    crack.connect(cf).connect(cg).connect(this.master);
    crack.start(now);
  }

  playReload() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    // Magazine out click + bolt rack
    [380, 560, 740].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.14);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 1200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.055);
      osc.connect(lp).connect(g).connect(this.master);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.06);
    });
  }
}

export const audio = new AudioManager();
