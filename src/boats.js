import * as THREE from 'three';
import { makeDecalTexture, makeGlowTexture } from './util.js';
import { waveHeight, waveNormal } from './waves.js';
import { ISLANDS } from './course.js';

export const TEAMS = [
  { name: 'APEX', number: '07', color: 0xff6b1a, accent: 0xffe2c0, trim: 0x1a1512, hull: 0xf3ede0 },
  { name: 'VORTEX', number: '12', color: 0x18d6ff, accent: 0xe6ffff, trim: 0x0b2026, hull: 0xe9f4f2 },
  { name: 'RIPTIDE', number: '44', color: 0xff2e63, accent: 0xffd6df, trim: 0x201014, hull: 0xefe7e3 },
  { name: 'MERIDIAN', number: '21', color: 0xb4ff5f, accent: 0xf4ffdc, trim: 0x101d12, hull: 0xeef1e4 },
  { name: 'HALCYON', number: '88', color: 0x9d7bff, accent: 0xeee4ff, trim: 0x151024, hull: 0xe9e7f2 },
  { name: 'SOLSTICE', number: '33', color: 0xffc94a, accent: 0xfff3d0, trim: 0x201a10, hull: 0xf2ead6 },
];

const glowTex = makeGlowTexture();

export function createBoatVisual(teamIndex) {
  const team = TEAMS[teamIndex % TEAMS.length];
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';

  const paint = new THREE.MeshPhysicalMaterial({
    color: team.hull, roughness: 0.3, metalness: 0.22,
    clearcoat: 0.9, clearcoatRoughness: 0.1, envMapIntensity: 1.3,
  });
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: team.color, roughness: 0.27, metalness: 0.3,
    clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.5,
  });
  const engineMat = new THREE.MeshPhysicalMaterial({
    color: team.color, roughness: 0.24, metalness: 0.4,
    clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: team.accent, roughness: 0.28, metalness: 0.35, clearcoat: 0.8, envMapIntensity: 1.2,
  });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: 0.32, metalness: 0.55, envMapIntensity: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: team.trim, roughness: 0.42, metalness: 0.45 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x8fc4cc, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28,
    envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false,
  });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd8d8, roughness: 0.14, metalness: 1.0, envMapIntensity: 1.8 });
  const emissive = new THREE.MeshBasicMaterial({ color: team.color, toneMapped: false });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffb347, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });

  const propellers = [];
  const flames = [];

  // Twin wave-piercing hulls.
  const hullGeo = new THREE.CapsuleGeometry(0.66, 5.0, 6, 18);
  hullGeo.rotateX(Math.PI / 2);
  for (const s of [-1, 1]) {
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.set(s * 0.86, 0.06, 0);
    hull.scale.set(1, 0.78, 1.02);
    group.add(hull);
    // Coloured topside stripe.
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 4.2), paint);
    stripe.position.set(s * 0.86, 0.48, 0.1);
    group.add(stripe);
    // Bow blade.
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.1, 4), paint);
    bow.rotation.x = Math.PI / 2;
    bow.scale.set(1.4, 1, 0.9);
    bow.position.set(s * 0.86, 0.1, 3.3);
    group.add(bow);
    // Chined running surface.
    const keel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 5.4), carbon);
    keel.position.set(s * 0.86, -0.37, -0.1);
    group.add(keel);
  }

  // Bridge deck and tunnel.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.2, 5.0), carbon);
  deck.position.set(0, 0.55, -0.1);
  group.add(deck);
  const deckLip = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.07, 5.02), hullMat);
  deckLip.position.set(0, 0.66, -0.1);
  group.add(deckLip);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.045, 4.35), paint);
  spine.position.set(0, 0.705, -0.18);
  group.add(spine);
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 4.2), carbon);
  tunnel.position.set(0, 0.32, 0.1);
  group.add(tunnel);

  // Cockpit, seat, driver.
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.9), carbon);
  tub.position.set(0, 0.82, -0.45);
  group.add(tub);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.55, 0.72), dark);
  seat.position.set(0, 1.02, -1.05);
  group.add(seat);
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.2), accentMat);
  headrest.position.set(0, 1.3, -1.36);
  group.add(headrest);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.34, 4, 8), dark);
  torso.position.set(0, 1.18, -0.86);
  group.add(torso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), accentMat);
  helmet.position.set(0, 1.58, -0.84);
  group.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.232, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.44), carbon);
  visor.position.set(0, 1.59, -0.8);
  visor.rotation.x = 0.95;
  group.add(visor);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.3), carbon);
  dash.position.set(0, 1.03, 0.34);
  group.add(dash);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 5, 16), chrome);
  wheel.rotation.x = 1.35;
  wheel.position.set(0, 1.06, 0.02);
  group.add(wheel);

  const screenGeo = new THREE.SphereGeometry(0.98, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const windscreen = new THREE.Mesh(screenGeo, glass);
  windscreen.scale.set(0.92, 0.55, 1.05);
  windscreen.position.set(0, 1.18, 0.12);
  group.add(windscreen);
  const screenFrame = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 4, 22, Math.PI), carbon);
  screenFrame.rotation.x = -Math.PI / 2;
  screenFrame.scale.set(1, 1.12, 1);
  screenFrame.position.set(0, 1.18, 0.12);
  group.add(screenFrame);

  // Air intake & rear aero.
  const intake = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.4, 0.8), carbon);
  intake.position.set(0, 0.98, -1.7);
  group.add(intake);
  const intakeLip = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.07, 0.16), accentMat);
  intakeLip.position.set(0, 1.19, -1.35);
  group.add(intakeLip);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 0.62), paint);
  wing.position.set(0, 1.24, -2.5);
  wing.rotation.x = -0.12;
  group.add(wing);
  for (const s of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.7), carbon);
    plate.position.set(s * 1.33, 1.22, -2.5);
    group.add(plate);
  }
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.9), carbon);
  scoop.position.set(0, 0.86, -2.0);
  group.add(scoop);

  // Twin outboard powerheads.
  for (const s of [-1, 1]) {
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.58, 1.15), dark);
    cowl.position.set(s * 0.8, 0.78, -2.92);
    cowl.scale.set(1, 1, 1);
    group.add(cowl);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), paint);
    cap.scale.set(0.92, 0.62, 1.55);
    cap.position.set(s * 0.8, 1.02, -2.92);
    group.add(cap);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 1.18), accentMat);
    stripe.position.set(s * 0.8, 0.9, -2.92);
    group.add(stripe);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.8, 8), chrome);
    shaft.position.set(s * 0.8, 0.5, -3.5);
    shaft.rotation.x = Math.PI / 2;
    group.add(shaft);
    const prop = new THREE.Group();
    prop.position.set(s * 0.8, 0.46, -3.78);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.05), chrome);
      blade.position.y = 0.22;
      blade.rotation.z = (b / 3) * Math.PI * 2;
      blade.scale.set(1, 1, 1.4);
      prop.add(blade);
    }
    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 8), chrome);
    hub.rotation.x = -Math.PI / 2;
    hub.position.z = -0.08;
    prop.add(hub);
    group.add(prop);
    propellers.push(prop);

    // Exhaust pipe and boost flame.
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.45, 8), chrome);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(s * 0.56, 0.92, -3.58);
    group.add(pipe);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.0, 8, 1, true), flameMat.clone());
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(s * 0.56, 0.92, -4.1);
    flame.visible = false;
    group.add(flame);
    flames.push(flame);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xff9a45, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    glow.position.set(s * 0.56, 0.92, -4.15);
    glow.scale.setScalar(1.4);
    group.add(glow);
    flames.push(glow);
  }

  // Running lights + underglow.
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff3322, toneMapped: false }));
  navR.position.set(-0.68, 0.7, 3.0);
  group.add(navR);
  const navG = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0x33ff88, toneMapped: false }));
  navG.position.set(0.68, 0.7, 3.0);
  group.add(navG);
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 4.2), emissive);
    strip.position.set(s * 1.32, 0.18, 0.1);
    group.add(strip);
  }

  // Race number decals.
  const numTex = makeDecalTexture(team.number, '#' + team.color.toString(16).padStart(6, '0'), team.name);
  const decalMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true, depthWrite: false, toneMapped: true });
  const bowDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), decalMat);
  bowDecal.rotation.x = -Math.PI / 2;
  bowDecal.position.set(0, 0.695, 1.45);
  group.add(bowDecal);
  const wingDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), decalMat);
  wingDecal.rotation.x = -Math.PI / 2;
  wingDecal.rotation.z = Math.PI;
  wingDecal.position.set(0, 1.29, -2.51);
  group.add(wingDecal);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), decalMat);
    side.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    side.position.set(s * 1.55, 0.16, 0.2);
    group.add(side);
  }

  group.traverse((o) => {
    if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
  });

  return { group, propellers, flames, team, materials: { paint, hullMat, accentMat, engineMat, carbon, glass } };
}

