import { LEVEL_SPECS } from './levels.js';
import {
  buildLevel, resetRun, stepRun, START_X, STEP, PLAYER_H,
} from './engine.js';
import { Renderer, rgba, mix } from './render.js';
import { SoundEngine } from './audio.js';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

const app = $('app');
const canvas = $('game');
const menuEl = $('menu');
const pauseEl = $('pause');
const winEl = $('win');
const hudEl = $('hud');
const flashEl = $('flash');
const toastEl = $('toast');
const levelSelect = $('level-select');
const progressFill = $('progress-fill');
const progressPctEl = $('progress-pct');
const bestPctEl = $('best-pct');
const bestMarker = $('best-marker');
const hudLevelName = $('hud-level-name');
const hudAttempt = $('hud-attempt');
const coinEls = [...document.querySelectorAll('#coin-row .coin')];
const pauseStats = $('pause-stats');
const winStats = $('win-stats');
const winTitle = $('win-title');
const winKicker = $('win-kicker');
const winPct = $('win-pct');
const toggleMusic = $('toggle-music');
const toggleSfx = $('toggle-sfx');
const btnNext = $('btn-next');

const SAVE_KEY = 'geometry-dash-neon-v1';

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        return { best: s.best || {}, music: s.music !== false, sfx: s.sfx !== false };
      }
    }
  } catch (err) {
    // private mode / disabled storage
  }
  return { best: {}, music: true, sfx: true };
}

const save = loadSave();
const levels = LEVEL_SPECS.map((spec) => buildLevel(spec));
const sound = new SoundEngine();
sound.musicOn = save.music;
sound.sfxOn = save.sfx;

const state = {
  screen: 'menu',
  levelIndex: 0,
  level: null,
  run: null,
  attempts: 1,
  acc: 0,
  deathTimer: 0,
  winTimer: 0,
  shake: 0,
  flash: 0,
  particles: [],
  trailTimer: 0,
  input: { jump: false },
  demoTime: 0,
  menuIndex: 0,
  lastPct: -1,
  hudCoins: -1,
  hudAttempt: -1,
  winShown: false,
};

const renderer = new Renderer(canvas);
const cardRefs = [];
let toastTimer = null;
let lastTs = 0;

// ---------------------------------------------------------------- helpers
function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function progressPct(run) {
  const denom = run.level.length - 2.2 - START_X;
  return clamp(((run.x - START_X) / denom) * 100, 0, 100);
}

function formatTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (err) {
    // ignore
  }
}

function applyPalette(p) {
  app.style.setProperty('--accent', p.accent);
  app.style.setProperty('--accent2', p.accent2);
  app.style.setProperty('--glow', rgba(p.accent, 0.55));
}

function showToast(text, ms = 1400, accent = false) {
  toastEl.textContent = text;
  toastEl.classList.toggle('accent', accent);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

function stat(label, value) {
  return `<div class="stat"><span>${label}</span><b>${value}</b></div>`;
}

function saveBest(pct, coins, won) {
  if (!state.level) return;
  const id = state.level.id;
  const b = save.best[id] || { pct: 0, coins: [false, false, false], wins: 0 };
  b.coins = b.coins || [false, false, false];
  b.pct = Math.max(b.pct || 0, clamp(pct, 0, 100));
  if (coins) {
    for (const c of coins) b.coins[c] = true;
  }
  if (won) {
    b.wins = (b.wins || 0) + 1;
    b.pct = 100;
  }
  save.best[id] = b;
  persist();
  refreshCards();
}

// ---------------------------------------------------------------- menu cards
function buildCards() {
  levelSelect.innerHTML = '';
  cardRefs.length = 0;
  LEVEL_SPECS.forEach((spec, i) => {
    const b = save.best[spec.id] || { pct: 0, coins: [] };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level-card';
    btn.style.setProperty('--card-accent', spec.palette.accent);
    const dots = Array.from({ length: 5 }, (_, k) => `<i class="${k < spec.difficulty ? 'on' : ''}"></i>`).join('');
    const coinHtml = [0, 1, 2]
      .map((k) => `<i class="${b.coins && b.coins[k] ? 'on' : ''}"></i>`)
      .join('');
    btn.innerHTML = `
      <div class="card-top">
        <span class="card-index">LEVEL ${String(i + 1).padStart(2, '0')}</span>
        <span class="card-diff">${dots}</span>
      </div>
      <h3 class="card-name">${spec.name}</h3>
      <div class="card-sub">${spec.subtitle.toUpperCase()}</div>
      <div class="card-best">
        <div class="card-best-bar"><div class="card-best-fill" style="width:${clamp(b.pct || 0, 0, 100)}%"></div></div>
        <div class="card-best-meta">
          <span>BEST <b>${Math.floor(b.pct || 0)}%</b></span>
          <span class="card-coins">${coinHtml}</span>
        </div>
      </div>
      <span class="card-play" aria-hidden="true">▶</span>
    `;
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.sfx('ui');
      startLevel(i);
    });
    levelSelect.appendChild(btn);
    cardRefs.push({
      fill: btn.querySelector('.card-best-fill'),
      best: btn.querySelector('.card-best-meta b'),
      coins: [...btn.querySelectorAll('.card-coins i')],
    });
  });
}

