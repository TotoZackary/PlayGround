import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Collapse a subtree of static meshes into one mesh per material.
 * Textured meshes, multi-material meshes, sprites, lines and excluded
 * objects are left untouched. UVs are stripped because all merged
 * materials are untextured.
 */
export function mergeStaticMeshes (root, exclude = new Set()) {
  root.updateMatrixWorld(true)
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const buckets = new Map()
  const originals = []

  root.traverse((object) => {
    if (object === root) return
    if (!object.isMesh) return
    if (exclude.has(object)) return
    const material = object.material
    if (!material || Array.isArray(material) || material.map) return
    const geometry = object.geometry
    if (!geometry || !geometry.attributes.position) return

    let geo
    try {
      geo = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    } catch {
      return
    }
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name)
    }
    if (!geo.attributes.normal) geo.computeVertexNormals()
    geo.morphAttributes = {}
    const matrix = new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld)
    geo.applyMatrix4(matrix)

    const key = material.uuid
    if (!buckets.has(key)) buckets.set(key, { material, geometries: [] })
    buckets.get(key).geometries.push(geo)
    originals.push(object)
  })

  for (const object of originals) {
    object.parent?.remove(object)
  }

  for (const { material, geometries } of buckets.values()) {
    if (geometries.length === 0) continue
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false)
    if (!merged) {
      // mergeGeometries can fail on mismatched attribute sets; add back individually
      for (const geo of geometries) {
        const mesh = new THREE.Mesh(geo, material)
        root.add(mesh)
      }
      continue
    }
    merged.deleteAttribute('uv')
    const mesh = new THREE.Mesh(merged, material)
    mesh.frustumCulled = true
    root.add(mesh)
  }
}
