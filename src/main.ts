import './styles/tokens.css'
import './styles/layout.css'
import './styles/chat.css'
import './styles/scenes.css'

import defaultSample from '../examples/sample.json'
import { OPENING_PRESET } from './config/presets'
import { themeStore, type CapsuleStyle, type FontPreset } from './config/theme'
import { PointerChoreographer } from './engine/pointer'
import { Scheduler } from './engine/scheduler'
import { TransitionManager } from './engine/transitions'
import {
  decode,
  encode,
  getRecipientName,
  model,
  parseJson,
  type Capsule,
} from './model'
import { createChapterScene } from './scenes/chapter-scenes'
import { createLetterScene, createSealScene } from './scenes/closing-scenes'
import { OpeningScene } from './scenes/opening-scene'
import type { SceneContext, SceneController } from './scenes/types'
import { buildPosterSlides, exportPosterPng, renderPosterCanvas, type PosterSlide } from './visuals/poster'

const studio = document.getElementById('studio') as HTMLElement
const stage = document.getElementById('stage') as HTMLElement
const scenesRoot = document.getElementById('scenesRoot') as HTMLElement
const progressBar = document.getElementById('progressBar') as HTMLElement
const sceneNav = document.getElementById('sceneNav') as HTMLElement
const railTitle = document.getElementById('railTitle') as HTMLElement
const noteTitle = document.getElementById('noteTitle') as HTMLElement
const noteBody = document.getElementById('noteBody') as HTMLElement
const btnAuto = document.getElementById('btnAuto') as HTMLButtonElement
const btnReplay = document.getElementById('btnReplay') as HTMLButtonElement
const btnHideRail = document.getElementById('btnHideRail') as HTMLButtonElement
const btnShowRail = document.getElementById('btnShowRail') as HTMLButtonElement
const beatBtns = [...document.querySelectorAll('.beat-btn')] as HTMLButtonElement[]

const dirDrawer = document.getElementById('dirDrawer') as HTMLElement
const dirTitle = document.getElementById('dirTitle') as HTMLElement
const dirSub = document.getElementById('dirSub') as HTMLElement
const dirList = document.getElementById('dirList') as HTMLElement
const dirCopyLinkBtn = document.getElementById('dirCopyLinkBtn') as HTMLButtonElement

const posterModal = document.getElementById('posterModal') as HTMLElement
const posterModalTitle = document.getElementById('posterModalTitle') as HTMLElement
const posterCanvas = document.getElementById('posterCanvas') as HTMLCanvasElement
const posterPreviewImg = document.getElementById('posterPreviewImg') as HTMLImageElement
const posterPrevBtn = document.getElementById('posterPrevBtn') as HTMLButtonElement
const posterNextBtn = document.getElementById('posterNextBtn') as HTMLButtonElement
const posterDownloadBtn = document.getElementById('posterDownloadBtn') as HTMLButtonElement

const stageToast = document.getElementById('stageToast') as HTMLElement
const stageToastText = document.getElementById('stageToastText') as HTMLElement
const stageToastSample = document.getElementById('stageToastSample') as HTMLButtonElement
const stageToastClose = document.getElementById('stageToastClose') as HTMLButtonElement
const jsonFileInput = document.getElementById('jsonFileInput') as HTMLInputElement

const sched = new Scheduler()
const pointer = new PointerChoreographer(
  stage,
  document.getElementById('simPointer') as HTMLElement,
  document.getElementById('clickRipple') as HTMLElement,
  sched,
)
const transitions = new TransitionManager(
  [],
  document.getElementById('frostedVeil') as HTMLElement,
  sched,
)

themeStore.attach(stage)

let currentCapsule: Capsule = model.parse(defaultSample)
let controllers: SceneController[] = []
let progFills: HTMLElement[] = []
let navBtns: HTMLButtonElement[] = []
let dirBtns: HTMLButtonElement[] = []
let cur = 0
let autoDemo = false
let posterSlides: PosterSlide[] = []
let posterSlideIdx = 0
let toastTimer: number | null = null