function refreshCards() {
  LEVEL_SPECS.forEach((spec, i) => {
    const ref = cardRefs[i];
    if (!ref) return;
    const b = save.best[spec.id] || { pct: 0, coins: [] };
    ref.fill.style.width = `${clamp(b.pct || 0, 0, 100)}%`;
    ref.best.textContent = `${Math.floor(b.pct || 0)}%`;
    ref.coins.forEach((el, k) => el.classList.toggle('on', !!(b.coins && b.coins[k])));
  });
}

// ---------------------------------------------------------------- hud
function updateHud(force = false) {
  const run = state.run;
  if (!run || !state.level) return;
  const pct = progressPct(run);
  const ip = Math.floor(pct);
  if (force || ip !== state.lastPct) {
    progressFill.style.width = `${pct.toFixed(2)}%`;
    progressPctEl.textContent = `${ip}%`;
    state.lastPct = ip;
  }
  if (force) {
    const b = save.best[state.level.id] || { pct: 0 };
    hudLevelName.textContent = state.level.name;
    hudAttempt.textContent = `ATTEMPT ${state.attempts}`;
    state.hudAttempt = state.attempts;
    bestPctEl.textContent = `BEST ${Math.floor(b.pct || 0)}%`;
    bestMarker.style.left = `${clamp(b.pct || 0, 0, 100)}%`;
  }
  if (force || state.hudCoins !== run.coins.size) {
    coinEls.forEach((el, i) => el.classList.toggle('got', run.coins.has(i)));
    state.hudCoins = run.coins.size;
  }
}

// ---------------------------------------------------------------- transitions
function startLevel(index) {
  const spec = LEVEL_SPECS[index];
  const level = levels[index];
  state.levelIndex = index;
  state.menuIndex = index;
  state.level = level;
  state.run = resetRun(level);
  state.attempts = 1;
  state.acc = 0;
  state.deathTimer = 0;
  state.winTimer = 0;
  state.shake = 0;
  state.flash = 0;
  state.particles = [];
  state.trailTimer = 0;
  state.input.jump = false;
  state.lastPct = -1;
  state.hudCoins = -1;
  state.hudAttempt = -1;
  state.winShown = false;
  state.screen = 'playing';

  applyPalette(spec.palette);
  menuEl.classList.add('hidden');
  pauseEl.classList.add('hidden');
  winEl.classList.add('hidden');
  hudEl.classList.remove('hidden');

  sound.unlock();
  sound.startMusic(level);
  document.activeElement?.blur?.();
  updateHud(true);
  showToast(`${spec.name} — ${spec.subtitle}`, 1700, true);
}

function restart() {
  if (!state.level) return;
  state.attempts += 1;
  state.run = resetRun(state.level);
  state.acc = 0;
  state.deathTimer = 0;
  state.winTimer = 0;
  state.shake = 0;
  state.flash = 0;
  state.particles = [];
  state.trailTimer = 0;
  state.input.jump = false;
  state.lastPct = -1;
  state.hudCoins = -1;
  state.hudAttempt = -1;
  state.winShown = false;
  state.screen = 'playing';
  pauseEl.classList.add('hidden');
  winEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  sound.startMusic(state.level);
  updateHud(true);
  showToast(`ATTEMPT ${state.attempts}`, 900, true);
}

