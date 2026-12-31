import { clamp, ease, easeIO, hash, lerp, LETTERS as letters, TAU as tau } from '../../core/AsciiEffects'
import { createMark, createSampledFlight } from '../shared/flight'
import type { SceneDefinition } from '../../core/SceneTypes'
import { createDomScramble, measureDomGlyphs, type DomGlyph } from '../shared/domText'
import html from './template.html?raw'
import css from './style.css?raw'

interface Cell {
  x: number
  y: number
  key: number
  band: number
}
interface TrackGeom {
  top: number
  height: number
  bottom: number
}
interface Span {
  x0: number
  x1: number
}
interface CharMetric {
  el: HTMLElement
  cx: number
  cy: number
  isHL: boolean
  tLock: number
  swStart: number
  swLock: number
  seed: number
  vis: number
}
interface Feather {
  n: number
  dur: number
  tStart: number
  arrive: number
  drift: number
  lift: number
  desiredX: number
  desiredY: number
  cell: Cell
}
interface CharFeather extends Feather {
  cm: CharMetric
  ci: number
  isHL: boolean
  dx: number
  dy: number
}
interface DividerFeather extends Feather {
  lineIdx: number
  col: number
  x: number
  u: number
  seed: number
}
interface Gust {
  x0: number
  y0: number
  dx: number
  dy: number
  t0: number
  t1: number
  ch: string
  band: number
  size: number
}

