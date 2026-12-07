import * as THREE from 'three'

export function thinGeometry(geometry, maxTriangles = 12000) {
  const position = geometry.getAttribute('position')
  if (!position) return geometry
  const source = geometry.getIndex()?.array
  const triangles = (source ? source.length : position.count) / 3
  if (triangles <= maxTriangles) return geometry
  const step = Math.ceil(triangles / maxTriangles)
  const next = new Uint32Array(Math.ceil(triangles / step) * 3)
  let write = 0
  for (let triangle = 0; triangle < triangles; triangle += step) {
    const index = triangle * 3
    if (source) {
      next[write++] = source[index]
      next[write++] = source[index + 1]
      next[write++] = source[index + 2]
    } else {
      next[write++] = index
      next[write++] = index + 1
      next[write++] = index + 2
    }
  }
  const light = new THREE.BufferGeometry()
  light.setAttribute('position', position)
  const uv = geometry.getAttribute('uv')
  if (uv) light.setAttribute('uv', uv)
  light.setIndex(new THREE.BufferAttribute(next.subarray(0, write), 1))
  light.computeVertexNormals()
  return light
}

function degrade(source, keep) {
  const clone = source.clone(true)
  clone.traverse((child) => {
    if (child.isLight) {
      child.visible = false
      return
    }
    if (!child.isMesh || !child.geometry) return
    child.castShadow = false
    const index = child.geometry.getIndex()
    const position = child.geometry.getAttribute('position')
    const triangles = (index ? index.count : position.count) / 3
    child.geometry = thinGeometry(child.geometry, Math.max(8, Math.ceil(triangles * keep)))
  })
  return clone
}

// High mesh up close, thinned mesh further out, then hidden.
export function wrapLod(object, midDist = 42, farDist = 95) {
  const lod = new THREE.LOD()
  lod.position.copy(object.position)
  object.position.set(0, 0, 0)
  lod.addLevel(object, 0)
  lod.addLevel(degrade(object, 0.22), midDist)
  lod.addLevel(new THREE.Object3D(), farDist)
  return lod
}
