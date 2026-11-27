// Sky Courier — all sound is synthesised with WebAudio oscillators, so the
// game ships no audio files and makes no network request. The context is
// created lazily on the first user gesture; every call is guarded so a
// headless or muted browser never throws.
export class Sound {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
    this.started = false;
  }

  // Call from any user gesture (key, click) before playing anything.
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        // Engine hum: two detuned sawtooths through a low-pass filter.
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 55;
        const osc2 = this.ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.value = 55 * 1.01;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineOsc.connect(filter);
        osc2.connect(filter);
        filter.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);
        this.engineOsc.start();
        osc2.start();
        this.osc2 = osc2;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      this.started = true;
    } catch {
      // No audio on this machine — the game plays silent.
    }
  }

  // Engine pitch and loudness follow throttle and speed.
  engine(throttle, speed, flying) {
    if (!this.ctx || !this.engineGain || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const freq = 42 + throttle * 55 + speed * 0.35;
      this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
      this.osc2.frequency.setTargetAtTime(freq * 1.01, t, 0.08);
      const vol = flying ? 0.028 + throttle * 0.05 : 0.015 + throttle * 0.02;
      this.engineGain.gain.setTargetAtTime(vol, t, 0.1);
    } catch { /* ignore */ }
  }

  // Short two-note chime when a ring is threaded.
  ring() {
    this.tone(880, 0.12, 0.09, 'sine');
    setTimeout(() => this.tone(1318, 0.18, 0.09, 'sine'), 90);
  }

  // Low thud for a touchdown, harsh noise burst for a crash.
  thud() {
    this.tone(70, 0.25, 0.22, 'triangle');
  }

  crash() {
    if (!this.ctx || this.muted) return;
    try {
      const dur = 0.5;
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.3;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch { /* ignore */ }
  }

  // Stall warning: a soft repeating beep is driven by the game calling this.
  beep() {
    this.tone(440, 0.09, 0.06, 'square');
  }

  tone(freq, dur, vol, type) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* ignore */ }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    return this.muted;
  }
}
