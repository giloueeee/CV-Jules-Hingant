import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import duneUrl from './assets/dunes.bin?url'
import desertModelUrl from '../3d_models/Desert/untitled.fbx?url'
import mountainHeightUrl from './assets/mountains/height.bin?url'
import mountainAlbedoUrl from './assets/mountains/albedo.webp?url'
import mountainNormalUrl from './assets/mountains/normal.png?url'
import mountainRoughUrl from './assets/mountains/roughness.png?url'
import mountainAlbedoMidUrl from './assets/mountains/albedo-mid.webp?url'
import mountainNormalMidUrl from './assets/mountains/normal-mid.png?url'
import mountainRoughMidUrl from './assets/mountains/roughness-mid.png?url'
import mountainAlbedoFarUrl from './assets/mountains/albedo-far.webp?url'
import mountainNormalFarUrl from './assets/mountains/normal-far.png?url'
import mountainRoughFarUrl from './assets/mountains/roughness-far.png?url'
import {
  CHAIN_SKIRT,
  CHAIN_TOP,
  CLIFF_DROP,
  CLIFF_X,
  GROUND_DETAIL,
  GROUND_DETAIL_FADE,
  GROUND_DETAIL_MID,
  REACH,
  TOP,
  chainDistance,
  court,
  desert,
  mountainGrid,
  textureCap,
  sandNorth,
  sandSouth,
} from './layout.js'
import { capTexture } from './props.js'

const TAU = Math.PI * 2
const DUNE_EDGE = CLIFF_X - 22
// Baked dune field on the flat ground. Relief scales the file, the fraction keeps the old plateau height.
const DUNE_RELIEF = 0.55
const PLATEAU_DUNE = 0.45
const BASIN_Y = -CLIFF_DROP
const SUN_DIRECTION = new THREE.Vector3(50, 24, -78).normalize()

export const HORIZON = 0xdfba88
export const sunPosition = SUN_DIRECTION.clone().multiplyScalar(86)

// ---------------------------------------------------------------- noise

function hash(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453
  return n - Math.floor(n)
}

// Smooth value noise. With a period it tiles over the unit square.
function noise(x, y, period = 0) {
  const px = period ? x * period : x
  const py = period ? y * period : y
  const x0 = Math.floor(px)
  const y0 = Math.floor(py)
  const fx = px - x0
  const fy = py - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const wrap = period ? (i) => ((i % period) + period) % period : (i) => i
  const a = hash(wrap(x0), wrap(y0))
  const b = hash(wrap(x0 + 1), wrap(y0))
  const c = hash(wrap(x0), wrap(y0 + 1))
  const d = hash(wrap(x0 + 1), wrap(y0 + 1))
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function fbm(x, y) {
  return noise(x, y) * 0.55 + noise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + noise(x * 4.3 + 9.1, y * 4.3 + 3.7) * 0.15
}

// ---------------------------------------------------------------- sand

function makeSandTextures() {
  const size = 512
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = size
  colorCanvas.height = size
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true })
  const colorImage = colorCtx.createImageData(size, size)

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size
      const v = y / size
      const broad = noise(u, v, 3)
      const grain = noise(u, v, 28) * 0.65 + noise(u, v, 64) * 0.35
      const ripple = Math.sin((u * 18 + noise(u, v, 6) * 2) * Math.PI * 2) * 0.5 + 0.5
      const tone = broad * 0.45 + grain * 0.4 + ripple * 0.15
      const index = (y * size + x) * 4
      colorImage.data[index] = 186 + tone * 48
      colorImage.data[index + 1] = 152 + tone * 36
      colorImage.data[index + 2] = 96 + tone * 22
      colorImage.data[index + 3] = 255
    }
  }
  colorCtx.putImageData(colorImage, 0, 0)

  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 1
  return { map }
}

// World-space UVs so every sand surface shares one texture scale.
// ---------------------------------------------------------------- sky

function glowTexture(stops) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function buildSky() {
  const sky = new THREE.Group()
  const geo = new THREE.SphereGeometry(520, 32, 20)
  const position = geo.attributes.position
  const horizon = new THREE.Color(HORIZON)
  const middle = new THREE.Color(0xd0c0a0)
  const zenith = new THREE.Color(0xa6b3ba)
  const color = new Float32Array(position.count * 3)
  const tone = new THREE.Color()
  for (let i = 0; i < position.count; i += 1) {
    const height = Math.max(0, position.getY(i) / 520)
    if (height < 0.35) tone.copy(horizon).lerp(middle, (height / 0.35) ** 0.8)
    else tone.copy(middle).lerp(zenith, Math.min(1, (height - 0.35) / 0.65))
    tone.toArray(color, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3))
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  }))
  dome.renderOrder = -10
  sky.add(dome)

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture([
      [0, 'rgba(255,251,238,1)'],
      [0.07, 'rgba(255,246,224,1)'],
      [0.14, 'rgba(255,232,192,0.55)'],
      [0.38, 'rgba(255,214,150,0.16)'],
      [1, 'rgba(255,214,150,0)'],
    ]),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }))
  glow.position.copy(SUN_DIRECTION).multiplyScalar(480)
  glow.scale.setScalar(210)
  glow.renderOrder = -9
  sky.add(glow)

  // Arrakis has two moons.
  for (const [direction, size, tint] of [
    [new THREE.Vector3(0.62, 0.52, -0.58), 30, 'rgba(238,234,224,'],
    [new THREE.Vector3(-0.74, 0.34, 0.58), 17, 'rgba(222,216,206,'],
  ]) {
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture([
        [0, `${tint}0.92)`],
        [0.62, `${tint}0.86)`],
        [0.7, `${tint}0.18)`],
        [1, `${tint}0)`],
      ]),
      depthWrite: false,
      fog: false,
    }))
    moon.position.copy(direction.normalize()).multiplyScalar(470)
    moon.scale.setScalar(size)
    moon.renderOrder = -9
    sky.add(moon)
  }
  return sky
}

