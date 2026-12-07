import * as THREE from 'three'

const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
WHITE.needsUpdate = true
WHITE.channel = 2

const TMP_SCALE = new THREE.Vector3()

function eachMaterial(material, fn) {
  if (!material) return
  if (Array.isArray(material)) material.forEach(fn)
  else fn(material)
}

function isLit(material) {
  return material.isMeshStandardMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial
}

function copyOrBoxUv2(geometry, repeating) {
  if (geometry.getAttribute('uv2')) return
  const uv = geometry.getAttribute('uv')
  if (uv && !repeating) {
    geometry.setAttribute('uv2', uv.clone())
    return
  }
  geometry.computeBoundingBox()
  const min = geometry.boundingBox.min
  const max = geometry.boundingBox.max
  const sx = Math.max(1e-4, max.x - min.x)
  const sy = Math.max(1e-4, max.y - min.y)
  const sz = Math.max(1e-4, max.z - min.z)
  const pos = geometry.attributes.position
  const nrm = geometry.attributes.normal
  const data = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const nx = nrm ? Math.abs(nrm.getX(i)) : 0
    const ny = nrm ? Math.abs(nrm.getY(i)) : 1
    const nz = nrm ? Math.abs(nrm.getZ(i)) : 0
    let u
    let v
    if (ny >= nx && ny >= nz) {
      u = (x - min.x) / sx
      v = (z - min.z) / sz
    } else if (nx >= ny && nx >= nz) {
      u = (z - min.z) / sz
      v = (y - min.y) / sy
    } else {
      u = (x - min.x) / sx
      v = (y - min.y) / sy
    }
    data[i * 2] = u
    data[i * 2 + 1] = v
  }
  geometry.setAttribute('uv2', new THREE.BufferAttribute(data, 2))
}

function repeatingMap(material) {
  const map = material.map
  return map && (map.wrapS === THREE.RepeatWrapping || map.wrapT === THREE.RepeatWrapping)
}

function bakeSize(mesh) {
  mesh.geometry.computeBoundingSphere?.()
  const radius = mesh.geometry.boundingSphere?.radius || 1
  mesh.getWorldScale(TMP_SCALE)
  const worldR = radius * Math.max(TMP_SCALE.x, TMP_SCALE.y, TMP_SCALE.z)
  if (worldR > 80) return 1024
  if (worldR > 8) return 512
  return 256
}

function makeBaker(source) {
  const baker = source.clone()
  baker.lightMap = WHITE
  baker.lightMapIntensity = 0
  baker.fog = false
  baker.side = THREE.DoubleSide
  baker.customProgramCacheKey = () => `uv-light-bake|${source.uuid}`
  baker.onBeforeCompile = (shader, glRenderer) => {
    source.onBeforeCompile?.(shader, glRenderer)
    shader.vertexShader = shader.vertexShader.replace(
      'gl_Position = projectionMatrix * mvPosition;',
      'gl_Position = vec4(vLightMapUv * 2.0 - 1.0, 0.0, 1.0);',
    )
  }
  return baker
}

function toUnlit(baked, source) {
  baked.channel = 2
  return new THREE.MeshBasicMaterial({
    map: baked,
    color: 0xffffff,
    fog: true,
    side: source.side,
    transparent: source.transparent,
    opacity: source.opacity,
    alphaTest: source.alphaTest,
    depthWrite: source.depthWrite,
    toneMapped: true,
  })
}

function collectMeshes(scene) {
  const meshes = []
  scene.traverse((node) => {
    if (!node.isMesh || !node.geometry?.attributes.position) return
    if (node.material?.visible === false) return
    let lit = false
    eachMaterial(node.material, (mat) => { if (isLit(mat)) lit = true })
    if (lit) meshes.push(node)
  })
  return meshes
}

// Draw the current lighting and shadow into each mesh's UV, then switch to unlit.
export function bakeStaticLighting(renderer, scene, camera) {
  const meshes = collectMeshes(scene)
  if (!meshes.length) return

  const hidden = []
  scene.traverse((node) => {
    if (node.isMesh || node.isSprite || node.isPoints || node.isLine) {
      hidden.push([node, node.visible])
    }
  })

  const prev = {
    tone: renderer.toneMapping,
    output: renderer.outputColorSpace,
    target: renderer.getRenderTarget(),
    autoClear: renderer.autoClear,
    background: scene.background,
    fog: scene.fog,
    shadow: renderer.shadowMap.enabled,
  }
  scene.background = null
  scene.fog = null
  renderer.toneMapping = THREE.NoToneMapping
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.autoClear = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false

  const pixelsBySize = new Map()
  const rts = new Map()

  for (const mesh of meshes) {
    const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    if (!source || !isLit(source)) continue
    copyOrBoxUv2(mesh.geometry, repeatingMap(source))
    const size = bakeSize(mesh)
    let rt = rts.get(size)
    if (!rt) {
      rt = new THREE.WebGLRenderTarget(size, size, {
        type: THREE.UnsignedByteType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      })
      rt.texture.colorSpace = THREE.LinearSRGBColorSpace
      rt.texture.flipY = false
      rts.set(size, rt)
    }
    if (!pixelsBySize.has(size)) pixelsBySize.set(size, new Uint8Array(size * size * 4))

    const bakers = Array.isArray(mesh.material)
      ? mesh.material.map((mat) => (isLit(mat) ? makeBaker(mat) : mat))
      : makeBaker(source)
    const original = mesh.material
    const received = mesh.receiveShadow
    mesh.material = bakers
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    for (const [node] of hidden) node.visible = node === mesh
    mesh.visible = true

    renderer.setRenderTarget(rt)
    renderer.setClearColor(0x000000, 1)
    renderer.render(scene, camera)

    const pixels = pixelsBySize.get(size)
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels)
    const baked = new THREE.DataTexture(pixels.slice(), size, size, THREE.RGBAFormat)
    baked.needsUpdate = true
    baked.flipY = false
    baked.colorSpace = THREE.LinearSRGBColorSpace
    baked.magFilter = THREE.LinearFilter
    baked.minFilter = THREE.LinearMipmapLinearFilter
    baked.generateMipmaps = true
    baked.channel = 2

    eachMaterial(bakers, (mat) => {
      if (mat !== source && mat.isMaterial && mat.customProgramCacheKey) mat.dispose()
    })
    mesh.receiveShadow = received
    if (Array.isArray(original)) {
      mesh.material = original.map((mat) => (isLit(mat) ? toUnlit(baked, mat) : mat))
    } else {
      mesh.material = toUnlit(baked, source)
    }
    mesh.castShadow = false
    mesh.receiveShadow = false
  }

  for (const [node, vis] of hidden) node.visible = vis
  for (const rt of rts.values()) rt.dispose()

  renderer.setRenderTarget(prev.target)
  renderer.toneMapping = prev.tone
  renderer.outputColorSpace = prev.output
  renderer.autoClear = prev.autoClear
  renderer.shadowMap.enabled = false
  renderer.shadowMap.autoUpdate = false
  scene.background = prev.background
  scene.fog = prev.fog

  scene.traverse((node) => {
    if (node.isLight) node.visible = false
  })
}
