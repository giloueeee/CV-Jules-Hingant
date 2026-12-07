import * as THREE from 'three'

// Top-down map of a model in its parent's frame, one cell per `cell` metres.
// top: highest surface. walk: floor under the feet. wall: solid at body height.
// code packs the height that rock is cut up to: 0 where rock stays (outside the
// model and within `inset` metres of its outer edge), 255 for open courtyards
// enclosed by the walls (cut all the way up).
export function measureFootprint(root, cell = 0.5, inset = 1) {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const minX = box.min.x - cell
  const minZ = box.min.z - cell
  const cols = Math.ceil((box.max.x + cell - minX) / cell)
  const rows = Math.ceil((box.max.z + cell - minZ) / cell)
  const count = cols * rows
  const top = new Float32Array(count)
  const walk = new Float32Array(count)
  const wall = new Uint8Array(count)
  const cover = new Uint8Array(count)
  const base = box.min.y

  const mark = (x, y, z) => {
    const col = Math.floor((x - minX) / cell)
    const row = Math.floor((z - minZ) / cell)
    if (col < 0 || row < 0 || col >= cols || row >= rows) return
    const k = row * cols + col
    const h = y - base
    cover[k] = 1
    if (h > top[k]) top[k] = h
    if (h <= 0.6 && h > walk[k]) walk[k] = h
    if (h > 0.8 && h < 2) wall[k] = 1
  }

  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  root.traverse((mesh) => {
    if (!mesh.isMesh) return
    const position = mesh.geometry.attributes.position
    const index = mesh.geometry.index
    const triangles = (index ? index.count : position.count) / 3
    const corner = (i, v) => v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    for (let t = 0; t < triangles; t += 1) {
      corner(t * 3, a)
      corner(t * 3 + 1, b)
      corner(t * 3 + 2, c)
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        const steps = Math.max(1, Math.ceil(p.distanceTo(q) / (cell * 0.5)))
        for (let s = 0; s <= steps; s += 1) {
          const f = s / steps
          mark(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, p.z + (q.z - p.z) * f)
        }
      }
    }
  })

  // Fill the courtyards: a cell sealed off by higher walls takes the rim height.
  const lid = new Float32Array(count)
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const k = row * cols + col
      const border = row === 0 || col === 0 || row === rows - 1 || col === cols - 1
      lid[k] = !cover[k] ? 0 : border ? top[k] : Infinity
    }
  }
  for (let changed = true; changed;) {
    changed = false
    for (let row = 1; row < rows - 1; row += 1) {
      for (let col = 1; col < cols - 1; col += 1) {
        const k = row * cols + col
        if (!cover[k]) continue
        const low = Math.min(lid[k - 1], lid[k + 1], lid[k - cols], lid[k + cols])
        const next = Math.max(top[k], low)
        if (next < lid[k]) {
          lid[k] = next
          changed = true
        }
      }
    }
  }

  // Distance from the model's outer edge: rock within `inset` stays, hidden in the walls.
  const depth = new Float32Array(count).fill(Infinity)
  for (let k = 0; k < count; k += 1) if (!cover[k]) depth[k] = 0
  const diagonal = cell * Math.SQRT2
  const reach = (k, col, row, dc, dr, step) => {
    const c2 = col + dc
    const r2 = row + dr
    if (c2 < 0 || r2 < 0 || c2 >= cols || r2 >= rows) return
    const next = depth[r2 * cols + c2] + step
    if (next < depth[k]) depth[k] = next
  }
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const k = row * cols + col
      reach(k, col, row, -1, 0, cell)
      reach(k, col, row, -1, -1, diagonal)
      reach(k, col, row, 0, -1, cell)
      reach(k, col, row, 1, -1, diagonal)
    }
  }
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let col = cols - 1; col >= 0; col -= 1) {
      const k = row * cols + col
      reach(k, col, row, 1, 0, cell)
      reach(k, col, row, 1, 1, diagonal)
      reach(k, col, row, 0, 1, cell)
      reach(k, col, row, -1, 1, diagonal)
    }
  }

  const open = (k) => cover[k] && lid[k] > top[k] + 0.5
  let maxY = 0.01
  for (let k = 0; k < count; k += 1) maxY = Math.max(maxY, top[k])
  const code = new Uint8Array(count)
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      const k = row * cols + col
      if (!cover[k] || depth[k] <= inset) continue
      if (open(k)) {
        code[k] = 255
        continue
      }
      // Lowest surface around the cell, so a sloped wall never loses the rock above it.
      let low = top[k]
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const n = k + dr * cols + dc
          if (!open(n)) low = Math.min(low, top[n])
        }
      }
      code[k] = 1 + Math.round((low / maxY) * 253)
    }
  }
  return { cell, minX, minZ, cols, rows, maxY, top, walk, wall, cover, code }
}

// Puts a measured footprint in the world: centre x z, turned by yaw like its model.
export function placeFootprint(print, x, z, yaw) {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    ...print,
    x,
    z,
    yaw,
    floor: null,
    indexAt(wx, wz) {
      const dx = wx - x
      const dz = wz - z
      const col = Math.floor((dx * cos - dz * sin - print.minX) / print.cell)
      const row = Math.floor((dx * sin + dz * cos - print.minZ) / print.cell)
      if (col < 0 || row < 0 || col >= print.cols || row >= print.rows) return -1
      return row * print.cols + col
    },
    // Height above the base that rock is cut up to. Infinity in a courtyard.
    lidAt(k) {
      const value = print.code[k]
      if (value === 255) return Infinity
      return value ? ((value - 1) / 253) * print.maxY : 0
    },
  }
}
