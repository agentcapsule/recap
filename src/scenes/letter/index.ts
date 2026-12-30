// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const letterScene: CompiledSceneDef = {
  id: '09',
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
    const CAP_PATH =
      'M-240 -229 A230 209 0 0 0 -240 189 H-48 C157 189 157 12 58 12 H-78 A32 32 0 0 1 -78 -52 H74 C240 -52 240 -229 42 -229Z'
    const COPY = __ctrl.getStory('09') || {
      heading: '写给你的一封信',
      salut: '你，',
      paragraphs: ['这一年的对话，都已经安安静静收进这里了。'],
      emphasis: [],
      sign: '— Capsule',
      date: '2026.12.31',
      to: '你',
      year: '2026',
    }

    const tau = Math.PI * 2,
      { sin, cos, abs, floor, round, min, max, sqrt, pow, PI } = Math
    const clamp = (x, a = 0, b = 1) => max(a, min(b, x)),
      lerp = (a, b, t) => a + (b - a) * t
    function ease(a, b, t) {
      const f = clamp((t - a) / (b - a))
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

    const $ = (s) => document.querySelector(s)
    const paper = $('#paper').getContext('2d')
    const sky = $('#sky').getContext('2d')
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
    const actionsEl = $('#actions'),
      skipBtn = $('#skip-btn'),
      exportBtn = $('#export-btn')

    let height = 844,
      ratio = 1,
      comp = 0

    // Shared articulated ASCII bird
    const masks = [document.createElement('canvas').getContext('2d', { willReadFrequently: true })]
    let pen
    const letters = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%"
    const scramblePool = '~:/+=xo0fHLX#?sk'
    const atlas = __win.__SHARED_BIRD_ATLAS__,
      AW = 22,
      AH = 30

    function mark(index, band, x, y, w, h, a) {
      sky.globalAlpha = min(1, a)
      sky.drawImage(atlas, index * AW, band * AH, AW, AH, x - w * 0.5, y - h * 0.5, w, h)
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
      const base = [
        [-40, -3],
        [29, -9],
        [42, 20, 14, 69, -11, 81],
        [-47, 58, -58, 23, -40, -3],
      ]
      path(base, tone * 0.69)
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
      silhouette(
        'M-87 0 Q-62 -12 -28 -16 C-7 -21 14 -22 41 -19 C55 -23 70 -27 82 -13 L107 -9 L82 -4 Q79 5 64 9 C43 26 12 25 -14 18 Q-51 11 -87 0',
        1,
      )
      silhouette('M-61 -3 Q-20 -21 44 -16 Q3 -15 -23 -8 L-75 0Z', 0.74)
      silhouette('M-42 8 Q-16 8 16 6 C30 8 44 2 55 -2 L69 3 Q49 23 24 20 Q-13 19 -42 8Z', 0.42)
      silhouette('M-25 12 Q26 22 51 10 Q20 18 -25 12', 0.74)
      silhouette('M43 -17 Q65 -25 79 -14 L51 -13Z', 0.7)
      silhouette('M49 -3 L58 -9 L78 -5 Q67 10 47 9Z', 0.77)
      silhouette('M59 -11 A5.4 5.4 0 1 1 70 -11 A5.4 5.4 0 1 1 59 -11', 0.06)
      silhouette('M62 -11 A3 3 0 1 1 68 -11 A3 3 0 1 1 62 -11', 1)
    }
    function bird(cx, cy, scale, angle, t, alphaMul = 1, flipY = false) {
      const adjT = t + __ctrl.wingOffset
      if (!flipY && alphaMul > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, alphaMul, false)
      if (__ctrl.suppressBird && !flipY) return
      return __rawBird(cx, cy, scale, angle, adjT, alphaMul, flipY)
    }
    function __rawBird(cx, cy, scale, angle, t, alphaMul = 1, flipY = false) {
      pen = masks[0]
      const sample = pen.canvas
      const side = cos(angle),
        turn = sin(angle)
      const beat = 5.9 * t + 0.62 * sin(2.1 * t) + 0.18 * sin(4 * t)
      const flex = 0.055 + (0.59 - 0.28 * turn ** 2) * cos(beat)
      const tipFlex = 0.075 + (0.72 - 0.28 * turn ** 2) * cos(beat - 0.64)
      const bank = 0.61 * side + 0.27 * turn + 0.07 * cos(beat - 0.5)
      const sz = 0.94 + 2.1 * scale,
        sy = sz * 1.16
      const gw = Math.ceil((196 * scale) / sz),
        size = gw * 2
      if (sample.width !== size) {
        sample.width = sample.height = size
      } else {
        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.clearRect(0, 0, size, size)
      }
      pen.setTransform(scale / sz, 0, 0, scale / sy, gw, gw)
      pen.rotate(angle)
      pen.scale(1 - 0.36 * turn ** 2, 1)
      wing(-1, flex, tipFlex, bank)
      body(6 * sin(beat - 0.5), 7 * cos(t * 1.4))
      wing(1, flex, tipFlex, bank)
      const pixels = pen.getImageData(0, 0, size, size).data
      const dir = flipY ? -1 : 1
      for (let j = -gw; j < gw; j++) {
        const y = cy + dir * (j + 0.5) * sy * (flipY ? 0.56 : 1)
        if (y < 0 || y > height) continue
        for (let i = -gw; i < gw; i++) {
          const offset = ((j + gw) * size + i + gw) * 4
          const a = pixels[offset + 3] / 255,
            shade = pixels[offset] / 255
          if (a < 0.055 || shade < 0.1) continue
          const x = cx + (i + 0.5) * sz
          if (x < -sz || x > 390 + sz) continue
          const seed = hash(i * 431 + j * 18911),
            inkVal = shade * (0.82 + 0.18 * seed) + 0.09 * cos(0.31 * i + 0.08 * j - 2 * t)
          const key = min(letters.length - 1, max(0, floor((inkVal * 0.73 + 0.32 * seed) * letters.length)))
          const band = inkVal > 0.73 ? 2 : inkVal < 0.45 ? 1 : 0
          mark(
            key,
            band,
            x,
            y,
            sz * 1.25,
            sy * 1.34 * (flipY ? 0.7 : 1),
            a * min(1, 0.1 + inkVal * 1.32) * alphaMul,
          )
        }
      }
      sky.globalAlpha = 1
    }

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const params = new URLSearchParams(__win.location.search)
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
    let cacheKeys = {}
    let paraBlocks = []
    let paraEls = []

    const idxOf = (ch) => letters.indexOf(ch)
    function markChar(ch, band, x, y, w, h, a) {
      const i = idxOf(ch)
      if (i < 0 || a <= 0.01) return
      mark(i, band, x, y, w, h, a)
    }
    function escapeHtml(s) {
      return String(s ?? '').replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
      )
    }
    function nlToBr(s) {
      return escapeHtml(s).replace(/\n/g, '<br>')
    }

    function parseBlocks(paragraphs, emphasisList) {
      const list = Array.isArray(paragraphs) && paragraphs.length ? paragraphs : ['']
      const marks = new Map()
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

    function renderBlockHtml(b, settled = true) {
      if (b.kind === 'rule') return '· · ·'
      if (b.kind !== 'body' || !b.emphasis || !b.text.includes(b.emphasis)) {
        return nlToBr(b.text)
      }
      const idx = b.text.indexOf(b.emphasis)
      const pre = b.text.slice(0, idx)
      const post = b.text.slice(idx + b.emphasis.length)
      return `${nlToBr(pre)}<span class="blue-mark${settled ? ' is-lit' : ''}">${escapeHtml(b.emphasis)}</span>${nlToBr(post)}`
    }

    function renderScrambleString(target, progress, tickSeed) {
      const chars = [...target]
      const punct = /[，。！？、：「」『』《》·—\s]/
      const n = max(1, chars.length)
      let html = ''
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i]
        if (ch === '\n') {
          html += '<br>'
          continue
        }
        const th = (i / n) * 0.58
        if (progress < th) {
          html += `<span style="opacity:0">${escapeHtml(ch)}</span>`
        } else if (progress >= th + 0.38 || punct.test(ch)) {
          html += escapeHtml(ch)
        } else {
          const g = scramblePool[floor(hash(i * 53 + tickSeed * 19) * scramblePool.length)]
          html += `<span class="sc-glyph">${escapeHtml(g)}</span>`
        }
      }
      return html
    }

    function renderSegmentedScramble(b, progress, tickSeed) {
      if (!b.emphasis || !b.text.includes(b.emphasis)) return renderScrambleString(b.text, progress, tickSeed)
      const idx = b.text.indexOf(b.emphasis)
      const parts = [
        { text: b.text.slice(0, idx), cls: '' },
        { text: b.emphasis, cls: 'blue-mark' },
        { text: b.text.slice(idx + b.emphasis.length), cls: '' },
      ]
      const total = parts.reduce((acc, p) => acc + [...p.text].length, 0)
      const punct = /[，。！？、：「」『』《》·—\s]/
      let offset = 0,
        out = ''
      for (const part of parts) {
        const chars = [...part.text]
        let inner = ''
        for (let i = 0; i < chars.length; i++) {
          const gi = offset + i,
            ch = chars[i]
          if (ch === '\n') {
            inner += '<br>'
            continue
          }
          const th = (gi / max(1, total)) * 0.58
          if (progress < th) inner += `<span style="opacity:0">${escapeHtml(ch)}</span>`
          else if (progress >= th + 0.38 || punct.test(ch)) inner += escapeHtml(ch)
          else {
            const g = scramblePool[floor(hash(gi * 53 + tickSeed * 19) * scramblePool.length)]
            inner += `<span class="sc-glyph">${escapeHtml(g)}</span>`
          }
        }
        offset += chars.length
        if (part.cls) {
          const lit = progress >= 0.92 ? ' is-lit' : ''
          out += `<span class="${part.cls}${lit}">${inner}</span>`
        } else out += inner
      }
      return out
    }

    function setHtml(key, el, html) {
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

      const hasPs = Boolean(COPY.ps && COPY.ps.trim())
      dividerSlot.hidden = !hasPs
      pPs.hidden = !hasPs
      if (hasPs) {
        pPs.innerHTML = `<span class="ps-label">P.S.</span>${nlToBr(COPY.ps)}`
      } else {
        pPs.innerHTML = ''
      }

      cacheKeys = {}
      $('#reading').textContent = [
        COPY.heading,
        COPY.salut,
        ...paraBlocks.filter((b) => b.kind !== 'rule').map((b) => b.text.replace(/\n/g, '')),
        COPY.sign,
        hasPs ? `P.S. ${COPY.ps}` : '',
      ]
        .filter(Boolean)
        .join(' ')
    }

    function layout() {
      const w = __win.innerWidth,
        h = __win.innerHeight
      ratio = min(w / 390, h / (w / h > 2 / 3 ? 844 : 670))
      height = min(925, h / ratio)
      comp = clamp((844 - height) / 174)
      const isCompact = height < 760

      $('main').style.cssText =
        'width:' +
        390 * ratio +
        'px;height:' +
        height * ratio +
        'px;margin-top:' +
        max(0, (h - height * ratio) / 2) +
        'px'
      sheet.style.cssText = 'height:' + height + 'px;transform:scale(' + ratio + ')'
      sheet.classList.toggle('is-compact', isCompact)

      for (const ctx of [paper, sky]) {
        const d = max(2, min(2.5, devicePixelRatio * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }

      const headY = 48 - 16 * comp
      const headSize = 28 - 2.5 * comp
      headingEl.style.top = headY + 'px'
      headingEl.style.fontSize = headSize + 'px'
      replayBtn.style.top = headY - 6 + 'px'

      const btnTop = height - (isCompact ? 50 : 62)
      actionsEl.style.top = btnTop + 'px'

      const headBottom = headY + headSize * 1.24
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

      // Unified dotted warm paper canvas
      paper.clearRect(0, 0, 390, height)
      paper.fillStyle = '#fafaf6'
      paper.fillRect(0, 0, 390, height)
      paper.fillStyle = '#414854'
      paper.globalAlpha = 0.042
      paper.beginPath()
      for (let y = 10; y < height; y += 12.5) {
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
      }
      paper.fill()
      paper.globalAlpha = 1

      measureSlots()
    }

    function drawDivider(clock, alpha = 1) {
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

    function drawPerchedBird(t, alpha = 1) {
      if (alpha <= 0.01) return
      const cx = perchRect.x + perchRect.w * 0.52
      const cy = perchRect.y + perchRect.h * 0.48 + sin(t * 2.1) * 0.9
      if (cy < bodyClipRect.y - 16 || cy > bodyClipRect.y + bodyClipRect.h + 16) return
      sky.save()
      sky.beginPath()
      sky.rect(bodyClipRect.x, bodyClipRect.y, bodyClipRect.w, bodyClipRect.h)
      sky.clip()
      bird(cx, cy, 0.095, sin(t * 1.5) * 0.08, t, alpha, false)
      sky.restore()
    }

    function birdPosOnCurve(u) {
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

    function updateHeaderWave(t, isReduced) {
      const tick = isReduced ? 0 : floor(t * 3.2)
      if (tick !== lastWaveTick) {
        lastWaveTick = tick
        let w = ''
        for (let i = 0; i < 8; i++) w += waveChars[abs(floor(hash(i * 13 + tick * 5) * waveChars.length))]
        headerWaveEl.textContent = w
      }
      cursorSq.style.opacity = isReduced ? '.85' : sin(t * 4.6) > -0.15 ? '0.88' : '0.16'
    }

    function updateTimelineDom(sec, clock, isReduced) {
      const settled = isReduced || sec >= DURATION
      const tickSeed = floor(clock * 13)
      const hasPs = Boolean(COPY.ps && COPY.ps.trim())

      if (settled) {
        setHtml('salut', pSalut, escapeHtml(COPY.salut))
        paraBlocks.forEach((b, i) => {
          const el = paraEls[i]
          if (!el) return
          el.style.opacity = '1'
          setHtml('p' + i, el, renderBlockHtml(b, true))
        })
        setHtml('sign', signText, escapeHtml(COPY.sign))
        if (hasPs) setHtml('ps', pPs, `<span class="ps-label">P.S.</span>${nlToBr(COPY.ps)}`)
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
        pSal <= 0
          ? ''
          : pSal >= 1
            ? escapeHtml(COPY.salut)
            : renderScrambleString(COPY.salut, pSal, tickSeed + 1),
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
                  : renderSegmentedScramble(b, p, tickSeed + 11 + i * 7),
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
        pSig <= 0
          ? ''
          : pSig >= 1
            ? escapeHtml(COPY.sign)
            : renderScrambleString(COPY.sign, pSig, tickSeed + 37),
      )
      if (hasPs) {
        const pP = ease(2.6, 3.1, sec)
        setHtml(
          'ps',
          pPs,
          pP <= 0
            ? ''
            : pP >= 1
              ? `<span class="ps-label">P.S.</span>${nlToBr(COPY.ps)}`
              : `<span class="ps-label" style="opacity:${min(0.82, pP * 2).toFixed(2)}">P.S.</span>${renderScrambleString(COPY.ps, pP, tickSeed + 41)}`,
        )
      }
    }

    function compose(sec, dt = 0) {
      introTime = sec
      const isReduced = motion.matches || forceStatic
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
        bird(pos.x, pos.y, sc, pos.ang, clock, ease(0, 0.16, sec), false)
      } else {
        drawPerchedBird(isReduced ? 0.4 : clock, 1)
      }
      sky.globalAlpha = 1
    }

    function tickLoop() {
      cancelAnimationFrame(raf)
      lastNow = performance.now()
      function frame(now) {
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
      if (motion.matches || forceStatic) {
        cancelAnimationFrame(raf)
        compose(DURATION, 0)
        return
      }
      compose(0, 0)
      tickLoop()
    }

    function drawCapsulePath(ctx, cx, cy, scale, color, lw) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(scale, scale)
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      const p = new Path2D(CAP_PATH)
      ctx.stroke(p)
      ctx.save()
      ctx.translate(152, -50)
      ctx.rotate(PI)
      ctx.stroke(p)
      ctx.restore()
      ctx.restore()
    }

    // Wrap styled segments cleanly for arbitrary-length 1080px letter PNG export
    function layoutStyledLines(ctx, text, emphasis, maxW) {
      const noLineStart = /[，。！？、》」』）】.,;:!?]/
      const emIdx = emphasis && text.includes(emphasis) ? text.indexOf(emphasis) : -1
      const emEnd = emIdx >= 0 ? emIdx + emphasis.length : -1
      const lines = []
      let cur = []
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
      const W = 1080
      const cx = 84,
        cy = 110,
        cw = 912
      const tx = cx + 74,
        tw = cw - 130
      const lhBody = 66,
        lhQuote = 58,
        lhPs = 52
      const hasPs = Boolean(COPY.ps && COPY.ps.trim())

      // Pass 1: measure total card height dynamically
      const probe = document.createElement('canvas').getContext('2d')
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
      let psLines = []
      if (hasPs) {
        probe.font = '400 28px "Glow Sans SC Extended",sans-serif'
        psLines = layoutStyledLines(probe, COPY.ps, '', tw - 86)
        contentH += 54 + psLines.length * lhPs + 30
      }
      contentH += 44 // bottom padding

      const ch = max(1120, contentH)
      const H = min(12000, max(1440, cy + ch + 150))

      const c = document.createElement('canvas')
      c.width = W
      c.height = H
      const ctx = c.getContext('2d')

      // Outer dotted paper
      ctx.fillStyle = '#fafaf6'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = 'rgba(65,72,84,.05)'
      for (let y = 22; y < H; y += 30) {
        for (let x = 22; x < W; x += 30) {
          ctx.beginPath()
          ctx.arc(x, y, 1.9, 0, tau)
          ctx.fill()
        }
      }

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
      drawCapsulePath(ctx, 114, footY, 0.042, '#181a20', 55)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.fillText(`${yr} AGENT CAPSULE`, 156, footY)
      ctx.textAlign = 'right'
      ctx.fillText('ANNUAL LETTER', W - 84, footY)
      return c
    }

    function exportLetterPng() {
      const yr = COPY.year || '2026'
      const c = buildExportCanvas()
      const a = document.createElement('a')
      a.download = `agent-capsule-${yr}-letter.png`
      a.href = c.toDataURL('image/png')
      document.body.appendChild(a)
      a.click()
      a.remove()
      $('#live').textContent = `已保存 ${c.width}×${c.height} 信件长图`
    }

    __win.__qaApi = {
      setTime(sec) {
        cancelAnimationFrame(raf)
        compose(sec, 0)
      },
      getState() {
        return {
          introTime,
          duration: DURATION,
          ready,
          settled: introTime >= DURATION || motion.matches || forceStatic,
          paragraphCount: paraBlocks.length,
          scrollHeight: noteBody.scrollHeight,
          clientHeight: noteBody.clientHeight,
          scrollTop: noteBody.scrollTop,
        }
      },
      getExportSize() {
        const c = buildExportCanvas()
        return { w: c.width, h: c.height, dataUrlLen: c.toDataURL('image/png').length }
      },
    }

    noteBody.addEventListener(
      'scroll',
      () => {
        measureSlots()
        if (ready) compose(introTime, 0)
      },
      { passive: true },
    )
    replayBtn.addEventListener('click', play)
    skipBtn.addEventListener('click', skipToEnd)
    exportBtn.addEventListener('click', exportLetterPng)
    __win.addEventListener('keydown', (e) => {
      if (e.key === 'r' || e.key === 'R') play()
      else if (
        (e.key === 'Escape' || e.key === ' ') &&
        introTime < DURATION &&
        !motion.matches &&
        !forceStatic
      ) {
        if (e.target.tagName !== 'BUTTON') skipToEnd()
      }
    })
    __win.addEventListener('resize', () => {
      if (ready) {
        layout()
        compose(introTime, 0)
      }
    })
    motion.addEventListener('change', () => {
      if (ready) {
        replayBtn.hidden = motion.matches || forceStatic
        compose(DURATION, 0)
      }
    })

    Promise.all([
      ...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"')),
      ...[500, 600].map((w) => document.fonts.load(w + ' 12px "Archivo Expanded"')),
    ]).then(() => {
      seedDom()
      layout()
      ready = true
      replayBtn.hidden = motion.matches || forceStatic
      play()
    })

    __ctrl.registerActions({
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
    })
  },
}
