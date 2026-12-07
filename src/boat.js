import * as THREE from 'three'
import { makeFlagTexture, makeFoamTexture, makeGlowTexture, makeNumberRoundel, makeWakeTexture } from './textures.js'
import { mergeStaticMeshes } from './merge.js'
import { waveHeight } from './waves.js'

const shared = {}

function initShared () {
  if (shared.ready) return
  shared.white = new THREE.MeshStandardMaterial({ color: '#eef2ea', roughness: 0.3, metalness: 0.22 })
  shared.cream = new THREE.MeshStandardMaterial({ color: '#d8ded6', roughness: 0.5, metalness: 0.1 })
  shared.dark = new THREE.MeshStandardMaterial({ color: '#0c1c22', roughness: 0.48, metalness: 0.42 })
  shared.black = new THREE.MeshStandardMaterial({ color: '#050d11', roughness: 0.62, metalness: 0.25 })
  shared.chrome = new THREE.MeshStandardMaterial({ color: '#cfdadd', roughness: 0.16, metalness: 0.92 })
  shared.glass = new THREE.MeshStandardMaterial({
    color: '#a5dfeb',
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false
  })
  shared.seat = new THREE.MeshStandardMaterial({ color: '#b9c3bb', roughness: 0.66 })
  shared.redSeat = new THREE.MeshStandardMaterial({ color: '#4d1017', roughness: 0.58 })
  shared.motor = new THREE.MeshStandardMaterial({ color: '#15242a', roughness: 0.42, metalness: 0.55 })
  shared.flagTex = makeFlagTexture('#ff513d')
  shared.foamTex = makeFoamTexture()
  shared.wakeTex = makeWakeTexture()
  shared.ready = true
}

const HULL_SECTIONS = [
  { z: -3.45, w: 0.78, deck: 0.28, chine: -0.16, keel: -0.36 },
  { z: -3.0, w: 1.05, deck: 0.32, chine: -0.28, keel: -0.54 },
  { z: -2.1, w: 1.19, deck: 0.35, chine: -0.38, keel: -0.66 },
  { z: -1.0, w: 1.22, deck: 0.37, chine: -0.42, keel: -0.71 },
  { z: 0.2, w: 1.16, deck: 0.38, chine: -0.40, keel: -0.68 },
  { z: 1.4, w: 1.00, deck: 0.39, chine: -0.31, keel: -0.55 },
  { z: 2.4, w: 0.70, deck: 0.40, chine: -0.16, keel: -0.32 },
  { z: 3.15, w: 0.32, deck: 0.44, chine: 0.02, keel: -0.02 },
  { z: 3.5, w: 0.04, deck: 0.56, chine: 0.26, keel: 0.16 }
]

