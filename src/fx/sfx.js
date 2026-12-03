export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this.musicNodes = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, type = 'square', vol = 0.5, slide = 0) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  noise(dur, vol = 0.4, freq = 800) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const len = ctx.sampleRate * dur;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }

  play(name) {
    if (!this.enabled) return;
    switch (name) {
      case 'swing': this.noise(0.08, 0.18, 2400); break;
      case 'hit': this.tone(180, 0.08, 'square', 0.25, -60); this.noise(0.06, 0.2, 1200); break;
      case 'crit': this.tone(520, 0.12, 'square', 0.3, 200); break;
      case 'shoot': this.tone(700, 0.1, 'sawtooth', 0.15, -350); break;
      case 'cast': this.tone(300, 0.18, 'triangle', 0.3, 250); break;
      case 'dash': this.noise(0.12, 0.15, 3200); break;
      case 'hurt': this.tone(140, 0.22, 'sawtooth', 0.4, -70); break;
      case 'kill': this.tone(220, 0.15, 'square', 0.3, -140); this.noise(0.14, 0.3, 900); break;
      case 'pickup': this.tone(660, 0.07, 'triangle', 0.2); this.tone(880, 0.1, 'triangle', 0.15); break;
      case 'boon': this.tone(440, 0.15, 'triangle', 0.25); this.tone(554, 0.15, 'triangle', 0.25); this.tone(659, 0.25, 'triangle', 0.3); break;
      case 'door': this.tone(330, 0.2, 'triangle', 0.2, 110); break;
      case 'boss': this.tone(90, 0.6, 'sawtooth', 0.4, -30); this.noise(0.5, 0.3, 300); break;
      case 'death': this.tone(200, 0.8, 'sawtooth', 0.4, -160); break;
      case 'victory': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'triangle', 0.3), i * 150)); break;
      case 'ui': this.tone(500, 0.05, 'triangle', 0.15); break;
      case 'boom': this.noise(0.3, 0.5, 500); this.tone(80, 0.3, 'sawtooth', 0.4, -40); break;
      case 'zap': this.tone(1100, 0.1, 'sawtooth', 0.2, -800); break;
      default: break;
    }
  }

  startMusic(intensity = 0) {
    if (!this.enabled) return;
    this.stopMusic();
    const ctx = this.ensure();
    if (!ctx) return;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    g.connect(this.master);
    const oscs = [];
    const base = [55, 82.4, 110, 164.8];
    base.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'sine' : 'triangle';
      o.frequency.value = f * (1 + intensity * 0.02);
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 0.1 + i * 0.07;
      lg.gain.value = f * 0.01;
      lfo.connect(lg); lg.connect(o.frequency);
      o.connect(g);
      o.start(); lfo.start();
      oscs.push(o, lfo);
    });
    this.musicNodes = { g, oscs };
  }

  stopMusic() {
    if (this.musicNodes) {
      try {
        this.musicNodes.g.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.5);
        setTimeout(() => this.musicNodes.oscs.forEach(o => { try { o.stop(); } catch (e) {} }), 600);
      } catch (e) {}
      this.musicNodes = null;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) this.stopMusic();
    return this.enabled;
  }
}

export const sfx = new Sfx();
