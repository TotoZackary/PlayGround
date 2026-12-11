import * as THREE from 'three';
import { gerstnerGLSL, waveUniforms, waveHeight } from './waves.js';
import { makeNoiseNormalTexture, makeSoftTexture } from './util.js';
import { ISLANDS } from './course.js';

const WAVE_UV_SIZE = 2400;

const vert = /* glsl */ `
  precision highp float;
  ${gerstnerGLSL}
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vDisp;
  varying vec4 vReflect;

  uniform mat4 uTextureMatrix;

  void main() {
    vec3 base = position;
    vec3 d = gerstner(base.xz, uTime);
    vec3 wp = base;
    wp.x += d.x;
    wp.z += d.z;
    wp.y += d.y;

    vec3 n = vec3(0.0, 1.0, 0.0);
    for (int i = 0; i < NWAVES; i++) {
      float ph = uWaveK[i] * dot(uWaveDir[i], wp.xz) - uWaveOmega[i] * uTime + uWavePhase[i];
      float wa = uWaveK[i] * uWaveAmp[i];
      n.x += -uWaveDir[i].x * wa * cos(ph);
      n.z += -uWaveDir[i].y * wa * cos(ph);
      n.y += -uWaveQ[i] * wa * sin(ph);
    }
    n = normalize(n);

    vec4 world = modelMatrix * vec4(wp, 1.0);
    vWorldPos = world.xyz;
    vNormalW = n;
    vDisp = d.y;
    vReflect = uTextureMatrix * world;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const frag = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform sampler2D uReflection;
  uniform sampler2D uWake;
  uniform sampler2D uNormalTex;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uShallow;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec4 uIslands[6];
  uniform vec2 uWakeCenter;
  uniform float uWakeSize;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vDisp;
  varying vec4 vReflect;

  float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }

  void main() {
    vec3 N = normalize(vNormalW);
    vec2 p = vWorldPos.xz;

    // Multi-scale detail normals, drifting independently.
    vec2 uv1 = p / 74.0 + vec2(uTime * 0.007, uTime * 0.0045);
    vec2 uv2 = p / 26.0 - vec2(uTime * 0.012, -uTime * 0.009);
    vec3 t1 = texture2D(uNormalTex, uv1).xyz * 2.0 - 1.0;
    vec3 t2 = texture2D(uNormalTex, uv2).xyz * 2.0 - 1.0;
    vec3 det = vec3(t1.x + t2.x * 0.55, 0.0, t1.y + t2.y * 0.55) * 0.62;
    N = normalize(N + det);

    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = max(dot(N, V), 0.0);

    // Wake / foam map from the persistent top-down render target.
    vec2 wakeUV = (p - uWakeCenter) / uWakeSize + 0.5;
    float wake = 0.0;
    if (wakeUV.x > 0.0 && wakeUV.x < 1.0 && wakeUV.y > 0.0 && wakeUV.y < 1.0) {
      vec4 w = texture2D(uWake, wakeUV);
      wake = w.r;
    }

    // Shallows glow turquoise around the islands.
    float shallow = 0.0;
    for (int i = 0; i < 6; i++) {
      if (uIslands[i].w > 0.0) {
        float d = length(p - uIslands[i].xy) - uIslands[i].z;
        shallow = max(shallow, 1.0 - smoothstep(0.0, 56.0, d));
      }
    }
    shallow = pow(shallow, 1.5);

    vec3 water = mix(uDeep, uMid, smoothstep(-1.6, 2.2, vDisp) * 0.65);
    water = mix(water, uShallow, shallow * 0.72);

    // Fresnel reflection of the mirrored scene. Tint the mirror toward the
    // water body so the surface keeps its saturated teal instead of turning
    // into a flat sheet of sky.
    float fres = pow(1.0 - ndv, 5.0);
    fres = clamp(0.012 + fres * 0.86, 0.0, 0.50);
    fres *= 1.0 - shallow * 0.34;
    vec4 rc = vReflect;
    vec2 ruv = rc.xy / max(rc.w, 0.0001) * 0.5 + 0.5;
    ruv += N.xz * 0.028;
    vec3 refl = texture2D(uReflection, clamp(ruv, 0.001, 0.999)).rgb;
    vec3 skyFallback = mix(uFogColor, uSunColor, 0.22);
    refl = mix(skyFallback, refl, step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0));
    refl = mix(refl, water, 0.48) * 0.94;
    refl *= vec3(0.86, 0.98, 1.0);
    // Lift the darkest mirror values: a backlit headland should read as a deep
    // teal shadow on the sea, never as a black hole.
    refl = max(refl, water * 0.72);
    water = mix(water, refl, fres);

    // Subsurface glow on backlit crests.
    float crest = smoothstep(0.35, 2.6, vDisp) * (0.35 + 0.65 * pow(max(dot(-V, uSunDir), 0.0), 2.0));
    water += uShallow * crest * 0.28;

    // Sun sparkle: two lobes, the tight one broken up by detail normals.
    vec3 H = normalize(V + uSunDir);
    float nh = max(dot(N, H), 0.0);
    float glint = pow(nh, 520.0) * 22.0 + pow(nh, 90.0) * 1.35;
    float sparkleNoise = 0.6 + 0.8 * noise(p * 2.4 + uTime * 0.9);
    glint *= sparkleNoise;
    water += uSunColor * glint * 1.15;

    // Foam: crest whitecaps plus persistent wake trails.
    float capNoise = noise(p * 0.22 + uTime * 0.09) * 0.55 + noise(p * 0.65 - uTime * 0.13) * 0.45;
    float whitecaps = smoothstep(1.85, 3.35, vDisp + capNoise * 0.85);
    float trail = smoothstep(0.10, 0.72, wake) * 0.92;
    float shoreFoam = shallow * smoothstep(0.58, 0.92, noise(p * 0.35 + uTime * 0.2)) * 0.2;
    float foam = clamp(whitecaps * 0.36 + trail + shoreFoam, 0.0, 1.0);
    float foamTexture = 0.52 + 0.68 * noise(p * 1.6 + uTime * 0.4);
    vec3 foamCol = vec3(0.82, 0.9, 0.89) * (0.5 + 0.7 * max(dot(N, uSunDir), 0.0));
    water = mix(water, foamCol, foam * (0.64 + 0.36 * foamTexture));

    // Atmospheric fog matched to the sky haze.
    float dist = length(cameraPosition - vWorldPos);
    float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    water = mix(water, uFogColor, clamp(fogF, 0.0, 1.0));

    gl_FragColor = vec4(water, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Ocean {
  constructor(scene, renderer, camera, { mobile = false, wakeSize = 2000 } = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.mobile = mobile;
    this.time = 0;
    this.wakeSize = wakeSize;
    this.wakeCenter = new THREE.Vector2(0, 0);

    const seg = mobile ? 190 : 260;
    const geo = new THREE.PlaneGeometry(4400, 4400, seg, seg);
    geo.rotateX(-Math.PI / 2);

    this.reflectionRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.reflectionRT.texture.colorSpace = THREE.SRGBColorSpace;

    const normalTex = makeNoiseNormalTexture(this.mobile ? 128 : 256);
    this.normalTex = normalTex;

    const islandUniform = [];
    for (let i = 0; i < 6; i++) {
      const isl = ISLANDS[i];
      islandUniform.push(new THREE.Vector4(isl ? isl.x : 0, isl ? isl.z : 0, isl ? isl.r : 0, isl ? 1 : 0));
    }

    this.material = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        ...waveUniforms(),
        uTime: { value: 0 },
        uReflection: { value: this.reflectionRT.texture },
        uWake: { value: null },
        uNormalTex: { value: normalTex },
        uTextureMatrix: { value: new THREE.Matrix4() },
        uSunDir: { value: new THREE.Vector3(0.82, 0.205, -0.44).normalize() },
        uSunColor: { value: new THREE.Color(1.0, 0.72, 0.42) },
        uDeep: { value: new THREE.Color(0.003, 0.038, 0.056) },
        uMid: { value: new THREE.Color(0.008, 0.125, 0.155) },
        uShallow: { value: new THREE.Color(0.035, 0.46, 0.40) },
        uFogColor: { value: new THREE.Color(0.66, 0.45, 0.35) },
        uFogDensity: { value: 0.00048 },
        uIslands: { value: islandUniform },
        uWakeCenter: { value: this.wakeCenter },
        uWakeSize: { value: this.wakeSize },
      },
    });
    this.material.side = THREE.DoubleSide;

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.userData.isWater = true;
    scene.add(this.mesh);

    // Flat far sea to the horizon. Warmer and lighter than the old near-black
    // fill so the seam with the displaced mesh disappears into the haze.
    this.farSea = new THREE.Mesh(
      new THREE.CircleGeometry(7800, 48),
      new THREE.MeshBasicMaterial({ color: 0x1b4c53, fog: true })
    );
    this.farSea.rotation.x = -Math.PI / 2;
    this.farSea.position.y = -1.2;
    this.farSea.userData.isWater = true;
    scene.add(this.farSea);

    this.reflectionCam = new THREE.PerspectiveCamera();
    this.textureMatrix = new THREE.Matrix4();
    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    renderer.clippingPlanes = [this.clipPlane];
    renderer.localClippingEnabled = false;

    this._setupWake(renderer);
  }

  _setupWake(renderer) {
    const rtSize = this.mobile ? 1024 : 2048;
    this.wakeRT = new THREE.WebGLRenderTarget(rtSize, rtSize, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.wakeRT.texture.colorSpace = THREE.NoColorSpace;
    this.material.uniforms.uWake.value = this.wakeRT.texture;

    const S = this.wakeSize;
    this.wakeScene = new THREE.Scene();
    this.wakeCam = new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 1, 500);
    this.wakeCam.position.set(0, 200, 0);
    this.wakeCam.up.set(0, 0, 1);
    this.wakeCam.lookAt(0, 0, 0);

    const fadeMat = new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: this.mobile ? 0.02 : 0.011,
      depthTest: false, depthWrite: false,
    });
    const fade = new THREE.Mesh(new THREE.PlaneGeometry(S, S), fadeMat);
    fade.rotation.x = -Math.PI / 2;
    fade.position.y = 0;
    this.wakeScene.add(fade);

    this.softTex = makeSoftTexture(64, 1.7);
    this.wakePool = [];
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 72; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.softTex, transparent: true, opacity: 0, color: 0xffffff,
        blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.position.y = 0.5;
      this.wakeScene.add(m);
      this.wakePool.push(m);
    }
    this.wakeIdx = 0;

    renderer.setRenderTarget(this.wakeRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.setRenderTarget(null);

    // Clear the reflection target once (avoids stale garbage on first frame).
    renderer.setRenderTarget(this.reflectionRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
  }

  addWake(x, z, yaw, length, width, alpha) {
    const m = this.wakePool[this.wakeIdx];
    this.wakeIdx = (this.wakeIdx + 1) % this.wakePool.length;
    m.visible = true;
    m.position.set(x, 0.5, z);
    m.rotation.y = yaw;
    m.scale.set(width, 1, length);
    m.material.opacity = alpha;
    m.material.color.setRGB(1, 1, 1);
  }

  addSideSprayWake(x, z, yaw, side, size, alpha) {
    const m = this.wakePool[this.wakeIdx];
    this.wakeIdx = (this.wakeIdx + 1) % this.wakePool.length;
    m.visible = true;
    const sx = Math.cos(yaw) * side;
    const sz = -Math.sin(yaw) * side;
    m.position.set(x + sx * size * 0.6, 0.5, z + sz * size * 0.6);
    m.rotation.y = yaw;
    m.scale.set(size, 1, size * 0.85);
    m.material.opacity = alpha;
    m.material.color.setRGB(0.8, 0.95, 0.95);
  }

  clearWakeFrame() {
    for (let i = 0; i < this.wakePool.length; i++) this.wakePool[i].visible = false;
  }

  clearWakeMap() {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.wakeRT);
    r.setClearColor(0x000000, 1);
    r.clear(true, false, false);
    r.setRenderTarget(prev);
  }

  renderWake(renderer) {
    renderer.setRenderTarget(this.wakeRT);
    renderer.autoClear = false;
    renderer.render(this.wakeScene, this.wakeCam);
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    this.clearWakeFrame();
  }

  updateReflection(renderer, scene, camera) {
    const cam = camera;
    const rcam = this.reflectionCam;
    rcam.fov = cam.fov;
    rcam.aspect = cam.aspect;
    rcam.near = 0.5;
    rcam.far = cam.far;
    rcam.position.set(cam.position.x, -cam.position.y, cam.position.z);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const target = new THREE.Vector3().copy(cam.position).addScaledVector(fwd, 120);
    target.y = -target.y;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    up.y = -up.y;
    rcam.up.copy(up);
    rcam.lookAt(target);
    rcam.updateMatrixWorld();
    rcam.projectionMatrix.copy(cam.projectionMatrix);
    rcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);

    const w = Math.min(1024, Math.max(320, Math.floor(this.renderer.domElement.width * 0.5)));
    const height = Math.max(180, Math.floor(w / Math.max(0.4, camera.aspect)));
    this.reflectionRT.setSize(w, height);

    this.textureMatrix.set(
      0.5, 0, 0, 0.5,
      0, 0.5, 0, 0.5,
      0, 0, 0.5, 0.5,
      0, 0, 0, 1
    );
    this.textureMatrix.multiply(rcam.projectionMatrix);
    this.textureMatrix.multiply(rcam.matrixWorldInverse);
    this.material.uniforms.uTextureMatrix.value.copy(this.textureMatrix);

    const waterMeshes = [];
    scene.traverse((o) => {
      if (o.userData && o.userData.isWater) { waterMeshes.push(o); o.visible = false; }
      if (o.userData && o.userData.noReflect) o.visible = false;
    });

    // Two-pass mirror. The sky dome is drawn first with clipping disabled:
    // with the water clip active, the mirrored camera sits below y=0 and the
    // clipped lower hemisphere leaves a hard black void that used to show up
    // as angular black slabs on the near water. The world is then drawn with
    // the water-line clip so no submerged geometry leaks into the mirror.
    renderer.setRenderTarget(this.reflectionRT);
    renderer.setClearColor(0x3a2420, 1);
    renderer.clear(true, true, false);
    renderer.autoClear = false;

    rcam.layers.set(1);
    renderer.clippingPlanes = [];
    renderer.render(scene, rcam);

    rcam.layers.set(0);
    renderer.clippingPlanes = [this.clipPlane];
    this.clipPlane.constant = 0.0;
    renderer.render(scene, rcam);

    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    this.clipPlane.constant = 20000.0;
    rcam.layers.set(0);
    renderer.setClearColor(0x000000, 1);
    for (const o of waterMeshes) o.visible = true;
    scene.traverse((o) => { if (o.userData && o.userData.noReflect) o.visible = true; });

    // Keep the canvas render target sizing sane after RT use.
    renderer.setViewport(0, 0, renderer.domElement.width, renderer.domElement.height);
  }

  update(dt, time) {
    this.time = time;
    this.material.uniforms.uTime.value = time;
  }
}
