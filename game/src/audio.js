// Procedural sound: engine hum tied to throttle, chimes for rings, thuds for landings.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.engine = this.ctx.createOscillator();
      this.engine.type = "sawtooth";
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = "lowpass"; this.filter.frequency.value = 420;
      this.gain = this.ctx.createGain(); this.gain.gain.value = 0;
      this.engine.connect(this.filter).connect(this.gain).connect(this.ctx.destination);
      this.engine.start();
    } catch (e) { this.ctx = null; }
  }
  setEngine(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(52 + throttle * 95 + speed * 0.25, t, 0.08);
    this.filter.frequency.setTargetAtTime(300 + throttle * 700, t, 0.1);
    this.gain.gain.setTargetAtTime(this.muted || !flying ? 0 : 0.028 + throttle * 0.03, t, 0.12);
  }
  blip(freq, dur = 0.16, type = "sine", vol = 0.12) {
    if (!this.ctx || this.muted) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur);
  }
  ring(bullseye) { this.blip(bullseye ? 1180 : 880, 0.22); if (bullseye) setTimeout(() => this.blip(1560, 0.3), 90); }
  warn() { this.blip(220, 0.18, "square", 0.05); }
  thud(hard) { this.blip(hard ? 70 : 110, 0.35, "triangle", 0.2); }
  fanfare() { [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => this.blip(f, 0.32), i * 130)); }
}
