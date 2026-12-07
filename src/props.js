import * as THREE from 'three'

export const palette = {
  void: 0xe6c79a,
  ground: 0xc49662,
  hub: 0xb8894e,
  path: 0xd2a56a,
  stone: 0x8a5a38,
  paper: 0xf3e6cf,
  ink: 0x3a2416,
  metal: 0xb08a62,
  rock: 0x6a4632,
  data: 0xa34728,
  dataGround: 0xa86b3c,
  dataPath: 0x8d4524,
  intl: 0xf0d7b0,
  intlGround: 0xd7b07a,
  intlPath: 0xe6c896,
  make: 0xe08a3a,
  makeGround: 0xc4843e,
  makePath: 0xd49248,
}

export function makeMaterials() {
  const std = (color, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...extra })

  return {
    ground: std(palette.ground),
    hub: std(palette.hub),
    path: std(palette.path),
    stone: std(palette.stone),
    paper: std(palette.paper),
    ink: std(palette.ink),
    metal: std(palette.metal, { roughness: 0.4, metalness: 0.55 }),
    rubber: std(0x3a2416, { roughness: 1 }),
    glass: std(0x4a3424, { roughness: 0.18, metalness: 0.25 }),
    rock: std(palette.rock, { roughness: 0.96 }),
    cutStone: std(0xe4d2b4, { roughness: 0.9 }),
    cutStoneDark: std(0xa67c52, { roughness: 0.95 }),
    slot: std(0x140e0a, { roughness: 1 }),
    data: std(palette.data, { emissive: palette.data, emissiveIntensity: 0.05 }),
    intl: std(palette.intl, { emissive: palette.intl, emissiveIntensity: 0.04 }),
    make: std(palette.make, { emissive: palette.make, emissiveIntensity: 0.05 }),
    dataGround: std(palette.dataGround),
    intlGround: std(palette.intlGround),
    makeGround: std(palette.makeGround),
    dataPath: std(palette.dataPath),
    intlPath: std(palette.intlPath),
    makePath: std(palette.makePath),
  }
}

function mesh(geo, mat, shadow = true) {
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = shadow
  m.receiveShadow = shadow
  return m
}

export function plinth(materials, tint) {
  const group = new THREE.Group()
  const base = mesh(new THREE.BoxGeometry(1.2, 0.7, 1.2), materials.stone)
  base.position.y = 0.35
  const top = mesh(new THREE.BoxGeometry(1.26, 0.055, 1.26), tint)
  top.position.y = 0.72
  group.add(base, top)
  return group
}

export function miniCar(materials) {
  const group = new THREE.Group()
  const body = mesh(new THREE.BoxGeometry(0.7, 0.16, 0.34), materials.paper)
  body.position.y = 0.18
  const cabin = mesh(new THREE.BoxGeometry(0.32, 0.13, 0.28), materials.glass)
  cabin.position.set(-0.05, 0.3, 0)
  const wheel = new THREE.CylinderGeometry(0.075, 0.075, 0.07, 16)
  for (const [x, z] of [[0.2, 0.16], [0.2, -0.16], [-0.22, 0.16], [-0.22, -0.16]]) {
    const w = mesh(wheel, materials.rubber)
    w.rotation.x = Math.PI / 2
    w.position.set(x, 0.08, z)
    group.add(w)
  }
  const track = mesh(new THREE.TorusGeometry(0.46, 0.012, 8, 48), materials.ink, false)
  track.rotation.x = Math.PI / 2
  track.position.y = 0.02
  group.add(body, cabin, track)
  return group
}

export function framedPhoto(texture, width, height, materials) {
  const group = new THREE.Group()
  const frame = mesh(new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.05), materials.paper)
  const picMat = new THREE.MeshBasicMaterial({ map: texture })
  const pic = mesh(new THREE.PlaneGeometry(width, height), picMat, false)
  pic.position.z = 0.03
  group.add(frame, pic)
  return group
}

export function phone(texture, materials) {
  const group = new THREE.Group()
  const body = mesh(new THREE.BoxGeometry(0.36, 0.64, 0.04), materials.ink)
  const screen = mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: texture }), false)
  screen.position.set(0, 0.06, 0.024)
  group.add(body, screen)
  return group
}

