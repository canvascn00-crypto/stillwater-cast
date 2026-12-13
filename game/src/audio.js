// Stillwater Cast — all sound is synthesized with WebAudio; no audio files.
// The context is created lazily on the first user gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientOn = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', gain = 0.18, slideTo = null, delay = 0) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, gain = 0.15, freq = 900, q = 0.8, delay = 0, sweepTo = null) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  cast()   { this.noise(0.45, 0.10, 500, 1.6, 0, 2400); }                 // rod whoosh
  splash(big = false) {
    this.noise(big ? 0.55 : 0.30, big ? 0.28 : 0.16, 750, 0.6, 0, 260);
    this.tone(big ? 190 : 260, 0.22, 'sine', 0.08, 90);
  }
  plip()   { this.tone(880, 0.14, 'sine', 0.16, 420); }                   // bite cue
  hook()   { this.tone(520, 0.16, 'triangle', 0.20, 980); this.noise(0.2, 0.12, 1100, 0.7); }
  miss()   { this.tone(340, 0.28, 'sine', 0.12, 180); }
  snap()   { this.noise(0.12, 0.30, 2600, 2.5); this.tone(1400, 0.2, 'square', 0.05, 300); }
  click()  { this.noise(0.03, 0.05, 3200, 4); }                           // reel ratchet
  coin()   { this.tone(1320, 0.12, 'square', 0.07); this.tone(1760, 0.20, 'square', 0.07, null, 0.09); }
  buy()    { this.coin(); this.tone(880, 0.16, 'triangle', 0.12, null, 0.05); }
  denied() { this.tone(196, 0.22, 'square', 0.08, 147); }
  jingle(rarity = 1) {
    const base = [523, 659, 784, 1047, 1319];
    const n = Math.min(5, 2 + rarity);
    for (let i = 0; i < n; i++) this.tone(base[i], 0.34, 'triangle', 0.16, null, i * 0.11);
  }
  fanfare() {
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.15, null, i * 0.14));
  }

  // Gentle looping water + occasional birdsong, started once.
  startAmbient() {
    if (this.ambientOn || !this.ensure()) return;
    this.ambientOn = true;
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {           // pinkish, slow water wash
      const white = Math.random() * 2 - 1;
      last = last * 0.985 + white * 0.015;
      data[i] = last * 6;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.value = 0.10;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.045;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    lfo.start();
    const chirp = () => {
      if (!this.muted && Math.random() < 0.75) {
        const f = 2200 + Math.random() * 1400;
        this.tone(f, 0.12, 'sine', 0.035, f * 1.25);
        this.tone(f * 1.1, 0.10, 'sine', 0.03, f * 0.9, 0.16);
      }
      setTimeout(chirp, 3500 + Math.random() * 6000);
    };
    setTimeout(chirp, 1800);
  }
}
