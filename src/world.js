import * as THREE from 'three'
import { makeGlowTexture } from './textures.js'
import { mergeStaticMeshes } from './merge.js'

const palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#6b5537', roughness: 0.95, flatShading: true })
const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#1d5e3b', roughness: 0.8, side: THREE.DoubleSide, flatShading: true })
const lighthouseWhite = new THREE.MeshStandardMaterial({ color: '#eef3ee', roughness: 0.7 })
const lighthouseRed = new THREE.MeshStandardMaterial({ color: '#c14c3f', roughness: 0.68 })
const lighthouseDark = new THREE.MeshStandardMaterial({ color: '#1a2d31', roughness: 0.6, metalness: 0.3 })
const lighthouseGlass = new THREE.MeshStandardMaterial({ color: '#ffe9a6', emissive: '#ffcf63', emissiveIntensity: 3.4, roughness: 0.2, metalness: 0.1 })
const distantMats = [
  new THREE.MeshStandardMaterial({ color: '#3b5c56', roughness: 1, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#486961', roughness: 1, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#33534f', roughness: 1, flatShading: true })
]

function mulberry32 (seed) {
  return function () {
    seed |= 0
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const SUN_DIR = new THREE.Vector3(-0.44, 0.70, 0.56).normalize()

export function createSky (scene) {
  const geometry = new THREE.SphereGeometry(4200, 40, 24)
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: SUN_DIR.clone() },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),
                   mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);
      }
      float fbm(vec2 p){
        float v=0.0, a=0.5;
        for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(11.7,-4.2); a*=0.5; }
        return v;
      }

      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;

        vec3 zenith = vec3(0.045,0.225,0.475);
        vec3 mid = vec3(0.19,0.53,0.76);
        vec3 horizon = vec3(0.66,0.855,0.91);
        float h = clamp(y, 0.0, 1.0);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, zenith, smoothstep(0.14, 0.85, h));

        // warm light pooling around the sun
        float sunDot = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0,0.73,0.39) * pow(sunDot, 8.0) * 0.26;
        col += vec3(1.0,0.86,0.63) * pow(sunDot, 180.0) * 0.9;
        float disk = smoothstep(0.99935, 0.9998, sunDot);
        col = mix(col, vec3(1.0,0.97,0.87), disk);

        // projected cloud deck
        vec2 cp = d.xz / max(d.y + 0.14, 0.045);
        cp = cp * 0.85 + vec2(uTime * 0.004, uTime * 0.0015);
        float clouds = fbm(cp * 1.7 + 8.0);
        clouds = smoothstep(0.51, 0.76, clouds);
        clouds *= smoothstep(0.015, 0.2, y) * (1.0 - smoothstep(0.72, 0.97, y));
        vec3 cloudCol = mix(vec3(0.63,0.73,0.79), vec3(1.0,0.965,0.9), pow(sunDot, 3.0));
        col = mix(col, cloudCol, clouds * 0.72);

        // wispy high cloud streaks
        vec2 sp = d.xz / max(d.y + 0.05, 0.02);
        float streak = fbm(vec2(sp.x * 0.5, sp.y * 3.4) + vec2(2.0, uTime * 0.002));
        streak = smoothstep(0.6, 0.82, streak) * smoothstep(0.1, 0.35, y);
        col = mix(col, vec3(0.94,0.97,0.99), streak * 0.26);

        // haze band at sea level
        col = mix(vec3(0.71,0.87,0.91), col, smoothstep(-0.015, 0.14, y));

        // below the horizon is never seen, but keep a deep sea tone
        col = mix(vec3(0.09,0.30,0.36), col, smoothstep(-0.35, 0.0, y));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
  const sky = new THREE.Mesh(geometry, material)
  sky.frustumCulled = false
  sky.renderOrder = -2
  sky.name = 'sky'
  scene.add(sky)
  return { mesh: sky, material }
}

function makePalm (rand) {
  const group = new THREE.Group()
  const trunkMat = palmTrunkMat
  const leafMat = palmLeafMat
  const height = 7 + rand() * 4
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.5, height, 5, 3), trunkMat)
  trunk.position.y = height / 2
  trunk.rotation.z = (rand() - 0.5) * 0.16
  group.add(trunk)

  const leafGeo = new THREE.ConeGeometry(0.85, 5.4, 4, 1, true)
  leafGeo.translate(0, 2.7, 0)
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(leafGeo, leafMat)
    leaf.position.y = height - 0.2
    leaf.rotation.y = (i / 6) * Math.PI * 2 + rand() * 0.5
    leaf.rotation.z = 0.9 + rand() * 0.32
    leaf.scale.set(1, 0.8 + rand() * 0.35, 0.28)
    group.add(leaf)
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.45, 5, 4), trunkMat)
  crown.position.y = height
  group.add(crown)
  return group
}

function makeRock (rand, radius, height, material) {
  const geo = new THREE.DodecahedronGeometry(radius, 1)
  const positions = geo.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const y = positions.getY(i)
    const z = positions.getZ(i)
    const n = 0.82 + rand() * 0.34
    positions.setXYZ(i, x * n, y * (height / radius) * n, z * n)
  }
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, material)
  mesh.position.y = height * 0.34
  mesh.rotation.y = rand() * Math.PI * 2
  return mesh
}

