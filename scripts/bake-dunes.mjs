// Rebuilds 3d_models/Desert/untitled.fbx into a compact height grid.
// The FBX is a cloud of loose triangles, so it cannot be used as a surface
// directly. This script bins its points into a regular grid, fills holes,
// fades the rim down to the lowest point and smooths the result.
//
// Output: src/assets/dunes.bin
//   Float32 x5 header: cols, rows, widthMeters, depthMeters, maxHeightMeters
//   Uint16 x ((cols + 1) * (rows + 1)) heights, 0..65535 over 0..maxHeight
//
// Run with: npm run bake
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'

globalThis.document = {
  createElementNS: () => ({ setAttribute() {}, style: {}, addEventListener() {} }),
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(root, '3d_models/Desert/untitled.fbx')
const target = resolve(root, 'src/assets/dunes.bin')

const COLS = 180
const ROWS = 180
const WIDTH_METERS = 360
const MARGIN = 12
const FILL_PASSES = 10
const SMOOTH_PASSES = 3

const buffer = readFileSync(source)
const model = new FBXLoader().parse(
  buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  '',
)
model.updateMatrixWorld(true)

let mesh = null
model.traverse((child) => {
  if (child.isMesh) mesh = child
})
if (!mesh) throw new Error('No mesh found in the desert FBX')

const scale = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)
const position = mesh.geometry.attributes.position

let minX = Infinity
let maxX = -Infinity
let minZ = Infinity
let maxZ = -Infinity
for (let i = 0; i < position.count; i += 1) {
  const x = position.getX(i)
  const z = position.getZ(i)
  if (x < minX) minX = x
  if (x > maxX) maxX = x
  if (z < minZ) minZ = z
  if (z > maxZ) maxZ = z
}

const cells = (COLS + 1) * (ROWS + 1)
const sum = new Float64Array(cells)
const count = new Uint32Array(cells)
for (let i = 0; i < position.count; i += 1) {
  const c = Math.round(((position.getX(i) - minX) / (maxX - minX)) * COLS)
  const r = Math.round(((position.getZ(i) - minZ) / (maxZ - minZ)) * ROWS)
  sum[r * (COLS + 1) + c] += position.getY(i)
  count[r * (COLS + 1) + c] += 1
}

const height = new Float32Array(cells)
for (let i = 0; i < cells; i += 1) height[i] = count[i] ? sum[i] / count[i] : Number.NaN

for (let pass = 0; pass < FILL_PASSES; pass += 1) {
  for (let r = 0; r <= ROWS; r += 1) {
    for (let c = 0; c <= COLS; c += 1) {
      const index = r * (COLS + 1) + c
      if (!Number.isNaN(height[index])) continue
      let total = 0
      let near = 0
      for (let rr = r - 1; rr <= r + 1; rr += 1) {
        for (let cc = c - 1; cc <= c + 1; cc += 1) {
          if (rr < 0 || cc < 0 || rr > ROWS || cc > COLS) continue
          const value = height[rr * (COLS + 1) + cc]
          if (Number.isNaN(value)) continue
          total += value
          near += 1
        }
      }
      if (near) height[index] = total / near
    }
  }
}
for (let i = 0; i < cells; i += 1) if (Number.isNaN(height[i])) height[i] = 0

let low = Infinity
for (let i = 0; i < cells; i += 1) if (height[i] < low) low = height[i]

for (let r = 0; r <= ROWS; r += 1) {
  for (let c = 0; c <= COLS; c += 1) {
    const edge = Math.min(r, c, ROWS - r, COLS - c)
    if (edge >= MARGIN) continue
    const index = r * (COLS + 1) + c
    height[index] = low + (height[index] - low) * (edge / MARGIN)
  }
}

const scratch = new Float32Array(cells)
for (let pass = 0; pass < SMOOTH_PASSES; pass += 1) {
  for (let r = 0; r <= ROWS; r += 1) {
    for (let c = 0; c <= COLS; c += 1) {
      let total = 0
      let near = 0
      for (let rr = r - 1; rr <= r + 1; rr += 1) {
        for (let cc = c - 1; cc <= c + 1; cc += 1) {
          if (rr < 0 || cc < 0 || rr > ROWS || cc > COLS) continue
          total += height[rr * (COLS + 1) + cc]
          near += 1
        }
      }
      scratch[r * (COLS + 1) + c] = total / near
    }
  }
  height.set(scratch)
}

const widthWorld = (maxX - minX) * scale.x
const depthWorld = (maxZ - minZ) * scale.z
const k = WIDTH_METERS / Math.max(widthWorld, depthWorld)
const widthMeters = widthWorld * k
const depthMeters = depthWorld * k

let maxHeight = 0
const meters = new Float32Array(cells)
for (let i = 0; i < cells; i += 1) {
  meters[i] = (height[i] - low) * scale.y * k
  if (meters[i] > maxHeight) maxHeight = meters[i]
}

const header = new Float32Array([COLS, ROWS, widthMeters, depthMeters, maxHeight])
const body = new Uint16Array(cells)
for (let i = 0; i < cells; i += 1) body[i] = Math.round((meters[i] / maxHeight) * 65535)

const out = new Uint8Array(header.byteLength + body.byteLength)
out.set(new Uint8Array(header.buffer), 0)
out.set(new Uint8Array(body.buffer), header.byteLength)
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, out)

console.log(`dunes.bin: ${COLS + 1}x${ROWS + 1}, ${widthMeters.toFixed(1)} x ${depthMeters.toFixed(1)} m, relief ${maxHeight.toFixed(1)} m, ${out.byteLength} bytes`)