// ---------------------------------------------------------------- dust

function buildDust() {
  const count = 90
  const spread = { x: 64, y: 12, z: 64 }
  const offsets = new Float32Array(count * 3)
  for (let i = 0; i < count; i += 1) {
    offsets[i * 3] = (Math.random() - 0.5) * spread.x
    offsets[i * 3 + 1] = Math.random() * spread.y - 2
    offsets[i * 3 + 2] = (Math.random() - 0.5) * spread.z
  }
  const geo = new THREE.BufferGeometry()
  const positions = new Float32Array(offsets)
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    map: glowTexture([
      [0, 'rgba(255,240,210,0.9)'],
      [0.45, 'rgba(255,232,196,0.35)'],
      [1, 'rgba(255,232,196,0)'],
    ]),
    size: 0.16,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  }))
  points.frustumCulled = false

  function update(time, dt, camera) {
    for (let i = 0; i < count; i += 1) {
      const sway = Math.sin(time * 0.6 + i) * 0.25
      offsets[i * 3] += (1.1 + (i % 5) * 0.12) * dt
      offsets[i * 3 + 1] += sway * dt
      offsets[i * 3 + 2] += (0.35 + (i % 3) * 0.1) * dt
      if (offsets[i * 3] > spread.x / 2) offsets[i * 3] -= spread.x
      if (offsets[i * 3 + 2] > spread.z / 2) offsets[i * 3 + 2] -= spread.z
      positions[i * 3] = camera.position.x + offsets[i * 3]
      positions[i * 3 + 1] = camera.position.y + offsets[i * 3 + 1] * 0.7
      positions[i * 3 + 2] = camera.position.z + offsets[i * 3 + 2]
    }
    geo.attributes.position.needsUpdate = true
  }
  return { points, update }
}

// ---------------------------------------------------------------- terrain