export class Boat {
  constructor(scene, teamIndex, { isPlayer = false, skill = 0.9, lane = 0 } = {}) {
    this.isPlayer = isPlayer;
    this.teamIndex = teamIndex;
    this.skill = skill;
    this.lane = lane;
    this.visual = createBoatVisual(teamIndex);
    this.group = this.visual.group;
    scene.add(this.group);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.speed = 0;
    this.airborne = false;
    this.airTime = 0;
    this.pitch = 0;
    this.roll = 0;
    this.progress = 0;
    this.lap = 1;
    this.finished = false;
    this.finishTime = 0;
    this.bestLap = Infinity;
    this.lapStart = 0;
    this.boost = 100;
    this.boosting = false;
    this.lastLanding = -10;
    this.hintIndex = 0;
    this.waterY = 0;
    this.surfacePrev = 0;
    this.airBoosted = false;
    this.steerVisual = 0;
    this.message = null;
    this.name = this.visual.team.name;
    this.number = this.visual.team.number;
    this.color = this.visual.team.color;
    this.hull = this.visual.team.hull;
    this.startDelay = 0;
    this.time = 0;
    this.slip = 0;
    this.throttleInput = 0;
    this.steerInput = 0;
    this.sprayCooldown = 0;
  }

  place(x, z, yaw) {
    this.pos.set(x, waveHeight(x, z, 0) + 0.35, z);
    this.yaw = yaw;
    const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, yaw, 0);
    this.surfacePrev = waveHeight(x, z, 0);
  }

  forward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  right(out = new THREE.Vector3()) {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  onLanding(impact, clean) {
    this.lastLanding = impact;
  }

  update(dt, time, input, ctx) {
    this.time = time;
    const throttle = input.throttle;
    const steer = input.steer;
    const brake = input.brake;
    this.throttleInput = throttle;
    this.steerInput = steer;

    const fwd = this.forward(_v1);
    const rgt = this.right(_v2);
    let vf = this.vel.dot(fwd);
    let vs = this.vel.dot(rgt);

    if (this.startDelay > 0) {
      this.startDelay -= dt;
      vf *= Math.exp(-1.4 * dt);
    }

    // Boost.
    const wantBoost = input.boost && this.boost > 0.5 && !this.airborne;
    this.boosting = wantBoost;
    if (wantBoost) this.boost = Math.max(0, this.boost - dt * 17.5);
    else this.boost = Math.min(100, this.boost + dt * (this.airborne ? 1.4 : 2.6));

    const maxSpeed = this.boosting ? 76 : 61;
    const airPenalty = this.airborne ? 0.25 : 1;
    const throttlePow = (this.boosting ? 36 : 22) * (0.55 + 0.45 * this.skill);
    if (vf < maxSpeed) {
      const limiter = 1 - Math.max(0, vf) / maxSpeed * 0.72;
      vf += throttle * throttlePow * limiter * airPenalty * dt;
    }
    // Wave slope gravity assist.
    const hAhead = waveHeight(this.pos.x + fwd.x * 5, this.pos.z + fwd.z * 5, time);
    const hBehind = waveHeight(this.pos.x - fwd.x * 5, this.pos.z - fwd.z * 5, time);
    const slope = (hAhead - hBehind) / 10;
    if (!this.airborne) vf += -slope * 9.2 * Math.min(1, Math.abs(vf) / 25) * dt;
    // Drag, brake, wake drag.
    vf -= vf * (0.10 + Math.abs(vf) * 0.0055) * dt;
    if (brake) vf -= vf * 1.55 * dt;
    if (ctx && ctx.wakeDrag) vf -= vf * ctx.wakeDrag * dt;

    // Steering (hydro-brake tightens the turn and breaks grip).
    const spdF = Math.min(1, Math.abs(vf) / 11);
    const agility = (1.05 + Math.min(0.62, Math.abs(vf) * 0.009)) * (this.isPlayer ? 1 : 0.92);
    const boostSteer = this.boosting ? 0.78 : 1;
    const brakeSteer = brake ? 1.55 : 1;
    const yawRate = steer * agility * spdF * boostSteer * brakeSteer;
    this.yaw += yawRate * dt;
    this.steerVisual += (steer - this.steerVisual) * Math.min(1, dt * 7);
    this.slip = Math.abs(vs);

    // Recompute the local axes after yaw.
    fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    rgt.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const grip = brake ? 2.1 : (this.boosting ? 5.2 : 8.4);
    vs *= Math.exp(-grip * dt);
    if (this.airborne) vs *= Math.exp(-0.4 * dt);

    this.vel.copy(fwd).multiplyScalar(vf).addScaledVector(rgt, vs);
    this.speed = Math.abs(vf);

    // Horizontal position, collision against islands.
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.collideIslands();

    // Vertical buoyancy / flight.
    const surface = waveHeight(this.pos.x, this.pos.z, time);
    const dSurf = surface - this.surfacePrev;
    const surfVel = dSurf / Math.max(dt, 0.0001);
    this.surfacePrev = surface;
    this.waterY = surface;
    const ride = 0.26 + Math.min(0.24, this.speed * 0.0032) + (this.boosting ? 0.1 : 0);

    if (!this.airborne) {
      const target = surface + ride;
      const spring = 62;
      this.vy += (target - this.pos.y) * spring * dt;
      this.vy *= Math.exp(-7.5 * dt);
      this.pos.y += this.vy * dt;
      // Launch off rising swells / crests.
      if (surfVel > 2.2 && this.speed > 18) this.vy += (surfVel - 2.0) * 0.16;
      if (this.pos.y - surface > ride + 1.55) {
        this.airborne = true;
        this.airTime = 0;
        if (this.vy < 1.5) this.vy = 1.5;
        this.airBoosted = false;
      }
    } else {
      this.airTime += dt;
      this.vy -= 12.5 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= surface + ride * 0.55) {
        const impact = Math.max(0, -this.vy);
        this.pos.y = surface + ride * 0.55;
        // Clean landings: downslope ahead, nose level with water.
        const slopeAhead = (waveHeight(this.pos.x + fwd.x * 7, this.pos.z + fwd.z * 7, time) - surface) / 7;
        const pitchMatch = 1 - Math.min(1, Math.abs(this.pitch + slopeAhead * 1.2) / 0.5);
        const clean = impact > 2.0 && this.airTime > 0.28 && pitchMatch > 0.45;
        if (clean && !this.airBoosted) {
          this.vel.multiplyScalar(1.07 + Math.min(0.05, impact * 0.004));
          this.boost = Math.min(100, this.boost + 9);
          this.airBoosted = true;
          this.message = { type: 'landing', value: impact };
        } else if (impact > 3) {
          this.vel.multiplyScalar(0.965);
          this.message = { type: 'impact', value: impact };
        }
        this.vy = Math.max(this.vy, -1.2);
        this.airborne = false;
        this.vy = impact * 0.05;
        if (ctx && ctx.onLanding) ctx.onLanding(this, impact, clean);
      }
    }

    // Float height if start delay.
    if (this.pos.y < surface - 1.5) this.pos.y = surface - 1.5;

    // Visual attitude from sampled water plane + flight state.
    const hFL = waveHeight(this.pos.x + fwd.x * 2.4 - rgt.x * 1.1, this.pos.z + fwd.z * 2.4 - rgt.z * 1.1, time);
    const hFR = waveHeight(this.pos.x + fwd.x * 2.4 + rgt.x * 1.1, this.pos.z + fwd.z * 2.4 + rgt.z * 1.1, time);
    const hBL = waveHeight(this.pos.x - fwd.x * 2.4 - rgt.x * 1.1, this.pos.z - fwd.z * 2.4 - rgt.z * 1.1, time);
    const hBR = waveHeight(this.pos.x - fwd.x * 2.4 + rgt.x * 1.1, this.pos.z - fwd.z * 2.4 + rgt.z * 1.1, time);
    const hF = (hFL + hFR) * 0.5;
    const hB = (hBL + hBR) * 0.5;
    const hL = (hFL + hBL) * 0.5;
    const hR = (hFR + hBR) * 0.5;

    let tp, tr;
    if (!this.airborne) {
      const targetPitch = -Math.atan2(hF - hB, 4.8) * 0.9 - this.vy * 0.018;
      const targetRoll = Math.atan2(hR - hL, 2.2) * 0.85 - this.steerVisual * (0.20 + Math.min(0.16, this.speed * 0.0025));
      tp = targetPitch;
      tr = targetRoll;
    } else {
      tp = this.pitch + (-this.vy * 0.004 - 1.2 * dt) * 0.5;
      tr = this.roll * 0.998;
    }
    this.pitch += (tp - this.pitch) * Math.min(1, dt * (this.airborne ? 2.2 : 8.5));
    this.roll += (tr - this.roll) * Math.min(1, dt * (this.airborne ? 1.6 : 6.5));
    if (this.airborne) {
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.5, 0.5);
    }

    // Wake turbulence shimmer.
    if (ctx && ctx.turbulence) {
      this.roll += Math.sin(time * 18.2 + this.teamIndex) * ctx.turbulence * 0.045;
      this.pitch += Math.sin(time * 21.5 + this.teamIndex) * ctx.turbulence * 0.03;
    }

    this.group.position.copy(this.pos);
    this.group.rotation.set(this.pitch, this.yaw, this.roll);

    // Propellers / flames.
    const propSpin = (4 + this.speed * 0.55) * dt;
    for (const p of this.visual.propellers) p.rotation.z += propSpin;
    const flick = 0.9 + Math.random() * 0.6;
    for (const f of this.visual.flames) {
      if (f.isSprite) {
        f.visible = this.boosting;
        f.material.opacity = this.boosting ? 0.55 * flick : 0;
        f.scale.setScalar((1.4 + Math.random() * 0.5) * (this.boosting ? 1 : 0.001));
      } else {
        f.visible = this.boosting;
        f.material.opacity = this.boosting ? 0.85 : 0;
        f.scale.set(1, 0.6 + flick * 0.7, 1);
      }
    }
  }

  collideIslands() {
    for (const isl of ISLANDS) {
      const dx = this.pos.x - isl.x;
      const dz = this.pos.z - isl.z;
      const d = Math.hypot(dx, dz);
      const minD = isl.collide + 3.2;
      if (d < minD) {
        const nx = dx / (d || 1);
        const nz = dz / (d || 1);
        this.pos.x = isl.x + nx * minD;
        this.pos.z = isl.z + nz * minD;
        const dot = this.vel.x * nx + this.vel.z * nz;
        if (dot < 0) {
          this.vel.x -= nx * dot * 1.4;
          this.vel.z -= nz * dot * 1.4;
          this.vel.multiplyScalar(0.72);
          this.boost = Math.max(0, this.boost - 2);
        }
      }
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
