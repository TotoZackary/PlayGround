import * as THREE from 'three';
import { Boat, TEAMS } from './boats.js';
import {
  COURSE_LENGTH, courseSamples, nearestCourse, pointAtDistance,
  GATE_FRACTIONS, ISLANDS,
} from './course.js';

const L = COURSE_LENGTH;

export class Race {
  constructor(scene, ocean, playerTeamIndex = 0, { reduced = false } = {}) {
    this.scene = scene;
    this.ocean = ocean;
    this.playerTeamIndex = playerTeamIndex;
    this.reduced = reduced;
    this.boats = [];
    this.started = false;
    this.startTime = 0;
    this.elapsed = 0;
    this.laps = 2;
    this.finished = false;
    this.position = 3;
    this.nextGate = 1;
    this.gateFlash = 0;
    this.draft = 0;
    this.wakeTimers = new Map();
    this.player = null;
    this.collisionInfo = 0;
    this.lastTurbulence = 0;
    this.createBoats();
    this.resetGrid();
  }

  createBoats() {
    for (const b of this.boats) b.dispose(this.scene);
    this.boats = [];
    const order = [this.playerTeamIndex];
    for (let i = 0; i < TEAMS.length; i++) if (i !== this.playerTeamIndex) order.push(i);
    const skills = [1, 0.97, 0.93, 0.9, 0.88, 0.95];
    for (let i = 0; i < 6; i++) {
      const isPlayer = i === 0;
      // Player starts on the back row so the chase camera is never inside the
      // pack, and the opening shot is the whole field ahead.
      const gridIndex = isPlayer ? 5 : i - 1;
      const lane = [-7.5, 7.5, -7.5, 7.5, -7.5, 7.5][gridIndex];
      const boat = new Boat(this.scene, order[i], {
        isPlayer,
        skill: skills[i],
        lane,
      });
      boat.gridIndex = gridIndex;
      boat.startProgress = -26 - Math.floor(gridIndex / 2) * 14 - (gridIndex % 2) * 2;
      boat.startLane = lane;
      if (!isPlayer) {
        boat.aiLane = lane * (0.6 + Math.random() * 0.8);
        boat.aiPhase = Math.random() * 6.28;
      }
      this.boats.push(boat);
    }
    this.player = this.boats[0];
    this.boats.forEach((b) => {
      b.startDelay = b.isPlayer ? 0 : Math.random() * 0.12;
    });
  }

  resetGrid() {
    for (const b of this.boats) {
      const d = b.startProgress;
      const { p, tan, side } = pointAtDistance(d);
      const x = p.x + side.x * b.startLane;
      const z = p.z + side.z * b.startLane;
      const yaw = Math.atan2(tan.x, tan.z);
      b.place(x, z, yaw);
      b.vel.set(tan.x * 0, 0, tan.z * 0);
      b.progress = d;
      b.hintIndex = nearestCourse(x, z, 0, 300).index;
      b.lap = 1;
      b.lapStart = 0;
      b.finished = false;
      b.finishTime = 0;
      b.buildProgress = d;
      b.boost = 100;
      b.pitch = 0;
      b.roll = 0;
      b.vy = 0;
      b.airborne = false;
      b.airTime = 0;
      b.bestLap = Infinity;
      b.hitGates = new Set();
    }
    this.elapsed = 0;
    this.started = false;
    this.finished = false;
    this.position = 3;
    this.startTime = 0;
    this.nextGate = 1;
    if (this.ocean) {
      this.ocean.clearWakeFrame();
      this.ocean.clearWakeMap();
    }
  }

  start() {
    this.started = true;
    this.startTime = performance.now();
    this.launchAt = performance.now();
    for (const b of this.boats) {
      const fwd = b.forward(new THREE.Vector3());
      const kick = 19 + Math.random() * 4;
      b.vel.copy(fwd).multiplyScalar(kick);
      b.progress = b.startProgress;
      b.hintIndex = nearestCourse(b.pos.x, b.pos.z, b.hintIndex, 300).index;
      b.startDelay = 0.05 + Math.random() * 0.15;
    }
    // Player gets a decisive launch so the opening shot is full of spray.
    const f = this.player.forward(new THREE.Vector3());
    this.player.vel.copy(f).multiplyScalar(24);
    this.player.progress = this.player.startProgress;
    this.player.startDelay = 0;
  }

  setPlayerTeam(index) {
    if (index === this.playerTeamIndex) return;
    this.playerTeamIndex = index;
    this.createBoats();
    this.resetGrid();
    if (this.started) {
      // Keep the race clock and go straight back to the grid.
      this.started = false;
    }
  }