function makeIsland (rand, scene, x, z, scale, rockMat, mossMat, sandMat) {
  const group = new THREE.Group()
  group.position.set(x, 0, z)

  const base = makeRock(rand, 23, 26, rockMat)
  base.scale.set(scale, scale * (0.8 + rand() * 0.6), scale)
  group.add(base)

  const shoulder = makeRock(rand, 13, 13, rockMat)
  shoulder.position.set(14 * scale, 2, -7 * scale)
  shoulder.scale.setScalar(scale * 0.8)
  group.add(shoulder)

  const plateau = new THREE.Mesh(
    new THREE.CylinderGeometry(14 * scale, 17 * scale, 2.6, 9, 1),
    sandMat
  )
  plateau.position.y = 21 * scale
  group.add(plateau)

  // scrubby vegetation clumps
  const greenGeo = new THREE.IcosahedronGeometry(1, 0)
  for (let i = 0; i < 7; i++) {
    const bush = new THREE.Mesh(greenGeo, mossMat)
    const a = rand() * Math.PI * 2
    const r = rand() * 11 * scale
    bush.position.set(Math.cos(a) * r, 22.4 * scale, Math.sin(a) * r)
    bush.scale.set(2.1 + rand() * 3, 0.9 + rand() * 1.8, 2.1 + rand() * 3)
    bush.rotation.y = rand() * 3
    group.add(bush)
  }

  for (let i = 0; i < 2; i++) {
    const palm = makePalm(rand)
    const a = rand() * Math.PI * 2
    const r = (4 + rand() * 7) * scale
    palm.position.set(Math.cos(a) * r, 22 * scale, Math.sin(a) * r)
    palm.scale.setScalar(0.8 + rand() * 0.45)
    group.add(palm)
  }

  // low boulders in the surf
  for (let i = 0; i < 5; i++) {
    const b = makeRock(rand, 2.5 + rand() * 5, 3 + rand() * 4, rockMat)
    const a = rand() * Math.PI * 2
    b.position.set(Math.cos(a) * 27 * scale, 0.7, Math.sin(a) * 27 * scale)
    group.add(b)
  }

  // sandy skirt just under the surface
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(27 * scale, 32 * scale, 1.6, 14, 1),
    new THREE.MeshStandardMaterial({ color: '#b8a874', roughness: 1, transparent: true, opacity: 0.5 })
  )
  skirt.position.y = -0.7
  group.add(skirt)

  return { group, top: 22 * scale }
}

function makeLighthouse (rand, scale) {
  const group = new THREE.Group()
  const white = lighthouseWhite
  const red = lighthouseRed
  const dark = lighthouseDark
  const glass = lighthouseGlass

  const total = 30
  const bands = 6
  let y = 0
  for (let i = 0; i < bands; i++) {
    const h = total / bands
    const r0 = 4.2 - (i / bands) * 1.7
    const r1 = 4.2 - ((i + 1) / bands) * 1.7
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 12, 1), i % 2 ? white : red)
    band.position.y = y + h / 2
    group.add(band)
    y += h
  }

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.55, 12), dark)
  deck.position.y = total
  group.add(deck)
  const railing = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.09, 4, 18), dark)
  railing.rotation.x = Math.PI / 2
  railing.position.y = total + 1.5
  group.add(railing)
  for (let i = 0; i < 10; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.3, 4), dark)
    const a = (i / 10) * Math.PI * 2
    post.position.set(Math.cos(a) * 3.2, total + 0.85, Math.sin(a) * 3.2)
    group.add(post)
  }

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.45, 4.4, 10), glass)
  lantern.position.y = total + 2.6
  group.add(lantern)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 2.8, 12), red)
  roof.position.y = total + 6.1
  group.add(roof)
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), dark)
  finial.position.y = total + 7.7
  group.add(finial)

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('rgba(255,255,240,1)', 'rgba(255,214,120,.55)'),
    color: '#ffe7a4',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }))
  glow.scale.setScalar(16)
  glow.position.y = total + 2.7
  group.add(glow)

  // twin sweeping beams
  const beamGroup = new THREE.Group()
  beamGroup.position.y = total + 2.7
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ffe2a0',
    transparent: true,
    opacity: 0.085,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const beamGeo = new THREE.ConeGeometry(6.5, 110, 16, 1, true)
  beamGeo.translate(0, -55, 0)
  const beamA = new THREE.Mesh(beamGeo, beamMat)
  beamA.rotation.z = Math.PI / 2
  beamA.rotation.y = 0
  const beamB = new THREE.Mesh(beamGeo, beamMat)
  beamB.rotation.z = -Math.PI / 2
  beamGroup.add(beamA, beamB)
  beamA.position.x = 1
  beamB.position.x = -1
  group.add(beamGroup)

  group.scale.setScalar(scale)
  return { group, beams: beamGroup }
}

