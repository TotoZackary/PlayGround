import * as THREE from 'three';
import { Environment, SUN_DIR, FOG_COLOR } from './environment.js';
import { Ocean } from './ocean.js';
import { Race } from './race.js';
import { HUD, fmt } from './hud.js';
import { SpraySystem, LensFX } from './effects.js';
import { GameAudio } from './audio.js';
import { waveHeight } from './waves.js';
import { COURSE_LENGTH } from './course.js';

const canvas = document.getElementById('scene');
const mobile = window.matchMedia('(max-width: 900px)').matches || navigator.maxTouchPoints > 1;
const reduced = mobile;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !reduced,
  powerPreference: 'high-performance',
  alpha: false,
  stencil: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.setClearColor(0x081a20, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(FOG_COLOR.clone(), 0.00048);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 9000);
camera.position.set(0, 9, 640);

const hud = new HUD({
  onStart: () => beginRace(),
  onRestart: (quiet) => restartRace(quiet),
  onSound: (on) => audio.setEnabled(on),
  onTeam: (i) => selectTeam(i),
  onTilt: () => {},
});

const game = {
  state: 'boot',
  time: 0,
  selectedTeam: 0,
  started: false,
  lastBoost: false,
  finishTimer: 0,
  splashTimer: 0,
  topSpeed: 0,
  ready: false,
};

let env, ocean, race, spray, lens;
const audio = new GameAudio();
const clock = new THREE.Clock();

// --- Cinematic camera rig -------------------------------------------------
const cam = {
  shake: 0,
  look: new THREE.Vector3(0, 4, 600),
  pos: new THREE.Vector3(0, 12, 640),
  fov: 62,
  initialised: false,
  menuAngle: 0,
  finishPos: new THREE.Vector3(),
};