export function createTerrain(scene, manager, options = {}) {
  const { map } = makeSandTextures()

  const sky = buildSky()
  scene.add(sky)
  const dust = buildDust()
  scene.add(dust.points)

  let updateGroundDetail = () => {}
  let surfaceAt = () => null
  const mountainLods = []
  const desertMeshes = []
  let basinAt = () => null
  let plateauSample = null
  let flatMesh = null

  // A building footprint: rock inside its walls and under its roof is hidden.
  let cut = null
  const blankCut = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat)
  blankCut.needsUpdate = true
  const cutUniforms = {
    cutOn: { value: 0 },
    cutMap: { value: blankCut },
    cutCenter: { value: new THREE.Vector2() },
    cutAxis: { value: new THREE.Vector2(1, 0) },
    cutMin: { value: new THREE.Vector2() },
    cutSize: { value: new THREE.Vector2(1, 1) },
    cutFloor: { value: 0 },
    cutTop: { value: 1 },
  }

  function applyCut() {
    if (!cut || surfaceAt(cut.x, cut.z) == null) return
    cut.floor = surfaceAt(cut.x, cut.z)
    const texture = new THREE.DataTexture(cut.code, cut.cols, cut.rows, THREE.RedFormat)
    texture.magFilter = THREE.LinearFilter
    texture.minFilter = THREE.LinearFilter
    texture.unpackAlignment = 1
    texture.needsUpdate = true
    cutUniforms.cutMap.value = texture
    cutUniforms.cutCenter.value.set(cut.x, cut.z)
    cutUniforms.cutAxis.value.set(Math.cos(cut.yaw), Math.sin(cut.yaw))
    cutUniforms.cutMin.value.set(cut.minX, cut.minZ)
    cutUniforms.cutSize.value.set(cut.cols * cut.cell, cut.rows * cut.cell)
    cutUniforms.cutFloor.value = cut.floor
    cutUniforms.cutTop.value = cut.maxY
    cutUniforms.cutOn.value = 1
  }

  // Inside the building the ground is its floor, unless the rock rises over the roof.
  function carvedHeight(x, z, y) {
    if (y == null || !cut || cut.floor == null) return y
    const k = cut.indexAt(x, z)
    if (k < 0 || !cut.code[k]) return y
    if (y - cut.floor >= cut.lidAt(k)) return y
    return cut.floor + cut.walk[k]
  }

  // Horizontal distance from a point to the mountain footprint. Zero when the
  // player is standing on it. Height is ignored. The mirrored tile can be yawed.
  function toGridLocal(x, z) {
    const cos = Math.cos(mountainGrid.rotation)
    const sin = Math.sin(mountainGrid.rotation)
    const dx = x - mountainGrid.x
    const dz = z - mountainGrid.z
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
  }

  function seamSide(localX, localZ) {
    const yaw = mountainGrid.copyYaw || 0
    const halfX = mountainGrid.columns * mountainGrid.tileWidth / 2
    const ca = Math.cos(yaw / 2)
    const sa = Math.sin(yaw / 2)
    return ca * localZ - sa * (localX + halfX)
  }

  function onMountainFootprint(x, z) {
    const halfX = mountainGrid.columns * mountainGrid.tileWidth / 2
    const halfZ = mountainGrid.rows * mountainGrid.tileDepth / 2
    const p = toGridLocal(x, z)
    const mainMinZ = mountainGrid.rows > 1 ? 0 : -halfZ
    const yaw = mountainGrid.copyYaw || 0
    if (Math.abs(p.x) <= halfX + 0.05 && p.z >= mainMinZ - 0.05 && p.z <= halfZ + 0.05) {
      if (!yaw || mountainGrid.rows < 2 || seamSide(p.x, p.z) >= -0.05) return true
    }
    if (!yaw || mountainGrid.rows < 2) return false
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const hingeX = -halfX
    const dx = p.x - hingeX
    const ux = hingeX + dx * c + p.z * s
    const uz = -dx * s + p.z * c
    if (Math.abs(ux) > halfX + 0.05 || uz < -halfZ - 0.05 || uz > 0.05) return false
    return seamSide(p.x, p.z) <= 0.05
  }

  function distanceToMountain(x, z) {
    if (onMountainFootprint(x, z)) return 0
    const halfX = mountainGrid.columns * mountainGrid.tileWidth / 2
    const halfZ = mountainGrid.rows * mountainGrid.tileDepth / 2
    const p = toGridLocal(x, z)
    const pastX = Math.abs(p.x) - halfX
    const pastZ = Math.abs(p.z) - halfZ
    return Math.hypot(Math.max(pastX, 0), Math.max(pastZ, 0))
  }

  addDesertModel()
  loadPlateauDunes()
  addMountains()

  function gridSegments(width, depth) {
    const cap = Math.max(1, desert.segments)
    const long = Math.max(width, depth, 1)
    const along = Math.min(cap, Math.max(1, Math.round(long)))
    const across = Math.max(1, Math.round(along * Math.min(width, depth) / long))
    return width >= depth ? [along, across] : [across, along]
  }

  function addDesertModel() {
    const material = new THREE.MeshStandardMaterial({
      map,
      color: 0xf2d7b0,
      roughness: 0.94,
      metalness: 0,
      side: THREE.DoubleSide,
    })
    addFlatDesert(material)
    new FBXLoader(manager).load(desertModelUrl, (root) => {
      let geometry = null
      root.traverse((child) => {
        if (child.isMesh && !geometry) geometry = child.geometry
      })
      if (!geometry) return
      geometry.computeBoundingBox()
      const box = geometry.boundingBox
      const size = box.getSize(new THREE.Vector3())
      const span = Math.max(size.x, size.z) || 1
      const fit = 360 / span
      geometry.scale(fit, fit, fit)
      geometry.computeBoundingBox()
      const fitted = geometry.boundingBox
      const fittedSize = fitted.getSize(new THREE.Vector3())
      const position = geometry.attributes.position
      const uv = new Float32Array(position.count * 2)
      for (let i = 0; i < position.count; i += 1) {
        uv[i * 2] = position.getX(i) / 7
        uv[i * 2 + 1] = position.getZ(i) / 7
      }
      geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      geometry.computeVertexNormals()
      const north = sandNorth() + 80
      const south = sandSouth() - 80
      const xStart = Math.min(DUNE_EDGE - 560, court.x - REACH)
      const xStop = court.x + REACH
      const overlap = Math.min(fittedSize.x, fittedSize.z) * 0.12
      const stepX = fittedSize.x - overlap
      const stepZ = fittedSize.z - overlap
      // Keep the crests inside the basin. Anything taller is sunk below the floor.
      const crest = 12
      const sink = Math.max(0, fittedSize.y - crest)
      const baseY = BASIN_Y - fitted.min.y - sink
      const meshes = []
      let col = 0
      let xEnd = xStart
      let zEnd = south
      for (let x = xStart; x < xStop; x += stepX) {
        let row = 0
        for (let z = south; z < north - 1; z += stepZ) {
          const flipX = col % 2 === 1
          const flipZ = row % 2 === 1
          const mesh = new THREE.Mesh(geometry, material)
          mesh.userData.desert = true
          mesh.scale.set(flipX ? -1 : 1, 1, flipZ ? -1 : 1)
          mesh.position.set(
            flipX ? x + fitted.max.x : x - fitted.min.x,
            baseY,
            flipZ ? z + fitted.max.z : z - fitted.min.z,
          )
          trimOnMountain(mesh)
          scene.add(mesh)
          meshes.push(mesh)
          desertMeshes.push(mesh)
          row += 1
          zEnd = Math.max(zEnd, z + fittedSize.z)
        }
        col += 1
        xEnd = Math.max(xEnd, Math.min(x + fittedSize.x, xStop))
      }
      rememberDunes(meshes, xStart, south, xEnd, zEnd)
    })
  }

  // Flat desert east of the rise, with a hole where the mountain stands.
  function addFlatDesert(material) {
    const west = CLIFF_X - 1
    const east = court.x + REACH
    const north = sandNorth()
    const south = sandSouth()
    const width = east - west
    const depth = north - south
    const [cols, rows] = gridSegments(width, depth)
    const geo = new THREE.PlaneGeometry(width, depth, cols, rows)
    geo.rotateX(-Math.PI / 2)
    geo.translate((west + east) / 2, BASIN_Y, (north + south) / 2)
    const position = geo.attributes.position
    const uv = new Float32Array(position.count * 2)
    for (let i = 0; i < position.count; i += 1) {
      uv[i * 2] = position.getX(i) / 7
      uv[i * 2 + 1] = position.getZ(i) / 7
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    const kept = []
    const index = geo.index.array
    for (let i = 0; i < index.length; i += 6) {
      let cx = 0
      let cz = 0
      for (const corner of [index[i], index[i + 1], index[i + 2]]) {
        cx += position.getX(corner)
        cz += position.getZ(corner)
      }
      if (distanceToMountain(cx / 3, cz / 3) === 0) continue
      kept.push(index[i], index[i + 1], index[i + 2], index[i + 3], index[i + 4], index[i + 5])
    }
    geo.setIndex(kept)
    geo.computeVertexNormals()
    flatMesh = new THREE.Mesh(geo, material)
    flatMesh.userData.desert = true
    desertMeshes.push(flatMesh)
    scene.add(flatMesh)
    applyPlateauDunes()
  }

  function loadPlateauDunes() {
    new THREE.FileLoader(manager).setResponseType('arraybuffer').load(duneUrl, (buffer) => {
      const header = new Float32Array(buffer, 0, 5)
      const cols = header[0]
      const rows = header[1]
      const tileW = header[2]
      const tileD = header[3]
      const relief = header[4]
      const heights = new Uint16Array(buffer, 20, (cols + 1) * (rows + 1))
      plateauSample = (x, z) => {
        const u = ((x % tileW) + tileW) % tileW / tileW * cols
        const v = ((z % tileD) + tileD) % tileD / tileD * rows
        const x0 = Math.floor(u)
        const y0 = Math.floor(v)
        const x1 = (x0 + 1) % (cols + 1)
        const y1 = (y0 + 1) % (rows + 1)
        const tx = u - x0
        const ty = v - y0
        const at = (ix, iy) => heights[iy * (cols + 1) + ix] / 65535
        const row0 = at(x0, y0) * (1 - tx) + at(x1, y0) * tx
        const row1 = at(x0, y1) * (1 - tx) + at(x1, y1) * tx
        return (row0 * (1 - ty) + row1 * ty) * relief * DUNE_RELIEF * PLATEAU_DUNE
      }
      applyPlateauDunes()
    })
  }

  function applyPlateauDunes() {
    if (!plateauSample || !flatMesh) return
    const position = flatMesh.geometry.attributes.position
    for (let i = 0; i < position.count; i += 1) {
      position.setY(i, BASIN_Y + plateauSample(position.getX(i), position.getZ(i)))
    }
    position.needsUpdate = true
    flatMesh.geometry.computeVertexNormals()
  }

  // Drop the part of a dune tile that sits on the mountain.
  function trimOnMountain(mesh) {
    const sourceGeo = mesh.geometry
    if (!sourceGeo.index) return
    mesh.updateMatrixWorld()
    const source = sourceGeo.index.array
    const point = new THREE.Vector3()
    const onMountain = (i) => {
      let cx = 0
      let cz = 0
      for (let k = 0; k < 3; k += 1) {
        point.fromBufferAttribute(sourceGeo.attributes.position, source[i + k])
        mesh.localToWorld(point)
        cx += point.x
        cz += point.z
      }
      return distanceToMountain(cx / 3, cz / 3) === 0
    }
    let dropped = false
    for (let i = 0; i < source.length; i += 3) {
      if (onMountain(i)) {
        dropped = true
        break
      }
    }
    if (!dropped) return
    const owned = sourceGeo.clone()
    mesh.geometry = owned
    const kept = []
    for (let i = 0; i < source.length; i += 3) {
      if (onMountain(i)) continue
      kept.push(source[i], source[i + 1], source[i + 2])
    }
    owned.setIndex(kept)
    owned.computeVertexNormals()
  }

  // Surface height underfoot. The vertex nearest each cell centre, then a
  // smooth blend, so a crest in the same cell does not yank the player up.
  function rememberDunes(meshes, x0, z0, x1, z1) {
    const cell = 2
    const cols = Math.ceil((x1 - x0) / cell) + 1
    const rows = Math.ceil((z1 - z0) / cell) + 1
    const grid = new Float32Array(cols * rows)
    const nearest = new Float32Array(cols * rows)
    grid.fill(NaN)
    nearest.fill(Infinity)
    const point = new THREE.Vector3()
    for (const mesh of meshes) {
      mesh.updateMatrixWorld()
      const position = mesh.geometry.attributes.position
      for (let i = 0; i < position.count; i += 1) {
        point.fromBufferAttribute(position, i)
        mesh.localToWorld(point)
        const cx = Math.floor((point.x - x0) / cell)
        const cz = Math.floor((point.z - z0) / cell)
        if (cx < 0 || cz < 0 || cx >= cols || cz >= rows) continue
        const index = cz * cols + cx
        const dx = point.x - (x0 + (cx + 0.5) * cell)
        const dz = point.z - (z0 + (cz + 0.5) * cell)
        const dist = dx * dx + dz * dz
        if (dist < nearest[index]) {
          nearest[index] = dist
          grid[index] = Math.max(BASIN_Y, point.y)
        }
      }
    }
    for (let pass = 0; pass < 3; pass += 1) {
      const copy = grid.slice()
      for (let cz = 0; cz < rows; cz += 1) {
        for (let cx = 0; cx < cols; cx += 1) {
          const index = cz * cols + cx
          if (Number.isFinite(copy[index])) continue
          let sum = 0
          let count = 0
          for (let oz = -1; oz <= 1; oz += 1) {
            for (let ox = -1; ox <= 1; ox += 1) {
              const nx = cx + ox
              const nz = cz + oz
              if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue
              const sample = copy[nz * cols + nx]
              if (!Number.isFinite(sample)) continue
              sum += sample
              count += 1
            }
          }
          if (count > 0) grid[index] = sum / count
        }
      }
    }
    const at = (cx, cz) => {
      if (cx < 0 || cz < 0 || cx >= cols || cz >= rows) return null
      const y = grid[cz * cols + cx]
      return Number.isFinite(y) ? y : null
    }
    basinAt = (x, z) => {
      if (x < x0 || z < z0 || x > x1 || z > z1) return null
      const gx = (x - x0) / cell - 0.5
      const gz = (z - z0) / cell - 0.5
      const ix = Math.floor(gx)
      const iz = Math.floor(gz)
      const tx = gx - ix
      const tz = gz - iz
      const y00 = at(ix, iz)
      const y10 = at(ix + 1, iz)
      const y01 = at(ix, iz + 1)
      const y11 = at(ix + 1, iz + 1)
      let sum = 0
      let weight = 0
      const add = (y, w) => {
        if (y == null || w <= 0) return
        sum += y * w
        weight += w
      }
      add(y00, (1 - tx) * (1 - tz))
      add(y10, tx * (1 - tz))
      add(y01, (1 - tx) * tz)
      add(y11, tx * tz)
      return weight > 0 ? sum / weight : null
    }
  }

  function addMountains() {
    const dress = (texture, colorSpace, max) => {
      texture.colorSpace = colorSpace
      texture.wrapS = THREE.ClampToEdgeWrapping
      texture.wrapT = THREE.ClampToEdgeWrapping
      texture.anisotropy = 1
      texture.generateMipmaps = true
      texture.minFilter = THREE.LinearMipmapLinearFilter
      return capTexture(texture, max)
    }
    const coarseLoader = new THREE.TextureLoader(manager)
    const coarse = {
      albedo: dress(coarseLoader.load(mountainAlbedoFarUrl), THREE.SRGBColorSpace, textureCap.mountainFar),
      normal: dress(coarseLoader.load(mountainNormalFarUrl), THREE.NoColorSpace, textureCap.mountainFar),
      rough: dress(coarseLoader.load(mountainRoughFarUrl), THREE.NoColorSpace, textureCap.mountainFar),
    }
    const mid = {
      albedo: dress(coarseLoader.load(mountainAlbedoMidUrl), THREE.SRGBColorSpace, textureCap.mountainMid),
      normal: dress(coarseLoader.load(mountainNormalMidUrl), THREE.NoColorSpace, textureCap.mountainMid),
      rough: dress(coarseLoader.load(mountainRoughMidUrl), THREE.NoColorSpace, textureCap.mountainMid),
    }
    const blank = (bytes, colorSpace) => {
      const texture = new THREE.DataTexture(bytes, 1, 1)
      texture.colorSpace = colorSpace
      texture.needsUpdate = true
      return texture
    }
    const detailUniforms = {
      detailMap: { value: blank(new Uint8Array([255, 255, 255, 255]), THREE.SRGBColorSpace) },
      detailNormalMap: { value: blank(new Uint8Array([128, 128, 255, 255]), THREE.NoColorSpace) },
      detailRoughnessMap: { value: blank(new Uint8Array([255, 255, 255, 255]), THREE.NoColorSpace) },
      detailNear: { value: 0 },
      groundDetail: { value: GROUND_DETAIL },
      groundDetailMid: { value: GROUND_DETAIL_MID },
      groundDetailFade: { value: GROUND_DETAIL_FADE },
      midMap: { value: mid.albedo },
      midNormalMap: { value: mid.normal },
      midRoughnessMap: { value: mid.rough },
    }
    const detailBlank = {
      albedo: detailUniforms.detailMap.value,
      normal: detailUniforms.detailNormalMap.value,
      rough: detailUniforms.detailRoughnessMap.value,
    }
    const material = new THREE.MeshStandardMaterial({
      map: coarse.albedo,
      normalMap: coarse.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: coarse.rough,
      roughness: 1,
      metalness: 0,
    })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.detailMap = detailUniforms.detailMap
      shader.uniforms.detailNormalMap = detailUniforms.detailNormalMap
      shader.uniforms.detailRoughnessMap = detailUniforms.detailRoughnessMap
      shader.uniforms.detailNear = detailUniforms.detailNear
      shader.uniforms.groundDetail = detailUniforms.groundDetail
      shader.uniforms.groundDetailMid = detailUniforms.groundDetailMid
      shader.uniforms.groundDetailFade = detailUniforms.groundDetailFade
      shader.uniforms.midMap = detailUniforms.midMap
      shader.uniforms.midNormalMap = detailUniforms.midNormalMap
      shader.uniforms.midRoughnessMap = detailUniforms.midRoughnessMap
      Object.assign(shader.uniforms, cutUniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGroundWorld;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vGroundWorld;
uniform sampler2D detailMap;
uniform sampler2D detailNormalMap;
uniform sampler2D detailRoughnessMap;
uniform sampler2D midMap;
uniform sampler2D midNormalMap;
uniform sampler2D midRoughnessMap;
uniform float detailNear;
uniform float groundDetail;
uniform float groundDetailMid;
uniform float groundDetailFade;
uniform float cutOn;
uniform sampler2D cutMap;
uniform vec2 cutCenter;
uniform vec2 cutAxis;
uniform vec2 cutMin;
uniform vec2 cutSize;
uniform float cutFloor;
uniform float cutTop;
float closeW;
float farW;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (cutOn > 0.5) {
  vec2 cd = vGroundWorld.xz - cutCenter;
  vec2 cl = vec2(cd.x * cutAxis.x - cd.y * cutAxis.y, cd.x * cutAxis.y + cd.y * cutAxis.x);
  vec2 cuv = (cl - cutMin) / cutSize;
  if (cuv.x > 0.0 && cuv.y > 0.0 && cuv.x < 1.0 && cuv.y < 1.0) {
    float code = texture2D(cutMap, cuv).r * 255.0;
    float lid = code > 254.5 ? 1e4 : max(0.0, (code - 1.0) / 253.0) * cutTop;
    float above = vGroundWorld.y - cutFloor;
    if (above > 0.02 && above < lid) discard;
  }
}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
float groundDist = distance(vGroundWorld.xz, cameraPosition.xz);
closeW = detailNear * (1.0 - smoothstep(groundDetail, groundDetail + 8.0, groundDist));
farW = smoothstep(groundDetailMid, groundDetailMid + groundDetailFade, groundDist);
vec3 col = diffuseColor.rgb;
if (farW < 0.998 && closeW < 0.98) {
  col = mix(col, texture2D(midMap, vMapUv).rgb, 1.0 - farW);
}
if (closeW > 0.002) {
  col = mix(col, texture2D(detailMap, vMapUv, (1.0 - closeW) * 6.0).rgb, closeW);
}
diffuseColor.rgb = col;`)
        .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
if (farW < 0.998 && closeW < 0.98) {
  mapN = mix(mapN, texture2D(midNormalMap, vNormalMapUv).xyz * 2.0 - 1.0, 1.0 - farW);
}
if (closeW > 0.002) {
  mapN = mix(mapN, texture2D(detailNormalMap, vNormalMapUv, (1.0 - closeW) * 6.0).xyz * 2.0 - 1.0, closeW);
}
mapN.xy *= normalScale;
normal = normalize(tbn * mapN);
#endif`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (farW < 0.998 && closeW < 0.98) {
  roughnessFactor = mix(roughnessFactor, roughness * texture2D(midRoughnessMap, vRoughnessMapUv).g, 1.0 - farW);
}
if (closeW > 0.002) {
  roughnessFactor = mix(roughnessFactor, roughness * texture2D(detailRoughnessMap, vRoughnessMapUv, (1.0 - closeW) * 6.0).g, closeW);
}`)
    }
    material.customProgramCacheKey = () => 'mountain-detail-tri'

    // Close maps only while standing in the close disc. Mid maps stay on.
    const DETAIL_REACH = GROUND_DETAIL + 10
    const DETAIL_RELEASE = DETAIL_REACH + 8
    let detail = null
    let detailState = 'coarse'
    let detailToken = 0

    const showDetail = (maps) => {
      detailUniforms.detailMap.value = maps.albedo
      detailUniforms.detailNormalMap.value = maps.normal
      detailUniforms.detailRoughnessMap.value = maps.rough
      detailUniforms.detailNear.value = 1
    }

    const disposeMaps = (maps) => {
      maps.albedo.dispose()
      maps.normal.dispose()
      maps.rough.dispose()
    }

    const releaseDetail = () => {
      if (detailState === 'coarse') return
      detailToken += 1
      detailState = 'coarse'
      detailUniforms.detailNear.value = 0
      detailUniforms.detailMap.value = detailBlank.albedo
      detailUniforms.detailNormalMap.value = detailBlank.normal
      detailUniforms.detailRoughnessMap.value = detailBlank.rough
      if (!detail) return
      disposeMaps(detail)
      detail = null
    }

    const requestDetail = () => {
      if (detailState === 'sharp') return
      if (detailState === 'loading') return
      detailState = 'loading'
      const token = ++detailToken
      const loader = new THREE.TextureLoader()
      const next = {}
      let left = 3
      let failed = false
      const ready = (ok) => {
        if (!ok) failed = true
        left -= 1
        if (left > 0) return
        if (failed || token !== detailToken || detailState !== 'loading') {
          disposeMaps(next)
          if (detailState === 'loading' && token === detailToken) detailState = 'coarse'
          return
        }
        detail = next
        detailState = 'sharp'
        showDetail(detail)
      }
      const loadMap = (url, colorSpace, key) => {
        next[key] = dress(loader.load(url, () => ready(true), undefined, () => ready(false)), colorSpace, textureCap.mountainClose)
      }
      loadMap(mountainAlbedoUrl, THREE.SRGBColorSpace, 'albedo')
      loadMap(mountainNormalUrl, THREE.NoColorSpace, 'normal')
      loadMap(mountainRoughUrl, THREE.NoColorSpace, 'rough')
    }

    updateGroundDetail = (camera) => {
      const away = distanceToMountain(camera.position.x, camera.position.z)
      if (away < DETAIL_REACH) requestDetail()
      else if (away > DETAIL_RELEASE) releaseDetail()
    }

    new THREE.FileLoader(manager).setResponseType('arraybuffer').load(mountainHeightUrl, (buffer) => {
      const view = new DataView(buffer)
      const cols = view.getUint16(0, true)
      const rows = view.getUint16(2, true)
      const heights = new Uint16Array(buffer, 4, cols * rows)
      const sample = (u, v) => {
        const x = Math.min(1, Math.max(0, u)) * (cols - 1)
        // The image's first row is the top; texture flipY puts v=1 there.
        const y = Math.min(1, Math.max(0, 1 - v)) * (rows - 1)
        const x0 = Math.floor(x)
        const y0 = Math.floor(y)
        const x1 = Math.min(cols - 1, x0 + 1)
        const y1 = Math.min(rows - 1, y0 + 1)
        const tx = x - x0
        const ty = y - y0
        const at = (ix, iy) => heights[iy * cols + ix] / 65535
        const a = at(x0, y0)
        const b = at(x1, y0)
        const c = at(x0, y1)
        const d = at(x1, y1)
        return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
      }

      const {
        x: originX, z: originZ, rotation, columns, rows: gridRows,
        tileWidth, tileDepth, height: peak, base, edge,
      } = mountainGrid
      const segments = options.segments ?? mountainGrid.segments
      const copyYaw = mountainGrid.copyYaw || 0
      const cos = Math.cos(rotation)
      const sin = Math.sin(rotation)
      const yawC = Math.cos(copyYaw)
      const yawS = Math.sin(copyYaw)
      const halfYaw = copyYaw / 2
      const bisC = Math.cos(halfYaw)
      const bisS = Math.sin(halfYaw)
      const spanX = columns * tileWidth
      const spanZ = gridRows * tileDepth
      const hingeX = -spanX / 2
      // Extra rows grow toward -z. The baked map sits in the last row, unflipped.
      // Extra columns grow east. The original west column stays unflipped.
      const flipTile = (index, count, axis) => (
        axis === 'x' ? index % 2 === 1 : index % 2 !== (count - 1) % 2
      )
      const twistLocal = (localX, localZ, row) => {
        if (!copyYaw || row === gridRows - 1) return { localX, localZ }
        const dx = localX - hingeX
        return {
          localX: hingeX + dx * yawC - localZ * yawS,
          localZ: dx * yawS + localZ * yawC,
        }
      }
      const untwistLocal = (localX, localZ) => {
        const dx = localX - hingeX
        return {
          localX: hingeX + dx * yawC + localZ * yawS,
          localZ: -dx * yawS + localZ * yawC,
        }
      }
      // Yellow line on the sketch: halfway between the two overlapping edges.
      const seamValue = (localX, localZ) => bisC * localZ - bisS * (localX - hingeX)
      const snapToSeam = (localX, localZ) => {
        const along = (localX - hingeX) * bisC + localZ * bisS
        return { localX: hingeX + along * bisC, localZ: along * bisS }
      }
      const clipTwisted = (twisted, extra) => {
        const s = seamValue(twisted.localX, twisted.localZ)
        if (extra ? s <= 0.02 : s >= -0.02) return twisted
        return snapToSeam(twisted.localX, twisted.localZ)
      }

      const padAt = (x, z, y) => {
        const covering = []
        for (const pad of mountainGrid.clearings) {
          const rx = pad.rx ?? pad.r
          const rz = pad.rz ?? pad.r
          if (!(rx > 0) || !(rz > 0)) continue
          const d = Math.hypot((x - pad.x) / rx, (z - pad.z) / rz)
          if (d < 1) covering.push({ pad, d })
        }
        covering.sort((a, b) => b.d - a.d)
        let result = y
        for (const { pad, d } of covering) {
          const level = pad.y ?? result
          const inner = pad.inner ?? 0.62
          if (d <= inner) {
            result = level
            continue
          }
          const u = (d - inner) / (1 - inner)
          const blend = u * u * (3 - 2 * u)
          result = level + (result - level) * blend
        }
        return result
      }

      const shape = (x, z, sampled, brim, localX = 0, localZ = 0) => {
        const brimT = Math.min(1, Math.max(0, brim))
        let y = base + sampled * peak * brimT
        if (mountainGrid.cutAtCliff && x < CLIFF_X) return 0
        if (y <= base) y = base - 0.45
        const cliffReach = mountainGrid.cliffFade ?? 0
        const floor = -CLIFF_DROP
        const sink = (s) => {
          const blend = 1 - (1 - Math.min(1, Math.max(0, s))) * (1 - Math.min(1, Math.max(0, s)))
          y = y + (floor - y) * blend
        }
        // West of the cliff, as before.
        if (cliffReach > 0 && x < CLIFF_X) sink((CLIFF_X - x) / cliffReach)
        // The same slope on the east, north, and south rims.
        if (cliffReach > 0) {
          const halfX = spanX / 2
          const halfZ = spanZ / 2
          const inset = Math.min(halfX - localX, halfZ - localZ, localZ + halfZ)
          if (inset < cliffReach) sink(1 - inset / cliffReach)
        }
        return padAt(x, z, y)
      }

      const sampleTile = (localX, localZ) => {
        const gx = localX + spanX / 2
        const gz = localZ + spanZ / 2
        if (gx < 0 || gz < 0 || gx > spanX || gz > spanZ) return null
        const col = Math.min(columns - 1, Math.floor(gx / tileWidth))
        const row = Math.min(gridRows - 1, Math.floor(gz / tileDepth))
        let u = (gx - col * tileWidth) / tileWidth
        let v = (gz - row * tileDepth) / tileDepth
        if (flipTile(col, columns, 'x')) u = 1 - u
        if (flipTile(row, gridRows, 'z')) v = 1 - v
        const brim = edge > 0 ? Math.min(
          gx / edge,
          (spanX - gx) / edge,
          gz / edge,
          (spanZ - gz) / edge,
        ) : 1
        const { x, z } = worldPoint(localX, localZ, row)
        return shape(x, z, sample(u, v), brim, localX, localZ)
      }
      const sampleWorld = (x, z) => {
        const dx = x - originX
        const dz = z - originZ
        const localX = dx * cos - dz * sin
        const localZ = dx * sin + dz * cos
        const halfX = spanX / 2
        const halfZ = spanZ / 2
        const mainMinZ = gridRows > 1 ? 0 : -halfZ
        const join = seamValue(localX, localZ)
        let y = null
        if (Math.abs(localX) <= halfX && localZ >= mainMinZ && localZ <= halfZ && join >= -0.05) {
          y = sampleTile(localX, localZ)
        }
        if (copyYaw && gridRows > 1 && join <= 0.05) {
          const u = untwistLocal(localX, localZ)
          if (Math.abs(u.localX) <= halfX && u.localZ >= -halfZ && u.localZ <= 0) {
            const extra = sampleTile(u.localX, u.localZ)
            if (extra != null) y = y == null ? extra : Math.max(y, extra)
          }
        }
        return y
      }
      const worldPoint = (localX, localZ, row = gridRows - 1) => {
        const extra = row !== gridRows - 1
        const t = clipTwisted(twistLocal(localX, localZ, row), extra)
        return {
          x: originX + t.localX * cos + t.localZ * sin,
          z: originZ - t.localX * sin + t.localZ * cos,
        }
      }
      const heightAtCenter = (x, z) => sampleWorld(x, z) ?? base
      for (const pad of mountainGrid.clearings) {
        if (!pad.match) continue
        const from = pad.match === true ? pad : pad.match
        pad.y = heightAtCenter(from.x ?? pad.x, from.z ?? pad.z) - (pad.sink || 0) + (pad.lift || 0)
      }
      const brimAt = (localX, localZ) => (edge > 0 ? Math.min(
        (localX + spanX / 2) / edge,
        (spanX / 2 - localX) / edge,
        (localZ + spanZ / 2) / edge,
        (spanZ / 2 - localZ) / edge,
      ) : 1)
      const patchMesh = (localX0, localZ0, localX1, localZ1, segs, flipU, flipV, tileX0, tileZ0, row) => {
        const positions = []
        const uvs = []
        const indices = []
        const across = segs + 1
        const mid = worldPoint((localX0 + localX1) / 2, (localZ0 + localZ1) / 2, row)
        for (let j = 0; j <= segs; j += 1) {
          for (let i = 0; i <= segs; i += 1) {
            const localX = localX0 + (localX1 - localX0) * (i / segs)
            const localZ = localZ0 + (localZ1 - localZ0) * (j / segs)
            const { x, z } = worldPoint(localX, localZ, row)
            let u = (localX - tileX0) / tileWidth
            let v = (localZ - tileZ0) / tileDepth
            if (flipU) u = 1 - u
            if (flipV) v = 1 - v
            const y = shape(x, z, sample(u, v), brimAt(localX, localZ), localX, localZ)
            positions.push(x - mid.x, y, z - mid.z)
            uvs.push(u, v)
          }
        }
        for (let j = 0; j < segs; j += 1) {
          for (let i = 0; i < segs; i += 1) {
            const at = j * across + i
            const n = at + across
            const ax = positions[at * 3]
            const az = positions[at * 3 + 2]
            const bx = positions[(at + 1) * 3]
            const bz = positions[(at + 1) * 3 + 2]
            const cx = positions[n * 3]
            const cz = positions[n * 3 + 2]
            const area = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az))
            if (area < 0.002) continue
            indices.push(at, n, at + 1, at + 1, n, n + 1)
          }
        }
        const geo = new THREE.BufferGeometry()
        if (!indices.length) return null
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
        geo.setIndex(indices)
        geo.computeVertexNormals()
        geo.computeTangents()
        const rock = new THREE.Mesh(geo, material)
        rock.userData.mountain = true
        rock.castShadow = false
        rock.receiveShadow = true
        rock.position.set(mid.x, 0, mid.z)
        return rock
      }
      const chunk = options.lite
        ? Math.max(tileWidth, tileDepth)
        : (mountainGrid.chunk ?? 50)
      const segsHigh = options.lite ? Math.min(8, segments) : 42
      const segsMid = options.lite ? 4 : 5
      const segsLow = 2
      for (let row = 0; row < gridRows; row += 1) {
        for (let col = 0; col < columns; col += 1) {
          const flipU = flipTile(col, columns, 'x')
          const flipV = flipTile(row, gridRows, 'z')
          const tileX0 = (col - (columns - 1) / 2) * tileWidth - tileWidth / 2
          const tileZ0 = (row - (gridRows - 1) / 2) * tileDepth - tileDepth / 2
          const nx = Math.max(1, Math.round(tileWidth / chunk))
          const nz = Math.max(1, Math.round(tileDepth / chunk))
          const spanChunkX = tileWidth / nx
          const spanChunkZ = tileDepth / nz
          for (let cz = 0; cz < nz; cz += 1) {
            for (let cx = 0; cx < nx; cx += 1) {
              const localX0 = tileX0 + cx * spanChunkX
              const localZ0 = tileZ0 + cz * spanChunkZ
              const localX1 = localX0 + spanChunkX
              const localZ1 = localZ0 + spanChunkZ
              const lod = new THREE.LOD()
              const mid = worldPoint((localX0 + localX1) / 2, (localZ0 + localZ1) / 2, row)
              lod.position.set(mid.x, 0, mid.z)
              const high = patchMesh(localX0, localZ0, localX1, localZ1, segsHigh, flipU, flipV, tileX0, tileZ0, row)
              const medium = patchMesh(localX0, localZ0, localX1, localZ1, segsMid, flipU, flipV, tileX0, tileZ0, row)
              const low = patchMesh(localX0, localZ0, localX1, localZ1, segsLow, flipU, flipV, tileX0, tileZ0, row)
              if (!high || !medium || !low) continue
              high.position.set(0, 0, 0)
              medium.position.set(0, 0, 0)
              low.position.set(0, 0, 0)
              lod.addLevel(high, 0)
              lod.addLevel(medium, mountainGrid.lodMid ?? 48)
              lod.addLevel(low, mountainGrid.lodFar ?? 110)
              scene.add(lod)
              mountainLods.push(lod)
            }
          }
        }
      }

      surfaceAt = (x, z) => sampleWorld(x, z)
      readHeight = (x, z) => carvedHeight(x, z, surfaceAt(x, z))
      applyCut()
    })
  }

  let readHeight = () => null

  function shapedDune(x, z) {
    const baked = basinAt(x, z)
    if (baked != null) return baked
    if (!plateauSample || distanceToMountain(x, z) === 0) return null
    return BASIN_Y + plateauSample(x, z)
  }

  let duneAt = (x, z) => shapedDune(x, z)

  // Dune tiles past the fog are invisible but still cost their triangles.
  // The flat desert is never culled: its visibility is the on/off switch.
  const cullAt = desert.cullDistance ?? 420
  function cullDunes(camera) {
    if (!cullAt || !flatMesh) return
    const allowed = flatMesh.visible
    for (const mesh of desertMeshes) {
      if (mesh === flatMesh) continue
      let box = mesh.userData.box
      if (!box) {
        mesh.updateMatrixWorld(true)
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        box = mesh.userData.box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
      }
      mesh.visible = allowed && box.distanceToPoint(camera.position) < cullAt
    }
  }

  return {
    update(time, dt, camera) {
      sky.position.copy(camera.position)
      dust.update(time, dt, camera)
      if (!options.lite) updateGroundDetail(camera)
      cullDunes(camera)
    },
    sky,
    dust: dust.points,
    heightAt(x, z) {
      return readHeight(x, z)
    },
    // The mountain surface, before any building is cut out of it.
    rockAt(x, z) {
      return surfaceAt(x, z)
    },
    duneAt(x, z) {
      return duneAt(x, z)
    },
    mountains: mountainLods,
    desert: desertMeshes,
    carve(print) {
      cut = print
      applyCut()
    },
  }
}
