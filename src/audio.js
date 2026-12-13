export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambient = null;
    this.noiseBuf = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }

  tone(freq, dur, type = 'sine', vol = 0.2, freqEnd = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (freqEnd !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.2, type = 'bandpass', freq = 900, q = 0.8, freqEnd = null, delay = 0) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  play(name, opt = {}) {
    if (!this.ctx) return;
    const p = opt.pitch || 1;
    switch (name) {
      case 'ui':
        this.tone(520 * p, 0.06, 'triangle', 0.12, 660 * p);
        break;
      case 'slash':
        this.noise(0.14, 0.18, 'highpass', 700, 1.2, 3200);
        this.tone(180, 0.1, 'sawtooth', 0.05, 90);
        break;
      case 'hit':
        this.noise(0.07, 0.26, 'bandpass', 1100, 0.9, 400);
        this.tone(95, 0.12, 'sine', 0.28, 50);
        break;
      case 'crit':
        this.noise(0.09, 0.3, 'bandpass', 1800, 1.4, 600);
        this.tone(160, 0.16, 'square', 0.12, 60);
        break;
      case 'hurt':
        this.tone(140, 0.28, 'sawtooth', 0.24, 55);
        this.noise(0.16, 0.2, 'lowpass', 900, 0.6, 200);
        break;
      case 'dash':
        this.noise(0.24, 0.2, 'bandpass', 500, 0.7, 2400);
        break;
      case 'fire':
        this.noise(0.45, 0.24, 'lowpass', 320, 0.7, 1600);
        this.tone(70, 0.4, 'sawtooth', 0.1, 120);
        break;
      case 'ice':
        this.tone(1400, 0.3, 'sine', 0.1, 420);
        this.noise(0.3, 0.16, 'highpass', 1800, 0.8, 700);
        this.tone(2100, 0.18, 'triangle', 0.05, 1100, 0.02);
        break;
      case 'fan':
        for (let i = 0; i < 3; i++) this.noise(0.1, 0.12, 'highpass', 900 + i * 350, 1.1, 2600, i * 0.035);
        break;
      case 'bell':
        this.tone(196, 1.4, 'sine', 0.18, 190);
        this.tone(392, 1.1, 'sine', 0.08, 388);
        this.tone(587, 0.9, 'triangle', 0.04, 580);
        this.noise(0.8, 0.05, 'bandpass', 2400, 3, 1200);
        break;
      case 'boss':
        this.tone(55, 1.6, 'sawtooth', 0.22, 38);
        this.tone(82, 1.4, 'sine', 0.16, 55);
        this.noise(1.2, 0.14, 'lowpass', 500, 0.6, 120);
        break;
      case 'slam':
        this.tone(60, 0.4, 'sine', 0.34, 30);
        this.noise(0.3, 0.3, 'lowpass', 800, 0.6, 100);
        break;
      case 'explode':
        this.noise(0.5, 0.30, 'lowpass', 1200, 0.5, 80);
        this.tone(70, 0.45, 'sawtooth', 0.18, 30);
        break;
      case 'pickup':
        this.tone(660, 0.09, 'triangle', 0.12, 880);
        this.tone(990, 0.12, 'triangle', 0.08, 1320, 0.05);
        break;
      case 'reward':
        this.tone(392, 0.3, 'sine', 0.1, 392);
        this.tone(523, 0.35, 'sine', 0.1, 523, 0.08);
        this.tone(659, 0.5, 'sine', 0.09, 659, 0.16);
        break;
      case 'death':
        this.tone(160, 1.6, 'sawtooth', 0.2, 30);
        this.noise(1.4, 0.14, 'lowpass', 700, 0.6, 60);
        break;
      case 'poison':
        this.noise(0.5, 0.12, 'lowpass', 700, 0.8, 240);
        this.tone(110, 0.5, 'sine', 0.08, 70);
        break;
      case 'chain':
        for (let i = 0; i < 4; i++) {
          this.noise(0.06, 0.12, 'highpass', 2200 + i * 300, 1.2, 5000, i * 0.05);
          this.tone(800 + i * 120, 0.1, 'square', 0.04, 300, i * 0.05);
        }
        break;
      case 'shield':
        this.tone(392, 0.4, 'sine', 0.12, 523);
        this.tone(784, 0.6, 'sine', 0.06, 784, 0.06);
        this.noise(0.3, 0.06, 'bandpass', 2400, 2, 1200);
        break;
      case 'heal':
        this.tone(523, 0.2, 'sine', 0.08, 659);
        this.tone(784, 0.35, 'sine', 0.07, 784, 0.1);
        break;
      case 'ult':
        this.tone(110, 0.8, 'sawtooth', 0.12, 220);
        this.noise(0.8, 0.16, 'bandpass', 600, 0.8, 3000);
        break;
      default:
        break;
    }
  }

  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.0;
    g.gain.setTargetAtTime(0.05, this.ctx.currentTime, 2);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 220;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start();
    const o1 = this.ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 42;
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 42.7;
    const og = this.ctx.createGain(); og.gain.value = 0.05;
    o1.connect(og); o2.connect(og); og.connect(this.master);
    o1.start(); o2.start();
    this.ambient = { g, src, o1, o2 };
  }

  stopAmbient() {
    if (!this.ambient) return;
    try {
      this.ambient.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      setTimeout(() => {
        try { this.ambient.src.stop(); this.ambient.o1.stop(); this.ambient.o2.stop(); } catch (e) {}
      }, 800);
    } catch (e) {}
    this.ambient = null;
  }
}
