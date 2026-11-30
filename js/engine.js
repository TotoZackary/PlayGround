// Shared deterministic simulation for Geometry Dash.
// Runs in the browser and in Node (for the level verifier).

export const CEIL_Y = 7.4;
export const PLAYER_W = 0.84;
export const PLAYER_H = 0.84;
export const GRAVITY = 62;
export const JUMP_V = 17.2;
export const PAD_V = 21.6;
export const ORB_V = 16.6;
export const MAX_FALL = 26;
export const SHIP_GRAVITY = 26;
export const SHIP_THRUST = 50; // net upward acceleration while held
export const SHIP_MAX_VY = 10.5;
export const STEP = 1 / 240;
export const START_X = 2.5;

const INSET = 0.09;

export function buildLevel(spec) {
  const solids = [];
  const spikes = [];
  const saws = [];
  const orbs = [];
  const pads = [];
  const portals = [];
  const coins = [];
  const holes = [];

  let cursor = 0;
  for (const chunk of spec.chunks) {
    const w = chunk.w;
    for (const b of chunk.blocks || []) {
      solids.push({
        x: cursor + b[0],
        y: b[1],
        w: b[2],
        h: b[3],
        kind: b[4] || 'block',
      });
    }
    for (const s of chunk.spikes || []) {
      spikes.push({ x: cursor + s[0], y: s[1] || 0 });
    }
    for (const s of chunk.saws || []) {
      saws.push({ x: cursor + s[0], y: s[1], r: s[2] || 0.55, phase: s[3] || 0 });
    }
    for (const o of chunk.orbs || []) {
      orbs.push({ x: cursor + o[0], y: o[1], id: orbs.length });
    }
    for (const p of chunk.pads || []) {
      pads.push({ x: cursor + p[0], y: p[1] || 0, id: pads.length });
    }
    for (const p of chunk.portals || []) {
      portals.push({ x: cursor + p[0], y: p[1], kind: p[2], id: portals.length });
    }
    for (const c of chunk.coins || []) {
      coins.push({ x: cursor + c[0], y: c[1], id: coins.length });
    }
    for (const h of chunk.holes || []) {
      holes.push({ x: cursor + h[0], w: h[1] });
    }
    cursor += w;
  }

  return {
    ...spec,
    length: cursor,
    solids,
    spikes,
    saws,
    orbs,
    pads,
    portals,
    coins,
    holes,
    duration: (cursor - START_X) / spec.speed,
  };
}

export function resetRun(level) {
  return {
    level,
    x: START_X,
    y: 0,
    vy: 0,
    rot: 0,
    mode: 'cube',
    grounded: true,
    wasGrounded: true,
    coyote: 0.08,
    dead: false,
    win: false,
    time: 0,
    coins: new Set(),
    triggeredPortals: new Set(),
    lastOrb: -1,
    lastOrbTime: -1,
    lastPad: -1,
    lastPadTime: -1,
    jumps: 0,
    events: [],
  };
}

