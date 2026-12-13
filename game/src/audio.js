// audio.js — tiny WebAudio synth: footsteps, bumps, keys, gems, traps,
// portals, flares and a win arpeggio. No audio files, nothing loaded;
// the context starts on the first user gesture, as browsers require.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Create/resume the context. Call from any input handler. */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, { type = 'sine', dur = 0.14, gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  step() { this.tone(190 + Math.random() * 40, { type: 'triangle', dur: 0.06, gain: 0.05 }); }
  bump() { this.tone(95, { type: 'square', dur: 0.09, gain: 0.08, slideTo: 60 }); }
  locked() {
    this.tone(220, { type: 'square', dur: 0.1, gain: 0.09 });
    this.tone(185, { type: 'square', dur: 0.14, gain: 0.09, delay: 0.1 });
  }
  key() {
    this.tone(880, { dur: 0.12, gain: 0.14 });
    this.tone(1318, { dur: 0.2, gain: 0.14, delay: 0.09 });
  }
  gem() { this.tone(1568, { dur: 0.16, gain: 0.1, slideTo: 2093 }); }
  trap() { this.tone(320, { type: 'sawtooth', dur: 0.22, gain: 0.12, slideTo: 70 }); }
  portal() { this.tone(420, { dur: 0.32, gain: 0.12, slideTo: 1420 }); }
  flare() { this.tone(660, { type: 'triangle', dur: 0.3, gain: 0.12, slideTo: 990 }); }
  caught() {
    this.tone(392, { type: 'sawtooth', dur: 0.18, gain: 0.12 });
    this.tone(311, { type: 'sawtooth', dur: 0.18, gain: 0.12, delay: 0.16 });
    this.tone(233, { type: 'sawtooth', dur: 0.3, gain: 0.12, delay: 0.32 });
  }
  wrongTurn() { this.tone(262, { type: 'triangle', dur: 0.12, gain: 0.07, slideTo: 196 }); }
  win() {
    [523, 659, 784, 1046, 1318].forEach((freq, i) =>
      this.tone(freq, { dur: 0.34, gain: 0.15, delay: i * 0.11 }));
  }
  click() { this.tone(740, { type: 'triangle', dur: 0.06, gain: 0.07 }); }
}
