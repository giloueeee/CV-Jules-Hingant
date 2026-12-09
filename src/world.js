import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import tentModelUrl from '../3d_models/tent/Meshy_AI_Desert_Canopy_Haven_20261127_texture.fbx?url'
import tentAlbedoUrl from '../3d_models/tent/Meshy_AI_Desert_Canopy_Haven_20261127_texture.png?url'
import tentNormalUrl from '../3d_models/tent/Meshy_AI_Desert_Canopy_Haven_20261127_texture_normal.png?url'
import tentRoughUrl from '../3d_models/tent/Meshy_AI_Desert_Canopy_Haven_20261127_texture_roughness.png?url'
import tentMetalUrl from '../3d_models/tent/Meshy_AI_Desert_Canopy_Haven_20261127_texture_metallic.png?url'
import buildingUrl from '../3d_models/building/Meshy_AI_Sunken_Sandstone_Citadel_20261126_texture.fbx?url'
import buildingAlbedoUrl from '../3d_models/building/Meshy_AI_Sunken_Sandstone_Citadel_20261126_texture.png?url'
import buildingNormalUrl from '../3d_models/building/Meshy_AI_Sunken_Sandstone_Citadel_20261126_texture_normal.png?url'
import buildingRoughUrl from '../3d_models/building/Meshy_AI_Sunken_Sandstone_Citadel_20261126_texture_roughness.png?url'
import buildingMetalUrl from '../3d_models/building/Meshy_AI_Sunken_Sandstone_Citadel_20261126_texture_metallic.png?url'
import lanternUrl from '../3d_models/Lantern/Meshy_AI_Industrial_Amber_Wall_Lantern_20261127_texture.fbx?url'
import lanternAlbedoUrl from '../3d_models/Lantern/Meshy_AI_Industrial_Amber_Wall_Lantern_20261127_texture.png?url'
import lanternNormalUrl from '../3d_models/Lantern/Meshy_AI_Industrial_Amber_Wall_Lantern_20261127_texture_normal.png?url'
import lanternRoughUrl from '../3d_models/Lantern/Meshy_AI_Industrial_Amber_Wall_Lantern_20261127_texture_roughness.png?url'
import lanternMetalUrl from '../3d_models/Lantern/Meshy_AI_Industrial_Amber_Wall_Lantern_20261127_texture_metallic.png?url'
import kioskUrl from '../3d_models/kiosk/scifi_kiosk.fbx?url'
import kioskColorUrl from '../3d_models/kiosk/kiosk_c.png?url'
import kioskNormalUrl from '../3d_models/kiosk/kiosk_n.png?url'
import kioskRoughUrl from '../3d_models/kiosk/kiosk_r.png?url'
import ornithopterBodyUrl from '../3d_models/Ornithopter/body.stl?url'
import ornithopterWingUrl from '../3d_models/Ornithopter/wing.stl?url'
import ornithopterTailUrl from '../3d_models/Ornithopter/tail.stl?url'
import ornithopterFeetUrl from '../3d_models/Ornithopter/feet.stl?url'
import ornithopterGunUrl from '../3d_models/Ornithopter/gun.stl?url'
import ornithopterDoorUrl from '../3d_models/Ornithopter/door_back.stl?url'
import { boards, entries, ui, wallQuote } from './content.js'
import { wrapLod } from './lod.js'
import { measureFootprint, placeFootprint } from './footprint.js'
import {
  OUTER_W,
  TOP,
  court,
  courtYaw,
  floorsAt,
  ornithopterLod,
  ramp,
  wingRotation,
  lanterns,
  wallPanels,
  places,
  tentLod,
  textureCap,
  tentNudge,
  tentPoint,
  tentYaw,
  localFromWorld,
  worldFromLocal,
  zoneAt,
} from './layout.js'
import { HORIZON, createTerrain, sunPosition } from './terrain.js'
import { createTextures, paintCaption, paintLines, paintQuote, paintSkills, paintSprite, quoteButtonUv } from './paint.js'
import {
  capTexture,
  contactBlob,
  framedPhoto,
  jetpack,
  loadPhoto,
  makeMaterials,
  palette,
  plinth,
  standingBoard,
  wallPlate,
  stele,
} from './props.js'

const DATA_TOP = TOP
const MAKE_TOP = TOP
const BASE_FOV = 68
const LOCAL_LIGHT = 1

function localPoint(color, intensity, distance, decay) {
  const light = new THREE.PointLight(color, intensity, distance, decay)
  light.layers.set(LOCAL_LIGHT)
  return light
}

function takeLocalLight(root) {
  root.traverse((child) => {
    if (child.isMesh) child.layers.enable(LOCAL_LIGHT)
  })
}

