import * as THREE from 'three'

function canvas (size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}

/** Soft irregular foam sprite. */
export function makeFoamTexture () {
  const size = 256
  const c = canvas(size)
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, size, size)
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.32, 'rgba(255,255,255,.92)')
  g.addColorStop(0.68, 'rgba(255,255,255,.3)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  // effervescent little bubbles
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2
    const r = Math.pow(Math.random(), 0.6) * size * 0.42
    ctx.beginPath()
    ctx.arc(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, 1 + Math.random() * 5, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.5})`
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Glowing radial sprite. */
export function makeGlowTexture (inner = 'rgba(255,255,255,1)', mid = 'rgba(120,255,244,.55)') {
  const size = 128
  const c = canvas(size)
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2)
  g.addColorStop(0, inner)
  g.addColorStop(0.22, mid)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function makeCheckerTexture (cols = 8, rows = 8) {
  const s = 256
  const c = canvas(s)
  const ctx = c.getContext('2d')
  const cw = s / cols
  const ch = s / rows
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#f5fffe' : '#07171d'
      ctx.fillRect(x * cw, y * ch, cw, ch)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** Woven foam ribbon texture: soft bubbles and streaky lace. */
export function makeWakeTexture () {
  const w = 256
  const h = 256
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  const g = ctx.createLinearGradient(0, 0, w, 0)
  g.addColorStop(0, 'rgba(255,255,255,.02)')
  g.addColorStop(0.12, 'rgba(255,255,255,.72)')
  g.addColorStop(0.5, 'rgba(255,255,255,.94)')
  g.addColorStop(0.88, 'rgba(255,255,255,.72)')
  g.addColorStop(1, 'rgba(255,255,255,.02)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  // random fine foam lace / holes
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 620; i++) {
    const x = Math.random() * w
    const y = Math.random() * h
    const r = 0.6 + Math.random() * 5.5
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * (0.35 + Math.random() * 1.2), Math.random() * Math.PI, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(0,0,0,${0.14 + Math.random() * 0.6})`
    ctx.fill()
  }
  // streaky highlights running along the trail
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 90; i++) {
    const x = w * (0.18 + Math.random() * 0.64)
    const y = Math.random() * h
    ctx.beginPath()
    ctx.ellipse(x, y, 0.8 + Math.random() * 2.4, 8 + Math.random() * 26, 0, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.12})`
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

export function makeGateBanner (title, subtitle, accent = '#72f7e8', dark = false) {
  const w = 512
  const h = 128
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.fillStyle = dark ? 'rgba(3,18,24,.92)' : 'rgba(4,28,35,.82)'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = accent
  ctx.lineWidth = 4
  ctx.strokeRect(8, 8, w - 16, h - 16)
  ctx.strokeStyle = accent + '55'
  ctx.lineWidth = 1
  ctx.strokeRect(15, 15, w - 30, h - 30)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f4fffe'
  ctx.font = '700 46px Rajdhani, sans-serif'
  ctx.fillText(title, w / 2, 64)
  ctx.fillStyle = accent
  ctx.font = '700 18px Rajdhani, sans-serif'
  ctx.letterSpacing = '6px'
  ctx.fillText(subtitle, w / 2 + 3, 96)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function makeNumberRoundel (number = '13') {
  const s = 128
  const c = canvas(s)
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, s, s)
  ctx.beginPath()
  ctx.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2)
  ctx.fillStyle = '#f7fffe'
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = '#0a1b21'
  ctx.stroke()
  ctx.fillStyle = '#0a1b21'
  ctx.font = '700 70px Rajdhani, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(number, s / 2, s / 2 + 4)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function makeFlagTexture (color = '#ff5a3d') {
  const w = 128
  const h = 80
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,.92)'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(w, 0)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
