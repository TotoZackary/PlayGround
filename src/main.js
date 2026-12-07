import * as THREE from 'three'
import { Ocean } from './water.js'
import { createSky, buildEnvironment, SUN_DIR } from './world.js'
import { buildCourse, COURSE_HALF_WIDTH } from './course.js'
import { Boat, initSpray, spray } from './boat.js'
import { GameAudio } from './audio.js'
import { Input } from './input.js'
import { waveHeight, waveNormal } from './waves.js'

/* ------------------------------------------------------------------ */
/* setup                                                               */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('game')
const coarsePointer = window.matchMedia('(pointer: coarse)').matches
const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !coarsePointer,
  alpha: false,
  stencil: false,
  powerPreference: 'high-performance'
})
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.12
renderer.setClearColor('#a9d9e0', 1)

const scene = new THREE.Scene()
scene.background = new THREE.Color('#a9d9e0')

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 7000)
camera.position.set(18, 9, 18)

const sky = createSky(scene)
const environment = buildEnvironment(scene)
const ocean = new Ocean(scene, renderer, camera)
ocean.setSun(SUN_DIR, new THREE.Color('#ffe0b0'))

const course = buildCourse(scene)
initSpray(scene)

/* ------------------------------------------------------------------ */
/* racers                                                              */
/* ------------------------------------------------------------------ */
const startT = 0.014
const playerStart = course.sampleAt(startT)

const player = {
  id: 'player',
  name: 'YOU',
  color: '#ff5142',
  x: playerStart.x,
  z: playerStart.z,
  heading: Math.atan2(playerStart.tx, playerStart.tz),
  speed: 0,
  pitch: 0,
  roll: 0,
  y: 0,
  vy: 0,
  airborne: false,
  boost: 0,
  boosting: false,
  nitro: 100,
  throttle: 0,
  t: startT,
  prevT: startT,
  sampleIndex: Math.round(startT * 900),
  lap: 1,
  checkpoints: 0,
  lapStartTime: 0,
  distanceToLine: 0,
  offCourse: false,
  rampHeight: 0,
  lastRampHeight: 0,
  topSpeed: 0,
  finished: false,
  finishTime: 0,
  finishPosition: 1
}

const playerBoat = new Boat(scene, { accent: player.color, number: '07', isPlayer: true })

const aiDefs = [
  { name: 'MAKO', color: '#39d6ff', number: '21', lane: -10.5, start: 0.0245, base: 31.6 },
  { name: 'CUTLASS', color: '#ffbc3f', number: '04', lane: 10.5, start: 0.0235, base: 32.4 },
  { name: 'GULL', color: '#8bff77', number: '88', lane: 0, start: 0.0215, base: 30.8 }
]

const aiRacers = aiDefs.map((def, index) => {
  const s = course.sampleAt(def.start)
  const heading = Math.atan2(s.tx, s.tz)
  return {
    id: `ai${index}`,
    name: def.name,
    color: def.color,
    boat: new Boat(scene, { accent: def.color, number: def.number }),
    x: s.x + s.nx * def.lane,
    z: s.z + s.nz * def.lane,
    heading,
    prevHeading: heading,
    speed: 0,
    baseSpeed: def.base,
    lane: def.lane,
    laneWave: index * 2.1,
    t: def.start,
    lap: 1,
    y: 0,
    pitch: 0,
    roll: 0,
    finished: false,
    finishTime: 0,
    rampHeight: 0
  }
})

const boats = [playerBoat, ...aiRacers.map(a => a.boat)]

/* ------------------------------------------------------------------ */
/* UI refs                                                             */
/* ------------------------------------------------------------------ */
const ui = {
  hud: document.getElementById('hud'),
  intro: document.getElementById('intro'),
  finish: document.getElementById('finish'),
  loading: document.getElementById('loading'),
  countdown: document.getElementById('countdown'),
  countdownText: document.getElementById('countdown-text'),
  posNum: document.getElementById('pos-num'),
  posSuffix: document.getElementById('pos-suffix'),
  posOf: document.getElementById('pos-of'),
  lapNum: document.getElementById('lap-num'),
  lapTime: document.getElementById('lap-time'),
  totalTime: document.getElementById('total-time'),
  bestTime: document.getElementById('best-time'),
  speed: document.getElementById('speed-val'),
  nitroPct: document.getElementById('nitro-pct'),
  nitroFill: document.getElementById('nitro-fill'),
  nitroRing: document.getElementById('nitro-ring'),
  minimap: document.getElementById('minimap'),
  raceMsg: document.getElementById('race-msg'),
  offCourse: document.getElementById('offcourse'),
  mute: document.getElementById('mute-btn'),
  start: document.getElementById('start-btn'),
  restart: document.getElementById('restart-btn'),
  finishTitle: document.getElementById('finish-title'),
  finishSub: document.getElementById('finish-sub'),
  finishTotal: document.getElementById('finish-total'),
  finishBest: document.getElementById('finish-best'),
  finishTop: document.getElementById('finish-top'),
  standings: document.getElementById('standings'),
  loadNote: document.getElementById('load-note')
}
const mapCtx = ui.minimap.getContext('2d')

