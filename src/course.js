import * as THREE from 'three'
import {
  makeCheckerTexture,
  makeGateBanner,
  makeGlowTexture
} from './textures.js'
import { mergeStaticMeshes } from './merge.js'

export const COURSE_HALF_WIDTH = 22
const GATE_TS = [0, 0.165, 0.33, 0.5, 0.67, 0.835]
const GATE_COLORS = ['#ffd166', '#72f7e8', '#72f7e8', '#72f7e8', '#72f7e8', '#72f7e8']

const CONTROL_POINTS = [
  [0, 205], [-98, 198], [-176, 146], [-213, 52], [-202, -57],
  [-146, -146], [-54, -199], [58, -196], [152, -150], [208, -56],
  [218, 51], [168, 146], [84, 196]
]

export function buildCourse (scene) {
  const points = CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z))
  const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5)
  curve.arcLengthDivisions = 1200
  const length = curve.getLength()

  const SAMPLE_COUNT = 900
  const samples = []
  const lateral = new THREE.Vector3()
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT
    const p = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t).setY(0).normalize()
    // local right vector
    lateral.set(tangent.z, 0, -tangent.x)
    samples.push({ t, x: p.x, z: p.z, tx: tangent.x, tz: tangent.z, nx: lateral.x, nz: lateral.z })
  }

  function sampleAt (t) {
    t = ((t % 1) + 1) % 1
    const idx = Math.round(t * SAMPLE_COUNT)
    return samples[Math.min(SAMPLE_COUNT, Math.max(0, idx))]
  }

  function nearest (x, z, hint = -1, windowSize = 55) {
    let best = -1
    let bestD = Infinity
    if (hint < 0) {
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const s = samples[i]
        const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z)
        if (d < bestD) { bestD = d; best = i }
      }
    } else {
      for (let k = -windowSize; k <= windowSize; k++) {
        let i = (hint + k + SAMPLE_COUNT) % SAMPLE_COUNT
        const s = samples[i]
        const d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z)
        if (d < bestD) { bestD = d; best = i }
      }
    }
    return { index: best, distance: Math.sqrt(bestD), sample: samples[best] }
  }

  const group = new THREE.Group()
  group.name = 'racecourse'
  scene.add(group)

  /* ---------------- gate construction ---------------- */
  const gateGlow = makeGlowTexture('rgba(255,255,255,1)', 'rgba(110,255,242,.55)')
  const gates = []
  const startLamps = []
  const gatePulseMats = []
  const startLampMat = new THREE.MeshBasicMaterial({ color: '#ff4747', toneMapped: false })

  for (let gi = 0; gi < GATE_TS.length; gi++) {
    const gt = GATE_TS[gi]
    const s = sampleAt(gt)
    const isStart = gi === 0
    const accent = GATE_COLORS[gi]
    const gate = new THREE.Group()
    gate.position.set(s.x, 0, s.z)
    gate.rotation.y = Math.atan2(s.tx, s.tz)

    const darkMat = new THREE.MeshStandardMaterial({
      color: isStart ? '#16282d' : '#0b2f38',
      roughness: 0.42,
      metalness: 0.55
    })
    const glowMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: isStart ? 4.0 : 2.8,
      roughness: 0.28,
      metalness: 0.15
    })
    gatePulseMats.push(glowMat)

    const span = isStart ? 45 : 43
    const postH = isStart ? 9.6 : 8.4

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.15, postH, 1.15), darkMat)
      post.position.set(side * span / 2, postH / 2, 0)
      gate.add(post)

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, postH * 0.86, 1.18), glowMat)
      strip.position.set(side * span / 2 - side * 0.68, postH * 0.5, 0)
      gate.add(strip)

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.5, 1.2, 10), darkMat)
      foot.position.set(side * span / 2, 0.35, 0)
      gate.add(foot)

      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: gateGlow,
        color: accent,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }))
      glow.scale.setScalar(4.4)
      glow.position.set(side * span / 2, postH + 0.25, 0)
      gate.add(glow)

      if (isStart) {
        for (let li = 0; li < 3; li++) {
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), startLampMat)
          lamp.position.set(side * (span / 2 - 2.5), postH - 1.2 - li * 1.1, 0.65)
          gate.add(lamp)
        }
      }
    }

    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 2.2, 0.75, 1.0), darkMat)
    beam.position.y = postH
    gate.add(beam)
    const beamGlow = new THREE.Mesh(new THREE.BoxGeometry(span - 1.5, 0.16, 1.05), glowMat)
    beamGlow.position.y = postH - 0.48
    gate.add(beamGlow)

    // banner faces both ways
    const bannerTex = makeGateBanner(
      isStart ? 'START / FINISH' : `CHECKPOINT ${gi}`,
      isStart ? 'TIDEBREAKER GP' : 'SECTOR SPLIT',
      accent
    )
    const bannerMat = new THREE.MeshBasicMaterial({
      map: bannerTex,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false
    })
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(isStart ? 20 : 15, isStart ? 5 : 3.75), bannerMat)
    banner.position.set(0, postH + 1.25, isStart ? 0.0 : 0)
    gate.add(banner)

    mergeStaticMeshes(gate)
    group.add(gate)
    gates.push({ index: gi, t: gt, group: gate, accent, isStart })
  }

  /* ---------------- start line ---------------- */
  {
    const s = sampleAt(0)
    const checker = makeCheckerTexture(14, 3)
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(45, 0.08, 6),
      new THREE.MeshBasicMaterial({ map: checker, transparent: true, opacity: 0.92 })
    )
    line.position.set(s.x, 0.08, s.z)
    line.rotation.y = Math.atan2(s.tx, s.tz)
    group.add(line)
  }

  /* ---------------- buoys ---------------- */
  const buoyList = []
  const buoyStep = 0.021
  for (let t = 0; t < 1; t += buoyStep) {
    const s = sampleAt(t)
    for (const side of [-1, 1]) {
      // leave a gap at the start gate
      if (t < 0.012) continue
      const off = COURSE_HALF_WIDTH + 1.8
      const phase = t * 73 + (side > 0 ? 1.7 : 0)
      buoyList.push({
        x: s.x + s.nx * off * side,
        z: s.z + s.nz * off * side,
        phase,
        side
      })
    }
  }

  const bodyGeo = new THREE.CylinderGeometry(0.72, 1.05, 1.65, 9, 1)
  bodyGeo.translate(0, 0.82, 0)
  const capGeo = new THREE.SphereGeometry(0.74, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.6)
  capGeo.translate(0, 1.62, 0)
  const lampGeo = new THREE.SphereGeometry(0.17, 7, 5)
  lampGeo.translate(0, 2.48, 0)

  const bodyMesh = new THREE.InstancedMesh(
    bodyGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0.1 }),
    buoyList.length
  )
  const capMesh = new THREE.InstancedMesh(
    capGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.38, metalness: 0.2 }),
    buoyList.length
  )
  const lampMesh = new THREE.InstancedMesh(
    lampGeo,
    new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    buoyList.length
  )

  const green = new THREE.Color('#2bff9d')
  const red = new THREE.Color('#ff4538')
  const darkGreen = new THREE.Color('#0b6e4c')
  const darkRed = new THREE.Color('#8e1b17')
  for (let i = 0; i < buoyList.length; i++) {
    const b = buoyList[i]
    bodyMesh.setColorAt(i, b.side > 0 ? darkGreen : darkRed)
    capMesh.setColorAt(i, b.side > 0 ? green : red)
    lampMesh.setColorAt(i, b.side > 0 ? green : red)
  }
  bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  capMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  lampMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  bodyMesh.frustumCulled = false
  capMesh.frustumCulled = false
  lampMesh.frustumCulled = false
  group.add(bodyMesh, capMesh, lampMesh)

  const dummy = new THREE.Object3D()
  function updateBuoys (time) {
    for (let i = 0; i < buoyList.length; i++) {
      const b = buoyList[i]
      const y = Math.sin(time * 1.3 + b.phase) * 0.22
      const tilt = Math.sin(time * 0.9 + b.phase) * 0.09
      dummy.position.set(b.x, y, b.z)
      dummy.rotation.set(tilt, time * 0.05 + b.phase, tilt * 0.7)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      bodyMesh.setMatrixAt(i, dummy.matrix)
      capMesh.setMatrixAt(i, dummy.matrix)
      lampMesh.setMatrixAt(i, dummy.matrix)
    }
    bodyMesh.instanceMatrix.needsUpdate = true
    capMesh.instanceMatrix.needsUpdate = true
    lampMesh.instanceMatrix.needsUpdate = true
  }

  /* ---------------- jump ramps ---------------- */
  const ramps = []
  const rampSpecs = [
    { t: 0.235, w: 20, l: 15, h: 2.6 },
    { t: 0.625, w: 22, l: 17, h: 3.0 }
  ]
  for (const spec of rampSpecs) {
    const s = sampleAt(spec.t)
    const rampG = new THREE.Group()
    rampG.position.set(s.x, 0, s.z)
    rampG.rotation.y = Math.atan2(s.tx, s.tz)

    const w = spec.w
    const l = spec.l
    const h = spec.h
    const verts = new Float32Array([
      // sloped top (two triangles)
      -w / 2, 0, -l / 2, w / 2, 0, -l / 2, w / 2, h, l / 2,
      -w / 2, 0, -l / 2, w / 2, h, l / 2, -w / 2, h, l / 2,
      // back face
      -w / 2, h, l / 2, w / 2, h, l / 2, w / 2, 0, l / 2,
      -w / 2, h, l / 2, w / 2, 0, l / 2, -w / 2, 0, l / 2,
      // sides
      -w / 2, 0, -l / 2, -w / 2, h, l / 2, -w / 2, 0, l / 2,
      w / 2, 0, -l / 2, w / 2, 0, l / 2, w / 2, h, l / 2,
      // underside
      -w / 2, 0, -l / 2, -w / 2, 0, l / 2, w / 2, 0, l / 2,
      -w / 2, 0, -l / 2, w / 2, 0, l / 2, w / 2, 0, -l / 2
    ])
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3))
    geo.computeVertexNormals()
    const rampMat = new THREE.MeshStandardMaterial({
      color: '#173842',
      roughness: 0.55,
      metalness: 0.35,
      side: THREE.DoubleSide
    })
    const wedge = new THREE.Mesh(geo, rampMat)
    rampG.add(wedge)

    // hazard chevrons across the slope
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#ffc14d', toneMapped: false })
    const darkStripeMat = new THREE.MeshBasicMaterial({ color: '#102127', toneMapped: false })
    const angle = Math.atan2(h, l)
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.5) / 5
      const z = -l / 2 + u * l
      const y = u * h + 0.045
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, 0.65), i % 2 ? stripeMat : darkStripeMat)
      strip.rotation.x = -Math.PI / 2 + angle
      strip.position.set(0, y, z)
      rampG.add(strip)
    }

    // rails along both edges
    const railMat = new THREE.MeshBasicMaterial({ color: '#ff6a3d', toneMapped: false })
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, l * 1.01), railMat)
      rail.position.set(side * w / 2, h * 0.5 + 0.7, 0)
      rail.rotation.x = -angle
      rampG.add(rail)
    }

    // a floating marker at the lip
    for (const side of [-1, 1]) {
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: '#72f7e8', toneMapped: false }))
      marker.position.set(side * (w / 2 - 1), h + 0.5, l / 2 - 0.5)
      rampG.add(marker)
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: gateGlow,
        color: '#72f7e8',
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }))
      glow.scale.setScalar(2.2)
      glow.position.copy(marker.position)
      rampG.add(glow)
    }

    mergeStaticMeshes(rampG)
    group.add(rampG)
    ramps.push({
      t: spec.t,
      x: s.x,
      z: s.z,
      tx: s.tx,
      tz: s.tz,
      nx: s.nx,
      nz: s.nz,
      width: w,
      length: l,
      height: h
    })
  }

  function rampHeightAt (x, z) {
    for (const r of ramps) {
      const dx = x - r.x
      const dz = z - r.z
      const localX = dx * r.nx + dz * r.nz
      const localZ = dx * r.tx + dz * r.tz
      if (Math.abs(localX) < r.width * 0.48 && localZ > -r.length / 2 && localZ < r.length / 2) {
        return Math.max(0, (localZ + r.length / 2) / r.length * r.height)
      }
    }
    return 0
  }

  /* ---------------- nitro pickups ---------------- */
  const pickups = []
  const pickupTs = [0.07, 0.125, 0.265, 0.37, 0.455, 0.545, 0.705, 0.79, 0.915]
  const pickupGeo = new THREE.TorusGeometry(1.45, 0.19, 8, 24)
  const pickupCoreGeo = new THREE.IcosahedronGeometry(0.52, 1)
  const pickupMat = new THREE.MeshStandardMaterial({
    color: '#53d9ff',
    emissive: '#16b7ff',
    emissiveIntensity: 2.8,
    roughness: 0.22,
    metalness: 0.5
  })
  const pickupCoreMat = new THREE.MeshBasicMaterial({ color: '#d5fbff', toneMapped: false })
  const pickupGlow = makeGlowTexture('rgba(235,255,255,1)', 'rgba(54,190,255,.6)')

  pickupTs.forEach((t, i) => {
    const s = sampleAt(t)
    const side = i % 2 ? 1 : -1
    const offset = side * (4.5 + (i % 3) * 3.2)
    const g = new THREE.Group()
    g.position.set(s.x + s.nx * offset, 1.55, s.z + s.nz * offset)
    const ring = new THREE.Mesh(pickupGeo, pickupMat)
    ring.rotation.x = Math.PI / 2
    g.add(ring)
    const core = new THREE.Mesh(pickupCoreGeo, pickupCoreMat)
    g.add(core)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: pickupGlow,
      color: '#7fe8ff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }))
    glow.scale.setScalar(5.2)
    g.add(glow)
    group.add(g)
    pickups.push({ group: g, x: g.position.x, z: g.position.z, active: true, respawn: 0, baseY: 1.55, phase: i })
  })

  function updatePickups (time, dt) {
    for (const p of pickups) {
      if (!p.active) {
        p.respawn -= dt
        if (p.respawn <= 0) {
          p.active = true
          p.group.visible = true
        }
        continue
      }
      p.group.rotation.y += dt * 1.35
      p.group.position.y = p.baseY + Math.sin(time * 2.1 + p.phase) * 0.24
      p.group.scale.setScalar(1 + Math.sin(time * 3 + p.phase) * 0.04)
    }
  }

  function resetPickups () {
    for (const p of pickups) {
      p.active = true
      p.group.visible = true
      p.respawn = 0
    }
  }

  function setStartLights (state) {
    const color = state === 'go' ? '#52ffb2' : '#ff4747'
    startLampMat.color.set(color)
  }

  let pulse = 0
  function update (time, dt) {
    updateBuoys(time)
    updatePickups(time, dt)
    pulse += dt
    if (pulse > 0.08) {
      pulse = 0
      for (let i = 0; i < gatePulseMats.length; i++) {
        gatePulseMats[i].emissiveIntensity = 2.4 + Math.sin(time * 2.2 + i) * 0.7
      }
    }
  }

  const mapPoints = samples.filter((_, i) => i % 20 === 0).map((s) => [s.x, s.z])

  return {
    group,
    curve,
    length,
    samples,
    sampleAt,
    nearest,
    gates,
    gateTs: GATE_TS,
    buoys: buoyList,
    ramps,
    rampHeightAt,
    pickups,
    resetPickups,
    setStartLights,
    update,
    mapPoints,
    startPoint: sampleAt(0),
    startLampCount: startLamps.length
  }
}