export function cinemaCamera(materials) {
  const group = new THREE.Group()
  const body = mesh(new THREE.BoxGeometry(0.38, 0.24, 0.22), materials.ink)
  const lens = mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.2, 20), materials.metal)
  lens.rotation.x = Math.PI / 2
  lens.position.z = 0.18
  const grip = mesh(new THREE.BoxGeometry(0.18, 0.07, 0.1), materials.make)
  grip.position.y = 0.16
  group.add(body, lens, grip)
  return group
}

export function monitor(materials) {
  const group = new THREE.Group()
  const screen = mesh(new THREE.BoxGeometry(0.78, 0.48, 0.045), materials.ink)
  const glow = mesh(new THREE.PlaneGeometry(0.68, 0.38), new THREE.MeshBasicMaterial({ color: 0xf4f1ea }), false)
  glow.position.z = 0.026
  const neck = mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), materials.metal)
  neck.position.y = -0.3
  const foot = mesh(new THREE.BoxGeometry(0.28, 0.03, 0.18), materials.metal)
  foot.position.y = -0.39
  group.add(screen, glow, neck, foot)
  for (let i = 0; i < 3; i += 1) {
    const line = mesh(new THREE.PlaneGeometry(0.42, 0.028), new THREE.MeshBasicMaterial({ color: 0xc8c2b8 }), false)
    line.position.set(-0.08, 0.1 - i * 0.08, 0.03)
    group.add(line)
  }
  return group
}

export function nexusCard(materials) {
  const group = new THREE.Group()
  const slab = mesh(new THREE.BoxGeometry(0.62, 0.82, 0.04), materials.paper)
  const band = mesh(new THREE.BoxGeometry(0.62, 0.08, 0.045), materials.data)
  band.position.y = 0.28
  group.add(slab, band)
  for (let i = 0; i < 5; i += 1) {
    const bar = mesh(new THREE.BoxGeometry(0.045, 0.08 + (i % 3) * 0.09, 0.02), materials.ink)
    bar.position.set(-0.16 + i * 0.08, -0.16, 0.03)
    group.add(bar)
  }
  return group
}

export function mapDisc(materials) {
  const group = new THREE.Group()
  const disc = mesh(new THREE.CircleGeometry(1.45, 48), materials.intl, false)
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.045
  const pin = mesh(new THREE.ConeGeometry(0.11, 0.36, 16), materials.ink)
  pin.position.set(0.18, 0.26, 0.08)
  const head = mesh(new THREE.SphereGeometry(0.075, 16, 12), materials.paper)
  head.position.set(0.18, 0.48, 0.08)
  group.add(disc, pin, head)
  return group
}

export function portraitStand(texture, materials) {
  const group = new THREE.Group()
  const pic = mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshBasicMaterial({ map: texture }), false)
  pic.position.set(0, 1.48, 0.02)
  const ring = mesh(new THREE.TorusGeometry(0.52, 0.02, 12, 48), materials.paper)
  ring.position.y = 1.48
  const pole = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 12), materials.metal)
  pole.position.y = 0.52
  const foot = mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 24), materials.stone)
  foot.position.y = 0.03
  group.add(pic, ring, pole, foot)
  return group
}

export function wallPlate(material, width, height) {
  const group = new THREE.Group()
  const backing = mesh(
    new THREE.BoxGeometry(width, height, 0.04),
    new THREE.MeshStandardMaterial({ color: palette.ink, roughness: 0.92 }),
  )
  const face = mesh(new THREE.PlaneGeometry(width * 0.97, height * 0.94), material, false)
  face.position.z = 0.022
  group.add(backing, face)
  return group
}