/* ================= TOAST & MODALS ================= */
function showToast(message: string, opts?: { showSampleFallback?: boolean; sticky?: boolean }): void {
  if (toastTimer) window.clearTimeout(toastTimer)
  stageToastText.textContent = message
  stageToastSample.hidden = !opts?.showSampleFallback
  stageToast.classList.add('show')
  if (!opts?.sticky) {
    toastTimer = window.setTimeout(() => stageToast.classList.remove('show'), 3600)
  }
}

function hideToast(): void {
  if (toastTimer) window.clearTimeout(toastTimer)
  stageToast.classList.remove('show')
}

stageToastClose.onclick = hideToast
stageToastSample.onclick = () => {
  hideToast()
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  mountCapsule(model.parse(defaultSample), 0, 0)
}

function setDirectoryOpen(open: boolean): void {
  dirDrawer.classList.toggle('open', open)
  dirDrawer.setAttribute('aria-hidden', String(!open))
  if (open) {
    dirBtns.forEach((b, i) => b.classList.toggle('on', i === cur))
    dirCopyLinkBtn.hidden = !/^https?:$/.test(location.protocol)
  }
}

function renderActivePoster(): void {
  const slide = posterSlides[posterSlideIdx]
  if (!slide) return
  posterModalTitle.textContent = `${slide.label}（${posterSlideIdx + 1} / ${posterSlides.length}）`
  renderPosterCanvas(posterCanvas, currentCapsule, slide, themeStore.get().capsuleStyle)
  posterPreviewImg.src = posterCanvas.toDataURL('image/png')
  const multi = posterSlides.length > 1
  posterPrevBtn.hidden = !multi
  posterNextBtn.hidden = !multi
}

function openPosterModal(startIndex = 0): void {
  stopAuto()
  posterSlides = buildPosterSlides(currentCapsule)
  posterSlideIdx = Math.max(0, Math.min(posterSlides.length - 1, startIndex))
  renderActivePoster()
  posterModal.classList.add('open')
  posterModal.setAttribute('aria-hidden', 'false')
}

function closePosterModal(): void {
  posterModal.classList.remove('open')
  posterModal.setAttribute('aria-hidden', 'true')
}

document.querySelectorAll<HTMLElement>('[data-close="dir"]').forEach((el) => {
  el.onclick = () => setDirectoryOpen(false)
})
document.querySelectorAll<HTMLElement>('[data-close="poster"]').forEach((el) => {
  el.onclick = () => closePosterModal()
})

posterPrevBtn.onclick = () => {
  posterSlideIdx = (posterSlideIdx - 1 + posterSlides.length) % posterSlides.length
  renderActivePoster()
}
posterNextBtn.onclick = () => {
  posterSlideIdx = (posterSlideIdx + 1) % posterSlides.length
  renderActivePoster()
}
posterDownloadBtn.onclick = async () => {
  const slide = posterSlides[posterSlideIdx]
  const name = `capsule-${currentCapsule.year}-${slide.kind === 'cover' ? 'cover' : `quote-${posterSlideIdx}`}.png`
  await exportPosterPng(posterCanvas, name)
}

