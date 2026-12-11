import * as THREE from 'three';
import { ISLANDS, YACHTS, GATE_FRACTIONS, COURSE_LENGTH, pointAtDistance, courseCurve } from './course.js';
import { makeBannerTexture, makeFoamTexture, makeGlowTexture, makeTextTexture, mulberry32 } from './util.js';
import { waveHeight } from './waves.js';

export const SUN_DIR = new THREE.Vector3(0.78, 0.165, -0.52).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.68, 0.38);
export const FOG_COLOR = new THREE.Color(0.62, 0.41, 0.33);

const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const skyFrag = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uSunDir;
  uniform vec3 uHorizon;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform float uTime;

  float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
  }
  float fbm(vec2 p){
    float v=0.0, a=0.5;
    for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(17.1,9.3); a*=0.5; }
    return v;
  }

  void main(){
    vec3 d = normalize(vDir);
    float y = max(d.y, 0.0);
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, y));
    col = mix(col, uZenith, pow(smoothstep(0.02, 0.9, y), 0.72));

    float sd = clamp(dot(d, uSunDir), 0.0, 1.0);
    float sunGlow = pow(sd, 260.0);
    float sunHalo = pow(sd, 14.0);

    // Golden cloud deck: a projected plane so bands converge on the horizon.
    vec2 cuv = d.xz / (max(d.y, 0.001) + 0.075);
    float n1 = fbm(cuv * vec2(0.55, 1.4) + vec2(uTime * 0.0035, 0.0));
    float n2 = fbm(cuv * vec2(1.2, 2.8) - vec2(uTime * 0.006, 0.0));
    float clouds = smoothstep(0.50, 0.78, n1 * 0.7 + n2 * 0.4);
    clouds *= smoothstep(0.01, 0.10, d.y) * smoothstep(0.92, 0.30, d.y);
    vec3 cloudLit = mix(vec3(0.42, 0.16, 0.25), vec3(1.9, 0.72, 0.26), pow(sd, 2.6));
    vec3 cloudShadow = vec3(0.14, 0.09, 0.19);
    vec3 cloudCol = mix(cloudShadow, cloudLit, 0.24 + pow(sd, 2.4) * 0.76);
    col = mix(col, cloudCol, clouds * 0.68);

    // Low haze band and sun.
    col += uHorizon * pow(1.0 - y, 11.0) * 0.38;
    col += vec3(1.0, 0.48, 0.16) * sunHalo * 0.6;
    col += vec3(1.0, 0.75, 0.42) * sunGlow * 3.4;
    float disk = smoothstep(0.9995, 0.99982, sd);
    col = mix(col, vec3(1.0, 0.94, 0.78) * 14.0, disk);
    col += vec3(1.0, 0.80, 0.50) * pow(sd, 420.0) * 6.0;

    // Below horizon (seen only in reflections) fades to warm sea haze. A dark
    // grey fill here turns into black cut-outs on the mirrored ocean, so keep
    // it close to the sunset horizon colour.
    col = mix(vec3(0.48, 0.26, 0.20), col, smoothstep(-0.16, 0.0, d.y));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function noise2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

