import * as THREE from 'three';
import { makeSoftTexture, clamp } from './util.js';

const MAX = 900;

const pointVert = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aShade;
  varying float vAlpha;
  varying float vShade;
  void main() {
    vAlpha = aAlpha;
    vShade = aShade;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float pointSize = aSize * (150.0 / max(1.0, -mv.z));
    gl_PointSize = clamp(pointSize, 1.2, 24.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const pointFrag = /* glsl */ `
  varying float vAlpha;
  varying float vShade;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.06, d) * vAlpha;
    vec3 col = mix(vec3(0.76, 0.9, 0.92), vec3(1.0, 0.97, 0.9), vShade);
    gl_FragColor = vec4(col, a * 0.78);
  }
`;

export class SpraySystem {
  constructor(scene) {
    this.scene = scene;
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(MAX * 3);
    this.sizes = new Float32Array(MAX);
    this.alphas = new Float32Array(MAX);
    this.shades = new Float32Array(MAX);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.setAttribute('aShade', new THREE.BufferAttribute(this.shades, 1));
    geo.setDrawRange(0, 0);
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: pointVert,
      fragmentShader: pointFrag,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.particles = [];
    for (let i = 0; i < MAX; i++) {
      this.particles.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, maxLife: 1, shade: 0.5 });
    }
    this.cursor = 0;
    this.count = 0;
    this.mist = new THREE.Points(geo, this.mat);
    this.mist.visible = false;
  }

  emit(x, y, z, vx, vy, vz, life, size, shade = 0.6) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    const p = this.particles[i];
    p.life = life;
    p.maxLife = life;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.size = size;
    p.shade = shade;
  }

  bowSpray(boat, dt) {
    if (boat.speed < 12) return;
    const rate = Math.min(70, boat.speed * 1.1) * (boat.airborne ? 0 : 1);
    const n = Math.random() < rate * dt ? 1 + Math.floor(Math.random() * 2) : 0;
    const fwd = boat.forward(new THREE.Vector3());
    const rgt = boat.right(new THREE.Vector3());
    for (let k = 0; k < n; k++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const sx = boat.pos.x + fwd.x * 2.6 + rgt.x * side * 1.1;
      const sz = boat.pos.z + fwd.z * 2.6 + rgt.z * side * 1.1;
      const up = 1.8 + Math.random() * 3.2 + boat.speed * 0.05;
      this.emit(
        sx, boat.waterY + 0.2, sz,
        -fwd.x * (2 + Math.random() * 3) + rgt.x * side * (1.5 + Math.random() * 3),
        up,
        -fwd.z * (2 + Math.random() * 3) + rgt.z * side * (1.5 + Math.random() * 3),
        0.5 + Math.random() * 0.7,
        0.5 + Math.random() * 0.9 + boat.speed * 0.006,
        0.75
      );
    }
    if (boat.speed > 30 && Math.random() < dt * 35) {
      const sx = boat.pos.x - fwd.x * 3.4;
      const sz = boat.pos.z - fwd.z * 3.4;
      this.emit(sx, boat.waterY + 0.15, sz, (Math.random() - 0.5) * 2, 1.4 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.6 + Math.random() * 0.5, 0.6 + Math.random(), 0.9);
    }
  }

  burst(x, y, z, count, power = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 2.6) * power;
      this.emit(
        x + Math.cos(a) * Math.random() * 1.6,
        y + Math.random() * 0.4,
        z + Math.sin(a) * Math.random() * 1.6,
        Math.cos(a) * sp,
        2.6 + Math.random() * 5.5 * power,
        Math.sin(a) * sp,
        0.6 + Math.random() * 0.9,
        0.7 + Math.random() * 1.6,
        0.9
      );
    }
  }

  update(dt) {
    let count = 0;
    for (let i = 0; i < MAX; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= 9.8 * dt;
      p.vx *= 1 - 0.9 * dt;
      p.vz *= 1 - 0.9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      const a = Math.min(1, t * 3) * (t > 0.85 ? (1 - t) / 0.15 : 1) * 0.8;
      const i3 = count * 3;
      this.positions[i3] = p.x;
      this.positions[i3 + 1] = p.y;
      this.positions[i3 + 2] = p.z;
      this.sizes[count] = p.size;
      this.alphas[count] = a;
      this.shades[count] = p.shade;
      count++;
    }
    this.geo.setDrawRange(0, count);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aShade.needsUpdate = true;
  }
}