/* ================= JSON IMPORT / EXPORT / SHARE LINK ================= */
function exportCurrentJson(): void {
  const blob = new Blob([JSON.stringify(currentCapsule, null, 2) + '\n'], {
    type: 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `capsule-${currentCapsule.year}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

async function copyPersonalLink(): Promise<void> {
  try {
    const url = new URL(location.href)
    url.hash = encode(currentCapsule)
    await navigator.clipboard.writeText(url.href)
    showToast('已复制个人链接，请仅发送给信任的对象。')
  } catch {
    showToast('复制失败，可先导出 JSON 文件保存。')
  }
}

function triggerImport(): void {
  jsonFileInput.value = ''
  jsonFileInput.click()
}

jsonFileInput.onchange = async () => {
  const file = jsonFileInput.files?.[0]
  if (!file) return
  try {
    const parsed = parseJson(await file.text())
    const hash = encode(parsed)
    history.replaceState(null, '', location.pathname + location.search + hash)
    setDirectoryOpen(false)
    mountCapsule(parsed, 0, 1)
    showToast(`已载入 ${parsed.year} 年度胶囊（共 ${parsed.chapters.length + 3} 页）`)
  } catch (err) {
    showToast(`无法读取该 JSON：${err instanceof Error ? err.message : '格式不合规'}`)
  }
}

document.getElementById('dirImportBtn')!.onclick = triggerImport
document.getElementById('railImportBtn')!.onclick = triggerImport
document.getElementById('dirExportBtn')!.onclick = exportCurrentJson
document.getElementById('railExportBtn')!.onclick = exportCurrentJson
dirCopyLinkBtn.onclick = copyPersonalLink

/* ================= SCENE ENGINE & DYNAMIC MOUNT ================= */
function setCleanMode(clean: boolean): void {
  studio.classList.toggle('clean-mode', clean)
}

btnHideRail.onclick = () => setCleanMode(true)
btnShowRail.onclick = () => setCleanMode(false)

function setActiveBeat(b: number): void {
  beatBtns.forEach((btn) => btn.classList.toggle('on', Number(btn.dataset.beat) === b))
}

function stopAuto(): void {
  autoDemo = false
  btnAuto.textContent = '▶ 全程自动演示'
}

function startAuto(): void {
  autoDemo = true
  btnAuto.textContent = '⏸ 暂停自动演示'
  showScene(cur === controllers.length - 1 ? 0 : cur, 0)
}

function runProgress(idx: number): void {
  progFills.forEach((f, i) => {
    f.style.transition = 'none'
    f.style.width = i < idx ? '100%' : '0%'
  })
  const dur = controllers[idx]?.dur ?? 10000
  const fill = progFills[idx]
  if (!fill) return
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      fill.style.transition = `width ${dur}ms linear`
      fill.style.width = '100%'
    })
  })
  if (autoDemo && idx > 0) {
    sched.later(() => {
      if (!autoDemo) return
      if (cur < controllers.length - 1) showScene(cur + 1)
      else stopAuto()
    }, dur + 220)
  }
}

function showScene(idx: number, s1Beat = 0, keepChatBackdrop = false): void {
  if (!controllers.length) return
  sched.clear()
  pointer.hide()
  cur = Math.max(0, Math.min(controllers.length - 1, idx))
  transitions.activateScene(cur, keepChatBackdrop)
  navBtns.forEach((b, i) => b.classList.toggle('on', i === cur))
  dirBtns.forEach((b, i) => b.classList.toggle('on', i === cur))
  const active = controllers[cur]
  noteTitle.textContent = `${String(cur + 1).padStart(2, '0')} · ${active.navName}`
  noteBody.textContent = active.note
  active.play(s1Beat)
  runProgress(cur)
}

function mountCapsule(capsule: Capsule, initScene = 0, initBeat = 0): void {
  sched.clear()
  stopAuto()
  currentCapsule = capsule
  document.title = `Capsule ${capsule.year} · 年度胶囊`
  railTitle.textContent = `Capsule ${capsule.year}`
  const recipient = getRecipientName(capsule)
  dirTitle.textContent = OPENING_PRESET.title(capsule.year)
  dirSub.textContent = `写给 ${recipient} · 共 ${capsule.chapters.length + 3} 页`

  scenesRoot.innerHTML = ''
  progressBar.innerHTML = ''
  sceneNav.innerHTML = ''
  dirList.innerHTML = ''

  const total = capsule.chapters.length + 3
  const ctx: SceneContext = {
    stage,
    sched,
    pointer,
    transitions,
    capsule,
    isAutoDemo: () => autoDemo,
    onBeatChange: setActiveBeat,
    onRequestScene: (idx, opts) => showScene(idx, 0, opts?.keepChatBackdrop ?? false),
    onOpenDirectory: () => {
      stopAuto()
      setDirectoryOpen(true)
    },
    onOpenPoster: (slideIndex) => openPosterModal(slideIndex),
  }

  controllers = [
    new OpeningScene(ctx),
    ...capsule.chapters.map((ch, i) => createChapterScene(ch, i + 1, total, ctx)),
    createLetterScene(capsule.chapters.length + 1, total, ctx),
    createSealScene(capsule.chapters.length + 2, total, ctx),
  ]

  controllers.forEach((sc, i) => {
    scenesRoot.appendChild(sc.el)

    const seg = document.createElement('div')
    seg.className = 'prog-seg'
    seg.innerHTML = '<div class="prog-fill"></div>'
    progressBar.appendChild(seg)

    const numStr = String(i + 1).padStart(2, '0')
    const railBtn = document.createElement('button')
    railBtn.className = 'scene-btn'
    railBtn.innerHTML = `<span class="num">${numStr}</span><span class="name"></span><span class="tag"></span>`
    railBtn.querySelector('.name')!.textContent = sc.navName
    railBtn.querySelector('.tag')!.textContent = sc.tag
    railBtn.onclick = () => {
      stopAuto()
      showScene(i)
    }
    sceneNav.appendChild(railBtn)

    const dirBtn = document.createElement('button')
    dirBtn.className = 'dir-item'
    dirBtn.innerHTML = `<span class="d-num">${numStr}</span><span class="d-name"></span><span class="d-tag"></span>`
    dirBtn.querySelector('.d-name')!.textContent = sc.navName
    dirBtn.querySelector('.d-tag')!.textContent = sc.tag
    dirBtn.onclick = () => {
      setDirectoryOpen(false)
      showScene(i)
    }
    dirList.appendChild(dirBtn)
  })

  progFills = [...progressBar.querySelectorAll('.prog-fill')] as HTMLElement[]
  navBtns = [...sceneNav.querySelectorAll('.scene-btn')] as HTMLButtonElement[]
  dirBtns = [...dirList.querySelectorAll('.dir-item')] as HTMLButtonElement[]
  transitions.setScenes(controllers.map((c) => c.el))

  showScene(initScene, initBeat)
}

/* ================= CONTROLS & THEME ================= */
btnAuto.onclick = () => (autoDemo ? stopAuto() : startAuto())
btnReplay.onclick = () => showScene(cur)

beatBtns.forEach((btn) => {
  btn.onclick = () => {
    stopAuto()
    showScene(0, Number(btn.dataset.beat))
  }
})

const capStyles: CapsuleStyle[] = ['wireframe', 'smoked', 'signal']
const fonts: FontPreset[] = ['swiss', 'editorial', 'geek', 'warm']

themeStore.subscribe((st) => {
  document.querySelectorAll<HTMLButtonElement>('#capStyleCtrl .seg-btn').forEach((b) => {
    b.classList.toggle('on', b.dataset.cap === st.capsuleStyle)
  })
  document.querySelectorAll<HTMLButtonElement>('#fontCtrl .seg-btn').forEach((b) => {
    b.classList.toggle('on', b.dataset.font === st.fontPreset)
  })
  controllers[cur]?.refreshTheme?.()
  if (posterModal.classList.contains('open')) renderActivePoster()
})

document.querySelectorAll<HTMLButtonElement>('#capStyleCtrl .seg-btn').forEach((b) => {
  b.onclick = () => themeStore.setCapsuleStyle(b.dataset.cap as CapsuleStyle)
})
document.querySelectorAll<HTMLButtonElement>('#fontCtrl .seg-btn').forEach((b) => {
  b.onclick = () => themeStore.setFontPreset(b.dataset.font as FontPreset)
})

/* ================= TOUCH SWIPE, WHEEL & KEYBOARD ================= */
function canScrollElement(el: HTMLElement | null, dy: number): boolean {
  let node: HTMLElement | null = el
  while (node && node !== stage) {
    if (node.classList.contains('scrollable-area')) {
      const hasOverflow = node.scrollHeight > node.clientHeight + 2
      if (hasOverflow) {
        if (dy > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 2) return true
        if (dy < 0 && node.scrollTop > 2) return true
        if (node.dataset.scrollLock === 'true') return true
      }
    }
    node = node.parentElement
  }
  return false
}

let touchStartX = 0
let touchStartY = 0
let touchTarget: HTMLElement | null = null

stage.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length !== 1) return
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
    touchTarget = e.target as HTMLElement | null
  },
  { passive: true },
)

stage.addEventListener(
  'touchend',
  (e) => {
    if (dirDrawer.classList.contains('open') || posterModal.classList.contains('open')) return
    if (e.changedTouches.length !== 1) return
    const dx = e.changedTouches[0].clientX - touchStartX
    const dy = e.changedTouches[0].clientY - touchStartY
    const absX = Math.abs(dx)
    const absY = Math.abs(dy)

    // Vertical swipe
    if (absY > 48 && absY > absX * 1.35) {
      if (canScrollElement(touchTarget, -dy)) return
      stopAuto()
      showScene(dy < 0 ? cur + 1 : cur - 1)
      return
    }
    // Horizontal swipe
    if (absX > 64 && absX > absY * 1.8) {
      stopAuto()
      showScene(dx < 0 ? cur + 1 : cur - 1)
    }
  },
  { passive: true },
)

let lastWheelAt = 0
stage.addEventListener(
  'wheel',
  (e) => {
    if (dirDrawer.classList.contains('open') || posterModal.classList.contains('open')) return
    if (Math.abs(e.deltaY) < 28) return
    if (canScrollElement(e.target as HTMLElement | null, e.deltaY)) return
    const now = performance.now()
    if (now - lastWheelAt < 560) return
    lastWheelAt = now
    stopAuto()
    showScene(e.deltaY > 0 ? cur + 1 : cur - 1)
  },
  { passive: true },
)

document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.tagName === 'INPUT') return
  if (e.key === 'Escape') {
    if (posterModal.classList.contains('open')) closePosterModal()
    else if (dirDrawer.classList.contains('open')) setDirectoryOpen(false)
    return
  }
  if (dirDrawer.classList.contains('open') || posterModal.classList.contains('open')) return

  if (e.key === 'ArrowRight') {
    e.preventDefault()
    stopAuto()
    showScene(cur + 1)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    stopAuto()
    showScene(cur - 1)
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (controllers[cur]?.kind === 'letter') return
    e.preventDefault()
    stopAuto()
    showScene(e.key === 'ArrowDown' ? cur + 1 : cur - 1)
  } else if (e.key === 'Home') {
    e.preventDefault()
    stopAuto()
    showScene(0)
  } else if (e.key === 'End') {
    e.preventDefault()
    stopAuto()
    showScene(controllers.length - 1)
  } else if (e.key === 'r' || e.key === 'R') {
    e.preventDefault()
    showScene(cur)
  } else if (e.key === 'h' || e.key === 'H') {
    e.preventDefault()
    setCleanMode(!studio.classList.contains('clean-mode'))
  } else if (e.key === ' ') {
    if (document.activeElement?.tagName === 'BUTTON') return
    e.preventDefault()
    autoDemo ? stopAuto() : startAuto()
  } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
    e.preventDefault()
    stopAuto()
    showScene(0, Number(e.key) - 1)
  }
})

/* ================= INITIAL LOAD & HASH RECOVERY ================= */
const params = new URLSearchParams(location.search)
const pCap = params.get('cap') as CapsuleStyle | null
const pFont = params.get('font') as FontPreset | null
if (pCap && capStyles.includes(pCap)) themeStore.setCapsuleStyle(pCap)
if (pFont && fonts.includes(pFont)) themeStore.setFontPreset(pFont)
if (params.get('clean') === '1') setCleanMode(true)

const initScene = Math.max(0, Number(params.get('scene') || 0))
const initBeat = Math.max(0, Math.min(5, Number(params.get('beat') || 0)))

function loadFromHashOrSample(isInitial: boolean): void {
  if (location.hash && location.hash.length > 1) {
    try {
      const decoded = decode(location.hash)
      hideToast()
      mountCapsule(decoded, isInitial ? initScene : 0, isInitial ? initBeat : 0)
      return
    } catch (err) {
      const msg = err instanceof Error ? err.message : '链接数据已损坏'
      if (isInitial) {
        mountCapsule(model.parse(defaultSample), initScene, initBeat)
        showToast(`无法打开该链接（${msg}），已为你展示公开示例。`, {
          showSampleFallback: true,
          sticky: true,
        })
      } else {
        showToast(`无法切换至该链接（${msg}），已保留当前内容。`, { sticky: true })
      }
      return
    }
  }
  mountCapsule(model.parse(defaultSample), isInitial ? initScene : 0, isInitial ? initBeat : 0)
}

window.addEventListener('hashchange', () => loadFromHashOrSample(false))

loadFromHashOrSample(true)
if (params.get('auto') === '1') startAuto()