/* ------------------------------------------------------------------ */
/* state                                                               */
/* ------------------------------------------------------------------ */
const audio = new GameAudio()
const input = new Input()

let state = 'menu'
let countdownElapsed = 0
let countdownNumber = -1
let countdownHide = 0
let raceTime = 0
let finishDelay = 0
let finishShown = false
let msgTimer = 0
let cameraShake = 0
let time = 0
let elapsedTotal = 0
let hudTimer = 0
let mapTimer = 0
let position = 1
let bestLap = Infinity
let topSpeed = 0
let lastLapTime = 0
let screenFlash = 0
let introOrbit = 0
let debugCameraLock = false

const lapTimes = []
const dummyVec = new THREE.Vector3()
const camTarget = new THREE.Vector3()
const camIdeal = new THREE.Vector3()
const lookAtTarget = new THREE.Vector3()
const smoothLook = new THREE.Vector3()
const waveN = new THREE.Vector3()
const reflectionHidden = [spray.points, ...boats.map(b => b.shadow), ...boats.map(b => b.wake.mesh)]

/* ------------------------------------------------------------------ */
/* resize / quality                                                    */
/* ------------------------------------------------------------------ */
let qualityLevel = coarsePointer ? 1 : 2
let frameCount = 0
let perfTime = 0
let perfFrames = 0
let reflectionEvery = coarsePointer ? 2 : 1

function pixelRatio () {
  const cap = qualityLevel >= 2 ? 1.9 : qualityLevel === 1 ? 1.35 : 1.0
  return Math.min(window.devicePixelRatio || 1, cap)
}

function applyRenderSize () {
  const dpr = pixelRatio()
  renderer.setPixelRatio(dpr)
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  ocean.resize(window.innerWidth, window.innerHeight, dpr)
}

function resize () {
  applyRenderSize()
}

window.addEventListener('resize', resize)
window.addEventListener('orientationchange', () => setTimeout(resize, 120))
applyRenderSize()

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */
const ORDINAL = ['th', 'st', 'nd', 'rd']
function ordinal (n) {
  const v = n % 100
  return ORDINAL[(v - 20) % 10] || ORDINAL[v] || ORDINAL[0]
}

function formatTime (t) {
  if (!Number.isFinite(t) || t < 0) return '--:--.--'
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  const cs = Math.floor((t % 1) * 100)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}

let msgTimeout = 0
function showMessage (html, duration = 1.4, accent = false) {
  ui.raceMsg.innerHTML = html
  ui.raceMsg.classList.add('show')
  msgTimeout = duration
}

function updateRaceMessage (dt) {
  if (msgTimeout > 0) {
    msgTimeout -= dt
    if (msgTimeout <= 0) ui.raceMsg.classList.remove('show')
  }
}

function showCountdown (value) {
  ui.countdown.classList.remove('hidden')
  ui.countdownText.classList.toggle('go', value === 'GO!')
  ui.countdownText.textContent = value
  ui.countdownText.style.animation = 'none'
  void ui.countdownText.offsetWidth
  ui.countdownText.style.animation = ''
}

function setPositionHud (pos) {
  ui.posNum.textContent = pos
  ui.posSuffix.textContent = ordinal(pos)
  ui.posOf.textContent = 'OF 4'
  ui.posNum.style.color = pos === 1 ? '#8dfff1' : '#ffffff'
}

/* ------------------------------------------------------------------ */
/* race lifecycle                                                      */
/* ------------------------------------------------------------------ */
function resetRacer (p, s, lane = 0) {
  p.x = s.x + s.nx * lane
  p.z = s.z + s.nz * lane
  p.heading = Math.atan2(s.tx, s.tz)
  p.speed = 0
  p.pitch = 0
  p.roll = 0
  p.y = waveHeight(p.x, p.z, time) + 0.34
  p.vy = 0
  p.airborne = false
  p.nitro = 100
  p.boosting = false
  p.t = p.id === 'player' ? startT : p.startT
  p.prevT = p.t
  p.lap = 1
  p.checkpoints = 0
  p.lapStartTime = 0
  p.offCourse = false
  p.rampHeight = 0
  p.lastRampHeight = 0
  p.topSpeed = 0
  p.finished = false
  p.finishTime = 0
  p.sampleIndex = Math.round(p.t * 900)
}

function resetRace () {
  const s0 = course.sampleAt(startT)
  resetRacer(player, s0, 0)

  for (const ai of aiRacers) {
    ai.startT = aiDefs[aiRacers.indexOf(ai)].start
    const s = course.sampleAt(ai.startT)
    resetRacer(ai, s, ai.lane)
    ai.prevHeading = ai.heading
    ai.laneWave = aiRacers.indexOf(ai) * 2.1
    ai.boat.resetWake()
  }

  playerBoat.resetWake()
  course.resetPickups()
  course.setStartLights('red')
  audio.update(0, 0, false, false)

  raceTime = 0
  finishDelay = 0
  finishShown = false
  bestLap = Infinity
  topSpeed = 0
  lastLapTime = 0
  lapTimes.length = 0
  cameraShake = 0
  msgTimeout = 0
  ui.raceMsg.classList.remove('show')
  countdownElapsed = 0
  countdownNumber = -1
  countdownHide = 0
  introOrbit = 0
  input.reset()
  input.enabled = false

  // snap camera behind the start grid
  const fx = Math.sin(player.heading)
  const fz = Math.cos(player.heading)
  camera.position.set(player.x - fx * 11, 5.8, player.z - fz * 11)
  smoothLook.set(player.x, 1.5, player.z)

  position = 1
  updateHud(0)
}

