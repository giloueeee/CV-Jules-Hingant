import * as THREE from 'three'
import { createWorld } from './world.js'
import { createControls } from './controls.js'
import { createUI } from './ui.js'
import { createAudio } from './audio.js'

const canvas = document.querySelector('#view')
const audio = createAudio()

// A phone or tablet has no mouse to look with. A trackpad still counts as a laptop.
function onMobile() {
  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPod|Windows Phone|IEMobile|Opera Mini/i.test(ua)) return true
  if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return true
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches
}

function createRenderer() {
  try {
    // MSAA at 1868×882 is too expensive on Intel UHD. Edges stay from the 1× pixel ratio.
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.02
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    // The sun does not move. Bake the map, then leave it.
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    return renderer
  } catch {
    return null
  }
}

if (onMobile()) {
  createUI(canvas, null, null, null).showMobile()
} else {
  const renderer = createRenderer()
  if (!renderer) {
    // No WebGL: the whole CV is still readable as text.
    createUI(canvas, null, null, null).showTextOnly()
  } else {
    start(renderer)
  }
}

function start(renderer) {
  let ui = null
  let opened = false
  let painted = 0
  const getLang = () => (document.documentElement.lang === 'en' ? 'en' : 'fr')

  const manager = new THREE.LoadingManager(undefined, (_url, loaded, total) => {
    ui?.setProgress(total ? loaded / total : 0)
  })
  const world = createWorld(manager, getLang)
  const controls = createControls(world.camera, world)
  ui = createUI(canvas, world, controls, audio)
  controls.bindLook(canvas)

  const maxRatio = Math.min(window.devicePixelRatio || 1, 1.75)
  const minRatio = 0.6
  let ratio = maxRatio
  let frames = 0
  let elapsed = 0

  function resize() {
    renderer.setPixelRatio(ratio)
    renderer.setSize(window.innerWidth, window.innerHeight)
    world.camera.aspect = window.innerWidth / window.innerHeight
    world.camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', resize)
  resize()

  function adapt(dt) {
    if (dt > 0.25) return
    frames += 1
    elapsed += dt
    if (frames < 60) return
    const average = elapsed / frames
    frames = 0
    elapsed = 0
    let next = ratio
    if (average > 0.026 && ratio > minRatio) next = Math.max(minRatio, ratio - 0.25)
    else if (average < 0.0145 && ratio < maxRatio) next = Math.min(maxRatio, ratio + 0.25)
    if (next !== ratio) {
      ratio = next
      resize()
    }
  }

  let last = performance.now()
  function frame(now) {
    const raw = (now - last) / 1000
    const dt = Math.min(0.05, raw)
    last = now
    if (!ui.blocksPlay() || controls.isInspecting()) controls.update(dt)
    audio.thrust(controls.status.thrusting && !ui.blocksPlay())
    world.update(now / 1000, dt)
    ui.update()
    const sceneReady = !opened && world.bootReady()
    if (sceneReady && painted === 0) renderer.shadowMap.needsUpdate = true
    renderer.render(world.scene, world.camera)
    if (sceneReady) {
      ui.setProgress(1)
      painted += 1
      if (painted >= 2) {
        opened = true
        ui.setReady()
      }
    }
    adapt(raw)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  if (import.meta.env.DEV) {
    window.__visit = {
      go(x, z, yaw = 0, pitch) { controls.teleport(x, z, yaw, pitch) },
      open(id) { ui.open(id) },
      play(id) { ui.play(id) },
      lang(next) { ui.setLang(next) },
      pos: () => controls.position(),
      jet() { world.collectJetpack() },
      stride(x, z, foot = 0) { return world.canStride(x, z, foot) },
      ratio: () => ratio,
      start() {
        document.querySelector('#enter').disabled = false
        document.querySelector('#enter').click()
      },
    }
  }
}