export class Environment {
  constructor(scene, renderer, camera) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.time = 0;
    this.gates = [];
    this.buoys = [];
    this.yachts = [];
    this.birds = [];
    this.lighthouse = null;
    this.glowTex = makeGlowTexture();
    this.foamTex = makeFoamTexture(128);
    this.buildSky();
    this.buildLights();
    this.buildIslands();
    this.buildPalms();
    this.buildLighthouse();
    this.buildYachts();
    this.buildGates();
    this.buildBuoys();
    this.buildBirds();
    this.buildDistantIslands();
    this.buildEnvMap();
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(6200, 40, 24);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: SUN_DIR },
        uHorizon: { value: new THREE.Color(1.0, 0.35, 0.085) },
        uMid: { value: new THREE.Color(0.47, 0.20, 0.38) },
        uZenith: { value: new THREE.Color(0.028, 0.085, 0.26) },
        uTime: { value: 0 },
      },
    });
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.sky.renderOrder = -100;
    // Layer 1 is the "sky only" layer used by the planar reflection pass.
    // The main camera sees both layers, the mirrored camera renders the sky
    // unclipped first and then the world layer with the water clip plane.
    this.sky.layers.set(1);
    this.scene.add(this.sky);
    this.camera.layers.enable(1);

    // Additive haze/sun card near the horizon, sold as atmosphere depth.
    this.hazeMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: new THREE.Color(1.0, 0.6, 0.3),
      transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    });
    this.sunCard = new THREE.Mesh(new THREE.PlaneGeometry(1100, 480), this.hazeMat);
    this.sunCard.position.copy(SUN_DIR).multiplyScalar(5200);
    this.sunCard.lookAt(0, 240, 0);
    this.sunCard.renderOrder = -90;
    this.sunCard.layers.set(1);
    this.scene.add(this.sunCard);
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight(0xd8bfa8, 0x203936, 1.5);
    this.scene.add(hemi);
    this.scene.add(new THREE.AmbientLight(0x3a4654, 0.34));
    const sun = new THREE.DirectionalLight(0xffb979, 3.6);
    sun.position.copy(SUN_DIR).multiplyScalar(800);
    sun.target.position.set(0, 0, 0);
    this.scene.add(sun, sun.target);
    this.sun = sun;
    const rim = new THREE.DirectionalLight(0x7fb2cf, 0.85);
    rim.position.set(-300, 220, 500);
    this.scene.add(rim);
    this.rim = rim;
    // Warm bounce from the camera side keeps shadowed cliffs and the boat's
    // stern readable against the low sun.
    const fill = new THREE.DirectionalLight(0xffd9b4, 1.05);
    fill.position.set(-380, 260, 480);
    fill.target.position.set(0, 0, 0);
    this.scene.add(fill, fill.target);
    this.fill = fill;
  }

  buildIslands() {
    this.islandGroup = new THREE.Group();
    this.scene.add(this.islandGroup);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x5b5048, roughness: 0.92, metalness: 0.05, flatShading: true,
    });
    const cliffMat = new THREE.MeshStandardMaterial({
      color: 0x574a40, roughness: 0.95, metalness: 0.04, flatShading: true,
    });
    this.islandMaterials = { rockMat, cliffMat };

    for (const isl of ISLANDS) {
      const group = new THREE.Group();
      group.position.set(isl.x, 0, isl.z);
      const rnd = mulberry32(isl.seed * 1000 + 7);
      if (isl.type === 'stack') {
        this.makeSeaStack(group, isl, rnd);
      } else {
        this.makeTerrain(group, isl, rnd);
      }
      if (isl.type === 'lighthouse') this.lighthouseSpot = { x: isl.x, z: isl.z, r: isl.r };
      this.islandGroup.add(group);
      // Shoreline foam ring.
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(isl.r * 0.98, isl.r * 1.08, 80),
        new THREE.MeshBasicMaterial({
          map: this.foamTex, transparent: true, opacity: 0.28, color: 0xdff6ee,
          depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(isl.x, 0.26, isl.z);
      ring.renderOrder = 1;
      this.scene.add(ring);
    }
  }

  makeTerrain(group, isl, rnd) {
    const RAD = isl.r, H = isl.h;
    const rings = 28, segs = 88;
    const positions = [];
    const colors = [];
    const indices = [];
    const cLow = new THREE.Color(0xcdbb92);
    const cGreen = new THREE.Color(0x2f5d30);
    const cDeepGreen = new THREE.Color(0x1d4227);
    const cRock = new THREE.Color(0x6e6154);
    const cDark = new THREE.Color(0x4b4038);
    for (let ri = 0; ri <= rings; ri++) {
      const r = ri / rings;
      for (let si = 0; si < segs; si++) {
        const a = (si / segs) * Math.PI * 2;
        const wobble = 1 + 0.13 * noise2(Math.cos(a) * 2.2 + isl.seed, Math.sin(a) * 2.2) + 0.05 * noise2(Math.cos(a) * 7 + isl.seed, Math.sin(a) * 7);
        const rr = r * wobble;
        const x = Math.cos(a) * RAD * rr;
        const z = Math.sin(a) * RAD * rr;
        let profile = Math.pow(Math.max(0, 1 - rr), 1.32);
        let h = profile * H;
        h += noise2(x * 0.045 + isl.seed, z * 0.045) * H * 0.055 * (1 - rr * 0.5);
        h += noise2(x * 0.15, z * 0.15 + isl.seed) * H * 0.018 * (1 - rr);
        if (isl.type === 'volcano') {
          const crater = Math.exp(-Math.pow(rr / 0.14, 2));
          h -= crater * H * 0.16;
          h += Math.pow(Math.max(0, 1 - rr), 0.35) * H * 0.10 * (0.5 + 0.5 * noise2(a * 4, isl.seed));
        }
        if (ri === rings) h = -2.2;
        positions.push(x, h, z);
        const hn = Math.min(1, h / H);
        let col;
        if (h < 2.2) col = cLow.clone().lerp(new THREE.Color(0x9c8b66), rnd() * 0.3);
        else if (hn < 0.42) col = cGreen.clone().lerp(cDeepGreen, rnd() * 0.5);
        else if (hn < 0.68) col = cGreen.clone().lerp(cRock, (hn - 0.42) / 0.26 * (0.55 + rnd() * 0.4));
        else col = cRock.clone().lerp(cDark, Math.min(1, (hn - 0.68) / 0.3 + rnd() * 0.2));
        col.offsetHSL((rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.05);
        colors.push(col.r, col.g, col.b);
      }
    }
    for (let ri = 0; ri < rings; ri++) {
      for (let si = 0; si < segs; si++) {
        const a = ri * segs + si;
        const b = ri * segs + ((si + 1) % segs);
        const c = (ri + 1) * segs + si;
        const d = (ri + 1) * segs + ((si + 1) % segs);
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 });
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);

    // Rocky outcrops jutting out of the slopes.
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const count = isl.type === 'volcano' ? 48 : 24;
    for (let i = 0; i < count; i++) {
      const rr = 0.35 + rnd() * 0.58;
      const a = rnd() * Math.PI * 2;
      const y = Math.pow(1 - rr, 1.32) * H + 1.2;
      const rock = new THREE.Mesh(rockGeo, this.islandMaterials.rockMat);
      rock.position.set(Math.cos(a) * RAD * rr, y, Math.sin(a) * RAD * rr);
      rock.scale.set(1.6 + rnd() * 4.2, 1.4 + rnd() * 4.8, 1.6 + rnd() * 4.2);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      group.add(rock);
    }

    // Green canopy patches on the lower/mid slopes.
    const bushGeo = new THREE.IcosahedronGeometry(1, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2b5933, roughness: 0.95, flatShading: true });
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 220);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < 220; i++) {
      const rr = 0.08 + Math.pow(rnd(), 0.7) * 0.78;
      const a = rnd() * Math.PI * 2;
      const y = Math.pow(1 - rr, 1.32) * H + 0.5;
      if (y > H * 0.2 && rnd() < 0.35) { s.setScalar(0.001); p.set(0, -100, 0); }
      else {
        p.set(Math.cos(a) * RAD * rr * (0.9 + rnd() * 0.2), y, Math.sin(a) * RAD * rr * (0.9 + rnd() * 0.2));
        s.set(1.6 + rnd() * 3.4, 1.1 + rnd() * 2.2, 1.6 + rnd() * 3.4);
      }
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 3);
      m.compose(p, q, s);
      bushes.setMatrixAt(i, m);
    }
    bushes.instanceMatrix.needsUpdate = true;
    group.add(bushes);
  }

  makeSeaStack(group, isl, rnd) {
    const H = isl.h, R = isl.r;
    const segs = 22, rings = 9;
    const positions = [], colors = [], indices = [];
    const cA = new THREE.Color(0x584c42), cB = new THREE.Color(0x6d5e4e), cG = new THREE.Color(0x2f5c33);
    for (let ri = 0; ri <= rings; ri++) {
      const t = ri / rings;
      const y = -6 + t * (H + 6);
      const taper = 1.06 - 0.3 * t + 0.05 * Math.sin(t * 7 + isl.seed);
      for (let si = 0; si < segs; si++) {
        const a = (si / segs) * Math.PI * 2;
        const jag = 0.78 + 0.3 * noise2(Math.cos(a) * 3 + t * 4 + isl.seed, Math.sin(a) * 3) + 0.12 * noise2(Math.cos(a) * 9, Math.sin(a) * 9 + isl.seed);
        const rr = R * taper * jag;
        positions.push(Math.cos(a) * rr, y + noise2(a * 5, t * 9 + isl.seed) * 1.5, Math.sin(a) * rr);
        const col = (t > 0.86 ? cG : cA).clone().lerp(cB, rnd() * 0.5);
        col.offsetHSL(0, 0, (rnd() - 0.5) * 0.05);
        colors.push(col.r, col.g, col.b);
      }
    }
    for (let ri = 0; ri < rings; ri++) {
      for (let si = 0; si < segs; si++) {
        const a = ri * segs + si, b = ri * segs + ((si + 1) % segs);
        const c = (ri + 1) * segs + si, d = (ri + 1) * segs + ((si + 1) % segs);
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    group.add(mesh);

    // Cap vegetation.
    const cap = new THREE.Mesh(
      new THREE.IcosahedronGeometry(R * 0.72, 1),
      new THREE.MeshStandardMaterial({ color: 0x254c27, roughness: 1, flatShading: true })
    );
    cap.scale.set(1, 0.3, 1);
    cap.position.y = H - 1.5;
    group.add(cap);
    // Companion needle.
    const needle = new THREE.Mesh(
      new THREE.ConeGeometry(R * 0.30, H * 0.72, 7, 1),
      this.islandMaterials.rockMat
    );
    needle.position.set(R * 0.85, H * 0.22, R * 0.4);
    needle.rotation.z = 0.08;
    group.add(needle);
  }

  buildPalms() {
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.3, 7, 5);
    trunkGeo.translate(0, 3.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4430, roughness: 0.95 });
    const frondGeo = new THREE.ConeGeometry(2.6, 1.1, 7, 1, true);
    frondGeo.rotateX(Math.PI);
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x2c6a33, roughness: 0.9, side: THREE.DoubleSide, flatShading: true });
    const palms = [];
    const rnd = mulberry32(551);
    for (const isl of ISLANDS) {
      if (!['island', 'lighthouse'].includes(isl.type)) continue;
      const n = isl.type === 'island' ? 16 : 4;
      for (let i = 0; i < n; i++) {
        const rr = 0.35 + rnd() * 0.4;
        const a = rnd() * Math.PI * 2;
        const h = Math.pow(1 - rr, 1.32) * isl.h;
        if (h < 2 || h > isl.h * 0.5) continue;
        palms.push({
          x: isl.x + Math.cos(a) * isl.r * rr,
          y: h - 0.6,
          z: isl.z + Math.sin(a) * isl.r * rr,
          s: 0.7 + rnd() * 0.8,
          rot: rnd() * 6,
          lean: (rnd() - 0.5) * 0.4,
        });
      }
    }
    this.palms = palms;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palms.length);
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, palms.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    palms.forEach((t, i) => {
      e.set(t.lean, t.rot, t.lean * 0.7);
      q.setFromEuler(e);
      p.set(t.x, t.y, t.z);
      s.set(t.s, t.s, t.s);
      m.compose(p, q, s);
      trunks.setMatrixAt(i, m);
      const fm = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 6.7, 0));
      fronds.setMatrixAt(i, fm);
    });
    trunks.instanceMatrix.needsUpdate = true;
    fronds.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks, fronds);
  }

  buildLighthouse() {
    const spot = this.lighthouseSpot;
    if (!spot) return;
    const g = new THREE.Group();
    g.position.set(spot.x, 0, spot.z);
    const baseH = 30;
    const white = new THREE.MeshStandardMaterial({ color: 0xf1e8d6, roughness: 0.55, metalness: 0.05 });
    const red = new THREE.MeshStandardMaterial({ color: 0xb6372b, roughness: 0.6 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.6, 24, 16), white);
    tower.position.y = baseH + 12;
    g.add(tower);
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.75 + i * 0.14, 2.95 + i * 0.14, 3.2, 16), red);
      band.position.y = baseH + 3.5 + i * 7.2;
      g.add(band);
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.7, 16), new THREE.MeshStandardMaterial({ color: 0x2b2723, roughness: 0.7 }));
    gallery.position.y = baseH + 24.5;
    g.add(gallery);
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 3.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x1d2325, emissive: 0xffb45a, emissiveIntensity: 2.6, roughness: 0.3 })
    );
    lantern.position.y = baseH + 27;
    g.add(lantern);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.8, 12), new THREE.MeshStandardMaterial({ color: 0x27302f, roughness: 0.6 }));
    roof.position.y = baseH + 30.4;
    g.add(roof);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(14, 110, 20, 1, true), beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(55, baseH + 27, 0);
    const beamPivot = new THREE.Group();
    beamPivot.position.y = 0;
    beamPivot.add(beam);
    g.add(beamPivot);

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex, color: 0xffcf8a, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    glow.scale.setScalar(20);
    glow.position.y = baseH + 27;
    g.add(glow);

    this.lighthouse = { group: g, beam: beamPivot, glow, y: baseH + 27 };
    this.scene.add(g);
  }

  buildYachts() {
    for (const y of YACHTS) {
      const g = new THREE.Group();
      const white = new THREE.MeshStandardMaterial({ color: 0xf2ede0, roughness: 0.32, metalness: 0.1 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x1c2a30, roughness: 0.25, metalness: 0.5 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x162830, roughness: 0.08, metalness: 0.55 });
      const wood = new THREE.MeshStandardMaterial({ color: 0x6d4a2c, roughness: 0.55 });
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(3.4, 18, 6, 14), white);
      hull.rotation.x = Math.PI / 2;
      hull.scale.set(1, 0.85, 0.52);
      hull.position.y = 1.1;
      g.add(hull);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.5, 16), wood);
      deck.position.y = 3.1;
      g.add(deck);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 8.5), white);
      cabin.position.set(0, 4.7, 0.5);
      g.add(cabin);
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(5.3, 1.5, 0.3), glass);
      windshield.position.set(0, 5.4, 3.1);
      g.add(windshield);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.7, 4.4), white);
      upper.position.set(0, 7, 0.8);
      g.add(upper);
      const flyGlass = new THREE.Mesh(new THREE.BoxGeometry(4.15, 1.2, 0.25), glass);
      flyGlass.position.set(0, 7.35, 2.9);
      g.add(flyGlass);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.5, 6), dark);
      mast.position.set(0, 10, 0.6);
      g.add(mast);
      const radar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.5), dark);
      radar.position.set(0, 11.6, 0.6);
      g.add(radar);
      const light = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex, color: 0xffb15e, transparent: true, opacity: 0.8,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      light.scale.setScalar(4);
      light.position.set(0, 11.9, 0.6);
      g.add(light);
      const bowRail = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.07, 5, 22, Math.PI), dark);
      bowRail.rotation.set(Math.PI / 2, 0, 0);
      bowRail.position.set(0, 3.7, 6);
      g.add(bowRail);

      g.position.set(y.x, 0.2, y.z);
      g.rotation.y = y.rot;
      g.scale.setScalar(y.scale);
      this.scene.add(g);
      this.yachts.push({ group: g, phase: Math.random() * 9, baseY: 0.2 });
    }
  }

  buildGates() {
    const gateColors = { next: 0x66f6ff, idle: 0x3c8290 };
    for (let i = 0; i < GATE_FRACTIONS.length; i++) {
      const d = GATE_FRACTIONS[i] * COURSE_LENGTH;
      const { p, tan, side } = pointAtDistance(d);
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = Math.atan2(tan.x, tan.z);

      const pyl = new THREE.MeshStandardMaterial({ color: 0x18282d, roughness: 0.4, metalness: 0.6 });
      const glowMat = new THREE.MeshBasicMaterial({ color: gateColors.idle, transparent: true, opacity: 0.9, fog: true });
      const accentMat = new THREE.MeshBasicMaterial({ color: 0x7df7ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });

      const isStart = i === 0;
      const width = isStart ? 58 : 50;
      const height = isStart ? 15 : 11;
      for (const s of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.5, height, 1.5), pyl);
        pylon.position.set(s * width / 2, height / 2 + 0.2, 0);
        g.add(pylon);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, height * 0.9, 0.22), glowMat);
        strip.position.set(s * (width / 2 - 0.8), height / 2, 0.82);
        g.add(strip);
        const thruster = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 1.8, 8), pyl);
        thruster.position.set(s * width / 2, 0.2, 0);
        g.add(thruster);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), accentMat);
        cap.position.set(s * width / 2, height + 0.4, 0);
        g.add(cap);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 1.5, 1.4, 1.8), pyl);
      beam.position.y = height + 0.4;
      g.add(beam);
      const beamGlow = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.4), glowMat);
      beamGlow.position.set(0, height + 0.4, 0.92);
      g.add(beamGlow);

      if (isStart) {
        const bannerTex = makeBannerTexture('TIDAL FURY', 'ARCHIPELAGO GRAND PRIX');
        const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.FrontSide, toneMapped: false });
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), bannerMat);
        banner.position.set(0, height - 3.4, 0.16);
        g.add(banner);
        const bannerBack = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), bannerMat);
        bannerBack.position.set(0, height - 3.4, -0.16);
        bannerBack.rotation.y = Math.PI;
        g.add(bannerBack);
        // Slim truss under the banner: the horizon stays open for racing.
        const under = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, 0.9), pyl);
        under.position.y = height - 6.7;
        g.add(under);
        for (const s of [-1, 1]) {
          const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.6, 0.16), pyl);
          brace.position.set(s * width * 0.32, height - 3.2, 0);
          g.add(brace);
        }
        // Start line on the water.
        const lineMat = new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
        for (let k = -7; k <= 7; k++) {
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.1), lineMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(k * 3.6, 0.6, 0);
          g.add(dash);
        }
      } else {
        const labelMat = new THREE.MeshBasicMaterial({
          map: makeTextTexture(`CP ${i}`, { w: 512, h: 96, font: '700 66px "Barlow Condensed"', color: '#eaffff' }),
          transparent: true, side: THREE.FrontSide, toneMapped: false,
        });
        // Approach is from the -tangent side, so the visible face needs its own
        // rotated plane. DoubleSide would show the texture mirrored.
        const labelFront = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.6), labelMat);
        labelFront.position.set(0, height - 2.2, -0.2);
        labelFront.rotation.y = Math.PI;
        g.add(labelFront);
        const labelBack = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.6), labelMat);
        labelBack.position.set(0, height - 2.2, 0.2);
        g.add(labelBack);
        const membrane = new THREE.Mesh(
          new THREE.PlaneGeometry(width - 4, height - 2),
          new THREE.MeshBasicMaterial({ color: 0x45e8ff, transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        membrane.position.set(0, height / 2, 0);
        g.add(membrane);
      }

      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex, color: 0x63f2ff, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      halo.scale.set(34, 16, 1);
      halo.position.set(0, height + 1, 0.5);
      g.add(halo);

      // Tall beacon above the live gate: readable from across the bay even
      // when the frame is hidden behind a headland.
      const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex, color: 0x63f2ff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      beacon.scale.set(9, 86, 1);
      beacon.position.set(0, height + 39, 0.5);
      g.add(beacon);

      g.userData = { glowMat, accentMat, halo, beacon, dist: d, fraction: GATE_FRACTIONS[i], isStart };
      this.scene.add(g);
      this.gates.push({ group: g, ...g.userData, index: i });
    }
  }

  buildBuoys() {
    const bodyGeo = new THREE.SphereGeometry(0.7, 12, 10);
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd63c25, roughness: 0.45, emissive: 0x5a0f08, emissiveIntensity: 0.6 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x3bd16a, roughness: 0.45, emissive: 0x0a451c, emissiveIntensity: 0.6 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe9e3d2, roughness: 0.4, metalness: 0.3 });
    const lightMat = new THREE.SpriteMaterial({
      map: this.glowTex, color: 0xffb060, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const addBuoy = (x, z, side, phase) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, side > 0 ? redMat : greenMat);
      body.scale.y = 0.8;
      g.add(body);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 1.8;
      g.add(pole);
      const light = new THREE.Sprite(lightMat.clone());
      light.scale.setScalar(2.6);
      light.position.y = 3.6;
      light.material.color.set(side > 0 ? 0xff5a3c : 0x63ff9a);
      g.add(light);
      g.position.set(x, 0, z);
      this.scene.add(g);
      this.buoys.push({ group: g, x, z, phase });
    };
    // Channel markers along both sides of the course.
    for (let i = 0; i < 13; i++) {
      const d = (i / 13 + 0.055) * COURSE_LENGTH;
      const { p, side } = pointAtDistance(d);
      for (const s of [-1, 1]) {
        addBuoy(p.x + side.x * s * 42, p.z + side.z * s * 42, s, i * 1.7 + (s > 0 ? 0.4 : 2.1));
      }
    }
  }

  buildBirds() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1e1a1c, side: THREE.DoubleSide, fog: true });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -1.4, 0.1, 0.7, -0.3, 0.1, 0.05, 0, 0, 0, 0.3, 0.1, 0.05, 1.4, 0.1, 0.7], 3));
    for (let i = 0; i < 9; i++) {
      const b = new THREE.Mesh(geo, mat);
      b.userData = {
        radius: 55 + Math.random() * 110,
        speed: 0.06 + Math.random() * 0.1,
        phase: Math.random() * 6.28,
        cx: 100 + (Math.random() - 0.5) * 300,
        cz: 100 + (Math.random() - 0.5) * 300,
        y: 55 + Math.random() * 90,
        flap: Math.random() * 6.28,
      };
      b.scale.setScalar(2.5 + Math.random() * 2);
      this.scene.add(b);
      this.birds.push(b);
    }
  }

  buildDistantIslands() {
    // Hazy silhouettes on the horizon, built from clustered peaks so they read
    // as tropical ridgelines rather than perfect geometric pyramids.
    const mats = [
      new THREE.MeshBasicMaterial({ color: 0x584b54, fog: true }),
      new THREE.MeshBasicMaterial({ color: 0x4c4c58, fog: true }),
    ];
    const spots = [
      [-1650, -1350, 520, 170],
      [1750, -1050, 560, 150],
      [-1000, 1850, 620, 165],
      [1000, 2000, 430, 125],
      [-2250, 550, 340, 110],
      [2050, 900, 460, 130],
    ];
    const rnd = mulberry32(8123);
    spots.forEach(([x, z, r, h], si) => {
      const group = new THREE.Group();
      group.position.set(x, -14, z);
      const mat = mats[si % mats.length];
      const peaks = 4 + Math.floor(rnd() * 4);
      for (let i = 0; i < peaks; i++) {
        const pr = r * (0.24 + rnd() * 0.34);
        const ph = h * (0.45 + rnd() * 0.7);
        const geo = new THREE.ConeGeometry(pr, ph, 9, 2);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((rnd() - 0.5) * r * 1.15, ph / 2, (rnd() - 0.5) * r * 0.55);
        mesh.scale.set(1 + rnd() * 0.45, 1, 0.7 + rnd() * 0.5);
        mesh.rotation.y = rnd() * Math.PI;
        group.add(mesh);
      }
      // A low, soft foothill skirt to tie the peaks together.
      const skirt = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        mat
      );
      skirt.scale.set(1, 0.11, 0.72);
      skirt.position.y = -1;
      group.add(skirt);
      this.scene.add(group);
    });
  }

  buildEnvMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const temp = new THREE.Scene();
    const skyClone = new THREE.Mesh(this.sky.geometry, this.skyMat);
    temp.add(skyClone);
    const rt = pmrem.fromScene(temp, 0.02, 1, 7000);
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.8;
    pmrem.dispose();
    this.envRT = rt;
  }

  setNextGate(index) {
    for (const gate of this.gates) {
      const active = gate.index === index;
      gate.glowMat.color.set(active ? 0x7cf8ff : (gate.isStart ? 0xd7a06a : 0x3c8290));
      gate.glowMat.opacity = active ? 1.0 : 0.35;
      gate.accentMat.color.set(active ? 0xbaffff : 0x5f9aa5);
      gate.halo.material.opacity = active ? 0.75 : 0.12;
      gate.halo.material.color.set(active ? 0x63f2ff : 0x46818b);
      gate.beacon.material.opacity = active ? 0.3 : 0;
      gate.beacon.material.color.set(active ? 0x7df7ff : 0x46818b);
    }
    this.nextGate = index;
  }

  update(dt, time) {
    this.time = time;
    this.skyMat.uniforms.uTime.value = time;
    this.sky.position.copy(this.camera.position);
    this.sky.position.y = 0;
    if (this.fill) {
      this.fill.position.set(this.camera.position.x - 380, 300, this.camera.position.z + 480);
      this.fill.target.position.set(this.camera.position.x, 0, this.camera.position.z);
      this.fill.target.updateMatrixWorld();
    }
    if (this.sunCard) {
      this.sunCard.position.copy(this.camera.position).addScaledVector(SUN_DIR, 5200);
      this.sunCard.position.y = 260;
      this.sunCard.lookAt(this.camera.position.x, 200, this.camera.position.z);
    }
    for (const y of this.yachts) {
      const h = waveHeight(y.group.position.x, y.group.position.z, time);
      y.group.position.y = y.baseY + h * 0.55;
      y.group.rotation.z = Math.sin(time * 0.55 + y.phase) * 0.012;
      y.group.rotation.x = Math.sin(time * 0.42 + y.phase * 1.3) * 0.008;
    }
    for (const b of this.buoys) {
      const h = waveHeight(b.x, b.z, time);
      b.group.position.y = h * 0.8 + 0.3;
      b.group.rotation.z = Math.sin(time * 1.1 + b.phase) * 0.12;
    }
    if (this.lighthouse) {
      this.lighthouse.beam.rotation.y = time * 0.55;
      this.lighthouse.glow.material.opacity = 0.7 + Math.sin(time * 2.6) * 0.12;
    }
    for (const gate of this.gates) {
      const active = gate.index === this.nextGate;
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.6 + gate.index);
      gate.halo.scale.set(34 + pulse * 4, 16 + pulse * 2, 1);
      if (active) {
        gate.halo.material.opacity = 0.6 + pulse * 0.25;
        gate.beacon.material.opacity = 0.2 + pulse * 0.14;
        gate.beacon.scale.set(9 + pulse * 2.5, 86 + pulse * 12, 1);
      }
    }
    for (const b of this.birds) {
      const u = b.userData;
      const a = time * u.speed + u.phase;
      b.position.set(u.cx + Math.cos(a) * u.radius, u.y + Math.sin(time * 0.5 + u.phase) * 3, u.cz + Math.sin(a) * u.radius);
      b.rotation.y = -a + Math.PI / 2;
      const flap = Math.sin(time * 5 + u.flap) * 0.4;
      b.rotation.z = flap;
    }
  }
}