export function createWorld(manager, getLang, options = {}) {
  function mapFrom(url, srgb = false, max = 1024) {
    const texture = new THREE.TextureLoader(manager).load(url)
    if (srgb) texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 1
    return capTexture(texture, max)
  }

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(HORIZON)
  scene.fog = new THREE.FogExp2(HORIZON, 0.006)

  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.08, 980)
  const materials = makeMaterials()
  const textures = createTextures()
  const pickables = []
  const raycaster = new THREE.Raycaster()
  const pickPoint = new THREE.Vector2()
  const interactables = []
  const blockers = []
  const rings = []
  let jetpackOn = false
  let jetpackRoot = null
  let jetpackPack = null
  const wingPivots = []
  let cockpit = null
  let tentPick = null
  let tentFrame = null
  let tentGround = null
  let citadelPick = null
  let citadelHolder = null
  let jetpackBlock = null
  const floaters = []
  const projectViews = {}
  let skyShow = null
  let skyStarted = 0

  const hemi = new THREE.HemisphereLight(0xf6d7b0, 0x8a5a32, 0.72)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.7)
  // One shadow covers the citadel and the south ridge (kiosk, ornithopter).
  // A second light cannot add a shadow: it only darkens its own brightness.
  const shadowCenter = new THREE.Vector3(14, 8, -72)
  sun.target.position.copy(shadowCenter)
  sun.position.copy(shadowCenter).add(sunPosition)
  sun.castShadow = true
  // Frozen 2048 over 220 m is about 11 cm a texel. 4096 still cost 64 MB of sampling.
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 280
  sun.shadow.camera.left = -110
  sun.shadow.camera.right = 110
  sun.shadow.camera.top = 100
  sun.shadow.camera.bottom = -100
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.08
  scene.add(sun, sun.target)

  const terrain = createTerrain(scene, manager, options)
  const distLod = (object, mid, far) => (options.lite ? object : wrapLod(object, mid, far))
  if (options.lite) sun.castShadow = false
  const movers = {}
  const rises = []
  let areasSeated = false
  let citadel = null
  let citadelPending = true

  // raw: sit on the rock as it was, before the building was cut out of it.
  function riseToGround(object, x, z, extra = 0, raw = false) {
    rises.push({ object, x, z, extra, raw })
  }
  addCitadel()

  const photos = {
    portrait: loadPhoto('./images/portrait.png', manager),
    pylon: loadPhoto('./images/pylon.jpg', manager),
    bank: loadPhoto('./images/bank.png', manager),
    geo: loadPhoto('./images/geogame.png', manager),
    film: loadPhoto('./images/film.png', manager),
    car: loadPhoto('./images/Legocar.jpg', manager),
    cinema: loadPhoto('./images/Tiktok.jpg', manager),
    web: loadPhoto('./images/Couverture.jpg', manager),
    nexus: loadPhoto('./images/Nexus.jpg', manager),
  }

  addSkyButton()
  buildVie()
  addTent()
  buildMaking()

  // The sandstone citadel. Its footprint cuts the rock inside it and gives its walls.
  function addCitadel() {
    const albedo = mapFrom(buildingAlbedoUrl, true, textureCap.citadel)
    const normal = mapFrom(buildingNormalUrl, false, textureCap.citadel)
    const rough = mapFrom(buildingRoughUrl, false, textureCap.citadel)
    const metal = mapFrom(buildingMetalUrl, false, textureCap.citadel)
    const material = new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap: normal,
      roughnessMap: rough,
      metalnessMap: metal,
      roughness: 1,
      metalness: 1,
    })
    const loaded = (root) => {
      root.traverse((child) => {
        if (!child.isMesh) return
        child.castShadow = true
        child.receiveShadow = true
        child.material = material
      })
      takeLocalLight(root)
      root.updateMatrixWorld(true)
      const raw = new THREE.Box3().setFromObject(root)
      const size = raw.getSize(new THREE.Vector3())
      const span = Math.max(size.x, size.z) || 1
      root.scale.setScalar((OUTER_W * 2 * 4) / span)
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      const center = box.getCenter(new THREE.Vector3())
      root.position.set(-center.x, -box.min.y, -center.z + 3)
      citadel = placeFootprint(measureFootprint(root), court.x, court.z, courtYaw())
      terrain.carve(citadel)
      const holder = new THREE.Group()
      holder.position.set(court.x, 0, court.z)
      holder.rotation.y = courtYaw()
      holder.add(root)
      citadelPick = root
      citadelHolder = holder
      addLanterns(holder)
      hangPortrait(holder)
      hangQuote(holder)
      hangStudies(holder)
      hangSkills(holder)
      buildJetpack(holder, -0.04, 0.46, -6)
      for (const [x, y, z] of [[0, 3.9, -1.4], [2.6, 4.5, 4.6]]) {
        const fill = localPoint(0xffe2c4, 7, 12, 2)
        fill.position.set(x, y, z)
        holder.add(fill)
      }
      const lod = distLod(holder, 150, 200)
      riseToGround(lod, court.x, court.z, 0, true)
      scene.add(lod)
      citadelPending = false
    }
    new FBXLoader(manager).load(buildingUrl, loaded, undefined, () => { citadelPending = false })
  }

  // Three wall lanterns around the courtyard. None by the door.
  function addLanterns(holder) {
    const albedo = mapFrom(lanternAlbedoUrl, true, textureCap.lantern)
    const material = new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap: mapFrom(lanternNormalUrl, false, textureCap.lantern),
      roughnessMap: mapFrom(lanternRoughUrl, false, textureCap.lantern),
      metalnessMap: mapFrom(lanternMetalUrl, false, textureCap.lantern),
      roughness: 1,
      metalness: 1,
      emissive: new THREE.Color(0xffa040),
      emissiveMap: albedo,
      emissiveIntensity: 1.4,
    })
    new FBXLoader(manager).load(lanternUrl, (root) => {
      root.traverse((child) => {
        if (!child.isMesh) return
        child.castShadow = true
        child.receiveShadow = true
        child.material = material
      })
      takeLocalLight(root)
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      const model = new THREE.Group()
      model.add(root)
      model.scale.setScalar(0.85 / (size.y || 1))
      root.position.set(-center.x, -box.min.y, -center.z)
      for (const spot of lanterns) {
        const lantern = model.clone(true)
        lantern.position.set(spot.x, spot.y, spot.z)
        lantern.rotation.y = spot.yaw != null
          ? spot.yaw * Math.PI / 180
          : Math.atan2(-spot.x, -spot.z)
        // Layer 0 so the glow still washes the courtyard rock, not only the lantern mesh.
        const glow = new THREE.PointLight(0xffa04a, 6, 9, 2)
        // Same units as the file: centre of the glass cage, in front of the wall plate.
        glow.position.set(0, size.y * 0.45, size.z * 0.156)
        lantern.add(glow)
        holder.add(lantern)
      }
    })
  }

  function spot(place, right, forward) {
    const dx = place.x
    const dz = place.z
    const length = Math.hypot(dx, dz) || 1
    const fx = dx / length
    const fz = dz / length
    const rx = fz
    const rz = -fx
    return {
      x: place.x + rx * right + fx * forward,
      z: place.z + rz * right + fz * forward,
    }
  }

  function faceHub(group, x, z) {
    group.rotation.y = Math.atan2(-x, -z)
  }

  function remember(object, id) {
    object.traverse((child) => {
      if (child.isMesh) {
        child.userData.entryId = id
        pickables.push(child)
      }
    })
  }

  function addRing(x, z, id, color, y = 0) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.018, 6, 16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(x, 0, z)
    ring.userData.entryId = id
    const lod = distLod(ring)
    riseToGround(lod, x, z, 0.06)
    scene.add(lod)
    rings.push(ring)
    pickables.push(ring)
  }

  function addLabel(parent, id, y, labelText, labelX = 0, scale = 1) {
    const item = textures.live(1024, 180, (ctx, w, h) => {
      const text = labelText ? labelText() : entries[id].title[getLang()]
      paintSprite(ctx, w, h, text)
    }, { transparent: true })
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: item.material.map, transparent: true, depthWrite: false }))
    sprite.scale.set(2.5 * scale, 0.44 * scale, 1)
    sprite.position.set(labelX, y, 0)
    sprite.raycast = () => {}
    parent.add(sprite)
  }

  function addExhibit(id, x, z, prop, options = {}) {
    const { block = 0.78, label = 2.15, color = 0xf4f2ee, face = null, y = 0 } = options
    const group = new THREE.Group()
    group.position.set(x, 0, z)
    if (face) group.rotation.y = Math.atan2(face[0] - x, face[1] - z)
    else faceHub(group, x, z)
    group.add(prop)
    if (label) addLabel(group, id, label, options.labelText, options.labelX || 0, options.labelScale || 1)
    const blob = contactBlob()
    blob.scale.set(1.8, 1.8, 1)
    group.add(blob)
    const lod = distLod(group)
    riseToGround(lod, x, z, 0)
    scene.add(lod)
    remember(group, id)
    interactables.push({ id, x, z, y: 0, follow: true, radius: 2.35 })
    blockers.push({ x, z, r: block, follow: true, extra: 2.6, maxY: 2.6 })
    addRing(x, z, id, color)
  }

  function addSteleAt(id, x, z, tint, face = null, y = 0) {
    const plaque = textures.live(1024, 280, (ctx, w, h) => {
      const entry = entries[id]
      const lang = getLang()
      paintLines(ctx, w, h, [
        { text: entry.title[lang], size: 58 },
        { text: entry.kicker[lang], size: 34, weight: 500, color: '#d2c3ae' },
      ])
    })
    const group = stele(plaque.material, tint)
    group.position.set(x, y, z)
    riseToGround(group, x, z, 0)
    if (face) group.rotation.y = Math.atan2(face[0] - x, face[1] - z)
    else faceHub(group, x, z)
    const lod = distLod(group)
    scene.add(lod)
    remember(group, id)
    interactables.push({ id, x, z, y, follow: true, radius: 1.8 })
    blockers.push({ x, z, r: 0.42, follow: true, extra: 2.2, maxY: y + 2.2 })
    addRing(x, z, id, tint.color?.getHex?.() || 0xf4f2ee, y)
  }

  function addTextBoard(x, z, width, height, draw, face = null) {
    const item = textures.live(1280, 640, draw)
    const group = standingBoard(item.material, width, height)
    group.position.set(x, 0, z)
    riseToGround(group, x, z, 0)
    const target = face || { x: 0, z: 8 }
    group.rotation.y = Math.atan2(target.x - x, target.z - z)
    const lod = distLod(group)
    scene.add(lod)
    blockers.push({ x, z, r: width * 0.42 })
  }

  function courtLook() {
    return [court.x, court.z]
  }

  function panelFrame(corners, inset = 0.04) {
    const pts = corners.map((c) => new THREE.Vector3(c[0], c[1], c[2]))
    const center = pts.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(0.25)
    const across = pts[1].clone().sub(pts[0])
    const down = pts[3].clone().sub(pts[0])
    const normal = new THREE.Vector3().crossVectors(across, down).normalize()
    if (normal.x * center.x + normal.z * center.z > 0) normal.negate()
    const yAxis = new THREE.Vector3(0, 1, 0).addScaledVector(normal, -normal.y).normalize()
    const xAxis = new THREE.Vector3().crossVectors(yAxis, normal).normalize()
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const p of pts) {
      const d = p.clone().sub(center)
      const x = d.dot(xAxis)
      const y = d.dot(yAxis)
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    center.addScaledVector(xAxis, (minX + maxX) / 2)
    center.addScaledVector(yAxis, (minY + maxY) / 2)
    center.addScaledVector(normal, inset)
    return { center, xAxis, yAxis, normal, width: maxX - minX, height: maxY - minY }
  }

  const panelViews = {}

  function storeFrameView(id, frame, holder, width = frame.width, height = frame.height, yShift = 0) {
    const look = frame.center.clone().addScaledVector(frame.yAxis, yShift)
    const vFov = 44 * Math.PI / 180
    const aspect = 16 / 9
    const dist = Math.max(
      1.15,
      (height * 0.58) / Math.tan(vFov / 2),
      (width * 0.58) / (Math.tan(vFov / 2) * aspect),
    )
    const cam = look.clone().addScaledVector(frame.normal, dist)
    panelViews[id] = { cam: cam.toArray(), look: look.toArray(), fov: 44 }
  }

  function poseFromLocal(camLocal, lookLocal, fov) {
    if (!citadelHolder) return null
    const cam = new THREE.Vector3(...camLocal)
    const look = new THREE.Vector3(...lookLocal)
    citadelHolder.updateMatrixWorld(true)
    citadelHolder.localToWorld(cam)
    citadelHolder.localToWorld(look)
    const horiz = Math.hypot(look.x - cam.x, look.z - cam.z) || 1
    return {
      x: cam.x,
      y: cam.y,
      z: cam.z,
      yaw: Math.atan2(cam.x - look.x, cam.z - look.z),
      pitch: Math.atan2(cam.y - look.y, horiz),
      fov,
    }
  }

  function fitToPanel(object, frame, holder) {
    object.position.copy(frame.center)
    object.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(frame.xAxis, frame.yAxis, frame.normal),
    )
    holder.add(object)
    return { width: frame.width, height: frame.height, x: frame.center.x, z: frame.center.z }
  }

  function cropToAspect(texture, targetAspect) {
    const map = texture.clone()
    map.colorSpace = texture.colorSpace
    const img = texture.image
    if (img && img.width && img.height && targetAspect > 0) {
      const a = img.width / img.height
      if (a > targetAspect) {
        const repeatX = targetAspect / a
        map.repeat.set(repeatX, 1)
        map.offset.set((1 - repeatX) / 2, 0)
      } else if (a < targetAspect) {
        const repeatY = a / targetAspect
        map.repeat.set(1, repeatY)
        map.offset.set(0, (1 - repeatY) / 2)
      }
    }
    map.needsUpdate = true
    return map
  }

  function hangPortrait(holder) {
    const frame = panelFrame(wallPanels.portrait)
    const photoW = frame.width - 0.04
    const photoH = frame.height - 0.04
    const nameH = Math.min(0.38, photoH * 0.22)
    const portrait = new THREE.Group()
    const photo = new THREE.Mesh(
      new THREE.PlaneGeometry(photoW, photoH),
      new THREE.MeshBasicMaterial({ map: cropToAspect(photos.portrait, photoW / photoH) }),
    )
    photo.position.z = 0.02
    const border = new THREE.Mesh(
      new THREE.BoxGeometry(photoW + 0.03, photoH + 0.03, 0.025),
      new THREE.MeshStandardMaterial({ color: palette.ink, roughness: 0.88, metalness: 0.12 }),
    )
    const caption = textures.live(1024, 240, (ctx, w, h) => {
      paintCaption(ctx, w, h, 'JULES HINGANT', ui[getLang()].role)
    }, { transparent: true })
    const namePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(photoW, nameH),
      caption.material,
    )
    namePlate.position.set(0, -photoH / 2 + nameH / 2, 0.03)
    portrait.add(border, photo, namePlate)
    remember(portrait, 'portrait')
    storeFrameView('portrait', frame, holder)
    const placed = fitToPanel(portrait, frame, holder)
    const at = worldFromLocal(placed.x, placed.z)
    interactables.push({ id: 'portrait', x: at.x, z: at.z, y: 0, follow: true, radius: 1.5 })
  }

  function hangQuote(holder) {
    const frame = panelFrame(wallPanels.quote)
    const width = frame.width - 0.08
    const height = frame.height - 0.08
    const canvasW = 1280
    const canvasH = Math.round(1280 * height / width)
    const item = textures.live(canvasW, canvasH, (ctx, w, h) => {
      const lang = getLang()
      paintQuote(
        ctx, w, h,
        wallQuote[lang],
        entries.about.actions[0].label[lang],
      )
    })
    const plate = wallPlate(item.material, width, height)
    remember(plate, 'quote')
    const cv = quoteButtonUv(canvasW, canvasH)
    plate.traverse((child) => {
      if (child.isMesh && child.material?.map) child.userData.cvButton = cv
    })
    storeFrameView('quote', frame, holder)
    const placed = fitToPanel(plate, frame, holder)
    const at = worldFromLocal(placed.x, placed.z)
    interactables.push({ id: 'quote', x: at.x, z: at.z, y: 0, follow: true, radius: 1.6 })
  }

  function hangStudies(holder) {
    const frame = panelFrame(wallPanels.studies)
    const studies = [
      ['sorbonne', { fr: 'Sorbonne', en: 'Sorbonne' }],
      ['cnam', { fr: 'CNAM', en: 'CNAM' }],
      ['marketing', { fr: 'Alternance communication', en: 'Communication apprenticeship' }],
      ['bosnia', { fr: 'BTS CI', en: 'BTS CI' }],
    ]
    const gap = 0.05
    const plateW = frame.width - 0.1
    const plateH = (frame.height - 0.1 - gap * (studies.length - 1)) / studies.length
    const stack = new THREE.Group()
    studies.forEach(([id, label], index) => {
      const item = textures.live(1280, 360, (ctx, w, h) => {
        const lang = getLang()
        paintLines(ctx, w, h, [
          { text: label[lang], size: 62 },
          { text: entries[id].kicker[lang], size: 36, weight: 500, color: '#d2c3ae' },
        ])
      })
      const plate = wallPlate(item.material, plateW, plateH)
      plate.position.y = (studies.length - 1) * (plateH + gap) / 2 - index * (plateH + gap)
      stack.add(plate)
    })
    remember(stack, 'studies')
    storeFrameView('studies', frame, holder)
    const placed = fitToPanel(stack, frame, holder)
    const at = worldFromLocal(placed.x, placed.z)
    interactables.push({ id: 'studies', x: at.x, z: at.z, y: 0, follow: true, radius: 1.6 })
  }

  function hangSkills(holder) {
    const frame = panelFrame(wallPanels.skills)
    const width = frame.width - 0.08
    const height = frame.height - 0.08
    const item = textures.live(1280, Math.round(1280 * height / width), (ctx, w, h) => {
      paintSkills(ctx, w, h, getLang(), boards)
    })
    const plate = wallPlate(item.material, width, height)
    remember(plate, 'skills')
    storeFrameView('skills', frame, holder)
    const placed = fitToPanel(plate, frame, holder)
    const at = worldFromLocal(placed.x, placed.z)
    interactables.push({ id: 'skills', x: at.x, z: at.z, y: 0, follow: true, radius: 1.6 })
  }

  // The courtyard wall is a ring. Sit on that ring, facing the centre, so a
  // flat plate does not cut through the curve.
  function hangOnWall(object, angle, extra = 1.7, radius = 4.82) {
    const lx = Math.sin(angle) * radius
    const lz = Math.cos(angle) * radius
    const pos = worldFromLocal(lx, lz)
    object.position.set(pos.x, 0, pos.z)
    object.rotation.y = courtYaw() + Math.atan2(-lx, -lz)
    riseToGround(object, pos.x, pos.z, extra)
    scene.add(object)
    return pos
  }

  function hangPlaque(id, angle, width, height, draw, extra = 1.7) {
    const item = textures.live(1280, Math.round(1280 * height / width), draw)
    const plate = wallPlate(item.material, width, height)
    const pos = hangOnWall(plate, angle, extra)
    remember(plate, id)
    interactables.push({ id, x: pos.x, z: pos.z, y: 0, follow: true, radius: Math.max(1.2, width * 0.6) })
  }

  function buildJetpack(holder, x, y, z) {
    const group = new THREE.Group()
    const base = plinth(materials, materials.make)
    base.scale.setScalar(0.62)
    const pack = jetpack(materials)
    pack.position.y = 0.46
    pack.scale.setScalar(1.9)
    jetpackPack = pack
    group.add(base, pack)
    group.position.set(x, y, z)
    group.rotation.y = Math.atan2(-x, -z)
    addLabel(group, 'jetpack', 1.7, () => 'JETPACK')
    holder.add(group)
    remember(group, 'jetpack')
    const at = worldFromLocal(x, z)
    interactables.push({ id: 'jetpack', x: at.x, z: at.z, y: 0, follow: true, radius: 1.7 })
    jetpackBlock = { x: at.x, z: at.z, r: 0.42, follow: true, extra: 2.2, maxY: 2 }
    blockers.push(jetpackBlock)
    jetpackRoot = group
    addRing(at.x, at.z, 'jetpack', palette.make)
  }

  function collectJetpack() {
    if (jetpackOn) return
    jetpackOn = true
    if (jetpackRoot) jetpackRoot.visible = false
    for (const ring of rings) {
      if (ring.userData.entryId === 'jetpack') ring.visible = false
    }
    const index = interactables.findIndex((item) => item.id === 'jetpack')
    if (index >= 0) interactables.splice(index, 1)
    const blockIndex = blockers.indexOf(jetpackBlock)
    if (blockIndex >= 0) blockers.splice(blockIndex, 1)
  }

  function addSkyButton() {
    const x = 7.58
    const y = 15.5
    const z = -132
    interactables.push({ id: 'sky-show', x, z, y, radius: 2.6 })
    blockers.push({ x, z, r: 0.7, maxY: y + 2.4 })
    const albedo = mapFrom(kioskColorUrl, true, textureCap.kiosk)
    const material = new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap: mapFrom(kioskNormalUrl, false, textureCap.kiosk),
      roughnessMap: mapFrom(kioskRoughUrl, false, textureCap.kiosk),
      roughness: 0.7,
      metalness: 0.25,
    })
    new FBXLoader(manager).load(kioskUrl, (root) => {
      root.traverse((child) => {
        if (!child.isMesh) return
        child.castShadow = true
        child.receiveShadow = false
        child.material = material
      })
      takeLocalLight(root)
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      root.position.set(-center.x, -box.min.y, -center.z)
      const holder = new THREE.Group()
      holder.add(root)
      holder.scale.setScalar(2.1 / (size.y || 1))
      holder.position.set(x, y, z)
      holder.rotation.y = 40 * Math.PI / 180
      scene.add(holder)
      remember(holder, 'sky-show')
    })
  }

  function skyPlane(canvasW, canvasH) {
    const canvas = document.createElement('canvas')
    canvas.width = canvasW
    canvas.height = canvasH
    const ctx = canvas.getContext('2d')
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    )
    mesh.userData.paint = (draw) => {
      ctx.clearRect(0, 0, canvasW, canvasH)
      draw(ctx, canvasW, canvasH)
      tex.needsUpdate = true
    }
    return mesh
  }

  function playSky() {
    if (skyShow) return
    const start = new THREE.Vector3(-826, -7 + 100, -785)
    const end = new THREE.Vector3(-129, -9 + 100, -260)
    start.lerp(end, 0.75)
    const phrase = 'JE CHERCHE UN V.I.E \n EN SCIENCE DES DONNÉES'
    const tilt = 30 * Math.PI / 180

    const show = new THREE.Group()
    const along = end.clone().sub(start).normalize()
    const across = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize()
    const addLine = (text, line) => {
      const row = []
      const body = text.trim()
      for (let i = 0; i < body.length; i += 1) {
        const glyph = body[i]
        if (glyph === ' ') continue
        const letter = skyPlane(256, 320)
        letter.scale.set(28, 34, 1)
        letter.position.copy(start)
        letter.material.opacity = 0
        letter.userData.paint((ctx, w, h) => {
          ctx.fillStyle = '#e10600'
          ctx.font = '600 240px "Segoe UI", sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(glyph, w / 2, h / 2)
        })
        show.add(letter)
        row.push({ mesh: letter, slot: i, line, lineLength: body.length })
      }
      return row
    }
    const letters = []
    phrase.split('\n').forEach((line, lineIndex) => {
      letters.push(...addLine(line, lineIndex))
    })
    const name = addLine('@Jules Hingant', 0)
    scene.add(show)
    skyShow = { group: show, letters, name, start, end, across, tilt }
    skyStarted = performance.now() / 1000
  }

  function skyPose(at, across, tilt = 0) {
    const craft = movers.ornithopter
    const target = craft
      ? craft.position
      : new THREE.Vector3(places.data.x, DATA_TOP, places.data.z)
    const normal = target.clone().sub(at)
    normal.y = 0
    if (normal.lengthSq() < 0.001) normal.set(0, 0, 1)
    normal.normalize()
    const right = across.clone()
    right.addScaledVector(normal, -right.dot(normal))
    if (right.lengthSq() < 0.001) right.crossVectors(new THREE.Vector3(0, 1, 0), normal)
    right.normalize().negate()
    const up = new THREE.Vector3().crossVectors(normal, right).normalize()
    const pose = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(right, up, normal),
    )
    if (tilt) pose.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt))
    return pose
  }

  function updateSky(now) {
    if (!skyShow) return
    const { group, letters, name, start, end, across, tilt } = skyShow
    const t = now - skyStarted
    const travel = 3.7
    const gap = 22
    const lineGap = 40
    const skyEase = (u) => {
      const p = Math.min(1, Math.max(0, u))
      return 1 - (1 - p) ** 5
    }
    const along = skyEase(t / travel)
    const center = new THREE.Vector3().lerpVectors(start, end, along)
    const pose = skyPose(center, across, tilt)
    for (const letter of letters) {
      const mid = (letter.lineLength - 1) / 2
      letter.mesh.position.copy(center).addScaledVector(across, (mid - letter.slot) * gap)
      letter.mesh.position.y -= letter.line * lineGap
      letter.mesh.quaternion.copy(pose)
      let opacity = Math.min(1, t / 0.4)
      if (along >= 1) opacity *= Math.max(0, 1 - (t - travel) / 0.7)
      letter.mesh.material.opacity = opacity
    }
    const nameIn = travel
    const nameAge = t - nameIn
    const nameAlong = skyEase(nameAge / travel)
    const nameCenter = new THREE.Vector3().lerpVectors(start, end, nameAlong)
    const namePose = skyPose(nameCenter, across, tilt)
    let nameOpacity = nameAge < 0 ? 0 : Math.min(1, nameAge / 0.4)
    if (nameAlong >= 1) nameOpacity *= Math.max(0, 1 - (nameAge - travel) / 0.8)
    for (const letter of name) {
      const mid = (letter.lineLength - 1) / 2
      letter.mesh.position.copy(nameCenter).addScaledVector(across, (mid - letter.slot) * gap)
      letter.mesh.position.y -= 36
      letter.mesh.quaternion.copy(namePose)
      letter.mesh.material.opacity = nameOpacity
    }
    if (t > nameIn + travel + 1.2) {
      scene.remove(group)
      for (const letter of [...letters, ...name]) {
        letter.mesh.material.map.dispose()
        letter.mesh.material.dispose()
      }
      skyShow = null
    }
  }

  function buildVie() {
    addOrnithopter(spot(places.data, 3.4, -2.6))
  }

  function hangProject(id, object, lx, ly, lz, turn = null) {
    const hover = ly > 0.4 ? ly : 1.15
    object.position.set(lx, hover, lz)
    object.rotation.y = turn == null ? Math.atan2(-lx, -lz) : turn * Math.PI / 180
    addLabel(object, id, 0.68, null, 0, 0.62)
    tentFrame.add(object)
    remember(object, id)
    const at = tentPoint(lx, lz)
    interactables.push({ id, x: at.x, z: at.z, y: 0, follow: true, radius: 1.8 })
    addRing(at.x, at.z, id, palette.make)
    floaters.push({ object, base: hover, phase: lx + lz * 0.7 })
    const yaw = object.rotation.y
    const dist = 2.3
    projectViews[id] = {
      cam: [lx + Math.sin(yaw) * dist, hover, lz + Math.cos(yaw) * dist],
      look: [lx, hover, lz],
    }
  }

  function buildMaking() {
    // x right, y up, z along the tent. The last number is the turn, in degrees.
    // null keeps the object facing the middle of the tent.
    const projects = [
      ['car', framedPhoto(photos.car, 0.9, 0.9, materials), 5.8, 2, 4.42, null -60],  
      ['pylon', framedPhoto(photos.pylon, 0.9, 0.9, materials),   5.8, 2, -1.08, null -50],
      ['bank', framedPhoto(photos.bank, 1.02, 1.02, materials), 2.33, 2, -2.67, null +0], 
      ['geo', framedPhoto(photos.geo, 0.9, 0.9, materials), -0.68, 2, -1.90, null+30],  
      ['film', framedPhoto(photos.film, 0.98, 0.98, materials), -2.5, 2, 0.24, null +60],  
      ['cinema', framedPhoto(photos.cinema, 1.12, 1, materials), -2.5, 2, 5.35, null +60], 
      ['web', framedPhoto(photos.web, 1.12, 0.7, materials), 5.8, 2, 2.12, null -60], 
      ['nexus', framedPhoto(photos.nexus, 1.12, 0.63, materials), -2.5, 2, 3.02, null+60],
    ]
    for (const [id, object, x, y, z, turn] of projects) hangProject(id, object, x, y, z, turn)
  }

  function addTent() {
    const frame = new THREE.Group()
    frame.rotation.y = tentYaw()
    frame.position.set(places.make.x, TOP, places.make.z)
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(16, 48),
      new THREE.MeshBasicMaterial({ visible: false }),
    )
    pad.rotation.x = -Math.PI / 2
    frame.add(pad)
    riseToGround(frame, places.make.x, places.make.z, 0)
    scene.add(frame)
    tentFrame = frame
    tentGround = pad
    const albedo = mapFrom(tentAlbedoUrl, true, textureCap.tent)
    const material = new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap: mapFrom(tentNormalUrl, false, textureCap.tent),
      roughnessMap: mapFrom(tentRoughUrl, false, textureCap.tent),
      metalnessMap: mapFrom(tentMetalUrl, false, textureCap.tent),
      roughness: 1,
      metalness: 1,
    })
    // Points clicked on the tent, in the model's own coordinates.
    // Triangles near this patch are dropped.
    const tentCut = [
      [-0.74, 0.05, -0.15],
      [-0.80, 0.16, -0.23],
      [-0.77, 0.09, -0.18],
      [-0.78, 0.12, -0.2],
      [-0.79, -0.16, -0.22],
      [-0.78, -0.12, -0.2],
      [-0.76, -0.09, -0.18],
      [-0.75, -0.05, -0.15],
      [-0.62, 0.77, 0],
      [-0.64, 0.78, -0.04],
      [-0.68, 0.78, -0.09],
      [-0.71, 0.79, -0.12],
      [-0.75, 0.79, -0.17],
      [-0.78, 0.8, -0.21],
      [-0.81, 0.80, -0.25],
      [-0.84, 0.80, -0.29],
      [-0.86, 0.80, -0.32],
      [-0.86, 0.84, -0.34],
      [-0.66, 0.78, -0.06],
      [-0.73, 0.79, -0.15],
      [-0.9, 0.81, -0.33],
      [-0.82, 0.82, -0.34],
      [-0.87, 0.78, -0.35],
      
    ]
    const dropNear = (mesh, points, radius) => {
      const geo = mesh.geometry.clone()
      mesh.geometry = geo
      const position = geo.attributes.position
      const source = geo.index ? geo.index.array : null
      const triangles = (source ? source.length : position.count) / 3
      const kept = []
      const radius2 = radius * radius
      for (let t = 0; t < triangles; t += 1) {
        let x = 0
        let y = 0
        let z = 0
        const ids = [0, 0, 0]
        for (let k = 0; k < 3; k += 1) {
          const index = source ? source[t * 3 + k] : t * 3 + k
          ids[k] = index
          x += position.getX(index)
          y += position.getY(index)
          z += position.getZ(index)
        }
        x /= 3
        y /= 3
        z /= 3
        const hit = points.some((point) => {
          const dx = x - point[0]
          const dy = y - point[1]
          const dz = z - point[2]
          return dx * dx + dy * dy + dz * dz < radius2
        })
        if (hit) continue
        kept.push(source ? ids[0] : t * 3, source ? ids[1] : t * 3 + 1, source ? ids[2] : t * 3 + 2)
      }
      geo.setIndex(kept)
      geo.computeVertexNormals()
    }
    new FBXLoader(manager).load(tentModelUrl, (root) => {
      root.traverse((child) => {
        if (!child.isMesh) return
        child.castShadow = true
        child.receiveShadow = true
        child.material = material
        dropNear(child, tentCut, 0.03)
      })
      takeLocalLight(root)
      root.updateMatrixWorld(true)
      const raw = new THREE.Box3().setFromObject(root)
      const size = raw.getSize(new THREE.Vector3())
      const span = Math.max(size.x, size.z) || 1
      tentPick = root
      root.scale.setScalar(16 / span)
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      const center = box.getCenter(new THREE.Vector3())
      root.position.set(-center.x, -box.min.y, -center.z)
      const holder = new THREE.Group()
      holder.add(root)
      const tentX = places.make.x + tentNudge.x
      const tentZ = places.make.z + tentNudge.z
      const hull = bodyMap(holder, 0.5, null, true)
      holder.position.set(tentX, TOP, tentZ)
      placeHull(hull, tentX, tentZ, tentYaw())
      const tentMesh = distLod(holder, tentLod.mid, tentLod.far)
      tentMesh.rotation.y = tentYaw()
      movers.tent = tentMesh
      riseToGround(tentMesh, tentX, tentZ, 0)
      for (const lz of [-1.4, 1.6]) {
        const light = localPoint(0xffe0b8, 8, 12, 2)
        const at = tentPoint(0, lz)
        at.x += tentNudge.x
        at.z += tentNudge.z
        light.position.set(at.x, TOP + 2.7, at.z)
        riseToGround(light, at.x, at.z, 2.7)
        scene.add(light)
      }
      scene.add(tentMesh)
    })
  }

  function paintCraftUvs(geo) {
    const position = geo.attributes.position
    const normal = geo.attributes.normal
    const uv = new Float32Array(position.count * 2)
    const tile = 78
    for (let i = 0; i < position.count; i += 1) {
      const nx = Math.abs(normal.getX(i))
      const ny = Math.abs(normal.getY(i))
      const nz = Math.abs(normal.getZ(i))
      const x = position.getX(i)
      const y = position.getY(i)
      const z = position.getZ(i)
      if (nx >= ny && nx >= nz) uv.set([y / tile, z / tile], i * 2)
      else if (ny >= nz) uv.set([x / tile, z / tile], i * 2)
      else uv.set([x / tile, y / tile], i * 2)
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  }

  function ornithopterMaterials() {
    const size = Math.max(8, textureCap.ornithopter)
    const paint = (draw, colorSpace) => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      draw(ctx, size)
      const map = new THREE.CanvasTexture(canvas)
      map.wrapS = THREE.RepeatWrapping
      map.wrapT = THREE.RepeatWrapping
      map.anisotropy = 8
      map.colorSpace = colorSpace
      return map
    }
    const noise = (x, y) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      return n - Math.floor(n)
    }
    const plate = (x, y) => {
      const rowH = 118
      const colW = 168
      const row = Math.floor(y / rowH)
      const shift = (row % 2) * 84
      const col = Math.floor((x + shift) / colW)
      const lx = (x + shift) % colW
      const ly = y % rowH
      return { row, col, lx, ly, rowH, colW }
    }
    const hullMap = paint((ctx, s) => {
      const image = ctx.createImageData(s, s)
      const data = image.data
      for (let y = 0; y < s; y += 1) {
        for (let x = 0; x < s; x += 1) {
          const cell = plate(x, y)
          const id = noise(cell.col * 3.1, cell.row * 5.7)
          const grain = noise(x * 0.07, y * 0.07) * 0.65 + noise(x * 0.55, y * 0.33) * 0.35
          const grit = noise(x * 1.7, y * 1.3)
          let tone = 214 + (id - 0.5) * 16 + grain * 10
          if (id > 0.82) tone -= 16
          const gap = 4
          const seam = cell.lx < gap || cell.ly < gap
          const bevel = 14
          let light = 0
          if (!seam) {
            if (cell.lx < bevel) light += (bevel - cell.lx) / bevel
            if (cell.ly < bevel) light += (bevel - cell.ly) / bevel
            if (cell.lx > cell.colW - bevel) light -= (cell.lx - (cell.colW - bevel)) / bevel
            if (cell.ly > cell.rowH - bevel) light -= (cell.ly - (cell.rowH - bevel)) / bevel
          }
          tone += light * 30
          if (seam) tone *= 0.55
          const along = cell.lx > 12 && cell.lx < 18 && cell.ly > 16 && cell.ly < cell.rowH - 10
          const rivet = along && cell.ly % 22 < 4
          if (rivet && !seam) tone += cell.ly % 22 < 2 ? 26 : -14
          if (grit > 0.92) tone -= 18
          const o = (y * s + x) * 4
          const grey = Math.max(0, Math.min(255, tone))
          data[o] = grey
          data[o + 1] = grey
          data[o + 2] = grey
          data[o + 3] = 255
        }
      }
      ctx.putImageData(image, 0, 0)
    }, THREE.SRGBColorSpace)
    const ribs = paint((ctx, s) => {
      const image = ctx.createImageData(s, s)
      const data = image.data
      for (let y = 0; y < s; y += 1) {
        for (let x = 0; x < s; x += 1) {
          const rib = y % 28
          const spar = rib < 3 || (x % 96 < 3)
          let tone = spar ? 132 : 188 - (y / s) * 16 + noise(x * 0.2, y * 0.15) * 10
          if (x < 18) tone *= 0.78
          const o = (y * s + x) * 4
          data[o] = tone
          data[o + 1] = tone
          data[o + 2] = tone
          data[o + 3] = 255
        }
      }
      ctx.putImageData(image, 0, 0)
    }, THREE.SRGBColorSpace)
    const rough = paint((ctx, s) => {
      const image = ctx.createImageData(s, s)
      for (let y = 0; y < s; y += 1) {
        for (let x = 0; x < s; x += 1) {
          const cell = plate(x, y)
          const seam = cell.lx < 4 || cell.ly < 4
          const value = seam ? 230 : 78 + noise(x * 0.25, y * 0.25) * 36
          const o = (y * s + x) * 4
          image.data[o] = value
          image.data[o + 1] = value
          image.data[o + 2] = value
          image.data[o + 3] = 255
        }
      }
      ctx.putImageData(image, 0, 0)
    }, THREE.NoColorSpace)
    const finish = (map, extra) => new THREE.MeshStandardMaterial({
      map,
      roughnessMap: rough,
      roughness: 0.42,
      metalness: 0.62,
      ...extra,
    })
    return {
      hull: finish(hullMap),
      wing: finish(ribs, { roughness: 0.46, metalness: 0.62 }),
      dark: finish(hullMap, { color: 0xb8b8b8, roughness: 0.42, metalness: 0.7 }),
    }
  }

  function addOrnithopter(pos) {
    const urls = {
      body: ornithopterBodyUrl,
      wing: ornithopterWingUrl,
      tail: ornithopterTailUrl,
      feet: ornithopterFeetUrl,
      gun: ornithopterGunUrl,
      door: ornithopterDoorUrl,
    }
    const loader = new STLLoader(manager)
    const geos = {}
    let pending = Object.keys(urls).length
    for (const [name, url] of Object.entries(urls)) {
      loader.load(url, (geo) => {
        geos[name] = geo
        pending -= 1
        if (pending === 0) placeOrnithopter(geos, pos)
      })
    }
  }

  function placeOrnithopter(geos, pos) {
    const { hull, wing: wingMat, dark } = ornithopterMaterials()
    const shade = (geo, material) => {
      geo.computeVertexNormals()
      paintCraftUvs(geo)
      const part = new THREE.Mesh(geo, material)
      part.castShadow = true
      part.receiveShadow = true
      return part
    }
    // These files are Z-up, with the fuselage running along Y and the nose at
    // the low end. Lay each one flat: file (x, y, z) becomes (x, z, -y), so
    // the nose points to +Z and up is +Y.
    const layFlat = (geo) => geo.rotateX(-Math.PI / 2)
    const endCenter = (geo, axis, which) => {
      const position = geo.attributes.position
      let min = Infinity
      let max = -Infinity
      for (let i = 0; i < position.count; i += 1) {
        const value = position.getComponent(i, axis)
        min = Math.min(min, value)
        max = Math.max(max, value)
      }
      const span = max - min || 1
      const limit = which === 'max' ? max - span * 0.08 : min + span * 0.08
      const sum = [0, 0, 0]
      let count = 0
      for (let i = 0; i < position.count; i += 1) {
        const value = position.getComponent(i, axis)
        const inside = which === 'max' ? value >= limit : value <= limit
        if (!inside) continue
        sum[0] += position.getX(i)
        sum[1] += position.getY(i)
        sum[2] += position.getZ(i)
        count += 1
      }
      return { x: sum[0] / count, y: sum[1] / count, z: sum[2] / count }
    }

    layFlat(geos.body)
    geos.body.computeBoundingBox()
    const raw = geos.body.boundingBox
    const bodyShift = new THREE.Vector3(-(raw.min.x + raw.max.x) / 2, -raw.min.y, -(raw.min.z + raw.max.z) / 2)
    geos.body.translate(bodyShift.x, bodyShift.y, bodyShift.z)
    const fromFile = ([x, y, z]) => new THREE.Vector3(x, z, -y).add(bodyShift)
    const dirFromFile = ([x, y, z]) => new THREE.Vector3(x, z, -y).normalize()

    // body.stl has four round wing sockets per side, two high and two low,
    // each tilted up and out. These are the centres of those cups, in the
    // file's own coordinates (Z up, nose toward -Y), for the +X side.
    const sockets = [
      { at: [22.6, 46.79, 86.93], axis: [0.85, 0, 0.52] },
      { at: [18.01, 72.57, 86.97], axis: [0.84, 0.13, 0.53] },
      { at: [21.64, 45.73, 58.36], axis: [0.94, 0, 0.33] },
      { at: [18.46, 72.86, 60.2], axis: [0.94, 0, 0.34] },
    ]

    // The wing file is one blade along -Y. The round hub is the high-Y end.
    // Seat that ball on the origin so it lands in the cup.
    const wingPosition = geos.wing.attributes.position
    let wingTop = -Infinity
    for (let i = 0; i < wingPosition.count; i += 1) wingTop = Math.max(wingTop, wingPosition.getY(i))
    const ball = [0, 0, 0]
    let ballCount = 0
    for (let i = 0; i < wingPosition.count; i += 1) {
      if (wingPosition.getY(i) < wingTop - 8) continue
      ball[0] += wingPosition.getX(i)
      ball[1] += wingPosition.getY(i)
      ball[2] += wingPosition.getZ(i)
      ballCount += 1
    }
    geos.wing.translate(-ball[0] / ballCount, -ball[1] / ballCount, -ball[2] / ballCount)
    const spar = new THREE.Vector3(0, -1, 0)
    const chord = new THREE.Vector3(0, 0, 1)
    const wingFrame = new THREE.Matrix4().makeBasis(spar, chord, spar.clone().cross(chord)).transpose()

    const craft = new THREE.Group()
    const hullMesh = shade(geos.body, hull)
    hullMesh.userData.bodyShift = bodyShift
    cockpit = hullMesh
    craft.add(hullMesh)
    const forward = new THREE.Vector3(0, 0, 1)
    for (const socket of sockets) {
      for (const side of [1, -1]) {
        const out = dirFromFile([socket.axis[0] * side, socket.axis[1], socket.axis[2]])
        const along = forward.clone().addScaledVector(out, -out.dot(forward)).normalize()
        const turn = new THREE.Matrix4().makeBasis(out, along, out.clone().cross(along)).multiply(wingFrame)
        const geo = geos.wing.clone().applyMatrix4(turn)
        const pivot = new THREE.Group()
        pivot.position.copy(fromFile([socket.at[0] * side, socket.at[1], socket.at[2]]))
        pivot.userData.side = side
        const deg = THREE.MathUtils.degToRad
        pivot.rotation.set(deg(wingRotation.x), side * deg(wingRotation.y), side * deg(wingRotation.z))
        pivot.add(shade(geo, wingMat))
        craft.add(pivot)
        wingPivots.push(pivot)
      }
    }

    // Tail boom: the mount is the front end, the fork is the far end. The
    // file stands the boom up at about 36 degrees; lay it out behind the
    // fuselage with a slight rise. It leaves the top of the rear face so
    // the hatch can sit underneath.
    layFlat(geos.tail)
    geos.tail.rotateX(THREE.MathUtils.degToRad(6 - 36))
    const rear = endCenter(geos.body, 2, 'min')
    const rearTop = (() => {
      const position = geos.body.attributes.position
      const limit = geos.body.boundingBox.min.z + 8
      let top = -Infinity
      for (let i = 0; i < position.count; i += 1) {
        if (position.getZ(i) > limit) continue
        top = Math.max(top, position.getY(i))
      }
      return top
    })()
    const tailMount = endCenter(geos.tail, 2, 'max')
    geos.tail.translate(rear.x - tailMount.x, rearTop - 4 - tailMount.y, rear.z - tailMount.z)
    craft.add(shade(geos.tail, hull))

    layFlat(geos.feet)
    geos.feet.computeBoundingBox()
    const feetBox = geos.feet.boundingBox
    const feetHeight = feetBox.max.y - feetBox.min.y
    geos.feet.translate(
      -(feetBox.min.x + feetBox.max.x) / 2,
      -feetBox.min.y - (feetHeight - 8),
      -(feetBox.min.z + feetBox.max.z) / 2,
    )
    craft.add(shade(geos.feet, dark))

    // Barrels point forward, sunk slightly into the nose.
    geos.gun.rotateY(-Math.PI / 2)
    const nose = endCenter(geos.body, 2, 'max')
    geos.gun.computeBoundingBox()
    const gunBox = geos.gun.boundingBox
    geos.gun.translate(
      nose.x - (gunBox.min.x + gunBox.max.x) / 2,
      nose.y - (gunBox.min.y + gunBox.max.y) / 2 + 6,
      nose.z - gunBox.min.z - 6,
    )
    craft.add(shade(geos.gun, dark))

    // Rear entry. The hinge tab is the short end; the ramp runs back from it
    // and the two legs are the rear landing gear. Tip it down so the feet
    // meet the same ground as the front skids.
    layFlat(geos.door)
    const hinge = endCenter(geos.door, 2, 'max')
    geos.door.translate(-hinge.x, -hinge.y, -hinge.z)
    geos.door.rotateX(THREE.MathUtils.degToRad(ramp.rx))
    geos.door.rotateY(THREE.MathUtils.degToRad(ramp.ry))
    geos.door.rotateZ(THREE.MathUtils.degToRad(ramp.rz))
    const sill = (() => {
      const position = geos.body.attributes.position
      const limit = geos.body.boundingBox.min.z + 8
      let bottom = Infinity
      for (let i = 0; i < position.count; i += 1) {
        if (position.getZ(i) > limit) continue
        bottom = Math.min(bottom, position.getY(i))
      }
      return bottom
    })()
    geos.door.translate(rear.x + ramp.x, sill + ramp.y, rear.z + ramp.z)
    craft.add(shade(geos.door, hull))

    // Cockpit windows. Each list runs around the opening: rear top, rear lower,
    // then forward along the bottom, up the nose, and back along the top.
    const windowGlass = new THREE.MeshStandardMaterial({
      color: 0xc5d2d6,
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const addWindow = (corners) => {
      const center = corners.reduce((sum, corner) => sum.map((value, i) => value + corner[i]), [0, 0, 0])
        .map((value) => value / corners.length)
      const position = new Float32Array((corners.length + 1) * 3)
      ;[center, ...corners].forEach((corner, index) => {
        position[index * 3] = corner[0] + bodyShift.x
        position[index * 3 + 1] = corner[1] + bodyShift.y
        position[index * 3 + 2] = corner[2] + bodyShift.z
      })
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(position, 3))
      const index = []
      for (let i = 0; i < corners.length; i += 1) index.push(0, i + 1, ((i + 1) % corners.length) + 1)
      geo.setIndex(index)
      geo.computeVertexNormals()
      craft.add(new THREE.Mesh(geo, windowGlass))
    }
    addWindow([
      [-14.89, 67.83, -12.97],
      [-14.72, 63.00, -13.89],
      [-9.86, 41.34, 6.93],
      [-4.89, 33.60, 43.70],
      [-4.21, 38.39, 50.29],
      [-3.16, 50.97, 53.94],
      [-3.76, 56.89, 49.13],
    ])
    addWindow([
      [14.95, 69.60, -12.70],
      [14.75, 63.00, -13.89],
      [9.89, 41.34, 6.93],
      [3.57, 33.57, 43.68],
      [1.89, 39.00, 50.37],
      [3.19, 50.97, 53.94],
      [3.59, 55.47, 51.10],
    ])
    addWindow([
      [-14.92, 69.67, -12.70],
      [-5.70, 73.45, -19.10],
      [5.73, 71.62, -19.30],
      [14.95, 69.67, -12.70],
      [3.79, 56.89, 49.13],
      [-3.76, 59.24, 49.70],
    ])

    const lift = feetHeight - 8
    craft.children.forEach((child) => {
      child.position.y += child.userData.side ? 0 : lift
    })
    wingPivots.forEach((pivot) => { pivot.position.y += lift })

    const length = geos.body.boundingBox.max.z - geos.body.boundingBox.min.z
    craft.scale.setScalar((3.4 * 3) / length)
    const yaw = Math.atan2(pos.x - places.data.x, pos.z - places.data.z)
    // The feet sit on y = 0. Some wing tips hang below that.
    // deck: the top skin is a floor, so a fall from above lands on the craft.
    placeHull(bodyMap(craft, 0.5, 0, true), pos.x, pos.z, yaw)
    craft.position.set(pos.x, DATA_TOP, pos.z)
    craft.rotation.y = yaw
    const lod = distLod(craft, ornithopterLod.mid, ornithopterLod.far)
    scene.add(lod)
    movers.ornithopter = lod
    riseToGround(lod, pos.x, pos.z, 0)
  }

  // Cells where a mesh crosses body height. The open space under a roof stays free.
  // floor is the ground contact, in the same space as the mesh. Wings that dip
  // below the feet must not pull that contact down, or the hull is never solid.
  // withDeck also keeps the highest skin in each cell, so the top can be stood on.
  function bodyMap(root, cell = 0.5, floor = null, withDeck = false) {
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    const minX = box.min.x - cell
    const minZ = box.min.z - cell
    const cols = Math.ceil((box.max.x + cell - minX) / cell)
    const rows = Math.ceil((box.max.z + cell - minZ) / cell)
    const solid = new Uint8Array(cols * rows)
    const deck = withDeck ? new Float32Array(cols * rows) : null
    if (deck) deck.fill(NaN)
    const base = floor ?? box.min.y
    const mark = (x, y, z) => {
      const h = y - base
      if (h < 0.35 || h > 2.2) return
      const col = Math.floor((x - minX) / cell)
      const row = Math.floor((z - minZ) / cell)
      if (col < 0 || row < 0 || col >= cols || row >= rows) return
      solid[row * cols + col] = 1
    }
    // Flat and sloping skin. The highest face in a cell is the one you land on.
    const paintDeck = (a, b, c) => {
      const ux = b.x - a.x
      const uy = b.y - a.y
      const uz = b.z - a.z
      const vx = c.x - a.x
      const vy = c.y - a.y
      const vz = c.z - a.z
      const nx = uy * vz - uz * vy
      const ny = uz * vx - ux * vz
      const nz = ux * vy - uy * vx
      const len = Math.hypot(nx, ny, nz)
      const det = ux * vz - uz * vx
      if (len < 1e-6 || Math.abs(det) < 1e-4 || Math.abs(ny) / len < 0.2) return
      const minTX = Math.min(a.x, b.x, c.x)
      const maxTX = Math.max(a.x, b.x, c.x)
      const minTZ = Math.min(a.z, b.z, c.z)
      const maxTZ = Math.max(a.z, b.z, c.z)
      const c0 = Math.max(0, Math.floor((minTX - minX) / cell))
      const c1 = Math.min(cols - 1, Math.floor((maxTX - minX) / cell))
      const r0 = Math.max(0, Math.floor((minTZ - minZ) / cell))
      const r1 = Math.min(rows - 1, Math.floor((maxTZ - minZ) / cell))
      for (let row = r0; row <= r1; row += 1) {
        for (let col = c0; col <= c1; col += 1) {
          const wx = minX + (col + 0.5) * cell - a.x
          const wz = minZ + (row + 0.5) * cell - a.z
          const s = (wx * vz - wz * vx) / det
          const t = (wz * ux - wx * uz) / det
          if (s < -0.02 || t < -0.02 || s + t > 1.02) continue
          const y = a.y + s * uy + t * vy
          if (y < base + 0.45) continue
          const i = row * cols + col
          if (Number.isNaN(deck[i]) || y > deck[i]) deck[i] = y
        }
      }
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
        if (deck) paintDeck(a, b, c)
        for (const [p, q] of [[a, b], [b, c], [c, a]]) {
          const steps = Math.max(1, Math.ceil(p.distanceTo(q) / (cell * 0.5)))
          for (let s = 0; s <= steps; s += 1) {
            const f = s / steps
            mark(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, p.z + (q.z - p.z) * f)
          }
        }
      }
    })
    return { cell, minX, minZ, cols, rows, solid, deck }
  }

  const hulls = []
  function placeHull(map, x, z, yaw) {
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    const indexAt = (wx, wz) => {
      const dx = wx - x
      const dz = wz - z
      const col = Math.floor((dx * cos - dz * sin - map.minX) / map.cell)
      const row = Math.floor((dx * sin + dz * cos - map.minZ) / map.cell)
      if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return -1
      return row * map.cols + col
    }
    hulls.push({
      x, z, base: null,
      solidAt(wx, wz) {
        const i = indexAt(wx, wz)
        return i >= 0 && map.solid[i] === 1
      },
      deckAt(wx, wz) {
        if (!map.deck) return null
        const i = indexAt(wx, wz)
        if (i < 0) return null
        const h = map.deck[i]
        return Number.isNaN(h) ? null : h
      },
    })
  }
  function citadelCell(x, z) {
    if (!citadel || citadel.floor == null) return -1
    const k = citadel.indexAt(x, z)
    return k >= 0 && citadel.cover[k] ? k : -1
  }

  function seatHull(hull) {
    if (hull.base != null) return true
    const rock = terrain.heightAt(hull.x, hull.z)
    if (rock == null) return false
    const dune = terrain.duneAt(hull.x, hull.z)
    hull.base = dune != null && rock <= dune + 0.4 ? dune : rock
    return true
  }

  function blocked(x, z, foot) {
    const cell = citadelCell(x, z)
    if (cell >= 0 && citadel.wall[cell] && foot < citadel.floor + citadel.top[cell] - 0.2) return true
    for (const blocker of blockers) {
      if (foot >= (blocker.maxY ?? Infinity)) continue
      const dx = x - blocker.x
      const dz = z - blocker.z
      if (dx * dx + dz * dz < blocker.r * blocker.r) return true
    }
    for (const hull of hulls) {
      if (!seatHull(hull)) continue
      const deck = hull.deckAt(x, z)
      const onDeck = deck != null && foot >= hull.base + deck - 0.35
      if (!onDeck && foot < hull.base + 2.2 && hull.solidAt(x, z)) return true
      // The skin overhead. Feet on the ground stay clear; a head in the roof does not.
      const top = deck == null ? null : hull.base + deck
      if (top != null && !onDeck && foot + 2.5 > top - 0.15 && foot < top - 0.15) return true
    }
    return false
  }

  // The lowest roof above the feet, so a climb stops under the skin.
  function lidAt(x, z, foot) {
    let lid = null
    for (const hull of hulls) {
      if (!seatHull(hull)) continue
      const deck = hull.deckAt(x, z)
      if (deck == null) continue
      const top = hull.base + deck
      if (top <= foot + 0.4) continue
      if (lid == null || top < lid) lid = top
    }
    return lid
  }

  // Dune height only where the desert is the ground. On the range the rock wins.
  function desertAt(x, z) {
    const dune = terrain.duneAt(x, z)
    if (dune == null) return null
    const rock = terrain.heightAt(x, z)
    if (rock != null && rock > dune + 0.4) return null
    return dune
  }

  function floorsHere(x, z) {
    const floors = floorsAt(x, z).slice()
    const rock = terrain.heightAt(x, z)
    const dune = desertAt(x, z)
    if (dune != null) {
      const sand = floors.indexOf(0)
      if (sand >= 0) floors.splice(sand, 1)
      floors.push(dune)
      return floors
    }
    if (rock != null) floors.push(rock)
    // The roof is ground too, for anyone who comes over it from the rock.
    const cell = citadelCell(x, z)
    if (cell >= 0 && citadel.code[cell] !== 255) floors.push(citadel.floor + citadel.top[cell])
    // Where the rock is cut, the citadel floor is there even under rock left above the roof.
    if (cell >= 0 && citadel.code[cell]) floors.push(citadel.floor + citadel.walk[cell])
    return floors
  }

  // Below the cut height in the citadel, where the rock overhead is not a wall.
  function underCut(x, z, foot) {
    const cell = citadelCell(x, z)
    return cell >= 0 && citadel.code[cell] > 0 && foot < citadel.floor + citadel.lidAt(cell)
  }

  function canStride(x, z, foot) {
    if (blocked(x, z, foot)) return false
    // Dunes are open ground. The mountain face is still a wall.
    if (desertAt(x, z) != null) return true
    const rock = terrain.heightAt(x, z)
    // The sand floor sits under the range. A slope is a step; a face is a wall.
    if (rock != null && rock > foot + 1.2 && !underCut(x, z, foot)) return false
    const floors = floorsHere(x, z)
    // Any ground at or below the feet is a way through, including the drop
    // off the spawn rocks onto the sand. A short step up still counts.
    if (floors.some((floor) => floor <= foot + 1.2)) return true
    return foot > 0.5 && jetpackOn
  }

  function support(x, z, fromFoot, toFoot, grounded = true) {
    const dune = desertAt(x, z)
    // Stay on the dune underfoot, including walking up it. A long fall still
    // has to reach the sand before it counts. In the air, only crossing the
    // surface counts as a landing.
    if (grounded && dune != null && fromFoot >= dune - 1.6 && fromFoot <= dune + 0.5 && toFoot <= fromFoot + 0.05) return dune
    let stand = null
    const consider = (floor) => {
      const lands = toFoot <= floor + 0.04 && fromFoot + 0.02 >= floor
      const stepUp = grounded && floor > fromFoot && floor <= fromFoot + 1.2 && toFoot <= fromFoot + 0.05
      const stepDown = grounded && floor < fromFoot && floor >= fromFoot - 1.2 && toFoot <= fromFoot + 0.05
      if ((lands || stepUp || stepDown) && (stand == null || floor > stand)) stand = floor
    }
    for (const floor of floorsHere(x, z)) consider(floor)
    for (const hull of hulls) {
      if (!seatHull(hull)) continue
      const deck = hull.deckAt(x, z)
      if (deck != null) consider(hull.base + deck)
    }
    return stand
  }

  let activeId = null

  function update(time, dt) {
    let pending = false
    for (const item of rises) {
      if (item.done) continue
      // The desert height arrives first. Wait for the mountain too, or a prop
      // that belongs on the rock is buried at the basin and never lifted.
      // Props inside the citadel also wait for its floor, so they sit on it.
      const mountainsReady = terrain.heightAt(court.x, court.z) != null
      if (!mountainsReady || citadelPending) {
        pending = true
        continue
      }
      const rock = item.raw ? terrain.rockAt(item.x, item.z) : terrain.heightAt(item.x, item.z)
      const dune = terrain.duneAt(item.x, item.z)
      const ground = rock != null && (dune == null || rock > dune + 0.4) ? rock : dune
      item.object.position.y = (ground ?? 0) + item.extra
      item.done = true
    }
    if (pending === false && !areasSeated && terrain.heightAt(court.x, court.z) != null) {
      areasSeated = true
      const stand = (x, z) => {
        const rock = terrain.heightAt(x, z)
        const dune = terrain.duneAt(x, z)
        if (rock != null && (dune == null || rock > dune + 0.4)) return rock
        return dune
      }
      for (const item of interactables) {
        if (!item.follow) continue
        item.y = stand(item.x, item.z) ?? item.y
      }
      for (const blocker of blockers) {
        if (!blocker.follow) continue
        blocker.maxY = (stand(blocker.x, blocker.z) ?? 0) + blocker.extra
      }
    }
    // The renderer updates every LOD itself (autoUpdate), so no manual pass here.
    terrain.update(time, dt, camera)
    for (const item of floaters) {
      item.object.position.y = item.base + Math.sin(time * 1.15 + item.phase) * 0.04
    }
    updateSky(time)
    if (jetpackPack && !jetpackOn) {
      jetpackPack.rotation.y = time * 0.9
      jetpackPack.position.y = 0.46 + Math.sin(time * 1.6) * 0.03
    }
    for (const ring of rings) {
      const on = ring.userData.entryId === activeId
      ring.material.opacity = on ? 0.9 : 0.28
      const scale = on ? 1 + Math.sin(time * 3) * 0.045 : 1
      ring.scale.setScalar(scale)
    }
  }

  function pick(clientX, clientY) {
    pickPoint.set(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1,
    )
    raycaster.setFromCamera(pickPoint, camera)
    raycaster.far = 14
    const hits = raycaster.intersectObjects(pickables, false)
    for (const hit of hits) {
      if (hit.object.userData.entryId && isShown(hit.object)) {
        if (hit.object.userData.entryId === 'jetpack' && hit.distance > 4) return null
        const cv = hit.object.userData.cvButton
        const uv = hit.uv
        const onCv = Boolean(
          cv && uv
          && uv.x >= cv.u0 && uv.x <= cv.u1
          && uv.y >= cv.v0 && uv.y <= cv.v1,
        )
        return { id: hit.object.userData.entryId, cv: onCv, distance: hit.distance }
      }
    }
    return null
  }

  // Raycasting ignores `visible`, so a hidden prop (the taken jetpack) must be skipped here.
  function isShown(object) {
    for (let node = object; node; node = node.parent) {
      if (!node.visible) return false
    }
    return true
  }

  function nearest(x, z, foot = 0) {
    let best = null
    let bestDist = Infinity
    for (const item of interactables) {
      if (Math.abs((item.y || 0) - foot) > 2.4) continue
      const dist = Math.hypot(item.x - x, item.z - z)
      if (dist < item.radius && dist < bestDist) {
        best = item
        bestDist = dist
      }
    }
    return best
  }

  const wallCams = {
    'wall-left': { cam: [-1.55, 2.62, -0.55], look: [-5.5, 2.55, -0.55], fov: 52 },
    'wall-right': { cam: [1.55, 2.62, -0.55], look: [5.5, 2.55, -0.55], fov: 52 },
  }

  function wallNear(x, z) {
    const local = localFromWorld(x, z)
    if (local.z < -6.4 || local.z > 8 || Math.abs(local.x) > 5.35) return null
    if (local.x < -1.35) return 'wall-left'
    if (local.x > 1.35) return 'wall-right'
    return null
  }

  function projectView(id) {
    const spec = projectViews[id]
    if (!spec || !tentFrame) return null
    const cam = new THREE.Vector3(...spec.cam)
    const look = new THREE.Vector3(...spec.look)
    tentFrame.updateMatrixWorld(true)
    tentFrame.localToWorld(cam)
    tentFrame.localToWorld(look)
    const horiz = Math.hypot(look.x - cam.x, look.z - cam.z) || 1
    return {
      x: cam.x,
      y: cam.y,
      z: cam.z,
      yaw: Math.atan2(cam.x - look.x, cam.z - look.z),
      pitch: Math.atan2(cam.y - look.y, horiz),
      fov: 42,
    }
  }

  function wallView(id) {
    const panel = panelViews[id]
    if (panel) return poseFromLocal(panel.cam, panel.look, panel.fov)
    const spec = wallCams[id]
    if (!spec) return null
    return poseFromLocal(spec.cam, spec.look, spec.fov)
  }

  return {
    scene,
    camera,
    movers,
    interactables,
    floorsAt: floorsHere,
    canStride,
    support,
    lidAt,
    hasJetpack: () => jetpackOn,
    collectJetpack,
    playSky,
    update,
    pick,
    nearest,
    wallNear,
    wallView,
    projectView,
    zoneAt,
    setActive(id) { activeId = id },
    refreshTexts() { textures.refreshAll() },
    bootReady() {
      if (citadelPending) return false
      if (terrain.heightAt(court.x, court.z) == null) return false
      for (const item of rises) {
        if (!item.done) return false
      }
      return true
    },
  }
}