  aiInput(boat, dt, time) {
    const progress = boat.progress;
    const speed = boat.speed;
    const aheadDist = progress + 22 + speed * 0.65;
    const ahead = pointAtDistance(aheadDist);
    const laneTarget = boat.aiLane + Math.sin(time * 0.35 + boat.aiPhase) * 5.5;
    const tx = ahead.p.x + ahead.side.x * laneTarget;
    const tz = ahead.p.z + ahead.side.z * laneTarget;
    const dx = tx - boat.pos.x;
    const dz = tz - boat.pos.z;
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - boat.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const steer = THREE.MathUtils.clamp(diff * 2.2, -1, 1);

    // Slow for tight corners by comparing tangent directions.
    const t1 = pointAtDistance(progress + 25).tan;
    const t2 = pointAtDistance(progress + 75).tan;
    const curve = 1 - t1.dot(t2);
    let throttle = 0.98 - Math.min(0.32, curve * 3.4);
    throttle *= 0.86 + boat.skill * 0.16;
    if (Math.abs(diff) > 0.55) throttle *= 0.7;

    let brake = false;
    // Avoid traffic ahead.
    for (const other of this.boats) {
      if (other === boat) continue;
      const ox = other.pos.x - boat.pos.x;
      const oz = other.pos.z - boat.pos.z;
      const d = Math.hypot(ox, oz);
      if (d < 12) {
        const f = boat.forward(new THREE.Vector3());
        const aheadDot = (ox * f.x + oz * f.z) / (d || 1);
        if (aheadDot > 0.6) {
          const sideSign = Math.sign(ox * f.z - oz * f.x) || 1;
          throttle *= 0.7;
          return { steer: steer - sideSign * 0.4, throttle, brake: false, boost: boat.boost > 45 && curve < 0.1 };
        }
      }
    }

    const boost = boat.boost > 34 && curve < 0.045 && Math.random() < 0.02;
    return { steer, throttle, brake, boost };
  }