function buildHullGeometry () {
  const positions = []
  const groups = []
  let count = 0
  const pushTri = (a, b, c) => {
    positions.push(...a, ...b, ...c)
    count += 3
  }

  for (let i = 0; i < HULL_SECTIONS.length - 1; i++) {
    const a = HULL_SECTIONS[i]
    const b = HULL_SECTIONS[i + 1]
    const ringA = [
      [-a.w, a.deck, a.z],
      [-a.w * 0.94, a.chine, a.z],
      [0, a.keel, a.z],
      [a.w * 0.94, a.chine, a.z],
      [a.w, a.deck, a.z]
    ]
    const ringB = [
      [-b.w, b.deck, b.z],
      [-b.w * 0.94, b.chine, b.z],
      [0, b.keel, b.z],
      [b.w * 0.94, b.chine, b.z],
      [b.w, b.deck, b.z]
    ]
    for (let band = 0; band < 4; band++) {
      const p0 = ringA[band]
      const p1 = ringA[band + 1]
      const p2 = ringB[band + 1]
      const p3 = ringB[band]
      const start = count
      pushTri(p0, p1, p2)
      pushTri(p0, p2, p3)
      // band 0/3 upper = team accent, band 1/2 lower = white gelcoat
      groups.push({ start, count: count - start, materialIndex: band === 0 || band === 3 ? 1 : 0 })
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.computeVertexNormals()
  for (const g of groups) geo.addGroup(g.start, g.count, g.materialIndex)
  return geo
}

function buildDeckGeometry () {
  const positions = []
  for (let i = 0; i < HULL_SECTIONS.length - 1; i++) {
    const a = HULL_SECTIONS[i]
    const b = HULL_SECTIONS[i + 1]
    const al = [-a.w * 0.99, a.deck + 0.015, a.z]
    const ar = [a.w * 0.99, a.deck + 0.015, a.z]
    const bl = [-b.w * 0.99, b.deck + 0.015, b.z]
    const br = [b.w * 0.99, b.deck + 0.015, b.z]
    positions.push(...al, ...ar, ...br, ...al, ...br, ...bl)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.computeVertexNormals()
  return geo
}

function buildCockpit () {
  const cockpit = new THREE.Group()
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.28, 2.55), shared.black)
  tub.position.set(0, 0.46, -0.15)
  cockpit.add(tub)

  // padded coaming around the opening
  const rimMat = shared.cream
  const rimSide = new THREE.BoxGeometry(0.09, 0.16, 2.62)
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(rimSide, rimMat)
    rim.position.set(side * 0.88, 0.58, -0.15)
    cockpit.add(rim)
  }
  const rimBack = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 0.1), rimMat)
  rimBack.position.set(0, 0.58, -1.42)
  cockpit.add(rimBack)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.2, 0.5), shared.dark)
  dash.position.set(0, 0.59, 1.08)
  cockpit.add(dash)

  const seatBaseGeo = new THREE.BoxGeometry(0.5, 0.2, 0.55)
  const seatBackGeo = new THREE.BoxGeometry(0.5, 0.58, 0.14)
  for (const x of [-0.43, 0.43]) {
    const base = new THREE.Mesh(seatBaseGeo, shared.redSeat)
    base.position.set(x, 0.53, 0.34)
    cockpit.add(base)
    const back = new THREE.Mesh(seatBackGeo, shared.redSeat)
    back.position.set(x, 0.83, 0.04)
    back.rotation.x = -0.16
    cockpit.add(back)
    const inset = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 0.02), shared.seat)
    inset.position.set(x, 0.82, 0.12)
    inset.rotation.x = -0.16
    cockpit.add(inset)
  }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.26, 0.55), shared.redSeat)
  bench.position.set(0, 0.52, -0.94)
  cockpit.add(bench)
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.5, 0.14), shared.redSeat)
  benchBack.position.set(0, 0.77, -1.2)
  benchBack.rotation.x = -0.1
  cockpit.add(benchBack)

  // steering wheel + throttle lever
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 6, 18), shared.dark)
  wheel.position.set(-0.43, 0.82, 0.78)
  wheel.rotation.x = -0.42
  cockpit.add(wheel)
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8), shared.chrome)
  hub.position.copy(wheel.position)
  hub.rotation.x = Math.PI / 2 - 0.42
  cockpit.add(hub)

  for (let i = 0; i < 3; i++) {
    const gauge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.025, 10),
      new THREE.MeshBasicMaterial({ color: i === 1 ? '#ffb44d' : '#b7ffff', toneMapped: false })
    )
    gauge.rotation.x = Math.PI / 2 - 0.2
    gauge.position.set(-0.25 + i * 0.24, 0.73, 1.2)
    cockpit.add(gauge)
  }

  // helmeted drivers add scale and life to the cockpit
  const helmetGeo = new THREE.SphereGeometry(0.17, 10, 8)
  for (const [x, helmet] of [[-0.43, '#f5f2e4'], [0.43, '#ffce55']]) {
    const suit = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.28, 4, 8), shared.dark)
    suit.position.set(x, 0.72, 0.2)
    suit.rotation.x = -0.15
    cockpit.add(suit)
    const head = new THREE.Mesh(helmetGeo, new THREE.MeshStandardMaterial({ color: helmet, roughness: 0.3, metalness: 0.1 }))
    head.position.set(x, 0.96, 0.16)
    cockpit.add(head)
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.09, 0.04), shared.glass)
    visor.position.set(x, 0.96, 0.32)
    cockpit.add(visor)
  }
  return cockpit
}

function buildWindshield () {
  const group = new THREE.Group()
  const shape = new THREE.Shape()
  shape.moveTo(-0.83, 0)
  shape.lineTo(0.83, 0)
  shape.lineTo(0.6, 0.62)
  shape.lineTo(-0.6, 0.62)
  shape.lineTo(-0.83, 0)
  const geo = new THREE.ShapeGeometry(shape)
  const glass = new THREE.Mesh(geo, shared.glass)
  glass.position.set(0, 0.72, 1.28)
  glass.rotation.x = -0.5
  group.add(glass)

  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: '#dfeff0', transparent: true, opacity: 0.85 })
  )
  frame.position.copy(glass.position)
  frame.rotation.copy(glass.rotation)
  group.add(frame)

  // centre brace
  const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 5), shared.chrome)
  brace.position.set(0, 1.02, 1.05)
  brace.rotation.x = 1.07
  group.add(brace)
  return group
}