function pauseGame() {
  if (state.screen !== 'playing') return;
  state.screen = 'paused';
  state.input.jump = false;
  const run = state.run;
  pauseStats.innerHTML =
    stat('ATTEMPT', state.attempts) +
    stat('PROGRESS', `${Math.floor(progressPct(run))}%`) +
    stat('COINS', `${run.coins.size}/3`);
  pauseEl.classList.remove('hidden');
}

function resumeGame() {
  if (state.screen !== 'paused') return;
  state.screen = 'playing';
  state.acc = 0;
  lastTs = performance.now();
  pauseEl.classList.add('hidden');
  sound.unlock();
}

function quitToMenu() {
  state.screen = 'menu';
  state.level = null;
  state.run = null;
  state.input.jump = false;
  sound.stopMusic();
  pauseEl.classList.add('hidden');
  winEl.classList.add('hidden');
  hudEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
  applyPalette(LEVEL_SPECS[0].palette);
  refreshCards();
  updateHud(true);
}

function showWinOverlay() {
  if (!state.level || state.screen === 'win') return;
  state.screen = 'win';
  state.winShown = true;
  const run = state.run;
  const spec = LEVEL_SPECS[state.levelIndex];
  const isLast = state.levelIndex === LEVEL_SPECS.length - 1;
  const coins = run.coins.size;
  winKicker.textContent = coins >= 3 ? 'PERFECT CLEAR' : isLast ? 'ALL LEVELS CLEAR' : 'LEVEL COMPLETE';
  winTitle.textContent = spec.name;
  winPct.textContent = '100%';
  winStats.innerHTML =
    stat('ATTEMPTS', state.attempts) +
    stat('TIME', formatTime(run.time)) +
    stat('COINS', `${coins}/3`);
  btnNext.textContent = isLast ? 'PLAY AGAIN' : 'NEXT LEVEL';
  btnNext.dataset.mode = isLast ? 'replay' : 'next';
  winEl.classList.remove('hidden');
}

// ---------------------------------------------------------------- audio toggles
function syncAudioButtons() {
  toggleMusic.setAttribute('aria-pressed', String(!!save.music));
  toggleSfx.setAttribute('aria-pressed', String(!!save.sfx));
  sound.setMusic(!!save.music);
  sound.setSfx(!!save.sfx);
}

function toggleMute() {
  const turnOn = !(save.music || save.sfx);
  save.music = turnOn;
  save.sfx = turnOn;
  persist();
  syncAudioButtons();
  showToast(turnOn ? 'SOUND ON' : 'MUTED', 800);
}

// ---------------------------------------------------------------- input
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW', 'KeyZ']);

