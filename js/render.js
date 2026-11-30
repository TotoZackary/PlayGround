// Canvas renderer: neon parallax world, ground, hazards and player art.
import { CEIL_Y, PLAYER_W, PLAYER_H } from './engine.js';

const TAU = Math.PI * 2;

export function hexRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function mix(hexA, hexB, t) {
  const a = hexRgb(hexA);
  const b = hexRgb(hexB);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function seeded(seed) {
  let x = seed * 9301 + 49297;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.W = 1;
    this.H = 1;
    this.dpr = 1;
    this.s = 80;
    this.groundY = 600;
    this.anchorX = 0.3;
    this.viewW = 16;
    this.camX = 0;
    this.ox = 0;
    this.oy = 0;
    this.palette = null;
    this.stars = [];
    this.shapes = [];
    const rnd = seeded(77);
    for (let i = 0; i < 90; i++) {
      this.stars.push({
        x: rnd(),
        y: rnd(),
        size: 0.6 + rnd() * 1.8,
        tw: 0.6 + rnd() * 2.2,
        ph: rnd() * TAU,
        a: 0.25 + rnd() * 0.65,
      });
    }
    for (let i = 0; i < 16; i++) {
      this.shapes.push({
        x: rnd() * 240,
        y: 0.08 + rnd() * 0.62,
        size: 0.5 + rnd() * 1.4,
        rot: rnd() * TAU,
        sides: [3, 4, 6][Math.floor(rnd() * 3)],
        a: 0.03 + rnd() * 0.06,
        speed: 0.15 + rnd() * 0.5,
      });
    }
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.W = Math.max(280, rect.width);
    this.H = Math.max(280, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    const aspect = this.W / this.H;
    if (aspect >= 1) {
      this.s = Math.min(this.W / 15.5, this.H / 9.2);
      this.groundY = this.H * 0.82;
      this.anchorX = 0.3;
    } else {
      this.s = Math.min(this.W / 12.5, this.H / 9.2);
      this.groundY = this.H * 0.72;
      this.anchorX = 0.27;
    }
    if (this.groundY - CEIL_Y * this.s < 14) {
      this.s = Math.max(8, (this.groundY - 14) / CEIL_Y);
    }
    this.viewW = this.W / this.s;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  sx(wx) {
    return (wx - this.camX) * this.s;
  }

  sy(wy) {
    return this.groundY - wy * this.s;
  }

  begin(palette, camX, shake = 0) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    this.palette = palette;
    this.camX = camX;
    const amp = shake * 13;
    this.ox = (Math.random() * 2 - 1) * amp;
    this.oy = (Math.random() * 2 - 1) * amp;
    ctx.save();
    ctx.translate(this.ox, this.oy);
  }

  end() {
    this.ctx.restore();
  }

  // ------------------------------------------------------------ backdrop
  background(palette, camX, time, pulse) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const groundY = this.groundY;
    this.camX = camX;
    this.ox = 0;
    this.oy = 0;

    const sky = ctx.createLinearGradient(0, -40, 0, groundY + 30);
    sky.addColorStop(0, palette.skyTop);
    sky.addColorStop(0.55, palette.skyMid);
    sky.addColorStop(1, palette.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(-40, -40, W + 80, groundY + 80);

    // stars
    const horizon = groundY - CEIL_Y * this.s * 0.2;
    for (const st of this.stars) {
      let x = (st.x * W - camX * this.s * 0.025) % W;
      if (x < 0) x += W;
      const y = 12 + st.y * (horizon - 20);
      const tw = 0.55 + 0.45 * Math.sin(time * st.tw + st.ph);
      ctx.globalAlpha = st.a * tw;
      ctx.fillStyle = palette.star;
      ctx.fillRect(x, y, st.size, st.size);
    }
    ctx.globalAlpha = 1;

    // horizon bloom
    const bloom = ctx.createRadialGradient(W * 0.58, groundY, 0, W * 0.58, groundY, W * 0.55);
    bloom.addColorStop(0, rgba(palette.accent2, 0.16 + pulse * 0.05));
    bloom.addColorStop(0.55, rgba(palette.accent, 0.05));
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(-40, -40, W + 80, groundY + 80);

    this._ridges(palette, camX);

    // floating wireframe shapes
    for (const sh of this.shapes) {
      const span = this.viewW + 30;
      let wx = sh.x + time * sh.speed;
      wx = ((wx - camX * 0.42) % span + span) % span;
      const x = wx * this.s;
      const y = 30 + sh.y * (groundY - 80);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(sh.rot + time * 0.12 * sh.speed);
      ctx.beginPath();
      for (let i = 0; i < sh.sides; i++) {
        const a = (i / sh.sides) * TAU;
        const r = sh.size * this.s * 0.6;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.strokeStyle = rgba(palette.accent, sh.a);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // beat glow near the floor
    const glow = ctx.createRadialGradient(W * 0.5, groundY, 0, W * 0.5, groundY, W * 0.42);
    glow.addColorStop(0, rgba(palette.accent, 0.1 + pulse * 0.12));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-40, groundY - this.s * 5, W + 80, this.s * 6);
  }

  _ridges(palette, camX) {
    const ctx = this.ctx;
    const W = this.W;
    const s = this.s;
    const groundY = this.groundY;
    const layers = [
      { color: rgba(palette.accent, 0.055), height: 2.6, base: 0.6, par: 0.1, seed: 2.1, step: 3 },
      { color: rgba(palette.accent2, 0.05), height: 1.6, base: 0.2, par: 0.22, seed: 5.7, step: 2.4 },
    ];
    for (const L of layers) {
      const start = Math.floor((camX * L.par) / L.step) * L.step - L.step;
      const end = camX * L.par + this.viewW + L.step * 2;
      ctx.beginPath();
      ctx.moveTo(-30, groundY + 6);
      for (let wx = start; wx <= end; wx += L.step) {
        const h =
          (Math.sin(wx * 0.105 + L.seed) * 0.5 +
            Math.sin(wx * 0.041 + L.seed * 2.7) * 0.85 +
            Math.sin(wx * 0.017 + L.seed * 1.3) * 1.2) *
            L.height +
          L.base;
        const x = (wx - camX * L.par) * s;
        ctx.lineTo(x, groundY - Math.max(0, h) * s);
      }
      ctx.lineTo(W + 30, groundY + 6);
      ctx.closePath();
      ctx.fillStyle = L.color;
      ctx.fill();
    }
  }

  ceiling(palette, alpha = 1) {
    const ctx = this.ctx;
    const y = this.sy(CEIL_Y);
    const W = this.W;
    if (y < -4) return;
    const band = Math.max(10, this.s * 0.45);
    const g = ctx.createLinearGradient(0, y - band * 2.4, 0, y);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.55, 'rgba(2,3,10,0.82)');
    g.addColorStop(1, 'rgba(2,3,10,0.98)');
    ctx.fillStyle = g;
    ctx.fillRect(-20, y - band * 2.4, W + 40, band * 2.4);

    ctx.save();
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = rgba(palette.accent, 0.5 * alpha);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-20, y);
    ctx.lineTo(W + 20, y);
    ctx.stroke();
    ctx.restore();
  }

  ground(palette, level, camX) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const s = this.s;
    const gy = this.sy(0);
    this.camX = camX;

    const g = ctx.createLinearGradient(0, gy, 0, H);
    g.addColorStop(0, mix(palette.ground, palette.accent, 0.1));
    g.addColorStop(0.25, palette.ground);
    g.addColorStop(1, '#02030a');
    ctx.fillStyle = g;
    ctx.fillRect(-20, gy, W + 40, H - gy + 30);

    ctx.save();
    ctx.beginPath();
    ctx.rect(-20, gy, W + 40, H - gy + 30);
    ctx.clip();

    const band = H - gy;
    const off = ((-camX * s * 0.9) % 54 + 54) % 54;
    ctx.strokeStyle = rgba(palette.accent, 0.05);
    ctx.lineWidth = 2;
    for (let x = off - band; x < W + 60; x += 54) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + band, H);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(palette.accent, 0.045);
    for (let i = 1; i < 8; i++) {
      const y = gy + (band / 7) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    // glowing top edge
    ctx.save();
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 20;
    ctx.strokeStyle = rgba(palette.accent, 0.95);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-20, gy);
    ctx.lineTo(W + 20, gy);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-20, gy);
    ctx.lineTo(W + 20, gy);
    ctx.stroke();

    // pits
    for (const hole of level.holes) {
      const x0 = this.sx(hole.x);
      const x1 = this.sx(hole.x + hole.w);
      if (x1 < -20 || x0 > W + 20) continue;
      const voidG = ctx.createLinearGradient(0, gy, 0, H);
      voidG.addColorStop(0, '#02030a');
      voidG.addColorStop(0.55, '#010207');
      voidG.addColorStop(1, '#000000');
      ctx.fillStyle = voidG;
      ctx.fillRect(x0, gy - 2, x1 - x0, H - gy + 30);

      // inner walls
      ctx.save();
      ctx.shadowColor = palette.accent2;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = rgba(palette.accent2, 0.65);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0, H);
      ctx.moveTo(x1, gy);
      ctx.lineTo(x1, H);
      ctx.stroke();
      ctx.restore();

      // warning chevrons at the rim
      ctx.strokeStyle = rgba(palette.accent2, 0.55);
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const y = gy + 9 + i * 9;
        ctx.beginPath();
        ctx.moveTo(x0 + 4, y);
        ctx.lineTo(x0 + 9, y + 4);
        ctx.lineTo(x0 + 4, y + 8);
        ctx.moveTo(x1 - 4, y);
        ctx.lineTo(x1 - 9, y + 4);
        ctx.lineTo(x1 - 4, y + 8);
        ctx.stroke();
      }
    }
  }

  // ------------------------------------------------------------ particles
  particles(list) {
    const ctx = this.ctx;
    const s = this.s;
    for (const p of list) {
      const a = Math.max(0, Math.min(1, p.life / p.max));
      if (a <= 0) continue;
      ctx.globalAlpha = a * (p.alpha ?? 1);
      ctx.fillStyle = p.color;
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      const size = Math.max(1, p.size * s);
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(x, y, size * 0.5, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ demo scene
  demoObjects(camX, palette, time) {
    const start = Math.floor((camX - 8) / 16) * 16;
    for (let i = 0; i < 6; i++) {
      const base = start + i * 16;
      const kind = ((base / 16) | 0) % 3;
      if (kind === 0) this.drawSpike({ x: base + 6, y: 0 }, palette);
      else if (kind === 1) {
        this.drawSpike({ x: base + 5, y: 0 }, palette);
        this.drawSpike({ x: base + 6, y: 0 }, palette);
      } else {
        this.drawBlock({ x: base + 5, y: 0, w: 2, h: 1, kind: 'block' }, palette);
      }
    }
  }

  _rr(x, y, w, h, r) {
    const ctx = this.ctx;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ------------------------------------------------------------ obstacles
  drawBlock(b, palette) {
    const ctx = this.ctx;
    const s = this.s;
    const x = this.sx(b.x);
    const y = this.sy(b.y + b.h);
    const w = b.w * s;
    const h = b.h * s;
    if (x > this.W + 40 || x + w < -40) return;
    const r = Math.min(s * 0.15, w * 0.32, h * 0.32);

    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, mix(palette.accent, '#101a30', 0.45));
    g.addColorStop(0.42, mix(palette.accent, '#0a0f1e', 0.78));
    g.addColorStop(1, mix(palette.accent, '#05070f', 0.9));
    this._rr(x + 1.5, y + 1.5, Math.max(1, w - 3), Math.max(1, h - 3), r);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, s * 0.045);
    ctx.strokeStyle = rgba(palette.accent, 0.72);
    ctx.stroke();

    ctx.fillStyle = rgba(palette.accent, 0.92);
    ctx.fillRect(x + 3, y + 1.5, Math.max(1, w - 6), Math.max(1.5, s * 0.055));

    if (w > s * 0.9 && h > s * 0.55) {
      ctx.strokeStyle = 'rgba(255,255,255,0.075)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + s * 0.19, y + s * 0.19, Math.max(1, w - s * 0.38), Math.max(1, h - s * 0.38));
    }
    if (w > s * 1.4) {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x + w * 0.5 - 0.5, y + s * 0.22, 1, Math.max(1, h - s * 0.44));
    }
  }

  drawSpike(sp, palette) {
    const ctx = this.ctx;
    const s = this.s;
    const x = this.sx(sp.x);
    const base = this.sy(sp.y);
    const w = s;
    if (x + w < -30 || x > this.W + 30) return;
    const xm = x + w / 2;
    const tip = this.sy(sp.y + 1);

    const g = ctx.createLinearGradient(0, tip, 0, base);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.22, palette.accent);
    g.addColorStop(1, mix(palette.accent, '#05070f', 0.82));
    ctx.beginPath();
    ctx.moveTo(x + 2, base - 1);
    ctx.lineTo(xm, tip + 2);
    ctx.lineTo(x + w - 2, base - 1);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, s * 0.028);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + w * 0.25, base - 2);
    ctx.lineTo(xm, tip + (base - tip) * 0.42);
    ctx.lineTo(x + w * 0.75, base - 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(4,6,16,0.34)';
    ctx.fill();

    ctx.save();
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 14;
    ctx.fillStyle = rgba(palette.accent, 0.95);
    ctx.beginPath();
    ctx.arc(xm, tip + 3, Math.max(1.5, s * 0.035), 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawSaw(saw, palette, time) {
    const ctx = this.ctx;
    const s = this.s;
    const cx = this.sx(saw.x);
    const cy = this.sy(saw.y);
    const R = saw.r * s;
    if (cx + R * 1.4 < 0 || cx - R * 1.4 > this.W) return;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 4.6 + (saw.phase || 0));
    ctx.beginPath();
    const teeth = 10;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * TAU;
      const r = i % 2 === 0 ? R * 1.24 : R * 0.82;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.shadowColor = palette.accent2;
    ctx.shadowBlur = 16;
    ctx.fillStyle = mix(palette.accent2, '#08060f', 0.82);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1.4, s * 0.04);
    ctx.strokeStyle = rgba(palette.accent2, 0.9);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, R * 0.55, 0, TAU);
    ctx.strokeStyle = rgba(palette.accent2, 0.55);
    ctx.lineWidth = Math.max(1, s * 0.025);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, R * 0.18, 0, TAU);
    ctx.fillStyle = rgba(palette.accent2, 0.95);
    ctx.fill();
    ctx.restore();
  }

  drawPad(pad, palette, time) {
    const ctx = this.ctx;
    const s = this.s;
    const cx = this.sx(pad.x);
    const base = this.sy(pad.y);
    const w = 1.18 * s;
    const h = 0.24 * s;
    const bob = Math.sin(time * 6 + pad.id) * s * 0.015;
    if (cx + w < 0 || cx - w > this.W) return;

    ctx.save();
    ctx.shadowColor = '#ffe14a';
    ctx.shadowBlur = 18;
    const g = ctx.createLinearGradient(0, base - h, 0, base);
    g.addColorStop(0, '#fff6b8');
    g.addColorStop(1, '#ffc21e');
    this._rr(cx - w / 2, base - h + bob, w, h, h / 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,236,140,0.9)';
    ctx.lineWidth = Math.max(1.4, s * 0.035);
    for (let i = 0; i < 2; i++) {
      const y = base - h - (0.16 + i * 0.17) * s + bob;
      ctx.beginPath();
      ctx.moveTo(cx - 0.2 * s, y + 0.1 * s);
      ctx.lineTo(cx, y);
      ctx.lineTo(cx + 0.2 * s, y + 0.1 * s);
      ctx.stroke();
    }
  }

  drawOrb(orb, palette, time, used) {
    const ctx = this.ctx;
    const s = this.s;
    const cx = this.sx(orb.x);
    const cy = this.sy(orb.y);
    if (cx + s < 0 || cx - s > this.W) return;
    const pulse = 1 + 0.09 * Math.sin(time * 5 + orb.id * 1.7);
    const R = 0.46 * s * pulse;
    const col = used ? '#8a7a3a' : '#ffe14a';

    ctx.save();
    ctx.shadowColor = '#ffe14a';
    ctx.shadowBlur = used ? 4 : 18;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.strokeStyle = rgba('#ffe14a', used ? 0.35 : 0.95);
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.stroke();
    ctx.fillStyle = rgba('#ffe14a', used ? 0.03 : 0.08);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = rgba('#fff7c0', used ? 0.3 : 0.95);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.5, R * 0.18), 0, TAU);
    ctx.fill();

    if (!used) {
      ctx.strokeStyle = 'rgba(255,241,160,0.6)';
      ctx.lineWidth = Math.max(1, s * 0.025);
      for (let i = 0; i < 6; i++) {
        const a = time * 1.5 + (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62);
        ctx.lineTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82);
        ctx.stroke();
      }
    }
  }

  drawCoin(coin, palette, time, taken) {
    if (taken) return;
    const ctx = this.ctx;
    const s = this.s;
    const cx = this.sx(coin.x);
    const cy = this.sy(coin.y);
    if (cx + s < 0 || cx - s > this.W) return;
    const squash = 0.32 + 0.68 * Math.abs(Math.cos(time * 2.2 + coin.id * 1.9));
    const w = 0.34 * s * squash;
    const h = 0.5 * s;

    ctx.save();
    ctx.shadowColor = '#ffd83d';
    ctx.shadowBlur = 20;
    const g = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
    g.addColorStop(0, '#fffbe0');
    g.addColorStop(0.45, '#ffd83d');
    g.addColorStop(1, '#e79b00');
    ctx.beginPath();
    ctx.moveTo(cx, cy - h / 2);
    ctx.lineTo(cx + w / 2, cy);
    ctx.lineTo(cx, cy + h / 2);
    ctx.lineTo(cx - w / 2, cy);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.strokeStyle = 'rgba(255,250,200,0.9)';
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,248,190,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, h * 0.42, 0, TAU);
    ctx.stroke();
  }

  drawPortal(portal, palette, time) {
    const ctx = this.ctx;
    const s = this.s;
    const cx = this.sx(portal.x);
    const beamW = 1.5 * s;
    if (cx + beamW < 0 || cx - beamW > this.W) return;
    const top = this.sy(CEIL_Y);
    const bottom = this.sy(0);
    const col = portal.kind === 'ship' ? palette.accent : palette.accent2;

    const g = ctx.createLinearGradient(cx - beamW / 2, 0, cx + beamW / 2, 0);
    g.addColorStop(0, rgba(col, 0));
    g.addColorStop(0.5, rgba(col, 0.18));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - beamW / 2, top, beamW, bottom - top);

    ctx.strokeStyle = rgba(col, 0.5);
    ctx.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      const x = cx + side * beamW * 0.34;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }

    const cy = this.sy(portal.y);
    const rx = 0.74 * s;
    const ry = 1.08 * s;
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    ctx.fillStyle = rgba(col, 0.09);
    ctx.fill();
    ctx.lineWidth = Math.max(2.4, s * 0.065);
    ctx.strokeStyle = rgba(col, 0.95);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.72, ry * 0.72, 0, 0, TAU);
    ctx.strokeStyle = rgba(col, 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    if (portal.kind === 'ship') {
      ctx.beginPath();
      ctx.moveTo(cx - 0.18 * s, cy + 0.16 * s);
      ctx.lineTo(cx + 0.28 * s, cy);
      ctx.lineTo(cx - 0.18 * s, cy - 0.16 * s);
      ctx.closePath();
      ctx.fill();
    } else {
      this._rr(cx - 0.16 * s, cy - 0.16 * s, 0.32 * s, 0.32 * s, 0.06 * s);
      ctx.fill();
    }

    // orbiting sparks
    for (let i = 0; i < 4; i++) {
      const a = time * 1.4 + i * (TAU / 4);
      const px = cx + Math.cos(a) * rx * 1.15;
      const py = cy + Math.sin(a) * ry * 1.15;
      ctx.fillStyle = rgba(col, 0.7);
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
  }

  drawFinish(level, palette, time) {
    const ctx = this.ctx;
    const s = this.s;
    const fx = this.sx(level.length - 2.2);
    const top = this.sy(CEIL_Y);
    const bottom = this.sy(0);
    const w = 1.5 * s;
    if (fx + w < 0 || fx - w > this.W) return;
    const cell = 0.52 * s;

    ctx.save();
    ctx.beginPath();
    ctx.rect(fx - w / 2, top, w, bottom - top);
    ctx.clip();
    ctx.fillStyle = 'rgba(5,8,20,0.55)';
    ctx.fillRect(fx - w / 2, top, w, bottom - top);
    for (let y = top; y < bottom; y += cell) {
      for (let c = 0; c < 3; c++) {
        const odd = (Math.round(y / cell) + c) % 2 === 0;
        ctx.fillStyle = odd ? 'rgba(255,255,255,0.88)' : rgba(palette.accent2, 0.75);
        ctx.fillRect(fx - w / 2 + c * cell, y, cell, cell);
      }
    }
    ctx.restore();

    ctx.save();
    ctx.shadowColor = palette.accent2;
    ctx.shadowBlur = 24;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx + w / 2 + 3, top);
    ctx.lineTo(fx + w / 2 + 3, bottom);
    ctx.stroke();
    ctx.restore();

    const glow = 0.5 + 0.5 * Math.sin(time * 4);
    ctx.fillStyle = rgba('#ffffff', 0.25 + glow * 0.25);
    ctx.fillRect(fx + w / 2 + 1, top, 2, bottom - top);
  }

  // ------------------------------------------------------------ player
  drawCubeScreen(cx, cy, size, rot, palette, alpha = 1) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    const halo = ctx.createRadialGradient(0, 0, size * 0.2, 0, 0, size * 1.15);
    halo.addColorStop(0, rgba(palette.accent, 0.32));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-size * 1.3, -size * 1.3, size * 2.6, size * 2.6);

    const g = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.38, palette.accent);
    g.addColorStop(1, mix(palette.accent, '#0a1226', 0.52));
    this._rr(-size / 2, -size / 2, size, size, size * 0.17);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.055);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.stroke();

    this._rr(-size * 0.26, -size * 0.26, size * 0.52, size * 0.52, size * 0.1);
    ctx.fillStyle = 'rgba(6,10,24,0.9)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -size * 0.17);
    ctx.lineTo(size * 0.17, 0);
    ctx.lineTo(0, size * 0.17);
    ctx.lineTo(-size * 0.17, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();
    ctx.restore();
  }

  drawShipScreen(cx, cy, size, rot, palette, thrust, alpha = 1) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    if (thrust) {
      const flick = 0.7 + Math.random() * 0.6;
      const flame = ctx.createLinearGradient(-size * 0.5, 0, -size * 1.1 * flick, 0);
      flame.addColorStop(0, 'rgba(255,255,220,0.95)');
      flame.addColorStop(0.4, 'rgba(255,180,60,0.85)');
      flame.addColorStop(1, 'rgba(255,60,60,0)');
      ctx.beginPath();
      ctx.moveTo(-size * 0.45, -size * 0.14);
      ctx.lineTo(-size * 1.05 * flick, 0);
      ctx.lineTo(-size * 0.45, size * 0.14);
      ctx.closePath();
      ctx.fillStyle = flame;
      ctx.fill();
    }

    const g = ctx.createLinearGradient(-size * 0.4, -size * 0.35, size * 0.55, size * 0.35);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, palette.accent);
    g.addColorStop(1, mix(palette.accent, '#0a1226', 0.6));
    ctx.beginPath();
    ctx.moveTo(-size * 0.55, 0);
    ctx.lineTo(-size * 0.26, -size * 0.34);
    ctx.lineTo(size * 0.5, -size * 0.14);
    ctx.lineTo(size * 0.62, 0);
    ctx.lineTo(size * 0.5, size * 0.14);
    ctx.lineTo(-size * 0.26, size * 0.34);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.05);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(size * 0.05, 0, size * 0.16, size * 0.1, 0, 0, TAU);
    ctx.fillStyle = 'rgba(6,12,26,0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-size * 0.2, -size * 0.3);
    ctx.lineTo(-size * 0.05, -size * 0.52);
    ctx.lineTo(size * 0.16, -size * 0.3);
    ctx.closePath();
    ctx.fillStyle = rgba(palette.accent2, 0.9);
    ctx.fill();
    ctx.restore();
  }

  drawPlayer(run, palette, thrust, alpha = 1) {
    const cx = this.sx(run.x);
    const cy = this.sy(run.y + PLAYER_H / 2);
    const size = PLAYER_W * this.s;
    if (run.mode === 'cube') {
      const rot = run.grounded ? Math.round(run.rot / (Math.PI / 2)) * (Math.PI / 2) : run.rot;
      this.drawCubeScreen(cx, cy, size, rot, palette, alpha);
    } else {
      const rot = Math.max(-0.5, Math.min(0.5, -run.vy * 0.055));
      this.drawShipScreen(cx, cy, size * 1.08, rot, palette, thrust, alpha);
    }
  }

  drawLevel(level, run, palette, time) {
    const x0 = this.camX - 3;
    const x1 = this.camX + this.viewW + 3;
    for (const b of level.solids) {
      if (b.x + b.w < x0 || b.x > x1) continue;
      this.drawBlock(b, palette);
    }
    for (const sp of level.spikes) {
      if (sp.x < x0 || sp.x > x1) continue;
      this.drawSpike(sp, palette);
    }
    for (const saw of level.saws) {
      if (saw.x + 2 < x0 || saw.x - 2 > x1) continue;
      this.drawSaw(saw, palette, time);
    }
    for (const pad of level.pads) {
      if (pad.x < x0 || pad.x > x1) continue;
      this.drawPad(pad, palette, time);
    }
    for (const orb of level.orbs) {
      if (orb.x < x0 || orb.x > x1) continue;
      this.drawOrb(orb, palette, time, false);
    }
    for (const coin of level.coins) {
      if (coin.x < x0 || coin.x > x1) continue;
      this.drawCoin(coin, palette, time, run.coins.has(coin.id));
    }
    for (const portal of level.portals) {
      if (portal.x < x0 - 2 || portal.x > x1 + 2) continue;
      this.drawPortal(portal, palette, time);
    }
    this.drawFinish(level, palette, time);
  }
}