function beginCountdown () {
  for (const ai of aiRacers) ai.boat.setVisible(true)
  ui.intro.classList.add('hidden')
  ui.finish.classList.add('hidden')
  ui.hud.classList.remove('hidden')
  state = 'countdown'
  countdownElapsed = 0
  countdownNumber = -1
  showCountdown('3')
  audio.countdownTick(false)
  countdownNumber = 3
}

function startGame () {
  audio.init()
  resetRace()
  beginCountdown()
}

function finishRace () {
  if (state === 'finished') return
  state = 'finished'
  player.finished = true
  player.finishTime = raceTime
  input.enabled = false
  player.throttle = 0
  player.boosting = false
  finishDelay = 0
  finishShown = false
  position = computePosition(true)
  player.finishPosition = position
  audio.finish(position === 1)
  for (const ai of aiRacers) ai.speed *= 0.2
}

function showFinish () {
  finishShown = true
  const position = player.finishPosition
  ui.finishTitle.textContent = `${position}${ordinal(position).toUpperCase()} PLACE`
  ui.finishSub.textContent = position === 1
    ? 'You own this lagoon. Not a wake in sight.'
    : position === 2 ? 'Podium finish. One more boost next time.'
      : position === 3 ? 'A clean race. The leaders just had the line.'
        : 'Shake the spray off and send it again.'
  ui.finishTotal.textContent = formatTime(player.finishTime)
  ui.finishBest.textContent = formatTime(bestLap)
  ui.finishTop.textContent = `${Math.round(topSpeed * 3.6)} KM/H`

  const standings = computeStandings()
  ui.standings.innerHTML = standings.map((r, i) => {
    const gap = i === 0 ? 'LEADER' : r.finished ? `+${formatTime(Math.max(0, r.finishTime - standings[0].finishTime)).replace('00:', '')}` : `LAP ${Math.min(3, r.lap)}</span>`
    const gapText = i === 0 ? 'LEADER' : (r.finished ? `+${(Math.max(0, r.finishTime - standings[0].finishTime)).toFixed(1)}s` : `LAP ${Math.min(3, r.lap)}`)
    return `<div class="standing-row ${r.isPlayer ? 'me' : ''}">
      <span class="rank">${i + 1}</span>
      <span>${r.isPlayer ? 'YOU' : r.name}</span>
      <span class="gap">${gapText}</span>
    </div>`
  }).join('')
  ui.finish.classList.remove('hidden')
}

function restartRace () {
  ui.finish.classList.add('hidden')
  ui.hud.classList.remove('hidden')
  audio.init()
  resetRace()
  beginCountdown()
}

ui.start.addEventListener('click', startGame)
ui.restart.addEventListener('click', restartRace)

ui.mute.addEventListener('click', () => {
  audio.init()
  const muted = !audio.muted
  audio.setMuted(muted)
  ui.mute.classList.toggle('muted', muted)
})

window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && state === 'menu') startGame()
  if (e.code === 'KeyR' && state === 'finished') restartRace()
})

/* ------------------------------------------------------------------ */
/* standings                                                           */
/* ------------------------------------------------------------------ */
function racerProgress (r) {
  if (r.finished) return 3 + 0.01 + Math.max(0, 60 - r.finishTime) * 0.0001
  return (Math.min(3, r.lap) - 1) + r.t
}

function computeStandings () {
  const list = [
    { ...player, isPlayer: true, progress: racerProgress(player) },
    ...aiRacers.map(a => ({ ...a, isPlayer: false, progress: racerProgress(a) }))
  ]
  list.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime
    if (a.finished) return -1
    if (b.finished) return 1
    return b.progress - a.progress
  })
  return list
}

function computePosition (finishedOnly = false) {
  const standings = computeStandings()
  const idx = standings.findIndex(r => r.isPlayer)
  return idx + 1
}

