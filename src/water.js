import * as THREE from 'three'

/**
 * Large animated ocean with a true planar reflection pass.
 * The reflection camera is mirrored across the y=0 plane and an oblique
 * near-plane clips everything below the surface.
 */
export class Ocean {
  constructor (scene, renderer, camera, opts = {}) {
    this.scene = scene
    this.renderer = renderer
    this.mainCamera = camera
    this.resolution = opts.resolution || 1024
    this.time = 0
    this.reflectionObjects = []

    const size = 9000
    const geometry = new THREE.PlaneGeometry(size, size, 1, 1)

    this.target = new THREE.WebGLRenderTarget(this.resolution, Math.round(this.resolution * 0.62), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true
    })
    this.target.texture.colorSpace = THREE.NoColorSpace
    this.target.texture.generateMipmaps = false

    this.textureMatrix = new THREE.Matrix4()
    this.virtualCamera = new THREE.PerspectiveCamera()
    this.virtualCamera.matrixAutoUpdate = true

    const uniforms = {
      reflectionMap: { value: this.target.texture },
      textureMatrix: { value: this.textureMatrix },
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.72, 0.55).normalize() },
      uSunColor: { value: new THREE.Color('#ffe2a8') },
      uDeep: { value: new THREE.Color('#022f3f') },
      uShallow: { value: new THREE.Color('#0c9a97') },
      uSky: { value: new THREE.Color('#75c9da') },
      uFogColor: { value: new THREE.Color('#a8d8df') },
      uFogNear: { value: 420.0 },
      uFogFar: { value: 1750.0 },
      uReflectionStrength: { value: 1.0 },
      uDebugReflection: { value: 0.0 }
    }

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        varying vec3 vWorldPos;
        varying vec4 vReflectCoord;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorldPos = world.xyz;
          vReflectCoord = textureMatrix * world;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */`
        precision highp float;

        uniform sampler2D reflectionMap;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uSky;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uReflectionStrength;
        uniform float uDebugReflection;

        varying vec3 vWorldPos;
        varying vec4 vReflectCoord;

        // Matches src/waves.js exactly for boat buoyancy.
        float waveHeight(vec2 p, float t) {
          float h = 0.0;
          h += 0.46 * sin(dot(vec2( 0.944, 0.330), p) * 0.052 + t * 1.15);
          h += 0.30 * sin(dot(vec2(-0.371, 0.928), p) * 0.074 + t * 0.92);
          h += 0.15 * sin(dot(vec2( 0.800,-0.600), p) * 0.158 + t * 1.85);
          h += 0.21 * sin(dot(vec2( 0.105, 0.994), p) * 0.029 + t * 0.58);
          h += 0.09 * sin(dot(vec2(-0.707,-0.707), p) * 0.240 + t * 2.35);
          return h;
        }

        vec3 waveNormal(vec2 p, float t) {
          float dx = 0.0;
          float dz = 0.0;
          float c;
          c = cos(dot(vec2( 0.944, 0.330), p) * 0.052 + t * 1.15) * 0.46 * 0.052;
          dx += c * 0.944; dz += c * 0.330;
          c = cos(dot(vec2(-0.371, 0.928), p) * 0.074 + t * 0.92) * 0.30 * 0.074;
          dx += c * -0.371; dz += c * 0.928;
          c = cos(dot(vec2( 0.800,-0.600), p) * 0.158 + t * 1.85) * 0.15 * 0.158;
          dx += c * 0.800; dz += c * -0.600;
          c = cos(dot(vec2( 0.105, 0.994), p) * 0.029 + t * 0.58) * 0.21 * 0.029;
          dx += c * 0.105; dz += c * 0.994;
          c = cos(dot(vec2(-0.707,-0.707), p) * 0.240 + t * 2.35) * 0.09 * 0.240;
          dx += c * -0.707; dz += c * -0.707;
          return normalize(vec3(-dx * 1.4, 1.0, -dz * 1.4));
        }

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float t = uTime;

          vec3 N = waveNormal(p, t);

          // fine ripples: broken normal detail so glints feel alive
          float r1 = noise(p * 1.7 + t * 0.55);
          float r2 = noise(p * 3.9 - t * 0.8);
          float r3 = sin(p.x * 0.91 + p.y * 0.37 + t * 3.1) * 0.5 + sin(p.x * -0.44 + p.y * 1.13 - t * 2.4) * 0.5;
          N = normalize(N + vec3((r1 - 0.5) * 0.34 + (r3 * 0.04), 0.0, (r2 - 0.5) * 0.34));
          N = normalize(N);

          vec3 viewDir = normalize(cameraPosition - vWorldPos);

          // slightly distorted planar reflection
          vec2 uv = vReflectCoord.xy / max(vReflectCoord.w, 0.0001);
          vec2 distortion = vec2(N.x, N.z) * 0.018 + vec2(r1 - 0.5, r2 - 0.5) * 0.004;
          vec3 reflection = texture2D(reflectionMap, clamp(uv + distortion, vec2(0.001), vec2(0.999))).rgb;
          if (uDebugReflection > 0.5) { gl_FragColor = vec4(reflection, 1.0); return; }

          float fresnel = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, viewDir), 0.0, 1.0), 4.0);
          fresnel = clamp(fresnel * 0.74 + 0.07, 0.0, 0.76);

          // deep water gradient with breaking-crest brightness
          float h = waveHeight(p, t);
          float crest = smoothstep(0.22, 0.85, h);
          float mottle = 0.5 + 0.5 * noise(p * 0.11 + vec2(t * 0.05, -t * 0.04));
          vec3 base = mix(uDeep, uShallow, 0.17 + crest * 0.26 + mottle * 0.18);

          vec3 color = mix(base, reflection * uReflectionStrength * vec3(0.90, 1.0, 0.98), fresnel);
          color += uSky * 0.022;

          // sun glitter
          vec3 R = reflect(-viewDir, N);
          float sd = max(dot(R, uSunDir), 0.0);
          float tight = pow(sd, 420.0) * 7.0;
          float broad = pow(sd, 34.0) * 0.42;
          float sparkle = pow(sd, 130.0) * smoothstep(0.35, 0.9, r1) * 2.2;
          color += uSunColor * (tight + broad + sparkle);

          // thin wind-blown whitecap lace on crests
          float lace = smoothstep(0.62, 0.95, crest) * smoothstep(0.42, 0.8, r2) * 0.24;
          color = mix(color, vec3(0.78, 0.96, 0.96), lace);

          // distance haze
          float dist = length(cameraPosition - vWorldPos);
          float fog = smoothstep(uFogNear, uFogFar, dist);
          color = mix(color, uFogColor, fog * 0.88);

          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    })

    this.material = material
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.position.y = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -1
    this.mesh.name = 'ocean'
    scene.add(this.mesh)

    // reflection math temporaries
    this._normal = new THREE.Vector3(0, 1, 0)
    this._reflectorPos = new THREE.Vector3(0, 0, 0)
    this._cameraPos = new THREE.Vector3()
    this._rotation = new THREE.Matrix4()
    this._lookAt = new THREE.Vector3()
    this._target = new THREE.Vector3()
    this._view = new THREE.Vector3()
    this._plane = new THREE.Plane()
    this._clipPlane = new THREE.Vector4()
    this._q = new THREE.Vector4()
  }

  setSun (direction, color) {
    this.material.uniforms.uSunDir.value.copy(direction).normalize()
    this.material.uniforms.uSunColor.value.copy(color)
  }

  resize (width, height, pixelRatio) {
    const w = Math.max(256, Math.round(width * pixelRatio * 0.55))
    const h = Math.max(160, Math.round(height * pixelRatio * 0.55))
    // keep the reflection resolution modest for mobile fill-rate
    const maxW = window.matchMedia('(pointer: coarse)').matches ? 700 : 1100
    const scale = Math.min(1, maxW / w)
    this.target.setSize(Math.max(160, Math.round(w * scale)), Math.max(100, Math.round(h * scale)))
  }

  update (time, hidden = []) {
    this.material.uniforms.uTime.value = time
  }

  /** Render mirror pass. Call every frame before the main render. */
  renderReflection (hidden = []) {
    const camera = this.mainCamera
    const target = this.target
    const virtualCamera = this.virtualCamera

    camera.updateMatrixWorld()
    this.mesh.updateMatrixWorld()

    this._reflectorPos.setFromMatrixPosition(this.mesh.matrixWorld)
    this._cameraPos.setFromMatrixPosition(camera.matrixWorld)

    this._rotation.extractRotation(this.mesh.matrixWorld)
    this._normal.set(0, 0, 1).applyMatrix4(this._rotation)
    this._view.subVectors(this._reflectorPos, this._cameraPos)
    if (this._view.dot(this._normal) > 0) return
    this._view.reflect(this._normal).negate()
    this._view.add(this._reflectorPos)

    this._rotation.extractRotation(camera.matrixWorld)
    this._lookAt.set(0, 0, -1).applyMatrix4(this._rotation).add(this._cameraPos)
    this._target.subVectors(this._reflectorPos, this._lookAt)
    this._target.reflect(this._normal).negate()
    this._target.add(this._reflectorPos)

    virtualCamera.position.copy(this._view)
    virtualCamera.up.set(0, 1, 0).applyMatrix4(this._rotation).reflect(this._normal)
    virtualCamera.lookAt(this._target)
    virtualCamera.near = camera.near
    virtualCamera.far = camera.far
    virtualCamera.updateMatrixWorld()
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix)

    // texture projection matrix
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    )
    this.textureMatrix.multiply(virtualCamera.projectionMatrix)
    this.textureMatrix.multiply(virtualCamera.matrixWorldInverse)
    this.textureMatrix.multiply(this.mesh.matrixWorld)

    // oblique near plane clipping
    this._plane.setFromNormalAndCoplanarPoint(this._normal, this._reflectorPos)
    this._plane.applyMatrix4(virtualCamera.matrixWorldInverse)

    const clipPlane = this._clipPlane.set(
      this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant
    )
    const projectionMatrix = virtualCamera.projectionMatrix
    const q = this._q
    q.x = (Math.sign(clipPlane.x) + projectionMatrix.elements[8]) / projectionMatrix.elements[0]
    q.y = (Math.sign(clipPlane.y) + projectionMatrix.elements[9]) / projectionMatrix.elements[5]
    q.z = -1.0
    q.w = (1.0 + projectionMatrix.elements[10]) / projectionMatrix.elements[14]
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q))

    projectionMatrix.elements[2] = clipPlane.x
    projectionMatrix.elements[6] = clipPlane.y
    projectionMatrix.elements[10] = clipPlane.z + 1.0 - 0.003
    projectionMatrix.elements[14] = clipPlane.w

    const renderer = this.renderer
    const previousTarget = renderer.getRenderTarget()
    const previousXR = renderer.xr.enabled
    const previousShadowMap = renderer.shadowMap.autoUpdate
    renderer.xr.enabled = false
    renderer.shadowMap.autoUpdate = false

    this.mesh.visible = false
    for (const obj of hidden) {
      if (!obj) continue
      obj.userData._wasVisible = obj.visible
      obj.visible = false
    }
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(this.scene, virtualCamera)
    for (const obj of hidden) {
      if (!obj) continue
      obj.visible = obj.userData._wasVisible !== false
    }
    this.mesh.visible = true
    renderer.setRenderTarget(previousTarget)
    renderer.xr.enabled = previousXR
    renderer.shadowMap.autoUpdate = previousShadowMap
  }
}
