// All audio is synthesised at runtime with the Web Audio API.
export class GameAudio {
  constructor () {
    this.ctx = null
    this.ready = false
    this.muted = false
    this.engineNodes = null
    this.boostGain = null
    this.waterGain = null
    this.noiseBuffer = null
  }

  init () {
    if (this.ready) {
      if (this.ctx.state === 'suspended') this.ctx.resume()
      return
    }
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    this.ctx = ctx

    const master = ctx.createGain()
    master.gain.value = 0.9
    this.master = master
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.knee.value = 18
    comp.ratio.value = 3
    comp.attack.value = 0.004
    comp.release.value = 0.22
    master.connect(comp)
    comp.connect(ctx.destination)

    this.noiseBuffer = this.makeNoise(2.5)

    /* --- ocean ambience --- */
    const ambience = this.loopNoise()
    const ambFilter = ctx.createBiquadFilter()
    ambFilter.type = 'lowpass'
    ambFilter.frequency.value = 620
    const ambGain = ctx.createGain()
    ambGain.gain.value = 0.11
    ambience.connect(ambFilter).connect(ambGain).connect(master)
    ambience.start()
    // slow swell
    const swell = ctx.createOscillator()
    swell.frequency.value = 0.11
    const swellGain = ctx.createGain()
    swellGain.gain.value = 0.035
    swell.connect(swellGain).connect(ambGain.gain)
    swell.start()

    /* --- engine hum --- */
    const engineGain = ctx.createGain()
    engineGain.gain.value = 0.0
    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 420
    lowpass.Q.value = 2.4
    engineGain.connect(lowpass).connect(master)

    const oscA = ctx.createOscillator()
    oscA.type = 'sawtooth'
    oscA.frequency.value = 46
    const oscB = ctx.createOscillator()
    oscB.type = 'triangle'
    oscB.frequency.value = 92
    const oscC = ctx.createOscillator()
    oscC.type = 'square'
    oscC.frequency.value = 23
    const gainA = ctx.createGain(); gainA.gain.value = 0.5
    const gainB = ctx.createGain(); gainB.gain.value = 0.22
    const gainC = ctx.createGain(); gainC.gain.value = 0.35
    oscA.connect(gainA).connect(engineGain)
    oscB.connect(gainB).connect(engineGain)
    oscC.connect(gainC).connect(engineGain)

    // pulsating exhaust
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 16
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0.035
    lfo.connect(lfoGain).connect(engineGain.gain)

    oscA.start(); oscB.start(); oscC.start(); lfo.start()

    const engineFilter = lowpass
    this.engineNodes = { oscA, oscB, oscC, engineGain, lfo, filter: engineFilter }

    /* --- hull water rush --- */
    const rush = this.loopNoise()
    const rushFilter = ctx.createBiquadFilter()
    rushFilter.type = 'bandpass'
    rushFilter.frequency.value = 1500
    rushFilter.Q.value = 0.55
    const rushGain = ctx.createGain()
    rushGain.gain.value = 0.0
    rush.connect(rushFilter).connect(rushGain).connect(master)
    rush.start()
    this.waterGain = rushGain
    this.rushFilter = rushFilter

    /* --- nitro whoosh --- */
    const boost = this.loopNoise()
    const boostFilter = ctx.createBiquadFilter()
    boostFilter.type = 'bandpass'
    boostFilter.frequency.value = 780
    boostFilter.Q.value = 0.9
    const boostGain = ctx.createGain()
    boostGain.gain.value = 0
    boost.connect(boostFilter).connect(boostGain).connect(master)
    boost.start()
    this.boostGain = boostGain
    this.boostFilter = boostFilter

    this.ready = true
  }