/* ------------------------------------------------------------------ */
/* player physics                                                      */
/* ------------------------------------------------------------------ */
function updatePlayer (dt) {
  const p = player
  const throttle = input.throttle
  const brake = input.brake
  const steer = input.steer
  p.throttle = throttle

  let maxSpeed = 34.5
  const wantsBoost = input.nitro && p.nitro > 0.5 && p.speed > 1.5
  p.boosting = wantsBoost && !p.airborne
  if (p.boosting) {
    p.nitro = Math.max(0, p.nitro - 30 * dt)
    p.boost = Math.min(1, p.boost + dt * 4)
  } else {
    p.boost = Math.max(0, p.boost - dt * 2.4)
  }
  if (p.boosting) maxSpeed = 51

  let accel = 0
  if (throttle > 0.01) accel += throttle * 20.5 * (p.airborne ? 0.3 : 1)
  if (p.boosting) accel += 31

  if (brake > 0.01) {
    if (p.speed > 0.6) accel -= brake * 31
    else {
      p.speed = Math.max(-7.5, p.speed - brake * 10 * dt)
      accel = 0
    }
  }

  const appliedAccel = (p.speed < maxSpeed || accel < 0) ? accel : 0
  p.speed += appliedAccel * dt
  // hydrodynamic drag
  p.speed *= Math.exp(-(0.042 + Math.abs(p.speed) * 0.0012) * dt)
  if (throttle < 0.04 && brake < 0.04) p.speed *= Math.exp(-0.42 * dt)
  if (p.offCourse) p.speed *= Math.exp(-1.1 * dt)

  // after a nitro burn, bleed back down to the normal top speed
  if (p.speed > maxSpeed) p.speed = Math.max(maxSpeed, p.speed - 9.5 * dt)
  p.speed = THREE.MathUtils.clamp(p.speed, -7.5, 55)
  if (Math.abs(p.speed) < 0.02 && throttle < 0.02) p.speed = 0

  if (Math.abs(p.speed) > 0.25) {
    const speedFactor = Math.min(1, Math.abs(p.speed) / 24)
    const turnRate = 0.66 + 0.72 * speedFactor
    p.heading += steer * turnRate * dt * (p.speed < 0 ? -0.55 : 1)
  }
  p.heading = ((p.heading + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI

  const fx = Math.sin(p.heading)
  const fz = Math.cos(p.heading)
  p.x += fx * p.speed * dt
  p.z += fz * p.speed * dt

  const water = waveHeight(p.x, p.z, time)
  const ramp = course.rampHeightAt(p.x, p.z)
  const base = water + 0.34

  if (!p.airborne) {
    p.y = base + ramp
    if (p.lastRampHeight > 1.35 && ramp < 0.2 && p.speed > 15) {
      p.airborne = true
      p.vy = 4.4 + p.speed * 0.09
      p.y = base + 0.2
      audio.splash(0.8)
      cameraShake = Math.max(cameraShake, 0.12)
    }
  } else {
    p.vy -= 20.5 * dt
    p.y += p.vy * dt
    if (p.y <= base && p.vy < 0) {
      p.y = base
      p.airborne = false
      const impact = Math.min(1.4, Math.abs(p.vy) * 0.12)
      cameraShake = Math.max(cameraShake, 0.12 + impact * 0.12)
      if (Math.abs(p.vy) > 2) {
        audio.splash(impact + 0.4)
        playerBoat.splashBurst(p.x, base, p.z, 24 + Math.round(impact * 16), 0.75 + impact * 0.5)
        p.vy = 0
      }
    }
  }
  p.lastRampHeight = ramp
  p.rampHeight = ramp

  // pitch and roll from the wave surface
  const rx = fz
  const rz = -fx
  if (!p.airborne) {
    const hF = waveHeight(p.x + fx * 1.9, p.z + fz * 1.9, time)
    const hB = waveHeight(p.x - fx * 1.9, p.z - fz * 1.9, time)
    const hR = waveHeight(p.x + rx * 1.5, p.z + rz * 1.5, time)
    const hL = waveHeight(p.x - rx * 1.5, p.z - rz * 1.5, time)
    const pitchTarget = -Math.atan2(hF - hB, 3.8) * 0.9 - throttle * 0.018 + brake * 0.03
    const rollTarget = Math.atan2(hR - hL, 3.0) * 0.9 - steer * 0.19 * Math.min(1, Math.abs(p.speed) / 26)
    p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 5.2)
    p.roll += (rollTarget - p.roll) * Math.min(1, dt * 4.8)
  } else {
    const pitchTarget = THREE.MathUtils.clamp(-p.vy * 0.042, -0.28, 0.34)
    p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.8)
    p.roll *= 1 - Math.min(1, dt * 1.6)
  }

  // course progress
  const near = course.nearest(p.x, p.z, p.sampleIndex, 70)
  p.sampleIndex = near.index
  p.distanceToLine = near.distance
  const wasOff = p.offCourse
  p.offCourse = near.distance > COURSE_HALF_WIDTH * 1.75
  if (wasOff !== p.offCourse) {
    ui.offCourse.classList.toggle('show', p.offCourse)
  }

  if (near.distance < COURSE_HALF_WIDTH * 2.4) {
    const newT = near.sample.t
    // count checkpoint gates in order
    for (let gi = 1; gi < course.gateTs.length; gi++) {
      const gt = course.gateTs[gi]
      if (p.prevT < gt && newT >= gt && p.checkpoints < gi) {
        p.checkpoints = gi
        showMessage(`CHECKPOINT <span class="accent">${gi}</span> / 5`, 1.05)
        audio.checkpoint()
      }
    }

    // forward crossing of the finish line
    if (p.prevT > 0.9 && newT < 0.12 && p.checkpoints >= course.gateTs.length - 1) {
      const lapTime = raceTime - p.lapStartTime
      lapTimes.push(lapTime)
      lastLapTime = lapTime
      bestLap = Math.min(bestLap, lapTime)
      p.lapStartTime = raceTime
      p.checkpoints = 0
      p.lap++
      if (p.lap > 3) {
        player.finishTime = raceTime
        p.lap = 3
        p.t = 1
        p.prevT = 1
        finishRace()
      } else {
        showMessage(`LAP <span class="accent">${p.lap}</span> / 3`, 1.6)
        audio.lap()
      }
    }
    p.t = newT
    p.prevT = newT
  }

  p.topSpeed = Math.max(p.topSpeed, p.speed)
  topSpeed = Math.max(topSpeed, p.speed)

  // boost pickup collection
  for (const pickup of course.pickups) {
    if (!pickup.active) continue
    const dx = pickup.x - p.x
    const dz = pickup.z - p.z
    if (dx * dx + dz * dz < 12.5) {
      pickup.active = false
      pickup.group.visible = false
      pickup.respawn = 9
      p.nitro = Math.min(100, p.nitro + 38)
      showMessage('NITRO <span class="accent">+38</span>', 0.85)
      audio.pickup()
      playerBoat.splashBurst(pickup.x, 0.6, pickup.z, 14, 0.45)
    }
  }

  // exhaust spray + camera shake while boosting
  if (p.boosting) {
    cameraShake = Math.max(cameraShake, 0.018)
    if (Math.random() < dt * 22) {
      audio.noiseBurst(0.1, 0.018, 2600, 1.5)
    }
  }

  playerBoat.update(dt, time, p)
}

