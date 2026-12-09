import { spawn } from './layout.js'

const FORWARD = ['KeyW', 'ArrowUp']
const BACK = ['KeyS', 'ArrowDown']
const LEFT = ['KeyA', 'ArrowLeft']
const RIGHT = ['KeyD', 'ArrowRight']
const BLOCKED_KEYS = new Set([...FORWARD, ...BACK, ...LEFT, ...RIGHT, 'Space'])

const EYE = 2.5
const WALK = 9
const RUN = 11
const JET_SPEED = 7.4
const JUMP = 8.2
const GRAVITY = 26
const FALL_MAX = 16
const CEILING = 52
const SENSITIVITY = 0.0022

// Movement uses KeyboardEvent.code (physical keys), so ZQSD on AZERTY and
// WASD on QWERTY both work.
export function createControls(camera, world, baseFov = camera.fov) {
  const pos = { x: spawn.x, z: spawn.z }
  const velocity = { x: 0, z: 0 }
  const keys = new Set()
  let foot = spawn.y || 0
  let rise = 0
  let yaw = spawn.yaw || 0
  let pitch = -0.12
  let lastSafe = { x: pos.x, z: pos.z, foot }
  let bob = 0
  let bobAmount = 0
  let fov = baseFov
  let dragging = false
  let moved = 0
  let lastX = 0
  let lastY = 0
  let inspect = null
  let inspectFrom = null
  let inspectBlend = 0
  let grounded = true
  let spaceWas = false
  const status = { moving: false, running: false, thrusting: false }

  function lerpAngle(a, b, t) {
    let d = b - a
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    return a + d * t
  }

  apply()

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    keys.add(event.code)
    if (BLOCKED_KEYS.has(event.code) && !event.target.closest?.('input, textarea, select')) {
      event.preventDefault()
    }
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))
  window.addEventListener('blur', () => keys.clear())

  const held = (codes) => codes.some((code) => keys.has(code))

  function bindLook(surface) {
    // A laptop trackpad click usually moves a few pixels, so waiting for a
    // still click meant the first press never captured the mouse.
    let captureGesture = false
    // Chrome reports a huge movement on the event that captures the pointer.
    // Applying it, even clamped, yaws the view by a noticeable snap.
    let skipLockedLook = 0
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === surface) skipLockedLook = 2
    })
    surface.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      const wasLocked = document.pointerLockElement === surface
      captureGesture = false
      if (!wasLocked && !inspect) {
        const request = new CustomEvent('wantlock', { cancelable: true })
        surface.dispatchEvent(request)
        captureGesture = !request.defaultPrevented
      }
      dragging = true
      moved = 0
      lastX = event.clientX
      lastY = event.clientY
      // Pointer capture and pointer lock cancel each other.
      if (!captureGesture) surface.setPointerCapture?.(event.pointerId)
    })
    surface.addEventListener('pointermove', (event) => {
      const locked = document.pointerLockElement === surface
      if (inspect || (!dragging && !locked)) return
      let dx = locked ? event.movementX : event.clientX - lastX
      let dy = locked ? event.movementY : event.clientY - lastY
      if (!locked) {
        lastX = event.clientX
        lastY = event.clientY
      } else if (skipLockedLook > 0) {
        skipLockedLook -= 1
        return
      } else if (Math.abs(dx) > 90 || Math.abs(dy) > 90) {
        return
      }
      moved += Math.abs(dx) + Math.abs(dy)
      yaw -= dx * SENSITIVITY
      pitch = Math.max(-1.05, Math.min(1.05, pitch - dy * SENSITIVITY))
      apply()
    })
    surface.addEventListener('pointerup', (event) => {
      const wasDrag = moved > 8
      const capturing = captureGesture
      dragging = false
      captureGesture = false
      surface.releasePointerCapture?.(event.pointerId)
      // The press that captures the mouse is not also a click on the world.
      if (capturing || wasDrag) return
      surface.dispatchEvent(new CustomEvent('looktap', {
        detail: { x: event.clientX, y: event.clientY },
      }))
    })
    surface.addEventListener('contextmenu', (event) => event.preventDefault())
  }

  function update(dt) {
    if (inspect) {
      inspectBlend = Math.min(1, inspectBlend + dt / 0.72)
      const k = 1 - (1 - inspectBlend) ** 3
      const a = inspectFrom
      const b = inspect
      camera.position.set(
        a.x + (b.x - a.x) * k,
        a.y + (b.y - a.y) * k,
        a.z + (b.z - a.z) * k,
      )
      camera.rotation.order = 'YXZ'
      camera.rotation.y = lerpAngle(a.yaw, b.yaw, k)
      camera.rotation.x = a.pitch + (b.pitch - a.pitch) * k
      const nextFov = a.fov + (b.fov - a.fov) * k
      if (Math.abs(camera.fov - nextFov) > 0.02) {
        camera.fov = nextFov
        camera.updateProjectionMatrix()
      }
      return
    }

    let forward = (held(FORWARD) ? 1 : 0) - (held(BACK) ? 1 : 0)
    let strafe = (held(RIGHT) ? 1 : 0) - (held(LEFT) ? 1 : 0)
    const length = Math.hypot(forward, strafe)
    if (length > 1) {
      forward /= length
      strafe /= length
    }
    const wantRun = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const running = wantRun && !(world.hasJetpack() && !grounded)
    const speed = running ? RUN : WALK
    const wishX = (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * speed
    const wishZ = (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * speed
    const ease = 1 - Math.exp(-(length > 0 ? 12 : 16) * dt)
    velocity.x += (wishX - velocity.x) * ease
    velocity.z += (wishZ - velocity.z) * ease

    const nx = pos.x + velocity.x * dt
    const nz = pos.z + velocity.z * dt
    if (world.canStride(nx, pos.z, foot)) pos.x = nx
    else velocity.x = 0
    if (world.canStride(pos.x, nz, foot)) pos.z = nz
    else velocity.z = 0

    const space = keys.has('Space')
    const jumped = space && !spaceWas && grounded
    spaceWas = space
    const thrust = world.hasJetpack() && space && !grounded
    // A fall still lands at once. A small change of ground eases in, so a
    // stepped surface does not pop the camera.
    const takeGround = (stand) => {
      const gap = stand - foot
      if (gap < -0.45 || gap > 0.45) foot = stand
      else foot += gap * (1 - Math.exp(-28 * dt))
      rise = 0
      lastSafe = { x: pos.x, z: pos.z, foot }
    }
    if (!thrust && rise <= 0 && foot < 0.5) {
      const floors = world.floorsAt(pos.x, pos.z)
      const rock = floors.length ? Math.max(...floors) : 0
      if (rock > foot + 0.6) takeGround(rock)
    }
    if (jumped) rise = JUMP
    else if (thrust) rise += (JET_SPEED - rise) * (1 - Math.exp(-9 * dt))
    else rise = Math.max(-FALL_MAX, rise - GRAVITY * dt)

    let nextFoot = foot + rise * dt
    if (rise > 0) {
      const lid = world.lidAt(pos.x, pos.z, foot)
      if (lid != null && nextFoot + EYE > lid - 0.15) {
        nextFoot = Math.max(foot, lid - EYE - 0.15)
        rise = 0
      }
    }
    const stand = rise > 0 ? null : world.support(pos.x, pos.z, foot, nextFoot, grounded)
    if (stand != null) {
      takeGround(stand)
    } else {
      foot = nextFoot
      // Below the basin, not merely below the plateau. The desert floor is under 0.
      if (foot < -48) {
        pos.x = lastSafe.x
        pos.z = lastSafe.z
        foot = lastSafe.foot
        rise = 0
        velocity.x = 0
        velocity.z = 0
      }
    }
    if (foot > CEILING) {
      foot = CEILING
      rise = Math.min(rise, 0)
    }

    const planar = Math.hypot(velocity.x, velocity.z)
    grounded = stand != null
    status.moving = grounded && planar > 0.4
    status.running = status.moving && running
    status.thrusting = thrust

    bob += planar * dt * (running ? 1.5 : 1.8)
    bobAmount += ((grounded ? Math.min(1, planar / WALK) : 0) - bobAmount) * (1 - Math.exp(-8 * dt))

    const targetFov = baseFov + (status.running ? 4 : 0) + (thrust ? 3 : 0)
    fov += (targetFov - fov) * (1 - Math.exp(-6 * dt))
    if (Math.abs(camera.fov - fov) > 0.02) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    apply()
  }

  function apply() {
    const sway = Math.sin(bob * Math.PI) * 0.035 * bobAmount
    camera.position.set(pos.x, foot + EYE + sway, pos.z)
    camera.rotation.order = 'YXZ'
    camera.rotation.y = yaw
    camera.rotation.x = pitch
  }

  function teleport(x, z, nextYaw = yaw, nextPitch = pitch) {
    pos.x = x
    pos.z = z
    yaw = nextYaw
    pitch = nextPitch
    velocity.x = 0
    velocity.z = 0
    rise = 0
    const floors = world.floorsAt(x, z)
    foot = floors.length ? Math.max(...floors) : 0
    lastSafe = { x, z, foot }
    apply()
  }

  function setInspect(pose) {
    if (pose) {
      inspectFrom = {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        yaw: camera.rotation.y,
        pitch: camera.rotation.x,
        fov: camera.fov,
      }
      inspect = pose
      inspectBlend = 0
      return
    }
    pos.x = camera.position.x
    pos.z = camera.position.z
    yaw = camera.rotation.y
    pitch = Math.max(-1.05, Math.min(1.05, camera.rotation.x))
    foot = camera.position.y - EYE
    fov = camera.fov
    velocity.x = 0
    velocity.z = 0
    rise = 0
    bobAmount = 0
    lastSafe = { x: pos.x, z: pos.z, foot }
    inspect = null
    inspectFrom = null
    inspectBlend = 0
    apply()
  }

  return {
    bindLook,
    update,
    teleport,
    setInspect,
    isInspecting: () => inspect != null,
    status,
    position: () => ({ x: pos.x, z: pos.z, y: foot }),
  }
}