export const phrasesScene: SceneDefinition<'05'> = {
  id: '05',
  initialPhase: '',
  css,
  html,
  mount(scene) {
    const { story, requestAnimationFrame, cancelAnimationFrame } = scene
    const { sin, abs, floor, round, min, max, pow, PI } = Math

    const $ = scene.query,
      sky = $<HTMLCanvasElement>('#sky').getContext('2d')!,
      paper = $<HTMLCanvasElement>('#paper').getContext('2d')!
    let height = 844

    // Articulated electric-blue ASCII bird (shared atlas & feather math with 02–04)

    const activeLineChars = '-~=:/|^+!i|='
    const peakLineChars = '#@&%HX=+0158'
    const quietLineChars = ".'`:~-_^i/"
    const peelChars = '011223456789+/:&#=?^~'
    const atlas = scene.atlas
    const mark = createMark(sky, atlas)
    function markChar(ch: string, band: number, x: number, y: number, w: number, h: number, a: number) {
      const idx = letters.indexOf(ch)
      mark(idx >= 0 ? idx : abs(ch.charCodeAt(0)) % letters.length, band, x, y, w, h, a)
    }

    // Torso-locked smooth ASCII bird (zero grid-snapping jitter during flight)
    const bird = createSampledFlight(scene, sky, () => height, mark)

    const blue = '#244fff'
    let activeIdx = 0,
      prevIdx = 0,
      ready = false
    const duration = 4.2
    let ratio = 1,
      c = 0,
      headY = 49,
      deckTop = 148,
      expH = 246,
      cmpH = 82,
      deckH = 410,
      bottomTop = 602,
      btnTop = 740
    let start: number | null = 0,
      time = duration,
      raf = 0,
      switchRaf = 0,
      switchStart = 0,
      switchProg = 1,
      idleRaf = 0,
      idleClock = 0
    let switchGust: Gust[] = []

    // Four shared horizontal living ASCII dividers (no gap, no stacked double rails!)
    const DIV_N = 46,
      DIV_X0 = 12,
      DIV_X1 = 378
    let prevGeoms: TrackGeom[], targetGeoms: TrackGeom[], currGeoms: TrackGeom[]
    let prevSpan = { x0: 140, x1: 230 },
      targetSpan = { x0: 140, x1: 230 },
      currSpan = { x0: 140, x1: 230 }
    let charMetrics: CharMetric[] = [],
      charFeathers: CharFeather[] = [],
      divFeathers: DividerFeather[] = []
    let hlSpan = { x0: 145, x1: 230, cy: 120 }
    let domCache: { mark?: boolean | null; note?: number } = {}
    let noteGlyphs: DomGlyph[] = []
    const NOTE_INTRO_CFG = { bedStart: 2.5, bedEnd: 2.76, start: 2.66, span: 0.86, charDur: 0.34 }

    const replay = $('#replay')
    const deckEl = $('#deck'),
      noteEl = $('#note'),
      live = $('#live')
    const trackButtons: HTMLButtonElement[] = []
    const pad2 = (n: number) => String(n).padStart(2, '0')

    function trackGeomsFor(idx: number) {
      const out = []
      let y = deckTop
      for (let i = 0; i < story.phrases.length; i++) {
        const h = i === idx ? expH : cmpH
        out.push({ top: y, height: h, bottom: y + h })
        y += h
      }
      return out
    }

    function buildDeckDOM() {
      const n = story.phrases.length
      const h1 = $('header h1')
      const lead = n === 1 ? '这句话，' : n === 2 ? '这两句话，' : '这三句话，'
      h1.innerHTML = lead + '<br>一听就知道是你'
      deckEl.replaceChildren()
      trackButtons.length = 0
      story.phrases.forEach((p, idx) => {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'track'
        btn.id = 'track-' + idx
        btn.setAttribute('role', 'tab')
        btn.setAttribute('aria-selected', idx === activeIdx ? 'true' : 'false')
        btn.tabIndex = idx === activeIdx ? 0 : -1
        btn.setAttribute('aria-label', `${pad2(idx + 1)}：${p.lines.join('')}`)

        const idxEl = document.createElement('span')
        idxEl.className = 'track-idx num'
        idxEl.setAttribute('aria-hidden', 'true')
        idxEl.innerHTML = `<b>${pad2(idx + 1)}</b><span class="tot">/ ${pad2(story.phrases.length)}</span>`

        const cue = document.createElement('span')
        cue.className = 'track-cue'
        cue.setAttribute('aria-hidden', 'true')
        cue.innerHTML =
          '<i class="track-cue-dot"></i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>'

        const qbox = document.createElement('div')
        qbox.className = 'quote-box'
        p.lines.forEach((line, row) => {
          const ln = document.createElement('span')
          ln.className = 'q-line' + (row === 1 ? ' stagger' : '')
          const pos = p.highlight ? line.indexOf(p.highlight) : -1
          const pushChars = (parent: HTMLElement, str: string, isHL: boolean) => {
            for (const ch of [...str]) {
              const s = document.createElement('span')
              s.className = 'ch'
              s.dataset.hl = isHL ? '1' : '0'
              s.textContent = ch
              parent.append(s)
            }
          }
          if (pos >= 0) {
            pushChars(ln, line.slice(0, pos), false)
            const m = document.createElement('mark')
            m.className = scene.staticCapture ? 'hl stamped' : 'hl'
            pushChars(m, p.highlight, true)
            ln.append(m)
            pushChars(ln, line.slice(pos + p.highlight.length), false)
          } else {
            pushChars(ln, line, false)
          }
          qbox.append(ln)
        })

        btn.append(idxEl, cue, qbox)
        scene.on(btn, 'click', () => {
          if (idx !== activeIdx) selectTrack(idx, true)
        })
        scene.on(btn, 'keydown', (e) => {
          let next
          if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % story.phrases.length
          else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft')
            next = (idx + story.phrases.length - 1) % story.phrases.length
          else if (e.key === 'Home') next = 0
          else if (e.key === 'End') next = story.phrases.length - 1
          if (next !== undefined) {
            e.preventDefault()
            selectTrack(next, true)
            trackButtons[next].focus()
          }
        })
        trackButtons.push(btn)
        deckEl.append(btn)
      })
    }

    function applyTrackGeoms(geoms: TrackGeom[]) {
      for (let i = 0; i < trackButtons.length; i++) {
        const btn = trackButtons[i],
          g = geoms[i]
        btn.style.top = g.top.toFixed(1) + 'px'
        btn.style.height = g.height.toFixed(1) + 'px'
        const qbox = btn.querySelector<HTMLElement>('.quote-box')
        if (qbox) {
          let qSize = round(31 - 4 * c)
          const qLines = [...qbox.querySelectorAll<HTMLElement>('.q-line')]
          for (const ln of qLines) {
            ln.style.whiteSpace = 'nowrap'
            ln.style.fontSize = qSize + 'px'
          }
          const lineOverflows = () =>
            qLines.some((ln) => {
              const avail = ln.clientWidth || 334
              return ln.scrollWidth > avail + 1
            })
          while (qSize > 17 && lineOverflows()) {
            qSize -= 1
            for (const ln of qLines) ln.style.fontSize = qSize + 'px'
          }
          const safeTop = 44 - 8 * c,
            safeBot = g.height - 22 + 4 * c,
            maxBoxH = max(72, safeBot - safeTop)
          if (lineOverflows()) {
            for (const ln of qLines) ln.style.whiteSpace = 'normal'
            while (qSize > 14 && (qbox.offsetHeight > maxBoxH || lineOverflows())) {
              qSize = max(14, qSize - 0.5)
              for (const ln of qLines) ln.style.fontSize = qSize + 'px'
            }
          }
          const qh = qbox.offsetHeight || 90
          qbox.style.top = round(max(safeTop - 4, safeTop + (safeBot - safeTop - qh) / 2)) + 'px'
        }
      }
    }

    function buildNoteDOM() {
      noteEl.replaceChildren()
      const em = story.emphasis || ''
      story.note.forEach((line) => {
        const span = document.createElement('span')
        span.className = 'line'
        const pos = em ? line.indexOf(em) : -1
        if (pos >= 0) {
          span.append(line.slice(0, pos))
          const hi = document.createElement('span')
          hi.className = 'em'
          hi.textContent = em
          span.append(hi, line.slice(pos + em.length))
        } else {
          span.textContent = line
        }
        noteEl.append(span)
      })
    }

    function measureNoteGlyphs() {
      noteGlyphs = []
      if (!noteEl || !ratio) return
      const wasHidden = noteEl.hidden
      const prevVis = noteEl.style.visibility
      const prevTr = noteEl.style.transform
      if (wasHidden) {
        noteEl.style.visibility = 'hidden'
        noteEl.hidden = false
      }
      noteEl.style.transform = 'none'
      noteGlyphs = measureDomGlyphs(noteEl, $('#sheet'), ratio, (parent, size) => ({
        font: '400 ' + size + 'px "Glow Sans SC Extended","PingFang SC",sans-serif',
        color: parent.classList.contains('em') ? blue : '#181a20',
      }))
      noteEl.style.transform = prevTr
      if (wasHidden) {
        noteEl.hidden = true
        noteEl.style.visibility = prevVis
      }
    }

    const drawNoteScramble = createDomScramble(sky, mark)

    function measureActiveChars() {
      charMetrics = []
      domCache.mark = null
      const btn = trackButtons[activeIdx]
      if (!btn) return
      const br = btn.getBoundingClientRect(),
        sr = $('#sheet').getBoundingClientRect(),
        s = ratio || 1
      const markEl = btn.querySelector('mark.hl')
      if (markEl) {
        const mr = markEl.getBoundingClientRect()
        hlSpan = {
          x0: max(0, min(390, (mr.left - sr.left) / s)),
          x1: max(0, min(390, (mr.right - sr.left) / s)),
          cy: (mr.top - br.top) / s + mr.height / s / 2,
        }
      } else {
        hlSpan = { x0: 140, x1: 240, cy: expH * 0.5 }
      }

      const chars = [...btn.querySelectorAll<HTMLElement>('.ch')]
      chars.forEach((el, i) => {
        const r = el.getBoundingClientRect()
        const cx = (r.left - br.left) / s + r.width / s / 2
        const cy = (r.top - br.top) / s + r.height / s / 2
        const isHL = el.dataset.hl === '1'
        const xNorm = clamp((cx - 28) / 330)
        // Entrance timing tied closely to bird sweeping left -> right across quote
        const tLock = 1.35 + xNorm * 1.08 + (isHL ? 0.22 : 0) + hash(i * 71 + activeIdx * 19) * 0.12
        const swStart = xNorm * 0.32 + hash(i * 23 + activeIdx * 7) * 0.05
        const swLock = min(0.96, swStart + (isHL ? 0.4 : 0.28))
        charMetrics.push({
          el,
          cx,
          cy,
          isHL,
          tLock,
          swStart,
          swLock,
          seed: hash(i * 109 + activeIdx * 31),
          vis: -1,
        })
      })
    }

    // Smooth C-infinity analytical flight curve — constant flowing velocity, zero waypoint braking
    const BIRD_END = 2.65
    function birdXY(f: number) {
      const x = lerp(-64, 478, f) + 22 * sin(f * tau)
      const y = deckTop + deckH * (0.36 - 0.12 * sin(f * PI) + 0.17 * sin(f * tau - 0.55))
      return [x, y]
    }
    function birdPose(t: number): [number, number, number, number, number] {
      const f = clamp(t / BIRD_END)
      const [x, y] = birdXY(f)
      const [x0, y0] = birdXY(max(0, f - 0.015)),
        [x1, y1] = birdXY(min(1, f + 0.015))
      const ang = Math.atan2(y1 - y0, x1 - x0)
      const sc = lerp(0.76, 0.56, f) + 0.04 * sin(f * PI)
      return [x, y + 3.2 * sin(t * 5.6), sc, ang, t + 0.25]
    }

    // Exact 02-style batch-quantized feather-anchor sampler!
    // Every quote feather and divider ASCII glyph peels off a real wing/body pixel on the bird.
    function buildFeatherAnchors() {
      charFeathers = []
      divFeathers = []
      const batches = new Map<number, Feather[]>()
      const enqueue = (p: Feather, tRaw: number) => {
        const at = round(max(0.14, min(2.25, tRaw)) * 20) / 20
        p.tStart = at
        const batch = batches.get(at)
        if (batch) batch.push(p)
        else batches.set(at, [p])
      }

      // 1) Quote glyph feathers (4 per normal char, 6 per highlight char)
      charMetrics.forEach((cm, ci) => {
        const count = cm.isHL ? 6 : 4
        const xNorm = clamp((cm.cx - 28) / 330)
        for (let k = 0; k < count; k++) {
          const n = ci * 43 + k * 137 + activeIdx * 311 + 17
          const tRaw = 0.18 + xNorm * 1.08 + hash(n) * 0.22
          const dur = 0.78 + hash(n + 1) * 0.26 + (cm.isHL ? 0.16 : 0)
          const p = {
            n,
            cm,
            ci,
            isHL: cm.isHL,
            dur,
            tStart: 0,
            arrive: 0,
            drift: (hash(n + 2) - 0.5) * 76,
            lift: 22 + hash(n + 3) * 38,
            dx: (hash(n + 4) - 0.5) * (cm.isHL ? 12 : 9),
            dy: (hash(n + 5) - 0.5) * (cm.isHL ? 12 : 9),
            desiredX: cm.cx + (hash(n + 6) - 0.5) * 70,
            desiredY: deckTop + cm.cy + (hash(n + 7) - 0.5) * 50,
            cell: { x: 120, y: deckTop + 110, key: 10, band: 2 },
          }
          enqueue(p, tRaw)
          p.arrive = p.tStart + dur
          charFeathers.push(p)
        }
        // Guarantee character locks right as its last feather lands
        const lastArr = max(...charFeathers.filter((f) => f.ci === ci).map((f) => f.arrive))
        cm.tLock = lastArr + 0.04
      })

      // 2) Divider ASCII feathers (dynamic divider count x 46 columns)
      const divCount = story.phrases.length + 1
      for (let lineIdx = 0; lineIdx < divCount; lineIdx++) {
        for (let col = 0; col < DIV_N; col++) {
          const u = col / (DIV_N - 1),
            x = lerp(DIV_X0, DIV_X1, u)
          const n = lineIdx * 997 + col * 53 + activeIdx * 71 + 5
          const tRaw = 0.22 + u * 1.28 + hash(n) * 0.28 + lineIdx * 0.06
          const dur = 0.72 + hash(n + 2) * 0.34
          const p = {
            n,
            lineIdx,
            col,
            x,
            u,
            dur,
            tStart: 0,
            arrive: 0,
            drift: (hash(n + 3) - 0.5) * 54,
            lift: 14 + hash(n + 4) * 32,
            desiredX: x,
            desiredY: deckTop + (lineIdx / max(1, divCount - 1)) * deckH,
            seed: hash(n + 5),
            cell: { x: 140, y: deckTop + 140, key: 8, band: 1 },
          }
          enqueue(p, tRaw)
          p.arrive = p.tStart + dur
          divFeathers.push(p)
        }
      }

      // Sample actual articulated bird silhouettes once per quantized frame
      for (const [t, batch] of batches) {
        const cells: Cell[] = []
        const pos = birdPose(t)
        bird(...pos, 1, cells)
        if (!cells.length) {
          for (const p of batch) p.cell = { x: pos[0], y: pos[1], key: 12, band: 2 }
          continue
        }
        for (const p of batch) {
          let best = 0,
            score = 1e9
          const trials = min(16, cells.length)
          for (let i = 0; i < trials; i++) {
            const idx = floor(hash(p.n + i * 19 + 201) * cells.length),
              c0 = cells[idx]
            const cost = Math.hypot(c0.x - p.desiredX, c0.y - p.desiredY) + hash(p.n - i * 7) * 26
            if (cost < score) {
              score = cost
              best = idx
            }
          }
          p.cell = cells[best]
        }
      }
    }

    function spawnSwitchGust(geom: TrackGeom) {
      switchGust = []
      for (let i = 0; i < 56; i++) {
        const u = hash(i * 43 + activeIdx * 17)
        switchGust.push({
          x0: lerp(18, 360, u),
          y0: geom.top + 20 + hash(i * 61 + 9) * (geom.height - 40),
          dx: 28 + 46 * hash(i * 29 + 3),
          dy: (hash(i * 37 + 11) - 0.5) * 28,
          t0: u * 0.42,
          t1: u * 0.42 + 0.4,
          ch: peelChars[floor(hash(i * 53 + activeIdx) * peelChars.length)],
          band: i % 3 === 0 ? 2 : 0,
          size: 8 + hash(i * 71) * 5,
        })
      }
    }

    function layoutShareDeck() {
      // Reserve the measured note first, then give every quote the same space.
      bottomTop = height - 34 - noteEl.offsetHeight
      noteEl.style.top = bottomTop + 'px'
      deckH = bottomTop - deckTop - 30
      deckEl.style.top = deckTop + 'px'
      deckEl.style.height = deckH + 'px'
      const rowHeight = deckH / trackButtons.length
      const quotes = [...deckEl.querySelectorAll<HTMLElement>('.quote-box')]
      // Keep the original phrase breaks wherever both lines already fit.
      for (const q of quotes) q.classList.toggle('reflow', q.scrollWidth > q.clientWidth)
      for (let size = 23; size >= 15; size--) {
        deckEl.style.setProperty('--quote-size', size + 'px')
        if (quotes.every((q) => q.offsetHeight <= rowHeight - 24 && q.scrollWidth <= q.clientWidth)) break
      }
      for (let i = 0; i <= trackButtons.length; i++) {
        const y = deckTop + i * rowHeight
        for (let col = 0; col < DIV_N; col++) {
          const x = lerp(DIV_X0, DIV_X1, col / (DIV_N - 1))
          drawDividerGlyph(i, col, x, y, 0.65, 0, currSpan, 0)
        }
      }
    }

    function layout() {
      const w = scene.width,
        h = scene.height
      ratio = min(w / 390, h / (w / h > 2 / 3 ? 844 : 670))
      height = min(925, h / ratio)
      c = clamp((844 - height) / 174)

      $('main').style.cssText =
        'width:' +
        390 * ratio +
        'px;height:' +
        height * ratio +
        'px;margin-top:' +
        max(0, (h - height * ratio) / 2) +
        'px'
      $('#sheet').style.cssText = 'height:' + height + 'px;transform:scale(' + ratio + ')'

      for (const ctx of [sky, paper]) {
        const d = max(2, min(2.5, devicePixelRatio * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }

      headY = scene.staticCapture ? 25 : round(49 - 18 * c)
      $('header').style.top = headY + 'px'
      deckTop = round(154 - 30 * c)
      expH = round(246 - 50 * c)
      cmpH = round(82 - 18 * c)
      deckH = expH + cmpH * max(0, story.phrases.length - 1)
      bottomTop = deckTop + deckH + round(48 - 18 * c)

      let noteSize = 18 - 1.5 * c,
        noteLH = 1.85 - 0.22 * c
      noteEl.style.cssText =
        'top:' + bottomTop + 'px;font-size:' + noteSize.toFixed(1) + 'px;line-height:' + noteLH.toFixed(2)
      const maxNoteH = max(64, height - bottomTop - 38)
      while (noteEl.scrollHeight > maxNoteH && noteSize > 12) {
        noteSize = max(12, noteSize - 0.5)
        noteLH = max(1.48, noteLH - 0.05)
        noteEl.style.fontSize = noteSize.toFixed(1) + 'px'
        noteEl.style.lineHeight = noteLH.toFixed(2)
      }
      btnTop = height - 28

      if (scene.staticCapture) {
        layoutShareDeck()
      } else {
        targetGeoms = trackGeomsFor(activeIdx)
        prevGeoms = targetGeoms.map((g) => ({ ...g }))
        currGeoms = targetGeoms.map((g) => ({ ...g }))
        applyTrackGeoms(currGeoms)
      }

      // Paper dot grid (subtle depth behind the 3-track deck)
      paper.clearRect(0, 0, 390, height)
      for (let y = 10; y < height; y += 12.5) {
        const deckGlow =
          ease(deckTop - 36, deckTop + 14, y) * ease(deckTop + deckH + 36, deckTop + deckH - 10, y)
        paper.globalAlpha = 0.046 + 0.042 * deckGlow
        paper.fillStyle = '#414854'
        paper.beginPath()
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
        paper.fill()
      }
      paper.globalAlpha = 1

      if (scene.staticCapture) return
      measureActiveChars()
      measureNoteGlyphs()
      prevSpan = { x0: hlSpan.x0, x1: hlSpan.x1 }
      targetSpan = { x0: hlSpan.x0, x1: hlSpan.x1 }
      currSpan = { x0: hlSpan.x0, x1: hlSpan.x1 }
      buildFeatherAnchors()
    }

    function drawInactiveTape(trackIdx: number, g: TrackGeom, alpha: number, clock: number) {
      if (alpha <= 0.01) return
      const p = story.phrases[trackIdx]
      const full = p.lines.join('')
      const midY = g.top + g.height / 2

      sky.save()
      sky.beginPath()
      sky.rect(62, g.top + 6, 268, g.height - 12)
      sky.clip()

      // Whisper-light phrase preview centered inside the quiet track (clear of right cue icon)
      sky.font = '400 15.5px "Glow Sans SC Extended","PingFang SC",sans-serif'
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      const totalW = sky.measureText(full).width
      let ux = 66 + max(0, (258 - totalW) / 2)
      const hlFrom = p.highlight ? full.indexOf(p.highlight) : -1
      const hlTo = hlFrom >= 0 ? hlFrom + p.highlight.length : -1
      const chars = [...full]
      // Subtle living ASCII flanking glyphs on either side of the preview phrase
      const tickA = quietLineChars[floor(clock * 1.8 + trackIdx) % quietLineChars.length]
      const tickB = quietLineChars[floor(clock * 1.8 + trackIdx + 4) % quietLineChars.length]
      markChar(tickA, 1, ux - 10, midY, 5.6, 7, 0.36 * alpha)
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i],
          isHL = i >= hlFrom && i < hlTo
        sky.fillStyle = isHL ? 'rgba(36,79,255,.88)' : 'rgba(24,26,32,.50)'
        sky.globalAlpha = alpha
        sky.fillText(ch, ux, midY + 0.5)
        ux += sky.measureText(ch).width
      }
      markChar(tickB, 1, ux + 10, midY, 5.6, 7, 0.36 * alpha)
      sky.restore()
      sky.globalAlpha = 1
    }

    // One single continuously-morphing ASCII divider glyph (with highlight resonance on active bottom line!)
    function drawDividerGlyph(
      lineIdx: number,
      col: number,
      x: number,
      y: number,
      activeWeight: number,
      bottomWeight: number,
      span: Span,
      clock: number,
      alpha = 1,
    ) {
      if (alpha <= 0.01) return
      const distToHL =
        x >= span.x0 - 8 && x <= span.x1 + 8
          ? 1
          : Math.exp(-pow((x - (span.x0 + span.x1) / 2) / (max(32, (span.x1 - span.x0) / 2) + 26), 2))
      const res = bottomWeight * (x >= span.x0 - 10 && x <= span.x1 + 10 ? 1 : distToHL * 0.28)
      if (activeWeight < 0.05 && res < 0.05) {
        // Quiet morphing divider line
        const phase = floor(clock * 2.0 + col * 0.35 + lineIdx * 3.1 + hash(col * 37 + lineIdx) * 6)
        const ch = quietLineChars[abs(phase) % quietLineChars.length]
        markChar(ch, 1, x, y, 5.6, 7.4, (0.28 + 0.18 * hash(col * 29 + lineIdx)) * alpha)
        return
      }
      // Living electric-blue ASCII signal line!
      const wave = floor(clock * 4.6 + col * 0.44 + lineIdx * 2.3 + hash(col * 31 + lineIdx * 13) * 5)
      const pulse = 0.78 + 0.22 * sin(clock * 3.2 + col * 0.38 + lineIdx)
      if (res > 0.55) {
        // Bold taller ASCII peak right beneath the highlighted word
        const ch = peakLineChars[abs(wave) % peakLineChars.length]
        const sz = lerp(7.2, 10.0, res) * (0.92 + 0.08 * pulse)
        markChar(ch, 2, x, y, sz * 0.92, sz * 1.24, alpha)
      } else {
        const ch = activeLineChars[abs(wave) % activeLineChars.length]
        const sz = lerp(5.8, 7.4, max(activeWeight, res))
        const band = hash(wave + col) > 0.65 ? 2 : 0
        markChar(
          ch,
          band,
          x,
          y,
          sz * 0.95,
          sz * 1.2,
          lerp(0.42, 0.92, max(activeWeight, res)) * pulse * alpha,
        )
      }
    }

    function compose(seconds: number, clockOverride: number | null = null) {
      time = seconds
      const clock = clockOverride !== null ? clockOverride : idleClock
      sky.clearRect(0, 0, 390, height)

      const geoms = currGeoms
      const activeG = geoms[activeIdx]
      const lineYs = [geoms[0].top, ...geoms.map((g) => g.bottom)]
      const isSwitching = switchProg < 1

      // Weight of each divider line (smoothly crossfaded during track switch)
      const wPrev = (i: number) => (i === prevIdx || i === prevIdx + 1 ? 1 : 0)
      const wCurr = (i: number) => (i === activeIdx || i === activeIdx + 1 ? 1 : 0)
      const bPrev = (i: number) => (i === prevIdx + 1 ? 1 : 0)
      const bCurr = (i: number) => (i === activeIdx + 1 ? 1 : 0)
      const swF = isSwitching ? easeIO(switchProg) : 1

      // 1. Living ASCII dividers (during entrance, each glyph physically peels off the bird's wings!)
      for (const p of divFeathers) {
        const destY = lineYs[p.lineIdx]
        const aw = lerp(wPrev(p.lineIdx), wCurr(p.lineIdx), swF)
        const bw = lerp(bPrev(p.lineIdx), bCurr(p.lineIdx), swF)
        if (seconds >= p.arrive) {
          drawDividerGlyph(p.lineIdx, p.col, p.x, destY, aw, bw, currSpan, clock, 1)
        } else if (seconds >= p.tStart) {
          const u = (seconds - p.tStart) / p.dur
          const v = ease(-0.02, 1, u),
            bow = sin(PI * v)
          const sx = lerp(p.cell.x, p.x, v) + bow * p.drift
          const sy = lerp(p.cell.y, destY, v) - bow * p.lift
          const ch =
            u < 0.18 ? letters[p.cell.key] : peelChars[floor(hash(p.n + floor(u * 10)) * peelChars.length)]
          const sz = lerp(5.5, 7.8, ease(0, 0.35, u))
          markChar(ch, aw > 0.5 ? 2 : 0, sx, sy, sz, sz * 1.25, ease(0, 0.08, u) * (0.72 + 0.28 * aw))
        }
      }

      // 2. Inactive tracks text preview (fades in after bird passes across tracks)
      for (let i = 0; i < story.phrases.length; i++) {
        if (i === activeIdx) continue
        const tAlpha = ease(1.75 + i * 0.16, 2.65 + i * 0.16, seconds)
        const btn = trackButtons[i]
        if (btn) btn.style.opacity = String(tAlpha)
        drawInactiveTape(i, geoms[i], tAlpha, clock)
      }
      if (trackButtons[activeIdx]) trackButtons[activeIdx].style.opacity = '1'

      // 3. Index & subtle hint inside active track
      const activeBtn = trackButtons[activeIdx]
      const idxEl = activeBtn?.querySelector<HTMLElement>('.track-idx')
      if (idxEl) idxEl.style.opacity = String(ease(0.45, 1.15, seconds))

      // 4. Quote glyph feathers physically peeling off the bird's body & converging into each Chinese char!
      if (seconds < duration) {
        for (const p of charFeathers) {
          if (seconds < p.tStart || seconds >= p.arrive) continue
          const u = (seconds - p.tStart) / p.dur
          const v = ease(-0.02, 1, u),
            bow = sin(PI * v)
          const destX = p.cm.cx + p.dx * (1 - v)
          const destY = activeG.top + p.cm.cy + p.dy * (1 - v)
          const sx = lerp(p.cell.x, destX, v) + bow * p.drift
          const sy = lerp(p.cell.y, destY, v) - bow * p.lift
          const ch =
            u < 0.18 ? letters[p.cell.key] : peelChars[floor(hash(p.n + floor(u * 11)) * peelChars.length)]
          const sz = lerp(6.5, p.isHL ? 14.5 : 12.0, sin(PI * clamp(u * 0.9)))
          markChar(ch, p.isHL ? 2 : 0, sx, sy, sz * 0.88, sz * 1.16, ease(0, 0.07, u) * lerp(0.95, 0.82, u))
        }
      }

      // 5. Quote DOM characters + switch ASCII scramble decode
      let allHLLocked = true
      if (isSwitching) {
        sky.save()
        sky.beginPath()
        sky.rect(0, activeG.top + 3, 390, max(0, activeG.height - 6))
        sky.clip()
      }
      for (let i = 0; i < charMetrics.length; i++) {
        const cm = charMetrics[i]
        if (isSwitching) {
          if (switchProg < cm.swStart) {
            if (cm.vis !== 0) {
              cm.el.style.opacity = '0'
              cm.vis = 0
            }
            if (cm.isHL) allHLLocked = false
          } else if (switchProg < cm.swLock) {
            if (cm.vis !== 0) {
              cm.el.style.opacity = '0'
              cm.vis = 0
            }
            if (cm.isHL) allHLLocked = false
            const tick = floor(switchProg * 24 + i * 7)
            const gy = activeG.top + activeG.height / 2 + (cm.cy - expH / 2) * (activeG.height / expH)
            const c1 = peelChars[floor(hash(tick * 17 + i * 31) * peelChars.length)]
            const sz = cm.isHL ? 24 : 21
            markChar(c1, cm.isHL ? 2 : 0, cm.cx, gy, sz * 0.84, sz * 1.08, 0.94)
          } else {
            if (cm.vis !== 1) {
              cm.el.style.opacity = '1'
              cm.vis = 1
            }
          }
        } else {
          if (seconds < cm.tLock - 0.14) {
            if (cm.vis !== 0) {
              cm.el.style.opacity = '0'
              cm.vis = 0
            }
            if (cm.isHL) allHLLocked = false
          } else if (seconds < cm.tLock) {
            if (cm.vis !== 0) {
              cm.el.style.opacity = '0'
              cm.vis = 0
            }
            if (cm.isHL) allHLLocked = false
            const tick = floor(seconds * 24 + i * 11)
            const c1 = peelChars[floor(hash(tick * 13 + i * 29) * peelChars.length)]
            const sz = cm.isHL ? 24 : 20
            markChar(c1, cm.isHL ? 2 : 0, cm.cx, activeG.top + cm.cy, sz * 0.85, sz * 1.1, 0.96)
          } else {
            if (cm.vis !== 1) {
              cm.el.style.opacity = '1'
              cm.vis = 1
            }
          }
        }
      }
      if (isSwitching) sky.restore()

      const markEl = activeBtn?.querySelector('mark.hl')
      if (markEl && domCache.mark !== allHLLocked) {
        markEl.classList.toggle('stamped', allHLLocked)
        domCache.mark = allHLLocked
      }

      // 6. Sweeping ASCII gust during track switch
      if (isSwitching && switchGust.length) {
        for (const sg of switchGust) {
          if (switchProg < sg.t0 || switchProg > sg.t1) continue
          const f = (switchProg - sg.t0) / (sg.t1 - sg.t0),
            ef = ease(0, 1, f)
          markChar(
            sg.ch,
            sg.band,
            sg.x0 + sg.dx * ef,
            sg.y0 + sg.dy * ef,
            sg.size * 0.82,
            sg.size * 1.05,
            (1 - f) * 0.72,
          )
        }
      }

      // 7. Articulated electric-blue ASCII bird sweeping through the quote & tape deck
      if (seconds >= 0 && seconds <= BIRD_END) {
        const alpha = ease(0, 0.16, seconds) * ease(BIRD_END, BIRD_END - 0.32, seconds)
        bird(...birdPose(seconds), alpha)
      }

      // 8. Bottom note
      const scrambling =
        !scene.reducedMotion &&
        seconds < duration &&
        drawNoteScramble(noteGlyphs, seconds, clock, NOTE_INTRO_CFG)
      const noteOp = scrambling ? 0 : 1
      if (domCache.note !== noteOp) {
        noteEl.style.opacity = String(noteOp)
        noteEl.style.transform = 'none'
        domCache.note = noteOp
      }
    }

    function setSwitchProgress(p: number) {
      cancelAnimationFrame(switchRaf)
      switchProg = clamp(p)
      const f = easeIO(switchProg)
      currGeoms = targetGeoms.map((t, i) => ({
        top: lerp(prevGeoms[i].top, t.top, f),
        height: lerp(prevGeoms[i].height, t.height, f),
        bottom: lerp(prevGeoms[i].bottom, t.bottom, f),
      }))
      applyTrackGeoms(currGeoms)
      currSpan = { x0: lerp(prevSpan.x0, targetSpan.x0, f), x1: lerp(prevSpan.x1, targetSpan.x1, f) }
      compose(max(time, duration))
    }

    function selectTrack(idx: number, animate = true) {
      if (idx < 0 || idx >= story.phrases.length) return
      const changed = idx !== activeIdx
      if (changed) {
        prevIdx = activeIdx
        prevGeoms = currGeoms.map((g) => ({ ...g }))
        prevSpan = { ...currSpan }
      }
      activeIdx = idx
      for (let i = 0; i < trackButtons.length; i++) {
        const b = trackButtons[i]
        b.setAttribute('aria-selected', i === idx ? 'true' : 'false')
        b.tabIndex = i === idx ? 0 : -1
      }
      targetGeoms = trackGeomsFor(idx)
      domCache = {}
      applyTrackGeoms(targetGeoms)
      measureActiveChars()
      targetSpan = { x0: hlSpan.x0, x1: hlSpan.x1 }
      live.textContent = story.phrases[idx].lines.join('')

      cancelAnimationFrame(switchRaf)
      if (changed && animate && !scene.reducedMotion && time >= duration) {
        spawnSwitchGust(targetGeoms[idx])
        switchProg = 0
        applyTrackGeoms(prevGeoms)
        switchStart = performance.now()
        const tick = (now: number) => {
          const p = clamp((now - switchStart) / 560)
          setSwitchProgress(p)
          if (p < 1) switchRaf = requestAnimationFrame(tick)
          else {
            switchProg = 1
            currGeoms = targetGeoms.map((g) => ({ ...g }))
            currSpan = { ...targetSpan }
            applyTrackGeoms(currGeoms)
            compose(time)
          }
        }
        switchRaf = requestAnimationFrame(tick)
      } else {
        switchProg = 1
        prevIdx = idx
        currGeoms = targetGeoms.map((g) => ({ ...g }))
        prevGeoms = targetGeoms.map((g) => ({ ...g }))
        currSpan = { ...targetSpan }
        prevSpan = { ...targetSpan }
        applyTrackGeoms(currGeoms)
        compose(max(time, duration))
      }
    }

    function startIdleLoop() {
      cancelAnimationFrame(idleRaf)
      if (scene.reducedMotion) return
      let last = performance.now(),
        acc = 0
      const loop = (now: number) => {
        const dt = min(0.08, (now - last) / 1000)
        last = now
        acc += dt
        if (acc >= 0.05) {
          if (time >= duration && switchProg >= 1) {
            idleClock += acc
            compose(time, idleClock)
          }
          acc = 0
        }
        idleRaf = requestAnimationFrame(loop)
      }
      idleRaf = requestAnimationFrame(loop)
    }

    function finish() {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(switchRaf)
      switchProg = 1
      prevIdx = activeIdx
      currGeoms = targetGeoms.map((g) => ({ ...g }))
      currSpan = { ...targetSpan }
      applyTrackGeoms(currGeoms)
      compose(duration, idleClock)
    }

    function play() {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(switchRaf)
      switchProg = 1
      prevIdx = activeIdx
      domCache = {}
      for (const cm of charMetrics) cm.vis = -1
      noteEl.hidden = false
      if (scene.reducedMotion) {
        idleClock = 0
        return finish()
      }
      start = null
      compose(0, 0)
      const frame = (now: number) => {
        if (start === null) start = now
        const t = max(0, (now - start) / 1000)
        if (t >= duration) {
          idleClock = t
          return finish()
        }
        compose(t, t)
        raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }

    function loadStory() {
      activeIdx = 0
      prevIdx = 0
      buildDeckDOM()
      buildNoteDOM()
      noteEl.hidden = false
      layout()
      live.textContent = story.phrases[0].lines.join('')
    }

    scene.on(replay, 'click', () => {
      selectTrack(activeIdx, false)
      buildFeatherAnchors()
      play()
    })
    scene.on(window, 'hashchange', () => {
      if (!ready) return
      loadStory()
      play()
    })
    scene.on(window, 'resize', () => {
      if (ready) {
        layout()
        compose(time)
      }
    })
    function onMotionChange() {
      if (ready) {
        replay.hidden = scene.reducedMotion
        if (scene.reducedMotion) {
          cancelAnimationFrame(idleRaf)
          idleClock = 0
        } else startIdleLoop()
        finish()
      }
    }

    Promise.all([
      document.fonts.load('600 26px "Glow Sans SC Extended"'),
      document.fonts.load('400 16px "Glow Sans SC Extended"'),
      document.fonts.load('400 15.5px "Glow Sans SC Extended"'),
      ...[500, 600].map((w) => document.fonts.load(w + ' 15px "Archivo Expanded"')),
    ]).then(() => {
      if (scene.disposed) return
      loadStory()
      ready = true
      replay.hidden = scene.reducedMotion
      if (scene.staticCapture) return
      play()
      startIdleLoop()
    })

    if (scene.staticCapture) return { getState: () => ({ ready }) }
    return {
      onMotionChange,
      redraw: () => {
        if (ready) compose(time)
      },
      step: (dir) => {
        if (dir === 1) {
          if (activeIdx < story.phrases.length - 1) {
            if (time < duration) finish()
            selectTrack(activeIdx + 1, true)
            return true
          }
          return false
        }
        if (activeIdx > 0) {
          if (time < duration) finish()
          selectTrack(activeIdx - 1, true)
          return true
        }
        return false
      },
      getState: () => ({ ready, time, activeIdx, axesOpen: false }),
    }
  },
}