  update(dt, time, playerInput, cam) {
    const now = performance.now();
    if (this.started && !this.finished) this.elapsed = (now - this.startTime) / 1000;

    // Determine wake turbulence under the player.
    this.draft = 0;
    if (this.started) {
      const p = this.player;
      for (const b of this.boats) {
        if (b === p) continue;
        const dx = p.pos.x - b.pos.x;
        const dz = p.pos.z - b.pos.z;
        if (Math.hypot(dx, dz) > 48) continue;
        const f = b.forward(new THREE.Vector3());
        const r = b.right(new THREE.Vector3());
        const behind = -(dx * f.x + dz * f.z);
        const lateral = Math.abs(dx * r.x + dz * r.z);
        if (behind > 3 && behind < 44 && lateral < 7.5 && b.speed > 10) {
          const s = (1 - behind / 44) * (1 - lateral / 7.5) * Math.min(1, b.speed / 40);
          this.draft = Math.max(this.draft, s);
        }
      }
    }

    for (const boat of this.boats) {
      let input;
      if (boat.isPlayer) {
        if (!this.started) input = { steer: 0, throttle: 0, brake: false, boost: false, steerActive: false };
        else if (this.finished) input = { steer: 0, throttle: 0.25, brake: false, boost: false, steerActive: true };
        else input = playerInput;
        if (!boat.isPlayer) input = this.aiInput(boat, dt, time);
      } else {
        input = this.started ? this.aiInput(boat, dt, time) : { steer: 0, throttle: 0, brake: false, boost: false };
      }

      // Gentle course assist for the player when the controls are idle.
      if (boat.isPlayer && this.started && !this.finished && !input.steerActive && boat.speed > 7) {
        const ahead = pointAtDistance(boat.progress + 26 + boat.speed * 0.55);
        const targetYaw = Math.atan2(ahead.p.x - boat.pos.x, ahead.p.z - boat.pos.z);
        let diff = targetYaw - boat.yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        input = { ...input, steer: THREE.MathUtils.clamp(diff * 1.15, -0.55, 0.55) };
      }

      const turb = boat.isPlayer ? this.draft : 0;
      boat.update(dt, time, input, {
        turbulence: turb,
        wakeDrag: turb * 0.16,
        onLanding: (b, impact, clean) => {
          if (b.isPlayer) {
            if (impact > 2.5) this.lastLanding = { impact, clean, t: time };
            if (cam) cam.shake = Math.min(1.1, cam.shake + impact * 0.075);
          }
          if (this.onLanding) this.onLanding(b, impact, clean);
        },
      });

      // Arc-length progress (monotonic, wraps cleanly at the line).
      const near = nearestCourse(boat.pos.x, boat.pos.z, boat.hintIndex, 120);
      boat.hintIndex = near.index;
      const newArc = courseSamples[near.index].dist;
      const prevArc = ((boat.progress % L) + L) % L;
      let delta = newArc - prevArc;
      if (delta > L / 2) delta -= L;
      if (delta < -L / 2) delta += L;
      // Only accept believable travel; prevents teleporting on collisions.
      if (Math.abs(delta) < 14 || !this.started) boat.progress += delta;
      boat.pathDistance = newArc;

      // Gates, laps, finish.
      if (this.started) {
        for (let gi = 0; gi < GATE_FRACTIONS.length; gi++) {
          const gd = GATE_FRACTIONS[gi] * L;
          const crossed = (prevArc < gd && newArc >= gd) || (gd === 0 && prevArc > L * 0.9 && newArc < L * 0.1);
          if (crossed && boat.isPlayer) {
            if (gi !== 0) {
              boat.boost = Math.min(100, boat.boost + 10);
              this.gateFlash = 1;
              if (this.onCheckpoint) this.onCheckpoint(gi);
            }
          }
        }
        const lapNow = Math.floor(boat.progress / L) + 1;
        if (lapNow > boat.lap) {
          if (boat.isPlayer) {
            const lapTime = this.elapsed - boat.lapStart;
            if (lapTime > 5) boat.bestLap = Math.min(boat.bestLap, lapTime);
            boat.lapStart = this.elapsed;
            if (lapNow <= this.laps) {
              if (this.onLap) this.onLap(lapNow);
            }
          }
          boat.lap = lapNow;
        }
        if (!boat.finished && boat.progress >= L * this.laps) {
          boat.finished = true;
          boat.finishTime = this.elapsed;
          if (this.onBoatFinish) this.onBoatFinish(boat);
          if (boat.isPlayer) {
            this.finished = true;
            this.finishPlace = this.rankOf(boat);
            if (this.onFinish) this.onFinish(this.finishPlace);
          }
        }
      }

      // Wake paint timers.
      if (this.started) {
        const timer = (this.wakeTimers.get(boat) || 0) - dt;
        if (timer <= 0 && this.ocean) {
          this.wakeTimers.set(boat, 0.03);
          const f = boat.forward(new THREE.Vector3());
          const r = boat.right(new THREE.Vector3());
          const sx = boat.pos.x - f.x * 3.4;
          const sz = boat.pos.z - f.z * 3.4;
          const intensity = Math.min(1, boat.speed / 40);
          const alpha = (boat.isPlayer ? 0.42 : 0.30) * (0.35 + intensity * 0.65);
          // Broad churned trail, plus a tight centre streak and two bow waves.
          this.ocean.addWake(sx, sz, boat.yaw, 13 + intensity * 5, 6.4 + intensity * 3.4, alpha);
          this.ocean.addWake(sx + f.x * 1.4, sz + f.z * 1.4, boat.yaw, 9 + intensity * 4, 2.2 + intensity * 1.4, alpha * 0.9);
          for (const s of [-1, 1]) {
            const wx = sx + r.x * s * 1.1 + f.x * 0.6;
            const wz = sz + r.z * s * 1.1 + f.z * 0.6;
            this.ocean.addWake(wx, wz, boat.yaw, 8.5 + intensity * 3.5, 1.5 + intensity * 0.9, alpha * 0.8);
            if (Math.random() < 0.5 * intensity) {
              this.ocean.addSideSprayWake(boat.pos.x - f.x * 1.5, boat.pos.z - f.z * 1.5, boat.yaw, s, 5.5 + Math.random() * 3.5, alpha * 0.55);
            }
          }
        }
      }
    }

    // Boat-to-boat collisions.
    for (let i = 0; i < this.boats.length; i++) {
      for (let j = i + 1; j < this.boats.length; j++) {
        const a = this.boats[i];
        const b = this.boats[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const minD = 6.4;
        if (d < minD && Math.abs(a.pos.y - b.pos.y) < 3.5) {
          const nx = dx / (d || 1);
          const nz = dz / (d || 1);
          const push = (minD - d) * 0.5;
          a.pos.x -= nx * push; a.pos.z -= nz * push;
          b.pos.x += nx * push; b.pos.z += nz * push;
          a.vel.multiplyScalar(0.965);
          b.vel.multiplyScalar(0.965);
          if (a.isPlayer || b.isPlayer) {
            this.collisionInfo = 1;
            if (cam) cam.shake = Math.min(1.2, cam.shake + 0.28);
            if (this.onCollision) this.onCollision();
          }
        }
      }
    }
    if (this.collisionInfo > 0) this.collisionInfo = Math.max(0, this.collisionInfo - dt * 2);

    // Live standings.
    const sorted = [...this.boats].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    this.standings = sorted;
    this.position = sorted.indexOf(this.player) + 1;
    this.leader = sorted[0];

    // Next checkpoint marker.
    if (this.started && !this.finished) {
      const arc = ((this.player.progress % L) + L) % L;
      let next = 0;
      for (let gi = 1; gi < GATE_FRACTIONS.length; gi++) {
        const gd = GATE_FRACTIONS[gi] * L;
        if (gd > arc + 10) { next = gi; break; }
      }
      this.nextGate = next;
    }
    if (this.gateFlash > 0) this.gateFlash = Math.max(0, this.gateFlash - dt * 2);
  }

  rankOf(boat) {
    const sorted = this.standings || [...this.boats].sort((a, b) => b.progress - a.progress);
    return sorted.indexOf(boat) + 1;
  }

  gapToLeader() {
    if (!this.leader) return 0;
    return Math.max(0, (this.leader.progress - this.player.progress));
  }

  dispose() {
    for (const b of this.boats) b.dispose(this.scene);
  }
}
