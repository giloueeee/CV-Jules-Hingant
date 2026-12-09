import { entries, links, playCopy, tentProjects, ui } from './content.js'
import { mountGame } from './games.js'

const $ = (selector) => document.querySelector(selector)
const LINK_KEYS = ['site', 'linkedin', 'github']
const TEXT_SECTIONS = ['data', 'intl', 'make']
const FOCUSABLE = 'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])'
const WALL_OF = {
  'wall-left': 'wall-left',
  'wall-right': 'wall-right',
  portrait: 'wall-left',
  quote: 'wall-left',
  studies: 'wall-right',
  skills: 'wall-right',
}

function externalLink(href, label) {
  const a = document.createElement('a')
  a.href = href
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  a.textContent = label
  return a
}

function fillList(list, items) {
  list.replaceChildren()
  for (const item of items) {
    const li = document.createElement('li')
    li.textContent = item
    list.appendChild(li)
  }
}

export function createUI(canvas, world, controls, audio) {
  const gate = $('#gate')
  const boot = $('#boot')
  const bootFill = $('#boot-fill')
  const bootBar = $('#boot-bar')
  const bootLabel = $('#boot-label')
  const bootPct = $('#boot-pct')
  const card = $('#card')
  const play = $('#play')
  const textPage = $('#text')
  const prompt = $('#prompt')
  const crosshair = $('#crosshair')
  const zoneLabel = $('#zone')
  const hintLabel = $('#hint')
  const boost = $('#boost')
  const resume = $('#resume')
  const langButton = $('#lang')
  const soundButton = $('#sound')
  const enterButton = $('#enter')
  const openText = $('#open-text')
  const linkRow = $('#links')
  const dialogs = [textPage, play, card]

  let lang = loadPref('vie-lang') === 'en' ? 'en' : 'fr'
  let soundOn = loadPref('vie-sound') === 'on'
  let started = false
  let ready = false
  let progress = 0
  let openId = null
  let playId = null
  let playToken = 0
  let stopPlay = null
  let textOpen = false
  let textLocked = false
  let targetId = null
  let lockedOnce = false
  let returnFocus = null
  let wallFocus = null
  let projectLook = false
  let panelFocus = null
  let hoverHit = null
  let lookAtHit = null
  let pointer = null
  let boostUntil = 0

  const copy = () => ui[lang]
  const blocksPlay = () => !started || openId !== null || playId !== null || textOpen
  const isLocked = () => document.pointerLockElement === canvas

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value
  }

  function setHidden(element, hidden) {
    if (element.hidden !== hidden) element.hidden = hidden
  }

  function lockPointer() {
    if (wallFocus) return false
    if (!world || !canvas.requestPointerLock) return false
    try {
      const request = canvas.requestPointerLock()
      request?.catch?.(() => {})
      return true
    } catch {
      return false
    }
  }

  function releasePointer() {
    if (document.pointerLockElement) document.exitPointerLock()
  }

  // Pointer lock hides the system cursor. The wall view needs it for clicking.
  function showCursor() {
    canvas.style.cursor = panelFocus ? 'pointer' : 'default'
  }

  function hideCursor() {
    canvas.style.cursor = 'none'
  }

  // ------------------------------------------------------------ chrome

  function renderChrome() {
    const text = copy()
    document.documentElement.lang = lang
    document.title = text.title
    setText($('#gate-role'), text.role)
    setText($('#gate-pitch'), '')
    setText($('#gate-intro'), '')
    setText($('#gate-controls'), text.controls)
    setText(openText, text.textVersion)
    setText(langButton, text.lang)
    setText($('#close'), text.close)
    $('#card-prev').setAttribute('aria-label', text.previous)
    $('#card-next').setAttribute('aria-label', text.next)
    setText($('#play-close'), text.close)
    setText($('#text-close'), text.textBack)
    setText($('#text-title'), text.textTitle)
    setText(boost, text.boost)
    setText(resume, text.resume)
    setText($('#mobile-note'), text.mobile)
    paintBoot()
    paintEnter()
    paintSound()
    linkRow.replaceChildren(...LINK_KEYS.map((key) => externalLink(links[key], text.linkLabels[key])))
    if (openId) fillCard(openId)
    if (playId) fillPlay()
    if (textOpen) fillTextPage()
    world?.refreshTexts()
  }

  function paintBoot() {
    if (!boot || boot.hidden) return
    const pct = Math.round(progress * 100)
    setText(bootLabel, copy().loading)
    setText(bootPct, `${pct} %`)
    if (bootFill) bootFill.style.transform = `scaleX(${progress})`
    bootBar?.setAttribute('aria-valuenow', String(pct))
    boot.setAttribute('aria-busy', ready ? 'false' : 'true')
  }

  function hideBoot() {
    if (!boot || boot.hidden) return
    paintBoot()
    boot.classList.add('is-done')
    const finish = () => { boot.hidden = true }
    boot.addEventListener('transitionend', finish, { once: true })
    setTimeout(finish, 700)
  }

  function paintEnter() {
    setText(enterButton, copy().enter)
    enterButton.disabled = !ready
  }

  function paintSound() {
    const text = copy()
    setText(soundButton, soundOn ? text.soundOn : text.soundOff)
    soundButton.setAttribute('aria-pressed', String(soundOn))
    soundButton.setAttribute('aria-label', text.sound)
  }

  // ------------------------------------------------------------ entries

  function fillEntry(parts, entry) {
    parts.kicker.textContent = entry.kicker[lang]
    parts.title.textContent = entry.title[lang]
    parts.body.replaceChildren(...entry.paragraphs[lang].map((paragraph) => {
      const p = document.createElement('p')
      p.textContent = paragraph
      return p
    }))
    fillList(parts.tags, entry.tags?.[lang] || [])
    parts.actions.replaceChildren(...(entry.actions || []).map((action) => externalLink(action.href, action.label[lang])))
  }

  const cardParts = {
    kicker: $('#card-kicker'),
    title: $('#card-title'),
    body: $('#card-body'),
    tags: $('#card-tags'),
    actions: $('#card-actions'),
  }

  function fillCard(id) {
    const entry = entries[id]
    fillEntry(cardParts, entry)
    const photo = $('#card-photo')
    const media = $('#card-media')
    const play = $('#card-play')
    const main = $('#card-main')
    const sheet = $('#card-sheet')
    if (entry.image) {
      photo.src = entry.image
      photo.alt = entry.title[lang]
      media.hidden = false
      sheet.classList.add('has-photo')
      sheet.classList.toggle('has-wide-photo', Boolean(entry.imageWide))
      media.classList.toggle('is-wide', Boolean(entry.imageWide))
      main.classList.toggle('is-centered', Boolean(entry.imageCenter))
      play.hidden = !entry.imagePlay
      if (entry.imageLink) {
        media.href = entry.imageLink
        media.target = '_blank'
        media.rel = 'noopener noreferrer'
      } else {
        media.removeAttribute('href')
        media.removeAttribute('target')
        media.removeAttribute('rel')
      }
    } else {
      photo.removeAttribute('src')
      photo.alt = ''
      media.hidden = true
      play.hidden = true
      sheet.classList.remove('has-photo', 'has-wide-photo')
      media.classList.remove('is-wide')
      main.classList.remove('is-centered')
      media.removeAttribute('href')
    }
    const touring = tentProjects.includes(id)
    $('#card-prev').hidden = !touring
    $('#card-next').hidden = !touring
  }

  function stepProject(step) {
    const index = tentProjects.indexOf(openId)
    if (index < 0) return
    const next = tentProjects[(index + step + tentProjects.length) % tentProjects.length]
    open(next)
  }

  function fillTextPage() {
    const text = copy()
    setText($('#text-note'), textLocked ? text.noWebgl : text.textIntro)
    const body = $('#text-body')
    body.replaceChildren()
    for (const zone of TEXT_SECTIONS) {
      const section = document.createElement('section')
      const heading = document.createElement('h3')
      heading.textContent = text.textSections[zone]
      section.appendChild(heading)
      for (const [id, entry] of Object.entries(entries)) {
        if (entry.zone !== zone) continue
        const article = document.createElement('article')
        const parts = {
          kicker: Object.assign(document.createElement('p'), { className: 'entry-kicker' }),
          title: document.createElement('h4'),
          body: document.createElement('div'),
          tags: Object.assign(document.createElement('ul'), { className: 'tags' }),
          actions: Object.assign(document.createElement('div'), { className: 'entry-actions' }),
        }
        fillEntry(parts, entry)
        article.id = `text-${id}`
        article.append(parts.kicker, parts.title, parts.body, parts.tags, parts.actions)
        section.appendChild(article)
      }
      body.appendChild(section)
    }
  }

  function fillPlay() {
    const text = playCopy[entries[playId].game][lang]
    setText($('#play-kicker'), text.kicker)
    setText($('#play-title'), text.title)
    setText($('#play-help'), text.help)
    setText($('#play-skip'), text.skip)
    stopPlay?.refresh()
  }

  // ------------------------------------------------------------ dialogs

  function showDialog(dialog, focusTarget) {
    returnFocus = document.activeElement
    dialog.hidden = false
    prompt.hidden = true
    releasePointer()
    focusTarget.focus()
  }

  function afterDialogClosed() {
    if (returnFocus?.isConnected && returnFocus !== document.body && !gate.hidden) returnFocus.focus()
    returnFocus = null
    if (started && !blocksPlay() && !wallFocus) lockPointer()
  }

  function open(id) {
    if (!entries[id] || !started) return
    openId = id
    fillCard(id)
    const pose = world?.projectView?.(id)
    if (pose) {
      projectLook = true
      controls?.setInspect(pose)
    }
    showDialog(card, $('#close'))
  }

  function closeCard() {
    if (!openId) return
    const leaving = openId
    openId = null
    card.hidden = true
    if (projectLook) {
      projectLook = false
      const pose = world?.projectView?.(leaving)
      controls?.setInspect(null)
      if (pose) {
        const back = leaving === 'bank' || leaving === 'geo'? 0.6 : 0
        controls.teleport(
          pose.x + Math.sin(pose.yaw) * back,
          pose.z + Math.cos(pose.yaw) * back,
          pose.yaw,
          pose.pitch,
        )
      }
    }
    afterDialogClosed()
  }

  function openPlay(id) {
    closePlay(false)
    playId = id
    const token = ++playToken
    showDialog(play, $('#play-close'))
    stopPlay = mountGame($('#play-stage'), entries[id].game, () => lang, {
      onStatus(message) { setText($('#play-status'), message) },
      onWin() {
        window.setTimeout(() => {
          if (token === playToken) revealProject()
        }, 650)
      },
    })
    fillPlay()
  }

  function closePlay(restore = true) {
    playToken += 1
    stopPlay?.destroy()
    stopPlay = null
    playId = null
    play.hidden = true
    setText($('#play-status'), '')
    $('#play-stage').replaceChildren()
    if (restore) afterDialogClosed()
  }

  function revealProject() {
    const id = playId
    closePlay(false)
    if (id) open(id)
  }

  function openTextPage(locked = false) {
    textLocked = locked
    textOpen = true
    fillTextPage()
    $('#text-close').hidden = locked
    gate.hidden = true
    showDialog(textPage, locked ? $('#text-title') : $('#text-close'))
    textPage.scrollTop = 0
  }

  function closeTextPage() {
    if (!textOpen || textLocked) return
    textOpen = false
    textPage.hidden = true
    if (!started) gate.hidden = false
    afterDialogClosed()
    if (!started) enterButton.focus()
  }

  // ------------------------------------------------------------ actions

  function activate(id) {
    if (!entries[id] || !started) return
    if (entries[id].game) openPlay(id)
    else open(id)
  }

  function lookAt(id) {
    const pose = world.wallView(id)
    if (!pose || !controls) return false
    controls.setInspect(pose)
    return true
  }

  function enterWall(id) {
    if (!lookAt(id)) return
    wallFocus = id
    panelFocus = null
    hoverHit = null
    releasePointer()
    showCursor()
  }

  function focusPanel(id) {
    if (!lookAt(id)) return
    wallFocus = WALL_OF[id] || wallFocus
    panelFocus = id
    releasePointer()
    showCursor()
  }

  function backToWall() {
    if (!wallFocus) return
    panelFocus = null
    lookAt(wallFocus)
    showCursor()
  }

  function leaveWall() {
    if (!wallFocus) return
    panelFocus = null
    wallFocus = null
    hoverHit = null
    hideCursor()
    controls?.setInspect(null)
    if (started && !blocksPlay()) lockPointer()
  }

  function openCv() {
    window.open(links.cv, '_blank', 'noopener,noreferrer')
  }

  function tryActivate(id, hit = null) {
    if (!id || blocksPlay()) return
    if (id === 'jetpack') {
      if (!world.hasJetpack()) {
        world.collectJetpack()
        boostUntil = performance.now() + 5000
        boost.classList.remove('is-out')
      }
      return
    }
    if (id === 'sky-show') {
      world.playSky()
      return
    }
    if (hit?.cv) {
      openCv()
      return
    }
    const wall = WALL_OF[id]
    if (!wallFocus && wall && id !== wall) {
      focusPanel(id)
      return
    }
    if (!wallFocus && wall) {
      enterWall(wall)
      return
    }
    if (wallFocus) {
      if (id === wallFocus || id === panelFocus) return
      if (wall) focusPanel(id)
      return
    }
    activate(id)
  }

  function setLang(next) {
    lang = next === 'en' ? 'en' : 'fr'
    savePref('vie-lang', lang)
    renderChrome()
  }

  function setSound(next) {
    soundOn = next
    savePref('vie-sound', soundOn ? 'on' : 'off')
    if (started || soundOn) audio?.setEnabled(soundOn)
    paintSound()
  }

  function setProgress(value) {
    progress = Math.max(progress, Math.min(1, value))
    if (!ready) paintBoot()
  }

  function setReady() {
    if (ready) return
    ready = true
    progress = 1
    paintEnter()
    hideBoot()
    if (!started && !textOpen) enterButton.focus({ preventScroll: true })
  }

  langButton.addEventListener('click', () => {
    setLang(lang === 'fr' ? 'en' : 'fr')
    langButton.blur()
  })
  soundButton.addEventListener('click', () => {
    setSound(!soundOn)
    soundButton.blur()
  })
  function begin() {
    if (!ready || started || textOpen) return
    started = true
    gate.hidden = true
    if (soundOn) audio?.setEnabled(true)
    lockPointer()
  }

  enterButton.addEventListener('click', begin)
  canvas.addEventListener('wantlock', (event) => {
    if (!started || blocksPlay() || wallFocus || !lockPointer()) event.preventDefault()
  })
  openText.addEventListener('click', () => openTextPage(false))
  $('#close').addEventListener('click', closeCard)
  $('#card-prev').addEventListener('click', () => stepProject(-1))
  $('#card-next').addEventListener('click', () => stepProject(1))
  $('#play-close').addEventListener('click', () => closePlay())
  $('#play-skip').addEventListener('click', revealProject)
  $('#text-close').addEventListener('click', closeTextPage)
  card.addEventListener('click', (event) => {
    if (event.target === card) closeCard()
  })
  play.addEventListener('click', (event) => {
    if (event.target === play) closePlay()
  })
  resume.addEventListener('click', lockPointer)

  window.addEventListener('keydown', (event) => {
    if ((event.code === 'ArrowLeft' || event.code === 'ArrowRight') && openId && tentProjects.includes(openId)) {
      event.preventDefault()
      stepProject(event.code === 'ArrowRight' ? 1 : -1)
      return
    }
    if (event.code === 'Escape') {
      if (textOpen) closeTextPage()
      else if (playId) closePlay()
      else if (openId) closeCard()
      else if (panelFocus) backToWall()
      else if (wallFocus) leaveWall()
      return
    }
    if (event.code === 'Tab') {
      const dialog = dialogs.find((item) => !item.hidden)
      if (dialog) trapFocus(event, dialog)
      return
    }
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.code === 'KeyM' && started && !blocksPlay()) setSound(!soundOn)
    if (event.code === 'KeyE' && !blocksPlay() && targetId) tryActivate(targetId, lookAtHit)
  })

  function trapFocus(event, dialog) {
    const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((item) => item.offsetParent !== null)
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (!dialog.contains(document.activeElement)) {
      event.preventDefault()
      first.focus()
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  document.addEventListener('pointerlockchange', () => {
    if (isLocked()) lockedOnce = true
    else if (wallFocus) showCursor()
  })

  canvas.addEventListener('pointermove', (event) => {
    pointer = { x: event.clientX, y: event.clientY }
    if (!wallFocus || blocksPlay() || !world) {
      hoverHit = null
      if (!wallFocus && started && !blocksPlay()) hideCursor()
      return
    }
    hoverHit = world.pick(event.clientX, event.clientY)
    canvas.style.cursor = panelFocus || hoverHit ? 'pointer' : 'default'
  })

  // What the crosshair, or the free cursor, is pointing at. Standing nearby is not enough.
  function aimedHit() {
    if (!world || blocksPlay()) return null
    if (isLocked()) return world.pick(window.innerWidth / 2, window.innerHeight / 2)
    if (wallFocus) return hoverHit
    if (!pointer) return null
    return world.pick(pointer.x, pointer.y)
  }

  canvas.addEventListener('looktap', (event) => {
    if (blocksPlay() || !world) return
    const locked = isLocked()
    const x = locked ? window.innerWidth / 2 : event.detail.x
    const y = locked ? window.innerHeight / 2 : event.detail.y
    const hit = world.pick(x, y)
    // A close-up stays only when the click lands on the other plate.
    if (panelFocus) {
      if (hit && hit.id !== panelFocus && hit.id !== wallFocus && WALL_OF[hit.id] === wallFocus) focusPanel(hit.id)
      else backToWall()
      return
    }
    if (wallFocus) {
      if (hit && WALL_OF[hit.id]) tryActivate(hit.id, hit)
      else leaveWall()
      return
    }
    if (hit) tryActivate(hit.id, hit)
    else if (!locked && !wallFocus) lockPointer()
  })

  // ------------------------------------------------------------ per frame

  function update() {
    if (!world) return
    const here = controls.position()
    const zone = world.zoneAt(here.x, here.z)
    setText(zoneLabel, copy().zones[zone])

    const busy = blocksPlay()
    const aimed = aimedHit()
    lookAtHit = aimed
    targetId = aimed?.id || null
    world.setActive(targetId)
    if (!wallFocus && started && !busy) hideCursor()

    const text = copy()
    const showPrompt = started && !busy && (targetId || wallFocus)
    setHidden(prompt, !showPrompt)
    if (panelFocus) setText(prompt, text.backToWall)
    else if (aimed?.cv) setText(prompt, `${entries.about.actions[0].label[lang]}  ·  ${text.prompt}`)
    else if (wallFocus && !targetId) setText(prompt, text.inspectHint)
    else if (targetId === 'wall-left' || targetId === 'wall-right') setText(prompt, text.inspectWall)
    else if (targetId === 'jetpack') setText(prompt, text.takeJetpack)
    else if (targetId === 'sky-show') setText(prompt, text.triggerShow)
    else if (targetId === 'portrait') setText(prompt, text.inspectImage)
    else if (targetId === 'quote') setText(prompt, text.inspectText)
    else if (targetId === 'skills') setText(prompt, text.inspectSkills)
    else if (targetId === 'studies') setText(prompt, text.inspectStudies)
    else if (targetId && entries[targetId]) setText(prompt, `${entries[targetId].title[lang]}  ·  ${entries[targetId].game ? text.play : text.prompt}`)

    prompt.classList.toggle('is-callout', targetId === 'sky-show' && showPrompt)
    crosshair.classList.toggle('is-active', Boolean(targetId))
    setHidden(crosshair, !started || busy || !isLocked() || wallFocus)

    setText(hintLabel, '')
    const now = performance.now()
    const boostLive = boostUntil > 0 && now < boostUntil
    const boostFading = boostUntil > 0 && now >= boostUntil && now < boostUntil + 700
    const showBoost = world.hasJetpack() && !busy && !wallFocus && (boostLive || boostFading)
    boost.classList.toggle('is-out', Boolean(showBoost && !boostLive))
    setHidden(boost, !showBoost)
    setHidden(resume, !lockedOnce || isLocked() || busy || wallFocus)
  }

  renderChrome()

  return {
    blocksPlay,
    open,
    play: openPlay,
    setLang,
    setProgress,
    setReady,
    update,
    showTextOnly() {
      hideBoot()
      openTextPage(true)
    },
    showMobile() {
      document.body.classList.add('is-mobile')
      hideBoot()
      gate.hidden = true
      $('#mobile').hidden = false
    },
  }
}

function loadPref(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function savePref(key, value) {
  try { localStorage.setItem(key, value) } catch { /* private mode */ }
}