  makeNoise (seconds = 2) {
    const ctx = this.ctx
    const length = Math.floor(ctx.sampleRate * seconds)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      last = last * 0.72 + white * 0.28
      data[i] = last
    }
    return buffer
  }

  loopNoise () {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    src.loop = true
    return src
  }

  setMuted (muted) {
    this.muted = muted
    if (!this.ctx) return
    this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.08)
  }

  update (speed, throttle, boosting, airborne) {
    if (!this.ready) return
    const t = this.ctx.currentTime
    const { oscA, oscB, oscC, engineGain, filter } = this.engineNodes
    const rpm = 0.35 + Math.min(1, speed / 34) * 0.7 + throttle * 0.18 + (boosting ? 0.22 : 0)
    oscA.frequency.setTargetAtTime(38 + rpm * 77 + (boosting ? 14 : 0), t, 0.09)
    oscB.frequency.setTargetAtTime(76 + rpm * 154, t, 0.09)
    oscC.frequency.setTargetAtTime(19 + rpm * 34, t, 0.1)
    const eg = airborne ? 0.03 : 0.05 + throttle * 0.05 + Math.min(0.07, speed * 0.0016)
    engineGain.gain.setTargetAtTime(eg, t, 0.12)
    filter.frequency.setTargetAtTime(260 + rpm * 700 + (boosting ? 260 : 0), t, 0.13)
    this.waterGain.gain.setTargetAtTime(airborne ? 0 : Math.min(0.15, speed * 0.0031), t, 0.15)
    this.rushFilter.frequency.setTargetAtTime(1000 + speed * 42, t, 0.16)
    this.boostGain.gain.setTargetAtTime(boosting ? 0.13 : 0, t, 0.09)
    this.boostFilter.frequency.setTargetAtTime(boosting ? 1150 : 600, t, 0.12)
  }

  tone (freq, dur = 0.18, type = 'sine', vol = 0.2, delay = 0) {
    if (!this.ready) return
    const ctx = this.ctx
    const t0 = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(gain).connect(this.master)
    osc.start(t0)
    osc.stop(t0 + dur + 0.05)
  }

  noiseBurst (duration = 0.28, volume = 0.16, freq = 1200, q = 0.8, delay = 0) {
    if (!this.ready) return
    const ctx = this.ctx
    const t = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(freq, t)
    filter.frequency.exponentialRampToValueAtTime(Math.max(140, freq * 0.35), t + duration)
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    src.connect(filter).connect(gain).connect(this.master)
    src.start(t)
    src.stop(t + duration + 0.08)
  }

  countdownTick (high = false) {
    this.tone(high ? 880 : 540, high ? 0.5 : 0.14, 'triangle', 0.22)
    if (high) this.tone(1320, 0.6, 'sine', 0.1, 0.03)
  }

  checkpoint () {
    const notes = [659.25, 783.99, 987.77, 1318.5]
    notes.forEach((n, i) => this.tone(n, 0.36, 'triangle', 0.16, i * 0.075))
    this.tone(3951, 0.2, 'sine', 0.035, 0.2)
    this.noiseBurst(0.3, 0.05, 2400, 2)
  }

  lap () {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((n, i) => this.tone(n, 0.5, 'sine', 0.17, i * 0.085))
    this.noiseBurst(0.7, 0.06, 1800, 1.2)
  }

  pickup () {
    this.tone(880, 0.1, 'square', 0.07)
    this.tone(1320, 0.15, 'sine', 0.11, 0.045)
  }

  splash (strength = 1) {
    this.noiseBurst(0.36 + strength * 0.18, 0.1 + strength * 0.07, 900 + Math.random() * 700, 0.7)
  }

  boostStart () {
    this.noiseBurst(0.55, 0.16, 2200, 0.7)
    this.tone(130, 0.48, 'sawtooth', 0.07)
    this.tone(260, 0.36, 'triangle', 0.05, 0.03)
  }

  finish (won) {
    if (won) {
      const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1567.98]
      seq.forEach((n, i) => this.tone(n, 0.42, 'triangle', 0.16, i * 0.12))
    } else {
      const seq = [440, 392, 349.23, 293.66]
      seq.forEach((n, i) => this.tone(n, 0.5, 'triangle', 0.12, i * 0.16))
    }
  }

  crash () {
    this.noiseBurst(0.4, 0.18, 420, 0.5)
    this.tone(82, 0.25, 'sawtooth', 0.09)
  }

  dispose () {
    if (this.ctx) this.ctx.close()
  }
}