export class Boat {
  constructor (scene, opts = {}) {
    initShared()
    this.scene = scene
    this.accent = new THREE.Color(opts.accent || '#d42e34')
    this.isPlayer = !!opts.isPlayer
    this.number = opts.number || '13'
    this.wake = new Wake(scene, shared.wakeTex, this.isPlayer ? 1 : 0.8)
    this.sprayAccumulator = 0

    const accentMat = new THREE.MeshStandardMaterial({ color: this.accent, roughness: 0.26, metalness: 0.3 })
    const accentDark = new THREE.MeshStandardMaterial({ color: this.accent.clone().multiplyScalar(0.55), roughness: 0.4, metalness: 0.2 })

    const group = new THREE.Group()
    group.name = 'speedboat'
    this.group = group

    const hull = new THREE.Mesh(buildHullGeometry(), [shared.white, accentMat])
    group.add(hull)

    const deck = new THREE.Mesh(buildDeckGeometry(), shared.cream)
    group.add(deck)

    // bow accent wedge
    const bowStripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.025, 1.55), accentMat)
    bowStripe.position.set(0, 0.43, 2.42)
    bowStripe.rotation.x = -0.045
    group.add(bowStripe)

    group.add(buildCockpit())
    group.add(buildWindshield())

    // engine hatch
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 1.25), accentMat)
    hatch.position.set(0, 0.43, -1.72)
    group.add(hatch)
    const hatchTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 1.02), shared.white)
    hatchTop.position.set(0, 0.6, -1.72)
    hatchTop.rotation.z = 0
    group.add(hatchTop)
    const hatchVent = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.18), shared.dark)
    hatchVent.position.set(0, 0.57, -1.4)
    group.add(hatchVent)

    // windscreen side mirrors
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 4), shared.chrome)
      stalk.position.set(side * 0.86, 0.86, 1.12)
      stalk.rotation.z = side * 0.7
      group.add(stalk)
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.04), shared.chrome)
      mirror.position.set(side * 0.98, 0.94, 1.1)
      group.add(mirror)
    }

    // twin outboard motors
    for (const side of [-1, 1]) {
      const engine = new THREE.Group()
      engine.position.set(side * 0.52, 0.38, -3.42)
      const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.62), shared.motor)
      cowling.position.y = 0.22
      engine.add(cowling)
      const cowlTop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.5), accentDark)
      cowlTop.position.y = 0.57
      engine.add(cowlTop)
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.85, 0.2), shared.motor)
      shaft.position.set(0, -0.35, 0.03)
      engine.add(shaft)
      const skeg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.5), shared.chrome)
      skeg.position.set(0, -0.75, -0.06)
      engine.add(skeg)
      const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 8), shared.chrome)
      prop.position.set(0, -0.76, 0.16)
      prop.rotation.x = Math.PI / 2
      engine.add(prop)
      group.add(engine)
    }

    // side rails / rub rail
    const railMat = shared.chrome
    for (const side of [-1, 1]) {
      const railPoints = [
        new THREE.Vector3(side * 1.12, 0.39, 1.4),
        new THREE.Vector3(side * 1.12, 0.42, 0.4),
        new THREE.Vector3(side * 1.08, 0.43, -1.4),
        new THREE.Vector3(side * 0.9, 0.4, -2.6)
      ]
      const railCurve = new THREE.CatmullRomCurve3(railPoints)
      const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 14, 0.028, 4, false), railMat)
      group.add(rail)
    }

    // bow rails
    for (const side of [-1, 1]) {
      const pts = [
        new THREE.Vector3(side * 0.24, 0.6, 3.1),
        new THREE.Vector3(side * 0.62, 0.65, 2.56),
        new THREE.Vector3(side * 0.92, 0.65, 1.86),
        new THREE.Vector3(side * 0.98, 0.62, 1.48)
      ]
      const rail = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.032, 5, false),
        railMat
      )
      group.add(rail)
    }

    // bow light + nav lights
    const navRed = new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false })
    const navGreen = new THREE.MeshBasicMaterial({ color: '#3dff9c', toneMapped: false })
    const navGeo = new THREE.SphereGeometry(0.055, 6, 5)
    const port = new THREE.Mesh(navGeo, navRed)
    port.position.set(-0.88, 0.49, 2.22)
    group.add(port)
    const starboard = new THREE.Mesh(navGeo, navGreen)
    starboard.position.set(0.88, 0.49, 2.22)
    group.add(starboard)

    // number roundels
    const roundelTex = makeNumberRoundel(this.number)
    const roundelMat = new THREE.MeshBasicMaterial({ map: roundelTex, transparent: true, side: THREE.DoubleSide })
    for (const side of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), roundelMat)
      decal.position.set(side * 1.14, 0.16, 1.14)
      decal.rotation.y = side * Math.PI / 2
      group.add(decal)
    }

    // tiny stern flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 4), shared.chrome)
    pole.position.set(0.88, 1.08, -3.0)
    pole.rotation.z = 0.1
    group.add(pole)
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.34),
      new THREE.MeshStandardMaterial({ map: shared.flagTex, side: THREE.DoubleSide, roughness: 0.8 })
    )
    flag.position.set(0.66, 1.45, -3.0)
    flag.rotation.y = Math.PI / 2
    group.add(flag)
    this.flag = flag

    // nitro exhaust flames
    const flameTex = makeGlowTexture('rgba(255,255,255,1)', 'rgba(70,190,255,.65)')
    const flameMat = new THREE.SpriteMaterial({
      map: flameTex,
      color: '#8fe6ff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
    this.flames = []
    for (const side of [-1, 1]) {
      const flame = new THREE.Sprite(flameMat)
      flame.position.set(side * 0.52, 0.42, -3.85)
      flame.scale.set(0.7, 1.8, 1)
      flame.visible = false
      group.add(flame)
      this.flames.push(flame)
    }

    mergeStaticMeshes(group)
    scene.add(group)

    // flat shadow puck
    const shadowTex = makeGlowTexture('rgba(0,0,0,.65)', 'rgba(0,0,0,.32)')
    const shadowGeo = new THREE.PlaneGeometry(3.4, 5.6)
    shadowGeo.rotateX(-Math.PI / 2)
    this.shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.52, depthWrite: false, color: '#000000' })
    )
    this.shadow.renderOrder = 1
    scene.add(this.shadow)
  }

  setVisible (visible) {
    this.group.visible = visible
    this.shadow.visible = visible
    this.wake.setVisible(visible)
  }

  update (dt, time, state) {
    const { x, y, z, heading, speed, steer, airborne, throttle, boosting } = state
    this.group.position.set(x, y, z)
    this.group.rotation.y = heading

    this.shadow.position.set(x, 0.06, z)
    this.shadow.rotation.y = -heading
    this.shadow.material.opacity = airborne ? 0.22 : 0.48
    const sq = 1 + Math.min(0.32, speed * 0.006)
    this.shadow.scale.set(sq, 1, sq * (1 + Math.min(0.4, speed * 0.009)))

    // flutter flag
    this.flag.rotation.z = Math.sin(time * 9 + x * 0.4) * 0.12 - 0.08

    if (!airborne) {
      this.wake.update(dt, time, x, z, heading, speed, y)
      if (this.isPlayer) {
        this.sprayAccumulator += dt * (18 + speed * 2.2 + Math.abs(steer) * 52 + (boosting ? 85 : 0))
        while (this.sprayAccumulator > 1) {
          this.sprayAccumulator -= 1
          this.spawnSpray(x, z, heading, speed, steer, y)
        }
      }
    }
    this.wake.setIntensity(Math.min(1, speed / 16 + (throttle > 0.2 ? 0.15 : 0)))

    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i]
      f.visible = !!boosting && !airborne
      if (f.visible) {
        const pulse = 1 + Math.sin(time * 40 + i * 2.1) * 0.18
        f.scale.set(0.7 * pulse, (1.5 + Math.random() * 0.6) * pulse, 1)
      }
    }
  }

  spawnSpray (x, z, heading, speed, steer, y) {
    if (speed < 2.5) return
    const fx = Math.sin(heading)
    const fz = Math.cos(heading)
    const rx = fz
    const rz = -fx
    const side = Math.random() > 0.5 ? 1 : -1
    const turnBias = steer * speed * 0.12
    const back = -3.1
    const px = x + fx * back + rx * side * 0.85
    const pz = z + fz * back + rz * side * 0.85
    const spread = 1.4 + speed * 0.05
    spray.spawn(
      px, Math.max(0.18, y - 0.18), pz,
      fx * -speed * 0.16 + rx * side * (spread + Math.abs(turnBias)) + Math.random() * 0.6,
      1.1 + Math.random() * 2.0 + speed * 0.04,
      fz * -speed * 0.16 + rz * side * (spread + Math.abs(turnBias)) + Math.random() * 0.6,
      0.13 + Math.random() * 0.3,
      0.42 + Math.random() * 0.5
    )
  }

  splashBurst (x, y, z, amount = 30, strength = 1) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 0.5 + Math.random() * 2.4
      spray.spawn(
        x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r,
        Math.cos(a) * (2 + Math.random() * 4) * strength,
        (2.2 + Math.random() * 4.5) * strength,
        Math.sin(a) * (2 + Math.random() * 4) * strength,
        0.5 + Math.random() * 0.8,
        0.8 + Math.random() * 0.8
      )
    }
  }

  resetWake () {
    this.wake.clear()
  }
}