export function isOverHole(level, x) {
  for (const h of level.holes) {
    if (x > h.x + 0.12 && x < h.x + h.w - 0.12) return true;
  }
  return false;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function playerBox(run) {
  return {
    x: run.x - PLAYER_W / 2 + INSET,
    y: run.y + INSET * 0.6,
    w: PLAYER_W - INSET * 2,
    h: PLAYER_H - INSET * 1.2,
  };
}

function kill(run, cause = 'crash') {
  if (run.dead || run.win) return;
  run.dead = true;
  run.deathCause = cause;
  run.events.push({ type: 'death', cause, x: run.x, y: run.y });
}

export function stepRun(run, input, dt = STEP) {
  if (run.dead || run.win) return;
  const L = run.level;
  const p = run;
  p.time += dt;

  const prevY = p.y;
  p.x += L.speed * dt;

  // --- vertical motion -------------------------------------------------
  if (p.mode === 'cube') {
    if (p.grounded) p.coyote = 0.075;
    else p.coyote = Math.max(0, p.coyote - dt);

    if (input.jump && (p.grounded || p.coyote > 0)) {
      p.vy = JUMP_V;
      p.grounded = false;
      p.coyote = 0;
      p.jumps += 1;
      p.events.push({ type: 'jump', x: p.x, y: p.y });
    }
    p.vy -= GRAVITY * dt;
    if (p.vy < -MAX_FALL) p.vy = -MAX_FALL;
    p.rot += (p.vy > 0 ? 1 : 1.35) * dt * 5.4;
  } else {
    const accel = (input.jump ? SHIP_THRUST : 0) - SHIP_GRAVITY;
    p.vy += accel * dt;
    if (p.vy > SHIP_MAX_VY) p.vy = SHIP_MAX_VY;
    if (p.vy < -SHIP_MAX_VY) p.vy = -SHIP_MAX_VY;
    p.rot += p.vy * dt * 0.9;
  }

  p.y += p.vy * dt;
  p.grounded = false;

  // --- world boundaries ------------------------------------------------
  if (p.mode === 'cube') {
    if (p.y <= 0 && !isOverHole(L, p.x)) {
      if (p.vy <= 0) {
        if (!p.wasGrounded) p.events.push({ type: 'land', x: p.x, y: 0, speed: -p.vy });
        p.y = 0;
        p.vy = 0;
        p.grounded = true;
      }
    }
    if (p.y + PLAYER_H >= CEIL_Y) {
      kill(run, 'ceiling');
      return;
    }
    if (p.y < -3.2) {
      kill(run, 'fall');
      return;
    }
  } else {
    if (p.y <= 0) {
      kill(run, 'floor');
      return;
    }
    if (p.y + PLAYER_H >= CEIL_Y) {
      kill(run, 'ceiling');
      return;
    }
  }

  // --- solid blocks ----------------------------------------------------
  const box = playerBox(p);
  for (const s of L.solids) {
    if (!rectsOverlap(box.x, box.y, box.w, box.h, s.x, s.y, s.w, s.h)) continue;

    if (p.mode === 'ship') {
      kill(run, 'ship-crash');
      return;
    }

    const top = s.y + s.h;
    if (p.vy <= 0.05 && prevY >= top - 0.12) {
      if (!p.wasGrounded) p.events.push({ type: 'land', x: p.x, y: top, speed: -p.vy });
      p.y = top;
      p.vy = 0;
      p.grounded = true;
      box.y = p.y + INSET * 0.6;
    } else {
      kill(run, 'crash');
      return;
    }
  }

  // --- spikes ----------------------------------------------------------
  for (const s of L.spikes) {
    const hx = s.x + 0.2;
    const hy = s.y + 0.04;
    const hw = 0.6;
    const hh = 0.86;
    if (rectsOverlap(box.x, box.y, box.w, box.h, hx, hy, hw, hh)) {
      kill(run, 'spike');
      return;
    }
  }

  // --- saws ------------------------------------------------------------
  for (const s of L.saws) {
    const cx = Math.max(box.x, Math.min(s.x, box.x + box.w));
    const cy = Math.max(box.y, Math.min(s.y, box.y + box.h));
    const dx = s.x - cx;
    const dy = s.y - cy;
    if (dx * dx + dy * dy < s.r * s.r) {
      kill(run, 'saw');
      return;
    }
  }

  // --- jump pads -------------------------------------------------------
  for (const pad of L.pads) {
    if (Math.abs(p.x - pad.x) > 0.82) continue;
    if (p.y > pad.y + 0.9 || p.y < pad.y - 0.4) continue;
    if (p.lastPad === pad.id && p.time - p.lastPadTime < 0.35) continue;
    if (p.vy > 2) continue;
    p.vy = PAD_V;
    p.grounded = false;
    p.coyote = 0;
    p.lastPad = pad.id;
    p.lastPadTime = p.time;
    p.events.push({ type: 'pad', x: p.x, y: p.y });
  }

  // --- orbs ------------------------------------------------------------
  if (input.jump && !p.grounded) {
    for (const orb of L.orbs) {
      if (p.lastOrb === orb.id && p.time - p.lastOrbTime < 0.3) continue;
      const dx = p.x - orb.x;
      const dy = p.y + PLAYER_H * 0.5 - orb.y;
      if (dx * dx + dy * dy < 1.15 * 1.15) {
        p.vy = ORB_V;
        p.grounded = false;
        p.lastOrb = orb.id;
        p.lastOrbTime = p.time;
        p.events.push({ type: 'orb', x: orb.x, y: orb.y });
        break;
      }
    }
  }

  // --- portals ---------------------------------------------------------
  // Portals are full-height gates, so the runner always passes through them.
  for (const portal of L.portals) {
    if (p.triggeredPortals.has(portal.id)) continue;
    if (Math.abs(p.x - portal.x) > 0.85) continue;

    p.triggeredPortals.add(portal.id);
    if (portal.kind === 'ship') {
      p.mode = 'ship';
      p.y = Math.max(1.0, Math.min(portal.y - PLAYER_H / 2, CEIL_Y - PLAYER_H - 0.6));
      p.vy = 0;
      p.grounded = false;
      p.rot = 0;
    } else if (portal.kind === 'cube') {
      p.mode = 'cube';
      p.vy = Math.min(p.vy, 0);
      p.grounded = false;
      p.rot = 0;
    }
    p.events.push({ type: 'portal', kind: portal.kind, x: portal.x, y: p.y });
  }

  // --- coins -----------------------------------------------------------
  for (const coin of L.coins) {
    if (p.coins.has(coin.id)) continue;
    const dx = p.x - coin.x;
    const dy = p.y + PLAYER_H * 0.5 - coin.y;
    if (dx * dx + dy * dy < 0.9 * 0.9) {
      p.coins.add(coin.id);
      p.events.push({ type: 'coin', x: coin.x, y: coin.y, id: coin.id });
    }
  }

  // --- finish ----------------------------------------------------------
  if (p.x >= L.length - 2.2) {
    p.win = true;
    p.x = L.length - 2.2;
    p.events.push({ type: 'win', x: p.x });
  }

  p.wasGrounded = p.grounded;
}