/* ------------------------------------------------------------------ */
/* AI update                                                           */
/* ------------------------------------------------------------------ */
function updateAI (ai, dt, index) {
  const dxProgress = racerProgress(player) - racerProgress(ai)
  let targetSpeed
  if (ai.finished || state === 'finished') {
    targetSpeed = ai.finished ? 0 : ai.baseSpeed * 0.6
  } else {
    // gentle rubber banding: catch up when trailing, ease off when far ahead
    const rubber = THREE.MathUtils.clamp(dxProgress * 34, -3.6, 6.6)
    targetSpeed = ai.baseSpeed + rubber + Math.sin(time * 0.7 + index) * 0.7
    // ease into the turns
    const ahead = course.sampleAt(ai.t + 0.015)
    const dot = ahead.tx * Math.sin(ai.heading) + ahead.tz * Math.cos(ai.heading)
    targetSpeed *= 0.9 + Math.max(0, dot) * 0.1
  }
  ai.speed += (Math.max(0, targetSpeed) - ai.speed) * Math.min(1, dt * (targetSpeed > ai.speed ? 1.5 : 1.1))
  if (ai.finished) ai.speed *= 1 - Math.min(1, dt * 2.2)

  const prevHeading = ai.heading
  ai.t += ai.speed * dt / course.length
  let wrapped = false
  if (ai.t >= 1) {
    ai.t -= 1
    wrapped = true
    ai.laneWave += 1.7
  }

  const s = course.sampleAt(ai.t)
  const aheadS = course.sampleAt(ai.t + 0.0045)
  const wobble = Math.sin(time * 0.32 + ai.laneWave) * 2.2
  const lane = ai.lane + wobble
  const nx = s.nx
  const nz = s.nz
  const targetX = s.x + nx * lane
  const targetZ = s.z + nz * lane
  const aheadX = aheadS.x + aheadS.nx * (lane + Math.sin(time * 0.32 + ai.laneWave + 0.3) * 1.2)
  const aheadZ = aheadS.z + aheadS.nz * (lane + Math.sin(time * 0.32 + ai.laneWave + 0.3) * 1.2)
  const desiredHeading = Math.atan2(aheadX - targetX, aheadZ - targetZ)
  let diff = desiredHeading - ai.heading
  diff = ((diff + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
  ai.heading += diff * Math.min(1, dt * 5.0)
  ai.x = targetX
  ai.z = targetZ

  const water = waveHeight(ai.x, ai.z, time)
  const ramp = course.rampHeightAt(ai.x, ai.z)
  ai.y = water + 0.34 + ramp
  const fx = Math.sin(ai.heading)
  const fz = Math.cos(ai.heading)
  const rx = fz
  const rz = -fx
  const hF = waveHeight(ai.x + fx * 1.7, ai.z + fz * 1.7, time)
  const hB = waveHeight(ai.x - fx * 1.7, ai.z - fz * 1.7, time)
  const hR = waveHeight(ai.x + rx * 1.3, ai.z + rz * 1.3, time)
  const hL = waveHeight(ai.x - rx * 1.3, ai.z - rz * 1.3, time)
  const turn = (ai.heading - prevHeading) / Math.max(dt, 0.001)
  const pitchTarget = -Math.atan2(hF - hB, 3.4) * 0.8
  const rollTarget = Math.atan2(hR - hL, 2.8) * 0.8 - THREE.MathUtils.clamp(turn * 0.11, -0.22, 0.22)
  ai.pitch += (pitchTarget - ai.pitch) * Math.min(1, dt * 4)
  ai.roll += (rollTarget - ai.roll) * Math.min(1, dt * 4)

  if (wrapped) {
    ai.lap++
    if (ai.lap > 3) {
      ai.lap = 3
      ai.finished = true
      ai.finishTime = raceTime
      ai.speed = 0
    }
  }

  ai.boat.update(dt, time, {
    x: ai.x, y: ai.y, z: ai.z, heading: ai.heading, speed: ai.speed,
    steer: THREE.MathUtils.clamp(turn * 0.4, -1, 1), airborne: false, throttle: 1, boosting: false
  })
}

/* ------------------------------------------------------------------ */
/* camera                                                              */
/* ------------------------------------------------------------------ */
function updateCamera (dt) {
  if (state === 'menu' || (state === 'finished' && finishShown)) {
    introOrbit += dt * 0.13
    const radius = state === 'menu' ? 15.5 : 10.5
    const orbitY = state === 'menu' ? 5.4 : 4.4
    camIdeal.set(
      player.x + Math.sin(introOrbit) * radius,
      orbitY + waveHeight(player.x, player.z, time) * 0.5,
      player.z + Math.cos(introOrbit) * radius
    )
    camera.position.lerp(camIdeal, 1 - Math.exp(-dt * 1.6))
    if (state === 'menu') {
      // bias the hero boat to the right and low so the title lockup can breathe
      dummyVec.subVectors(new THREE.Vector3(player.x, 1, player.z), camera.position).setY(0).normalize()
      const rightX = -dummyVec.z
      const rightZ = dummyVec.x
      lookAtTarget.set(player.x - rightX * 3.4, 2.5, player.z - rightZ * 3.4)
    } else {
      lookAtTarget.set(player.x, 1.35 + player.y * 0.2, player.z)
    }
    smoothLook.lerp(lookAtTarget, 1 - Math.exp(-dt * 2.2))
    camera.lookAt(smoothLook)
    camera.fov += (58 - camera.fov) * Math.min(1, dt * 2)
    camera.updateProjectionMatrix()
    return
  }

  const p = player
  const fx = Math.sin(p.heading)
  const fz = Math.cos(p.heading)
  const rx = fz
  const rz = -fx
  const speedRatio = Math.min(1, Math.abs(p.speed) / 40)
  const dist = 8.4 + speedRatio * 3.2 + p.boost * 1.3
  const height = 3.25 + speedRatio * 0.9
  const lateral = -input.steer * 1.7 - p.roll * 8
  camIdeal.set(
    p.x - fx * dist + rx * lateral,
    p.y + height,
    p.z - fz * dist + rz * lateral
  )
  const minY = waveHeight(camIdeal.x, camIdeal.z, time) + 1.2
  if (camIdeal.y < minY) camIdeal.y = minY

  const follow = 1 - Math.exp(-dt * 3.9)
  camera.position.lerp(camIdeal, follow)

  lookAtTarget.set(
    p.x + fx * 7.5 + rx * input.steer * 1.6,
    p.y + 1.05,
    p.z + fz * 7.5 + rz * input.steer * 1.6
  )
  smoothLook.lerp(lookAtTarget, 1 - Math.exp(-dt * 5.2))
  camera.lookAt(smoothLook)

  const bank = -input.steer * 0.045 - p.roll * 0.16
  camera.rotateZ(bank)

  if (cameraShake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * cameraShake
    camera.position.y += (Math.random() - 0.5) * cameraShake
    camera.position.z += (Math.random() - 0.5) * cameraShake
    cameraShake *= Math.exp(-dt * 5.5)
  } else {
    cameraShake = 0
  }

  const targetFov = 64 + p.boost * 11 + speedRatio * 2.5
  if (Math.abs(camera.fov - targetFov) > 0.01) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3.2)
    camera.updateProjectionMatrix()
  }
}