/* ------------------------------------------------------------------ */
/* foam wake ribbon                                                    */
/* ------------------------------------------------------------------ */
class Wake {
  constructor (scene, texture, scale = 1) {
    this.scale = scale
    this.points = []
    this.max = 72
    this.timer = 0
    this.intensity = 0

    const geo = new THREE.BufferGeometry()
    const verts = new Float32Array(this.max * 2 * 3)
    const uvs = new Float32Array(this.max * 2 * 2)
    const alpha = new Float32Array(this.max * 2)
    const indices = []
    for (let i = 0; i < this.max - 1; i++) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage))
    geo.setIndex(indices)
    this.geo = geo
    this.verts = verts
    this.uvs = uvs
    this.alpha = alpha

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: texture },
        uTime: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute float aAlpha;
        varying float vAlpha;
        varying vec2 vUv;
        void main(){
          vAlpha = aAlpha;
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D map;
        uniform float uTime;
        varying float vAlpha;
        varying vec2 vUv;
        void main(){
          float foam = texture2D(map, vec2(vUv.x, vUv.y * 4.0 + uTime * 0.015)).a;
          vec2 edge = smoothstep(vec2(0.0), vec2(0.14), vUv) * smoothstep(vec2(1.0), vec2(0.86), vUv);
          float a = foam * vAlpha * edge.x * edge.y * 1.0;
          if (a < 0.006) discard;
          gl_FragColor = vec4(vec3(0.93, 1.0, 1.0), a);
        }
      `
    })
    this.mesh = new THREE.Mesh(geo, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.mesh.visible = false
    scene.add(this.mesh)
    this._tmp = new THREE.Vector3()
    this._lastX = 0
    this._lastZ = 0
  }

  setVisible (v) { this.mesh.visible = v }
  setIntensity (v) { this.intensity = v }

  clear () {
    this.points.length = 0
    this.mesh.visible = false
  }

  update (dt, time, x, z, heading, speed, y) {
    this.material.uniforms.uTime.value = time
    if (speed < 2.2) {
      if (this.points.length > 0) {
        // let existing foam dissipate upward
        for (const p of this.points) p.life -= dt * 1.2
        this.points = this.points.filter(p => p.life > 0)
        for (const p of this.points) p.y = waveHeight(p.x, p.z, time) + 0.045
        this.rebuild(time)
      }
      if (this.points.length === 0) this.mesh.visible = false
      return
    }

    const fx = Math.sin(heading)
    const fz = Math.cos(heading)
    const dx = x - this._lastX
    const dz = z - this._lastZ
    if (dx * dx + dz * dz > 1.04) {
      this._lastX = x
      this._lastZ = z
      this.points.unshift({
        x: x - fx * 2.9,
        z: z - fz * 2.9,
        life: 1,
        y: y - 0.27,
        phase: Math.random() * 6.28
      })
      if (this.points.length > this.max) this.points.pop()
    }

    for (const p of this.points) p.life -= dt * 0.165
    const alive = this.points.filter(p => p.life > 0)
    this.points = alive
    for (const p of this.points) p.y = waveHeight(p.x, p.z, time) + 0.045
    this.rebuild(time)
  }

  rebuild (time) {
    const n = this.points.length
    if (n < 2) { this.mesh.visible = n > 0; return }
    this.mesh.visible = true
    let v = 0
    let uv = 0
    let ai = 0

    for (let i = 0; i < n; i++) {
      const p = this.points[i]
      const prev = this.points[Math.min(n - 1, i + 1)]
      const next = this.points[Math.max(0, i - 1)]
      let tx = next.x - prev.x
      let tz = next.z - prev.z
      const len = Math.hypot(tx, tz) || 1
      tx /= len; tz /= len
      const rx = tz
      const rz = -tx
      const age = 1 - p.life
      const width = (0.7 + age * (5.1 + this.intensity * 2.6)) * this.scale
      const px = p.x + rx * width
      const pz = p.z + rz * width
      const qx = p.x - rx * width
      const qz = p.z - rz * width

      this.verts[v++] = px
      this.verts[v++] = p.y
      this.verts[v++] = pz
      this.verts[v++] = qx
      this.verts[v++] = p.y
      this.verts[v++] = qz

      this.uvs[uv++] = 0
      this.uvs[uv++] = i / n
      this.uvs[uv++] = 1
      this.uvs[uv++] = i / n

      const a = Math.min(1, p.life * 1.2) * (0.52 + this.intensity * 0.68)
      this.alpha[ai++] = a * (0.8 + Math.sin(time * 7 + p.phase) * 0.2)
      this.alpha[ai++] = a * (0.8 + Math.cos(time * 6 + p.phase) * 0.2)
    }

    this.geo.attributes.position.needsUpdate = true
    this.geo.attributes.uv.needsUpdate = true
    this.geo.attributes.aAlpha.needsUpdate = true
    this.geo.setDrawRange(0, (n - 1) * 6)
  }
}

/* ------------------------------------------------------------------ */
/* spray particle system                                               */
/* ------------------------------------------------------------------ */
class SpraySystem {
  constructor (scene) {
    initShared()
    this.count = 900
    this.cursor = 0
    this.positions = new Float32Array(this.count * 3)
    this.sizes = new Float32Array(this.count)
    this.alphas = new Float32Array(this.count)
    this.vel = new Float32Array(this.count * 3)
    this.life = new Float32Array(this.count)
    this.maxLife = new Float32Array(this.count)
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage))
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: shared.foamTex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main(){
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (330.0 / max(1.0, -mv.z));
          gl_PointSize = clamp(gl_PointSize, 1.0, 70.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D map;
        varying float vAlpha;
        void main(){
          vec4 t = texture2D(map, gl_PointCoord);
          float a = t.a * vAlpha;
          if (a < 0.008) discard;
          gl_FragColor = vec4(0.91, 0.99, 1.0, a);
        }
      `
    })
    this.points = new THREE.Points(this.geo, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 3
    scene.add(this.points)
  }

  spawn (x, y, z, vx, vy, vz, size, life) {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.count
    this.positions[i * 3] = x
    this.positions[i * 3 + 1] = y
    this.positions[i * 3 + 2] = z
    this.vel[i * 3] = vx
    this.vel[i * 3 + 1] = vy
    this.vel[i * 3 + 2] = vz
    this.sizes[i] = size
    this.life[i] = life
    this.maxLife[i] = life
    this.alphas[i] = 0.9
  }

  update (dt) {
    const pos = this.positions
    const vel = this.vel
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) { this.alphas[i] = 0; continue }
      this.life[i] -= dt
      if (this.life[i] <= 0) { this.alphas[i] = 0; continue }
      const i3 = i * 3
      vel[i3 + 1] -= 11 * dt
      const drag = 1 - 2.1 * dt
      vel[i3] *= drag
      vel[i3 + 2] *= drag
      pos[i3] += vel[i3] * dt
      pos[i3 + 1] += vel[i3 + 1] * dt
      pos[i3 + 2] += vel[i3 + 2] * dt
      if (pos[i3 + 1] < 0.05) {
        pos[i3 + 1] = 0.05
        vel[i3 + 1] *= -0.22
      }
      const u = this.life[i] / this.maxLife[i]
      this.alphas[i] = Math.min(1, u * 1.8) * Math.min(1, (1 - u) * 8) * 0.85
      this.sizes[i] += dt * 0.55
    }
    this.geo.attributes.position.needsUpdate = true
    this.geo.attributes.aSize.needsUpdate = true
    this.geo.attributes.aAlpha.needsUpdate = true
  }
}

export let spray = null
export function initSpray (scene) {
  spray = new SpraySystem(scene)
  return spray
}