function updateCamera(dt, time) {
  const p = race.player;
  if (!p) return;
  const fwd = p.forward(new THREE.Vector3());
  const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  let targetPos, targetLook;

  if (game.state === 'menu' || game.state === 'boot') {
    cam.menuAngle += dt * 0.07;
    const ahead = 8.6 + Math.sin(time * 0.19) * 1.5;
    const side = 7.6 + Math.sin(cam.menuAngle * 0.8) * 1.4;
    targetPos = p.pos.clone()
      .addScaledVector(fwd, ahead)
      .addScaledVector(right, side)
      .add(new THREE.Vector3(0, 3.3 + Math.sin(time * 0.3) * 0.24, 0));
    targetLook = p.pos.clone()
      .addScaledVector(fwd, 1.4)
      .addScaledVector(right, 0.4)
      .add(new THREE.Vector3(0, 0.95, 0));
    cam.fov = 48;
  } else if (game.state === 'finished') {
    const a = time * 0.18;
    targetPos = p.pos.clone().add(new THREE.Vector3(Math.cos(a) * 16, 5.2, Math.sin(a) * 16));
    targetLook = p.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
    cam.fov = 56;
  } else {
    const speed = p.speed;
    const pull = 10.4 + Math.min(3.6, speed * 0.052);
    targetPos = p.pos.clone()
      .addScaledVector(fwd, -pull)
      .addScaledVector(right, p.steerVisual * 1.25)
      .add(new THREE.Vector3(0, 3.55 + Math.min(1.15, speed * 0.012) + (p.airborne ? 0.6 : 0), 0));
    targetLook = p.pos.clone()
      .addScaledVector(fwd, 16 + Math.min(16, speed * 0.2))
      .add(new THREE.Vector3(0, 1.15 + (p.airborne ? 1.2 : 0), 0));
    targetPos.y += Math.sin(time * 1.7) * 0.05;
    cam.fov = 60 + Math.min(8.5, speed * 0.15) + (p.boosting ? 3.5 : 0);
  }

  // Portrait screens have a narrow horizontal field of view; open the lens up
  // so the chase camera still shows the gate line and the next turn.
  if (camera.aspect < 0.92) cam.fov += (0.92 - camera.aspect) * 26;

  if (!cam.initialised) {
    cam.pos.copy(targetPos);
    cam.look.copy(targetLook);
    cam.initialised = true;
  }
  const kp = 1 - Math.exp(-dt * (game.state === 'menu' ? 2.2 : 8.6));
  const kl = 1 - Math.exp(-dt * (game.state === 'menu' ? 2.4 : 10.0));
  cam.pos.lerp(targetPos, kp);
  cam.look.lerp(targetLook, kl);

  // Keep the camera above the swell.
  const minY = waveHeight(cam.pos.x, cam.pos.z, time) + 1.35;
  if (cam.pos.y < minY) cam.pos.y = minY;

  camera.position.copy(cam.pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(cam.look);

  // Shake and roll after the look-at.
  cam.shake = Math.max(0, cam.shake - dt * 1.9);
  if (cam.shake > 0.01) {
    const s = cam.shake * cam.shake * 0.45;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s * 0.7;
    camera.rotateZ((Math.random() - 0.5) * s * 0.05);
  }
  camera.rotateZ(-p.roll * 0.16 + p.steerVisual * 0.03);

  camera.fov += (cam.fov - camera.fov) * (1 - Math.exp(-dt * 4.5));
  camera.updateProjectionMatrix();
}

// --- Boot -----------------------------------------------------------------
async function boot() {
  hud.setLoading(8, 'LOADING LENSES');
  try {
    await Promise.race([
      document.fonts ? document.fonts.ready : Promise.resolve(),
      new Promise((res) => setTimeout(res, 1600)),
    ]);
  } catch (e) { /* fonts are optional */ }

  hud.setLoading(20, 'CARVING VOLCANIC COASTLINE');
  await frame();

  env = new Environment(scene, renderer, camera);
  hud.setLoading(46, 'SIMULATING GOLDEN-HOUR SWELL');
  await frame();

  ocean = new Ocean(scene, renderer, camera, { mobile: reduced, wakeSize: 2000 });
  ocean.material.uniforms.uSunDir.value.copy(SUN_DIR);
  ocean.material.uniforms.uFogColor.value.copy(FOG_COLOR);
  hud.setLoading(68, 'PAINTING PLANAR REFLECTIONS');
  await frame();

  race = new Race(scene, ocean, 0, { reduced });
  race.onLanding = onLanding;
  race.onCheckpoint = onCheckpoint;
  race.onCollision = onCollision;
  race.onLap = onLap;
  race.onFinish = onFinish;
  race.onBoatFinish = onBoatFinish;
  env.setNextGate(1);
  hud.setLoading(84, 'FUELLING TWIN V8s');
  await frame();

  spray = new SpraySystem(scene);
  lens = new LensFX(document.getElementById('lens'), document.getElementById('sunflare'));
  hud.setLoading(96, 'CALIBRATING NITROUS');
  await frame();

  // Menu camera framing.
  cam.pos.copy(race.player.pos).add(new THREE.Vector3(-16, 6.2, -56));
  race.update(0.016, 0, { steer: 0, throttle: 0, brake: false, boost: false, steerActive: false }, cam);

  hud.setLoading(100, 'READY');
  hud.hideLoading();
  game.ready = true;
  game.state = 'menu';
  clock.start();
  renderer.setAnimationLoop(loop);
}

function frame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

// --- Race events ----------------------------------------------------------
function beginRace() {
  if (!game.ready) return;
  game.state = 'race';
  game.started = true;
  hud.topSpeed = 0;
  race.start();
  env.setNextGate(race.nextGate);
  const p = race.player;
  audio.start().then(() => audio.go());
  lens.splash(0.35);
  hud.message('GO!', 'GREEN FLAG · 2 LAPS', 900);
  if (p) cam.pos.copy(p.pos).addScaledVector(p.forward(new THREE.Vector3()), -14).add(new THREE.Vector3(0, 5.5, 0));
}

function selectTeam(index) {
  game.selectedTeam = index;
  if (!race || game.started) return;
  race.setPlayerTeam(index);
  race.onLanding = onLanding;
  race.onCheckpoint = onCheckpoint;
  race.onCollision = onCollision;
  race.onLap = onLap;
  race.onFinish = onFinish;
  race.onBoatFinish = onBoatFinish;
  cam.initialised = false;
}

function restartRace(quiet = false) {
  if (!race) return;
  document.getElementById('finish').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  hud.topSpeed = 0;
  race.resetGrid();
  race.start();
  game.state = 'race';
  game.started = true;
  game.finishTimer = 0;
  cam.shake = 0;
  cam.initialised = false;
  env.setNextGate(race.nextGate);
  if (!quiet) {
    hud.message('GO!', 'RACE RESET', 700);
    audio.go();
  }
}

function onLanding(boat, impact, clean) {
  if (!spray) return;
  const strength = Math.min(3, impact * 0.35);
  spray.burst(boat.pos.x, boat.waterY + 0.2, boat.pos.z, Math.round(10 + strength * 22), 0.7 + strength * 0.5);
  if (boat.isPlayer) {
    audio.splash(Math.min(2.2, 0.4 + strength));
    cam.shake = Math.min(1.2, cam.shake + strength * 0.18);
    if (impact > 2) lens.splash(Math.min(1.6, strength * 0.7));
    if (clean) {
      hud.toast(`PERFECT LANDING  ·  NITRO +${Math.round(9)}`, 1600);
      audio.boostStart();
    } else if (impact > 5) {
      hud.toast('HEAVY IMPACT  ·  SPEED LOSS', 1200);
    }
  } else {
    const dist = boat.pos.distanceTo(race.player.pos);
    if (dist < 110) audio.waterHit(Math.min(0.8, 0.25 + strength * 0.2), 700);
  }
}

function onCheckpoint(index) {
  audio.checkpoint();
  hud.toast(`CHECKPOINT ${index}/7 CLEARED  ·  NITRO +10`, 1400);
  env.setNextGate(race.nextGate);
}

function onCollision() {
  audio.waterHit(1.5, 500);
  lens.splash(0.5);
  hud.toast('HULL CONTACT', 900);
}

function onLap(lap) {
  if (!race.player) return;
  if (lap > race.laps) return;
  hud.message(`LAP ${lap}`, 'PUSH THE NITROUS', 1100);
  audio.checkpoint();
}

function onBoatFinish(boat) {
  if (!boat.isPlayer) return;
}

function onFinish(place) {
  game.state = 'finished';
  game.finishTimer = 1.0;
  audio.finish();
  const p = race.player;
  hud.topSpeed = Math.max(hud.topSpeed, p.speed * 1.94384);
  setTimeout(() => {
    if (!race) return;
    hud.showFinish({
      position: place,
      time: p.finishTime,
      bestLap: p.bestLap,
      topSpeed: hud.topSpeed,
    });
  }, 1050);
}

// --- Loop -----------------------------------------------------------------
let mapTick = 0;
let last = performance.now() / 1000;

function loop() {
  const now = performance.now() / 1000;
  let dt = Math.min(0.05, now - last);
  if (!(dt > 0)) dt = 0.016;
  last = now;
  game.time += dt;

  const time = game.time;
  const p = race.player;

  let input = { steer: 0, throttle: 0, brake: false, boost: false, steerActive: false };
  if (game.state === 'race' || game.state === 'finished') {
    input = hud.getInput();
    if (game.state === 'finished') input = { steer: 0, throttle: 0.2, brake: false, boost: false, steerActive: true };
  }

  race.update(dt, time, input, cam);

  // Wake turbulence and carving throw water at the lens.
  if (game.state === 'race' && p) {
    if (Math.abs(p.steerInput) > 0.62 && p.speed > 24) {
      game.splashTimer -= dt;
      if (game.splashTimer <= 0 && Math.random() < 0.8) {
        lens.splash(0.28 + Math.random() * 0.3);
        game.splashTimer = 0.55 + Math.random() * 0.5;
      }
    }
    if (race.draft > 0.4 && Math.random() < dt * 3) {
      lens.splash(0.18);
      cam.shake = Math.min(0.8, cam.shake + 0.1);
    }
    if (p.boosting && !game.lastBoost) audio.boostStart();
    game.lastBoost = p.boosting;
  }

  updateCamera(dt, time);
  env.update(dt, time);

  // Spray kicked up by all nearby boats.
  for (const b of race.boats) {
    if (b === p || b.pos.distanceToSquared(p.pos) < 180 * 180) {
      spray.bowSpray(b, dt);
      if (b.boosting && Math.random() < dt * 30) {
        const f = b.forward(new THREE.Vector3());
        spray.emit(
          b.pos.x - f.x * 4, b.waterY + 0.9, b.pos.z - f.z * 4,
          (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2,
          0.35, 0.5, 1
        );
      }
    }
  }
  spray.update(dt);

  ocean.update(dt, time);
  ocean.renderWake(renderer);
  ocean.updateReflection(renderer, scene, camera);
  renderer.render(scene, camera);

  // Overlays.
  lens.updateSun(SUN_DIR, camera);
  lens.update(dt, p ? p.speed : 0, p ? p.boosting : false);
  audio.update(dt, p, p ? p.boosting : false);
  mapTick++;
  if (mapTick % 2 === 0 || game.state !== 'race') {
    hud.update(race, { brake: input.brake });
  }

  if (game.state === 'finished' && game.finishTimer > 0) {
    game.finishTimer -= dt;
  }
}

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 1.8));
  renderer.setSize(w, h);
  if (lens) lens.resize();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.ctx && audio.ctx.suspend();
  } else {
    audio.ctx && audio.ctx.resume();
    last = performance.now() / 1000;
  }
});

window.addEventListener('error', (e) => {
  console.error('Runtime error', e.message);
});

boot().catch((err) => {
  console.error(err);
  const t = document.getElementById('loadText');
  if (t) t.textContent = 'FAILED TO INITIALISE · ' + err.message;
});

window.__tidal = {
  get state() { return { game, race, ocean, env, camera, renderer, cam, hud }; },
  warp(seconds = 4) {
    if (!race) return;
    const step = 1 / 60;
    const input = hud.getInput();
    for (let i = 0; i < seconds * 60; i++) {
      game.time += step;
      race.update(step, game.time, input, cam);
      updateCamera(step, game.time);
    }
    env.update(step, game.time);
    ocean.update(step, game.time);
    hud.update(race, { brake: input.brake });
    return { progress: race.player.progress, speed: race.player.speed, pos: race.player.pos.toArray() };
  },
};

