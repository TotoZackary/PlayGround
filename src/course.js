import * as THREE from 'three';

export const COURSE_POINTS = [
  [0, 620], [290, 590], [520, 420], [610, 160], [540, -130],
  [340, -350], [70, -470], [-220, -490], [-460, -370], [-590, -130],
  [-570, 150], [-420, 400], [-210, 570],
];

export const courseCurve = new THREE.CatmullRomCurve3(
  COURSE_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  true,
  'catmullrom',
  0.32
);
export const COURSE_LENGTH = courseCurve.getLength();

const SAMPLES = 1200;
export const courseSamples = [];
{
  const pts = courseCurve.getSpacedPoints(SAMPLES);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < SAMPLES; i++) {
    const p = pts[i];
    const n = pts[(i + 1) % SAMPLES];
    const prev = pts[(i - 1 + SAMPLES) % SAMPLES];
    const tan = new THREE.Vector3().subVectors(n, prev).normalize();
    const side = new THREE.Vector3().crossVectors(tan, up).normalize();
    courseSamples.push({ p: p.clone(), tan, side, dist: (i / SAMPLES) * COURSE_LENGTH });
  }
}

export function pointAtDistance(d) {
  let u = (d / COURSE_LENGTH) % 1;
  if (u < 0) u += 1;
  const p = courseCurve.getPointAt(u);
  const tan = courseCurve.getTangentAt(u).setY(0).normalize();
  const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
  return { p, tan, side, u };
}

export function nearestCourse(x, z, hintIndex = 0, window = 90) {
  let best = -1;
  let bestD = Infinity;
  const N = courseSamples.length;
  for (let k = -window; k <= window; k++) {
    const i = (Math.round(hintIndex) + k + N * 2) % N;
    const s = courseSamples[i];
    const dx = s.p.x - x;
    const dz = s.p.z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

export const GATE_FRACTIONS = [0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

export const ISLANDS = [
  { x: 60, z: 30, r: 230, h: 245, seed: 3, type: 'volcano', collide: 222 },
  { x: 760, z: 300, r: 96, h: 92, seed: 11, type: 'stack', collide: 92 },
  { x: -760, z: 260, r: 112, h: 74, seed: 17, type: 'island', collide: 108 },
  { x: 250, z: 800, r: 128, h: 62, seed: 23, type: 'island', collide: 124 },
  { x: -270, z: -760, r: 100, h: 58, seed: 29, type: 'island', collide: 96 },
  { x: 385, z: 238, r: 44, h: 30, seed: 31, type: 'lighthouse', collide: 40 },
  { x: 520, z: 480, r: 34, h: 18, seed: 37, type: 'rock', collide: 30 },
  { x: -690, z: -420, r: 72, h: 66, seed: 41, type: 'stack', collide: 68 },
  { x: 700, z: -580, r: 82, h: 50, seed: 43, type: 'island', collide: 78 },
  { x: -60, z: 900, r: 58, h: 26, seed: 47, type: 'rock', collide: 54 },
];

export const YACHTS = [
  { x: 330, z: 200, rot: 0.7, scale: 1.0 },
  { x: -120, z: 240, rot: -1.9, scale: 0.8 },
  { x: 430, z: -100, rot: 2.4, scale: 1.2 },
  { x: -250, z: 360, rot: 0.2, scale: 0.7 },
];

export const BUOY_LINES = GATE_FRACTIONS.slice(1, 7).map((f) => f);
