import { LETTER_PRESET, SEAL_PRESET } from '../config/presets'
import { proseToTokens } from '../config/story'
import { themeStore } from '../config/theme'
import { streamTokens } from '../engine/chat-engine'
import { getLetterSalutation, getRecipientName, type Capsule } from '../model'
import { drawHeroCapsule, setupHiDpiCanvas } from '../visuals/capsule-hero'
import { buildPosterSlides } from '../visuals/poster'
import { buildSceneShell } from './chapter-scenes'
import type { SceneContext, SceneController } from './types'

function downloadLetterTxt(capsule: Capsule): void {
  const salutation = getLetterSalutation(capsule)
  const text = [
    salutation,
    ...capsule.letter.paragraphs,
    LETTER_PRESET.signature,
    capsule.letter.date,
  ].join('\n\n')
  const blob = new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `capsule-${capsule.year}-letter.txt`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/* ==========================================================================
   P13 · 给你的一封信 (Immersive Scrollable Letter + TXT Download)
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
    'surface-letter',
    index,
    total,
    capsule.year,
    ctx.onOpenDirectory,
    () => ctx.onRequestScene(index - 1),
    () => ctx.onRequestScene(index + 1),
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
  scroller.dataset.scrollLock = 'true'

  const salEl = document.createElement('p')
  salEl.className = 'letter-salutation voice-text'
  salEl.textContent = salutation
  scroller.appendChild(salEl)

  for (const raw of capsule.letter.paragraphs) {
    if (raw === '***') {
      const hr = document.createElement('hr')
      hr.className = 'letter-rule'
      scroller.appendChild(hr)
    } else if (raw.startsWith('> ')) {
      const bq = document.createElement('blockquote')
      bq.className = 'letter-quote'
      const lines = raw.split('\n').map((l) => l.replace(/^>\s?/, ''))
      lines.forEach((line, i) => {
        if (i > 0) bq.appendChild(document.createElement('br'))
        bq.appendChild(document.createTextNode(line))
      })
      scroller.appendChild(bq)
    } else if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4 && !raw.includes('\n')) {
      const p = document.createElement('p')
      p.className = 'letter-para letter-strong voice-text'
      p.textContent = raw.slice(2, -2)
      scroller.appendChild(p)
    } else {
      const p = document.createElement('p')
      p.className = 'letter-para voice-text'
      p.textContent = raw
      scroller.appendChild(p)
    }
  }

  const sign = document.createElement('footer')
  sign.className = 'letter-sign'
  const sigName = document.createElement('div')
  sigName.className = 'letter-sig-name'
  sigName.textContent = LETTER_PRESET.signature
  const sigDate = document.createElement('div')
  sigDate.className = 'letter-sig-date'
  sigDate.textContent = capsule.letter.date
  sign.append(sigName, sigDate)
  scroller.appendChild(sign)

  const actions = document.createElement('div')
  actions.className = 'letter-actions'
  const saveBtn = document.createElement('button')
  saveBtn.className = 'pill-btn pill-ghost'
  saveBtn.type = 'button'
  saveBtn.textContent = LETTER_PRESET.saveTxtLabel
  saveBtn.onclick = () => downloadLetterTxt(capsule)

  const sealBtn = document.createElement('button')
  sealBtn.className = 'pill-btn pill-primary'
  sealBtn.type = 'button'
  sealBtn.textContent = LETTER_PRESET.sealBtnLabel
  sealBtn.onclick = () => ctx.onRequestScene(index + 1)

  actions.append(saveBtn, sealBtn)
  scroller.appendChild(actions)

  content.append(head, scroller)

  return {
    id: sec.id,
    kind: 'letter',
    navName: LETTER_PRESET.navName,
    tag: '信件',
    dur: 15000,
    note: '可原生平滑滚动的长信页，支持段落分隔、引用块、整段强调与保存 TXT。',
    el: sec,
    play() {
      scroller.scrollTop = 0
      scroller.classList.remove('revealed')
      ctx.sched.later(() => scroller.classList.add('revealed'), 140)
    },
  }
}

/* ==========================================================================
   P14 · 封存定格 & 海报分享 (Resealing Optical Capsule + 3:4 PNG Posters)
   ========================================================================== */
export function createSealScene(
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const { capsule } = ctx
  const yearText = String(capsule.year)
  const slides = buildPosterSlides(capsule)
  let slideIdx = slides.length > 1 ? 1 : 0
  let sealPhase = 0
  let breathing = false

  const { sec, content } = buildSceneShell(
    's-seal',
    'surface-obs',
    index,
    total,
    capsule.year,
    ctx.onOpenDirectory,
    () => ctx.onRequestScene(index - 1),
    () => ctx.onRequestScene(0),
    false,
  )

  const trace = document.createElement('div')
  trace.className = 'trace'
  trace.innerHTML = `
    <svg class="mini-cap-svg spinning" viewBox="0 0 22 14" fill="none" aria-hidden="true">
      <g class="mc-ring">
        <rect x="2" y="3" width="18" height="8" rx="4" stroke="currentColor" stroke-width="1.25"/>
        <line x1="11" y1="3" x2="11" y2="11" stroke="currentColor" stroke-width="1"/>
        <path d="M11 3 H16 A4 4 0 0 1 16 11 H11 Z" fill="currentColor" opacity="0.28"/>
      </g>
    </svg>
    <span class="trace-text"></span>
  `
  const traceSvg = trace.querySelector('.mini-cap-svg')!
  const traceTxt = trace.querySelector('.trace-text') as HTMLElement

  const quoteEl = document.createElement('p')
  quoteEl.className = 's7-top-quote voice-text'

  const capWrap = document.createElement('div')
  capWrap.className = 's7-cap-wrap'
  const canvas = document.createElement('canvas')
  capWrap.appendChild(canvas)

  const posterBox = document.createElement('div')
  posterBox.className = 'seal-poster-card glass-card'
  const posterMeta = document.createElement('div')
  posterMeta.className = 'seal-poster-meta'
  const posterTag = document.createElement('span')
  const posterCount = document.createElement('span')
  posterMeta.append(posterTag, posterCount)

  const posterQuote = document.createElement('p')
  posterQuote.className = 'seal-poster-quote voice-text'

  const posterActions = document.createElement('div')
  posterActions.className = 'seal-actions'

  const btnSave = document.createElement('button')
  btnSave.className = 'pill-btn pill-primary'
  btnSave.type = 'button'
  btnSave.textContent = SEAL_PRESET.savePosterLabel
  btnSave.onclick = () => ctx.onOpenPoster(slideIdx)

  const btnNext = document.createElement('button')
  btnNext.className = 'pill-btn pill-ghost'
  btnNext.type = 'button'
  btnNext.textContent = SEAL_PRESET.nextPosterLabel
  btnNext.onclick = () => {
    slideIdx = (slideIdx + 1) % slides.length
    syncPosterPreview()
  }

  const btnReplay = document.createElement('button')
  btnReplay.className = 'pill-btn pill-ghost'
  btnReplay.type = 'button'
  btnReplay.textContent = SEAL_PRESET.replayLabel
  btnReplay.onclick = () => ctx.onRequestScene(0)

  posterActions.append(btnSave)
  if (slides.length > 1) posterActions.append(btnNext)
  posterActions.append(btnReplay)

  posterBox.append(posterMeta, posterQuote, posterActions)
  content.append(trace, quoteEl, capWrap, posterBox)

  function syncPosterPreview(): void {
    const cur = slides[slideIdx]
    posterTag.textContent = cur.label
    posterCount.textContent = `${slideIdx + 1} / ${slides.length}`
    posterQuote.textContent = cur.kind === 'quote' ? `「${cur.text}」` : cur.text
  }
  syncPosterPreview()

  function animateSeal(): void {
    const g = setupHiDpiCanvas(canvas, 336, 236)
    const start = performance.now()
    const tk = ctx.sched.currentToken
    breathing = true

    const frame = (now: number) => {
      if (!ctx.sched.isAlive(tk) || !breathing) return
      const t = ctx.sched.reduced ? 1 : Math.min(1, (now - start) / 1280)
      const ease = 1 - Math.pow(1 - t, 3)
      const gap = (1 - ease) * 38
      const angle = -6 - ease * 18
      sealPhase = t >= 1 && !ctx.sched.reduced ? sealPhase + 0.024 : 0
      g.clearRect(0, 0, 336, 236)
      drawHeroCapsule(g, {
        cx: 168,
        cy: 112,
        scale: 0.84,
        angleDeg: angle,
        gap,
        showYear: true,
        yearText,
        withShadow: true,
        style: themeStore.get().capsuleStyle,
        phase: sealPhase,
      })
      if (!ctx.sched.reduced) {
        ctx.sched.trackRaf(requestAnimationFrame(frame))
      }
    }
    ctx.sched.trackRaf(requestAnimationFrame(frame))
  }

  return {
    id: sec.id,
    kind: 'seal',
    navName: SEAL_PRESET.navName,
    tag: '封存',
    dur: 10500,
    note: '光学胶囊合拢封存这一年，支持切换摘录并导出 1080×1440 3:4 PNG 海报。',
    el: sec,
    play() {
      trace.classList.remove('settled')
      traceSvg.classList.add('spinning')
      traceTxt.textContent = SEAL_PRESET.traceLoading(capsule.year)
      posterBox.classList.remove('show')
      quoteEl.innerHTML = ''
      sealPhase = 0

      animateSeal()

      ctx.sched.later(() => {
        trace.classList.add('settled')
        traceSvg.classList.remove('spinning')
        traceTxt.textContent = SEAL_PRESET.traceDone(capsule.year)
        streamTokens(ctx.sched, quoteEl, proseToTokens(SEAL_PRESET.closingQuote(capsule.year)), {
          delay: 180,
          baseSpeed: 105,
          onDone: () => {
            ctx.sched.later(() => posterBox.classList.add('show'), 260)
          },
        })
      }, 1050)
    },
    refreshTheme() {
      const g = setupHiDpiCanvas(canvas, 336, 236)
      g.clearRect(0, 0, 336, 236)
      drawHeroCapsule(g, {
        cx: 168,
        cy: 112,
        scale: 0.84,
        angleDeg: -24,
        gap: 0,
        showYear: true,
        yearText,
        withShadow: true,
        style: themeStore.get().capsuleStyle,
        phase: sealPhase,
      })
    },
  }
}