function bindEvents() {
  window.addEventListener('keydown', (e) => {
    if (JUMP_KEYS.has(e.code)) {
      e.preventDefault();
      sound.unlock();
      if (e.repeat) return;
      if (state.screen === 'menu') {
        startLevel(state.menuIndex || 0);
        return;
      }
      if (state.screen === 'playing') {
        state.input.jump = true;
        return;
      }
      if (state.screen === 'dead') {
        state.deathTimer = Math.min(state.deathTimer, 0.12);
        return;
      }
      if (state.screen === 'win' || state.screen === 'won') {
        startLevel((state.levelIndex + 1) % LEVEL_SPECS.length);
        return;
      }
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (state.screen === 'playing') pauseGame();
      else if (state.screen === 'paused') resumeGame();
    }
    if (e.code === 'KeyR') {
      if (state.screen === 'playing' || state.screen === 'paused' || state.screen === 'dead') {
        e.preventDefault();
        pauseEl.classList.add('hidden');
        restart();
      }
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      toggleMute();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (JUMP_KEYS.has(e.code)) state.input.jump = false;
  });

  const press = (e) => {
    e.preventDefault();
    sound.unlock();
    if (state.screen === 'playing') {
      state.input.jump = true;
      if (e.pointerId !== undefined && canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
    } else if (state.screen === 'dead') {
      state.deathTimer = Math.min(state.deathTimer, 0.12);
    }
  };
  canvas.addEventListener('pointerdown', press, { passive: false });
  canvas.addEventListener('pointerup', () => { state.input.jump = false; });
  window.addEventListener('pointerup', () => { state.input.jump = false; });
  window.addEventListener('pointercancel', () => { state.input.jump = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === 'playing') pauseGame();
  });
  window.addEventListener('blur', () => {
    state.input.jump = false;
    if (state.screen === 'playing') pauseGame();
  });

  $('btn-pause').addEventListener('click', () => pauseGame());
  $('btn-play').addEventListener('click', () => {
    sound.unlock();
    sound.sfx('ui');
    startLevel(state.menuIndex || 0);
  });
  $('btn-resume').addEventListener('click', () => resumeGame());
  $('btn-restart').addEventListener('click', () => {
    pauseEl.classList.add('hidden');
    restart();
  });
  $('btn-quit').addEventListener('click', () => quitToMenu());

  btnNext.addEventListener('click', () => {
    if (btnNext.dataset.mode === 'replay') restart();
    else startLevel((state.levelIndex + 1) % LEVEL_SPECS.length);
  });
  $('btn-replay').addEventListener('click', () => restart());
  $('btn-menu').addEventListener('click', () => quitToMenu());

  toggleMusic.addEventListener('click', () => {
    save.music = !save.music;
    persist();
    syncAudioButtons();
    sound.sfx('ui');
  });
  toggleSfx.addEventListener('click', () => {
    save.sfx = !save.sfx;
    persist();
    syncAudioButtons();
    sound.sfx('ui');
  });

  const onResize = () => renderer.resize();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(canvas);
}

// ---------------------------------------------------------------- particles
function updateParticles(dt) {
  const list = state.particles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= (p.gravity || 0) * dt;
    p.rot = (p.rot || 0) + (p.spin || 0) * dt;
  }
  if (list.length > 540) list.splice(0, list.length - 540);
}

function addParticle(p) {
  if (state.particles.length > 540) return;
  state.particles.push(p);
}

function spawnTrail() {
  const run = state.run;
  if (!run) return;
  const pal = state.level.palette;
  const ship = run.mode === 'ship';
  const count = ship ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const life = 0.22 + Math.random() * 0.22;
    addParticle({
      x: run.x - (ship ? 0.55 : 0.3) - Math.random() * 0.2,
      y: run.y + 0.42 + (Math.random() - 0.5) * (ship ? 0.5 : 0.34),
      vx: -2 - Math.random() * 2.6,
      vy: (Math.random() - 0.5) * 0.7,
      gravity: 0,
      life,
      max: life,
      size: 0.06 + Math.random() * 0.13,
      color: Math.random() < 0.26 ? pal.accent2 : pal.accent,
      shape: 'rect',
    });
  }
}

function spawnDemoTrail(camX, y) {
  const pal = LEVEL_SPECS[0].palette;
  const life = 0.3;
  addParticle({
    x: camX + renderer.viewW * 0.3 - 0.35,
    y: y + 0.4 + (Math.random() - 0.5) * 0.3,
    vx: -2.4 - Math.random() * 2,
    vy: (Math.random() - 0.5) * 0.6,
    gravity: 0,
    life,
    max: life,
    size: 0.07 + Math.random() * 0.12,
    color: Math.random() < 0.25 ? pal.accent2 : pal.accent,
    shape: 'rect',
  });
}

function spawnDust(x, y, pal) {
  for (let i = 0; i < 7; i++) {
    const life = 0.24 + Math.random() * 0.22;
    addParticle({
      x: x + (Math.random() - 0.5) * 0.6,
      y: y + 0.05,
      vx: -1 - Math.random() * 2.4,
      vy: 0.6 + Math.random() * 2,
      gravity: 9,
      life,
      max: life,
      size: 0.06 + Math.random() * 0.1,
      color: Math.random() < 0.4 ? '#ffffff' : pal.accent,
      shape: 'rect',
    });
  }
}

function spawnSparks(x, y, pal, color, count, speed = 6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU;
    const sp = 1.5 + Math.random() * speed;
    const life = 0.28 + Math.random() * 0.4;
    addParticle({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      gravity: 5,
      life,
      max: life,
      size: 0.05 + Math.random() * 0.13,
      color: Math.random() < 0.3 ? '#ffffff' : color || pal.accent,
      shape: Math.random() < 0.5 ? 'circle' : 'rect',
    });
  }
}

