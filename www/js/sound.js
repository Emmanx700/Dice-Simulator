"use strict";
// Sound: dice sounds made with the Web Audio API (no audio files to download, works offline).
(function (root) {
  const S = {
    ctx: null, master: null, noise: null, muted: false, volume: 0.7,

    ensure() {
      if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return true; }
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.4, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.apply();
      return true;
    },

    apply() { if (this.master) this.master.gain.value = this.muted ? 0 : Math.pow(this.volume, 2); },
    setVolume(v) { this.volume = Math.min(1, Math.max(0, v)); this.apply(); },
    setMuted(m) { this.muted = !!m; this.apply(); },

    _burst(when, freq, q, dur, gain) {
      const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.5;
      f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(when, Math.random() * 0.2); src.stop(when + dur + 0.02);
    },

    // dice rattling in the hand / on the table while they tumble
    rattle(seconds, diceCount) {
      if (!this.ensure() || this.muted) return;
      const n = Math.min(40, 8 + diceCount * 3), t0 = this.ctx.currentTime;
      for (let i = 0; i < n; i++) {
        const when = t0 + Math.pow(Math.random(), 1.3) * seconds * 0.85;
        this._burst(when, 1500 + Math.random() * 2500, 2 + Math.random() * 3, 0.03 + Math.random() * 0.03, 0.12 + Math.random() * 0.1);
      }
    },

    // a die hitting the table; strength 0..1
    clack(strength) {
      if (!this.ensure() || this.muted) return;
      const c = this.ctx, t = c.currentTime;
      this._burst(t, 900 + Math.random() * 600, 1.2, 0.05, 0.5 * strength + 0.1);
      const o = c.createOscillator(), g = c.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(260 + Math.random() * 80, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * strength + 0.05, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.13);
    },

    _notes(freqs, type, step, len, gain) {
      if (!this.ensure() || this.muted) return;
      const c = this.ctx, t0 = c.currentTime;
      freqs.forEach((f, i) => {
        const o = c.createOscillator(), g = c.createGain(), t = t0 + i * step;
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + len + 0.02);
      });
    },
    critHit() { this._notes([523, 659, 784, 1047], "triangle", 0.09, 0.28, 0.35); },
    critFail() { this._notes([330, 262, 196, 147], "sawtooth", 0.13, 0.3, 0.16); }
  };
  root.DiceSound = S;
})(window);
