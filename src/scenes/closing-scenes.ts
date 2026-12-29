import { LETTER_PRESET, SEAL_PRESET } from '../config/presets'
import { letterBlocks, proseToTokens, readingTokens, tokensHtml } from '../config/story'
import { themeStore } from '../config/theme'
import { streamTokens } from '../engine/chat-engine'
import { getLetterSalutation, getRecipientName } from '../model'
import { drawHeroCapsule, setupHiDpiCanvas } from '../visuals/capsule-hero'
import { buildPosterSlides, exportCanvasPng, renderPosterCanvas } from '../visuals/poster'
import { layoutLetter, renderLetterCanvas } from '../visuals/letter'
import { buildSceneShell, createInlineThought } from './chapter-scenes'
import type { SceneContext, SceneController } from './types'

function showLetterImage(canvas: HTMLCanvasElement) {
  const preview = document.createElement('dialog')
  preview.className = 'letter-preview'
  const img = new Image()
  img.alt = '信件长图'
  img.src = canvas.toDataURL('image/png')
  const close = document.createElement('button')
  close.className = 'pill-btn pill-ghost'
  close.textContent = '返回信件'
  close.onclick = () => preview.close()
  preview.onclose = () => preview.remove()
  preview.append(close, img)
  document.body.appendChild(preview)
  preview.showModal()
}

/* ==========================================================================
   P13 · 给你的一封信 (Immersive Scrollable Letter + PNG Download)
   ========================================================================== */
export function createLetterScene(
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const { capsule } = ctx
  const recipient = getRecipientName(capsule)
  const salutation = getLetterSalutation(capsule)

  const { sec, content } = buildSceneShell(
    's-letter',
    'letter',
    index,
    total,
    capsule.year,
    ctx.onOpenDirectory,
  )

  const head = document.createElement('header')
  head.className = 'letter-head'
  const title = document.createElement('h2')
  title.className = 'letter-title voice-text'
  title.textContent = LETTER_PRESET.header(recipient)
  const dateEl = document.createElement('span')
  dateEl.className = 'letter-date'
  dateEl.textContent = capsule.letter.date
  head.append(title, dateEl)

  const scroller = document.createElement('div')
  scroller.className = 'letter-scroll scrollable-area'
  scroller.dataset.scrollLockNext = 'true'

  const revealTargets: HTMLElement[] = []

  const salEl = document.createElement('p')
  salEl.className = 'letter-salutation voice-text letter-flow'
  salEl.textContent = salutation
  scroller.appendChild(salEl)
  revealTargets.push(salEl)

  for (const block of letterBlocks(capsule.letter.paragraphs, capsule.letter.emphasis)) {
    let el: HTMLElement
    if (block.kind === 'rule') {
      const hr = document.createElement('hr')
      hr.className = 'letter-rule letter-flow'
      el = hr
    } else if (block.kind === 'quote') {
      const bq = document.createElement('blockquote')
      bq.className = 'letter-quote letter-flow'
      const lines = block.text.split('\n')
      lines.forEach((line, i) => {
        if (i > 0) bq.appendChild(document.createElement('br'))
        bq.appendChild(document.createTextNode(line))
      })
      el = bq
    } else {
      const p = document.createElement('p')
      p.className = 'letter-para voice-text letter-flow'
      if (block.kind === 'strong') p.classList.add('letter-strong')
      if (block.kind === 'body' && block.excerpt) p.innerHTML = tokensHtml(readingTokens(block.text, block.excerpt))
      else p.textContent = block.text
      el = p
    }
    scroller.appendChild(el)
    revealTargets.push(el)
  }

  const sign = document.createElement('footer')
  sign.className = 'letter-sign letter-flow'
  const sigName = document.createElement('div')
  sigName.className = 'letter-sig-name'
  sigName.textContent = LETTER_PRESET.signature
  const sigDate = document.createElement('div')
  sigDate.className = 'letter-sig-date'
  sigDate.textContent = capsule.letter.date
  sign.append(sigName, sigDate)
  scroller.appendChild(sign)
  revealTargets.push(sign)

  const actions = document.createElement('div')
  actions.className = 'letter-actions letter-flow'
  const saveBtn = document.createElement('button')
  saveBtn.className = 'pill-btn pill-ghost'
  saveBtn.type = 'button'
  saveBtn.textContent = LETTER_PRESET.saveImageLabel
  saveBtn.id = 'letterSaveBtn'
  let page = 0
  let pages: ReturnType<typeof layoutLetter> | undefined
  saveBtn.onclick = async () => {
    saveBtn.disabled = true
    const canvas = document.createElement('canvas')
    try {
      await document.fonts.ready
      pages ??= layoutLetter(canvas.getContext('2d')!, capsule)
      renderLetterCanvas(canvas, capsule, pages, page)
      const suffix = pages.length > 1 ? '-' + (page + 1) : ''
      const outcome = await exportCanvasPng(canvas, `capsule-${capsule.year}-letter${suffix}.png`)
      if (outcome === 'cancelled') return
      if (outcome === 'wechat-longpress') showLetterImage(canvas)
      if (outcome === 'downloaded') ctx.onToast('信件长图已开始下载。')
      page = (page + 1) % pages.length
      saveBtn.textContent = page ? `保存第 ${page + 1}/${pages.length} 张` : LETTER_PRESET.saveImageLabel
    } catch {
      ctx.onToast('暂时无法生成信件图片，请重试。')
    } finally {
      canvas.width = canvas.height = 0
      saveBtn.disabled = false
    }
  }

  const sealBtn = document.createElement('button')
  sealBtn.className = 'pill-btn pill-primary'
  sealBtn.type = 'button'
  sealBtn.textContent = LETTER_PRESET.sealBtnLabel
  sealBtn.onclick = () => ctx.onRequestScene(index + 1)

  actions.append(saveBtn, sealBtn)
  scroller.appendChild(actions)
  revealTargets.push(actions)

  content.append(head, scroller)

  return {
    id: sec.id,
    kind: 'letter',
    navName: LETTER_PRESET.navName,
    tag: '信件',
    dur: 14000,
    note: '可原生平滑滚动的长信页，支持段落分隔、引用块、整段强调与保存长图。',
    el: sec,
    play() {
      scroller.scrollTop = 0
      scroller.classList.remove('revealed')
      revealTargets.forEach((el) => el.classList.remove('show'))

      ctx.sched.later(() => {
        scroller.classList.add('revealed')
        revealTargets.forEach((el, idx) => {
          const delay = Math.min(idx, 6) * 55
          ctx.sched.later(() => el.classList.add('show'), delay)
        })
      }, 90)
    },
  }
}