function spawnRing(x, y, pal) {
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const life = 0.32 + Math.random() * 0.2;
    addParticle({
      x,
      y,
      vx: Math.cos(a) * 4.2,
      vy: Math.sin(a) * 4.2,
      gravity: 0,
      life,
      max: life,
      size: 0.07 + Math.random() * 0.08,
      color: i % 3 === 0 ? pal.accent2 : pal.accent,
      shape: 'circle',
    });
  }
}

function spawnDeathBurst() {
  const run = state.run;
  if (!run) return;
  const pal = state.level.palette;
  for (let i = 0; i < 54; i++) {
    const a = Math.random() * TAU;
    const sp = 2 + Math.random() * 10;
    const life = 0.45 + Math.random() * 0.75;
    addParticle({
      x: run.x,
      y: run.y + PLAYER_H / 2,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      gravity: 15,
      life,
      max: life,
      size: 0.08 + Math.random() * 0.22,
      color: [pal.accent, pal.accent2, '#ffffff', '#ffe14a'][Math.floor(Math.random() * 4)],
      shape: Math.random() < 0.45 ? 'circle' : 'rect',
      rot: Math.random() * TAU,
      spin: (Math.random() - 0.5) * 12,
    });
  }
}

function spawnConfetti() {
  const run = state.run;
  if (!run) return;
  const pal = state.level.palette;
  for (let i = 0; i < 90; i++) {
    const life = 1.4 + Math.random() * 1.2;
    addParticle({
      x: run.x - 1 + (Math.random() - 0.5) * 10,
      y: 1.5 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 5,
      vy: 2 + Math.random() * 5,
      gravity: 7,
      life,
      max: life,
      size: 0.08 + Math.random() * 0.16,
      color: [pal.accent, pal.accent2, '#ffffff', '#ffe14a'][Math.floor(Math.random() * 4)],
      shape: 'rect',
      rot: Math.random() * TAU,
      spin: (Math.random() - 0.5) * 10,
    });
  }
}

// ---------------------------------------------------------------- events
function processEvents() {
  const run = state.run;
  if (!run) return;
  const pal = state.level.palette;
  for (const ev of run.events) {
    switch (ev.type) {
      case 'jump':
        sound.sfx('jump');
        break;
      case 'land':
        if (ev.speed > 4) {
          sound.sfx('land');
          spawnDust(ev.x, ev.y, pal);
        }
        break;
      case 'coin':
        sound.sfx('coin');
        spawnSparks(ev.x, ev.y, pal, '#ffe14a', 18, 5);
        state.flash = Math.max(state.flash, 0.12);
        showToast(`COIN ${run.coins.size}/3`, 1000);
        break;
      case 'pad':
        sound.sfx('pad');
        spawnSparks(ev.x, ev.y + 0.2, pal, '#ffe14a', 16, 7);
        state.shake = Math.max(state.shake, 0.18);
        break;
      case 'orb':
        sound.sfx('orb');
        spawnRing(ev.x, ev.y, pal);
        break;
      case 'portal':
        sound.sfx('portal');
        spawnRing(ev.x, ev.y + 0.4, pal);
        state.flash = Math.max(state.flash, 0.22);
        state.shake = Math.max(state.shake, 0.24);
        showToast(ev.kind === 'ship' ? 'SHIP MODE' : 'CUBE MODE', 950);
        break;
      case 'death':
        onDeath();
        break;
      case 'win':
        onWin();
        break;
      default:
        break;
    }
  }
  run.events.length = 0;
}

function onDeath() {
  if (state.screen !== 'playing') return;
  state.screen = 'dead';
  state.deathTimer = 0.95;
  state.shake = 0.8;
  state.flash = 0.6;
  saveBest(progressPct(state.run), state.run.coins, false);
  spawnDeathBurst();
  sound.sfx('death');
  if (navigator.vibrate) navigator.vibrate(55);
  updateHud(true);
}

