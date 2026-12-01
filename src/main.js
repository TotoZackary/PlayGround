import "@fontsource/teko/latin-300.css";
import "@fontsource/teko/latin-400.css";
import "@fontsource/teko/latin-500.css";
import "@fontsource/teko/latin-600.css";
import "@fontsource/teko/latin-700.css";
import "@fontsource/rajdhani/latin-400.css";
import "@fontsource/rajdhani/latin-500.css";
import "@fontsource/rajdhani/latin-600.css";
import "@fontsource/rajdhani/latin-700.css";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import "./style.css";

/* =========================================================================
   CALL OF SOLDIERS
   A self-contained, mobile-first 3D tactical FPS.
   ========================================================================= */

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const isCoarse = window.matchMedia("(pointer: coarse)").matches;
const isSmall = () => window.innerWidth < 760;

const ui = {
  menu: $("menu"),
  hud: $("hud"),
  boot: $("boot"),
  play: $("playBtn"),
  loadout: $("loadoutBtn"),
  pause: $("pause"),
  end: $("endScreen"),
  respawn: $("respawn"),
  respawnTime: $("respawnTime"),
  scope: $("scopeOverlay"),
  friendlyScore: $("friendlyScore"),
  enemyScore: $("enemyScore"),
  timer: $("matchTimer"),
  scoreLimit: $("scoreLimit"),
  radar: $("radar"),
  radarGrid: $("radarGrid"),
  killfeed: $("killfeed"),
  crosshair: $("crosshair"),
  hitmarker: $("hitmarker"),
  damageNumbers: $("damageNumbers"),
  damageFlash: $("damageFlash"),
  radialDamage: $("radialDamage"),
  hitDirection: $("hitDirection"),
  healthFill: $("healthFill"),
  healthTrack: document.querySelector(".health-track"),
  healthNum: $("healthNum"),
  stance: $("stanceLabel"),
  ammoNow: $("ammoNow"),
  ammoReserve: $("ammoReserve"),
  ammoPips: $("ammoPips"),
  weaponName: $("weaponName"),
  fireMode: $("fireMode"),
  swapName: $("swapName"),
  reloadPrompt: $("reloadPrompt"),
  streakToast: $("streakToast"),
  announce: $("announce"),
  uavBtn: $("uavBtn"),
  airBtn: $("airBtn"),
  uavCount: $("uavCount"),
  airCount: $("airCount"),
  grenadeCount: $("grenadeCount"),
  compassTape: $("compassTape"),
  fireBtn: $("fireBtn"),
  adsBtn: $("adsBtn"),
  jumpBtn: $("jumpBtn"),
  crouchBtn: $("crouchBtn"),
  reloadBtn: $("reloadBtn"),
  grenadeBtn: $("grenadeBtn"),
  swapBtn: $("swapBtn"),
  joystick: $("joystick"),
  stickKnob: $("stickKnob"),
  pauseBtn: $("pauseBtn"),
  resumeBtn: $("resumeBtn"),
  quitBtn: $("quitBtn"),
  againBtn: $("againBtn"),
  menuBtn: $("menuBtn"),
  pauseKills: $("pauseKills"),
  pauseAccuracy: $("pauseAccuracy"),
  pauseScore: $("pauseScore"),
  endKicker: $("endKicker"),
  endTitle: $("endTitle"),
  endFriendly: $("endFriendly"),
  endEnemy: $("endEnemy"),
  endKills: $("endKills"),
  endDeaths: $("endDeaths"),
  endKD: $("endKD"),
  endScore: $("endScore"),
  endXP: $("endXP"),
  armory: $("armory"),
  armoryClose: $("armoryClose"),
  armoryDeploy: $("armoryDeploy"),
  armoryCards: [...document.querySelectorAll(".weapon-card")],
  navPlay: $("navPlay"),
  navLoadout: $("navLoadout"),
  navOperators: $("navOperators"),
  navStore: $("navStore"),
  menuToast: $("menuToast"),
};

/* -------------------------------------------------------------------------
   Renderer, scene, camera
   ------------------------------------------------------------------------- */
const canvas = $("scene");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.34;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8b9b9b);
scene.fog = new THREE.FogExp2(0xb99c78, 0.0088);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.04, 180);
camera.rotation.order = "YXZ";
scene.add(camera);

const ambient = new THREE.HemisphereLight(0xd5e5e8, 0x7a644b, 1.55);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffd4a6, 3.25);
sun.position.set(-22, 31, 16);
sun.castShadow = false;
const fillLight = new THREE.DirectionalLight(0x9dc4d8, 1.05);
fillLight.position.set(24, 16, -18);
scene.add(fillLight);
scene.add(sun);
scene.add(sun.target);

/* -------------------------------------------------------------------------
   Procedural textures and materials
   ------------------------------------------------------------------------- */
function makeCanvas(size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c;
}

function finishTexture(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function noiseFill(ctx, size, amount, alpha = 0.15) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = alpha;
}

function sandTexture() {
  const size = 512;
  const c = makeCanvas(size);
  const x = c.getContext("2d");
  x.fillStyle = "#938063";
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < 5200; i++) {
    const s = Math.random() * 2 + 0.4;
    x.fillStyle = `rgba(${randInt(48, 110)},${randInt(42, 92)},${randInt(30, 68)},${rand(0.05, 0.24)})`;
    x.fillRect(Math.random() * size, Math.random() * size, s, s);
  }
  for (let i = 0; i < 55; i++) {
    x.strokeStyle = `rgba(53,43,31,${rand(0.04, 0.1)})`;
    x.lineWidth = rand(0.6, 2);
    x.beginPath();
    let px = Math.random() * size;
    let py = Math.random() * size;
    x.moveTo(px, py);
    for (let j = 0; j < 5; j++) {
      px += rand(-18, 18);
      py += rand(2, 22);
      x.lineTo(px, py);
    }
    x.stroke();
  }
  noiseFill(x, size, 22, 0.1);
  return finishTexture(c, 18, 18);
}

function concreteTexture(base = "#8e897d", tint = "120,112,97") {
  const size = 512;
  const c = makeCanvas(size);
  const x = c.getContext("2d");
  x.fillStyle = base;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < 6500; i++) {
    const v = randInt(0, 80);
    x.fillStyle = `rgba(${v},${v},${v - 5},${rand(0.02, 0.12)})`;
    x.fillRect(Math.random() * size, Math.random() * size, rand(0.5, 3), rand(0.5, 3));
  }
  for (let i = 0; i < 12; i++) {
    x.strokeStyle = `rgba(${tint},${rand(0.1, 0.28)})`;
    x.lineWidth = rand(0.5, 2.2);
    x.beginPath();
    let px = rand(0, size);
    let py = rand(0, size);
    x.moveTo(px, py);
    for (let j = 0; j < 4; j++) {
      px += rand(-24, 28);
      py += rand(3, 30);
      x.lineTo(px, py);
    }
    x.stroke();
  }
  const grd = x.createLinearGradient(0, 0, 0, size);
  grd.addColorStop(0, "rgba(255,255,255,.05)");
  grd.addColorStop(0.55, "rgba(0,0,0,0)");
  grd.addColorStop(1, "rgba(35,30,22,.24)");
  x.fillStyle = grd;
  x.fillRect(0, 0, size, size);
  noiseFill(x, size, 18, 0.1);
  return finishTexture(c, 2, 2);
}

function metalTexture(base = "#495040", rust = true) {
  const size = 512;
  const c = makeCanvas(size);
  const x = c.getContext("2d");
  x.fillStyle = base;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < 200; i++) {
    x.fillStyle = `rgba(255,255,255,${rand(0.01, 0.055)})`;
    x.fillRect(Math.random() * size, 0, rand(1, 3), size);
  }
  for (let i = 0; i < 14; i++) {
    const rx = rand(0, size);
    const ry = rand(0, size);
    const rr = rand(10, 60);
    const g = x.createRadialGradient(rx, ry, 1, rx, ry, rr);
    g.addColorStop(0, `rgba(109,57,24,${rust ? rand(0.16, 0.42) : 0.04})`);
    g.addColorStop(1, "rgba(109,57,24,0)");
    x.fillStyle = g;
    x.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  }
  noiseFill(x, size, 20, 0.08);
  return finishTexture(c, 2, 1);
}

function camoTexture(a = "#5e6249", b = "#3c4031", c1 = "#847a5d") {
  const size = 256;
  const c = makeCanvas(size);
  const x = c.getContext("2d");
  x.fillStyle = a;
  x.fillRect(0, 0, size, size);
  for (let i = 0; i < 36; i++) {
    x.fillStyle = i % 3 === 0 ? c1 : b;
    x.globalAlpha = rand(0.5, 0.85);
    x.beginPath();
    let px = Math.random() * size;
    let py = Math.random() * size;
    x.moveTo(px, py);
    for (let j = 0; j < 6; j++) {
      px += rand(-22, 22);
      py += rand(-18, 18);
      x.lineTo(px, py);
    }
    x.closePath();
    x.fill();
  }
  x.globalAlpha = 1;
  noiseFill(x, size, 20, 0.1);
  return finishTexture(c, 2, 2);
}

function signTexture(title, sub = "", accent = "#d26c22") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#282d29";
  x.fillRect(0, 0, 512, 256);
  const grd = x.createLinearGradient(0, 0, 512, 256);
  grd.addColorStop(0, "rgba(255,255,255,.08)");
  grd.addColorStop(0.5, "rgba(0,0,0,0)");
  grd.addColorStop(1, "rgba(0,0,0,.3)");
  x.fillStyle = grd;
  x.fillRect(0, 0, 512, 256);
  x.strokeStyle = "rgba(255,255,255,.12)";
  x.lineWidth = 7;
  x.strokeRect(13, 13, 486, 230);
  x.fillStyle = accent;
  x.fillRect(32, 58, 12, 74);
  x.fillStyle = "#ece8d9";
  x.font = "700 62px Arial Narrow, sans-serif";
  x.textAlign = "left";
  x.fillText(title, 64, 114);
  x.fillStyle = "#a7aca4";
  x.font = "700 22px Arial Narrow, sans-serif";
  x.fillText(sub, 66, 151);
  x.fillStyle = accent;
  x.font = "700 17px Arial Narrow, sans-serif";
  x.fillText("CALL OF SOLDIERS // FORWARD OPERATING BASE", 34, 211);
  for (let i = 0; i < 18; i++) {
    x.fillStyle = `rgba(10,12,10,${rand(0.04, 0.18)})`;
    x.fillRect(rand(0, 480), rand(0, 220), rand(4, 40), rand(1, 3));
  }
  return finishTexture(c, 1, 1);
}

function stripeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  for (let i = 0; i < 16; i++) {
    x.fillStyle = i % 2 ? "#2f3b38" : "#c8bc9a";
    x.fillRect(i * 32, 0, 32, 256);
  }
  noiseFill(x, 256, 28, 0.12);
  return finishTexture(c, 3, 3);
}

function glowTexture() {
  const c = makeCanvas(128);
  const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,224,176,.95)");
  g.addColorStop(0.5, "rgba(255,123,31,.35)");
  g.addColorStop(1, "rgba(255,90,10,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return finishTexture(c, 1, 1, false);
}

function starFlashTexture() {
  const c = makeCanvas(256);
  const x = c.getContext("2d");
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 90);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.15, "rgba(255,240,195,.95)");
  g.addColorStop(0.45, "rgba(255,147,45,.45)");
  g.addColorStop(1, "rgba(255,110,20,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 8; i++) {
    x.save();
    x.translate(128, 128);
    x.rotate((i / 8) * TAU);
    x.fillStyle = i % 2 ? "rgba(255,220,160,.5)" : "rgba(255,250,230,.85)";
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(13, -98);
    x.lineTo(0, -72);
    x.lineTo(-13, -98);
    x.closePath();
    x.fill();
    x.restore();
  }
  return finishTexture(c, 1, 1, false);
}

const texSand = sandTexture();
const texConcrete = concreteTexture();
const texConcreteDark = concreteTexture("#6e6a60", "75,70,60");
const texOlive = metalTexture("#454d3d", true);
const texRust = metalTexture("#6e3d2a", true);
const texRed = metalTexture("#7a372d", true);
const texTan = metalTexture("#8b7859", false);
const texCamo = camoTexture();
const texCamoDark = camoTexture("#3e4438", "#292d25", "#5b5744");
const texCamoTan = camoTexture("#80735a", "#5c523e", "#a08e6b");
const texStripe = stripeTexture();
const texGlow = glowTexture();
const texFlash = starFlashTexture();

const MAT = {
  sand: new THREE.MeshStandardMaterial({ map: texSand, color: 0xbca27d, roughness: 0.92, metalness: 0.02 }),
  asphalt: new THREE.MeshStandardMaterial({ map: texConcreteDark, color: 0x5a5650, roughness: 0.94 }),
  concrete: new THREE.MeshStandardMaterial({ map: texConcrete, color: 0xc4bcad, roughness: 0.9 }),
  concreteDark: new THREE.MeshStandardMaterial({ map: texConcreteDark, color: 0x999285, roughness: 0.94 }),
  concreteWarm: new THREE.MeshStandardMaterial({ map: texConcrete, color: 0xd4c1a1, roughness: 0.89 }),
  olive: new THREE.MeshStandardMaterial({ map: texOlive, color: 0x808f70, roughness: 0.7, metalness: 0.28 }),
  rust: new THREE.MeshStandardMaterial({ map: texRust, color: 0xb1826e, roughness: 0.75, metalness: 0.3 }),
  redMetal: new THREE.MeshStandardMaterial({ map: texRed, color: 0xb37167, roughness: 0.68, metalness: 0.32 }),
  tanMetal: new THREE.MeshStandardMaterial({ map: texTan, color: 0xc1ae8c, roughness: 0.7, metalness: 0.2 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x2b302d, roughness: 0.5, metalness: 0.65 }),
  black: new THREE.MeshStandardMaterial({ color: 0x151917, roughness: 0.82 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x161817, roughness: 0.96 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6a4c2e, roughness: 0.9 }),
  sandbag: new THREE.MeshStandardMaterial({ color: 0x9d895f, roughness: 1 }),
  sandbag2: new THREE.MeshStandardMaterial({ color: 0x84714c, roughness: 1 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x243a3b, roughness: 0.22, metalness: 0.55, transparent: true, opacity: 0.65 }),
  glassLit: new THREE.MeshStandardMaterial({ color: 0x6a4b28, emissive: 0xff8c34, emissiveIntensity: 0.14, roughness: 0.35 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe76c18, roughness: 0.65 }),
  white: new THREE.MeshStandardMaterial({ color: 0xc8c4b5, roughness: 0.88 }),
  camo: new THREE.MeshStandardMaterial({ map: texCamo, color: 0x9a9d82, roughness: 0.92 }),
  camoDark: new THREE.MeshStandardMaterial({ map: texCamoDark, color: 0x858b76, roughness: 0.94 }),
  camoTan: new THREE.MeshStandardMaterial({ map: texCamoTan, color: 0xae9d7d, roughness: 0.94 }),
  vest: new THREE.MeshStandardMaterial({ color: 0x3b4035, roughness: 0.9 }),
  skin: new THREE.MeshStandardMaterial({ color: 0x8c6248, roughness: 0.85 }),
  skinDark: new THREE.MeshStandardMaterial({ color: 0x61432f, roughness: 0.9 }),
  glove: new THREE.MeshStandardMaterial({ color: 0x242723, roughness: 0.92 }),
  stripe: new THREE.MeshStandardMaterial({ map: texStripe, color: 0xc7bfa5, roughness: 0.92 }),
};

/* -------------------------------------------------------------------------
   Static world helpers
   ------------------------------------------------------------------------- */
const world = new THREE.Group();
world.name = "crossfire";
scene.add(world);
const worldMeshes = [];
const worldColliders = [];
const BOUND = 33;

function addBox(w, h, d, x, y, z, mat, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  if (opts.rotX) mesh.rotation.x = opts.rotX;
  if (opts.rotZ) mesh.rotation.z = opts.rotZ;
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = opts.receive !== false;
  (opts.parent || world).add(mesh);
  if (opts.raycast !== false) {
    mesh.userData.world = true;
    worldMeshes.push(mesh);
  }
  if (opts.collide) {
    const hw = w / 2;
    const hd = d / 2;
    const r = opts.rotY || 0;
    const ex = Math.abs(Math.cos(r)) * hw + Math.abs(Math.sin(r)) * hd;
    const ez = Math.abs(Math.sin(r)) * hw + Math.abs(Math.cos(r)) * hd;
    worldColliders.push({
      minX: x - ex,
      maxX: x + ex,
      minZ: z - ez,
      maxZ: z + ez,
      height: y + h / 2,
      base: y - h / 2,
    });
  }
  return mesh;
}

function addCylinder(radius, height, x, y, z, mat, segments = 12, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), mat);
  mesh.position.set(x, y, z);
  if (opts.rotX) mesh.rotation.x = opts.rotX;
  if (opts.rotZ) mesh.rotation.z = opts.rotZ;
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = opts.receive !== false;
  (opts.parent || world).add(mesh);
  if (opts.raycast !== false) {
    mesh.userData.world = true;
    worldMeshes.push(mesh);
  }
  return mesh;
}

function addPlane(w, h, x, y, z, mat, rotX = -Math.PI / 2, rotY = 0, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotX;
  mesh.rotation.y = rotY;
  mesh.receiveShadow = opts.receive !== false;
  mesh.castShadow = false;
  (opts.parent || world).add(mesh);
  if (opts.raycast) {
    mesh.userData.world = true;
    worldMeshes.push(mesh);
  }
  return mesh;
}

/* -------------------------------------------------------------------------
   Map: CROSSFIRE — forward operating base at dusk
   ------------------------------------------------------------------------- */
