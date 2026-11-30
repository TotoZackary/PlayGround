// Procedural chiptune soundtrack + sound effects. No audio files required.

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
};

const PROGRESSIONS = {
  minor: [0, 8, 3, 10],
  dorian: [0, 5, 7, 10],
  phrygian: [0, 1, 5, 3],
  major: [0, 7, 5, 9],
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.delay = null;
    this.delaySend = null;
    this.noise = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.playing = false;
    this.timer = null;
    this.level = null;
    this.step = 0;
    this.nextTime = 0;
    this.volume = { music: 0.5, sfx: 0.72 };
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      const ctx = this.ctx;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 24;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      comp.connect(ctx.destination);

      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(comp);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? this.volume.music : 0;
      this.musicBus.connect(this.master);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? this.volume.sfx : 0;
      this.sfxBus.connect(this.master);

      this.delay = ctx.createDelay(1.0);
      this.delay.delayTime.value = 0.27;
      const fb = ctx.createGain();
      fb.gain.value = 0.3;
      const wet = ctx.createGain();
      wet.gain.value = 0.32;
      this.delay.connect(fb);
      fb.connect(this.delay);
      this.delay.connect(wet);
      wet.connect(this.musicBus);
      this.delaySend = ctx.createGain();
      this.delaySend.gain.value = 1;
      this.delaySend.connect(this.delay);

      this.noise = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = last * 0.82 + white * 0.18;
        data[i] = last;
      }

      this.unlocked = true;
      if (this.playing) this._scheduleLoop();
    } catch (err) {
      console.warn('Audio unavailable', err);
    }
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(on ? this.volume.music : 0, this.ctx.currentTime, 0.05);
    }
  }

  setSfx(on) {
    this.sfxOn = on;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(on ? this.volume.sfx : 0, this.ctx.currentTime, 0.05);
    }
  }

  startMusic(level) {
    this.unlock();
    if (!this.ctx) return;
    this.level = level;
    this.step = 0;
    this.playing = true;
    this.nextTime = this.ctx.currentTime + 0.08;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this._scheduleLoop();
  }

  stopMusic() {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  _scheduleLoop() {
    if (this.timer) clearInterval(this.timer);
    const tick = () => {
      if (!this.playing || !this.ctx || !this.level) return;
      const ahead = this.ctx.currentTime + 0.14;
      let guard = 0;
      while (this.nextTime < ahead && guard < 48) {
        this._playStep(this.step, this.nextTime);
        const sixteenth = 60 / this.level.bpm / 4;
        this.nextTime += sixteenth;
        this.step += 1;
        guard += 1;
      }
    };
    tick();
    this.timer = setInterval(tick, 25);
  }

  _osc(type, freq, time, dur, gain, opts = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!Number.isFinite(freq) || !Number.isFinite(time) || !Number.isFinite(dur)) return;
    if (!Number.isFinite(gain) || gain <= 0) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), time + dur);
    if (opts.detune) osc.detune.value = opts.detune;

    let node = osc;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filter;
      f.frequency.setValueAtTime(opts.filterFreq || 1200, time);
      if (opts.filterTo) f.frequency.exponentialRampToValueAtTime(opts.filterTo, time + dur);
      f.Q.value = opts.q || 0.8;
      node.connect(f);
      node = f;
    }

    const attack = opts.attack ?? 0.005;
    const release = opts.release ?? 0.06;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gain, time + attack);
    if (opts.sustain) {
      g.gain.setValueAtTime(gain, time + Math.max(attack, dur - release));
    }
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    node.connect(g);
    g.connect(opts.bus || this.musicBus);
    if (opts.delay) g.connect(this.delaySend);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _noiseHit(time, dur, gain, type, freq, q = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  _playStep(step, time) {
    const level = this.level;
    const bpm = level.bpm;
    const beat = 60 / bpm;
    const sixteenth = beat / 4;
    const bar = Math.floor(step / 16);
    const inBar = step % 16;
    const scale = SCALES[level.music.scale] || SCALES.minor;
    const prog = PROGRESSIONS[level.music.scale] || PROGRESSIONS.minor;
    const chordRoot = level.music.root + prog[bar % prog.length];
    const energy = level.music.energy || 1;

    // drums ------------------------------------------------------------
    if (inBar % 4 === 0) {
      this._kick(time, 0.95);
      if (energy >= 3 && inBar === 8) this._kick(time, 0.55);
    }
    if (inBar === 4 || inBar === 12) this._snare(time);
    if (inBar % 2 === 0) this._hat(time, inBar % 4 === 0 ? 0.055 : 0.032, false);
    if (energy >= 2 && inBar % 2 === 1) this._hat(time, 0.018, true);

    // bass -------------------------------------------------------------
    if (inBar % 2 === 0) {
      const octave = inBar === 6 || inBar === 14 ? 12 : 0;
      const freq = mtof(chordRoot - 12 + octave);
      this._osc('sawtooth', freq, time, sixteenth * 1.7, 0.12, {
        filter: 'lowpass',
        filterFreq: 380 + energy * 90,
        filterTo: 160,
        q: 2.2,
        attack: 0.006,
        release: 0.05,
      });
      this._osc('sine', freq / 2, time, sixteenth * 1.6, 0.1, { attack: 0.004, release: 0.04 });
    }

    // arpeggio ---------------------------------------------------------
    if (inBar % 2 === 0 || (energy >= 2 && inBar % 4 === 3)) {
      const chord = [0, 3, 7, 10];
      // inBar can be odd on the off-beat accents, so floor before indexing.
      const idx = (Math.floor(inBar / 2) + bar) % chord.length;
      const degree = chord[idx];
      const octave = inBar >= 8 ? 24 : 12;
      const note = chordRoot + octave + degree;
      this._osc(energy >= 3 ? 'sawtooth' : 'square', mtof(note), time, sixteenth * 1.25, 0.055, {
        filter: 'lowpass',
        filterFreq: 2600,
        filterTo: 900,
        attack: 0.004,
        release: 0.04,
        delay: true,
      });
    }

    // pad --------------------------------------------------------------
    if (inBar === 0) {
      const notes = [0, 3, 7];
      for (const n of notes) {
        this._osc('sawtooth', mtof(chordRoot + n), time, beat * 4.4, 0.022, {
          filter: 'lowpass',
          filterFreq: 900,
          filterTo: 500,
          attack: 0.25,
          release: 0.5,
          detune: 4,
        });
      }
    }
  }

  _kick(time, amp) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    g.gain.setValueAtTime(amp * 0.8, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  _snare(time) {
    if (!this.noise) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1900;
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    src.start(time);
    src.stop(time + 0.18);
    this._osc('triangle', 190, time, 0.09, 0.07, { to: 120, release: 0.04 });
  }

  _hat(time, gain, open) {
    if (!this.noise) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 1.6;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + (open ? 0.11 : 0.04));
    src.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    src.start(time);
    src.stop(time + 0.14);
  }

  // ------------------------------------------------------------------ sfx
  sfx(name) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime + 0.001;
    switch (name) {
      case 'jump':
        this._osc('triangle', 420, t, 0.1, 0.11, { to: 780, bus: this.sfxBus, release: 0.05 });
        break;
      case 'land':
        this._osc('sine', 150, t, 0.08, 0.07, { to: 80, bus: this.sfxBus, release: 0.03 });
        break;
      case 'orb':
        this._osc('sine', 620, t, 0.16, 0.12, { to: 1250, bus: this.sfxBus, release: 0.08 });
        this._osc('triangle', 930, t + 0.03, 0.14, 0.06, { to: 1600, bus: this.sfxBus });
        break;
      case 'pad':
        this._osc('triangle', 260, t, 0.28, 0.13, { to: 980, bus: this.sfxBus, release: 0.12 });
        break;
      case 'coin':
        this._osc('sine', 1046, t, 0.09, 0.1, { bus: this.sfxBus });
        this._osc('sine', 1568, t + 0.07, 0.16, 0.1, { bus: this.sfxBus, release: 0.1 });
        break;
      case 'portal':
        this._osc('sawtooth', 180, t, 0.35, 0.09, {
          to: 900, filter: 'lowpass', filterFreq: 500, filterTo: 3000, bus: this.sfxBus, release: 0.2,
        });
        this._noiseHit(t, 0.3, 0.06, 'bandpass', 1400, 1.4);
        break;
      case 'death': {
        this._osc('sawtooth', 260, t, 0.45, 0.15, { to: 42, bus: this.sfxBus, release: 0.25 });
        this._noiseHit(t, 0.4, 0.22, 'lowpass', 1600, 0.8);
        this._osc('square', 130, t + 0.02, 0.3, 0.06, { to: 50, bus: this.sfxBus });
        break;
      }
      case 'win': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((f, i) => {
          this._osc('triangle', f, t + i * 0.085, 0.3, 0.1, { bus: this.sfxBus, release: 0.2 });
        });
        break;
      }
      case 'ui':
        this._osc('triangle', 720, t, 0.07, 0.06, { to: 980, bus: this.sfxBus, release: 0.03 });
        break;
      default:
        break;
    }
  }
}