/* ------------------------------------------------------------------ */
/* HUD + minimap                                                       */
/* ------------------------------------------------------------------ */
function updateHud (dt) {
  hudTimer -= dt
  if (hudTimer > 0) return
  hudTimer = 1 / 15

  const standings = computeStandings()
  position = standings.findIndex(r => r.isPlayer) + 1
  setPositionHud(position)
  ui.lapNum.textContent = Math.min(3, player.lap)
  const currentLap = state === 'racing' ? raceTime - player.lapStartTime : 0
  ui.lapTime.textContent = formatTime(state === 'finished' ? lastLapTime || currentLap : currentLap)
  ui.totalTime.textContent = formatTime(raceTime)
  ui.bestTime.textContent = formatTime(bestLap !== Infinity ? bestLap : NaN)
  ui.speed.textContent = Math.round(Math.abs(player.speed) * 3.6)
  const pct = Math.round(player.nitro)
  ui.nitroPct.textContent = `${pct}%`
  ui.nitroFill.style.width = `${pct}%`
  ui.nitroFill.style.background = player.boosting
    ? 'linear-gradient(90deg,#ffd166,#fff3b0)'
    : 'linear-gradient(90deg,#2fb8ff,#6ff3e4)'
  ui.nitroRing.style.transform = `rotate(${-40 + (100 - pct) * 3.6}deg)`
  ui.nitroRing.style.borderTopColor = pct > 20 ? 'rgba(255,201,100,.7)' : 'rgba(255,90,60,.8)'
  ui.offCourse.classList.toggle('show', player.offCourse)
}

