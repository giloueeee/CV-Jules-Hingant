import { playCopy } from './content.js'

const TAU = Math.PI * 2

const countries = [
  { id: 'uk', x: 30, y: 18, fr: 'Royaume-Uni', en: 'United Kingdom' },
  { id: 'pl', x: 70, y: 20, fr: 'Pologne', en: 'Poland' },
  { id: 'de', x: 50, y: 34, fr: 'Allemagne', en: 'Germany' },
  { id: 'fr', x: 34, y: 48, fr: 'France', en: 'France' },
  { id: 'es', x: 18, y: 70, fr: 'Espagne', en: 'Spain' },
  { id: 'it', x: 48, y: 64, fr: 'Italie', en: 'Italy' },
  { id: 'ba', x: 60, y: 50, fr: 'Bosnie-Herzégovine', en: 'Bosnia and Herzegovina' },
  { id: 'gr', x: 74, y: 78, fr: 'Grèce', en: 'Greece' },
]

export function mountGame(stage, kind, getLang, hooks) {
  stage.replaceChildren()
  if (kind === 'drive') return mountDrive(stage, getLang, hooks)
  if (kind === 'pylon') return mountPylon(stage, getLang, hooks)
  return mountGeo(stage, getLang, hooks)
}

function text(kind, getLang) {
  return playCopy[kind][getLang()]
}

function mountDrive(stage, getLang, hooks) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  canvas.className = 'drive-track'
  const row = document.createElement('div')
  row.className = 'steer-row'
  const left = document.createElement('button')
  const right = document.createElement('button')
  left.type = 'button'
  right.type = 'button'
  left.textContent = '←'
  right.textContent = '→'
  left.setAttribute('aria-label', 'Left')
  right.setAttribute('aria-label', 'Right')
  row.append(left, right)
  stage.append(canvas, row)

  const ctx = canvas.getContext('2d')
  const steer = { left: false, right: false }
  let angle = -Math.PI / 2
  let offset = 0
  let velocity = 0
  let travel = 0
  let done = false
  let last = performance.now()
  let raf = 0
  const center = { x: 320, y: 180 }
  const radius = 112
  const limit = 26

  function hold(button, side) {
    const press = (event) => {
      event.preventDefault()
      steer[side] = true
    }
    const release = () => { steer[side] = false }
    button.addEventListener('pointerdown', press)
    button.addEventListener('pointerup', release)
    button.addEventListener('pointerleave', release)
    button.addEventListener('pointercancel', release)
  }
  hold(left, 'left')
  hold(right, 'right')

  function onKey(event) {
    const down = event.type === 'keydown'
    if (event.code === 'ArrowLeft' || event.code === 'KeyA' || event.code === 'KeyQ') steer.left = down
    if (event.code === 'ArrowRight' || event.code === 'KeyD') steer.right = down
    if (down && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) event.preventDefault()
  }
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!done) {
      const input = (steer.right ? 1 : 0) - (steer.left ? 1 : 0)
      const drift = Math.sin(angle * 2.2) * 58
      velocity += (input * 260 + drift) * dt
      velocity *= Math.exp(-2.4 * dt)
      offset += velocity * dt
      const onTrack = Math.abs(offset) <= limit
      if (!onTrack) {
        offset = Math.sign(offset) * limit
        velocity *= 0.45
      } else {
        travel += 0.95 * dt
      }
      const copy = text('drive', getLang)
      const lap = Math.min(99, Math.round((travel / TAU) * 100))
      hooks.onStatus(onTrack ? `${lap} %` : `${copy.off} · ${lap} %`)
      if (travel >= TAU) {
        done = true
        hooks.onStatus(copy.win)
        hooks.onWin()
      }
    }
    draw()
    raf = requestAnimationFrame(frame)
  }

  function draw() {
    const { x: cx, y: cy } = center
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#121212'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, TAU)
    ctx.strokeStyle = Math.abs(offset) > limit ? '#8a5a3a' : '#3d5362'
    ctx.lineWidth = 76
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, TAU)
    ctx.strokeStyle = 'rgba(244,242,238,0.35)'
    ctx.lineWidth = 2
    ctx.setLineDash([10, 12])
    ctx.stroke()
    ctx.setLineDash([])

    const nx = Math.cos(angle)
    const ny = Math.sin(angle)
    const px = cx + nx * radius + nx * offset
    const py = cy + ny * radius + ny * offset
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(angle + Math.PI / 2)
    ctx.fillStyle = '#e7e2da'
    ctx.fillRect(-16, -8, 32, 16)
    ctx.fillStyle = '#1a1c1e'
    ctx.fillRect(-6, -6, 14, 12)
    ctx.restore()
  }

  raf = requestAnimationFrame(frame)
  hooks.onStatus('0 %')

  return {
    destroy() {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      steer.left = false
      steer.right = false
    },
    refresh() {},
  }
}

function mountPylon(stage, getLang, hooks) {
  const img = document.createElement('img')
  img.className = 'pylon-shot'
  img.src = './images/pylon.jpg'
  img.alt = ''
  stage.append(img)
  let done = false

  function inside(x, y) {
    const onPole = x >= 0.29 && x <= 0.40 && y >= 0.42 && y <= 0.70
    const onBox = x >= 0.29 && x <= 0.96 && y >= 0.28 && y <= 0.46
    return onPole || onBox
  }

  function onClick(event) {
    if (done) return
    const rect = img.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    const copy = text('pylon', getLang)
    if (inside(x, y)) {
      done = true
      img.classList.add('is-hit')
      hooks.onStatus(copy.win)
      hooks.onWin()
    } else {
      img.classList.add('is-miss')
      hooks.onStatus(copy.miss)
      window.setTimeout(() => img.classList.remove('is-miss'), 180)
    }
  }
  img.addEventListener('click', onClick)
  return {
    destroy() { img.removeEventListener('click', onClick) },
    refresh() {},
  }
}

function mountGeo(stage, getLang, hooks) {
  const pool = ['fr', 'de', 'it', 'ba', 'es']
  const targetId = pool[Math.floor(Math.random() * pool.length)]
  const ask = document.createElement('p')
  ask.className = 'geo-ask'
  const board = document.createElement('div')
  board.className = 'geo-board'
  stage.append(ask, board)

  const buttons = new Map()
  for (const country of countries) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'geo-dot'
    button.style.left = `${country.x}%`
    button.style.top = `${country.y}%`
    button.setAttribute('aria-label', 'Place')
    const name = document.createElement('span')
    button.append(name)
    button.addEventListener('click', () => guess(country, button, name))
    board.append(button)
    buttons.set(country.id, button)
  }

  let done = false
  function paintAsk() {
    const country = countries.find((item) => item.id === targetId)
    const copy = text('geo', getLang)
    ask.textContent = `${copy.ask} ${country[getLang()]}`
  }
  paintAsk()

  function guess(country, button, name) {
    if (done || button.classList.contains('is-miss')) return
    if (country.id !== targetId) {
      button.classList.add('is-miss')
      name.textContent = country[getLang()]
      return
    }
    done = true
    button.classList.add('is-hit')
    name.textContent = country[getLang()]
    hooks.onStatus(text('geo', getLang).win)
    hooks.onWin()
  }

  return { destroy() {}, refresh: paintAsk }
}
