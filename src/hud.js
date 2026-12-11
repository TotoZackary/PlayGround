import { COURSE_LENGTH, courseSamples, ISLANDS, GATE_FRACTIONS, pointAtDistance } from './course.js';

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor({ onStart, onRestart, onSound, onTeam, onTilt }) {
    this.onStart = onStart;
    this.onRestart = onRestart;
    this.onSound = onSound;
    this.onTeam = onTeam;
    this.onTilt = onTilt;

    this.el = {
      hud: $('hud'),
      start: $('startScreen'),
      finish: $('finish'),
      loading: $('loading'),
      loadFill: $('loadFill'),
      loadText: $('loadText'),
      speed: $('speed'),
      mph: $('mph'),
      rpm: $('rpm'),
      speedPath: $('speedPath'),
      boostFill: $('boostFill'),
      boostPct: $('boostPct'),
      boostBtn: $('boostBtn'),
      brakeBtn: $('brakeBtn'),
      throttleBtn: $('throttleBtn'),
      stick: $('stick'),
      stickKnob: $('stickKnob'),
      pos: $('pos'),
      lap: $('lap'),
      timer: $('timer'),
      gap: $('gap'),
      center: $('centerMsg'),
      toast: $('toast'),
      wake: $('wakeTag'),
      minimap: $('minimap'),
      gear: $('gearTag'),
      speedlines: $('speedlines'),
      tilt: $('tiltBtn'),
      sound: $('soundBtn'),
      finishPos: $('finishPos'),
      finishTime: $('finishTime'),
      finishLap: $('finishLap'),
      finishSpeed: $('finishSpeed'),
      againBtn: $('againBtn'),
      startBtn: $('startBtn'),
    };
    this.mapCtx = this.el.minimap.getContext('2d');
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.boostHeld = false;
    this.stickId = null;
    this.stickCenter = { x: 0, y: 0 };
    this.stickRadius = 44;
    this.keys = new Set();
    this.tiltMode = false;
    this.tiltSteer = 0;
    this.steerActive = false;
    this.soundOn = true;
    this.flashTimer = 0;
    this.toastTimer = 0;
    this.msgTimer = 0;
    this.topSpeed = 0;
    this.started = false;
    this.buildTickMarks();
    this.bindControls();
    this.bindKeyboard();
    this.bindMenu();
  }

  buildTickMarks() {
    const g = $('tickMarks');
    const cx = 120, cy = 122, r = 96;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const r0 = r - (i % 5 === 0 ? 11 : 6);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', cx + Math.cos(a) * r0);
      line.setAttribute('y1', cy + Math.sin(a) * r0);
      line.setAttribute('x2', cx + Math.cos(a) * (r + 0.5));
      line.setAttribute('y2', cy + Math.sin(a) * (r + 0.5));
      g.appendChild(line);
    }
  }

  bindMenu() {
    this.el.startBtn.addEventListener('click', () => {
      this.el.start.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.started = true;
      this.onStart && this.onStart();
    });
    document.querySelectorAll('.boat-card').forEach((card) => {
      card.addEventListener('click', () => {
        document.querySelectorAll('.boat-card').forEach((c) => c.classList.remove('active'));
        card.classList.add('active');
        this.onTeam && this.onTeam(Number(card.dataset.team));
      });
    });
    this.el.againBtn.addEventListener('click', () => {
      this.el.finish.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.onRestart && this.onRestart();
    });
    if ($('pauseBtn')) {
      $('pauseBtn').addEventListener('click', () => {
        this.onRestart && this.onRestart(true);
      });
    }
    this.el.sound.addEventListener('click', () => {
      this.soundOn = !this.soundOn;
      this.el.sound.classList.toggle('off', !this.soundOn);
      this.onSound && this.onSound(this.soundOn);
    });
    this.el.tilt.addEventListener('click', async () => {
      if (!this.tiltMode) {
        try {
          if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
            const res = await DeviceOrientationEvent.requestPermission();
            if (res !== 'granted') return;
          }
          window.addEventListener('deviceorientation', (e) => {
            if (e.gamma == null) return;
            this.tiltSteer = Math.max(-1, Math.min(1, (e.gamma - (screen.orientation?.angle === 90 ? 0 : 0)) / 26));
          });
          this.tiltMode = true;
          this.el.tilt.querySelector('span').textContent = '⇋';
          this.el.tilt.querySelector('small').textContent = 'TILT';
        } catch (e) { /* orientation unavailable */ }
      } else {
        this.tiltMode = false;
        this.tiltSteer = 0;
        this.el.tilt.querySelector('span').textContent = '↔';
        this.el.tilt.querySelector('small').textContent = 'STICK';
      }
      this.onTilt && this.onTilt(this.tiltMode);
    });
  }

  bindControls() {
    const stick = this.el.stick;
    const knob = this.el.stickKnob;
    const setStick = (e) => {
      const r = stick.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const max = r.width * 0.33;
      const len = Math.hypot(dx, dy);
      const cl = len > max ? max / len : 1;
      this.steer = Math.max(-1, Math.min(1, dx / max));
      this.steerActive = Math.abs(this.steer) > 0.04;
      knob.style.transform = `translate(${dx * cl}px, ${dy * cl * 0.25}px)`;
    };
    stick.addEventListener('pointerdown', (e) => {
      stick.setPointerCapture(e.pointerId);
      this.stickId = e.pointerId;
      this.stickCenter = { x: e.clientX, y: e.clientY };
      setStick(e);
      e.preventDefault();
    });
    stick.addEventListener('pointermove', (e) => {
      if (this.stickId === e.pointerId) setStick(e);
    });
    const releaseStick = () => {
      this.stickId = null;
      this.steer = 0;
      this.steerActive = false;
      knob.style.transform = 'translate(0,0)';
    };
    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);

    const bindHold = (el, on, off) => {
      el.addEventListener('pointerdown', (e) => {
        el.classList.add('active');
        el.setPointerCapture(e.pointerId);
        on();
        e.preventDefault();
      });
      const up = () => { el.classList.remove('active'); off(); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', (e) => { if (e.buttons === 0) return; });
    };
    bindHold(this.el.throttleBtn, () => { this.throttle = 1; }, () => { this.throttle = 0; });
    bindHold(this.el.boostBtn, () => { this.boostHeld = true; }, () => { this.boostHeld = false; });
    bindHold(this.el.brakeBtn, () => { this.brake = 1; }, () => { this.brake = 0; });
  }

  bindKeyboard() {
    const down = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'KeyR') this.onRestart && this.onRestart();
    };
    const up = (e) => this.keys.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', () => this.keys.clear());
  }

  getInput() {
    let steer = this.steer;
    if (this.tiltMode) steer = this.tiltSteer;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    const keyThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const pedal = this.throttle || keyThrottle;
    const brake = this.brake || this.keys.has('Space') || this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const boost = this.boostHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const active = this.stickId !== null || this.tiltMode && Math.abs(steer) > 0.04 ||
      ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].some((k) => this.keys.has(k));
    steer = Math.max(-1, Math.min(1, steer));
    return {
      steer: Math.abs(steer) < 0.06 ? 0 : steer,
      throttle: pedal ? 1 : 0.6,
      throttleManual: pedal,
      brake: !!brake,
      boost,
      steerActive: active,
    };
  }

  setLoading(pct, text) {
    if (this.el.loadFill) this.el.loadFill.style.width = Math.max(4, Math.min(100, pct)) + '%';
    if (text && this.el.loadText) this.el.loadText.textContent = text;
  }

  hideLoading() {
    this.el.loading.classList.add('done');
    setTimeout(() => this.el.loading.style.display = 'none', 700);
  }

  message(main, sub = '', duration = 1200) {
    const el = this.el.center;
    el.innerHTML = `${main}${sub ? `<span class="sub">${sub}</span>` : ''}`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  toast(text, duration = 1500) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.remove('show'), duration);
  }

  showFinish(stats) {
    this.el.finish.classList.remove('hidden');
    this.el.finishPos.textContent = stats.position + ordinal(stats.position);
    this.el.finishTime.textContent = fmt(stats.time);
    this.el.finishLap.textContent = stats.bestLap === Infinity ? '—' : fmt(stats.bestLap);
    this.el.finishSpeed.textContent = Math.round(stats.topSpeed) + ' KTS';
  }

  update(race, extra = {}) {
    const p = race.player;
    if (!p) return;
    const knots = p.speed * 1.94384;
    this.topSpeed = Math.max(this.topSpeed, knots);
    this.el.speed.textContent = Math.round(knots);
    this.el.mph.textContent = Math.round(p.speed * 2.23694) + ' MPH';
    this.el.speedPath.style.strokeDashoffset = String(302 * (1 - Math.min(1, knots / 150)));

    const rpm = p.airborne ? 'AIRBORNE' : knots < 3 ? 'IDLE' : `${Math.round(900 + knots * 36)} RPM`;
    this.el.rpm.textContent = rpm;

    this.el.boostFill.style.width = p.boost.toFixed(0) + '%';
    this.el.boostPct.textContent = Math.round(p.boost);
    this.el.boostBtn.classList.toggle('empty', p.boost < 4);
    this.el.boostBtn.classList.toggle('active', p.boosting);

    this.el.pos.textContent = race.position;
    const suffix = ordinal(race.position).replace(String(race.position), '');
    this.el.pos.nextElementSibling.textContent = suffix.toUpperCase();
    this.el.lap.textContent = Math.min(race.laps, Math.max(1, Math.floor(p.progress / COURSE_LENGTH) + 1));
    this.el.timer.textContent = fmt(race.elapsed);
    const gap = race.leader ? race.leader.progress - p.progress : 0;
    if (race.position === 1) this.el.gap.textContent = 'LEADING';
    else this.el.gap.textContent = `GAP +${Math.max(0, gap).toFixed(0)} M`;

    this.el.wake.classList.toggle('show', race.draft > 0.12 && p.speed > 12);
    const boosting = p.boosting;
    const speedRatio = p.speed / 70;
    this.el.speedlines.style.opacity = String(Math.min(0.55, speedRatio * 0.18 + (boosting ? 0.32 : 0)));

    let gear = 'AUTO THROTTLE';
    if (p.airborne) gear = 'AIRBORNE · CHARGE ' + Math.round(p.boost) + '%';
    else if (boosting) gear = 'NITRO ENGAGED';
    else if (extra.brake) gear = 'HYDRO BRAKE';
    else if (race.draft > 0.15) gear = 'WAKE TURBULENCE';
    this.el.gear.textContent = gear;

    if (extra.topSpeed !== undefined) this.topSpeed = Math.max(this.topSpeed, knots);
    this.drawMinimap(race, p);
  }

  drawMinimap(race, player) {
    const ctx = this.mapCtx;
    const W = 360;
    const scale = W / 1850;
    const cx = W / 2, cy = W / 2 - 6;
    const X = (x) => cx + x * scale;
    const Y = (z) => cy + z * scale;
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
    ctx.clip();

    // Ocean sheen.
    const grd = ctx.createRadialGradient(cx, cy * 0.8, 20, cx, cy, W * 0.55);
    grd.addColorStop(0, 'rgba(24,72,78,.42)');
    grd.addColorStop(1, 'rgba(2,14,18,.55)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, W);

    // Islands: soft shoals under a compact land silhouette.
    for (const isl of ISLANDS) {
      const r = isl.r * scale * 0.82;
      const g2 = ctx.createRadialGradient(X(isl.x), Y(isl.z), r * 0.2, X(isl.x), Y(isl.z), r * 1.3);
      g2.addColorStop(0, 'rgba(64,105,58,.55)');
      g2.addColorStop(0.6, 'rgba(37,68,44,.4)');
      g2.addColorStop(1, 'rgba(20,60,55,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(X(isl.x), Y(isl.z), r * 1.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(25,57,29,.74)';
      ctx.beginPath();
      ctx.arc(X(isl.x), Y(isl.z), Math.max(1.6, r), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(195,225,190,.24)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Course line: dark trench + luminous racing line.
    const trace = () => {
      ctx.beginPath();
      for (let i = 0; i <= courseSamples.length; i += 4) {
        const s = courseSamples[i % courseSamples.length];
        if (i === 0) ctx.moveTo(X(s.p.x), Y(s.p.z));
        else ctx.lineTo(X(s.p.x), Y(s.p.z));
      }
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    trace();
    ctx.strokeStyle = 'rgba(1,12,16,.62)';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = 'rgba(110,240,255,.6)';
    ctx.shadowBlur = 7;
    trace();
    ctx.strokeStyle = 'rgba(255,241,216,.95)';
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.restore();
    trace();
    ctx.strokeStyle = 'rgba(92,236,255,.68)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Start / finish bar.
    const st = pointAtDistance(0);
    const bar = 48;
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(X(st.p.x - st.side.x * bar), Y(st.p.z - st.side.z * bar));
    ctx.lineTo(X(st.p.x + st.side.x * bar), Y(st.p.z + st.side.z * bar));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,107,26,.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(st.p.x - st.side.x * bar), Y(st.p.z - st.side.z * bar));
    ctx.lineTo(X(st.p.x + st.side.x * bar), Y(st.p.z + st.side.z * bar));
    ctx.stroke();

    // Checkpoint ticks.
    for (let i = 0; i < GATE_FRACTIONS.length; i++) {
      const pt = pointAtDistance(GATE_FRACTIONS[i] * COURSE_LENGTH);
      const active = i === race.nextGate;
      ctx.fillStyle = active ? '#8ff9ff' : 'rgba(180,225,230,.35)';
      ctx.beginPath();
      ctx.arc(X(pt.p.x), Y(pt.p.z), active ? 5.4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = 'rgba(120,250,255,.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(X(pt.p.x), Y(pt.p.z), 10 + Math.sin(performance.now() * 0.006) * 2.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Faint bearing to the next gate.
    const nextPt = pointAtDistance(race.nextGate * COURSE_LENGTH).p;
    ctx.save();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(110,244,255,.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X(player.pos.x), Y(player.pos.z));
    ctx.lineTo(X(nextPt.x), Y(nextPt.z));
    ctx.stroke();
    ctx.restore();

    // Rivals, then player on top.
    for (const b of race.boats) {
      if (b === player) continue;
      ctx.fillStyle = '#' + b.color.toString(16).padStart(6, '0');
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(X(b.pos.x), Y(b.pos.z), 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const px = X(player.pos.x), py = Y(player.pos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.sin(player.yaw), -Math.cos(player.yaw)));
    ctx.shadowColor = '#ffcf9a';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffe6c6';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(6.6, 7.4);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6.6, 7.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.shadowBlur = 0;

    ctx.restore();
  }
}

export function fmt(t) {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const d = Math.floor((t * 10) % 10);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

export function ordinal(n) {
  const s = ['TH', 'ST', 'ND', 'RD'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
