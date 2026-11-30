// Headless level verifier. Runs a deterministic bot through every level using
// the exact same physics as the browser build. Not part of the game.
import { LEVEL_SPECS } from '../js/levels.js';
import {
  buildLevel, resetRun, stepRun, STEP, PLAYER_H, CEIL_Y, SHIP_MAX_VY,
} from '../js/engine.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function shipTarget(level, p) {
  let best = null;
  let bestDist = Infinity;
  const consider = (x, y, kind, obj) => {
    const d = x - p.x;
    if (d < -1.0 || d > 8.0) return;
    if (d < bestDist) {
      bestDist = d;
      best = { y, kind, obj, d };
    }
  };
  for (const b of level.solids) {
    if (b.x + b.w < p.x - 0.5) continue;
    // Ceiling blocks hang downward: their safe side is below their bottom
    // edge (b.y). Floor blocks are safe above their top edge (b.y + b.h).
    if (b.y > CEIL_Y / 2) consider(b.x, b.y, 'ceilBlock', b);
    else consider(b.x, b.y + b.h, 'floorBlock', b);
  }
  for (const s of level.saws) consider(s.x - s.r, s.y, 'saw', s);
  for (const sp of level.spikes) consider(sp.x, sp.y + 1, 'spike', sp);

  let target = 3.8;
  if (best) {
    if (best.kind === 'floorBlock') target = best.y + 1.2;
    else if (best.kind === 'ceilBlock') target = best.y - 1.2;
    else if (best.kind === 'saw') target = best.y > 3.6 ? best.y - 1.7 : best.y + 1.7;
    else if (best.kind === 'spike') target = best.y + 1.2;
  }
  return clamp(target, 1.2, CEIL_Y - 1.2);
}

function decide(level, p) {
  if (p.mode === 'ship') {
    const target = shipTarget(level, p);
    const cy = p.y + PLAYER_H / 2;
    // Proportional velocity controller: aim velocity toward the target so
    // the ship brakes early instead of overshooting into a block face.
    const err = target - cy;
    const desired = clamp(err * 3.6, -SHIP_MAX_VY * 0.72, SHIP_MAX_VY * 0.72);
    const jump = p.vy < desired;
    return { jump, target };
  }

  // Hold jump while passing through an orb.
  if (!p.grounded) {
    for (const orb of level.orbs) {
      const dx = orb.x - p.x;
      const dy = orb.y - (p.y + PLAYER_H / 2);
      if (dx * dx + dy * dy < 1.35 * 1.35) return { jump: true };
    }
    return { jump: false };
  }

  const px = p.x + 0.42;
  let jump = false;

  for (const s of level.spikes) {
    const d = s.x - px;
    if (d > -0.2 && d <= 0.6) jump = true;
  }
  for (const saw of level.saws) {
    const d = saw.x - saw.r - px;
    if (d > -0.2 && d <= 2.2) jump = true;
  }
  for (const h of level.holes) {
    const d = h.x - px;
    if (d > -0.2 && d <= 1.7) jump = true;
  }
  for (const b of level.solids) {
    if (b.h < 0.2) continue;
    const d = b.x - px;
    const top = b.y + b.h;
    if (top <= p.y + 0.15) continue;
    const triggerDist = top <= 1.2 ? 1.7 : top <= 1.8 ? 2.1 : 2.5;
    if (d > -0.1 && d <= triggerDist) jump = true;
  }

  return { jump };
}

function simulate(level, { trace = false } = {}) {
  const run = resetRun(level);
  let steps = 0;
  const maxSteps = Math.ceil((level.length / level.speed) * 240 * 3);
  let lastLog = 0;
  while (!run.dead && !run.win && steps < maxSteps) {
    const input = decide(level, run);
    stepRun(run, input, STEP);
    steps += 1;
    if (trace && steps - lastLog > 120) {
      lastLog = steps;
      console.log(`  x=${run.x.toFixed(1)} y=${run.y.toFixed(2)} mode=${run.mode} vy=${run.vy.toFixed(1)}`);
    }
  }
  return { run, steps };
}

function describeFailure(level, run) {
  const x = run.x;
  const nearby = [];
  for (const s of level.spikes) {
    if (Math.abs(s.x - x) < 3) nearby.push(`spike@${s.x.toFixed(1)}`);
  }
  for (const b of level.solids) {
    if (Math.abs(b.x - x) < 4) nearby.push(`block@${b.x.toFixed(1)}+${b.w}x${b.h}`);
  }
  for (const h of level.holes) {
    if (Math.abs(h.x - x) < 4) nearby.push(`hole@${h.x.toFixed(1)}+${h.w}`);
  }
  for (const s of level.saws) {
    if (Math.abs(s.x - x) < 4) nearby.push(`saw@${s.x.toFixed(1)}y${s.y}`);
  }
  return nearby.join(', ');
}

let failed = false;
for (const spec of LEVEL_SPECS) {
  const level = buildLevel(spec);
  const { run } = simulate(level);
  const pct = clamp(((run.x - 2.5) / (level.length - 2.2 - 2.5)) * 100, 0, 100);
  const coins = run.coins.size;
  if (run.win) {
    console.log(`PASS ${spec.name.padEnd(14)} ${(level.length / level.speed).toFixed(1)}s  coins ${coins}/${level.coins.length}  length ${level.length}`);
  } else {
    failed = true;
    console.log(`FAIL ${spec.name.padEnd(14)} ${pct.toFixed(1)}% at x=${run.x.toFixed(2)} y=${run.y.toFixed(2)} mode=${run.mode} cause=${run.deathCause || 'timeout'} near: ${describeFailure(level, run)}`);
  }
  if (level.coins.length !== 3) {
    console.log(`  WARN ${spec.name} has ${level.coins.length} coins`);
    failed = true;
  }
}
process.exitCode = failed ? 1 : 0;