function drawMinimap () {
  const w = ui.minimap.width
  const h = ui.minimap.height
  const pad = 34
  const ctx = mapCtx

  ctx.clearRect(0, 0, w, h)
  const bg = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7)
  bg.addColorStop(0, 'rgba(17,78,88,.55)')
  bg.addColorStop(1, 'rgba(2,24,32,.12)')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // bounds
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (const [x, z] of course.mapPoints) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
  }
  const spanX = maxX - minX
  const spanZ = maxZ - minZ
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ)
  const cx = (minX + maxX) / 2
  const cz = (minZ + maxZ) / 2
  const toMap = (x, z) => [w / 2 + (x - cx) * scale, h / 2 + (z - cz) * scale]

  // course ribbon
  ctx.beginPath()
  course.mapPoints.forEach(([x, z], i) => {
    const [mx, my] = toMap(x, z)
    if (i === 0) ctx.moveTo(mx, my)
    else ctx.lineTo(mx, my)
  })
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgba(111,243,228,.13)'
  ctx.lineWidth = 15
  ctx.stroke()
  ctx.strokeStyle = 'rgba(145,255,246,.58)'
  ctx.lineWidth = 2.5
  ctx.stroke()

  // gate lights
  for (let i = 0; i < course.gates.length; i++) {
    const g = course.gates[i]
    const s = course.sampleAt(g.t)
    const [mx, my] = toMap(s.x, s.z)
    ctx.beginPath()
    ctx.arc(mx, my, i === 0 ? 5 : 3.1, 0, Math.PI * 2)
    ctx.fillStyle = i === 0 ? '#ffd166' : 'rgba(111,243,228,.8)'
    ctx.fill()
  }

  // pickups
  for (const pickup of course.pickups) {
    if (!pickup.active) continue
    const [mx, my] = toMap(pickup.x, pickup.z)
    ctx.beginPath()
    ctx.arc(mx, my, 3.2, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(104,220,255,.95)'
    ctx.shadowColor = '#60ddff'
    ctx.shadowBlur = 8
    ctx.fill()
    ctx.shadowBlur = 0
  }

  // boats
  const drawBoat = (r, color, isPlayer, heading) => {
    const [mx, my] = toMap(r.x, r.z)
    ctx.save()
    ctx.translate(mx, my)
    ctx.rotate(-heading + Math.PI)
    if (isPlayer) {
      ctx.shadowColor = '#7cfff2'
      ctx.shadowBlur = 12
    }
    ctx.beginPath()
    ctx.moveTo(0, -8)
    ctx.lineTo(5.2, 6)
    ctx.lineTo(0, 3.6)
    ctx.lineTo(-5.2, 6)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = isPlayer ? '#ffffff' : 'rgba(0,15,20,.5)'
    ctx.stroke()
    ctx.restore()
  }

  for (const ai of aiRacers) drawBoat(ai, ai.color, false, ai.heading)
  drawBoat(player, player.color, true, player.heading)
}

/* ------------------------------------------------------------------ */
/* countdown / race frame                                              */
/* ------------------------------------------------------------------ */
function updateCountdown (dt) {
  countdownElapsed += dt
  if (state === 'countdown') {
    let value = 0
    if (countdownElapsed < 1) value = 3
    else if (countdownElapsed < 2) value = 2
    else if (countdownElapsed < 3) value = 1
    else value = 0

    if (value !== countdownNumber) {
      countdownNumber = value
      if (value > 0) {
        showCountdown(String(value))
        audio.countdownTick(false)
        course.setStartLights('red')
      } else {
        showCountdown('GO!')
        audio.countdownTick(true)
        course.setStartLights('go')
        state = 'racing'
        raceTime = 0
        player.lapStartTime = 0
        input.enabled = true
        countdownHide = 0.9
        showMessage('<span class="accent">GO!</span>', 0.8)
        for (const ai of aiRacers) ai.speed = 2
        player.speed = 3
      }
    }
  } else if (countdownHide > 0) {
    countdownHide -= dt
    if (countdownHide <= 0) ui.countdown.classList.add('hidden')
  }
}

/* ------------------------------------------------------------------ */
/* main loop                                                           */
/* ------------------------------------------------------------------ */
const clock = new THREE.Clock()
let firstFrame = true

