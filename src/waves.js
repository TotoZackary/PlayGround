import * as THREE from 'three';

// Shared analytic ocean waves — CPU buoyancy and GPU vertices use the same spectrum.
export const WAVE_COUNT = 6;

const raw = [
  { dir: [ 1.00,  0.12], amp: 1.55, len: 122, phase: 0.0, q: 0.62 },
  { dir: [ 0.76,  0.65], amp: 1.12, len:  83, phase: 1.7, q: 0.56 },
  { dir: [ 0.48, -0.88], amp: 0.70, len:  51, phase: 4.1, q: 0.50 },
  { dir: [-0.18,  0.98], amp: 0.44, len:  33, phase: 2.2, q: 0.44 },
  { dir: [ 0.94, -0.34], amp: 0.24, len:  19, phase: 5.3, q: 0.38 },
  { dir: [-0.68,  0.73], amp: 0.13, len:  12, phase: 0.6, q: 0.30 },
];

export const WAVES = raw.map((w) => {
  const L = Math.hypot(w.dir[0], w.dir[1]);
  const k = (Math.PI * 2) / w.len;
  return {
    dx: w.dir[0] / L,
    dz: w.dir[1] / L,
    amp: w.amp,
    k,
    omega: Math.sqrt(9.81 * k) * 0.92,
    phase: w.phase,
    q: w.q,
  };
});

export function waveHeight(x, z, t) {
  let y = 0;
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i];
    y += w.amp * Math.sin(w.k * (w.dx * x + w.dz * z) - w.omega * t + w.phase);
  }
  return y;
}

// Adds the displacement of the two dominant waves horizontally so floating
// bodies drift with the surface instead of just bobbing vertically.
export function waveSurface(x, z, t, out) {
  let y = 0, ox = 0, oz = 0;
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i];
    const ph = w.k * (w.dx * x + w.dz * z) - w.omega * t + w.phase;
    y += w.amp * Math.sin(ph);
    ox += w.q * w.amp * w.dx * Math.cos(ph);
    oz += w.q * w.amp * w.dz * Math.cos(ph);
  }
  if (out) {
    out.x = ox;
    out.y = y;
    out.z = oz;
    return out;
  }
  return { x: ox, y, z: oz };
}

export function waveNormal(x, z, t, out) {
  const e = 1.2;
  const hL = waveHeight(x - e, z, t);
  const hR = waveHeight(x + e, z, t);
  const hD = waveHeight(x, z - e, t);
  const hU = waveHeight(x, z + e, t);
  const nx = (hL - hR) / (2 * e);
  const nz = (hD - hU) / (2 * e);
  if (out) {
    out.set(nx, 1, nz).normalize();
    return out;
  }
  return { x: nx, y: 1, z: nz };
}

export function waveUniforms() {
  return {
    uWaveDir: { value: WAVES.map((w) => new THREE.Vector2(w.dx, w.dz)) },
    uWaveAmp: { value: WAVES.map((w) => w.amp) },
    uWaveK: { value: WAVES.map((w) => w.k) },
    uWaveOmega: { value: WAVES.map((w) => w.omega) },
    uWavePhase: { value: WAVES.map((w) => w.phase) },
    uWaveQ: { value: WAVES.map((w) => w.q) },
  };
}

export const gerstnerGLSL = /* glsl */ `
  #define NWAVES 6
  uniform vec2 uWaveDir[NWAVES];
  uniform float uWaveAmp[NWAVES];
  uniform float uWaveK[NWAVES];
  uniform float uWaveOmega[NWAVES];
  uniform float uWavePhase[NWAVES];
  uniform float uWaveQ[NWAVES];

  vec3 gerstner(vec2 p, float t) {
    vec3 d = vec3(0.0);
    for (int i = 0; i < NWAVES; i++) {
      float ph = uWaveK[i] * dot(uWaveDir[i], p) - uWaveOmega[i] * t + uWavePhase[i];
      float a = uWaveAmp[i];
      d.x += uWaveQ[i] * a * uWaveDir[i].x * cos(ph);
      d.z += uWaveQ[i] * a * uWaveDir[i].y * cos(ph);
      d.y += a * sin(ph);
    }
    return d;
  }

  // Analytic-ish normal from two height taps (stable, cheap).
  vec3 gerstnerNormal(vec2 p, float t) {
    vec3 d = gerstner(p, t);
    return normalize(vec3(-d.x * 0.24, 1.0, -d.z * 0.24));
  }
`;
