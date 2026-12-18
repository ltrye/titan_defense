class AudioManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _noiseBuffer(duration) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  playRifleShot(isPlayer = true) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const vol = isPlayer ? 0.2 : 0.032;
    const jitter = 0.92 + Math.random() * 0.16;

    // Sharp mechanical crack (filtered noise)
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.075);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((isPlayer ? 1650 : 1050) * jitter, now);
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);

    // Punchy chamber thump
    if (isPlayer) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);
      const oscGain = this.ctx.createGain();
      oscGain.gain.setValueAtTime(0.18, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
      osc.connect(oscGain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    }
  }

  playWeakPointTick(progress01 = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freq = 660 + Math.min(1, progress01) * 680;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.075);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playWeakPointHit() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Crisp metallic crit chime + heavy impact
    [880, 1320].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.03);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.22);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, now + idx * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + idx * 0.03);
      osc.stop(now + 0.27);
    });

    // Titan stagger groan
    const groan = this.ctx.createOscillator();
    groan.type = 'sawtooth';
    groan.frequency.setValueAtTime(115, now + 0.04);
    groan.frequency.exponentialRampToValueAtTime(52, now + 0.45);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.16, now + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    groan.connect(filter).connect(g2).connect(this.ctx.destination);
    groan.start(now + 0.04);
    groan.stop(now + 0.48);
  }

  playBodyHit() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playHeavyImpact() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.42);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);

    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.35);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    src.connect(filter).connect(ng).connect(this.ctx.destination);
    src.start(now);
  }

  playReload() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    [420, 620].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.05, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.06);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.07);
    });
  }
}

export const audio = new AudioManager();