const skyGeo = new THREE.SphereGeometry(140, 32, 18);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    top: { value: new THREE.Color(0x5a829b) },
    mid: { value: new THREE.Color(0xe5b07b) },
    bottom: { value: new THREE.Color(0x9f7f5d) },
    sunDir: { value: new THREE.Vector3(-0.55, 0.26, -0.8).normalize() },
  },
  vertexShader: `
    varying vec3 vWorld;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = normalize(wp.xyz);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 top;
    uniform vec3 mid;
    uniform vec3 bottom;
    uniform vec3 sunDir;
    varying vec3 vWorld;
    void main() {
      float h = smoothstep(-0.12, 0.78, vWorld.y);
      vec3 c = mix(bottom, mid, smoothstep(-0.1, 0.22, vWorld.y));
      c = mix(c, top, smoothstep(0.08, 0.72, vWorld.y));
      float glow = pow(max(dot(normalize(vWorld), sunDir), 0.0), 20.0);
      c += vec3(1.0, 0.48, 0.15) * glow * 0.5;
      float haze = exp(-max(vWorld.y, 0.0) * 7.0) * 0.16;
      c += vec3(0.55, 0.33, 0.17) * haze;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

// Ground
const groundMat = MAT.sand.clone();
groundMat.map = texSand;
groundMat.map.repeat.set(44, 44);
const ground = addPlane(190, 190, 0, 0, 0, groundMat, -Math.PI / 2, 0, { raycast: true });
ground.userData.world = true;
worldMeshes.push(ground);

// Main road
const roadMat = MAT.asphalt.clone();
roadMat.map = texConcreteDark;
roadMat.map.repeat.set(4, 20);
addPlane(10.5, 76, 0, 0.025, 7, roadMat, -Math.PI / 2, 0, { raycast: true });
// Road worn center line
for (let z = 30; z > -27; z -= 6) {
  addBox(0.16, 0.012, 2.4, 0, 0.04, z, MAT.white, { cast: false, receive: false, raycast: false });
}
// Dirt shoulders
addPlane(2.2, 74, 6.1, 0.012, 6, MAT.sand, -Math.PI / 2, 0, { raycast: true });
addPlane(2.2, 74, -6.1, 0.012, 6, MAT.sand, -Math.PI / 2, 0, { raycast: true });

// Base perimeter
const wallMat = MAT.concrete;
addBox(1.6, 5.2, 68, -34, 2.6, 0, wallMat, { collide: true });
addBox(1.6, 5.2, 68, 34, 2.6, 0, wallMat, { collide: true });
addBox(68, 5.2, 1.6, 0, 2.6, -34, wallMat, { collide: true });
addBox(68, 5.2, 1.6, 0, 2.6, 34, wallMat, { collide: true });
for (let z = -32; z <= 32; z += 8) {
  addBox(2.4, 6.1, 1.2, -33.4, 3.05, z, MAT.concreteDark, { raycast: false });
  addBox(2.4, 6.1, 1.2, 33.4, 3.05, z, MAT.concreteDark, { raycast: false });
}
for (let x = -30; x <= 30; x += 8) {
  addBox(1.2, 6.1, 2.4, x, 3.05, -33.4, MAT.concreteDark, { raycast: false });
  addBox(1.2, 6.1, 2.4, x, 3.05, 33.4, MAT.concreteDark, { raycast: false });
}

// Central HQ compound
const bld = new THREE.Group();
bld.position.set(0, 0, -9);
world.add(bld);
const bz = 0;
// Ground floor facade left / right of the open doorway
addBox(5.8, 3.2, 0.55, -5.1, 1.6, bz + 3.0, MAT.concreteWarm, { collide: true, parent: bld });
addBox(5.8, 3.2, 0.55, 5.1, 1.6, bz + 3.0, MAT.concreteWarm, { collide: true, parent: bld });
addBox(4.4, 1.0, 0.65, 0, 3.62, bz + 3.0, MAT.concreteWarm, { parent: bld });
addBox(16.4, 3.3, 0.65, 0, 5.1, bz + 3.0, MAT.concreteWarm, { parent: bld });
// side + rear walls
addBox(0.55, 6.5, 12.4, -8.1, 3.25, bz - 3.1, MAT.concreteWarm, { collide: true, parent: bld });
addBox(0.55, 6.5, 12.4, 8.1, 3.25, bz - 3.1, MAT.concreteWarm, { collide: true, parent: bld });
addBox(16.4, 6.5, 0.55, 0, 3.25, bz - 9.2, MAT.concreteWarm, { collide: true, parent: bld });
// Roof
addBox(17.3, 0.55, 13.2, 0, 6.75, bz - 3.1, MAT.concreteDark, { parent: bld });
addBox(17.7, 0.2, 13.7, 0, 6.99, bz - 3.1, MAT.concrete, { parent: bld, raycast: false });
// Second floor windows
for (let i = -2; i <= 2; i++) {
  if (i === 0) continue;
  addBox(1.55, 1.25, 0.12, i * 2.5, 4.65, bz + 3.3, MAT.glass, { parent: bld, raycast: false });
  addBox(1.8, 1.5, 0.1, i * 2.5, 4.65, bz + 3.24, MAT.darkMetal, { parent: bld, raycast: false });
  addBox(1.45, 1.12, 0.14, i * 2.5, 4.65, bz + 3.26, MAT.glass, { parent: bld, raycast: false });
}
// Door frame and awning
addBox(0.24, 2.6, 0.4, -1.75, 1.3, bz + 3.36, MAT.darkMetal, { parent: bld });
addBox(0.24, 2.6, 0.4, 1.75, 1.3, bz + 3.36, MAT.darkMetal, { parent: bld });
addBox(3.8, 0.22, 0.4, 0, 2.62, bz + 3.36, MAT.darkMetal, { parent: bld });
addBox(4.9, 0.16, 1.8, 0, 2.83, bz + 3.9, MAT.darkMetal, { parent: bld });
addBox(4.7, 0.12, 1.7, 0, 2.91, bz + 3.9, MAT.orange, { parent: bld, raycast: false });
// Interior glow
const doorLight = new THREE.PointLight(0xffb064, 9, 13, 2);
doorLight.position.set(0, 2.2, bz + 3.0);
bld.add(doorLight);
addBox(3.4, 0.08, 6, 0, 0.09, bz + 0.5, MAT.darkMetal, { parent: bld, raycast: true });
// interior crates / desks
addBox(2.2, 1.0, 1.1, -4.1, 0.5, bz - 1.4, MAT.wood, { collide: true, parent: bld });
addBox(1.4, 0.8, 0.8, 4.3, 0.4, bz - 2.3, MAT.olive, { collide: true, parent: bld });
addBox(0.25, 2.4, 0.35, 6.4, 1.2, bz - 0.7, MAT.darkMetal, { parent: bld });
// Upper facade stencil
const hqSign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.7), new THREE.MeshBasicMaterial({ map: signTexture("SECTOR 7", "JOINT OPERATIONS COMMAND", "#e27621"), toneMapped: false }));
hqSign.position.set(-5.2, 5.15, bz + 3.36);
bld.add(hqSign);
// Balcony rails
for (let i = 0; i < 8; i++) {
  addBox(0.08, 0.9, 0.08, -3.4 + i * 0.95, 3.55, bz + 3.45, MAT.darkMetal, { parent: bld, raycast: false, cast: false });
}
addBox(7.4, 0.08, 0.08, 0, 3.98, bz + 3.45, MAT.darkMetal, { parent: bld, raycast: false, cast: false });

// Rooftop AC units & antenna
addBox(2.4, 0.9, 1.5, -4.9, 7.45, -10, MAT.darkMetal, { parent: bld });
addBox(1.6, 0.7, 1.1, 4.8, 7.35, -13, MAT.darkMetal, { parent: bld });
addCylinder(0.06, 6.2, 6.2, 9.9, -12, MAT.darkMetal, 6, { parent: bld });
addBox(0.05, 0.05, 2.2, 6.2, 9.5, -13.05, MAT.darkMetal, { parent: bld, raycast: false });

// Main HQ stairs
for (let i = 0; i < 3; i++) {
  addBox(4.4 - i * 0.3, 0.16, 0.46, 0, 0.08 + i * 0.16, bz + 3.7 + i * 0.44, MAT.concreteDark, { parent: bld, collide: false });
}

// Containers
function makeContainer(x, z, rotY, mat, label = "CARGO 07") {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  world.add(g);
  addBox(6.2, 2.65, 2.55, 0, 1.43, 0, mat, { parent: g, collide: false });
  for (let i = -4; i <= 4; i++) {
    addBox(0.07, 2.45, 2.58, i * 0.68, 1.43, 0, mat, { parent: g, raycast: false, cast: false });
  }
  addBox(6.3, 0.16, 2.7, 0, 2.82, 0, MAT.darkMetal, { parent: g, raycast: false });
  addBox(0.18, 2.2, 2.15, 3.12, 1.35, 0, MAT.darkMetal, { parent: g, raycast: false });
  addBox(0.08, 0.08, 0.55, 3.23, 1.35, 0.62, MAT.darkMetal, { parent: g, raycast: false });
  addBox(0.08, 0.08, 0.55, 3.23, 1.35, -0.62, MAT.darkMetal, { parent: g, raycast: false });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.1), new THREE.MeshBasicMaterial({ map: signTexture("FOB 09", label, "#e27621"), toneMapped: false }));
  plate.position.set(0, 1.55, 1.29);
  g.add(plate);
  const hw = 3.1;
  const hd = 1.3;
  const ex = Math.abs(Math.cos(rotY)) * hw + Math.abs(Math.sin(rotY)) * hd;
  const ez = Math.abs(Math.sin(rotY)) * hw + Math.abs(Math.cos(rotY)) * hd;
  worldColliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.85, base: 0 });
  return g;
}
makeContainer(-13.6, 13.4, 0.14, MAT.olive, "SUPPLY 04");
makeContainer(12.7, 9.2, -0.23, MAT.redMetal, "FUEL 12");
makeContainer(-18.4, -7.8, Math.PI / 2 + 0.1, MAT.tanMetal, "MEDICAL");
makeContainer(16.2, -10.5, 0.28, MAT.olive, "AMMO 03");
makeContainer(-12.6, 24.3, Math.PI / 2, MAT.rust, "MOTOR POOL");

// Stacked container far left
makeContainer(-23.6, 4.5, Math.PI / 2 + 0.05, MAT.tanMetal, "ENGINEER");
makeContainer(-23.6, 4.5, Math.PI / 2 + 0.05, MAT.rust, "ENGINEER");
world.children[world.children.length - 1].position.y = 2.75;

// Sandbag walls
function sandbagWall(x, z, rotY, length = 5, rows = 3) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  world.add(g);
  const count = Math.floor(length / 0.62);
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < count; i++) {
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.31, 8, 6), (i + r) % 2 ? MAT.sandbag : MAT.sandbag2);
      bag.scale.set(1.25, 0.56, 0.68);
      bag.position.set(-length / 2 + 0.31 + i * 0.62, 0.18 + r * 0.29, (r % 2) * 0.05);
      bag.castShadow = true;
      bag.receiveShadow = true;
      g.add(bag);
    }
  }
  const ex = Math.abs(Math.cos(rotY)) * length / 2 + Math.abs(Math.sin(rotY)) * 0.4;
  const ez = Math.abs(Math.sin(rotY)) * length / 2 + Math.abs(Math.cos(rotY)) * 0.4;
  worldColliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 0.85 + rows * 0.29, base: 0 });
}
sandbagWall(-4.4, 15.5, 0.04, 4.8);
sandbagWall(6.5, 11.6, -0.2, 3.6);
sandbagWall(-8.9, -0.6, 0.2, 4.2, 2);
sandbagWall(10.1, -2.3, -Math.PI / 2, 4.4);
sandbagWall(-7.2, 28.5, 0.02, 5.4);

// Jersey barriers
function jerseyBarrier(x, z, rotY = 0, width = 3.2) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  world.add(g);
  addBox(width, 0.42, 0.8, 0, 0.21, 0, MAT.concreteDark, { parent: g, collide: false });
  addBox(width * 0.92, 0.52, 0.48, 0, 0.68, 0, MAT.concrete, { parent: g, collide: false });
  addBox(width * 0.38, 0.12, 0.34, 0, 0.99, 0, MAT.orange, { parent: g, raycast: false, cast: false });
  const ex = Math.abs(Math.cos(rotY)) * width / 2 + Math.abs(Math.sin(rotY)) * 0.4;
  const ez = Math.abs(Math.sin(rotY)) * width / 2 + Math.abs(Math.cos(rotY)) * 0.4;
  worldColliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 1.05, base: 0 });
}
jerseyBarrier(-2.8, 20.5, 0.04, 3.1);
jerseyBarrier(3.6, 5.2, -0.1, 3.3);
jerseyBarrier(-4.9, 7.2, 0.12, 2.6);
jerseyBarrier(8.4, 19.3, Math.PI / 2, 2.8);
jerseyBarrier(-14.5, 1.8, Math.PI / 2, 3.0);
jerseyBarrier(21.4, 4.5, 0.1, 3.2);

// Crates and barrels
function crate(x, z, size = 1.1, rotY = 0, y = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  world.add(g);
  addBox(size, size, size, 0, size / 2, 0, MAT.wood, { parent: g, collide: false });
  for (const s of [-1, 1]) {
    addBox(size + 0.02, 0.07, 0.08, 0, size * 0.2, (s * size) / 2, MAT.darkMetal, { parent: g, raycast: false });
    addBox(size + 0.02, 0.07, 0.08, 0, size * 0.8, (s * size) / 2, MAT.darkMetal, { parent: g, raycast: false });
    addBox(0.08, 0.07, size, (s * size) / 2, size * 0.2, 0, MAT.darkMetal, { parent: g, raycast: false });
    addBox(0.08, 0.07, size, (s * size) / 2, size * 0.8, 0, MAT.darkMetal, { parent: g, raycast: false });
  }
  worldColliders.push({ minX: x - size / 2, maxX: x + size / 2, minZ: z - size / 2, maxZ: z + size / 2, height: y + size, base: y });
}
crate(-11.8, 18.6, 1.2, 0.2);
crate(-10.5, 19.2, 0.9, -0.2);
crate(-11.3, 18.8, 0.9, 0.1, 1.2);
crate(8.4, 24.1, 1.1, 0.1);
crate(9.5, 24.6, 0.8, -0.3);
crate(14.2, 16.2, 1.2, 0.35);
crate(-17.2, 17.5, 1.0, -0.2);

function barrel(x, z, mat = MAT.rust, y = 0) {
  addCylinder(0.34, 0.95, x, y + 0.475, z, mat, 12, { collide: false });
  addCylinder(0.36, 0.07, x, y + 0.2, z, MAT.darkMetal, 12, { raycast: false });
  addCylinder(0.36, 0.07, x, y + 0.76, z, MAT.darkMetal, 12, { raycast: false });
  worldColliders.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35, height: y + 0.95, base: y });
}
barrel(-7.8, 21.4, MAT.olive);
barrel(-7.1, 21.7, MAT.rust);
barrel(5.1, 22.8, MAT.redMetal);
barrel(5.8, 22.4, MAT.olive);
barrel(17.2, 8.5, MAT.rust);
barrel(-15.8, 25.2, MAT.olive);
barrel(-20.3, 16.8, MAT.rust);

// Watchtower
const tower = new THREE.Group();
tower.position.set(21.5, 0, -20.5);
world.add(tower);
for (const sx of [-1.5, 1.5]) {
  for (const sz of [-1.5, 1.5]) {
    addBox(0.22, 6.3, 0.22, sx, 3.15, sz, MAT.darkMetal, { parent: tower, collide: true });
  }
}
addBox(4.2, 0.3, 4.2, 0, 6.15, 0, MAT.wood, { parent: tower, collide: false });
addBox(4.2, 0.7, 0.16, 0, 6.7, 2.05, MAT.darkMetal, { parent: tower, raycast: false });
addBox(0.16, 0.7, 4.2, 2.05, 6.7, 0, MAT.darkMetal, { parent: tower, raycast: false });
addBox(0.16, 0.7, 4.2, -2.05, 6.7, 0, MAT.darkMetal, { parent: tower, raycast: false });
addBox(2.4, 0.3, 2.4, 0, 7.95, 0, MAT.olive, { parent: tower, raycast: false });
for (let i = 0; i < 8; i++) {
  addBox(0.1, 0.7, 0.1, -1.5 + i * 0.42, 8.45, 1.1, MAT.darkMetal, { parent: tower, raycast: false });
}
addBox(4.6, 0.12, 4.6, 0, 8.85, 0, MAT.olive, { parent: tower, raycast: false });
const towerLight = new THREE.PointLight(0xffc582, 8, 16, 2);
towerLight.position.set(0, 6.9, 0);
tower.add(towerLight);

// Burnt bus
const bus = new THREE.Group();
bus.position.set(-22.5, 0, 20.2);
bus.rotation.y = 0.62;
world.add(bus);
addBox(7.3, 2.45, 2.55, 0, 1.6, 0, MAT.rust, { parent: bus, collide: false });
addBox(6.9, 0.35, 2.6, 0, 2.95, 0, MAT.darkMetal, { parent: bus, raycast: false });
for (let i = 0; i < 6; i++) {
  addBox(0.9, 0.72, 0.08, -2.65 + i * 1.1, 2.3, 1.3, MAT.glass, { parent: bus, raycast: false });
  addBox(0.9, 0.72, 0.08, -2.65 + i * 1.1, 2.3, -1.3, MAT.glass, { parent: bus, raycast: false });
}
for (const x of [-2.55, 2.6]) {
  for (const z of [-1.32, 1.32]) {
    addCylinder(0.55, 0.32, x, 0.52, z, MAT.rubber, 12, { parent: bus, rotZ: Math.PI / 2, raycast: false });
  }
}
addBox(7.4, 0.25, 2.7, 0, 0.58, 0, MAT.rubber, { parent: bus, raycast: false });
const busEx = Math.abs(Math.cos(0.62)) * 3.65 + Math.abs(Math.sin(0.62)) * 1.4;
const busEz = Math.abs(Math.sin(0.62)) * 3.65 + Math.abs(Math.cos(0.62)) * 1.4;
worldColliders.push({ minX: -22.5 - busEx, maxX: -22.5 + busEx, minZ: 20.2 - busEz, maxZ: 20.2 + busEz, height: 3.1, base: 0 });

// Market awning
const market = new THREE.Group();
market.position.set(9.6, 0, 27.2);
market.rotation.y = -0.12;
world.add(market);
for (const x of [-2, 2]) {
  for (const z of [-1.4, 1.4]) addBox(0.12, 2.4, 0.12, x, 1.2, z, MAT.wood, { parent: market, collide: false });
}
addBox(4.7, 0.12, 3.4, 0, 2.48, 0, MAT.stripe, { parent: market, raycast: false });
addBox(4.1, 0.75, 0.06, 0, 2.2, 1.75, MAT.stripe, { parent: market, raycast: false });
addBox(3.8, 0.75, 0.8, 0, 0.38, 1.1, MAT.wood, { parent: market, collide: false });
worldColliders.push({ minX: 7.4, maxX: 11.8, minZ: 25.4, maxZ: 29.0, height: 2.55, base: 0 });

// Humvee set dressing (also visible behind menu operators)
function humvee(x, z, rotY) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  world.add(g);
  addBox(5.2, 1.3, 2.5, 0, 1.08, 0, MAT.olive, { parent: g, collide: false });
  addBox(3.3, 1.1, 2.35, 0.55, 2.14, 0, MAT.olive, { parent: g, collide: false });
  addBox(1.4, 0.72, 2.28, 2.12, 2.05, 0, MAT.glass, { parent: g, raycast: false });
  addBox(5.3, 0.25, 2.6, 0, 0.48, 0, MAT.darkMetal, { parent: g, raycast: false });
  for (const sx of [-1.65, 1.65]) {
    for (const sz of [-1.42, 1.42]) addCylinder(0.55, 0.33, sx, 0.48, sz, MAT.rubber, 12, { parent: g, rotZ: Math.PI / 2, raycast: false });
  }
  addCylinder(0.62, 0.25, -0.45, 2.85, 0, MAT.darkMetal, 12, { parent: g, raycast: false });
  addBox(0.3, 0.16, 0.5, -0.45, 2.98, 0, MAT.darkMetal, { parent: g, raycast: false });
  addBox(0.25, 0.35, 0.12, 0, 1.0, 1.27, MAT.white, { parent: g, raycast: false });
  addBox(0.25, 0.35, 0.12, 0, 1.0, -1.27, MAT.white, { parent: g, raycast: false });
  const ex = Math.abs(Math.cos(rotY)) * 2.7 + Math.abs(Math.sin(rotY)) * 1.4;
  const ez = Math.abs(Math.sin(rotY)) * 2.7 + Math.abs(Math.cos(rotY)) * 1.4;
  worldColliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.9, base: 0 });
  return g;
}
humvee(-5.4, 20.4, -0.35);

// Palms
function palm(x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  world.add(g);
  for (let i = 0; i < 6; i++) {
    const seg = addCylinder(0.18 - i * 0.015, 1.2, 0, 0.6 + i * 1.07, 0, MAT.wood, 7, { parent: g, raycast: false, cast: true });
    seg.rotation.z = (i % 2 ? 1 : -1) * 0.025;
  }
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.3, 4, 1, true), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x4a5c31 : 0x6d7637, roughness: 0.95, side: THREE.DoubleSide }));
    leaf.position.set(0, 6.8, 0);
    leaf.rotation.z = Math.PI / 2.25;
    leaf.rotation.y = (i / 9) * TAU;
    g.add(leaf);
  }
  worldColliders.push({ minX: x - 0.24, maxX: x + 0.24, minZ: z - 0.24, maxZ: z + 0.24, height: 7 * scale, base: 0 });
}
palm(-29, 10, 1.1);
palm(-28.5, -8, 0.95);
palm(28, -2, 1.15);
palm(27.5, 18, 0.9);
palm(19, 29, 1);
palm(-24, 29, 1.08);

// Utility poles + wires
function pole(x, z) {
  addCylinder(0.14, 8.2, x, 4.1, z, MAT.wood, 8, { collide: false });
  addBox(2.3, 0.16, 0.16, x, 7.35, z, MAT.wood, { raycast: false });
  addBox(0.5, 0.12, 0.3, x - 0.8, 7.15, z, MAT.darkMetal, { raycast: false });
  addBox(0.5, 0.12, 0.3, x + 0.8, 7.15, z, MAT.darkMetal, { raycast: false });
  worldColliders.push({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2, height: 8.2, base: 0 });
}
pole(-8.9, 32.4);
pole(-8.9, -28);
pole(30, 26);
const wireMat = new THREE.LineBasicMaterial({ color: 0x242521, transparent: true, opacity: 0.42 });
function wire(a, b, sag = 1) {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
}
wire(new THREE.Vector3(-8.9, 7.35, 32.4), new THREE.Vector3(-8.9, 7.35, -28), 2.1);
wire(new THREE.Vector3(-9.8, 7.15, 32.4), new THREE.Vector3(29.2, 7.35, 26), 2.8);

// Flag
const flagPole = addCylinder(0.07, 8, 4.5, 4, -5, MAT.darkMetal, 6, { collide: false });
const flagMat = new THREE.MeshBasicMaterial({ map: signTexture("C.O.S.", "COALITION", "#e27621"), side: THREE.DoubleSide });
const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.7), flagMat);
flag.position.set(6.15, 6.8, -5);
world.add(flag);
const flagWire = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), MAT.darkMetal);
world.add(flagWire);
// small flag cloth shape
const flagCloth = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.1, 5, 1), new THREE.MeshStandardMaterial({ color: 0xb34b29, roughness: 0.9, side: THREE.DoubleSide }));
flagCloth.position.set(5.65, 7.05, -5);
world.add(flagCloth);

// Spawn zone markings
addBox(5.5, 0.01, 0.14, 0, 0.04, 30.8, MAT.orange, { cast: false, receive: false, raycast: false });
addBox(0.14, 0.01, 3.4, -2.75, 0.04, 29.1, MAT.orange, { cast: false, receive: false, raycast: false });
addBox(0.14, 0.01, 3.4, 2.75, 0.04, 29.1, MAT.orange, { cast: false, receive: false, raycast: false });
const spawnText = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), new THREE.MeshBasicMaterial({ map: signTexture("DEPLOY", "COALITION SPAWN", "#e27621"), transparent: true, toneMapped: false }));
spawnText.rotation.x = -Math.PI / 2;
spawnText.position.set(0, 0.05, 31.2);
world.add(spawnText);

// Dust particles
const dustCount = 520;
const dustPos = new Float32Array(dustCount * 3);
const dustSpeed = [];
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = rand(-32, 32);
  dustPos[i * 3 + 1] = rand(0.3, 8.5);
  dustPos[i * 3 + 2] = rand(-32, 32);
  dustSpeed.push(rand(0.1, 0.45));
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe6cba5, size: 0.055, transparent: true, opacity: 0.42, depthWrite: false, map: texGlow, blending: THREE.AdditiveBlending }));
scene.add(dust);

// Ground haze
const haze = new THREE.Mesh(
  new THREE.PlaneGeometry(85, 85),
  new THREE.MeshBasicMaterial({ color: 0xe1b98c, transparent: true, opacity: 0.035, depthWrite: false, blending: THREE.AdditiveBlending })
);
haze.rotation.x = -Math.PI / 2;
haze.position.y = 0.16;
scene.add(haze);

// Distant desert skyline beyond the base walls
const mesaMat = new THREE.MeshStandardMaterial({ color: 0x8a6b51, roughness: 1 });
const mesaMat2 = new THREE.MeshStandardMaterial({ color: 0x74593f, roughness: 1 });
const mesas = [
  [-70, -55, 26, 18, 19, mesaMat],
  [62, -62, 34, 22, 16, mesaMat2],
  [-76, 36, 30, 14, 24, mesaMat2],
  [82, 44, 28, 16, 21, mesaMat],
  [8, -86, 42, 20, 18, mesaMat],
  [-42, 78, 24, 12, 14, mesaMat2],
  [48, 86, 31, 15, 20, mesaMat],
];
for (const [x, z, w, h, d, m] of mesas) {
  const mesa = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 1, 1, 7, 1), m);
  mesa.position.set(x, h * 0.5 - 0.4, z);
  mesa.scale.set(w, h, d);
  mesa.rotation.y = rand(0, TAU);
  mesa.receiveShadow = false;
  scene.add(mesa);
}
// sun disc behind the haze
const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0xffc074, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }));
sunDisc.position.set(-72, 30, -96);
sunDisc.scale.set(23, 23, 1);
scene.add(sunDisc);

// soft contact shade pools beneath major props and the HQ
const shadeMat = new THREE.MeshBasicMaterial({ color: 0x1b1812, transparent: true, opacity: 0.3, depthWrite: false });
function shade(x, z, w, d, op = 0.3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shadeMat.clone());
  m.material.opacity = op;
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.032, z);
  scene.add(m);
}
shade(-13.6, 13.4, 8.2, 4.1, 0.32);
shade(12.7, 9.2, 8.0, 4.0, 0.32);
shade(-18.4, -7.8, 4.1, 7.8, 0.3);
shade(16.2, -10.5, 8.0, 4.0, 0.3);
shade(-5.4, 20.4, 7.2, 4.2, 0.36);
shade(-22.5, 20.2, 8.6, 5.2, 0.38);
shade(0, -4.0, 17, 3.2, 0.22);
shade(9.6, 27.2, 6, 4.6, 0.3);

// Merge static map geometry by material. This cuts hundreds of draw calls
// down to a handful, which keeps the game smooth on phones and software GPUs.
function mergeStaticWorld() {
  world.updateMatrixWorld(true);
  const buckets = new Map();
  const originals = [];
  world.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData.noMerge) return;
    if (o.material && o.material.transparent) return;
    const key = o.material.uuid;
    const clone = o.geometry.clone();
    clone.applyMatrix4(o.matrixWorld);
    if (!buckets.has(key)) buckets.set(key, { material: o.material, geometries: [] });
    buckets.get(key).geometries.push(clone);
    originals.push(o);
  });
  for (const child of originals) {
    child.parent?.remove(child);
  }
  worldMeshes.length = 0;
  for (const bucket of buckets.values()) {
    if (!bucket.geometries.length) continue;
    let geo;
    try {
      geo = mergeGeometries(bucket.geometries, false);
    } catch (e) {
      geo = null;
    }
    if (!geo) {
      for (const g of bucket.geometries) {
        const m = new THREE.Mesh(g, bucket.material);
        m.castShadow = false;
        m.receiveShadow = true;
        m.userData.world = true;
        world.add(m);
        worldMeshes.push(m);
      }
      continue;
    }
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, bucket.material);
    mesh.receiveShadow = true;
    mesh.userData.world = true;
    world.add(mesh);
    worldMeshes.push(mesh);
  }
  // keep translucent surfaces (glass, flags) as their own small group
  const keep = [];
  world.traverse((o) => {
    if (o.isMesh && o.material && o.material.transparent && o !== ground) keep.push(o);
  });
  for (const m of keep) {
    m.userData.world = true;
    worldMeshes.push(m);
  }
}
mergeStaticWorld();

// global muzzle light
const flashLight = new THREE.PointLight(0xffb15b, 0, 16, 2);
scene.add(flashLight);

// world raycast includes structural pieces only; sprites/lines excluded.

/* -------------------------------------------------------------------------
   Operators and weapons
   ------------------------------------------------------------------------- */
const labelCache = new Map();

function makeLabelSprite(name, color = "#ff6b5f") {
  const key = name + color;
  let mat = labelCache.get(key);
  if (!mat) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const x = c.getContext("2d");
    x.clearRect(0, 0, 512, 128);
    x.font = "700 42px Rajdhani, Arial Narrow, sans-serif";
    x.textAlign = "center";
    x.fillStyle = "rgba(0,0,0,.42)";
    x.fillRect(146, 28, 220, 54);
    x.fillStyle = color;
    x.fillText(name, 256, 66);
    x.fillStyle = "rgba(255,255,255,.8)";
    x.fillRect(205, 82, 102, 2);
    x.beginPath();
    x.moveTo(256, 92);
    x.lineTo(247, 102);
    x.lineTo(265, 102);
    x.closePath();
    x.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false });
    labelCache.set(key, mat);
  }
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.85, 0.46, 1);
  sprite.position.y = 2.15;
  return sprite;
}

function boxPart(w, h, d, x, y, z, mat, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function soldierRifle(matAccent = MAT.olive) {
  const g = new THREE.Group();
  boxPart(0.08, 0.1, 0.44, 0, 0, 0, MAT.darkMetal, g);
  boxPart(0.07, 0.075, 0.42, 0, 0.01, -0.4, MAT.darkMetal, g);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), MAT.darkMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.8;
  g.add(barrel);
  const mag = boxPart(0.055, 0.2, 0.12, 0, -0.13, -0.07, MAT.darkMetal, g);
  mag.rotation.x = 0.25;
  boxPart(0.08, 0.09, 0.24, 0, -0.01, 0.27, MAT.darkMetal, g);
  boxPart(0.06, 0.12, 0.08, 0, -0.1, 0.03, MAT.darkMetal, g);
  boxPart(0.07, 0.06, 0.12, 0, 0.085, -0.14, matAccent, g);
  boxPart(0.05, 0.035, 0.18, 0, 0.12, -0.14, MAT.darkMetal, g);
  return g;
}

function createSoldier({ team = "enemy", name = "RAVEN", hero = false, label = true } = {}) {
  const g = new THREE.Group();
  const isAlly = team === "ally";
  const isHero = team === "hero";
  const outfit = isHero ? MAT.camoDark : isAlly ? MAT.camoDark : MAT.camoTan;
  const vestMat = isHero ? MAT.vest : isAlly ? MAT.vest : new THREE.MeshStandardMaterial({ color: 0x4a4235, roughness: 0.92 });
  const accent = isAlly ? new THREE.MeshStandardMaterial({ color: 0x4389ac, roughness: 0.8 }) : new THREE.MeshStandardMaterial({ color: 0xb94935, roughness: 0.85 });
  const scale = isHero ? 1.02 : 1;
  g.scale.setScalar(scale);
  const parts = {};

  // legs with kneepads and boots
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.17, 0.92, 0);
    g.add(leg);
    boxPart(0.22, 0.55, 0.24, 0, -0.25, 0, outfit, leg);
    boxPart(0.2, 0.45, 0.22, 0, -0.67, 0.01, outfit, leg);
    const knee = boxPart(0.23, 0.16, 0.1, 0, -0.42, 0.13, vestMat, leg);
    knee.rotation.x = -0.1;
    boxPart(0.23, 0.16, 0.36, 0, -0.9, 0.07, MAT.glove, leg);
    boxPart(0.06, 0.3, 0.2, side * 0.13, -0.38, 0, accent, leg);
    parts[side < 0 ? "legL" : "legR"] = leg;
  }
  // hips and torso
  boxPart(0.54, 0.28, 0.3, 0, 1.02, 0, vestMat, g);
  const torso = boxPart(0.56, 0.6, 0.33, 0, 1.41, 0, outfit, g);
  parts.torso = torso;
  // plate carrier
  boxPart(0.52, 0.47, 0.12, 0, 1.4, 0.21, vestMat, g);
  boxPart(0.4, 0.1, 0.13, 0, 1.55, 0.22, accent, g);
  for (let i = -1; i <= 1; i++) {
    boxPart(0.12, 0.16, 0.1, i * 0.15, 1.25, 0.245, vestMat, g);
  }
  // shoulder pads
  for (const side of [-1, 1]) {
    const pad = boxPart(0.23, 0.22, 0.32, side * 0.34, 1.56, 0, vestMat, g);
    pad.rotation.z = side * 0.15;
  }
  // backpack + radio
  boxPart(0.42, 0.5, 0.23, 0, 1.39, -0.25, vestMat, g);
  boxPart(0.12, 0.23, 0.08, 0.16, 1.48, -0.38, MAT.darkMetal, g);
  boxPart(0.025, 0.46, 0.025, 0.16, 1.84, -0.39, MAT.darkMetal, g);
  // neck / head
  boxPart(0.16, 0.14, 0.16, 0, 1.77, 0, MAT.skin, g);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), isHero ? MAT.skin : MAT.skin);
  head.position.set(0, 1.92, 0.015);
  head.castShadow = true;
  head.userData.part = "head";
  g.add(head);
  parts.head = head;
  const mask = boxPart(0.235, 0.13, 0.13, 0, 1.87, 0.1, MAT.glove, g);
  mask.rotation.x = 0.06;
  // goggles / eyes
  boxPart(0.24, 0.07, 0.05, 0, 1.98, 0.135, MAT.darkMetal, g);
  boxPart(0.2, 0.035, 0.025, 0, 1.98, 0.163, new THREE.MeshStandardMaterial({ color: 0x88a9a4, emissive: 0x314d4b, emissiveIntensity: 0.35, roughness: 0.2 }), g);
  // helmet
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.195, 12, 8, 0, TAU, 0, Math.PI * 0.58), vestMat);
  helmet.position.set(0, 2.0, 0);
  helmet.rotation.x = 0.05;
  helmet.castShadow = true;
  g.add(helmet);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.21, 0.055, 12), vestMat);
  rim.position.set(0, 1.98, 0);
  g.add(rim);
  // helmet lamp / NVG mount
  boxPart(0.07, 0.07, 0.08, 0.12, 2.08, 0.11, MAT.darkMetal, g);
  // arms, posed to hold rifle
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.37, 1.57, 0.02);
    arm.rotation.x = side < 0 ? -1.03 : -0.8;
    arm.rotation.z = side < 0 ? -0.24 : 0.3;
    g.add(arm);
    boxPart(0.17, 0.43, 0.19, 0, -0.2, 0, outfit, arm);
    boxPart(0.16, 0.35, 0.17, 0, -0.47, 0.08, outfit, arm);
    boxPart(0.16, 0.13, 0.18, 0, -0.62, 0.13, MAT.glove, arm);
    parts[side < 0 ? "armL" : "armR"] = arm;
  }
  // rifle
  const rifle = soldierRifle(isAlly ? MAT.olive : MAT.darkMetal);
  rifle.position.set(0.14, 1.37, 0.42);
  rifle.rotation.y = 0.04;
  if (isHero) {
    rifle.position.set(0.02, 1.31, 0.2);
    rifle.rotation.set(-0.11, Math.PI + 0.32, 0.42);
    g.userData.heroRifle = rifle;
  } else {
    rifle.position.set(0.14, 1.37, 0.08);
    rifle.rotation.y = Math.PI;
  }
  g.add(rifle);
  const muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), new THREE.MeshBasicMaterial({ map: texFlash, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  muzzleFlash.position.set(0.14, 1.42, 1.04);
  muzzleFlash.visible = false;
  muzzleFlash.userData.noHit = true;
  g.add(muzzleFlash);
  g.userData.muzzleFlash = muzzleFlash;
  // team armband
  boxPart(0.075, 0.16, 0.2, -0.455, 1.53, 0, accent, g);
  // chest chevrons
  for (let i = 0; i < 3; i++) boxPart(0.09, 0.02, 0.02, 0.2, 1.49 - i * 0.05, 0.28, MAT.white, g);

  if (label && !isHero) {
    const sprite = makeLabelSprite(name, isAlly ? "#75d9ff" : "#ff7468");
    sprite.position.y = 2.35;
    g.add(sprite);
  }
  g.userData.parts = parts;
  g.userData.team = team;
  g.userData.name = name;
  return g;
}

/* -------------------------------------------------------------------------
   First-person weapon models
   ------------------------------------------------------------------------- */
function buildFirstPersonWeapon(kind) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x3e4641, roughness: 0.5, metalness: 0.42 });
  const darker = new THREE.MeshStandardMaterial({ color: 0x222824, roughness: 0.55, metalness: 0.45 });
  const tan = new THREE.MeshStandardMaterial({ color: 0x9b8460, roughness: 0.72, metalness: 0.1 });
  const olive = new THREE.MeshStandardMaterial({ color: 0x6d775b, roughness: 0.72, metalness: 0.14 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xd27a2a, roughness: 0.44, metalness: 0.4 });
  const lens = new THREE.MeshBasicMaterial({ color: 0xff4e2a, toneMapped: false });
  const isSMG = kind === "smg";
  const bodyMat = isSMG ? dark : dark;
  const length = isSMG ? 0.72 : 0.92;

  // lower receiver
  const receiver = boxPart(0.115, 0.13, 0.4, 0, 0, -0.01, bodyMat, g);
  receiver.position.set(0, 0, -0.1);
  // upper rail
  boxPart(0.07, 0.035, length, 0, 0.085, -0.37, darker, g);
  for (let i = 0; i < (isSMG ? 10 : 14); i++) {
    boxPart(0.075, 0.022, 0.025, 0, 0.108, -0.74 + i * 0.055, darker, g);
  }
  // handguard
  if (isSMG) {
    boxPart(0.082, 0.092, 0.28, 0, 0.005, -0.39, dark, g);
    for (let i = 0; i < 5; i++) boxPart(0.086, 0.018, 0.022, 0, 0.052, -0.31 - i * 0.05, darker, g);
    boxPart(0.048, 0.058, 0.16, -0.048, -0.002, -0.4, accent, g);
  } else {
    boxPart(0.086, 0.084, 0.38, 0, 0.002, -0.4, darker, g);
    boxPart(0.09, 0.02, 0.34, 0, 0.052, -0.4, dark, g);
    for (let i = 0; i < 8; i++) boxPart(0.094, 0.016, 0.024, 0, 0.069, -0.25 - i * 0.043, dark, g);
    for (const sSide of [-1, 1]) {
      boxPart(0.012, 0.045, 0.26, sSide * 0.046, 0.002, -0.4, tan, g);
      for (let i = 0; i < 4; i++) boxPart(0.015, 0.012, 0.046, sSide * 0.048, 0.013, -0.3 - i * 0.062, darker, g);
    }
    boxPart(0.058, 0.07, 0.16, -0.046, -0.026, -0.3, tan, g);
  }
  // barrel + muzzle
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, isSMG ? 0.16 : 0.32, 10), darker);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, isSMG ? -0.7 : -0.9);
  g.add(barrel);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.13, 10), dark);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.015, isSMG ? -0.79 : -1.02);
  g.add(muzzle);
  // magazine
  const mag = boxPart(0.09, isSMG ? 0.3 : 0.25, 0.14, 0, -0.17, -0.11, darker, g);
  mag.rotation.x = -0.16;
  mag.rotation.z = 0.04;
  boxPart(0.1, 0.03, 0.15, 0, -0.32, -0.14, accent, g);
  // pistol grip
  const grip = boxPart(0.075, 0.21, 0.12, 0, -0.15, 0.1, darker, g);
  grip.rotation.x = 0.36;
  // stock
  boxPart(0.09, 0.11, 0.26, 0, -0.01, 0.24, bodyMat, g);
  boxPart(0.12, 0.2, 0.07, 0, -0.05, 0.38, darker, g);
  // trigger guard
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 12, Math.PI), darker);
  guard.rotation.x = Math.PI / 2;
  guard.position.set(0, -0.075, -0.01);
  g.add(guard);
  // optic
  boxPart(0.075, 0.08, 0.14, 0, 0.16, -0.17, dark, g);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.15, 12), darker);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.185, -0.18);
  g.add(tube);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.032, 16), new THREE.MeshBasicMaterial({ color: 0x0c1c1a, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  glass.position.set(0, 0.185, -0.256);
  g.add(glass);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.007, 10), lens);
  dot.position.set(0, 0.185, -0.258);
  g.add(dot);
  // laser / light module
  boxPart(0.075, 0.06, 0.15, 0.07, 0.045, -0.54, darker, g);
  // foregrip
  const fore = boxPart(0.06, 0.2, 0.07, 0, -0.11, -0.45, darker, g);
  fore.rotation.x = -0.13;
  // sling
  const sling = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.009, 5, 12), darker);
  sling.position.set(-0.04, -0.03, 0.12);
  sling.rotation.z = 0.5;
  g.add(sling);

  // gloved hands / sleeves
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x3d3f33, roughness: 0.95 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x686b52, roughness: 0.96 });
  const handR = boxPart(0.105, 0.115, 0.145, 0.03, -0.11, 0.13, gloveMat, g);
  handR.rotation.x = 0.3;
  const cuffR = boxPart(0.1, 0.09, 0.14, 0.055, -0.2, 0.23, sleeveMat, g);
  cuffR.rotation.x = 0.55;
  const handL = boxPart(0.11, 0.095, 0.16, -0.01, -0.135, -0.43, gloveMat, g);
  const cuffL = boxPart(0.1, 0.085, 0.14, -0.03, -0.21, -0.31, sleeveMat, g);
  cuffL.rotation.x = 0.6;
  // patches
  boxPart(0.03, 0.06, 0.07, 0.19, -0.22, 0.45, accent, g);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.015, isSMG ? -0.85 : -1.08);
  g.add(muzzlePoint);

  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: texFlash, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  flash.position.copy(muzzlePoint.position);
  flash.visible = false;
  g.add(flash);
  const flash2 = flash.clone();
  flash2.rotation.y = Math.PI / 2;
  g.add(flash2);

  g.userData = { muzzlePoint, flash, flash2, kind, basePos: new THREE.Vector3(isSMG ? 0.26 : 0.27, -0.275, -0.54) };
  return g;
}

/* -------------------------------------------------------------------------
   Audio: all synthesized, no external assets
   ------------------------------------------------------------------------- */
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.started = false;
  }
  init() {
    if (this.started) {
      if (this.ctx?.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.34;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1.2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.started = true;
  }
  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }
  env(gain, t, a, d, peak) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  burst({ duration = 0.12, volume = 0.5, freq = 900, q = 0.7, type = "lowpass", pan = 0 }) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.now();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq * 1.8, t);
    filter.frequency.exponentialRampToValueAtTime(freq * 0.45, t + duration);
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    this.env(gain, t, 0.002, duration, volume);
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) p.pan.value = pan;
    src.connect(filter);
    filter.connect(gain);
    if (p) {
      gain.connect(p);
      p.connect(this.master);
    } else gain.connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.03);
  }
  tone({ freq = 440, endFreq = 220, duration = 0.1, volume = 0.1, type = "sine", delay = 0 }) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.now() + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    this.env(g, t, 0.004, duration, volume);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.03);
  }
  gun(kind = "rifle", remote = false, pan = 0) {
    if (!this.ctx) return;
    const heavy = kind === "rifle";
    this.burst({ duration: heavy ? 0.14 : 0.1, volume: remote ? 0.15 : 0.62, freq: heavy ? 980 : 1250, q: 0.8, pan });
    this.tone({ freq: heavy ? 115 : 170, endFreq: 45, duration: heavy ? 0.16 : 0.11, volume: remote ? 0.05 : 0.24, type: "triangle" });
    this.tone({ freq: heavy ? 2100 : 2600, endFreq: 800, duration: 0.04, volume: 0.04, type: "square", delay: 0.004 });
  }
  hit() {
    this.tone({ freq: 1300, endFreq: 1700, duration: 0.035, volume: 0.055, type: "square" });
    this.tone({ freq: 2100, endFreq: 2400, duration: 0.05, volume: 0.03, type: "sine", delay: 0.025 });
  }
  headshot() {
    this.tone({ freq: 1750, endFreq: 2300, duration: 0.06, volume: 0.075, type: "square" });
    this.tone({ freq: 2800, endFreq: 3100, duration: 0.08, volume: 0.045, type: "sine", delay: 0.03 });
  }
  kill() {
    this.tone({ freq: 660, endFreq: 880, duration: 0.09, volume: 0.06, type: "triangle" });
    this.tone({ freq: 990, endFreq: 1320, duration: 0.08, volume: 0.05, type: "triangle", delay: 0.08 });
  }
  reload(step = 0) {
    this.burst({ duration: 0.045, volume: 0.1, freq: step ? 1400 : 700, type: "bandpass", q: 2.4 });
    this.tone({ freq: step ? 480 : 260, endFreq: 140, duration: 0.05, volume: 0.09, type: "square" });
  }
  empty() {
    this.tone({ freq: 320, endFreq: 210, duration: 0.035, volume: 0.07, type: "square" });
  }
  impact(pan = 0) {
    this.burst({ duration: 0.055, volume: 0.07, freq: 600, type: "highpass", pan });
  }
  explosion() {
    this.burst({ duration: 0.8, volume: 0.8, freq: 1100, q: 0.5, type: "lowpass" });
    this.tone({ freq: 70, endFreq: 24, duration: 0.72, volume: 0.4, type: "sine" });
    this.tone({ freq: 145, endFreq: 35, duration: 0.5, volume: 0.24, type: "sawtooth" });
  }
  hurt() {
    this.burst({ duration: 0.18, volume: 0.2, freq: 380, q: 0.4 });
    this.tone({ freq: 92, endFreq: 56, duration: 0.15, volume: 0.1, type: "triangle" });
  }
  step() {
    this.burst({ duration: 0.045, volume: 0.035, freq: 280, q: 0.5 });
  }
  ui() {
    this.tone({ freq: 700, endFreq: 980, duration: 0.06, volume: 0.05, type: "triangle" });
  }
  streak() {
    this.tone({ freq: 420, endFreq: 740, duration: 0.2, volume: 0.07, type: "triangle" });
    this.tone({ freq: 840, endFreq: 1180, duration: 0.25, volume: 0.05, type: "sine", delay: 0.09 });
  }
}
const audio = new AudioEngine();

/* -------------------------------------------------------------------------
   Weapons loadout
   ------------------------------------------------------------------------- */
const WEAPONS = {
  rifle: {
    name: "M4A1 SPECTRE",
    short: "M4A1",
    type: "ASSAULT RIFLE",
    caliber: "5.56 NATO",
    mode: "FULL AUTO",
    damage: 26,
    headshot: 2.3,
    rpm: 720,
    mag: 30,
    reserve: 120,
    spreadHip: 0.017,
    spreadAds: 0.0045,
    recoil: 0.009,
    reload: 2.0,
    range: 72,
    sound: "rifle",
  },
  smg: {
    name: "RAPTOR 9",
    short: "RAPTOR 9",
    type: "SUBMACHINE GUN",
    caliber: "9×19 MM",
    mode: "FULL AUTO",
    damage: 18,
    headshot: 2.0,
    rpm: 930,
    mag: 40,
    reserve: 160,
    spreadHip: 0.022,
    spreadAds: 0.006,
    recoil: 0.006,
    reload: 1.65,
    range: 45,
    sound: "smg",
  },
};

/* -------------------------------------------------------------------------
   Effects
   ------------------------------------------------------------------------- */
const tracers = [];
const transient = [];
const decals = [];
const tracerGeo = new THREE.BufferGeometry();
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffd699, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });

function spawnTracer(from, to, color = 0xffd699, width = 1) {
  const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  scene.add(line);
  tracers.push({ line, life: 0.075, max: 0.075 });
  if (tracers.length > 60) {
    const old = tracers.shift();
    scene.remove(old.line);
    old.line.geometry.dispose();
    old.line.material.dispose();
  }
}

function spawnImpact(point, normal = new THREE.Vector3(0, 1, 0), color = 0xffb05a) {
  const group = new THREE.Group();
  group.position.copy(point);
  const mat = new THREE.PointsMaterial({ color, size: 0.075, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, map: texGlow });
  const positions = [];
  const velocities = [];
  for (let i = 0; i < 7; i++) {
    positions.push(0, 0, 0);
    velocities.push(new THREE.Vector3(rand(-2.4, 2.4), rand(0.2, 3.4), rand(-2.4, 2.4)).addScaledVector(normal, rand(0.3, 1.8)));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const pts = new THREE.Points(geo, mat);
  group.add(pts);
  scene.add(group);
  transient.push({ group, pts, velocities, life: 0.3, max: 0.3, type: "spark" });
}

function spawnMuzzleSmoke(pos) {
  const mat = new THREE.SpriteMaterial({ map: texGlow, color: 0xd6b48b, transparent: true, opacity: 0.18, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.position.copy(pos);
  s.scale.setScalar(0.24);
  scene.add(s);
  transient.push({ group: s, life: 0.45, max: 0.45, type: "smoke" });
}

function spawnExplosion(pos, radius = 5.5) {
  audio.explosion();
  const group = new THREE.Group();
  group.position.copy(pos);
  const flashMat = new THREE.MeshBasicMaterial({ map: texFlash, color: 0xffae58, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flashMat);
  flash.position.y = 0.7;
  group.add(flash);
  const flash2 = flash.clone();
  flash2.rotation.y = Math.PI / 2;
  group.add(flash2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff8d3b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 30), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.18;
  group.add(ring);
  const smokeMat = new THREE.SpriteMaterial({ map: texGlow, color: 0x2b2119, transparent: true, opacity: 0.7, depthWrite: false });
  const smoke = new THREE.Sprite(smokeMat);
  smoke.position.y = 1.2;
  smoke.scale.setScalar(3);
  group.add(smoke);
  const light = new THREE.PointLight(0xff7a24, 45, radius * 3, 2);
  light.position.y = 1.4;
  group.add(light);
  scene.add(group);
  transient.push({ group, ring, flash, smoke, light, life: 1.25, max: 1.25, type: "explosion", radius });
  // scorch
  const scorchMat = new THREE.MeshBasicMaterial({ color: 0x1d1712, transparent: true, opacity: 0.55, depthWrite: false });
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(1.1, 18), scorchMat);
  scorch.rotation.x = -Math.PI / 2;
  scorch.position.set(pos.x, 0.055, pos.z);
  scene.add(scorch);
  decals.push({ mesh: scorch, life: 20 });
  if (decals.length > 16) {
    const old = decals.shift();
    scene.remove(old.mesh);
    old.mesh.geometry.dispose();
    old.mesh.material.dispose();
  }
}

function addBulletHole(point, normal) {
  const geo = new THREE.CircleGeometry(0.045, 7);
  const mat = new THREE.MeshBasicMaterial({ color: 0x17130f, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(point).addScaledVector(normal, 0.006);
  const n = normal.clone().normalize();
  m.lookAt(m.position.clone().add(n));
  scene.add(m);
  decals.push({ mesh: m, life: 15 });
  if (decals.length > 56) {
    const old = decals.shift();
    scene.remove(old.mesh);
    old.mesh.geometry.dispose();
    old.mesh.material.dispose();
  }
}

function updateEffects(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i];
    t.life -= dt;
    t.line.material.opacity = Math.max(0, t.life / t.max) * 0.9;
    if (t.life <= 0) {
      scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
      tracers.splice(i, 1);
    }
  }
  for (let i = transient.length - 1; i >= 0; i--) {
    const t = transient[i];
    t.life -= dt;
    const p = 1 - t.life / t.max;
    if (t.type === "spark") {
      const pos = t.pts.geometry.attributes.position.array;
      for (let j = 0; j < t.velocities.length; j++) {
        t.velocities[j].y -= 7.5 * dt;
        pos[j * 3] += t.velocities[j].x * dt;
        pos[j * 3 + 1] += t.velocities[j].y * dt;
        pos[j * 3 + 2] += t.velocities[j].z * dt;
      }
      t.pts.geometry.attributes.position.needsUpdate = true;
      t.pts.material.opacity = 1 - p;
    } else if (t.type === "smoke") {
      t.group.scale.setScalar(0.24 + p * 0.55);
      t.group.position.y += dt * 0.4;
      t.group.material.opacity = 0.18 * (1 - p);
    } else if (t.type === "explosion") {
      t.group.scale.setScalar(1 + p * 1.9);
      t.ring.scale.setScalar(1 + p * 7);
      t.ring.material.opacity = Math.max(0, 1 - p * 1.35) * 0.9;
      t.flash.material.opacity = Math.max(0, 1 - p * 2.5);
      t.smoke.material.opacity = 0.65 * (1 - p);
      t.smoke.scale.setScalar(3 + p * 5);
      t.smoke.position.y += dt * 1.2;
      t.light.intensity = 45 * Math.max(0, 1 - p * 2.4);
    }
    if (t.life <= 0) {
      scene.remove(t.group);
      t.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      transient.splice(i, 1);
    }
  }
  for (let i = decals.length - 1; i >= 0; i--) {
    const d = decals[i];
    d.life -= dt;
    if (d.life <= 0) {
      scene.remove(d.mesh);
      d.mesh.geometry.dispose();
      d.mesh.material.dispose();
      decals.splice(i, 1);
    }
  }
}

/* -------------------------------------------------------------------------
   Game state
   ------------------------------------------------------------------------- */
const game = {
  mode: "menu", // menu | playing | paused | ended
  active: false,
  friendlyScore: 0,
  enemyScore: 0,
  timeLeft: 300,
  scoreLimit: 50,
  bots: [],
  allies: [],
  elapsed: 0,
  uavTime: 0,
  revealedTimer: 0,
  spawnedAt: 0,
  aimKick: 0,
  shake: 0,
  killstreakCount: 0,
  uavReady: false,
  airReady: false,
  shotsFired: 0,
  shotsHit: 0,
  lastDamageTime: -99,
  menuTime: 0,
  fireHeld: false,
  lastShot: 0,
  reloading: false,
  reloadTime: 0,
  reloadDuration: 0,
  switchTime: 0,
  grenades: 2,
  grenadeCooldown: 0,
  matchStart: 0,
  kills: 0,
  deaths: 0,
  score: 0,
};

const player = {
  isPlayer: true,
  team: "ally",
  name: "HAVOC",
  pos: new THREE.Vector3(0, 0, 28.8),
  velocity: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  health: 100,
  armor: 25,
  alive: true,
  eye: 1.67,
  crouch: 0,
  jumpVel: 0,
  onGround: true,
  bob: 0,
  speed: 0,
  deathTimer: 0,
  respawnPos: new THREE.Vector3(0, 0, 28.8),
};

const input = {
  forward: 0,
  right: 0,
  sprint: false,
  crouch: false,
  jump: false,
  fire: false,
  ads: false,
  reload: false,
  moveX: 0,
  moveY: 0,
  lookX: 0,
  lookY: 0,
  firingTouch: false,
};

let currentWeapon = "rifle";
let selectedPrimary = "rifle";
let ammo = { rifle: { mag: WEAPONS.rifle.mag, reserve: WEAPONS.rifle.reserve }, smg: { mag: WEAPONS.smg.mag, reserve: WEAPONS.smg.reserve } };

/* -------------------------------------------------------------------------
   Collision and visibility helpers
   ------------------------------------------------------------------------- */
function circleCollides(x, z, radius) {
  if (x < -BOUND + 1.6 || x > BOUND - 1.6 || z < -BOUND + 1.6 || z > BOUND - 1.6) return true;
  for (const c of worldColliders) {
    if (c.height < 0.2) continue;
    const cx = clamp(x, c.minX, c.maxX);
    const cz = clamp(z, c.minZ, c.maxZ);
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

function resolveMovement(pos, radius = 0.42) {
  // sub-step axis resolution, avoids tunneling through thin walls at high framerate
  for (const c of worldColliders) {
    const cx = clamp(pos.x, c.minX, c.maxX);
    const cz = clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      const d = Math.sqrt(d2);
      if (d > 0.0001) {
        pos.x += (dx / d) * (radius - d);
        pos.z += (dz / d) * (radius - d);
      } else {
        // inside: push toward nearest face
        const left = Math.abs(pos.x - c.minX);
        const right = Math.abs(c.maxX - pos.x);
        const near = Math.abs(pos.z - c.minZ);
        const far = Math.abs(c.maxZ - pos.z);
        const m = Math.min(left, right, near, far);
        if (m === left) pos.x = c.minX - radius;
        else if (m === right) pos.x = c.maxX + radius;
        else if (m === near) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }
  }
  pos.x = clamp(pos.x, -BOUND + 1.8, BOUND - 1.8);
  pos.z = clamp(pos.z, -BOUND + 1.8, BOUND - 1.8);
}

function segmentBox(ox, oy, oz, dx, dy, dz, box, maxT = 1) {
  const invx = 1 / (dx || 0.000001);
  const invy = 1 / (dy || 0.000001);
  const invz = 1 / (dz || 0.000001);
  let tmin = 0;
  let tmax = maxT;
  const axes = [
    [ox, invx, box.minX, box.maxX],
    [oy, invy, box.base ?? 0, box.height],
    [oz, invz, box.minZ, box.maxZ],
  ];
  for (const [o, inv, lo, hi] of axes) {
    let t1 = (lo - o) * inv;
    let t2 = (hi - o) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return tmin < maxT;
}

function hasLineOfSight(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  for (const c of worldColliders) {
    if (segmentBox(from.x, from.y, from.z, dx, dy, dz, c, 0.985)) return false;
  }
  return true;
}

function eyePos(entity) {
  if (entity.isPlayer) return new THREE.Vector3(entity.pos.x, entity.pos.y + entity.eye - entity.crouch * 0.42, entity.pos.z);
  return new THREE.Vector3(entity.group.position.x, entity.group.position.y + 1.55, entity.group.position.z);
}

function bodyPos(entity) {
  if (entity.isPlayer) return new THREE.Vector3(entity.pos.x, entity.pos.y + 1.2, entity.pos.z);
  return new THREE.Vector3(entity.group.position.x, entity.group.position.y + 1.25, entity.group.position.z);
}

/* -------------------------------------------------------------------------
   Bots
   ------------------------------------------------------------------------- */
const ENEMY_NAMES = ["RAVEN", "VIPER", "KRAKEN", "DAGGER", "WRAITH", "JACKAL", "ONYX", "TALON"];
const ALLY_NAMES = ["VOSS", "KILO-2", "RAZOR", "ECHO", "SABER", "GHOST-6"];
const ENEMY_SPAWNS = [
  [2.2, 5.5], [-7.2, 4.0], [8.6, -1.0], [-15.5, 10.5], [18.0, -5.0], [-20.0, -9.0],
  [13.0, 18.0], [-1.8, -18.5], [24.0, 6.0], [-25.0, 20.0], [8.0, 26.0], [-11.5, -15.5],
];
const ALLY_SPAWNS = [[-8.4, 25.8], [8.2, 24.9], [-7.2, 21.2]];
const spawnTints = ["#ff7468", "#ff7468", "#ff7468"];

class Bot {
  constructor(team, name, index) {
    this.team = team;
    this.name = name;
    this.index = index;
    this.group = createSoldier({ team, name, label: true });
    this.group.visible = false;
    this.health = 100;
    this.maxHealth = 100;
    this.alive = true;
    this.deadTime = 0;
    this.respawnTimer = 0;
    this.fireCooldown = rand(0.8, 2.2);
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.walkPhase = rand(0, TAU);
    this.target = null;
    this.targetCheck = 0;
    this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    this.strafeTimer = rand(1, 3);
    this.aimYaw = 0;
    this.muzzleTimer = 0;
    this.pos = this.group.position;
    this.hitPart = {};
    this.hitMeshes = [];
    this.group.traverse((o) => {
      if (o.isMesh) {
        if (!o.userData.noHit) {
          o.userData.bot = this;
          o.userData.origin = o.position.clone();
          this.hitMeshes.push(o);
        }
      }
    });
    this.legL = this.group.userData.parts.legL;
    this.legR = this.group.userData.parts.legR;
    this.armL = this.group.userData.parts.armL;
    this.armR = this.group.userData.parts.armR;
    this.torso = this.group.userData.parts.torso;
    this.muzzleFlash = this.group.userData.muzzleFlash;
    scene.add(this.group);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.48, 16),
      new THREE.MeshBasicMaterial({ color: 0x1c1711, transparent: true, opacity: 0.34, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.018;
    shadow.scale.set(1, 0.62, 1);
    shadow.renderOrder = 1;
    this.group.add(shadow);
    this.spawn(true);
  }
  spawn(initial = false) {
    this.alive = true;
    this.health = this.maxHealth;
    this.group.visible = true;
    this.group.rotation.set(0, 0, 0);
    this.group.scale.setScalar(1);
    this.deadTime = 0;
    this.respawnTimer = 0;
    this.fireCooldown = rand(1.0, 2.5);
    this.burstLeft = 0;
    this.target = null;
    this.muzzleTimer = 0;
    const list = this.team === "enemy" ? ENEMY_SPAWNS : ALLY_SPAWNS;
    let best = null;
    let bestDist = -1;
    for (let i = 0; i < 12; i++) {
      const p = list[randInt(0, list.length - 1)];
      let d = Math.hypot(p[0] - player.pos.x, p[1] - player.pos.z);
      if (this.team === "enemy" && d < 13) d = 4;
      if (this.team === "ally" && d < 3) d = 4;
      if (d > bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (initial && this.team === "ally") {
      const p = ALLY_SPAWNS[this.index % ALLY_SPAWNS.length];
      best = p;
    }
    this.group.position.set(best[0] + rand(-0.5, 0.5), 0, best[1] + rand(-0.5, 0.5));
    resolveMovement(this.group.position, 0.36);
    this.group.rotation.y = Math.atan2(player.pos.x - this.group.position.x, player.pos.z - this.group.position.z);
    if (initial && this.team === "enemy") {
      const starters = [[2.0, 15.4], [-5.6, 11.0], [9.4, 7.6], [-11.4, 17.4]];
      const p = starters[this.index % starters.length];
      this.group.position.set(p[0], 0, p[1]);
    }
    this.group.visible = game.active || game.mode !== "menu";
  }
  setActive(v) {
    this.group.visible = v;
  }
  chooseTarget() {
    if (this.team === "enemy") {
      const options = [];
      if (player.alive) options.push(player);
      for (const a of game.allies) if (a.team === "ally" && a.alive) options.push(a);
      let best = null;
      let bestD = Infinity;
      for (const o of options) {
        const p = o.isPlayer ? o.pos : o.group.position;
        const d = this.group.position.distanceToSquared(p);
        if (d < bestD) {
          bestD = d;
          best = o;
        }
      }
      this.target = best;
    } else {
      let best = null;
      let bestD = Infinity;
      for (const b of game.bots) {
        if (b.team !== "enemy" || !b.alive) continue;
        const d = this.group.position.distanceToSquared(b.group.position);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      this.target = best;
    }
  }
  shoot(target) {
    if (!target) return;
    const tp = bodyPos(target);
    const start = new THREE.Vector3(0.14, 1.44, 1.12);
    this.group.localToWorld(start);
    const miss = new THREE.Vector3(rand(-0.8, 0.8), rand(-0.5, 0.8), rand(-0.8, 0.8));
    const end = tp.clone().add(miss);
    spawnTracer(start, end, this.team === "enemy" ? 0xffa06a : 0x9edcff);
    if (this.muzzleFlash) {
      this.muzzleFlash.visible = true;
      this.muzzleFlash.material.rotation = rand(0, TAU);
      this.muzzleTimer = 0.055;
    }
    const dist = this.group.position.distanceTo(tp);
    const pan = clamp((this.group.position.x - camera.position.x) / 20, -1, 1);
    audio.gun("rifle", true, pan);
    const chance = clamp(0.66 - dist * 0.015, 0.16, 0.58);
    if (Math.random() < chance) {
      if (target.isPlayer) {
        damagePlayer(randInt(6, 11), this);
      } else {
        target.takeDamage(randInt(7, 12), this);
      }
    }
  }
  takeDamage(amount, source) {
    if (!this.alive) return;
    this.health -= amount;
    if (this.health <= 0) this.die(source);
  }
  die(killer) {
    if (!this.alive) return;
    this.alive = false;
    this.deadTime = 0;
    this.respawnTimer = 4.4;
    this.target = null;
    if (this.muzzleFlash) this.muzzleFlash.visible = false;
    this.group.rotation.z = rand(-1.35, -0.9) * (Math.random() > 0.5 ? 1 : -1);
    onBotKilled(this, killer);
  }
  update(dt) {
    if (!this.alive) {
      this.deadTime += dt;
      if (this.group.visible) {
        const fall = Math.min(1, this.deadTime * 2.8);
        this.group.position.y = -0.1 * fall;
        this.group.scale.y = 1 - fall * 0.075;
      }
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.spawn();
      return;
    }
    this.muzzleTimer -= dt;
    if (this.muzzleTimer <= 0 && this.muzzleFlash) this.muzzleFlash.visible = false;
    this.targetCheck -= dt;
    if (this.targetCheck <= 0) {
      this.chooseTarget();
      this.targetCheck = rand(0.3, 0.6);
    }
    let target = this.target;
    if (!target || (target.isPlayer ? !target.alive : !target.alive)) {
      this.chooseTarget();
      target = this.target;
    }
    if (!target) return;
    const tp = target.isPlayer ? target.pos : target.group.position;
    const myPos = this.group.position;
    const dx = tp.x - myPos.x;
    const dz = tp.z - myPos.z;
    const dist = Math.hypot(dx, dz);
    const desiredYaw = Math.atan2(dx, dz);
    let diff = desiredYaw - this.aimYaw;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    this.aimYaw += diff * Math.min(1, dt * 8.5);
    this.group.rotation.y = this.aimYaw;
    const from = eyePos(this);
    const to = eyePos(target);
    const los = hasLineOfSight(from, to);
    // Combat movement: hold mid range, strafe and close distance if needed
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = rand(1.2, 3.2);
      this.strafeDir *= -1;
    }
    let mx = 0;
    let mz = 0;
    const ideal = this.team === "enemy" ? 9 : 11;
    if (!los || dist > 19) {
      mx = dx / (dist || 1);
      mz = dz / (dist || 1);
    } else if (dist > ideal + 3) {
      mx = (dx / (dist || 1)) * 0.55;
      mz = (dz / (dist || 1)) * 0.55;
    } else if (dist < ideal - 3) {
      mx = -(dx / (dist || 1)) * 0.5;
      mz = -(dz / (dist || 1)) * 0.5;
    }
    const sx = -dz / (dist || 1);
    const sz = dx / (dist || 1);
    mx += sx * this.strafeDir * 0.5;
    mz += sz * this.strafeDir * 0.5;
    const len = Math.hypot(mx, mz) || 1;
    const speed = this.team === "enemy" ? 2.5 : 2.35;
    const nx = myPos.x + (mx / len) * speed * dt;
    const nz = myPos.z + (mz / len) * speed * dt;
    const oldX = myPos.x;
    const oldZ = myPos.z;
    myPos.x = nx;
    myPos.z = nz;
    resolveMovement(myPos, 0.37);
    const moved = Math.hypot(myPos.x - oldX, myPos.z - oldZ);
    if (moved < speed * dt * 0.3) {
      // slide along obstacles
      myPos.x = oldX + (mz / len) * speed * dt;
      myPos.z = oldZ - (mx / len) * speed * dt;
      resolveMovement(myPos, 0.37);
    }
    // separation from other bots
    for (const other of game.bots) {
      if (other === this || !other.alive) continue;
      const ox = myPos.x - other.group.position.x;
      const oz = myPos.z - other.group.position.z;
      const d2 = ox * ox + oz * oz;
      if (d2 < 0.8 && d2 > 0.001) {
        const d = Math.sqrt(d2);
        myPos.x += (ox / d) * (0.9 - d) * 0.7;
        myPos.z += (oz / d) * (0.9 - d) * 0.7;
      }
    }
    // animation
    this.walkPhase += dt * (4.2 + moved * 8);
    const swing = Math.sin(this.walkPhase) * (moved > 0.002 ? 0.52 : 0.04);
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.torso.position.y = 1.41 + Math.sin(this.walkPhase * 2) * 0.012;
    this.armL.rotation.x = -1.03 + Math.sin(this.walkPhase) * 0.04;
    this.armR.rotation.x = -0.8 - Math.sin(this.walkPhase) * 0.04;
    // shooting
    this.fireCooldown -= dt;
    if (los && dist < 34 && this.fireCooldown <= 0) {
      this.burstLeft = this.team === "enemy" ? randInt(2, 4) : randInt(2, 3);
      this.burstTimer = 0;
      this.fireCooldown = rand(1.35, 2.65);
    }
    this.burstTimer -= dt;
    if (this.burstLeft > 0 && this.burstTimer <= 0 && los && dist < 36) {
      this.shoot(target);
      this.burstLeft -= 1;
      this.burstTimer = this.team === "enemy" ? 0.115 : 0.13;
    }
  }
}

function makeBot(team, name, index) {
  return new Bot(team, name, index);
}

/* -------------------------------------------------------------------------
   First-person rig + lobby operators
   ------------------------------------------------------------------------- */
const weaponRig = new THREE.Group();
camera.add(weaponRig);
const gunModels = {
  rifle: buildFirstPersonWeapon("rifle"),
  smg: buildFirstPersonWeapon("smg"),
};
gunModels.rifle.position.copy(gunModels.rifle.userData.basePos);
gunModels.smg.position.copy(gunModels.smg.userData.basePos);
gunModels.rifle.scale.setScalar(0.7);
gunModels.smg.scale.setScalar(0.72);
weaponRig.add(gunModels.rifle, gunModels.smg);
const weaponFill = new THREE.PointLight(0xffdfbe, 3.2, 4.2, 2);
weaponFill.position.set(0.35, 0.15, 0.35);
camera.add(weaponFill);
gunModels.smg.visible = false;
weaponRig.visible = false;
const gunLight = new THREE.PointLight(0xffaa5a, 0, 5, 2);
gunLight.position.set(0.18, -0.1, -1.15);
camera.add(gunLight);

const menuGroup = new THREE.Group();
scene.add(menuGroup);
const menuHero = createSoldier({ team: "hero", name: "HAVOC", hero: true, label: false });
menuHero.position.set(2.7, 0, 23.1);
menuHero.rotation.y = 0.12;
menuGroup.add(menuHero);
const menuHeroShadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), new THREE.MeshBasicMaterial({ color: 0x120f0b, transparent: true, opacity: 0.45, depthWrite: false }));
menuHeroShadow.rotation.x = -Math.PI / 2;
menuHeroShadow.position.set(2.7, 0.03, 23.1);
menuHeroShadow.scale.set(1, 0.62, 1);
menuGroup.add(menuHeroShadow);
const menuAlly = createSoldier({ team: "ally", name: "VOSS", label: true });
menuAlly.position.set(5.05, 0, 24.5);
menuAlly.rotation.y = -0.16;
menuAlly.scale.setScalar(0.96);
menuGroup.add(menuAlly);
const menuAllyShadow = new THREE.Mesh(new THREE.CircleGeometry(0.52, 18), new THREE.MeshBasicMaterial({ color: 0x120f0b, transparent: true, opacity: 0.4, depthWrite: false }));
menuAllyShadow.rotation.x = -Math.PI / 2;
menuAllyShadow.position.set(5.05, 0.03, 24.5);
menuAllyShadow.scale.set(1, 0.62, 1);
menuGroup.add(menuAllyShadow);
// briefing crate foreground
const menuCrate = new THREE.Group();
boxPart(2.2, 1.1, 1.1, 0, 0.55, 0, MAT.wood, menuCrate);
boxPart(2.2, 0.06, 1.15, 0, 1.05, 0, MAT.darkMetal, menuCrate);
boxPart(0.1, 0.5, 1.13, -0.72, 0.8, 0, MAT.darkMetal, menuCrate);
boxPart(0.1, 0.5, 1.13, 0.72, 0.8, 0, MAT.darkMetal, menuCrate);
menuCrate.position.set(1.4, 0, 22.4);
menuCrate.rotation.y = 0.15;
menuGroup.add(menuCrate);
const rimLight = new THREE.SpotLight(0xff9e58, 120, 24, 0.55, 0.65, 1.1);
rimLight.position.set(7.2, 6, 28.5);
rimLight.target.position.set(2.5, 1.2, 23.2);
menuGroup.add(rimLight, rimLight.target);
const rimLight2 = new THREE.SpotLight(0x82c7e9, 45, 16, 0.75, 0.55, 1.5);
rimLight2.position.set(-3, 4, 26);
rimLight2.target.position.set(2, 1.2, 23);
menuGroup.add(rimLight2, rimLight2.target);
const menuSmoke = new THREE.Mesh(
  new THREE.PlaneGeometry(18, 9),
  new THREE.MeshBasicMaterial({ color: 0xd7ad7b, transparent: true, opacity: 0.035, depthWrite: false, blending: THREE.AdditiveBlending })
);
menuSmoke.position.set(1, 1.8, 20);
menuGroup.add(menuSmoke);

/* -------------------------------------------------------------------------
   Instantiate combatants
   ------------------------------------------------------------------------- */
for (let i = 0; i < 4; i++) {
  game.bots.push(new Bot("enemy", ENEMY_NAMES[i], i));
}
for (let i = 0; i < 3; i++) {
  const b = new Bot("ally", ALLY_NAMES[i], i);
  game.allies.push(b);
  game.bots.push(b);
}

/* -------------------------------------------------------------------------
   HUD setup / helpers
   ------------------------------------------------------------------------- */
for (let i = 0; i < 15; i++) {
  const pip = document.createElement("i");
  ui.ammoPips.appendChild(pip);
}
const compassMarks = [];
for (let deg = 0; deg < 360; deg += 15) {
  const span = document.createElement("span");
  const dirs = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  if (dirs[deg]) {
    span.textContent = dirs[deg];
    span.className = "cardinal";
  } else {
    span.textContent = String(deg).padStart(3, "0");
  }
  ui.compassTape.appendChild(span);
  compassMarks.push({ el: span, deg });
}

function setWeaponUI() {
  const w = WEAPONS[currentWeapon];
  ui.weaponName.textContent = w.name;
  ui.fireMode.textContent = w.mode;
  ui.swapName.textContent = WEAPONS[currentWeapon === "rifle" ? "smg" : "rifle"].short;
  updateAmmoUI();
}

function updateAmmoUI() {
  const w = WEAPONS[currentWeapon];
  const a = ammo[currentWeapon];
  ui.ammoNow.textContent = String(a.mag).padStart(2, "0");
  ui.ammoReserve.textContent = String(a.reserve).padStart(3, "0");
  const pips = ui.ammoPips.children;
  const filled = Math.ceil((a.mag / w.mag) * pips.length);
  for (let i = 0; i < pips.length; i++) pips[i].classList.toggle("spent", i >= filled);
  ui.ammoNow.style.color = a.mag <= Math.ceil(w.mag * 0.2) ? "#ff7468" : "#fff";
}

function updateHealthUI() {
  ui.healthFill.style.width = `${clamp(player.health, 0, 100)}%`;
  ui.healthNum.textContent = String(Math.ceil(player.health));
  ui.healthTrack.classList.toggle("low", player.health < 38);
  ui.stance.textContent = player.crouch > 0.3 ? "CROUCHED" : "STANDING";
}

function updateScoreUI() {
  ui.friendlyScore.textContent = String(game.friendlyScore).padStart(2, "0");
  ui.enemyScore.textContent = String(game.enemyScore).padStart(2, "0");
  const m = Math.max(0, Math.ceil(game.timeLeft));
  ui.timer.textContent = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  ui.scoreLimit.textContent = `FIRST TO ${game.scoreLimit}`;
}

function announce(text, sub = "") {
  ui.announce.innerHTML = "";
  const main = document.createElement("div");
  main.textContent = text;
  ui.announce.appendChild(main);
  if (sub) {
    const s = document.createElement("small");
    s.style.cssText = "display:block;font-family:Rajdhani,sans-serif;font-size:10px;letter-spacing:.3em;color:#ffb279;margin-top:2px";
    s.textContent = sub;
    ui.announce.appendChild(s);
  }
  ui.announce.classList.remove("show");
  void ui.announce.offsetWidth;
  ui.announce.classList.add("show");
}

function streakToast(text) {
  ui.streakToast.textContent = text;
  ui.streakToast.classList.add("show");
  clearTimeout(streakToast._t);
  streakToast._t = setTimeout(() => ui.streakToast.classList.remove("show"), 2200);
}

function addKillFeed(killer, victim, weapon = "M4A1", me = false, headshot = false) {
  const line = document.createElement("div");
  line.className = "kill-line" + (me ? " me" : "");
  const k = document.createElement("b");
  k.className = "friendly";
  k.textContent = killer;
  const icon = document.createElement("span");
  icon.className = "weapon-ico";
  icon.textContent = headshot ? "◉" : "⌁";
  const v = document.createElement("b");
  v.className = "enemy";
  v.textContent = victim;
  line.append(k, icon, v);
  ui.killfeed.appendChild(line);
  while (ui.killfeed.children.length > 5) ui.killfeed.firstChild.remove();
  setTimeout(() => line.remove(), 5200);
}

function addSystemFeed(text) {
  const line = document.createElement("div");
  line.className = "kill-line";
  const b = document.createElement("b");
  b.style.color = "#ffb279";
  b.textContent = text;
  line.appendChild(b);
  ui.killfeed.appendChild(line);
  while (ui.killfeed.children.length > 5) ui.killfeed.firstChild.remove();
  setTimeout(() => line.remove(), 8000);
}

function showHitmarker(kill = false) {
  ui.hitmarker.classList.remove("show", "kill");
  void ui.hitmarker.offsetWidth;
  if (kill) ui.hitmarker.classList.add("kill");
  ui.hitmarker.classList.add("show");
}

function showDamageNumber(point, amount, head = false, kill = false) {
  const p = point.clone().project(camera);
  if (p.z < -1 || p.z > 1) return;
  const el = document.createElement("div");
  el.className = "dmg-num" + (head ? " head" : "") + (kill ? " kill" : "");
  el.textContent = Math.round(amount) + (head ? "!" : "");
  el.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
  ui.damageNumbers.appendChild(el);
  setTimeout(() => el.remove(), 760);
}

function updateStreakUI() {
  const uavLabel = game.uavReady ? "READY" : `${Math.min(game.killstreakCount, 3)}/3 KILLS`;
  const airLabel = game.airReady ? "READY" : `${Math.min(game.killstreakCount, 6)}/6 KILLS`;
  ui.uavCount.textContent = uavLabel;
  ui.airCount.textContent = airLabel;
  ui.uavBtn.classList.toggle("ready", game.uavReady);
  ui.airBtn.classList.toggle("ready", game.airReady);
  ui.uavBtn.classList.toggle("locked", !game.uavReady);
  ui.airBtn.classList.toggle("locked", !game.airReady);
  ui.uavBtn.querySelector(".streak-fill").style.width = `${clamp((game.killstreakCount / 3) * 100, 0, 100)}%`;
  ui.airBtn.querySelector(".streak-fill").style.width = `${clamp((game.killstreakCount / 6) * 100, 0, 100)}%`;
}

/* -------------------------------------------------------------------------
   Score / kill events
   ------------------------------------------------------------------------- */
function onBotKilled(bot, killer) {
  if (!game.active) return;
  const killedByPlayer = killer === player;
  const killedByAlly = killer && killer.team === "ally";
  const victimAlly = bot.team === "ally";
  if (victimAlly) {
    game.enemyScore += 1;
    addKillFeed(killer ? killer.name : "LEGION", bot.name, "AK-47", false);
  } else {
    game.friendlyScore += 1;
    addKillFeed(killedByPlayer ? "HAVOC" : killer ? killer.name : "COALITION", bot.name, killedByPlayer ? WEAPONS[currentWeapon].short : "M4A1", killedByPlayer, killedByPlayer && Math.random() < 0.25);
    if (killedByPlayer) {
      game.kills += 1;
      game.score += 100;
      game.killstreakCount += 1;
      if (game.killstreakCount === 3) {
        game.uavReady = true;
        streakToast("UAV RECON READY • TAP TO DEPLOY");
        audio.streak();
      }
      if (game.killstreakCount === 6) {
        game.airReady = true;
        streakToast("AIRSTRIKE READY • TAP TO DEPLOY");
        audio.streak();
      }
      updateStreakUI();
    }
  }
  if (killedByPlayer) {
    showHitmarker(true);
    audio.kill();
  }
  updateScoreUI();
  if (game.friendlyScore >= game.scoreLimit || game.enemyScore >= game.scoreLimit) {
    setTimeout(() => endMatch(), 900);
  }
}

function checkMatchEnd() {
  if (game.timeLeft <= 0) {
    endMatch();
  }
}

function damagePlayer(amount, source) {
  if (!player.alive || game.mode !== "playing") return;
  let dmg = amount;
  if (player.armor > 0) {
    const absorbed = Math.min(player.armor, dmg * 0.6);
    player.armor -= absorbed;
    dmg -= absorbed;
  }
  player.health -= dmg;
  game.lastDamageTime = game.elapsed;
  game.shake = Math.min(0.35, game.shake + 0.13);
  ui.damageFlash.style.opacity = String(clamp(0.32 + (100 - player.health) / 160, 0.32, 0.9));
  ui.radialDamage.style.opacity = "0.8";
  setTimeout(() => {
    ui.radialDamage.style.opacity = "0";
  }, 140);
  if (source) {
    const sp = source.isPlayer ? source.pos : source.group.position;
    const dx = sp.x - player.pos.x;
    const dz = sp.z - player.pos.z;
    const fx = -Math.sin(player.yaw);
    const fz = -Math.cos(player.yaw);
    const rx = Math.cos(player.yaw);
    const rz = -Math.sin(player.yaw);
    const localX = dx * rx + dz * rz;
    const localF = dx * fx + dz * fz;
    const ang = Math.atan2(localX, localF);
    ui.hitDirection.style.opacity = "1";
    ui.hitDirection.style.transform = `translate(-50%,-50%) rotate(${ang}rad)`;
    clearTimeout(damagePlayer._dirTimer);
    damagePlayer._dirTimer = setTimeout(() => {
      ui.hitDirection.style.opacity = "0";
    }, 700);
  }
  audio.hurt();
  updateHealthUI();
  if (player.health <= 0) {
    playerDie(source);
  } else {
    ui.healthNum.style.color = player.health < 35 ? "#ff7468" : "";
  }
}

function playerDie(source) {
  if (!player.alive) return;
  player.alive = false;
  player.health = 0;
  player.deathTimer = 3;
  game.deaths += 1;
  game.enemyScore += 1;
  updateScoreUI();
  ui.damageFlash.style.opacity = "0.85";
  ui.healthFill.style.width = "0%";
  ui.healthNum.textContent = "0";
  ui.respawn.classList.remove("hidden");
  ui.respawnTime.textContent = "3";
  addKillFeed(source ? source.name : "LEGION", "HAVOC", "AK-47");
  ui.respawn.style.animation = "none";
  void ui.respawn.offsetWidth;
  ui.respawn.style.animation = "";
  input.fire = false;
  input.ads = false;
  ui.fireBtn.classList.remove("down");
  ui.adsBtn.classList.remove("down");
  setTimeout(() => {
    ui.damageFlash.style.opacity = "0";
  }, 500);
  if (game.enemyScore >= game.scoreLimit) setTimeout(() => endMatch(), 900);
}

function respawnPlayer() {
  player.pos.set(rand(-2.4, 2.4), 0, rand(27.5, 30));
  player.health = 100;
  player.armor = 25;
  player.alive = true;
  player.yaw = 0;
  player.pitch = 0;
  player.crouch = 0;
  player.jumpVel = 0;
  player.onGround = true;
  player.velocity.set(0, 0, 0);
  game.lastDamageTime = game.elapsed;
  ui.respawn.classList.add("hidden");
  ui.healthNum.style.color = "";
  updateHealthUI();
  announce("REDEPLOYED", "STAY ON TARGET");
  audio.ui();
}

/* -------------------------------------------------------------------------
   Shooting
   ------------------------------------------------------------------------- */
const raycaster = new THREE.Raycaster();
const tempDir = new THREE.Vector3();
const tempRight = new THREE.Vector3();
const tempUp = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);

function muzzleWorld() {
  const gun = gunModels[currentWeapon];
  const p = new THREE.Vector3();
  gun.userData.muzzlePoint.getWorldPosition(p);
  return p;
}

function triggerMuzzleFlash() {
  const gun = gunModels[currentWeapon];
  gun.userData.flash.visible = true;
  gun.userData.flash2.visible = true;
  gun.userData.flash.material.rotation = rand(0, TAU);
  gun.userData.flash.scale.setScalar(rand(0.75, 1.2));
  gun.userData.flash2.rotation.z = rand(0, TAU);
  gunLight.intensity = 18;
  flashLight.position.copy(muzzleWorld());
  flashLight.intensity = 22;
  setTimeout(() => {
    gun.userData.flash.visible = false;
    gun.userData.flash2.visible = false;
    gunLight.intensity = 0;
    flashLight.intensity = 0;
  }, 48);
}

function getShotTargets() {
  const targets = worldMeshes.slice();
  for (const bot of game.bots) {
    if (bot.team === "enemy" && bot.alive) targets.push(...bot.hitMeshes);
  }
  return targets;
}

function tryFire(now) {
  if (game.mode !== "playing" || !player.alive || game.reloading || game.switchTime > 0) return 0;
  const w = WEAPONS[currentWeapon];
  const a = ammo[currentWeapon];
  if (now - game.lastShot < 60 / w.rpm * 1000) return 0;
  if (a.mag <= 0) {
    audio.empty();
    startReload();
    return 0;
  }
  game.lastShot = now;
  a.mag -= 1;
  game.shotsFired += 1;
  updateAmmoUI();
  triggerMuzzleFlash();
  audio.gun(w.sound, false);
  game.recoilPitch = Math.min(0.14, (game.recoilPitch || 0) + w.recoil * rand(0.72, 1.15) * (input.ads ? 0.72 : 1));
  game.recoilYaw = (game.recoilYaw || 0) + rand(-0.0035, 0.0035) * (input.ads ? 0.55 : 1);
  game.gunKick = Math.min(0.1, (game.gunKick || 0) + 0.055);
  ui.crosshair.classList.add("firing");
  clearTimeout(tryFire._firingTimer);
  tryFire._firingTimer = setTimeout(() => ui.crosshair.classList.remove("firing"), 120);
  // Camera-derived shot direction
  camera.getWorldDirection(tempDir);
  tempRight.crossVectors(tempDir, worldUp).normalize();
  tempUp.crossVectors(tempRight, tempDir).normalize();
  const spread = input.ads ? w.spreadAds : w.spreadHip;
  tempDir.addScaledVector(tempRight, rand(-spread, spread) * 0.8);
  tempDir.addScaledVector(tempUp, rand(-spread, spread) * 0.8);
  tempDir.normalize();
  raycaster.set(camera.getWorldPosition(new THREE.Vector3()), tempDir);
  raycaster.far = w.range;
  const hits = raycaster.intersectObjects(getShotTargets(), false);
  const hit = hits.length ? hits[0] : null;
  const muzzle = muzzleWorld();
  let end = camera.position.clone().addScaledVector(tempDir, w.range);
  if (hit) {
    end = hit.point.clone();
    const bot = hit.object.userData.bot;
    if (bot && bot.alive) {
      game.shotsHit += 1;
      const head = hit.object.userData.part === "head" || hit.point.y > bot.group.position.y + 1.78;
      let dmg = w.damage * (head ? w.headshot : 1);
      const dist = hit.distance;
      dmg *= clamp(1 - Math.max(0, dist - 15) / w.range * 0.42, 0.68, 1);
      dmg = Math.round(dmg);
      const wasAlive = bot.health;
      bot.health -= dmg;
      const killed = bot.health <= 0;
      showDamageNumber(hit.point, dmg, head, killed);
      spawnImpact(hit.point, hit.face ? hit.face.normal : worldUp, head ? 0xff3d2e : 0xffb05a);
      if (head) audio.headshot();
      else audio.hit();
      showHitmarker(false);
      if (killed && bot.alive) {
        bot.health = 0;
        bot.die(player);
      }
    } else {
      audio.impact();
      spawnImpact(hit.point, hit.face ? hit.face.normal : worldUp);
      addBulletHole(hit.point, hit.face ? hit.face.normal : worldUp);
    }
  }
  spawnTracer(muzzle, end, 0xffe2ae);
  spawnMuzzleSmoke(muzzle);
  if (game.shake < 0.06) game.shake += 0.008;
  return 1;
}

function startReload() {
  if (game.reloading || game.switchTime > 0) return;
  const w = WEAPONS[currentWeapon];
  const a = ammo[currentWeapon];
  if (a.mag >= w.mag || a.reserve <= 0) return;
  game.reloading = true;
  game.reloadDuration = w.reload;
  game.reloadTime = w.reload;
  game.reloadStep = 0;
  ui.reloadPrompt.classList.remove("visible");
  audio.reload(0);
  setTimeout(() => {
    if (game.reloading) audio.reload(1);
  }, w.reload * 480);
}

function finishReload() {
  const w = WEAPONS[currentWeapon];
  const a = ammo[currentWeapon];
  const need = w.mag - a.mag;
  const take = Math.min(need, a.reserve);
  a.mag += take;
  a.reserve -= take;
  game.reloading = false;
  updateAmmoUI();
  audio.reload(1);
}

function switchWeapon() {
  if (game.mode !== "playing" || game.switchTime > 0 || game.reloading) return;
  const next = currentWeapon === "rifle" ? "smg" : "rifle";
  game.switchTime = 0.42;
  gunModels[currentWeapon].visible = false;
  currentWeapon = next;
  gunModels[currentWeapon].visible = true;
  gunModels[currentWeapon].position.set(0, -0.5, -0.35);
  setWeaponUI();
  audio.reload(1);
  setTimeout(() => {
    ui.reloadPrompt.classList.remove("visible");
  }, 100);
}

function throwGrenade() {
  if (game.mode !== "playing" || !player.alive || game.grenades <= 0 || game.grenadeCooldown > 0) return;
  game.grenades -= 1;
  game.grenadeCooldown = 1.2;
  ui.grenadeCount.textContent = String(game.grenades);
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: 0x343d2c, roughness: 0.7, metalness: 0.4 }));
  const p = camera.position.clone().addScaledVector(dir, 0.5);
  mesh.position.copy(p);
  scene.add(mesh);
  const vel = dir.clone().multiplyScalar(15).add(new THREE.Vector3(0, 4.2, 0));
  game.projectiles = game.projectiles || [];
  game.projectiles.push({ mesh, vel, time: 0, bounces: 0 });
  audio.reload(1);
}

function detonateGrenade(pos) {
  spawnExplosion(pos, 6);
  game.shake = Math.min(0.44, game.shake + 0.32);
  for (const bot of game.bots) {
    if (bot.team !== "enemy" || !bot.alive) continue;
    const d = bot.group.position.distanceTo(pos);
    if (d < 6.2) {
      const dmg = Math.round(140 * (1 - d / 6.2));
      bot.takeDamage(dmg, player);
    }
  }
  const pd = player.pos.distanceTo(pos);
  if (pd < 6.2) damagePlayer(Math.round(45 * (1 - pd / 6.2)), player);
}

function launchUAV() {
  if (!game.uavReady || game.mode !== "playing") return;
  game.uavReady = false;
  game.uavTime = 15;
  updateStreakUI();
  announce("UAV ONLINE", "ENEMY POSITIONS REVEALED");
  streakToast("UAV RECON • 15 SECONDS");
  audio.streak();
}

function launchAirstrike() {
  if (!game.airReady || game.mode !== "playing") return;
  game.airReady = false;
  updateStreakUI();
  announce("AIRSTRIKE INBOUND", "DANGER CLOSE");
  audio.streak();
  const alive = game.bots.filter((b) => b.team === "enemy" && b.alive);
  const bases = alive.length ? alive.map((b) => b.group.position.clone()) : [new THREE.Vector3(0, 0, 2)];
  bases.forEach((base, idx) => {
    setTimeout(() => {
      if (game.mode !== "playing") return;
      const p = base.clone().add(new THREE.Vector3(rand(-2.2, 2.2), 0, rand(-2.2, 2.2)));
      spawnExplosion(p, 7);
      game.shake = Math.min(0.5, game.shake + 0.3);
      for (const bot of game.bots) {
        if (bot.team !== "enemy" || !bot.alive) continue;
        const d = bot.group.position.distanceTo(p);
        if (d < 7.2) bot.takeDamage(Math.round(180 * (1 - d / 7.2)), player);
      }
    }, 300 + idx * 260);
  });
}

/* -------------------------------------------------------------------------
   Game start / end / pause
   ------------------------------------------------------------------------- */
function resetMatchState() {
  game.friendlyScore = 0;
  game.enemyScore = 0;
  game.timeLeft = 300;
  game.kills = 0;
  game.deaths = 0;
  game.score = 0;
  game.killstreakCount = 0;
  game.uavReady = false;
  game.airReady = false;
  game.uavTime = 0;
  game.shotsFired = 0;
  game.shotsHit = 0;
  game.reloading = false;
  game.switchTime = 0;
  game.grenades = 2;
  game.grenadeCooldown = 0;
  game.lastDamageTime = game.elapsed;
  game.recoilPitch = 0;
  game.recoilYaw = 0;
  game.gunKick = 0;
  game.projectiles = [];
  input.fire = false;
  input.ads = false;
  input.forward = 0;
  input.right = 0;
  input.moveX = 0;
  input.moveY = 0;
  ammo = { rifle: { mag: WEAPONS.rifle.mag, reserve: WEAPONS.rifle.reserve }, smg: { mag: WEAPONS.smg.mag, reserve: WEAPONS.smg.reserve } };
  currentWeapon = selectedPrimary;
  gunModels.rifle.visible = currentWeapon === "rifle";
  gunModels.smg.visible = currentWeapon === "smg";
  ui.grenadeCount.textContent = "2";
  ui.damageFlash.style.opacity = "0";
  ui.radialDamage.style.opacity = "0";
  ui.hitDirection.style.opacity = "0";
  ui.killfeed.innerHTML = "";
  ui.damageNumbers.innerHTML = "";
  ui.respawn.classList.add("hidden");
  ui.scope.classList.add("hidden");
  ui.end.classList.add("hidden");
  ui.pause.classList.add("hidden");
  ui.reloadPrompt.classList.remove("visible");
  player.pos.set(0, 0, 28.8);
  player.health = 100;
  player.armor = 25;
  player.alive = true;
  player.yaw = 0;
  player.pitch = 0;
  player.crouch = 0;
  player.jumpVel = 0;
  player.onGround = true;
  player.velocity.set(0, 0, 0);
  setWeaponUI();
  updateHealthUI();
  updateStreakUI();
  updateScoreUI();
}

function startMatch(fromMenu = false) {
  audio.init();
  ui.armory.classList.add("hidden");
  resetMatchState();
  game.mode = "playing";
  game.active = true;
  game.matchStart = game.elapsed;
  ui.menu.style.display = "none";
  ui.hud.classList.remove("hidden");
  ui.boot.classList.add("gone");
  weaponRig.visible = true;
  menuGroup.visible = false;
  for (const bot of game.bots) {
    bot.spawn(true);
    bot.setActive(true);
  }
  camera.fov = 65;
  camera.updateProjectionMatrix();
  ui.hud.style.opacity = "0";
  requestAnimationFrame(() => {
    ui.hud.style.transition = "opacity .28s";
    ui.hud.style.opacity = "1";
  });
  addSystemFeed("MATCH START • FIRST TO 50");
  updateAmmoUI();
  updateHealthUI();
  updateScoreUI();
  setWeaponUI();
  updateStreakUI();
  renderer.render(scene, camera);
  if (!isCoarse && !isSmall()) setTimeout(() => requestPointerLockSafe(), 250);
  if (fromMenu) audio.ui();
}

function requestPointerLockSafe() {
  if (game.mode !== "playing") return;
  try {
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) canvas.requestPointerLock();
  } catch (e) {
    /* ignore */
  }
}

function setPaused(paused) {
  if (paused) {
    if (game.mode !== "playing") return;
    game.mode = "paused";
    ui.pause.classList.remove("hidden");
    ui.pauseKills.textContent = String(game.kills);
    ui.pauseAccuracy.textContent = `${game.shotsFired ? Math.round((game.shotsHit / game.shotsFired) * 100) : 0}%`;
    ui.pauseScore.textContent = String(game.score);
    input.fire = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  } else {
    if (game.mode !== "paused") return;
    game.mode = "playing";
    ui.pause.classList.add("hidden");
    if (!isCoarse && !isSmall()) setTimeout(() => requestPointerLockSafe(), 120);
  }
}

function endMatch() {
  if (game.mode === "ended") return;
  game.mode = "ended";
  game.active = false;
  input.fire = false;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  const win = game.friendlyScore >= game.enemyScore;
  ui.endTitle.textContent = win ? "VICTORY" : "DEFEAT";
  ui.endTitle.classList.toggle("defeat", !win);
  ui.endKicker.textContent = win ? "MISSION ACCOMPLISHED" : "MATCH COMPLETE";
  ui.endFriendly.textContent = String(game.friendlyScore);
  ui.endEnemy.textContent = String(game.enemyScore);
  ui.endKills.textContent = String(game.kills);
  ui.endDeaths.textContent = String(game.deaths);
  ui.endKD.textContent = (game.kills / Math.max(1, game.deaths)).toFixed(1);
  ui.endScore.textContent = String(game.score);
  ui.endXP.textContent = `+ ${1200 + game.kills * 45 + game.score}`;
  ui.end.classList.remove("hidden");
  ui.hud.classList.add("hidden");
  weaponRig.visible = false;
  for (const bot of game.bots) bot.setActive(false);
  addKillFeed("COALITION", "LEGION", "M4A1");
}

function updateArmoryUI() {
  for (const card of ui.armoryCards) {
    card.classList.toggle("selected", card.dataset.weapon === selectedPrimary);
  }
}

function openArmory() {
  if (game.mode !== "menu") return;
  audio.init();
  audio.ui();
  updateArmoryUI();
  ui.armory.classList.remove("hidden");
}

function closeArmory() {
  if (ui.armory.classList.contains("hidden")) return;
  ui.armory.classList.add("hidden");
  audio.ui();
}

function choosePrimary(kind) {
  if (!WEAPONS[kind] || selectedPrimary === kind) return;
  selectedPrimary = kind;
  currentWeapon = kind;
  gunModels.rifle.visible = kind === "rifle";
  gunModels.smg.visible = kind === "smg";
  updateArmoryUI();
  setWeaponUI();
  const label = document.querySelector(".loadout-label b");
  const sub = document.querySelector(".loadout-label span");
  if (label) label.textContent = kind === "rifle" ? "M4A1 “SPECTRE”" : "RAPTOR 9";
  if (sub) sub.textContent = kind === "rifle" ? "ASSAULT RIFLE · CUSTOM" : "SUBMACHINE GUN · CUSTOM";
  audio.ui();
}

let menuToastTimer = 0;
function showMenuToast(text) {
  if (!ui.menuToast) return;
  ui.menuToast.textContent = text;
  ui.menuToast.classList.add("show");
  clearTimeout(menuToastTimer);
  menuToastTimer = setTimeout(() => ui.menuToast.classList.remove("show"), 2600);
  audio.ui();
}

function backToMenu() {
  game.mode = "menu";
  game.active = false;
  ui.end.classList.add("hidden");
  ui.pause.classList.add("hidden");
  ui.armory.classList.add("hidden");
  ui.hud.classList.add("hidden");
  ui.menu.style.display = "";
  weaponRig.visible = false;
  menuGroup.visible = true;
  for (const bot of game.bots) bot.setActive(false);
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  audio.ui();
}

/* -------------------------------------------------------------------------
   Input: keyboard, pointer lock, touch joystick and buttons
   ------------------------------------------------------------------------- */
window.addEventListener("keydown", (e) => {
  if (e.repeat) {
    if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) e.preventDefault();
    return;
  }
  if (!ui.armory.classList.contains("hidden") && e.code === "Escape") {
    closeArmory();
    return;
  }
  if (game.mode === "menu" && e.code === "Enter") {
    startMatch(true);
    return;
  }
  if (game.mode === "paused") {
    if (e.code === "Escape") setPaused(false);
    return;
  }
  if (game.mode === "ended") return;
  if (game.mode !== "playing") return;
  switch (e.code) {
    case "KeyW":
    case "ArrowUp":
      input.forward = 1;
      break;
    case "KeyS":
    case "ArrowDown":
      input.forward = -1;
      break;
    case "KeyA":
    case "ArrowLeft":
      input.right = -1;
      break;
    case "KeyD":
    case "ArrowRight":
      input.right = 1;
      break;
    case "ShiftLeft":
    case "ShiftRight":
      input.sprint = true;
      break;
    case "Space":
      e.preventDefault();
      doJump();
      break;
    case "KeyC":
      toggleCrouch();
      break;
    case "KeyR":
      startReload();
      break;
    case "KeyQ":
      switchWeapon();
      break;
    case "Digit1":
      if (currentWeapon !== "rifle") switchWeapon();
      break;
    case "Digit2":
      if (currentWeapon !== "smg") switchWeapon();
      break;
    case "KeyG":
      throwGrenade();
      break;
    case "KeyF":
      launchUAV();
      break;
    case "KeyV":
      launchAirstrike();
      break;
    case "Escape":
      if (document.pointerLockElement !== canvas) setPaused(true);
      break;
    default:
      break;
  }
});
window.addEventListener("keyup", (e) => {
  switch (e.code) {
    case "KeyW":
    case "ArrowUp":
      if (input.forward > 0) input.forward = 0;
      break;
    case "KeyS":
    case "ArrowDown":
      if (input.forward < 0) input.forward = 0;
      break;
    case "KeyA":
    case "ArrowLeft":
      if (input.right < 0) input.right = 0;
      break;
    case "KeyD":
    case "ArrowRight":
      if (input.right > 0) input.right = 0;
      break;
    case "ShiftLeft":
    case "ShiftRight":
      input.sprint = false;
      break;
    default:
      break;
  }
});

document.addEventListener("mousemove", (e) => {
  if (game.mode !== "playing" || !player.alive) return;
  if (document.pointerLockElement !== canvas) return;
  const sens = input.ads ? 0.0014 : 0.0021;
  player.yaw -= e.movementX * sens;
  player.pitch -= e.movementY * sens;
  player.pitch = clamp(player.pitch, -1.35, 1.35);
  if (Math.abs(e.movementX) > 1) game.lookSwayX = clamp((game.lookSwayX || 0) + e.movementX * 0.00015, -0.025, 0.025);
  if (Math.abs(e.movementY) > 1) game.lookSwayY = clamp((game.lookSwayY || 0) + e.movementY * 0.00012, -0.02, 0.02);
});

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === canvas) {
    game.pointerLocked = true;
    game.wasPointerLocked = true;
  } else {
    game.pointerLocked = false;
    // Losing the mouse (usually Esc) should drop the player straight into the pause menu.
    if (game.wasPointerLocked && game.mode === "playing") {
      game.wasPointerLocked = false;
      setPaused(true);
    }
  }
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("mousedown", (e) => {
  if (game.mode !== "playing") return;
  if (document.pointerLockElement !== canvas && !isCoarse) {
    requestPointerLockSafe();
    return;
  }
  if (e.button === 0) {
    input.fire = true;
    audio.init();
  } else if (e.button === 2) {
    setADS(true);
  }
});
document.addEventListener("mouseup", (e) => {
  if (e.button === 0) input.fire = false;
  if (e.button === 2) setADS(false);
});
canvas.addEventListener("touchstart", (e) => {
  if (game.mode !== "playing") return;
  if (e.touches.length === 1 && e.target === canvas) {
    game.touchLook = { x: e.touches[0].clientX, y: e.touches[0].clientY, id: e.touches[0].identifier };
  }
}, { passive: true });
canvas.addEventListener("touchmove", (e) => {
  if (game.mode !== "playing" || !game.touchLook) return;
  const t = Array.from(e.touches).find((t) => t.identifier === game.touchLook.id);
  if (!t) return;
  const dx = t.clientX - game.touchLook.x;
  const dy = t.clientY - game.touchLook.y;
  const sens = input.ads ? 0.0034 : 0.0046;
  player.yaw -= dx * sens;
  player.pitch = clamp(player.pitch - dy * sens, -1.35, 1.35);
  game.touchLook.x = t.clientX;
  game.touchLook.y = t.clientY;
}, { passive: true });
canvas.addEventListener("touchend", () => {
  game.touchLook = null;
}, { passive: true });

// pointer-based drag fallback for touch-capable laptops that don't get pointer lock
let fallbackLook = null;
canvas.addEventListener("pointerdown", (e) => {
  if (game.mode !== "playing" || e.pointerType !== "touch") return;
  fallbackLook = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
canvas.addEventListener("pointermove", (e) => {
  if (!fallbackLook || e.pointerId !== fallbackLook.id) return;
  const sens = input.ads ? 0.0034 : 0.0046;
  player.yaw -= (e.clientX - fallbackLook.x) * sens;
  player.pitch = clamp(player.pitch - (e.clientY - fallbackLook.y) * sens, -1.35, 1.35);
  fallbackLook.x = e.clientX;
  fallbackLook.y = e.clientY;
});
canvas.addEventListener("pointerup", (e) => {
  if (fallbackLook && e.pointerId === fallbackLook.id) fallbackLook = null;
});

function setADS(value) {
  input.ads = Boolean(value);
  ui.adsBtn.classList.toggle("down", input.ads);
  audio.ui();
}

function doJump() {
  if (game.mode !== "playing" || !player.alive || !player.onGround) return;
  player.jumpVel = 5.2;
  player.onGround = false;
  audio.step();
}

function toggleCrouch() {
  input.crouch = !input.crouch;
  ui.crouchBtn.classList.toggle("down", input.crouch);
  updateHealthUI();
}

// Joystick
let stickActive = false;
let stickId = null;
function updateStick(e) {
  const rect = ui.joystick.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const max = rect.width * 0.34;
  const d = Math.hypot(dx, dy);
  if (d > max) {
    dx = (dx / d) * max;
    dy = (dy / d) * max;
  }
  input.moveX = clamp(dx / max, -1, 1);
  input.moveY = clamp(dy / max, -1, 1);
  ui.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}
ui.joystick.addEventListener("pointerdown", (e) => {
  stickActive = true;
  stickId = e.pointerId;
  ui.joystick.setPointerCapture(e.pointerId);
  ui.joystick.classList.add("active");
  updateStick(e);
  audio.init();
  e.preventDefault();
});
ui.joystick.addEventListener("pointermove", (e) => {
  if (!stickActive || e.pointerId !== stickId) return;
  updateStick(e);
});
const endStick = (e) => {
  if (e.pointerId !== stickId) return;
  stickActive = false;
  stickId = null;
  input.moveX = 0;
  input.moveY = 0;
  ui.joystick.classList.remove("active");
  ui.stickKnob.style.transform = "translate(-50%,-50%)";
};
ui.joystick.addEventListener("pointerup", endStick);
ui.joystick.addEventListener("pointercancel", endStick);

// Action buttons
function bindHold(button, onDown, onUp) {
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.init();
    button.classList.add("down");
    onDown();
  });
  const up = (e) => {
    button.classList.remove("down");
    if (onUp) onUp();
  };
  button.addEventListener("pointerup", up);
  button.addEventListener("pointercancel", up);
  button.addEventListener("pointerleave", (e) => {
    if (e.buttons === 0) up(e);
  });
}
bindHold(ui.fireBtn, () => { input.fire = true; }, () => { input.fire = false; });
ui.adsBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  setADS(!input.ads);
});
ui.reloadBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  startReload();
});
ui.jumpBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  doJump();
});
ui.crouchBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleCrouch();
});
ui.grenadeBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  throwGrenade();
});
ui.swapBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  switchWeapon();
});
ui.uavBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  launchUAV();
});
ui.airBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  launchAirstrike();
});
ui.pauseBtn.addEventListener("click", () => setPaused(true));
ui.resumeBtn.addEventListener("click", () => setPaused(false));
ui.quitBtn.addEventListener("click", () => backToMenu());
ui.play.addEventListener("click", () => startMatch(true));
ui.againBtn.addEventListener("click", () => startMatch(false));
ui.menuBtn.addEventListener("click", () => backToMenu());
ui.loadout.addEventListener("click", () => openArmory());
ui.navPlay.addEventListener("click", () => startMatch(true));
ui.navLoadout.addEventListener("click", () => openArmory());
ui.navOperators.addEventListener("click", () => showMenuToast("BARRACKS BRIEFING · OPERATOR CUSTOMIZATION UNLOCKS SOON"));
ui.navStore.addEventListener("click", () => showMenuToast("SUPPLY DROP · ARMORY STORE OPENING SOON"));
ui.armoryClose.addEventListener("click", () => closeArmory());
ui.armoryDeploy.addEventListener("click", () => {
  closeArmory();
  startMatch(true);
});
ui.armoryCards.forEach((card) => {
  card.addEventListener("click", () => choosePrimary(card.dataset.weapon));
});
ui.armory.addEventListener("click", (e) => {
  if (e.target === ui.armory) closeArmory();
});

window.addEventListener("blur", () => {
  input.fire = false;
  input.forward = 0;
  input.right = 0;
  input.sprint = false;
  input.moveX = 0;
  input.moveY = 0;
});

/* -------------------------------------------------------------------------
   Player, camera, weapons, match loop
   ------------------------------------------------------------------------- */
let footstepTimer = 0;

function updatePlayer(dt) {
  if (!player.alive) {
    player.deathTimer -= dt;
    ui.respawnTime.textContent = String(Math.max(0, Math.ceil(player.deathTimer)));
    if (player.deathTimer <= 0 && game.mode === "playing") respawnPlayer();
    return;
  }
  let f = input.forward - input.moveY;
  let r = input.right + input.moveX;
  const mag = Math.hypot(f, r);
  if (mag > 1) {
    f /= mag;
    r /= mag;
  }
  if (Math.abs(input.moveY) > 0.25 || Math.abs(input.moveX) > 0.25) {
    f = -input.moveY;
    r = input.moveX;
    const m2 = Math.hypot(f, r);
    if (m2 > 1) {
      f /= m2;
      r /= m2;
    }
  }
  const moving = Math.hypot(f, r) > 0.08;
  const sprint = (input.sprint || Math.hypot(input.moveX, input.moveY) > 0.91) && !input.ads && !input.crouch;
  let speed = 5.15;
  if (sprint) speed = 7.25;
  if (input.ads) speed = 2.85;
  if (input.crouch) speed = 2.45;
  if (!moving) speed = 0;
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw);
  const rz = -Math.sin(player.yaw);
  const targetX = (fx * f + rx * r) * speed;
  const targetZ = (fz * f + rz * r) * speed;
  player.velocity.x = lerp(player.velocity.x, targetX, Math.min(1, dt * 10));
  player.velocity.z = lerp(player.velocity.z, targetZ, Math.min(1, dt * 10));
  const oldX = player.pos.x;
  const oldZ = player.pos.z;
  player.pos.x += player.velocity.x * dt;
  player.pos.z += player.velocity.z * dt;
  resolveMovement(player.pos, 0.42);
  player.speed = Math.hypot(player.pos.x - oldX, player.pos.z - oldZ) / Math.max(dt, 0.001);
  // jump
  if (!player.onGround || player.pos.y > 0) {
    player.jumpVel -= 20.5 * dt;
    player.pos.y += player.jumpVel * dt;
    if (player.pos.y <= 0) {
      player.pos.y = 0;
      player.jumpVel = 0;
      player.onGround = true;
    }
  }
  // crouch blend
  const targetCrouch = input.crouch ? 0.68 : 0;
  player.crouch = lerp(player.crouch, targetCrouch, Math.min(1, dt * 9));
  // footsteps
  if (player.speed > 1.2 && player.onGround) {
    footstepTimer -= dt;
    if (footstepTimer <= 0) {
      footstepTimer = sprint ? 0.3 : 0.43;
      audio.step();
    }
  }
  // bob
  const bobSpeed = player.speed > 0.2 ? (sprint ? 11 : 8) : 2;
  player.bob += dt * bobSpeed * (player.speed > 0.2 ? 1 : 0.2);
  // regen
  if (game.elapsed - game.lastDamageTime > 4.2 && player.health < 100) {
    player.health = Math.min(100, player.health + 13 * dt);
    updateHealthUI();
  }
  // aim assist: subtle magnetism when firing on mobile
  if ((isCoarse || isSmall()) && input.fire) {
    let best = null;
    let bestScore = Infinity;
    for (const b of game.bots) {
      if (b.team !== "enemy" || !b.alive) continue;
      const dx = b.group.position.x - player.pos.x;
      const dz = b.group.position.z - player.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 30) continue;
      const targetYaw = Math.atan2(-dx, -dz);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      if (Math.abs(diff) < 0.06) {
        const s = Math.abs(diff) + dist * 0.001;
        if (s < bestScore) {
          bestScore = s;
          best = { diff };
        }
      }
    }
    if (best) player.yaw += best.diff * 0.12;
  }
}

function updateBots(dt) {
  for (const bot of game.bots) {
    if (game.active) bot.update(dt);
    else if (bot.alive) bot.group.visible = false;
  }
}

function updateProjectiles(dt) {
  if (!game.projectiles) return;
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const p = game.projectiles[i];
    p.time += dt;
    p.vel.y -= 18 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += dt * 8;
    p.mesh.rotation.z += dt * 5;
    if (p.mesh.position.y < 0.12) {
      p.mesh.position.y = 0.12;
      p.vel.y = Math.abs(p.vel.y) * 0.38;
      p.vel.x *= 0.72;
      p.vel.z *= 0.72;
    }
    resolveMovement(p.mesh.position, 0.14);
    if (p.mesh.position.y > 0.3) {
      for (const c of worldColliders) {
        if (p.mesh.position.y < c.height && p.mesh.position.x > c.minX && p.mesh.position.x < c.maxX && p.mesh.position.z > c.minZ && p.mesh.position.z < c.maxZ) {
          // bounce off side of cover
          p.vel.x *= -0.45;
          p.vel.z *= -0.45;
          p.mesh.position.x += p.vel.x * dt * 2;
          p.mesh.position.z += p.vel.z * dt * 2;
        }
      }
    }
    if (p.time > 2.15) {
      detonateGrenade(p.mesh.position.clone());
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      game.projectiles.splice(i, 1);
    }
  }
}

function updateCamera(dt, now) {
  if (game.mode === "menu") {
    const aspect = window.innerWidth / window.innerHeight;
    const t = now * 0.001;
    const px = 0.48 + Math.sin(t * 0.19) * 0.08;
    const py = 1.79 + Math.sin(t * 0.27) * 0.012;
    const pz = aspect < 0.8 ? 33.0 : 32.2;
    camera.position.set(px, py, pz);
    const tx = aspect < 0.8 ? 1.55 : 0.72;
    const ty = 1.2;
    const tz = 23.2;
    camera.fov = aspect < 0.8 ? 61 : 49;
    camera.updateProjectionMatrix();
    const look = new THREE.Vector3(tx + Math.sin(t * 0.13) * 0.06, ty, tz);
    camera.lookAt(look);
    // idle breathing on the lobby operator
    const h = menuHero.userData.parts;
    h.torso.position.y = 1.41 + Math.sin(t * 1.7) * 0.008;
    h.head.rotation.y = Math.sin(t * 0.45) * 0.08;
    h.head.rotation.x = Math.sin(t * 0.8) * 0.015;
    h.armL.rotation.x = -1.03 + Math.sin(t * 1.7) * 0.016;
    h.armR.rotation.x = -0.8 + Math.sin(t * 1.7) * 0.012;
    menuAlly.userData.parts.head.rotation.y = -0.25 + Math.sin(t * 0.37 + 1) * 0.07;
    menuSmoke.material.opacity = 0.035 + Math.sin(t * 0.4) * 0.012;
    return;
  }
  if (game.mode === "paused" || game.mode === "ended") return;
  // recoil decays back toward true aim
  game.recoilPitch *= Math.pow(0.001, dt);
  game.recoilYaw *= Math.pow(0.001, dt);
  game.recoilPitch = Math.abs(game.recoilPitch) < 0.00005 ? 0 : game.recoilPitch;
  game.recoilYaw = Math.abs(game.recoilYaw) < 0.00005 ? 0 : game.recoilYaw;
  if (!player.alive) {
    const t = 1 - Math.max(0, player.deathTimer) / 3;
    camera.position.set(player.pos.x, lerp(1.65, 0.48, Math.min(1, t * 1.4)), player.pos.z);
    camera.rotation.set(-0.2 - t * 0.6, player.yaw, 0.35 * Math.min(1, t * 2));
    return;
  }
  const strafe = clamp((input.moveX + input.right) * 0.014, -0.025, 0.025);
  const shakeX = game.shake > 0 ? rand(-game.shake, game.shake) * 0.24 : 0;
  const shakeY = game.shake > 0 ? rand(-game.shake, game.shake) * 0.18 : 0;
  const bob = Math.sin(player.bob) * (player.speed > 0.2 ? 0.018 : 0.002);
  const bobSide = Math.cos(player.bob * 0.5) * (player.speed > 0.2 ? 0.014 : 0.001);
  const targetFov = input.ads ? 51 : player.speed > 6 ? 71 : 65;
  camera.fov = lerp(camera.fov, targetFov, Math.min(1, dt * 9));
  camera.updateProjectionMatrix();
  camera.position.set(
    player.pos.x + Math.cos(player.yaw) * bobSide,
    player.pos.y + player.eye - player.crouch * 0.44 + bob,
    player.pos.z - Math.sin(player.yaw) * bobSide
  );
  camera.rotation.set(
    player.pitch + game.recoilPitch + shakeY,
    player.yaw + game.recoilYaw + shakeX,
    strafe + (game.shake > 0 ? rand(-game.shake, game.shake) * 0.04 : 0)
  );
  game.shake = Math.max(0, game.shake - dt * 1.8);
  // weapon visual
  const gun = gunModels[currentWeapon];
  const base = gun.userData.basePos;
  const portrait = window.innerWidth / window.innerHeight < 0.82;
  const hipX = portrait ? 0.15 : base.x;
  const hipY = portrait ? -0.29 : base.y;
  const hipZ = portrait ? -0.66 : base.z;
  const adsT = input.ads ? 1 : 0;
  game.adsT = lerp(game.adsT || 0, adsT, Math.min(1, dt * 12));
  const sprintT = player.speed > 6.2 ? 1 : 0;
  game.sprintT = lerp(game.sprintT || 0, sprintT, Math.min(1, dt * 7));
  let reloadT = 0;
  if (game.reloading) reloadT = 1 - game.reloadTime / Math.max(0.001, game.reloadDuration);
  const reloadDip = Math.sin(clamp(reloadT, 0, 1) * Math.PI) * 0.2;
  const kick = game.gunKick || 0;
  const swayX = Math.sin(now * 0.0015) * 0.0025 + (game.lookSwayX || 0);
  const swayY = Math.cos(now * 0.0021) * 0.0022 + (game.lookSwayY || 0);
  game.lookSwayX = lerp(game.lookSwayX || 0, 0, Math.min(1, dt * 7));
  game.lookSwayY = lerp(game.lookSwayY || 0, 0, Math.min(1, dt * 7));
  const bobGunX = Math.sin(player.bob) * (player.speed > 0.2 ? 0.007 : 0.001);
  const bobGunY = Math.cos(player.bob * 2) * (player.speed > 0.2 ? 0.005 : 0.001);
  const switchT = game.switchTime > 0 ? Math.sin((1 - game.switchTime / 0.42) * Math.PI) : 0;
  const adsY = portrait ? -0.115 : -0.137;
  const adsZ = portrait ? -0.5 : -0.335;
  gun.position.x = lerp(hipX, 0, game.adsT) + swayX + bobGunX + game.sprintT * 0.03;
  gun.position.y = lerp(hipY, adsY, game.adsT) + swayY + bobGunY - reloadDip - switchT * 0.32 + game.sprintT * -0.05;
  gun.position.z = lerp(hipZ, adsZ, game.adsT) + kick * 0.35 + game.sprintT * 0.05;
  gun.scale.setScalar((portrait ? 0.62 : currentWeapon === 'rifle' ? 0.7 : 0.72) * (1 - game.sprintT * 0.04));
  gun.rotation.x = lerp(-0.015, 0, game.adsT) - kick * 0.9 + game.sprintT * 0.08;
  gun.rotation.y = lerp(0.018, 0, game.adsT) - reloadDip * 2.4 + game.sprintT * 0.28;
  gun.rotation.z = lerp(0.01, 0, game.adsT) + reloadDip * 1.35 + game.sprintT * 0.42;
  game.gunKick = Math.max(0, (game.gunKick || 0) - dt * 0.8);
  ui.crosshair.classList.toggle("ads", game.adsT > 0.55);
  ui.crosshair.classList.toggle("hiddench", game.adsT > 0.9);
  if (game.switchTime > 0) {
    game.switchTime -= dt;
    gun.position.y -= Math.sin((game.switchTime / 0.42) * Math.PI) * 0.12;
    if (game.switchTime <= 0) {
      game.switchTime = 0;
    }
  }
  // reload timer
  if (game.reloading) {
    game.reloadTime -= dt;
    if (game.reloadTime <= 0) finishReload();
  }
  // firing
  if (input.fire && player.alive && game.mode === "playing") tryFire(now);
  // auto reload prompt
  const a = ammo[currentWeapon];
  const prompt = a.mag <= 0 && !game.reloading && game.switchTime <= 0;
  ui.reloadPrompt.classList.toggle("visible", prompt);
  // reload camera tilt at the end
  if (game.reloading) {
    const rp = 1 - game.reloadTime / game.reloadDuration;
    if (rp > 0.52) camera.rotation.z += Math.sin((rp - 0.52) * 10) * 0.006;
  }
  updateWeaponFlash(dt);
}

function updateWeaponFlash(dt) {
  gunLight.intensity = Math.max(0, gunLight.intensity - dt * 300);
}

function updateHUD(dt, now) {
  // health + armor regen display
  ui.healthFill.style.width = `${clamp(player.health, 0, 100)}%`;
  ui.healthNum.textContent = String(Math.ceil(player.health));
  ui.healthTrack.classList.toggle("low", player.health < 38);
  ui.stance.textContent = player.crouch > 0.3 ? "CROUCHED" : "STANDING";
  ui.grenadeCount.textContent = String(game.grenades);
  // damage flash decay
  const op = parseFloat(ui.damageFlash.style.opacity) || 0;
  if (op > 0) ui.damageFlash.style.opacity = String(Math.max(0, op - dt * 0.78));
  // compass
  const heading = ((-player.yaw * 180) / Math.PI + 360) % 360;
  const cw = ui.compassTape.parentElement.clientWidth || 430;
  for (const m of compassMarks) {
    let d = m.deg - heading;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    m.el.style.left = `${cw / 2 + d * 2.45}px`;
    m.el.style.opacity = String(Math.abs(d) < cw / 4.9 ? 1 : 0);
  }
  if (now - (game.lastRadar || 0) > 100) {
    game.lastRadar = now;
    updateRadar();
  }
  if (now - (game.lastScores || 0) > 250) {
    game.lastScores = now;
    updateScoreUI();
    const sector = `${String(Math.floor((player.pos.x + 34) / 8)).padStart(2, "0")}-${String(Math.floor((player.pos.z + 34) / 8)).padStart(2, "0")}`;
    ui.radarGrid.textContent = `GRID ${sector}`;
  }
}

function updateRadar() {
  const ctx = ui.radar.getContext("2d");
  const w = ui.radar.width;
  const h = ui.radar.height;
  const cx = w / 2;
  const cy = h / 2;
  const scale = 4.1;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, w * 0.7);
  bg.addColorStop(0, "rgba(36,69,57,.38)");
  bg.addColorStop(1, "rgba(4,12,10,.62)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // grid
  ctx.strokeStyle = "rgba(113,184,155,.12)";
  ctx.lineWidth = 1;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 30, 0);
    ctx.lineTo(cx + i * 30, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, cy + i * 30);
    ctx.lineTo(w, cy + i * 30);
    ctx.stroke();
  }
  const toX = (x) => cx + (x - player.pos.x) * scale;
  const toY = (z) => cy + (z - player.pos.z) * scale;
  // road
  ctx.fillStyle = "rgba(160,142,104,.14)";
  ctx.fillRect(toX(-5.3), toY(-30), 10.6 * scale, 66 * scale);
  // structures
  for (const c of worldColliders) {
    if (c.maxX < player.pos.x - 30 || c.minX > player.pos.x + 30 || c.maxZ < player.pos.z - 30 || c.minZ > player.pos.z + 30) continue;
    const sw = (c.maxX - c.minX) * scale;
    const sh = (c.maxZ - c.minZ) * scale;
    if (sw < 2 || sh < 2) continue;
    ctx.fillStyle = c.height > 2 ? "rgba(144,163,148,.17)" : "rgba(127,147,132,.1)";
    ctx.fillRect(toX(c.minX), toY(c.minZ), sw, sh);
  }
  // objective / HQ marker
  ctx.strokeStyle = "rgba(255,148,65,.55)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(toX(-8) - 1, toY(-15) - 1, 16 * scale + 2, 12 * scale + 2);
  // UAV sweep ring
  ctx.strokeStyle = "rgba(115,230,181,.22)";
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, TAU);
  ctx.stroke();
  // teammates
  for (const ally of game.allies) {
    if (!ally.alive) continue;
    const x = toX(ally.group.position.x);
    const y = toY(ally.group.position.z);
    ctx.fillStyle = "#69d8ff";
    ctx.shadowColor = "#69d8ff";
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, TAU);
    ctx.fill();
  }
  // enemies (revealed by UAV or close proximity)
  for (const bot of game.bots) {
    if (bot.team !== "enemy" || !bot.alive) continue;
    const dx = bot.group.position.x - player.pos.x;
    const dz = bot.group.position.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (game.uavTime <= 0 && d > 21) continue;
    const x = toX(bot.group.position.x);
    const y = toY(bot.group.position.z);
    ctx.fillStyle = "#ff6558";
    ctx.shadowColor = "#ff6558";
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(x, y, 2.8, 0, TAU);
    ctx.fill();
    if (game.uavTime > 0) {
      ctx.strokeStyle = "rgba(255,101,88,.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.shadowBlur = 0;
  // player cone + arrow
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-player.yaw);
  const cone = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
  cone.addColorStop(0, "rgba(112,235,255,.18)");
  cone.addColorStop(1, "rgba(112,235,255,0)");
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 42, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#effaff";
  ctx.shadowColor = "#9be9ff";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(4.5, 5);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-4.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // north label
  ctx.fillStyle = "rgba(223,235,230,.62)";
  ctx.font = "700 13px Rajdhani, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("N", cx, 15);
  ctx.restore();
}

function updateMatch(dt) {
  if (!game.active) return;
  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    endMatch();
    return;
  }
  if (game.uavTime > 0) game.uavTime -= dt;
  if (game.grenadeCooldown > 0) game.grenadeCooldown -= dt;
  updatePlayer(dt);
  updateBots(dt);
  updateProjectiles(dt);
  updateEffects(dt);
  updateCamera(dt, performance.now());
  updateHUD(dt, performance.now());
  // UAV ready UI refresh
  if (game.uavTime > 0 || game.uavJustEnded) {
    if (game.uavTime <= 0 && game.uavJustEnded) {
      game.uavJustEnded = false;
    }
    if (game.uavTime > 0) game.uavJustEnded = true;
  }
}

/* -------------------------------------------------------------------------
   Main loop and boot
   ------------------------------------------------------------------------- */
let last = performance.now();
let firstFrame = true;
function animate(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.mode === "playing") {
    updateMatch(dt);
  } else if (game.mode === "menu") {
    updateCamera(dt, now);
    // drift menu dust
  } else if (game.mode === "paused") {
    updateCamera(dt, now);
    updateEffects(0);
  }
  // ambient dust drift
  const pos = dust.geometry.attributes.position;
  for (let i = 0; i < dustCount; i++) {
    pos.array[i * 3] += dustSpeed[i] * dt * 0.45;
    pos.array[i * 3 + 1] += Math.sin(now * 0.0002 + i) * dt * 0.03;
    if (pos.array[i * 3] > 34) pos.array[i * 3] = -34;
  }
  pos.needsUpdate = true;
  if (game.mode === "menu") {
    menuHero.position.y = Math.sin(now * 0.0011) * 0.006;
    menuAlly.position.y = Math.sin(now * 0.0009 + 1) * 0.004;
  }
  renderer.render(scene, camera);
  window.__frames = (window.__frames || 0) + 1;
  if (firstFrame) {
    firstFrame = false;
    window.__renderer = renderer;
    setTimeout(() => {
      ui.boot.classList.add("gone");
      setTimeout(() => {
        ui.boot.style.display = "none";
      }, 550);
    }, 260);
  }
  requestAnimationFrame(animate);
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (game.mode === "playing") updateAmmoUI();
}
window.addEventListener("resize", onResize);

// unlock WebAudio on first input somewhere
["pointerdown", "keydown"].forEach((ev) => {
  window.addEventListener(ev, () => audio.init(), { once: true, passive: true });
});

camera.position.set(0.6, 1.8, 32.2);
camera.lookAt(1.6, 1.2, 23.2);
requestAnimationFrame(animate);

// Keep a tiny hint for humans who start without reading the controls.
window.__CALL_OF_SOLDIERS__ = {
  start: () => startMatch(true),
  game,
  player,
  input,
  camera,
  scene,
};
