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
import {
  buildPosterSlides,
  exportPosterPng,
  renderPosterCanvas,
  type PosterSlide,
} from './visuals/poster'

export interface AppSceneSummary {
  index: number
  id: string
  navName: string
  tag: string
  note: string
}

export interface AppSnapshot {
  capsule: Capsule
  scenes: AppSceneSummary[]
  currentIndex: number
  activeBeat: number
  autoDemo: boolean
}

export interface CapsuleApp {
  readonly shell: HTMLElement
  readonly stage: HTMLElement
  goTo(index: number, beat?: number): void
  replay(): void
  startAuto(): void
  stopAuto(): void
  toggleAuto(): void
  triggerImport(): void
  exportJson(): void
  isModalOpen(): boolean
  getState(): AppSnapshot
  subscribe(listener: (state: AppSnapshot) => void): () => void
}

const CAP_STYLES: CapsuleStyle[] = ['wireframe', 'smoked', 'signal']
const FONT_PRESETS: FontPreset[] = ['swiss', 'editorial', 'geek', 'warm']

/**
 * Pure Core Capsule v2 H5 Player
 * Owns ONLY the 9:16 stage, scenes, directory drawer, poster modal,
 * gestures/keys and #v2: URL codec. Has zero dependency on any studio rail.
 */