/* ==========================================================================
   P14 · 封存定格 → 显影年度纪念卡 (Two-Stage Mirror of Opening Ceremony)
   Stage A: Thought turn -> Closing line -> Capsule closes & lock-flashes ->
            Tap capsule -> Stage B unfolds centered 3:4 Shareable Poster Carousel
   ========================================================================== */
export function createSealScene(
  index: number,
  total: number,
  ctx: SceneContext,
  openGuide?: (trigger: HTMLElement) => void,
): SceneController {
  const { capsule } = ctx
  const yearText = String(capsule.year)
  const slides = buildPosterSlides(capsule)

  let slideIdx = 0
  let sealPhase = 0
  let hoverTarget = 0
  let hoverVal = 0
  let breathing = false
  let waitingForTap = false
  let galleryOpen = false
  const cachedUrls = new Map<string, string>()

  const { sec, content } = buildSceneShell(
    's-seal',
    'obs',
    index,
    total,
    capsule.year,
    ctx.onOpenDirectory,
  )

  /* ---- ARCHITECTURAL OPTICAL BACKDROP ART (Sweeping Orbits, Arcs & Crosshairs) ---- */
  const backdropArt = document.createElement('div')
  backdropArt.className = 'seal-backdrop-art'
  backdropArt.setAttribute('aria-hidden', 'true')
  backdropArt.innerHTML = `
    <div class="seal-ambient-halo"></div>
    <svg class="seal-orbit-svg" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" fill="none">
      <defs>
        <linearGradient id="sealArcFade1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="currentColor" stop-opacity="0.03"/>
          <stop offset="48%" stop-color="currentColor" stop-opacity="0.21"/>
          <stop offset="100%" stop-color="currentColor" stop-opacity="0.03"/>
        </linearGradient>
        <linearGradient id="sealArcFade2" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="currentColor" stop-opacity="0.04"/>
          <stop offset="52%" stop-color="currentColor" stop-opacity="0.17"/>
          <stop offset="100%" stop-color="currentColor" stop-opacity="0.03"/>
        </linearGradient>
      </defs>

      <!-- Large sweeping corner meridian arcs -->
      <path d="M -38 228 A 274 274 0 0 1 286 -24" stroke="url(#sealArcFade1)" stroke-width="0.95"/>
      <path d="M -26 266 A 306 306 0 0 1 324 -12" stroke="currentColor" stroke-opacity="0.08" stroke-width="0.8" stroke-dasharray="2 8"/>
      <path d="M 102 868 A 284 284 0 0 1 428 592" stroke="url(#sealArcFade2)" stroke-width="0.95"/>
      <path d="M 62 858 A 322 322 0 0 1 434 554" stroke="currentColor" stroke-opacity="0.075" stroke-width="0.8" stroke-dasharray="2 8"/>

      <!-- Centered tilted -24° optical capsule orbits framing the poster -->
      <g class="seal-orbit-ring-group" transform="translate(195 384) rotate(-24)">
        <ellipse cx="0" cy="0" rx="236" ry="126" stroke="url(#sealArcFade1)" stroke-width="1"/>
        <ellipse class="seal-orbit-dash" cx="0" cy="0" rx="296" ry="164" stroke="currentColor" stroke-opacity="0.15" stroke-width="0.9" stroke-dasharray="2.5 8.5"/>
        <ellipse cx="0" cy="0" rx="358" ry="204" stroke="currentColor" stroke-opacity="0.065" stroke-width="0.8"/>
      </g>

      <!-- Fine vertical & horizontal sightlines at stage perimeter -->
      <line x1="26" y1="78" x2="26" y2="122" stroke="currentColor" stroke-opacity="0.17" stroke-width="0.8"/>
      <line x1="364" y1="78" x2="364" y2="122" stroke="currentColor" stroke-opacity="0.17" stroke-width="0.8"/>
      <line x1="26" y1="686" x2="26" y2="730" stroke="currentColor" stroke-opacity="0.15" stroke-width="0.8"/>
      <line x1="364" y1="686" x2="364" y2="730" stroke="currentColor" stroke-opacity="0.15" stroke-width="0.8"/>

      <!-- Delicate optical registration crosshairs (+) -->
      <g stroke="currentColor" stroke-opacity="0.28" stroke-width="0.9" stroke-linecap="round">
        <path d="M 52 108 h 8 M 56 104 v 8"/>
        <path d="M 332 132 h 8 M 336 128 v 8"/>
        <path d="M 46 646 h 8 M 50 642 v 8"/>
        <path d="M 336 666 h 8 M 340 662 v 8"/>
      </g>

      <!-- Subtle calibrated celestial dots & hollow reticles -->
      <circle cx="312" cy="86" r="2.3" stroke="currentColor" stroke-opacity="0.30" stroke-width="0.9"/>
      <circle cx="84" cy="706" r="2.5" stroke="currentColor" stroke-opacity="0.26" stroke-width="0.9"/>
      <circle cx="348" cy="212" r="1.5" fill="currentColor" fill-opacity="0.32"/>
      <circle cx="40" cy="542" r="1.5" fill="currentColor" fill-opacity="0.30"/>
      <circle cx="292" cy="726" r="1.3" fill="currentColor" fill-opacity="0.26"/>
      <circle cx="112" cy="88" r="1.3" fill="currentColor" fill-opacity="0.28"/>
    </svg>
  `
  sec.insertBefore(backdropArt, sec.firstChild)

  /* ---- STAGE A: Ceremonial Sealing ---- */
  const ceremony = document.createElement('div')
  ceremony.className = 'seal-ceremony'

  const thought = createInlineThought(SEAL_PRESET.traceDone(capsule.year), 'scene-thought')

  const quoteEl = document.createElement('p')
  quoteEl.className = 's7-top-quote voice-text'

  const capStage = document.createElement('div')
  capStage.className = 'seal-cap-stage'

  const capAnchor = document.createElement('div')
  capAnchor.className = 'seal-cap-anchor'
  capAnchor.id = 'sealCapAnchor'
  capAnchor.setAttribute('role', 'button')
  capAnchor.tabIndex = 0
  capAnchor.setAttribute('aria-label', '轻点胶囊，显影年度纪念卡')

  const inviteRing = document.createElement('div')
  inviteRing.className = 'cap-invite-ring'
  inviteRing.setAttribute('aria-hidden', 'true')

  const canvas = document.createElement('canvas')
  canvas.className = 'seal-cap-canvas'
  capAnchor.append(inviteRing, canvas)

  const tapHint = document.createElement('div')
  tapHint.className = 'seal-tap-hint'
  tapHint.innerHTML = `<span class="s1-hint-dot"></span><span>轻点胶囊，显影年度纪念卡</span>`

  capStage.append(capAnchor, tapHint)
  ceremony.append(thought.el, quoteEl, capStage)

  /* ---- STAGE B: Centered 3:4 Shareable Poster Carousel ---- */
  const gallery = document.createElement('div')
  gallery.className = 'seal-gallery'
  gallery.setAttribute('aria-hidden', 'true')

  const carouselArea = document.createElement('div')
  carouselArea.className = 'seal-carousel-area'

  const btnPrev = document.createElement('button')
  btnPrev.className = 'poster-nav-btn prev'
  btnPrev.type = 'button'
  btnPrev.setAttribute('aria-label', '上一张纪念卡')
  btnPrev.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`

  const posterFrame = document.createElement('div')
  posterFrame.className = 'seal-poster-frame'
  const posterImg = document.createElement('img')
  posterImg.className = 'seal-poster-img'
  posterImg.id = 'sealPosterImg'
  posterImg.alt = `${capsule.year} 年度胶囊纪念卡`
  posterImg.draggable = false
  posterFrame.appendChild(posterImg)

  const btnNext = document.createElement('button')
  btnNext.className = 'poster-nav-btn next'
  btnNext.type = 'button'
  btnNext.setAttribute('aria-label', '下一张纪念卡')
  btnNext.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`

  carouselArea.append(btnPrev, posterFrame, btnNext)

  const dotsWrap = document.createElement('div')
  dotsWrap.className = 'poster-dots'
  const dotEls = slides.map((s, i) => {
    const dot = document.createElement('button')
    dot.className = 'poster-dot'
    dot.type = 'button'
    dot.setAttribute('aria-label', s.label)
    dot.onclick = () => switchSlide(i)
    dotsWrap.appendChild(dot)
    return dot
  })

  const replayLink = document.createElement('button')
  replayLink.className = 'seal-replay-link'
  replayLink.type = 'button'
  replayLink.textContent = SEAL_PRESET.replayLabel
  replayLink.onclick = () => ctx.onRequestScene(0)

  const exportCanvas = document.createElement('canvas')
  exportCanvas.hidden = true

  gallery.append(carouselArea, dotsWrap)
  if (openGuide) {
    const generate = document.createElement('button')
    generate.className = 'pill-btn pill-primary generate-btn'
    generate.type = 'button'
    generate.textContent = '生成我的胶囊'
    generate.setAttribute('aria-haspopup', 'dialog')
    generate.onclick = () => openGuide(generate)
    gallery.append(generate)
  } else {
    const saveBtn = document.createElement('button')
    saveBtn.className = 'seal-save-btn'
    saveBtn.id = 'sealSaveBtn'
    saveBtn.type = 'button'
    saveBtn.textContent = '保存图片'

    const saveHint = document.createElement('p')
    saveHint.className = 'seal-save-hint'
    saveHint.textContent = '长按上方海报亦可直接保存'
    saveBtn.onclick = savePoster
    gallery.append(saveBtn, saveHint)
  }
  gallery.append(replayLink, exportCanvas)
  content.append(ceremony, gallery)

  const multi = slides.length > 1
  btnPrev.hidden = !multi
  btnNext.hidden = !multi
  dotsWrap.hidden = !multi

  function renderSlideToImage(idx: number, direction?: 'left' | 'right'): void {
    const slide = slides[idx]
    if (!slide) return
    const style = themeStore.get().capsuleStyle
    const key = `${style}:${idx}`
    let url = cachedUrls.get(key)
    if (!url) {
      renderPosterCanvas(exportCanvas, capsule, slide, style)
      url = exportCanvas.toDataURL('image/png')
      cachedUrls.set(key, url)
    } else {
      // Keep exportCanvas synchronized with current slide for PNG blob export
      renderPosterCanvas(exportCanvas, capsule, slide, style)
    }

    if (direction && !ctx.sched.reduced) {
      posterFrame.classList.remove('slide-from-right', 'slide-from-left')
      void posterFrame.offsetWidth
      posterFrame.classList.add(direction === 'right' ? 'slide-from-right' : 'slide-from-left')
    }

    posterImg.src = url
    posterImg.alt = `${capsule.year} 年度胶囊 · ${slide.label}`
    dotEls.forEach((d, i) => {
      d.classList.toggle('on', i === idx)
      d.setAttribute('aria-current', String(i === idx))
    })
  }

  function switchSlide(nextIdx: number, direction?: 'left' | 'right'): void {
    const target = ((nextIdx % slides.length) + slides.length) % slides.length
    if (target === slideIdx && posterImg.src) return
    const dir = direction ?? (target > slideIdx ? 'right' : 'left')
    slideIdx = target
    renderSlideToImage(slideIdx, dir)
  }

  btnPrev.onclick = () => switchSlide(slideIdx - 1, 'left')
  btnNext.onclick = () => switchSlide(slideIdx + 1, 'right')

  // Horizontal touch swipe directly on the poster carousel (without colliding with scene scroll)
  let cStartX = 0
  let cStartY = 0
  carouselArea.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return
      cStartX = e.touches[0].clientX
      cStartY = e.touches[0].clientY
    },
    { passive: true },
  )
  carouselArea.addEventListener(
    'touchend',
    (e) => {
      if (!galleryOpen || !multi || e.changedTouches.length !== 1) return
      const dx = e.changedTouches[0].clientX - cStartX
      const dy = e.changedTouches[0].clientY - cStartY
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.35) {
        switchSlide(dx < 0 ? slideIdx + 1 : slideIdx - 1, dx < 0 ? 'right' : 'left')
      }
    },
    { passive: true },
  )

  async function savePoster() {
    const slide = slides[slideIdx]
    if (!slide) return
    renderPosterCanvas(exportCanvas, capsule, slide, themeStore.get().capsuleStyle)
    const filename = `capsule-${capsule.year}-${slide.filenameSlug}.png`
    const outcome = await exportCanvasPng(exportCanvas, filename)
    if (outcome === 'wechat-longpress') {
      ctx.onToast('微信内请直接长按上方纪念卡，选择「保存图片」存入相册。')
    } else if (outcome === 'downloaded') {
      ctx.onToast('纪念卡已开始下载。')
    }
  }

  // Re-render once custom Space Grotesk font finishes loading (for deep-link directly to P14)
  void document.fonts?.ready.then(() => {
    cachedUrls.clear()
    if (galleryOpen) renderSlideToImage(slideIdx)
  })

  function drawSealedStill(): void {
    const g = setupHiDpiCanvas(canvas, 320, 224)
    g.clearRect(0, 0, 320, 224)
    drawHeroCapsule(g, {
      cx: 160,
      cy: 112,
      scale: 0.84,
      angleDeg: -24,
      gap: 0,
      showYear: true,
      yearText,
      withShadow: true,
      style: themeStore.get().capsuleStyle,
      phase: sealPhase,
      hoverBoost: hoverVal,
    })
  }

  function animateSealAndInvite(): void {
    const g = setupHiDpiCanvas(canvas, 320, 224)
    const start = performance.now()
    const tk = ctx.sched.currentToken
    const CLOSE_DUR = 1220
    const FLASH_DUR = 480
    let invited = false
    breathing = true

    capAnchor.classList.add('revealed')

    const frame = (now: number) => {
      if (!ctx.sched.isAlive(tk) || !breathing) return
      const elapsed = ctx.sched.reduced ? CLOSE_DUR + FLASH_DUR : now - start
      const t = Math.min(1, elapsed / CLOSE_DUR)
      const ease = 1 - Math.pow(1 - t, 3)
      const gap = (1 - ease) * 38
      const angle = -6 - ease * 18

      // Subtle closing seam glow -> brief crisp optical lock-flash when the two shells meet!
      let seamGlow = (1 - ease) * 0.52
      if (t >= 1 && elapsed < CLOSE_DUR + FLASH_DUR) {
        const fp = (elapsed - CLOSE_DUR) / FLASH_DUR
        seamGlow = Math.sin(fp * Math.PI) * 0.72
      }

      if (t >= 1 && !invited) {
        invited = true
        waitingForTap = true
        capAnchor.classList.add('clickable')
        tapHint.classList.add('show')

        if (ctx.isAutoDemo()) {
          ctx.sched.later(() => {
            if (waitingForTap) unfoldPosterGallery()
          }, 1600)
        }
      }

      if (t >= 1 && !ctx.sched.reduced) {
        sealPhase += 0.022
        hoverVal += (hoverTarget - hoverVal) * 0.1
      }

      g.clearRect(0, 0, 320, 224)
      drawHeroCapsule(g, {
        cx: 160,
        cy: 112,
        scale: 0.84,
        angleDeg: angle,
        gap,
        seamGlow,
        showYear: true,
        yearText,
        withShadow: true,
        style: themeStore.get().capsuleStyle,
        phase: sealPhase,
        hoverBoost: hoverVal,
      })

      if (!ctx.sched.reduced) {
        ctx.sched.trackRaf(requestAnimationFrame(frame))
      }
    }
    ctx.sched.trackRaf(requestAnimationFrame(frame))
  }

  function unfoldPosterGallery(): void {
    if (!waitingForTap || galleryOpen) return
    waitingForTap = false
    galleryOpen = true

    capAnchor.classList.remove('clickable')
    capAnchor.classList.add('pressing')
    tapHint.classList.remove('show')

    // Pre-render the first poster slide right before unfolding
    renderSlideToImage(slideIdx)

    ctx.sched.later(() => {
      breathing = false
      capAnchor.classList.remove('pressing')
      ceremony.classList.add('dismissed')
      sec.classList.add('seal-gallery-open')
      gallery.classList.add('open')
      gallery.setAttribute('aria-hidden', 'false')
    }, 150)
  }

  capAnchor.addEventListener('mouseenter', () => {
    if (waitingForTap) hoverTarget = 1
  })
  capAnchor.addEventListener('mouseleave', () => {
    hoverTarget = 0
  })
  capAnchor.addEventListener('click', unfoldPosterGallery)
  capAnchor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      unfoldPosterGallery()
    }
  })

  return {
    id: sec.id,
    kind: 'seal',
    navName: SEAL_PRESET.navName,
    tag: '封存',
    dur: 12000,
    note: '单行思考 → 祝福结句 → 光学胶囊合拢封存 → 轻点胶囊显影 3:4 年度纪念卡，支持左右切换与保存相册。',
    el: sec,
    play() {
      breathing = false
      waitingForTap = false
      galleryOpen = false
      hoverTarget = 0
      hoverVal = 0
      sealPhase = 0
      slideIdx = 0

      thought.reset()
      quoteEl.innerHTML = ''
      ceremony.classList.remove('dismissed')
      sec.classList.remove('seal-gallery-open')
      capAnchor.classList.remove('revealed', 'clickable', 'pressing')
      tapHint.classList.remove('show')
      gallery.classList.remove('open')
      gallery.setAttribute('aria-hidden', 'true')
      setupHiDpiCanvas(canvas, 320, 224).clearRect(0, 0, 320, 224)

      // Beat 1: Top single-line thought turns 360° & settles
      ctx.sched.later(() => {
        thought.playTurn(
          ctx.sched,
          () => {
            // Beat 2: Blessing quote streams calmly
            streamTokens(
              ctx.sched,
              quoteEl,
              proseToTokens(SEAL_PRESET.closingQuote(capsule.year), 'fine'),
              {
                delay: 40,
                baseSpeed: 50,
                onDone: () => {
                  // Beat 3: Optical capsule appears, gently closes with seam lock-flash, invites tap
                  ctx.sched.later(() => animateSealAndInvite(), 400)
                },
              },
            )
          },
          { settleDelay: 860, afterPause: 220 },
        )
      }, 140)
    },
    refreshTheme() {
      cachedUrls.clear()
      if (galleryOpen) {
        renderSlideToImage(slideIdx)
      } else if (!breathing && capAnchor.classList.contains('revealed')) {
        drawSealedStill()
      }
    },
  }
}