function onWin() {
  if (state.screen !== 'playing') return;
  state.screen = 'won';
  state.winTimer = 0.95;
  state.shake = 0.32;
  state.flash = 0.18;
  saveBest(100, state.run.coins, true);
  sound.sfx('win');
  spawnConfetti();
  updateHud(true);
}

// ---------------------------------------------------------------- update / render
function update(dt) {
  state.demoTime += dt;
  if (state.screen !== 'paused') updateParticles(dt);
  state.shake = Math.max(0, state.shake - dt * 1.7);
  state.flash = Math.max(0, state.flash - dt * 2.5);
  flashEl.style.opacity = (state.flash * 0.55).toFixed(3);

  if (state.screen === 'playing') {
    state.acc += dt;
    let guard = 0;
    while (state.acc >= STEP && guard < 16) {
      stepRun(state.run, state.input, STEP);
      state.acc -= STEP;
      guard += 1;
      if (state.run.dead || state.run.win) break;
    }
    processEvents();

    if (state.screen === 'playing') {
      state.trailTimer -= dt;
      if (state.trailTimer <= 0) {
        spawnTrail();
        state.trailTimer = state.run.mode === 'ship' ? 0.018 : 0.036;
      }
      updateHud();
    }
  } else if (state.screen === 'dead') {
    state.deathTimer -= dt;
    if (state.deathTimer <= 0) restart();
  } else if (state.screen === 'won') {
    state.winTimer -= dt;
    if (state.winTimer <= 0) showWinOverlay();
  } else if (state.screen === 'menu') {
    state.trailTimer -= dt;
    if (state.trailTimer <= 0) {
      const jumpT = state.demoTime % 1.7;
      const y = jumpT < 0.56 ? Math.max(0, 17.2 * jumpT - 31 * jumpT * jumpT) : 0;
      spawnDemoTrail(state.demoTime * 5.4, y);
      state.trailTimer = 0.045;
    }
  }
}

function render(time) {
  const screen = state.screen;
  const inWorld = !!state.level && (screen === 'playing' || screen === 'dead' || screen === 'paused' || screen === 'won' || screen === 'win');
  const palette = state.level ? state.level.palette : LEVEL_SPECS[0].palette;
  const level = state.level || levels[0];
  const run = state.run;
  const camX = inWorld && run ? run.x - (renderer.W * renderer.anchorX) / renderer.s : state.demoTime * 5.4;
  const bpm = state.level ? state.level.bpm : 138;
  const sceneTime = inWorld && run ? run.time : state.demoTime;
  const beat = (sceneTime * bpm) / 60;
  const pulse = Math.pow(1 - (beat % 1), 3);

  renderer.begin(palette, camX, state.shake);
  renderer.background(palette, camX, time, pulse);
  renderer.ceiling(palette);
  renderer.ground(palette, level, camX);

  if (inWorld && run) {
    renderer.drawLevel(level, run, palette, sceneTime);
    if (screen === 'dead') {
      const k = Math.max(0, state.deathTimer / 0.95);
      renderer.drawPlayer(run, palette, false, k * 0.45);
    } else {
      renderer.drawPlayer(run, palette, state.input.jump && screen === 'playing');
    }
    renderer.particles(state.particles);
  } else {
    renderer.demoObjects(camX, palette, time);
    const jumpT = state.demoTime % 1.7;
    const y = jumpT < 0.56 ? Math.max(0, 17.2 * jumpT - 31 * jumpT * jumpT) : 0;
    const rot = jumpT < 0.56 ? jumpT * 8.4 : 0;
    const px = renderer.W * 0.3;
    const py = renderer.sy(y + PLAYER_H / 2);
    renderer.drawCubeScreen(px, py, 0.84 * renderer.s, rot, palette, 1);
    renderer.particles(state.particles);
  }

  renderer.end();
}

function loop(ts) {
  requestAnimationFrame(loop);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!Number.isFinite(dt)) dt = 0;
  dt = clamp(dt, 0, 0.05);
  update(dt);
  render(ts / 1000);
}

// ---------------------------------------------------------------- boot
buildCards();
syncAudioButtons();
applyPalette(LEVEL_SPECS[0].palette);
bindEvents();
renderer.resize();
requestAnimationFrame(loop);

// Small read-only debug surface used by the automated smoke test.
window.__gd = { state, levels, save, startLevel, progressPct };
