import { clamp, ease, easeIO, hash, lerp, LETTERS as letters } from '../../core/AsciiEffects'
import { createMark, createFlight } from '../shared/flight'
import type { SceneDefinition } from '../../core/SceneTypes'
import { layoutCard, drawCardLogo, createCardExport } from '../shared/cardCanvas'
import { escapeHtml, scrambleLetter } from '../shared/cardText'
import html from './template.html?raw'
import css from './style.css?raw'

interface LetterBlock {
  kind: 'rule' | 'quote' | 'strong' | 'body'
  text: string
  emphasis?: string
}

type StyledLine = Array<{ ch: string; isEm: boolean; w: number }>

export const letterScene: SceneDefinition<'09'> = {
  id: '09',
  initialPhase: '',
  css,
  html,
  mount(scene) {
    const { requestAnimationFrame, cancelAnimationFrame, query: $, story: COPY } = scene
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
    const skipBtn = $('#skip-btn'),
      exportBtn = $('#export-btn')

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

    function parseBlocks(paragraphs: string[], emphasisList: string[] | undefined): LetterBlock[] {
      const list = Array.isArray(paragraphs) && paragraphs.length ? paragraphs : ['']
      const marks = new Map<number, string>()
      for (const em of emphasisList || []) {
        if (!em || /[\r\n]/.test(em)) continue
        const idx = list.findIndex((p) => typeof p === 'string' && p.includes(em))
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
      headingEl.textContent = COPY.heading || '写给你的一封信'
      draftMetaEl.textContent = 'LETTER · ' + (COPY.date || '')
      draftToEl.textContent = 'TO: ' + (COPY.to || '你')
      noteEl.setAttribute('aria-label', `写给${COPY.to || '你'}的一封长信`)
      pSalut.textContent = COPY.salut || ''
      signText.textContent = COPY.sign || '— Capsule'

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
      const card = layoutCard(scene, paper, sky, 0.042)
      ratio = card.ratio
      height = card.height
      const { isCompact, headBottom, btnTop } = card
      const availTop = round(headBottom + (isCompact ? 14 : 22))
      const availBot = round(btnTop - (isCompact ? 14 : 20))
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
        skipBtn.hidden = true
        exportBtn.hidden = false
        return
      }

      skipBtn.hidden = false
      exportBtn.hidden = true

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

    function skipToEnd() {
      start = performance.now() - DURATION * 1000
      compose(DURATION, 0)
      $('#live').textContent = '已展示完整长信内容'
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

    // Wrap styled segments cleanly for arbitrary-length 1080px letter PNG export
    function layoutStyledLines(ctx: CanvasRenderingContext2D, text: string, emphasis: string, maxW: number) {
      const noLineStart = /[，。！？、》」』）】.,;:!?]/
      const emIdx = emphasis && text.includes(emphasis) ? text.indexOf(emphasis) : -1
      const emEnd = emIdx >= 0 ? emIdx + emphasis.length : -1
      const lines = []
      let cur: StyledLine = []
      let curW = 0
      let gPos = 0
      const chars = [...text]
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i]
        const isEm = emIdx >= 0 && gPos >= emIdx && gPos < emEnd
        gPos += ch.length
        if (ch === '\n') {
          lines.push(cur)
          cur = []
          curW = 0
          continue
        }
        const cw = ctx.measureText(ch).width
        if (curW + cw > maxW && cur.length && !noLineStart.test(ch)) {
          lines.push(cur)
          cur = [{ ch, isEm, w: cw }]
          curW = cw
        } else {
          cur.push({ ch, isEm, w: cw })
          curW += cw
        }
      }
      if (cur.length) lines.push(cur)
      return lines
    }

    function buildExportCanvas() {
      const cx = 84,
        cy = 110,
        cw = 912
      const tx = cx + 74,
        tw = cw - 130
      const lhBody = 66,
        lhQuote = 58,
        lhPs = 52

      // Pass 1: measure total card height dynamically
      const probe = document.createElement('canvas').getContext('2d')!
      let contentH = 134 // draft header + top padding + salutation
      contentH += 68 // salutation spacing

      const measuredBlocks = paraBlocks.map((b) => {
        if (b.kind === 'rule') {
          contentH += 48
          return { kind: 'rule', lines: [] }
        }
        if (b.kind === 'quote') {
          probe.font = '400 31px "Glow Sans SC Extended",sans-serif'
          const lines = layoutStyledLines(probe, b.text, '', tw - 36)
          contentH += lines.length * lhQuote + 28
          return { kind: 'quote', lines }
        }
        if (b.kind === 'strong') {
          probe.font = '600 35px "Glow Sans SC Extended",sans-serif'
          const lines = layoutStyledLines(probe, b.text, '', tw)
          contentH += lines.length * lhBody + 28
          return { kind: 'strong', lines }
        }
        probe.font = '400 34px "Glow Sans SC Extended",sans-serif'
        const lines = layoutStyledLines(probe, b.text, b.emphasis || '', tw)
        contentH += lines.length * lhBody + 28
        return { kind: 'body', lines }
      })

      contentH += 76 // signature row
      let psLines: StyledLine[] = []
      if (hasPs) {
        probe.font = '400 28px "Glow Sans SC Extended",sans-serif'
        psLines = layoutStyledLines(probe, postscript, '', tw - 86)
        contentH += 54 + psLines.length * lhPs + 30
      }
      contentH += 44 // bottom padding

      const ch = max(1120, contentH)
      const H = min(12000, max(1440, cy + ch + 150))

      const ctx = createCardExport('letter', H)

      // Warm draft sheet card
      ctx.fillStyle = '#f4f0e6'
      ctx.fillRect(cx + 11, cy + 11, cw, ch)
      ctx.strokeStyle = 'rgba(24,26,32,.14)'
      ctx.lineWidth = 2.5
      ctx.strokeRect(cx + 11, cy + 11, cw, ch)

      ctx.fillStyle = '#fbf8f1'
      ctx.fillRect(cx, cy, cw, ch)
      ctx.strokeStyle = 'rgba(24,26,32,.28)'
      ctx.lineWidth = 2.5
      ctx.strokeRect(cx, cy, cw, ch)

      // Header bar
      ctx.fillStyle = 'rgba(24,26,32,.025)'
      ctx.fillRect(cx + 1, cy + 1, cw - 2, 64)
      ctx.beginPath()
      ctx.moveTo(cx, cy + 65)
      ctx.lineTo(cx + cw, cy + 65)
      ctx.strokeStyle = 'rgba(24,26,32,.16)'
      ctx.lineWidth = 2
      ctx.stroke()

      ctx.textBaseline = 'middle'
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.textAlign = 'left'
      ctx.fillText('LETTER · ' + (COPY.date || ''), cx + 28, cy + 33)
      ctx.textAlign = 'right'
      ctx.font = '400 21px "Glow Sans SC Extended",sans-serif'
      const toLabel = 'TO: ' + (COPY.to || '你')
      ctx.fillText(toLabel, cx + cw - 54, cy + 33)
      const toW = ctx.measureText(toLabel).width
      ctx.font = '400 21px monospace'
      ctx.fillStyle = 'rgba(36,79,255,.38)'
      ctx.fillText('-~::^-~', cx + cw - 54 - toW - 16, cy + 33)
      ctx.fillStyle = '#244fff'
      ctx.fillRect(cx + cw - 36, cy + 26, 13, 13)

      // Left margin rule
      ctx.beginPath()
      ctx.moveTo(cx + 40, cy + 98)
      ctx.lineTo(cx + 40, cy + ch - 34)
      ctx.strokeStyle = 'rgba(36,79,255,.16)'
      ctx.lineWidth = 2.5
      ctx.stroke()

      let y = cy + 134
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'

      // Salutation
      ctx.font = '400 37px "Glow Sans SC Extended",sans-serif'
      ctx.fillStyle = '#181a20'
      ctx.fillText(COPY.salut || '', tx, y)
      y += 68

      // Paragraphs
      for (const mb of measuredBlocks) {
        if (mb.kind === 'rule') {
          ctx.textAlign = 'center'
          ctx.font = '400 24px monospace'
          ctx.fillStyle = 'rgba(36,79,255,.45)'
          ctx.fillText('·   ·   ·', cx + cw * 0.5, y - 8)
          ctx.textAlign = 'left'
          y += 48
          continue
        }
        if (mb.kind === 'quote') {
          const qTop = y - 30,
            qH = mb.lines.length * lhQuote - 14
          ctx.fillStyle = 'rgba(36,79,255,.48)'
          ctx.fillRect(tx, qTop, 5, max(24, qH))
          ctx.font = '400 31px "Glow Sans SC Extended",sans-serif'
          ctx.fillStyle = '#5a606d'
          for (const line of mb.lines) {
            ctx.fillText(line.map((c) => c.ch).join(''), tx + 26, y)
            y += lhQuote
          }
          y += 28
          continue
        }
        ctx.font = (mb.kind === 'strong' ? '600 35px' : '400 34px') + ' "Glow Sans SC Extended",sans-serif'
        for (const line of mb.lines) {
          let ux = tx
          for (const item of line) {
            ctx.fillStyle = item.isEm ? '#244fff' : '#181a20'
            ctx.fillText(item.ch, ux, y)
            if (item.isEm) {
              ctx.beginPath()
              ctx.moveTo(ux, y + 9)
              ctx.lineTo(ux + item.w, y + 9)
              ctx.strokeStyle = 'rgba(36,79,255,.82)'
              ctx.lineWidth = 3.4
              ctx.stroke()
            }
            ux += item.w
          }
          y += lhBody
        }
        y += 28
      }

      // Signature
      y += 12
      ctx.textAlign = 'right'
      ctx.font = '400 30px "Glow Sans SC Extended",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.fillText(COPY.sign || '— Capsule', cx + cw - 92, y)
      y += 56

      // Optional P.S.
      if (hasPs) {
        ctx.textAlign = 'center'
        ctx.font = '400 22px monospace'
        ctx.fillStyle = 'rgba(36,79,255,.36)'
        ctx.fillText('- ~ = : / | - ~ = : / | - ~ = : / | - ~ = : / | - ~ = :', cx + cw * 0.5, y)
        y += 54
        ctx.textAlign = 'left'
        ctx.font = '500 22px "Archivo Expanded",sans-serif'
        ctx.fillStyle = 'rgba(36,79,255,.82)'
        ctx.fillText('P.S.', tx, y)
        const psw = ctx.measureText('P.S.').width + 16
        ctx.font = '400 28px "Glow Sans SC Extended",sans-serif'
        ctx.fillStyle = '#5a606d'
        for (const line of psLines) {
          ctx.fillText(line.map((c) => c.ch).join(''), tx + psw, y)
          y += lhPs
        }
      }

      // Footer outside sheet
      const footY = cy + ch + 76
      const yr = COPY.year || '2026'
      drawCardLogo(ctx, 'letter', 114, footY)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.fillText(`${yr} AGENT CAPSULE`, 156, footY)
      ctx.textAlign = 'right'
      ctx.fillText('ANNUAL LETTER', ctx.canvas.width - 84, footY)
      return ctx.canvas
    }

    function exportLetterPng() {
      const yr = COPY.year || '2026'
      const c = buildExportCanvas()
      scene.savePng(c.toDataURL('image/png'), `agent-capsule-${yr}-letter.png`)
      $('#live').textContent = `已保存 ${c.width}×${c.height} 信件长图`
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
    scene.on(skipBtn, 'click', skipToEnd)
    scene.on(exportBtn, 'click', exportLetterPng)
    scene.on(window, 'keydown', (e) => {
      if (e.key === 'r' || e.key === 'R') play()
      else if (
        (e.key === 'Escape' || e.key === ' ') &&
        introTime < DURATION &&
        !scene.reducedMotion &&
        !forceStatic
      ) {
        if (!(e.target instanceof HTMLButtonElement)) skipToEnd()
      }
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
