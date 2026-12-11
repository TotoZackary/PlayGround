import * as THREE from 'three';

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeNoiseNormalTexture(size = 256) {
  const rnd = mulberry32(9137);
  const h = new Float32Array(size * size);
  const waves = [];
  for (let i = 0; i < 22; i++) {
    const ang = rnd() * Math.PI * 2;
    waves.push({
      fx: Math.round(Math.cos(ang) * (1 + rnd() * 7)),
      fy: Math.round(Math.sin(ang) * (1 + rnd() * 7)),
      a: 1 / (1 + i * 0.45),
      p: rnd() * Math.PI * 2,
    });
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (const w of waves) {
        v += w.a * Math.sin((x / size) * Math.PI * 2 * w.fx + (y / size) * Math.PI * 2 * w.fy + w.p);
      }
      h[y * size + x] = v;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
      const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * size + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * 0.5 + 0.5) * 255;
      data[i + 2] = (nz * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function makeSoftTexture(size = 64, power = 2) {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c) / c;
      const a = Math.pow(Math.max(0, 1 - d), power);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = a * 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function makeFoamTexture(size = 128) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, size, size);
  const rnd = mulberry32(771);
  const c = size / 2;
  for (let i = 0; i < 520; i++) {
    const ang = rnd() * Math.PI * 2;
    const rr = c * (0.55 + rnd() * 0.45);
    const x = c + Math.cos(ang) * rr;
    const y = c + Math.sin(ang) * rr;
    const r = 0.6 + rnd() * 3.2;
    g.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.22})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 8; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.03 + rnd() * 0.06})`;
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    g.arc(c, c, c * (0.6 + i * 0.045), 0, Math.PI * 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function makeTextTexture(text, { w = 512, h = 128, font = '700 76px "Barlow Condensed"', color = '#fff', bg = 'transparent', align = 'center', sub = '' } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (bg !== 'transparent') {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.font = font;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  const x = align === 'center' ? w / 2 : align === 'right' ? w - 20 : 20;
  g.fillText(text, x, sub ? h * 0.42 : h * 0.5);
  if (sub) {
    g.font = '600 26px Rajdhani';
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.fillText(sub, x, h * 0.78);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  return tex;
}

export function makeDecalTexture(number, teamColor = '#ff6b1a', name = 'TIDAL') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(0,0,0,.0)';
  g.fillRect(0, 0, 512, 256);
  g.font = '700 210px "Barlow Condensed"';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,.92)';
  g.fillText(number, 256, 138);
  g.strokeStyle = teamColor;
  g.lineWidth = 8;
  g.strokeText(number, 256, 138);
  g.font = '600 44px Rajdhani';
  g.fillStyle = teamColor;
  g.fillText(name, 256, 232);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 8;
  return tex;
}

export function makeGlowTexture() {
  return makeSoftTexture(64, 2.6);
}

export function makeBannerTexture(title, sub) {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 256;
  const g = cv.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 1024, 0);
  grd.addColorStop(0, '#0a1b22');
  grd.addColorStop(0.5, '#123440');
  grd.addColorStop(1, '#0a1b22');
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = 'rgba(255,140,60,.8)';
  g.lineWidth = 5;
  g.strokeRect(9, 9, 1006, 238);
  g.fillStyle = '#ffe6c4';
  g.font = '700 102px "Barlow Condensed"';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(title, 512, 112);
  g.fillStyle = '#ff9a4a';
  g.font = '600 38px Rajdhani';
  g.fillText(sub, 512, 191);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 8;
  return tex;
}

export function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