export class LensFX {
  constructor(canvas, sunEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sunEl = sunEl;
    this.drops = [];
    this.time = 0;
    this.flash = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  splash(amount = 1) {
    const n = Math.min(6, Math.round(amount * 2.2));
    for (let i = 0; i < n; i++) {
      const edge = Math.random() < 0.65;
      this.drops.push({
        x: edge ? (Math.random() < 0.5 ? Math.random() * 80 : this.w - Math.random() * 80) : Math.random() * this.w,
        y: this.h * (0.18 + Math.random() * 0.6),
        r: 2 + Math.random() * 7,
        life: 1.2 + Math.random() * 2.4,
        maxLife: 3.6,
        vy: 14 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 12,
        wob: Math.random() * 6,
      });
    }
    if (this.drops.length > 8) this.drops.splice(0, this.drops.length - 8);
    this.flash = Math.min(0.5, this.flash + amount * 0.12);
  }

  updateSun(sunDir, camera) {
    const p = camera.position.clone().addScaledVector(sunDir, 1000).project(camera);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const facing = forward.dot(sunDir);
    if (p.z > 1 || facing < 0.05) {
      this.sunEl.style.opacity = 0;
      return;
    }
    const x = (p.x * 0.5 + 0.5) * this.w;
    const y = (-p.y * 0.5 + 0.5) * this.h;
    this.sunEl.style.left = x + 'px';
    this.sunEl.style.top = y + 'px';
    const vis = clamp((facing - 0.05) * 2.4, 0, 0.95) * clamp(1 - Math.abs(p.x) * 0.6, 0.15, 1);
    this.sunEl.style.opacity = vis.toFixed(2);
  }

  update(dt, speed = 0, boosting = false) {
    this.time += dt;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    this.flash = Math.max(0, this.flash - dt * 2.2);

    if (this.flash > 0.01) {
      ctx.fillStyle = `rgba(215,240,240,${this.flash * 0.18})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    // Lens droplets.
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.life -= dt;
      if (d.life <= 0) { this.drops.splice(i, 1); continue; }
      d.y += d.vy * dt;
      d.x += d.vx * dt + Math.sin(this.time * 0.8 + d.wob) * 0.12;
      d.vy *= 1 - 0.65 * dt;
      const a = Math.min(1, d.life / 0.7) * 0.9;
      const r = d.r * (0.7 + Math.min(1, d.life / d.maxLife) * 0.3);
      const g = ctx.createRadialGradient(d.x, d.y, r * 0.05, d.x, d.y, r);
      g.addColorStop(0, `rgba(225,245,245,${0.05 * a})`);
      g.addColorStop(0.55, `rgba(180,220,225,${0.07 * a})`);
      g.addColorStop(0.82, `rgba(255,255,255,${0.12 * a})`);
      g.addColorStop(0.94, `rgba(120,170,180,${0.09 * a})`);
      g.addColorStop(1, `rgba(255,255,255,0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.18 * a})`;
      ctx.beginPath();
      ctx.arc(d.x - r * 0.28, d.y - r * 0.3, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Speed streaks.
    if (speed > 18) {
      const amt = clamp((speed - 18) / 55, 0, 1) * (boosting ? 1 : 0.45);
      const cx = this.w * 0.5, cy = this.h * 0.52;
      ctx.strokeStyle = `rgba(255,248,235,${0.05 + amt * 0.18})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const r0 = Math.min(this.w, this.h) * (0.42 + Math.random() * 0.2);
        const r1 = r0 + 40 + Math.random() * 150 * amt;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.72);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.72);
        ctx.stroke();
      }
    }
  }
}
