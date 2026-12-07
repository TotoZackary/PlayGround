// Shared wave field for CPU sampling and the water shader.
// Heights are in world units; directions are normalised XZ vectors.

export const WAVES = [
  { dx: 0.944, dz: 0.330, amp: 0.46, freq: 0.052, speed: 1.15 },
  { dx: -0.371, dz: 0.928, amp: 0.30, freq: 0.074, speed: 0.92 },
  { dx: 0.800, dz: -0.600, amp: 0.15, freq: 0.158, speed: 1.85 },
  { dx: 0.105, dz: 0.994, amp: 0.21, freq: 0.029, speed: 0.58 },
  { dx: -0.707, dz: -0.707, amp: 0.09, freq: 0.240, speed: 2.35 }
]

export function waveHeight (x, z, t) {
  let h = 0
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i]
    h += w.amp * Math.sin((w.dx * x + w.dz * z) * w.freq + t * w.speed)
  }
  return h
}

export function waveNormal (x, z, t, out) {
  let dx = 0
  let dz = 0
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i]
    const c = Math.cos((w.dx * x + w.dz * z) * w.freq + t * w.speed) * w.amp * w.freq
    dx += c * w.dx
    dz += c * w.dz
  }
  return out.set(-dx, 1, -dz).normalize()
}

export function shaderWaveUniforms () {
  return WAVES.map((w) => `vec4(${w.dx.toFixed(4)}, ${w.dz.toFixed(4)}, ${w.amp.toFixed(4)}, ${w.freq.toFixed(5)})`).join(',\n        ')
}

export function shaderWaveSpeeds () {
  return WAVES.map((w) => w.speed.toFixed(4)).join(', ')
}