export function standingBoard(material, width, height) {
  const group = new THREE.Group()
  const backing = mesh(
    new THREE.BoxGeometry(width, height, 0.05),
    new THREE.MeshStandardMaterial({ color: palette.ink, roughness: 0.9 }),
  )
  backing.position.y = 1.15
  const face = mesh(new THREE.PlaneGeometry(width * 0.96, height * 0.9), material, false)
  face.position.set(0, 1.15, 0.03)
  const poleMat = new THREE.MeshStandardMaterial({ color: palette.metal, roughness: 0.45, metalness: 0.4 })
  const poleL = mesh(new THREE.BoxGeometry(0.06, 1.15, 0.06), poleMat)
  poleL.position.set(-width * 0.38, 0.42, -0.02)
  const poleR = poleL.clone()
  poleR.position.x = width * 0.38
  group.add(backing, face, poleL, poleR)
  return group
}

export function stele(plaqueMaterial, tint) {
  const group = new THREE.Group()
  const post = mesh(new THREE.BoxGeometry(0.12, 1.05, 0.12), tint)
  post.position.y = 0.52
  const plaque = mesh(new THREE.PlaneGeometry(1.34, 0.36), plaqueMaterial, false)
  plaque.position.y = 1.12
  plaque.position.z = 0.02
  group.add(post, plaque)
  return group
}

export function zoneSign(material, tint) {
  const group = new THREE.Group()
  const post = mesh(new THREE.BoxGeometry(0.08, 1.35, 0.08), tint)
  post.position.y = 0.67
  const board = mesh(new THREE.PlaneGeometry(1.7, 0.38), material, false)
  board.position.y = 1.42
  group.add(post, board)
  return group
}

export function lamp(tint) {
  const group = new THREE.Group()
  const pole = mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.35, 8), new THREE.MeshStandardMaterial({ color: 0x6e4b32, roughness: 0.9 }))
  pole.position.y = 0.67
  const bulb = mesh(
    new THREE.SphereGeometry(0.07, 12, 10),
    new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.7, roughness: 0.4 }),
  )
  bulb.position.y = 1.38
  group.add(pole, bulb)
  return group
}

export function jetpack(materials) {
  const group = new THREE.Group()
  const body = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.55, metalness: 0.1 })
  const glow = new THREE.MeshStandardMaterial({
    color: 0xff9a4a,
    emissive: 0xff6a1a,
    emissiveIntensity: 1.3,
    roughness: 0.4,
  })
  const bronze = new THREE.MeshStandardMaterial({ color: 0xc9a276, roughness: 0.45, metalness: 0.12 })
  const pack = mesh(new THREE.BoxGeometry(0.36, 0.28, 0.14), body)
  pack.position.y = 0.32
  const tank = new THREE.CylinderGeometry(0.075, 0.075, 0.3, 16)
  const left = mesh(tank, bronze)
  left.position.set(-0.11, 0.24, -0.13)
  const right = mesh(tank, bronze)
  right.position.set(0.11, 0.24, -0.13)
  const strap = mesh(new THREE.BoxGeometry(0.4, 0.04, 0.16), materials.ink)
  strap.position.y = 0.4
  const nozzle = new THREE.CylinderGeometry(0.05, 0.075, 0.12, 10)
  const jetL = mesh(nozzle, glow)
  jetL.position.set(-0.11, 0.05, -0.18)
  const jetR = mesh(nozzle, glow)
  jetR.position.set(0.11, 0.05, -0.18)
  group.add(pack, left, right, strap, jetL, jetR)
  group.traverse((child) => {
    if (child.isMesh) child.receiveShadow = false
  })
  return group
}

export function contactBlob() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,0.4)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(canvas)
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.035
  return shadow
}

export function loadPhoto(url, manager) {
  const tex = new THREE.TextureLoader(manager).load(url)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// Shrink a texture so its longest edge is `max` pixels. Three r170 never
// dispatches 'update', so we intercept the image when the loader assigns it.
export function capTexture(texture, max = 1024) {
  const source = texture.source
  let data = source.data

  const shrink = (img) => {
    if (!img) return img
    const w = img.width || 0
    const h = img.height || 0
    if (!w || !h || (w <= max && h <= max)) return img
    const scale = max / Math.max(w, h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  }

  Object.defineProperty(source, 'data', {
    configurable: true,
    enumerable: true,
    get() { return data },
    set(value) { data = shrink(value) },
  })

  data = shrink(data)
  if (data) texture.needsUpdate = true
  return texture
}
