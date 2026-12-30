// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const phrasesScene: CompiledSceneDef = {
  id: '05',
  initialPhase: '',
  css,
  html,
  run(
    __win: any,
    document: any,
    __ctrl: any,
    requestAnimationFrame: any,
    cancelAnimationFrame: any,
    setTimeout: any,
    clearTimeout: any,
    setInterval: any,
    clearInterval: any,
  ) {
    const stories = {
      xiaoman: {
        phrases: [
          { lines: ['这里太满了，', '帮我再拿掉一点'], highlight: '拿掉' },
          { lines: ['先别帮我总结，', '让我自己再听一遍'], highlight: '再听一遍' },
          { lines: ['能不能说得更像', '平时讲话的样子'], highlight: '平时讲话' },
        ],
        note: ['有一回你让我再拿掉一点，', '我删了半行字。你说，这次指的是', '我给那场雨配的形容词。'],
        emphasis: '我给那场雨配的形容词',
        styleAxes: [
          { left: '越满越好', right: '不断做减法', position: 0.84 },
          { left: '先给总结', right: '自己再听', position: 0.78 },
        ],
      },
      azhou: {
        phrases: [
          { lines: ['先别写代码，', '先对齐思路'], highlight: '先对齐' },
          { lines: ['这个方案有点重，', '有没有更脏更快的'], highlight: '更脏更快' },
          { lines: ['等一下，', '我刚才的前提错了'], highlight: '前提错了' },
        ],
        note: [
          '每次你说「等一下，前提错了」，',
          '我都松一口气——那通常意味着，',
          '我们离真正的答案只差临门一脚。',
        ],
        emphasis: '只差临门一脚',
        styleAxes: [
          { left: '先对齐思路', right: '直接给稿', position: 0.16 },
          { left: '一步到位', right: '先跑通再说', position: 0.82 },
        ],
      },
    }

    const tau = Math.PI * 2,
      { sin, cos, abs, floor, round, min, max, sqrt, pow, PI } = Math
    const clamp = (x) => max(0, min(1, x)),
      lerp = (a, b, t) => a + (b - a) * t
    function ease(a, b, t) {
      let f = clamp((t - a) / (b - a))
      return f * f * (3 - 2 * f)
    }
    function easeIO(t) {
      t = clamp(t)
      return t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2
    }
    function hash(i) {
      i = Math.imul(i ^ (i >>> 16), 0x7feb352d)
      i = Math.imul(i ^ (i >>> 15), 0x846ca68b)
      return ((i ^ (i >>> 16)) >>> 0) / 4294967296
    }
    const period = 16,
      beats = 11
    function stroke(t) {
      const q = (t * tau) / period
      return beats * q + 0.72 * sin(q * 3) + 0.35 * sin(5 * q)
    }
    const $ = (s) => document.querySelector(s),
      sky = $('#sky').getContext('2d'),
      paper = $('#paper').getContext('2d')
    let height = 844

    // Articulated electric-blue ASCII bird (shared atlas & feather math with 02–04)
    const masks = [document.createElement('canvas').getContext('2d', { willReadFrequently: true })]
    let pen
    const letters = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%"
    const activeLineChars = '-~=:/|^+!i|='
    const peakLineChars = '#@&%HX=+0158'
    const quietLineChars = ".'`:~-_^i/"
    const peelChars = '011223456789+/:&#=?^~'
    const idxOf = (ch) => letters.indexOf(ch)
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map(idxOf)
      .filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/'].map(idxOf).filter((i) => i >= 0)
    const atlas = __win.__SHARED_BIRD_ATLAS__,
      AW = 22,
      AH = 30
    function mark(index, band, x, y, w, h, a) {
      sky.globalAlpha = min(1, a)
      sky.drawImage(atlas, index * AW, band * AH, AW, AH, x - w * 0.5, y - h * 0.5, w, h)
    }
    function markChar(ch, band, x, y, w, h, a) {
      const idx = letters.indexOf(ch)
      mark(idx >= 0 ? idx : abs(ch.charCodeAt(0)) % letters.length, band, x, y, w, h, a)
    }
    function silhouette(d, k) {
      const v = round(k * 255)
      pen.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
      pen.fill(new Path2D(d))
    }
    function curve(p, k) {
      const v = round(k * 255)
      pen.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
      pen.beginPath()
      pen.moveTo(...p[0])
      for (let j = 1; j < p.length; j++) {
        if (p[j].length === 6) pen.bezierCurveTo(...p[j])
        else if (p[j].length === 4) pen.quadraticCurveTo(...p[j])
        else pen.lineTo(...p[j])
      }
      pen.closePath()
      pen.fill()
    }
    function wing(sign, flex, tipFlex, bank) {
      const side = sign === 1 ? 1 : 0
      const z = bank + sign * flex,
        zz = bank + sign * tipFlex
      const y = sign * (side ? 6 : 7)
      const span = side ? 1.04 : 0.98
      const elbow = span * cos(z),
        tip = span * cos(zz)
      const bend = sin(z) * 11
      const m = (x, u) => {
        let v = clamp((u - 30) / 75),
          g = clamp((u - 40) / 88)
        return [
          x + (u / 125) * sign * 27 + bend * (u / 135) * sign - 15 * g * g * (sin(zz) - sin(z)),
          y + sign * (elbow * u + (tip - elbow) * v * v * (u - 26)) - 0.065 * x * v + sin(z * 2) * 5 * g,
        ]
      }
      const path = (arr, k) =>
        curve(
          arr.map((row) => {
            let pts = []
            for (let i = 0; i < row.length; i += 2) pts.push(...m(row[i], row[i + 1]))
            return pts
          }),
          k,
        )
      const tone = side ? 1 : 0.92
      path(
        [
          [-40, -3],
          [29, -9],
          [42, 20, 14, 69, -11, 81],
          [-47, 58, -58, 23, -40, -3],
        ],
        tone * 0.69,
      )
      const vanes = [
        [
          [7, 36],
          [22, 83, -53, 117, -102, 132],
          [-60, 107, -22, 70, -16, 46],
        ],
        [
          [1, 34],
          [3, 75, -67, 112, -104, 118],
          [-51, 91, -53, 78, -24, 40],
        ],
        [
          [-7, 30],
          [-1, 61, -73, 104, -99, 102],
          [-61, 82, -52, 64, -30, 37],
        ],
        [
          [-10, 26],
          [-12, 64, -68, 86, -88, 83],
          [-52, 65, -57, 61, -35, 31],
        ],
        [
          [-16, 17],
          [-19, 58, -67, 74, -80, 68],
          [-62, 53, -50, 45, -32, 24],
        ],
        [
          [-24, 14],
          [-23, 38, -56, 59, -70, 53],
          [-61, 35, -42, 31, -35, 20],
        ],
        [
          [-26, 10],
          [-36, 35, -54, 46, -64, 39],
          [-52, 24, -52, 18, -43, 8],
        ],
        [
          [-31, 4],
          [-42, 29, -57, 32, -59, 26],
          [-47, 9, -50, 5, -39, 0],
        ],
      ]
      for (let i = vanes.length - 1; i >= 0; i--) {
        const v = vanes[i]
        path(v, tone * (0.98 - 0.055 * i + 0.035 * cos(2 * i)))
        const [x, y] = v[0],
          [a, b, c, d, e, f] = v[1]
        path(
          [
            [x - 4, y],
            [a - 7, b, c, d, e + 6, f - 2],
            [c + 5, d - 4, a - 6, b - 10, x - 8, y],
          ],
          0.23,
        )
      }
      path(
        [
          [-37, -5],
          [32, -10],
          [42, 36, 2, 81, -61, 109],
          [-33, 86, -29, 65, -37, -5],
        ],
        tone * 0.53,
      )
      path(
        [
          [4, -4],
          [33, -7],
          [37, 29, 18, 64, -29, 90],
          [6, 51, 1, 31, 4, -4],
        ],
        tone,
      )
      path(
        [
          [-35, -5],
          [23, -8],
          [22, 30, 1, 58, -40, 67],
          [-27, 49, -35, 18, -35, -5],
        ],
        tone * 0.94,
      )
      path(
        [
          [-44, 0],
          [3, -8],
          [10, 19, -19, 53, -47, 49],
          [-38, 28, -44, 0],
        ],
        tone * 0.38,
      )
      path(
        [
          [-44, -3],
          [20, -8],
          [9, 15, -17, 37, -48, 32],
          [-43, 18, -44, -3],
        ],
        tone * 0.73,
      )
      path(
        [
          [-39, -1],
          [27, -12],
          [19, 9, -6, 27, -36, 28],
          [-16, 11, -39, -1],
        ],
        tone * 0.98,
      )
      path(
        [
          [11, 38],
          [8, 55, -23, 76, -43, 78],
          [-20, 63, -12, 64, 11, 38],
        ],
        0.18,
      )
    }
    const BODY_PATHS = [
      [
        new Path2D(
          'M-87 0 Q-62 -12 -28 -16 C-7 -21 14 -22 41 -19 C55 -23 70 -27 82 -13 L107 -9 L82 -4 Q79 5 64 9 C43 26 12 25 -14 18 Q-51 11 -87 0',
        ),
        1,
      ],
      [new Path2D('M-61 -3 Q-20 -21 44 -16 Q3 -15 -23 -8 L-75 0Z'), 0.74],
      [new Path2D('M-42 8 Q-16 8 16 6 C30 8 44 2 55 -2 L69 3 Q49 23 24 20 Q-13 19 -42 8Z'), 0.42],
      [new Path2D('M-25 12 Q26 22 51 10 Q20 18 -25 12'), 0.74],
      [new Path2D('M43 -17 Q65 -25 79 -14 L51 -13Z'), 0.7],
      [new Path2D('M49 -3 L58 -9 L78 -5 Q67 10 47 9Z'), 0.77],
      [new Path2D('M59 -11 A5.4 5.4 0 1 1 70 -11 A5.4 5.4 0 1 1 59 -11'), 0.06],
      [new Path2D('M62 -11 A3 3 0 1 1 68 -11 A3 3 0 1 1 62 -11'), 1],
    ]
    function body(twirl, tail) {
      curve(
        [
          [-42, -10],
          [-85, -3, -139, -29 - twirl, -170, -43 - twirl - tail],
          [-139, -16 - twirl, -101, -5, -85, 0],
          [-108, 6, -146, 22, -166, 47 + tail - twirl],
          [-126, 25 - twirl, -86, 15, -40, 10],
        ],
        0.96,
      )
      curve(
        [
          [-56, -5],
          [-78, -5, -111, -14, -125, -18],
          [-103, -9, -81, -1, -56, -1],
        ],
        0.48,
      )
      curve(
        [
          [-55, 5],
          [-95, 8, -110, 16, -127, 23],
          [-105, 10, -66, 0, -55, 2],
        ],
        0.54,
      )
      for (const [path, k] of BODY_PATHS) {
        const v = round(k * 255)
        pen.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
        pen.fill(path)
      }
    }
    // Torso-locked smooth ASCII bird (zero grid-snapping jitter during flight)
    function bird(cx, cy, scale, angle, time, opacity = 1, samples = null) {
      if (samples) return __rawBird(cx, cy, scale, angle, time, opacity, samples)
      const adjT = time + __ctrl.wingOffset
      if (opacity > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, opacity, false)
      if (__ctrl.suppressBird) return
      return __rawBird(cx, cy, scale, angle, adjT, opacity, null)
    }
    function __rawBird(cx, cy, scale, angle, time, opacity = 1, samples = null) {
      pen = masks[0]
      const sample = pen.canvas
      const phase = (tau * time) / period
      const beat = stroke(time)
      const flap = cos(beat),
        flex = 0.08 + (0.61 + 0.22 * cos(phase * 3)) * flap
      const tipFlex = 0.08 + (0.69 + 0.19 * cos(phase * 3)) * cos(beat - 0.63)
      const bank = 0.54 + 0.25 * sin(phase * 2) + 0.07 * cos(beat - 0.5) + 0.28 * sin(angle * angle * 0.85)
      const sz = lerp(2.05, 3.45, ease(0.22, 0.95, scale)),
        sy = sz * 1.16
      const gw = Math.ceil((196 * scale) / sz),
        gh = Math.ceil((164 * scale) / sy)
      const w2 = 2 * gw,
        h2 = 2 * gh
      if (sample.width !== w2 || sample.height !== h2) {
        sample.width = w2
        sample.height = h2
      } else {
        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.clearRect(0, 0, w2, h2)
      }
      pen.setTransform(scale / sz, 0, 0, scale / sy, gw, gh)
      pen.rotate(angle)
      wing(-1, flex, tipFlex, bank)
      body(6 * sin(beat - 0.5), 7 * cos(phase * 4))
      wing(1, flex, tipFlex, bank)
      const pixels = pen.getImageData(0, 0, w2, h2).data
      const timeStep = floor(time * 6)
      let offset = 0
      for (let j = -gh; j < gh; j++) {
        const y = cy + (j + 0.5) * sy
        if (!samples && (y < -sy || y > height + sy)) {
          offset += w2 * 4
          continue
        }
        for (let i = -gw; i < gw; i++, offset += 4) {
          const a = pixels[offset + 3]
          if (a < 18) continue
          const shade = pixels[offset] / 255
          if (shade < 0.1) continue
          const x = cx + (i + 0.5) * sz
          if (samples && (x < -60 || x > 450 || y < -40 || y > height + 40)) continue
          if (!samples && (x < -sz || x > 390 + sz)) continue
          const rand = hash(431 * i + j * 18911)
          const ink = shade * (0.78 + 0.22 * rand) + 0.09 * cos(0.26 * i + 0.08 * j - 2.5 * phase)
          const flicker = hash(53 * i + 926 * j + timeStep)
          const key = min(letters.length - 1, max(0, floor((ink * 0.78 + 0.24 * flicker) * letters.length)))
          const band = ink > 0.73 ? 2 : ink < 0.45 ? 1 : 0
          const alpha = (a / 255) * opacity * min(1, 0.06 + ink * 1.3)
          if (samples) {
            if (alpha > 0.4) samples.push({ x, y, key, band })
          } else if (alpha > 0.018) mark(key, band, x, y, sz * 1.25, sy * 1.32, alpha)
        }
      }
      sky.globalAlpha = 1
    }

    const blue = '#244fff'
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const selectedStory = () => (__win.location.hash === '#azhou' ? stories.azhou : stories.xiaoman)
    let story = __ctrl.getStory('05') || selectedStory(),
      activeIdx = 0,
      prevIdx = 0,
      ready = false,
      axesOpen = false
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
    let start = 0,
      time = duration,
      raf = 0,
      switchRaf = 0,
      switchStart = 0,
      switchProg = 1,
      idleRaf = 0,
      idleClock = 0
    let switchGust = []

    // Four shared horizontal living ASCII dividers (no gap, no stacked double rails!)
    const DIV_N = 46,
      DIV_X0 = 12,
      DIV_X1 = 378
    let prevGeoms = null,
      targetGeoms = null,
      currGeoms = null
    let prevSpan = { x0: 140, x1: 230 },
      targetSpan = { x0: 140, x1: 230 },
      currSpan = { x0: 140, x1: 230 }
    let charMetrics = [],
      charFeathers = [],
      divFeathers = []
    let hlSpan = { x0: 145, x1: 230, cy: 120 }
    let axisKnobs = []
    let domCache = {}
    let noteGlyphs = [],
      noteSwapActive = false,
      noteSwapElapsed = 0,
      noteSwapRaf = 0
    const NOTE_INTRO_CFG = { bedStart: 2.5, bedEnd: 2.76, start: 2.66, span: 0.86, charDur: 0.34 }
    const NOTE_SWAP_CFG = { bedStart: 0.0, bedEnd: 0.12, start: 0.04, span: 0.42, charDur: 0.28 }

    const replay = $('#replay')
    const deckEl = $('#deck'),
      noteEl = $('#note'),
      live = $('#live')
    const pad2 = (n) => String(n).padStart(2, '0')

    function trackGeomsFor(idx) {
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
      if (h1) {
        const lead = n === 1 ? '这句话，' : n === 2 ? '这两句话，' : '这三句话，'
        h1.innerHTML = lead + '<br>一听就知道是你'
      }
      deckEl.replaceChildren()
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
          const pushChars = (parent, str, isHL) => {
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
            m.className = 'hl'
            pushChars(m, p.highlight, true)
            ln.append(m)
            pushChars(ln, line.slice(pos + p.highlight.length), false)
          } else {
            pushChars(ln, line, false)
          }
          qbox.append(ln)
        })

        btn.append(idxEl, cue, qbox)
        btn.onclick = () => {
          if (idx !== activeIdx) selectTrack(idx, true)
        }
        btn.onkeydown = (e) => {
          let next
          if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % story.phrases.length
          else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft')
            next = (idx + story.phrases.length - 1) % story.phrases.length
          else if (e.key === 'Home') next = 0
          else if (e.key === 'End') next = story.phrases.length - 1
          if (next !== undefined) {
            e.preventDefault()
            selectTrack(next, true)
            deckEl.children[next].focus()
          }
        }
        deckEl.append(btn)
      })
    }

    function applyTrackGeoms(geoms) {
      for (let i = 0; i < deckEl.children.length; i++) {
        const btn = deckEl.children[i],
          g = geoms[i]
        btn.style.top = g.top.toFixed(1) + 'px'
        btn.style.height = g.height.toFixed(1) + 'px'
        const qbox = btn.querySelector('.quote-box')
        if (qbox) {
          let qSize = round(31 - 4 * c)
          const qLines = [...qbox.querySelectorAll('.q-line')]
          for (const ln of qLines) ln.style.fontSize = qSize + 'px'
          const maxW = 332
          while (qSize > 19 && qLines.some((ln) => ln.scrollWidth > maxW)) {
            qSize -= 1
            for (const ln of qLines) ln.style.fontSize = qSize + 'px'
          }
          const qh = qbox.offsetHeight || 90
          const safeTop = 44 - 8 * c,
            safeBot = g.height - 28 + 6 * c
          qbox.style.top = round(safeTop + (safeBot - safeTop - qh) / 2) + 'px'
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
      const sRect = $('#sheet').getBoundingClientRect()
      const walker = document.createTreeWalker(noteEl, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let node
      while ((node = walker.nextNode())) {
        const txt = node.nodeValue || ''
        const parent = node.parentElement
        if (!parent) continue
        const cs = getComputedStyle(parent)
        const size = parseFloat(cs.fontSize) || 18
        const isLit = parent.classList.contains('em')
        for (let i = 0; i < txt.length; i++) {
          const ch = txt[i]
          if (/\s/.test(ch)) continue
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          const r = range.getBoundingClientRect()
          if (r.width <= 0 || r.height <= 0) continue
          noteGlyphs.push({
            g: ch,
            x: (r.left - sRect.left) / ratio,
            y: (r.top + r.height * 0.5 - sRect.top) / ratio,
            w: r.width / ratio,
            size,
            isLit,
            isPunct: /[，。、「」『』？！,.\s·—]/.test(ch),
          })
        }
      }
      noteEl.style.transform = prevTr
      if (wasHidden) {
        noteEl.hidden = true
        noteEl.style.visibility = prevVis
      }
    }

    function drawNoteScramble(tEff, live, cfg) {
      if (motion.matches || !noteGlyphs.length) return false
      if (tEff >= cfg.start + cfg.span + cfg.charDur + 0.08) return false
      if (tEff < cfg.bedStart) return true
      const bedA = ease(cfg.bedStart, cfg.bedEnd, tEff)
      if (bedA <= 0.01) return true
      const tickBase = floor(live * 10.5)
      const n = max(1, noteGlyphs.length - 1)
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      for (let i = 0; i < noteGlyphs.length; i++) {
        const g = noteGlyphs[i]
        const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * 0.08
        const p = clamp((tEff - startT) / cfg.charDur)
        const cx = g.x + g.w * 0.5
        if (p < 0.92) {
          const sA = bedA * (1 - ease(0.35, 0.92, p)) * (g.isPunct ? 0.38 : 0.85)
          const h1 = hash(i * 89 + tickBase * 31)
          const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
          const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (g.isPunct ? 1.6 : 3.0)
          const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (g.isPunct ? 1.5 : 2.8)
          mark(gIdx, 2, cx + jx, g.y + jy, g.size * 0.64, g.size * 0.78, sA)
          if (!g.isPunct && p < 0.55) {
            const h2 = hash(i * 131 + tickBase * 47)
            const gIdx2 = softGlyphs[floor(h2 * softGlyphs.length)] || 0
            mark(gIdx2, 0, cx - jx * 1.3, g.y - jy * 1.1, g.size * 0.48, g.size * 0.58, sA * 0.52)
          }
        }
        const cA = ease(0.28, 0.95, p)
        if (cA > 0.01) {
          sky.font = '400 ' + g.size + 'px "Glow Sans SC Extended","PingFang SC",sans-serif'
          sky.globalAlpha = cA
          sky.fillStyle = p < 0.7 || g.isLit ? blue : '#181a20'
          sky.fillText(g.g, g.x, g.y)
        }
      }
      sky.globalAlpha = 1
      return true
    }

    function buildAxesDOM() {
      axisKnobs = []
      return
    }
    function _unusedBuildAxesDOM() {
      axisKnobs = []
      axesEl.replaceChildren()
      const list = story.styleAxes || []
      if (!list.length) return
      const ns = 'http://www.w3.org/2000/svg'
      const el = (tag, attrs) => {
        const n = document.createElementNS(ns, tag)
        for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v)
        return n
      }
      list.forEach((ax) => {
        const row = document.createElement('div')
        row.className = 'axis-row'
        row.setAttribute('role', 'img')
        const pct = round(ax.position * 100)
        const leanText =
          ax.position >= 0.5 ? `更偏向「${ax.right}」（${pct}%）` : `更偏向「${ax.left}」（${100 - pct}%）`
        row.setAttribute('aria-label', `${ax.left} 与 ${ax.right} 之间，${leanText}`)

        const labels = document.createElement('div')
        labels.className = 'axis-labels'
        const l = document.createElement('span')
        l.textContent = ax.left
        if (ax.position < 0.5) l.className = 'lean'
        const r = document.createElement('span')
        r.textContent = ax.right
        if (ax.position >= 0.5) r.className = 'lean'
        labels.append(l, r)

        const svg = el('svg', { class: 'axis-svg', viewBox: '0 0 334 22', 'aria-hidden': 'true' })
        const dots = []
        for (let i = 0; i <= 16; i++) {
          const frac = i / 16,
            x = 6 + frac * 322,
            mid = i === 8
          const d = el('circle', { cx: x, cy: 11, r: mid ? 2.1 : 1.55, fill: mid ? '#8b909d' : '#b8bcc6' })
          svg.append(d)
          dots.push({ d, frac, mid })
        }
        const g = el('g', { transform: 'translate(167 0)' })
        g.append(el('circle', { cx: 0, cy: 11, r: 8.2, fill: '#fafaf6', stroke: blue, 'stroke-width': 1.6 }))
        g.append(el('circle', { cx: 0, cy: 11, r: 4.4, fill: blue }))
        svg.append(g)
        row.append(labels, svg)
        axesEl.append(row)
        axisKnobs.push({ g, dots, target: ax.position })
      })
    }

    function updateAxisKnobs(_p) {
      return
    }
    function _unusedUpdateAxisKnobs(p) {
      for (const k of axisKnobs) {
        const cur = lerp(0.5, k.target, p)
        k.g.setAttribute('transform', `translate(${(6 + cur * 322).toFixed(2)} 0)`)
        const lo = min(0.5, cur),
          hi = max(0.5, cur)
        for (const { d, frac, mid } of k.dots) {
          const inside = frac > lo + 0.005 && frac < hi - 0.005
          d.setAttribute('r', mid ? 2.1 : inside ? 2.0 : 1.55)
          d.setAttribute('fill', inside ? '#565b68' : mid ? '#8b909d' : '#b8bcc6')
        }
      }
    }

    function measureActiveChars() {
      charMetrics = []
      domCache.mark = null
      const btn = deckEl.children[activeIdx]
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

      const chars = [...btn.querySelectorAll('.ch')]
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
    function birdXY(f) {
      const x = lerp(-64, 478, f) + 22 * sin(f * tau)
      const y = deckTop + deckH * (0.36 - 0.12 * sin(f * PI) + 0.17 * sin(f * tau - 0.55))
      return [x, y]
    }
    function birdPose(t) {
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
      const batches = new Map()
      const enqueue = (p, tRaw) => {
        const at = round(max(0.14, min(2.25, tRaw)) * 20) / 20
        p.tStart = at
        if (!batches.has(at)) batches.set(at, [])
        batches.get(at).push(p)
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
        const cells = []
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

    function spawnSwitchGust(geom) {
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

    function layout() {
      const w = __win.innerWidth,
        h = __win.innerHeight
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

      headY = round(49 - 18 * c)
      $('header').style.top = headY + 'px'
      deckTop = round(154 - 30 * c)
      expH = round(246 - 50 * c)
      cmpH = round(82 - 18 * c)
      deckH = expH + cmpH * max(0, story.phrases.length - 1)
      bottomTop = deckTop + deckH + round(48 - 18 * c)

      const noteSize = 18 - 1.5 * c,
        noteLH = 1.85 - 0.22 * c
      noteEl.style.cssText =
        'top:' + bottomTop + 'px;font-size:' + noteSize.toFixed(1) + 'px;line-height:' + noteLH.toFixed(2)
      btnTop = height - 28

      targetGeoms = trackGeomsFor(activeIdx)
      prevGeoms = targetGeoms.map((g) => ({ ...g }))
      currGeoms = targetGeoms.map((g) => ({ ...g }))
      applyTrackGeoms(currGeoms)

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

      measureActiveChars()
      measureNoteGlyphs()
      prevSpan = { x0: hlSpan.x0, x1: hlSpan.x1 }
      targetSpan = { x0: hlSpan.x0, x1: hlSpan.x1 }
      currSpan = { x0: hlSpan.x0, x1: hlSpan.x1 }
      buildFeatherAnchors()
    }

    function drawInactiveTape(trackIdx, g, alpha, clock) {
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
    function drawDividerGlyph(lineIdx, col, x, y, activeWeight, bottomWeight, span, clock, alpha = 1) {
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

    function compose(seconds, clockOverride = null) {
      time = seconds
      const clock = clockOverride !== null ? clockOverride : idleClock
      sky.clearRect(0, 0, 390, height)

      const geoms = currGeoms || targetGeoms
      const activeG = geoms[activeIdx]
      const lineYs = [geoms[0].top, ...geoms.map((g) => g.bottom)]
      const isSwitching = switchProg < 1

      // Weight of each divider line (smoothly crossfaded during track switch)
      const wPrev = (i) => (i === prevIdx || i === prevIdx + 1 ? 1 : 0)
      const wCurr = (i) => (i === activeIdx || i === activeIdx + 1 ? 1 : 0)
      const bPrev = (i) => (i === prevIdx + 1 ? 1 : 0)
      const bCurr = (i) => (i === activeIdx + 1 ? 1 : 0)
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
        const btn = deckEl.children[i]
        if (btn) btn.style.opacity = tAlpha
        drawInactiveTape(i, geoms[i], tAlpha, clock)
      }
      if (deckEl.children[activeIdx]) deckEl.children[activeIdx].style.opacity = 1

      // 3. Index & subtle hint inside active track
      const activeBtn = deckEl.children[activeIdx]
      const idxEl = activeBtn?.querySelector('.track-idx')
      if (idxEl) idxEl.style.opacity = ease(0.45, 1.15, seconds)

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

      // 8. Bottom note / toggled axes
      if (!axesOpen) {
        let noteOp = 1
        if (noteSwapActive && !motion.matches) {
          const active = drawNoteScramble(noteSwapElapsed, clock, NOTE_SWAP_CFG)
          if (!active) noteSwapActive = false
          noteOp = active ? 0 : 1
        } else if (!motion.matches && seconds < duration) {
          const active = drawNoteScramble(seconds, clock, NOTE_INTRO_CFG)
          noteOp = active ? 0 : 1
        }
        if (domCache.note !== noteOp) {
          noteEl.style.opacity = String(noteOp)
          noteEl.style.transform = 'none'
          domCache.note = noteOp
        }
      }
      /* axes & toggle-axes removed */
    }

    function setSwitchProgress(p) {
      cancelAnimationFrame(switchRaf)
      switchProg = clamp(p)
      const f = easeIO(switchProg)
      if (prevGeoms && targetGeoms) {
        currGeoms = targetGeoms.map((t, i) => ({
          top: lerp(prevGeoms[i].top, t.top, f),
          height: lerp(prevGeoms[i].height, t.height, f),
          bottom: lerp(prevGeoms[i].bottom, t.bottom, f),
        }))
        applyTrackGeoms(currGeoms)
      }
      currSpan = { x0: lerp(prevSpan.x0, targetSpan.x0, f), x1: lerp(prevSpan.x1, targetSpan.x1, f) }
      compose(max(time, duration))
    }

    function selectTrack(idx, animate = true) {
      if (idx < 0 || idx >= story.phrases.length) return
      const changed = idx !== activeIdx
      if (changed) {
        prevIdx = activeIdx
        prevGeoms = (currGeoms || targetGeoms).map((g) => ({ ...g }))
        prevSpan = { ...currSpan }
      }
      activeIdx = idx
      for (let i = 0; i < deckEl.children.length; i++) {
        const b = deckEl.children[i]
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
      if (changed && animate && !motion.matches && time >= duration) {
        spawnSwitchGust(targetGeoms[idx])
        switchProg = 0
        applyTrackGeoms(prevGeoms)
        switchStart = performance.now()
        const tick = (now) => {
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

    function setAxesOpen(_open) {
      axesOpen = false
      noteEl.hidden = false
      return
    }
    function _unusedSetAxesOpen(open) {
      const wasOpen = axesOpen
      cancelAnimationFrame(noteSwapRaf)
      noteSwapActive = false
      axesOpen = !!open && (story.styleAxes || []).length > 0
      noteEl.hidden = axesOpen
      axesEl.hidden = !axesOpen
      toggleBtn.setAttribute('aria-expanded', axesOpen ? 'true' : 'false')
      toggleLabel.textContent = axesOpen ? '返回短评' : '查看协作偏好'
      iconSliders.toggleAttribute('hidden', axesOpen)
      iconChevron.toggleAttribute('hidden', axesOpen)
      iconBack.toggleAttribute('hidden', !axesOpen)
      if (axesOpen) {
        axesEl.style.opacity = 1
        if (motion.matches || __win.__deterministic) {
          updateAxisKnobs(1)
        } else {
          const t0 = performance.now()
          const tick = (now) => {
            const p = ease(0, 1, clamp((now - t0) / 520))
            updateAxisKnobs(p)
            if (p < 1 && axesOpen) requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }
      } else if (wasOpen) {
        measureNoteGlyphs()
        if (!motion.matches && !__win.__deterministic && time >= duration) {
          noteSwapActive = true
          noteSwapElapsed = 0
          domCache.note = -1
          const t0 = performance.now(),
            baseClock = idleClock
          const tick = (now) => {
            if (!noteSwapActive) {
              idleClock = baseClock + noteSwapElapsed
              compose(time, idleClock)
              return
            }
            noteSwapElapsed = max(0, (now - t0) / 1000)
            compose(time, baseClock + noteSwapElapsed)
            if (noteSwapActive) noteSwapRaf = requestAnimationFrame(tick)
            else {
              idleClock = baseClock + noteSwapElapsed
              compose(time, idleClock)
            }
          }
          noteSwapRaf = requestAnimationFrame(tick)
        } else {
          domCache.note = -1
          compose(time, idleClock)
        }
      }
    }

    function startIdleLoop() {
      cancelAnimationFrame(idleRaf)
      if (motion.matches || __win.__deterministic) return
      let last = performance.now(),
        acc = 0
      const loop = (now) => {
        const dt = min(0.08, (now - last) / 1000)
        last = now
        acc += dt
        if (acc >= 0.05) {
          if (time >= duration && switchProg >= 1 && !__win.__deterministic) {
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
      cancelAnimationFrame(noteSwapRaf)
      noteSwapActive = false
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
      cancelAnimationFrame(noteSwapRaf)
      noteSwapActive = false
      switchProg = 1
      prevIdx = activeIdx
      domCache = {}
      for (const cm of charMetrics) cm.vis = -1
      setAxesOpen(false)
      if (motion.matches) {
        idleClock = 0
        return finish()
      }
      start = null
      compose(0, 0)
      const frame = (now) => {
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
      story = __ctrl.getStory('05') || selectedStory()
      activeIdx = 0
      prevIdx = 0
      axesOpen = false
      buildDeckDOM()
      buildNoteDOM()
      buildAxesDOM()
      setAxesOpen(false)
      layout()
      live.textContent = story.phrases[0].lines.join('')
    }

    replay.onclick = () => {
      selectTrack(activeIdx, false)
      buildFeatherAnchors()
      play()
    }
    /* toggleBtn removed */
    __win.addEventListener('hashchange', () => {
      if (!ready) return
      loadStory()
      play()
    })
    __win.addEventListener('keydown', (e) => {
      if (!ready) return
      if (e.key === 'Escape' && axesOpen) setAxesOpen(false)
    })
    __win.addEventListener('resize', () => {
      if (ready) {
        layout()
        compose(time)
      }
    })
    motion.addEventListener('change', () => {
      if (ready) {
        replay.hidden = motion.matches
        if (motion.matches) {
          cancelAnimationFrame(idleRaf)
          idleClock = 0
        } else startIdleLoop()
        finish()
      }
    })

    __win.stories = stories
    __win.compose = compose
    __win.finish = finish
    __win.selectTrack = selectTrack
    __win.setSwitchProgress = setSwitchProgress
    __win.setAxesOpen = setAxesOpen
    __win.duration = duration
    __win.birdPose = birdPose
    __win.BIRD_END = BIRD_END
    Object.defineProperties(__win, {
      ready: { get: () => ready },
      story: { get: () => story },
      activeIdx: { get: () => activeIdx },
      axesOpen: { get: () => axesOpen },
      time: { get: () => time },
      ratio: { get: () => ratio },
      hlSpan: { get: () => hlSpan },
      deckTop: { get: () => deckTop },
      deckH: { get: () => deckH },
      expH: { get: () => expH },
      cmpH: { get: () => cmpH },
    })

    Promise.all([
      document.fonts.load('600 26px "Glow Sans SC Extended"'),
      document.fonts.load('400 16px "Glow Sans SC Extended"'),
      document.fonts.load('400 15.5px "Glow Sans SC Extended"'),
      ...[500, 600].map((w) => document.fonts.load(w + ' 15px "Archivo Expanded"')),
    ]).then(() => {
      loadStory()
      ready = true
      replay.hidden = motion.matches
      play()
      startIdleLoop()
    })

    __ctrl.registerActions({
      redraw: () => {
        if (ready && typeof compose === 'function') compose(time)
      },
      getState: () => ({ ready, time, activeIdx, axesOpen }),
    })
  },
}