export function createCapsuleApp(): CapsuleApp {
  const shell = document.getElementById('appShell') as HTMLElement
  const stage = document.getElementById('stage') as HTMLElement
  const scenesRoot = document.getElementById('scenesRoot') as HTMLElement
  const progressBar = document.getElementById('progressBar') as HTMLElement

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
  const swipeCue = document.getElementById('swipeCue') as HTMLElement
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
    document.getElementById('stageAtmosphere') as HTMLElement,
    document.getElementById('stageDotgrid') as HTMLElement,
    sched,
  )

  themeStore.attach(stage)

  let currentCapsule: Capsule = model.parse(defaultSample)
  let controllers: SceneController[] = []
  let progFills: HTMLElement[] = []
  let dirBtns: HTMLButtonElement[] = []
  let cur = 0
  let activeBeat = 0
  let autoDemo = false
  let hasManuallyNavigated = false
  let posterSlides: PosterSlide[] = []
  let posterSlideIdx = 0
  let toastTimer: number | null = null

  function dismissSwipeCueForever(): void {
    hasManuallyNavigated = true
    swipeCue.classList.remove('show')
  }

  const listeners = new Set<(state: AppSnapshot) => void>()

  function getState(): AppSnapshot {
    return {
      capsule: currentCapsule,
      scenes: controllers.map((sc, index) => ({
        index,
        id: sc.id,
        navName: sc.navName,
        tag: sc.tag,
        note: sc.note,
      })),
      currentIndex: cur,
      activeBeat,
      autoDemo,
    }
  }

  function emit(): void {
    const snap = getState()
    listeners.forEach((fn) => fn(snap))
  }

  function isModalOpen(): boolean {
    return dirDrawer.classList.contains('open') || posterModal.classList.contains('open')
  }

  /* ================= TOAST & MODALS ================= */
  function showToast(
    message: string,
    opts?: { showSampleFallback?: boolean; sticky?: boolean },
  ): void {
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
  function exportJson(): void {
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
  document.getElementById('dirExportBtn')!.onclick = exportJson
  dirCopyLinkBtn.onclick = copyPersonalLink

  /* ================= SCENE ENGINE & DYNAMIC MOUNT ================= */
  function stopAuto(): void {
    if (!autoDemo) return
    autoDemo = false
    emit()
  }

  function startAuto(): void {
    autoDemo = true
    showScene(cur === controllers.length - 1 ? 0 : cur, 0)
  }

  function toggleAuto(): void {
    if (autoDemo) stopAuto()
    else startAuto()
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
    swipeCue.classList.remove('show')
    cur = Math.max(0, Math.min(controllers.length - 1, idx))
    if (cur === 0) activeBeat = s1Beat
    transitions.activateScene(cur, keepChatBackdrop)
    dirBtns.forEach((b, i) => b.classList.toggle('on', i === cur))
    controllers[cur].play(s1Beat)
    runProgress(cur)
    if (cur === 1 && !hasManuallyNavigated && !autoDemo) {
      sched.later(() => {
        if (cur === 1 && !hasManuallyNavigated && !autoDemo) {
          swipeCue.classList.add('show')
        }
      }, 5200)
    }
    emit()
  }

  function mountCapsule(capsule: Capsule, initScene = 0, initBeat = 0): void {
    sched.clear()
    autoDemo = false
    currentCapsule = capsule
    document.title = `Capsule ${capsule.year} · 年度胶囊`
    const recipient = getRecipientName(capsule)
    dirTitle.textContent = OPENING_PRESET.title(capsule.year)
    dirSub.textContent = `写给 ${recipient} · 共 ${capsule.chapters.length + 3} 页`

    scenesRoot.innerHTML = ''
    progressBar.innerHTML = ''
    dirList.innerHTML = ''

    const total = capsule.chapters.length + 3
    const ctx: SceneContext = {
      stage,
      sched,
      pointer,
      transitions,
      capsule,
      isAutoDemo: () => autoDemo,
      onBeatChange: (b) => {
        activeBeat = b
        emit()
      },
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
      const dirBtn = document.createElement('button')
      dirBtn.className = 'dir-item'
      dirBtn.innerHTML = `<span class="d-num">${numStr}</span><span class="d-name"></span><span class="d-tag"></span>`
      dirBtn.querySelector('.d-name')!.textContent = sc.navName
      dirBtn.querySelector('.d-tag')!.textContent = sc.tag
      dirBtn.onclick = () => {
        dismissSwipeCueForever()
        setDirectoryOpen(false)
        stopAuto()
        showScene(i)
      }
      dirList.appendChild(dirBtn)
    })

    progFills = [...progressBar.querySelectorAll('.prog-fill')] as HTMLElement[]
    dirBtns = [...dirList.querySelectorAll('.dir-item')] as HTMLButtonElement[]
    transitions.setScenes(controllers.map((c) => c.el))

    showScene(initScene, initBeat)
  }

  themeStore.subscribe(() => {
    controllers[cur]?.refreshTheme?.()
    if (posterModal.classList.contains('open')) renderActivePoster()
  })

  let resizeTimer: number | null = null
  window.addEventListener('resize', () => {
    if (resizeTimer) window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      controllers[cur]?.refreshTheme?.()
    }, 120)
  })

  /* ================= TOUCH SWIPE, WHEEL & READER KEYS ================= */
  function canScrollElement(el: HTMLElement | null, dy: number): boolean {
    let node: HTMLElement | null = el
    while (node && node !== stage) {
      if (node.classList.contains('scrollable-area')) {
        const hasOverflow = node.scrollHeight > node.clientHeight + 2
        if (hasOverflow) {
          if (dy > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 2) return true
          if (dy < 0 && node.scrollTop > 2) return true
          if (dy > 0 && node.dataset.scrollLockNext === 'true') return true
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
      if (isModalOpen()) return
      if (e.changedTouches.length !== 1) return
      const dx = e.changedTouches[0].clientX - touchStartX
      const dy = e.changedTouches[0].clientY - touchStartY
      const absX = Math.abs(dx)
      const absY = Math.abs(dy)

      if (absY > 48 && absY > absX * 1.35) {
        if (canScrollElement(touchTarget, -dy)) return
        dismissSwipeCueForever()
        stopAuto()
        showScene(dy < 0 ? cur + 1 : cur - 1)
        return
      }
      if (absX > 64 && absX > absY * 1.8) {
        dismissSwipeCueForever()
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
      if (isModalOpen()) return
      if (Math.abs(e.deltaY) < 28) return
      if (canScrollElement(e.target as HTMLElement | null, e.deltaY)) return
      const now = performance.now()
      if (now - lastWheelAt < 560) return
      lastWheelAt = now
      dismissSwipeCueForever()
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
    if (isModalOpen()) return

    if (e.key === 'ArrowRight') {
      e.preventDefault()
      dismissSwipeCueForever()
      stopAuto()
      showScene(cur + 1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      dismissSwipeCueForever()
      stopAuto()
      showScene(cur - 1)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (controllers[cur]?.kind === 'letter') return
      e.preventDefault()
      dismissSwipeCueForever()
      stopAuto()
      showScene(e.key === 'ArrowDown' ? cur + 1 : cur - 1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      dismissSwipeCueForever()
      stopAuto()
      showScene(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      dismissSwipeCueForever()
      stopAuto()
      showScene(controllers.length - 1)
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault()
      showScene(cur)
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault()
      stopAuto()
      setDirectoryOpen(true)
    }
  })

  /* ================= INITIAL LOAD & HASH RECOVERY ================= */
  const params = new URLSearchParams(location.search)
  const pCap = params.get('cap') as CapsuleStyle | null
  const pFont = params.get('font') as FontPreset | null
  if (pCap && CAP_STYLES.includes(pCap)) themeStore.setCapsuleStyle(pCap)
  if (pFont && FONT_PRESETS.includes(pFont)) themeStore.setFontPreset(pFont)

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

  return {
    shell,
    stage,
    goTo(index: number, beat = 0) {
      stopAuto()
      showScene(index, beat)
    },
    replay() {
      showScene(cur)
    },
    startAuto,
    stopAuto,
    toggleAuto,
    triggerImport,
    exportJson,
    isModalOpen,
    getState,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