function makeDistantIsland (rand, x, z, scale) {
  const mat = distantMats[Math.floor(rand() * distantMats.length)]
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.ConeGeometry((35 + rand() * 55), (28 + rand() * 50), 7 + Math.floor(rand() * 4), 1)
    const m = new THREE.Mesh(geo, mat)
    m.position.set((rand() - 0.5) * 60, (28 + rand() * 50) * 0.28, (rand() - 0.5) * 50)
    m.rotation.y = rand() * 6
    m.scale.set(1 + rand() * 0.6, 1, 0.7 + rand() * 0.5)
    group.add(m)
  }
  group.scale.setScalar(scale)
  return group
}

export function buildEnvironment (scene) {
  scene.fog = new THREE.Fog(0xa9d9e0, 420, 1900)

  const hemi = new THREE.HemisphereLight(0xe4fbff, 0x2d7a7d, 2.1)
  scene.add(hemi)

  const sun = new THREE.DirectionalLight(0xfff2d4, 3.15)
  sun.position.copy(SUN_DIR).multiplyScalar(300)
  scene.add(sun)

  const fill = new THREE.DirectionalLight(0x8ed9e8, 0.95)
  fill.position.set(120, 80, -220)
  scene.add(fill)

  const rand = mulberry32(9917)
  const envStatic = new THREE.Group()
  envStatic.name = 'coastline'
  scene.add(envStatic)
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#6f7c68',
    roughness: 0.98,
    flatShading: true
  })
  const mossMat = new THREE.MeshStandardMaterial({
    color: '#347a4f',
    roughness: 0.95,
    flatShading: true
  })
  const sandMat = new THREE.MeshStandardMaterial({
    color: '#d3bf8b',
    roughness: 1,
    flatShading: true
  })

  // Ring of coves and cliffs
  const islands = [
    { a: -2.84, r: 440, s: 1.32 },
    { a: -2.28, r: 690, s: 1.75 },
    { a: -1.55, r: 520, s: 1.05 },
    { a: -0.78, r: 760, s: 2.25 },
    { a: -0.08, r: 640, s: 1.35 },
    { a: 0.62, r: 800, s: 2.05 },
    { a: 1.22, r: 520, s: 0.95 },
    { a: 1.82, r: 730, s: 1.7 },
    { a: 2.5, r: 480, s: 1.18 },
    { a: 3.06, r: 820, s: 2.1 },
    { a: 3.72, r: 630, s: 1.42 }
  ]
  const lighthouses = []
  const beamMeshes = new Set()
  islands.forEach((isl, index) => {
    const x = Math.cos(isl.a) * isl.r
    const z = Math.sin(isl.a) * isl.r
    const island = makeIsland(rand, scene, x, z, isl.s, rockMat, mossMat, sandMat)
    envStatic.add(island.group)
    if (index === 4 || index === 9) {
      const lh = makeLighthouse(rand, index === 4 ? 1.0 : 0.85)
      lh.group.position.set(x, island.top, z)
      lh.group.rotation.y = rand() * Math.PI * 2
      envStatic.add(lh.group)
      lighthouses.push(lh)
      for (const child of lh.beams.children) beamMeshes.add(child)
    }
  })

  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2
    const r = 1050 + rand() * 950
    envStatic.add(makeDistantIsland(rand, Math.cos(a) * r, Math.sin(a) * r, 1.2 + rand() * 1.8))
  }

  // A close rocky outcrop gives the start straight a landmark
  const outcrop = makeIsland(rand, scene, -330, 120, 0.62, rockMat, mossMat, sandMat)
  envStatic.add(outcrop.group)

  // Merge the entire coastline into a handful of draw calls.
  mergeStaticMeshes(envStatic, beamMeshes)

  // Seabirds, just a few looping silhouettes
  const birdMat = new THREE.LineBasicMaterial({ color: 0x2d4248, transparent: true, opacity: 0.55 })
  const birds = []
  const birdGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-1.2, 0, 0.3),
    new THREE.Vector3(0, 0, -0.15),
    new THREE.Vector3(1.2, 0, 0.3)
  ])
  for (let i = 0; i < 9; i++) {
    const bird = new THREE.Line(birdGeo, birdMat)
    const a = rand() * Math.PI * 2
    const r = 120 + rand() * 260
    bird.position.set(Math.cos(a) * r, 34 + rand() * 30, Math.sin(a) * r)
    bird.userData = { a, r, y: bird.position.y, speed: 0.05 + rand() * 0.05, flap: rand() * 6 }
    bird.scale.setScalar(1.2 + rand())
    scene.add(bird)
    birds.push(bird)
  }

  let time = 0
  return {
    sun,
    sunDir: SUN_DIR,
    update (dt) {
      time += dt
      for (const lh of lighthouses) {
        lh.beams.rotation.y = time * 0.24
      }
      for (const bird of birds) {
        const u = bird.userData
        u.a += u.speed * dt
        bird.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(time * 0.7 + u.flap) * 2.2, Math.sin(u.a) * u.r)
        bird.rotation.y = -u.a + Math.PI / 2
        bird.rotation.z = Math.sin(time * 8 + u.flap) * 0.18
      }
    }
  }
}
