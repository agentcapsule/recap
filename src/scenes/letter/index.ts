import { clamp, ease, easeIO, hash, lerp, LETTERS as letters } from '../../core/AsciiEffects'
import { createMark, createFlight } from '../shared/flight'
import type { SceneDefinition } from '../../core/SceneTypes'
import { layoutCard } from '../shared/cardCanvas'
import { escapeHtml, scrambleLetter } from '../shared/cardText'
import html from './template.html?raw'
import css from './style.css?raw'

interface LetterBlock {
  kind: 'rule' | 'quote' | 'strong' | 'body'
  text: string
  emphasis?: string
}

export const letterScene: SceneDefinition<'09'> = {
  id: '09',
  initialPhase: '',
  css,
  html,
  mount(scene) {
    const { requestAnimationFrame, cancelAnimationFrame, query: $, story: COPY } = scene
    const dateLabel = `LETTER · ${COPY.year}`
    const toLabel = `TO: ${COPY.to}`
    const postscript = COPY.ps ?? ''
    const hasPs = postscript.trim().length > 0
    const { sin, abs, floor, round, min, max, pow } = Math

    const paper = $<HTMLCanvasElement>('#paper').getContext('2d')!
    const sky = $<HTMLCanvasElement>('#sky').getContext('2d')!
    const sheet = $('#sheet'),
      noteWrap = $('#note-wrap'),
      noteEl = $('#note'),
      noteBody = $('#note-body')
    const headingEl = $('#heading'),
      replayBtn = $('#replay')
    const draftMetaEl = $('#draft-meta'),
      draftToEl = $('#draft-to')
    const headerWaveEl = $('#header-wave'),
      cursorSq = $('#cursor-sq')
    const pSalut = $('#p-salut'),
      parasEl = $('#paragraphs')
    const signText = $('#sign-text'),
      perchEl = $('#bird-perch')
    const dividerSlot = $('#divider-slot'),
      pPs = $('#p-ps')
    const scrollCue = $('#scroll-cue')

    let height = 844,
      ratio = 1

    // Shared articulated ASCII bird

    const atlas = scene.atlas

    const mark = createMark(sky, atlas)

    const bird = createFlight(scene, sky, () => height)

    const params = new URLSearchParams(location.search)
    const forceStatic = params.get('static') === '1'
    const DURATION = 3.15
    const BIRD_DOCK_T = 1.35
    const waveChars = '-~=:/|^+'
    const quietLineChars = '-~=:/|:.'

    let ready = false,
      raf = 0,
      start = 0,
      lastNow = 0,
      introTime = 0,
      live = 0
    let bodyClipRect = { x: 24, y: 130, w: 342, h: 500 }
    let dividerRect = { x: 52, y: 560, w: 292 }
    let perchRect = { x: 316, y: 524, w: 34, h: 26 }
    let lastWaveTick = -1
    let cacheKeys: Record<string, string> = {}
    let paraBlocks: LetterBlock[] = []
    let paraEls: HTMLElement[] = []

    const idxOf = (ch: string) => letters.indexOf(ch)
    function markChar(ch: string, band: number, x: number, y: number, w: number, h: number, a: number) {
      const i = idxOf(ch)
      if (i < 0 || a <= 0.01) return
      mark(i, band, x, y, w, h, a)
    }
    function nlToBr(s: string) {
      return escapeHtml(s).replace(/\n/g, '<br>')
    }

    function parseBlocks(list: string[], emphasisList: string[] = []): LetterBlock[] {
      const marks = new Map<number, string>()
      for (const em of emphasisList) {
        if (!em || /[\r\n]/.test(em)) continue
        const idx = list.findIndex((p) => p.includes(em))
        if (idx < 0 || marks.has(idx)) continue
        const p = list[idx]
        if (p.indexOf(em) !== p.lastIndexOf(em) || list.some((s, i) => i !== idx && s.includes(em))) continue
        if (/^(?:\*\*\*$|> |\*\*.+\*\*$)/.test(p)) continue
        marks.set(idx, em)
      }
      return list.map((raw, i) => {
        if (raw === '***') return { kind: 'rule', text: '' }
        if (raw.startsWith('> ')) return { kind: 'quote', text: raw.replace(/^>[ \t]?/gm, '') }
        if (/^\*\*.+\*\*$/.test(raw)) return { kind: 'strong', text: raw.slice(2, -2) }
        return { kind: 'body', text: raw, emphasis: marks.get(i) || '' }
      })
    }

    function renderBlockHtml(b: LetterBlock, settled = true) {
      if (b.kind === 'rule') return '· · ·'
      if (b.kind !== 'body' || !b.emphasis || !b.text.includes(b.emphasis)) {
        return nlToBr(b.text)
      }
      const idx = b.text.indexOf(b.emphasis)
      const pre = b.text.slice(0, idx)
      const post = b.text.slice(idx + b.emphasis.length)
      return `${nlToBr(pre)}<span class="blue-mark${settled ? ' is-lit' : ''}">${escapeHtml(b.emphasis)}</span>${nlToBr(post)}`
    }

    function setHtml(key: string, el: HTMLElement, html: string) {
      if (cacheKeys[key] !== html) {
        el.innerHTML = html
        cacheKeys[key] = html
      }
    }

    function updateScrollCue() {
      const remain = noteBody.scrollHeight - noteBody.scrollTop - noteBody.clientHeight
      scrollCue.classList.toggle('is-show', remain > 14)
    }

    function measureSlots() {
      const sr = sheet.getBoundingClientRect()
      const nb = noteBody.getBoundingClientRect()
      bodyClipRect = {
        x: (nb.left - sr.left) / ratio,
        y: (nb.top - sr.top) / ratio,
        w: nb.width / ratio,
        h: nb.height / ratio,
      }
      if (!dividerSlot.hidden) {
        const dr = dividerSlot.getBoundingClientRect()
        dividerRect = {
          x: (dr.left - sr.left) / ratio,
          y: (dr.top + dr.height * 0.5 - sr.top) / ratio,
          w: dr.width / ratio,
        }
      }
      const pr = perchEl.getBoundingClientRect()
      perchRect = {
        x: (pr.left - sr.left) / ratio,
        y: (pr.top - sr.top) / ratio,
        w: pr.width / ratio,
        h: pr.height / ratio,
      }
      updateScrollCue()
    }

    function seedDom() {
      headingEl.textContent = COPY.heading
      draftMetaEl.textContent = dateLabel
      draftToEl.textContent = toLabel
      noteEl.setAttribute('aria-label', COPY.heading)
      pSalut.textContent = COPY.salut
      signText.textContent = COPY.sign

      paraBlocks = parseBlocks(COPY.paragraphs, COPY.emphasis)
      parasEl.replaceChildren()
      paraEls = []
      paraBlocks.forEach((b, idx) => {
        let el
        if (b.kind === 'rule') {
          el = document.createElement('div')
          el.className = 'para-rule'
          el.textContent = '· · ·'
        } else if (b.kind === 'quote') {
          el = document.createElement('blockquote')
          el.className = 'para-quote'
          el.innerHTML = nlToBr(b.text)
        } else if (b.kind === 'strong') {
          el = document.createElement('p')
          el.className = 'para-strong'
          el.innerHTML = nlToBr(b.text)
        } else {
          el = document.createElement('p')
          el.className = 'para-body'
          el.innerHTML = renderBlockHtml(b, true)
        }
        el.dataset.idx = String(idx)
        parasEl.appendChild(el)
        paraEls.push(el)
      })

      dividerSlot.hidden = !hasPs
      pPs.hidden = !hasPs
      if (hasPs) {
        pPs.innerHTML = `<span class="ps-label">P.S.</span>${nlToBr(postscript)}`
      } else {
        pPs.innerHTML = ''
      }

      cacheKeys = {}
      $('#reading').textContent = [
        COPY.heading,
        COPY.salut,
        ...paraBlocks.filter((b) => b.kind !== 'rule').map((b) => b.text.replace(/\n/g, '')),
        COPY.sign,
        hasPs ? `P.S. ${postscript}` : '',
      ]
        .filter(Boolean)
        .join(' ')
    }

    function layout() {
      // Measure the entire typeset letter, including signature and P.S., before sizing its canvases.
      const posterTop = 82
      const posterHeight = scene.staticCapture
        ? posterTop + Math.ceil(noteEl.getBoundingClientRect().height) + 36
        : undefined
      const card = layoutCard(scene, paper, sky, 0.042, posterHeight)
      ratio = card.ratio
      height = card.height
      if (scene.staticCapture) {
        noteWrap.style.top = posterTop + 'px'
        measureSlots()
        return
      }
      const { isCompact, headBottom } = card
      const availTop = round(headBottom + (isCompact ? 14 : 22))
      const availBot = round(height - (isCompact ? 48 : 62))
      const maxCardH = max(260, availBot - availTop)

      noteEl.style.height = 'auto'
      noteEl.style.maxHeight = maxCardH + 'px'
      const naturalH = noteEl.offsetHeight || maxCardH
      const cardH = min(maxCardH, max(320, naturalH))
      noteEl.style.height = cardH + 'px'
      const noteTop = round(availTop + (maxCardH - cardH) * 0.38)
      noteWrap.style.top = noteTop + 'px'

      measureSlots()
    }

    function drawDivider(clock: number, alpha = 1) {
      if (alpha <= 0.01 || dividerSlot.hidden) return
      if (dividerRect.y < bodyClipRect.y - 4 || dividerRect.y > bodyClipRect.y + bodyClipRect.h + 4) return
      sky.save()
      sky.beginPath()
      sky.rect(bodyClipRect.x, bodyClipRect.y, bodyClipRect.w, bodyClipRect.h)
      sky.clip()
      const cols = 38
      const x0 = dividerRect.x,
        w = dividerRect.w,
        y = dividerRect.y
      for (let c = 0; c < cols; c++) {
        const x = x0 + (c / (cols - 1)) * w
        const wave = floor(clock * 2.2 + c * 0.45 + hash(c * 37) * 5)
        const pulse = 0.76 + 0.24 * sin(clock * 2.0 + c * 0.35)
        const ch = quietLineChars[abs(wave) % quietLineChars.length]
        markChar(ch, 0, x, y, 5.4, 6.8, 0.34 * pulse * alpha)
      }
      sky.restore()
      sky.globalAlpha = 1
    }

    function drawPerchedBird(t: number, alpha = 1) {
      if (alpha <= 0.01) return
      const cx = perchRect.x + perchRect.w * 0.52
      const cy = perchRect.y + perchRect.h * 0.48 + sin(t * 2.1) * 0.9
      if (cy < bodyClipRect.y - 16 || cy > bodyClipRect.y + bodyClipRect.h + 16) return
      sky.save()
      sky.beginPath()
      sky.rect(bodyClipRect.x, bodyClipRect.y, bodyClipRect.w, bodyClipRect.h)
      sky.clip()
      bird(cx, cy, 0.095, sin(t * 1.5) * 0.08, t, alpha)
      sky.restore()
    }

    function birdPosOnCurve(u: number) {
      const targetY = clamp(
        perchRect.y + perchRect.h * 0.48,
        bodyClipRect.y + 26,
        bodyClipRect.y + bodyClipRect.h - 24,
      )
      const p0 = { x: -42, y: noteWrap.offsetTop + 34 }
      const p1 = { x: 112, y: noteWrap.offsetTop - 42 }
      const p2 = { x: 268, y: targetY - 42 }
      const p3 = { x: perchRect.x + perchRect.w * 0.52, y: targetY }
      const m = 1 - u
      const x = m * m * m * p0.x + 3 * m * m * u * p1.x + 3 * m * u * u * p2.x + u * u * u * p3.x
      const y = m * m * m * p0.y + 3 * m * m * u * p1.y + 3 * m * u * u * p2.y + u * u * u * p3.y
      const dx = 3 * m * m * (p1.x - p0.x) + 6 * m * u * (p2.x - p1.x) + 3 * u * u * (p3.x - p2.x)
      const dy = 3 * m * m * (p1.y - p0.y) + 6 * m * u * (p2.y - p1.y) + 3 * u * u * (p3.y - p2.y)
      return { x, y, ang: Math.atan2(dy, dx) * 0.38 }
    }

    function updateHeaderWave(t: number, isReduced: boolean) {
      const tick = isReduced ? 0 : floor(t * 3.2)
      if (tick !== lastWaveTick) {
        lastWaveTick = tick
        let w = ''
        for (let i = 0; i < 8; i++) w += waveChars[abs(floor(hash(i * 13 + tick * 5) * waveChars.length))]
        headerWaveEl.textContent = w
      }
      cursorSq.style.opacity = isReduced ? '.85' : sin(t * 4.6) > -0.15 ? '0.88' : '0.16'
    }

    function updateTimelineDom(sec: number, clock: number, isReduced: boolean) {
      const settled = isReduced || sec >= DURATION
      const tickSeed = floor(clock * 13)

      if (settled) {
        setHtml('salut', pSalut, escapeHtml(COPY.salut))
        paraBlocks.forEach((b, i) => {
          const el = paraEls[i]
          if (!el) return
          el.style.opacity = '1'
          setHtml('p' + i, el, renderBlockHtml(b, true))
        })
        setHtml('sign', signText, escapeHtml(COPY.sign))
        if (hasPs) setHtml('ps', pPs, `<span class="ps-label">P.S.</span>${nlToBr(postscript)}`)
        return
      }


      const pSal = ease(0.18, 0.55, sec)
      setHtml(
        'salut',
        pSalut,
        pSal <= 0 ? '' : pSal >= 1 ? escapeHtml(COPY.salut) : scrambleLetter(COPY.salut, pSal, tickSeed + 1),
      )

      // First 3 paragraphs scramble-decode cleanly; deeper paragraphs fade in smoothly ready for scroll
      const animCount = min(3, paraBlocks.length)
      for (let i = 0; i < paraBlocks.length; i++) {
        const b = paraBlocks[i],
          el = paraEls[i]
        if (!el) continue
        if (i < animCount) {
          const t0 = 0.48 + i * 0.58
          const t1 = t0 + 0.86
          const p = ease(t0, t1, sec)
          el.style.opacity = '1'
          if (b.kind === 'rule') {
            el.style.opacity = p.toFixed(3)
          } else {
            setHtml(
              'p' + i,
              el,
              p <= 0
                ? ''
                : p >= 1
                  ? renderBlockHtml(b, true)
                  : scrambleLetter(b.text, p, tickSeed + 11 + i * 7, b.emphasis),
            )
          }
        } else {
          const fade = ease(2.15, 2.95, sec)
          el.style.opacity = fade.toFixed(3)
          setHtml('p' + i, el, renderBlockHtml(b, true))
        }
      }

      const pSig = ease(2.45, 3.0, sec)
      setHtml(
        'sign',
        signText,
        pSig <= 0 ? '' : pSig >= 1 ? escapeHtml(COPY.sign) : scrambleLetter(COPY.sign, pSig, tickSeed + 37),
      )
      if (hasPs) {
        const pP = ease(2.6, 3.1, sec)
        setHtml(
          'ps',
          pPs,
          pP <= 0
            ? ''
            : pP >= 1
              ? `<span class="ps-label">P.S.</span>${nlToBr(postscript)}`
              : `<span class="ps-label" style="opacity:${min(0.82, pP * 2).toFixed(2)}">P.S.</span>${scrambleLetter(postscript, pP, tickSeed + 41)}`,
        )
      }
    }

    function compose(sec: number, dt = 0) {
      introTime = sec
      const isReduced = scene.reducedMotion || forceStatic
      if (!isReduced) live += dt
      const clock = isReduced ? 0 : live

      sky.clearRect(0, 0, 390, height)
      updateHeaderWave(clock, isReduced)
      updateTimelineDom(sec, clock, isReduced)
      measureSlots()

      const divA = isReduced ? 1 : ease(2.55, 3.05, sec)
      drawDivider(clock, divA)

      if (!isReduced && sec < BIRD_DOCK_T) {
        const u = easeIO(clamp(sec / BIRD_DOCK_T))
        const pos = birdPosOnCurve(u)
        const sc = lerp(0.29, 0.095, pow(u, 0.84))
        bird(pos.x, pos.y, sc, pos.ang, clock, ease(0, 0.16, sec))
      } else {
        drawPerchedBird(isReduced ? 0.4 : clock, 1)
      }
      sky.globalAlpha = 1
    }

    function tickLoop() {
      cancelAnimationFrame(raf)
      lastNow = performance.now()
      function frame(now: number) {
        const dt = clamp((now - lastNow) / 1000, 0.001, 0.05)
        lastNow = now
        compose(max(0, (now - start) / 1000), dt)
        raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }

    function play() {
      noteBody.scrollTop = 0
      start = performance.now()
      live = 0
      lastWaveTick = -1
      cacheKeys = {}
      if (scene.reducedMotion || forceStatic) {
        cancelAnimationFrame(raf)
        compose(DURATION, 0)
        return
      }
      compose(0, 0)
      tickLoop()
    }

    scene.on(
      noteBody,
      'scroll',
      () => {
        measureSlots()
        if (ready) compose(introTime, 0)
      },
      { passive: true },
    )
    scene.on(replayBtn, 'click', play)
    scene.on(window, 'keydown', (e) => {
      if (e.key === 'r' || e.key === 'R') play()
    })
    scene.on(window, 'resize', () => {
      if (ready) {
        layout()
        compose(introTime, 0)
      }
    })
    function onMotionChange() {
      if (ready) {
        replayBtn.hidden = scene.reducedMotion || forceStatic
        compose(DURATION, 0)
      }
    }

    Promise.all([
      ...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"')),
      ...[500, 600].map((w) => document.fonts.load(w + ' 12px "Archivo Expanded"')),
    ]).then(() => {
      if (scene.disposed) return
      seedDom()
      layout()
      ready = true
      replayBtn.hidden = scene.reducedMotion || forceStatic
      play()
    })

    return {
      onMotionChange,
      redraw: () => {
        if (ready && typeof compose === 'function') compose(introTime, 0)
      },
      getState: () => ({
        ready,
        introTime,
        perchRect,
        paragraphCount: paraBlocks.length,
        scrollable: noteBody.scrollHeight > noteBody.clientHeight + 1,
        scrollTop: noteBody.scrollTop,
      }),
    }
  },
}
