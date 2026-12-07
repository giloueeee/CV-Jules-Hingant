import * as THREE from 'three'

export function createTextures() {
  const items = []

  function live(width, height, draw, { transparent = false } = {}) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.MeshBasicMaterial({
      map: tex,
      transparent,
      depthWrite: !transparent,
    })
    const item = {
      material,
      refresh() {
        draw(ctx, width, height)
        tex.needsUpdate = true
      },
    }
    item.refresh()
    items.push(item)
    return item
  }

  function refreshAll() {
    for (const item of items) item.refresh()
  }

  return { live, refreshAll }
}

export function paintLines(ctx, width, height, lines, { bg = '#2a1c12', accent = null } = {}) {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)
  if (accent) {
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, 18, height)
  }

  const prepared = lines.map((line) => {
    let size = line.size || 64
    const weight = line.weight || 600
    const max = width - (accent ? 120 : 96)
    ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`
    while (size > 26 && ctx.measureText(line.text).width > max) {
      size -= 2
      ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`
    }
    return { ...line, size, weight }
  })

  const total = prepared.reduce((sum, line) => sum + line.size * 1.28, 0)
  let y = (height - total) / 2

  for (const line of prepared) {
    ctx.font = `${line.weight} ${line.size}px "Segoe UI", sans-serif`
    ctx.fillStyle = line.color || '#f4f2ee'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(line.text, width / 2 + (accent ? 8 : 0), y)
    y += line.size * 1.28
  }
}

export function paintCaption(ctx, width, height, title, subtitle) {
  ctx.clearRect(0, 0, width, height)
  const fade = ctx.createLinearGradient(0, 0, 0, height)
  fade.addColorStop(0, 'rgba(22, 14, 8, 0)')
  fade.addColorStop(0.28, 'rgba(22, 14, 8, 0.55)')
  fade.addColorStop(1, 'rgba(22, 14, 8, 0.9)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, width, height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f4f2ee'
  ctx.font = '600 78px "Segoe UI", sans-serif'
  ctx.fillText(title, width / 2, height * 0.42)
  ctx.fillStyle = '#d8d2c8'
  ctx.font = '500 42px "Segoe UI", sans-serif'
  ctx.fillText(subtitle, width / 2, height * 0.74)
}

export function quoteButtonRect(width, height) {
  const pad = 80
  const h = 101
  const w = Math.min(width - pad * 2, 440)
  return { x: (width - w) / 2, y: height - 64 - h, w, h }
}

export function quoteButtonUv(width, height) {
  const { x, y, w, h } = quoteButtonRect(width, height)
  return {
    u0: x / width,
    u1: (x + w) / width,
    v0: 1 - (y + h) / height,
    v1: 1 - y / height,
  }
}

export function paintQuote(ctx, width, height, quote, button) {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#2a1c12'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#f4f2ee'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.font = '500 58px "Segoe UI", sans-serif'
  const pad = 80
  const max = width - pad * 2
  const lines = []
  for (const block of quote.split('\n')) {
    if (!block.trim()) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of block.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width > max && line) {
        lines.push(line)
        line = word
      } else line = next
    }
    if (line) lines.push(line)
  }
  const lineH = 96
  lines.forEach((text, index) => ctx.fillText(text, pad, pad + index * lineH))
  const { x: buttonX, y: buttonY, w: buttonW, h: buttonH } = quoteButtonRect(width, height)
  ctx.fillStyle = '#c47a3a'
  ctx.beginPath()
  ctx.roundRect(buttonX, buttonY, buttonW, buttonH, 16)
  ctx.fill()
  ctx.fillStyle = '#fff6ea'
  ctx.font = '600 48px "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(button, width / 2, buttonY + buttonH / 2)
}

export function paintSkills(ctx, width, height, lang, boards) {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#2a1c12'
  ctx.fillRect(0, 0, width, height)

  const pad = width * 0.09
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f4f2ee'
  ctx.font = '600 90px "Segoe UI", sans-serif'
  const title = boards.skillsTitle[lang]
  const titleY = height * 0.085
  ctx.fillText(title, width / 2, titleY)
  const titleW = ctx.measureText(title).width
  ctx.strokeStyle = '#c47a3a'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo((width - titleW) / 2, titleY + 62)
  ctx.lineTo((width + titleW) / 2, titleY + 62)
  ctx.stroke()

  const items = boards.skills[lang]
  const leftCount = Math.ceil(items.length / 2)
  const listTop = height * 0.2
  const listBottom = height * 0.6
  const rowGap = (listBottom - listTop) / Math.max(1, leftCount - 1)
  const colX = [pad + 20, width / 2 + 14]
  ctx.textAlign = 'left'
  ctx.font = '500 56px "Segoe UI", sans-serif'
  items.forEach((item, index) => {
    const col = index < leftCount ? 0 : 1
    const row = index < leftCount ? index : index - leftCount
    const x = colX[col]
    const y = listTop + row * rowGap
    ctx.fillStyle = '#c47a3a'
    ctx.beginPath()
    ctx.arc(x, y, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f3eee6'
    ctx.fillText(item, x + 36, y + 2)
  })

  const splitY = height * 0.7
  ctx.strokeStyle = 'rgba(212, 195, 174, 0.4)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(pad, splitY)
  ctx.lineTo(width - pad, splitY)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#d2c3ae'
  ctx.font = '600 40px "Segoe UI", sans-serif'
  ctx.fillText(boards.sideTitle[lang].toUpperCase(), width / 2, height * 0.765)

  const extras = boards.side[lang].split(' · ').map((item) => item.trim()).filter(Boolean)
  ctx.font = '500 44px "Segoe UI", sans-serif'
  const chipGap = 20
  const chipH = 76
  const chipPads = extras.map((item) => {
    const w = ctx.measureText(item).width + 56
    return { item, w }
  })
  const chipsW = chipPads.reduce((sum, chip) => sum + chip.w, 0) + chipGap * (chipPads.length - 1)
  let chipX = (width - chipsW) / 2
  const chipY = height * 0.84 - chipH / 2
  for (const chip of chipPads) {
    ctx.fillStyle = '#3a281c'
    ctx.beginPath()
    ctx.roundRect(chipX, chipY, chip.w, chipH, 18)
    ctx.fill()
    ctx.fillStyle = '#ebe6de'
    ctx.fillText(chip.item, chipX + chip.w / 2, chipY + chipH / 2 + 1)
    chipX += chip.w + chipGap
  }
}

export function paintSprite(ctx, width, height, text) {
  ctx.clearRect(0, 0, width, height)
  let size = 86
  ctx.font = `600 ${size}px "Segoe UI", sans-serif`
  while (size > 34 && ctx.measureText(text).width > width - 80) {
    size -= 2
    ctx.font = `600 ${size}px "Segoe UI", sans-serif`
  }
  const textWidth = ctx.measureText(text).width
  const padX = 36
  const plateWidth = textWidth + padX * 2
  const plateHeight = size + 28
  const plateX = (width - plateWidth) / 2
  const plateY = (height - plateHeight) / 2
  ctx.fillStyle = 'rgba(42, 24, 12, 0.78)'
  ctx.beginPath()
  ctx.roundRect(plateX, plateY, plateWidth, plateHeight, 18)
  ctx.fill()
  ctx.fillStyle = '#f7f4ef'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width / 2, height / 2 + 2)
}