function animate () {
  requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  time += dt
  elapsedTotal += dt
  frameCount++

  // adaptive quality (only during play so screenshots stay crisp)
  if (state === 'racing' || state === 'finished') {
    perfTime += dt
    perfFrames++
    if (perfTime > 3) {
      const fps = perfFrames / perfTime
      if (fps < 49 && qualityLevel > 0) {
        qualityLevel--
        reflectionEvery = qualityLevel === 1 ? 2 : 3
        applyRenderSize()
      }
      perfTime = 0
      perfFrames = 0
    }
  }

  input.update(dt)
  audio.update(Math.abs(player.speed), player.throttle, player.boosting, player.airborne)

  if (state === 'countdown') {
    updateCountdown(dt)
    // boats bob on the swell while the lights count down
    player.y = waveHeight(player.x, player.z, time) + 0.34
    playerBoat.update(dt, time, { ...player, throttle: 0, speed: 0, steer: 0, boosting: false })
    for (let i = 0; i < aiRacers.length; i++) {
      const ai = aiRacers[i]
      ai.y = waveHeight(ai.x, ai.z, time) + 0.34
      ai.boat.update(dt, time, { x: ai.x, y: ai.y, z: ai.z, heading: ai.heading, speed: 0, steer: 0, airborne: false, throttle: 0, boosting: false })
    }
  } else if (state === 'racing') {
    raceTime += dt
    updateCountdown(dt)
    updatePlayer(dt)
    for (let i = 0; i < aiRacers.length; i++) updateAI(aiRacers[i], dt, i)
  } else if (state === 'finished') {
    finishDelay += dt
    updateCountdown(dt)
    // idle drift with no throttle
    player.throttle *= 0.94
    player.boosting = false
    player.speed *= Math.exp(-0.55 * dt)
    playerBoat.update(dt, time, { ...player, throttle: 0, boosting: false })
    for (let i = 0; i < aiRacers.length; i++) updateAI(aiRacers[i], dt, i)
    if (!finishShown && finishDelay > 1.15) showFinish()
  } else {
    // menu: boats idle on the swell
    const fx = Math.sin(player.heading)
    const fz = Math.cos(player.heading)
    player.y = waveHeight(player.x, player.z, time) + 0.34
    const pTarget = -Math.atan2(
      waveHeight(player.x + fx * 1.8, player.z + fz * 1.8, time) - waveHeight(player.x - fx * 1.8, player.z - fz * 1.8, time), 3.6
    ) * 0.55
    const rTarget = Math.atan2(
      waveHeight(player.x + fz * 1.4, player.z - fx * 1.4, time) - waveHeight(player.x - fz * 1.4, player.z + fx * 1.4, time), 2.8
    ) * 0.55
    player.pitch += (pTarget - player.pitch) * Math.min(1, dt * 2.4)
    player.roll += (rTarget - player.roll) * Math.min(1, dt * 2.4)
    playerBoat.update(dt, time, { ...player, throttle: 0, speed: 0, steer: 0, boosting: false })

    for (let i = 0; i < aiRacers.length; i++) {
      const ai = aiRacers[i]
      ai.y = waveHeight(ai.x, ai.z, time) + 0.34
      ai.pitch += (-Math.sin(time * 0.8 + i) * 0.02 - ai.pitch) * Math.min(1, dt * 2)
      ai.roll += (Math.sin(time * 0.6 + i) * 0.03 - ai.roll) * Math.min(1, dt * 2)
      ai.boat.update(dt, time, { x: ai.x, y: ai.y, z: ai.z, heading: ai.heading, speed: 0, steer: 0, airborne: false, throttle: 0, boosting: false })
    }
  }

  if (state === 'racing' || state === 'finished') {
    // keep the idle AI on their marks during countdown rather than floating away
  }

  course.update(time, dt)
  environment.update(dt)
  sky.material.uniforms.uTime.value = time
  spray.update(dt)

  if (!debugCameraLock) updateCamera(dt)
  ocean.update(time)
  const shouldReflect = state === 'menu' || state === 'countdown' || (frameCount % reflectionEvery === 0)
  if (shouldReflect) ocean.renderReflection(reflectionHidden)

  updateRaceMessage(dt)
  updateHud(dt)
  mapTimer -= dt
  if (mapTimer <= 0) {
    mapTimer = 0.09
    drawMinimap()
  }

  renderer.render(scene, camera)

  if (firstFrame) {
    firstFrame = false
    setTimeout(() => ui.loading.classList.add('done'), 220)
  }
}

/* menu idle race reset, then boot */
resetRace()
state = 'menu'
for (const ai of aiRacers) ai.boat.setVisible(false)
input.enabled = false
camera.position.set(player.x - Math.sin(player.heading) * 12, 6.2, player.z - Math.cos(player.heading) * 12)
smoothLook.set(player.x, 1.4, player.z)
camera.lookAt(smoothLook)
updateHud(0)
animate()

// Small debug surface used by capture tooling.
window.__tidebreaker = {
  get state () { return state },
  get player () { return player },
  get position () { return position },
  scene, camera, renderer, playerBoat, aiRacers, ocean, course,
  start: startGame,
  restart: restartRace,
  debugReflection (on) { ocean.material.uniforms.uDebugReflection.value = on ? 1 : 0 },
  lockCamera (on) { debugCameraLock = on },
  setQuality (level) {
    qualityLevel = THREE.MathUtils.clamp(level, 0, 2)
    reflectionEvery = qualityLevel >= 2 ? 1 : qualityLevel === 1 ? 2 : 3
    applyRenderSize()
  }
}
