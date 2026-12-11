// Fully procedural sound: V8 marine engines, wind, water impacts and a synth score.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.started = false;
    this.musicTimer = null;
    this.step = 0;
    this.nextNote = 0;
    this.bpm = 126;
    this.splashCooldown = 0;
    this.engineOn = false;
  }

  async start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    await this.ctx.resume();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.9 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.85;
    this.sfx.connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.17;
    this.musicBus.connect(this.master);

    this.makeNoise();
    this.buildEngine();
    this.buildAmbience();
    this.startMusic();
    this.started = true;
  }

  makeNoise() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.82 + white * 0.18;
      d[i] = last * 1.7;
    }
    this.noiseBuffer = buffer;
    const c2 = ctx.createBuffer(1, len, ctx.sampleRate);
    const d2 = c2.getChannelData(0);
    for (let i = 0; i < len; i++) d2[i] = Math.random() * 2 - 1;
    this.whiteBuffer = c2;
  }

  buildEngine() {
    const ctx = this.ctx;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineGain.connect(this.sfx);

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 500;
    this.engineFilter.Q.value = 3.2;
    this.engineFilter.connect(this.engineGain);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 52;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 26;
    const osc3 = ctx.createOscillator();
    osc3.type = 'sawtooth';
    osc3.frequency.value = 78;
    const g1 = ctx.createGain(); g1.gain.value = 0.25;
    const g2 = ctx.createGain(); g2.gain.value = 0.2;
    const g3 = ctx.createGain(); g3.gain.value = 0.08;
    osc1.connect(g1).connect(this.engineFilter);
    osc2.connect(g2).connect(this.engineFilter);
    osc3.connect(g3).connect(this.engineFilter);
    osc1.start(); osc2.start(); osc3.start();
    this.engOscs = [osc1, osc2, osc3];

    // Exhaust rumble noise.
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.noiseBuffer;
    rumble.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.value = 140;
    rf.Q.value = 1.4;
    const rg = ctx.createGain();
    rg.gain.value = 0.25;
    rumble.connect(rf).connect(rg).connect(this.engineGain);
    rumble.start();

    // Turbo whine tied to boost.
    this.boostOsc = ctx.createOscillator();
    this.boostOsc.type = 'sine';
    this.boostOsc.frequency.value = 400;
    this.boostGain = ctx.createGain();
    this.boostGain.gain.value = 0;
    this.boostOsc.connect(this.boostGain).connect(this.sfx);
    this.boostOsc.start();
  }

  buildAmbience() {
    const ctx = this.ctx;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windFilter.Q.value = 0.8;
    this.windGain.connect(this.sfx);
    this.windFilter.connect(this.windGain);
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    wind.connect(this.windFilter);
    wind.start();

    this.boostNoise = ctx.createBufferSource();
    this.boostNoise.buffer = this.noiseBuffer;
    this.boostNoise.loop = true;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = 1600;
    bf.Q.value = 1.2;
    this.boostNoiseGain = ctx.createGain();
    this.boostNoiseGain.gain.value = 0;
    this.boostNoise.connect(bf).connect(this.boostNoiseGain).connect(this.sfx);
    this.boostNoise.start();

    this.engineOn = true;
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.08);
  }

  update(dt, boat, boosting) {
    if (!this.ctx || !boat) return;
    const t = this.ctx.currentTime;
    this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    const speed = boat.speed;
    const air = boat.airborne ? 1 : 0;
    const throttle = boat.throttleInput;

    const base = 44 + speed * 1.05 + throttle * 26 + (boosting ? 18 : 0);
    this.engOscs[0].frequency.setTargetAtTime(base + air * 18, t, 0.05);
    this.engOscs[1].frequency.setTargetAtTime(base * 0.5, t, 0.08);
    this.engOscs[2].frequency.setTargetAtTime(base * 1.51 + air * 22, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(240 + speed * 20 + throttle * 900 + (boosting ? 500 : 0), t, 0.06);
    const eg = (0.055 + throttle * 0.075 + speed * 0.0018) * (air ? 0.85 : 1);
    this.engineGain.gain.setTargetAtTime(eg, t, 0.08);

    this.windGain.gain.setTargetAtTime(Math.pow(Math.min(1, speed / 72), 2) * 0.14 + (air ? 0.035 : 0), t, 0.2);
    this.windFilter.frequency.setTargetAtTime(500 + speed * 24, t, 0.1);
    this.boostGain.gain.setTargetAtTime(boosting ? 0.02 : 0, t, 0.1);
    this.boostOsc.frequency.setTargetAtTime(320 + speed * 8, t, 0.1);
    this.boostNoiseGain.gain.setTargetAtTime(boosting ? 0.075 : 0, t, 0.15);

    if (boat.speed > 26 && !air && this.splashCooldown <= 0 && Math.random() < dt * 5) {
      this.waterHit(0.15 + Math.random() * 0.2, 900);
      this.splashCooldown = 0.16;
    }
  }

  noiseBurst(duration, freq, gain, type = 'bandpass', q = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  waterHit(strength = 1, freq = 900) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq * 2, t);
    f.frequency.exponentialRampToValueAtTime(160, t + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22 * strength, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45 + strength * 0.2);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t);
    src.stop(t + 0.8);
  }

  splash(strength = 1) {
    this.waterHit(Math.min(2.5, strength), 1200);
    this.noiseBurst(0.18, 2400, 0.06 * strength, 'highpass', 0.7);
  }

  boostStart() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t);
    src.stop(t + 0.6);
    this.tone(110, 330, 0.35, 'sine', 0.06);
  }

  checkpoint() {
    this.tone(880, 880, 0.16, 'sine', 0.08);
    setTimeout(() => this.tone(1320, 1320, 0.28, 'sine', 0.06), 90);
  }

  go() {
    this.tone(220, 660, 0.5, 'sawtooth', 0.055);
    setTimeout(() => this.tone(440, 880, 0.6, 'sine', 0.06), 160);
  }

  finish() {
    this.tone(523, 523, 0.5, 'triangle', 0.07);
    setTimeout(() => this.tone(659, 659, 0.5, 'triangle', 0.07), 160);
    setTimeout(() => this.tone(784, 784, 0.8, 'triangle', 0.08), 330);
  }

  tone(f0, f1, dur, type = 'sine', gain = 0.05) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfx);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  startMusic() {
    const ctx = this.ctx;
    this.nextNote = ctx.currentTime + 0.15;
    this.step = 0;
    const stepDur = 60 / this.bpm / 4;
    const bassNotes = [45, 45, 57, 45, 48, 48, 60, 48, 41, 41, 53, 41, 43, 43, 55, 43]; // A, C, F, G roots
    const arpNotes = [69, 72, 76, 72, 69, 76, 81, 76, 72, 76, 79, 76, 74, 67, 71, 67];
    const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const schedule = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      while (this.nextNote < now + 0.14) {
        const s = this.step % 16;
        const bar = Math.floor(this.step / 16) % 4;
        const t = this.nextNote;
        // Kick.
        if (s === 0 || s === 4 || s === 8 || s === 12) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.frequency.setValueAtTime(130, t);
          o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
          g.gain.setValueAtTime(0.16, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          o.connect(g).connect(this.musicBus);
          o.start(t); o.stop(t + 0.3);
        }
        // Clap / snare.
        if (s === 4 || s === 12) {
          this.musicNoise(t, 0.12, 2000, 0.045, 'highpass');
        }
        // Hats.
        if (s % 2 === 0) {
          this.musicNoise(t, s % 4 === 0 ? 0.05 : 0.032, 9000, 0.02, 'highpass');
        }
        // Bass.
        if (s % 2 === 0) {
          const n = bassNotes[(s + bar * 2) % 16];
          this.musicSynth(t, midi(n - 12), 0.16, 'sawtooth', 0.055, 600);
        }
        // Arp pluck.
        const an = arpNotes[(s + bar * 4) % 16];
        this.musicSynth(t + 0.005, midi(an), 0.10, 'triangle', 0.022, 4200);
        if (s % 8 === 0) {
          this.musicSynth(t, midi(an - 12), 0.5, 'sine', 0.03, 1200);
        }
        this.step++;
        this.nextNote += stepDur;
      }
    };
    schedule();
    this.musicTimer = setInterval(schedule, 40);
  }

  musicSynth(t, freq, dur, type, gain, cutoff) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  musicNoise(t, dur, freq, gain, type) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(t);
    src.stop(t + dur + 0.01);
  }
}
