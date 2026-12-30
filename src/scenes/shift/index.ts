// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const shiftScene: CompiledSceneDef = {
  id: '07',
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
    // Each sample is an independent recap. Open #azhou for the second example.
    const headingLines = ['年初的你，', '和现在不一样了']
    const stories = {
      xiaoman: {
        before: {
          period: '春天',
          code: '03—04',
          lines: ['常常讲着讲着，', '就停下来问我：', '「会不会是我想多了？」'],
          echo: '会不会是我想多了',
        },
        after: {
          period: '秋天',
          code: '10—11',
          lines: ['哪怕我说两段声音差不多，', '你也能很自然地接一句：', '「可我听着不一样。」'],
          highlight: '可我听着不一样',
          echo: '可我听着不一样',
        },
        headline: ['你越来越愿意，', '相信自己的感受了。'],
        reflection: ['我很喜欢那个「可」字。', '好像你终于肯给自己的耳朵也留一票了。'],
      },
      azhou: {
        before: {
          period: '一季度',
          code: 'Q1',
          lines: ['每次开新坑，都要先让我', '画完三套架构图，怕漏掉', '任何一个未来的扩展点。'],
          echo: '先画完三套架构图',
        },
        after: {
          period: '四季度',
          code: 'Q4',
          lines: ['你会直接说：', '「先留个最笨的接口，', '等真有人用再说。」'],
          highlight: '先留个最笨的接口',
          echo: '先留个最笨的接口',
        },
        headline: ['你从「怎么把一切做对」，', '变成了「先让它在场上跑起来」。'],
        reflection: ['你没有变草率，只是终于不把', '力气花在还没发生的问题上了。'],
      },
    }

    const tau = Math.PI * 2,
      { sin, cos, abs, floor, round, min, max, sqrt, exp, pow, PI } = Math
    const clamp = (x, a = 0, b = 1) => max(a, min(b, x)),
      lerp = (a, b, t) => a + (b - a) * t
    function ease(a, b, t) {
      const f = clamp((t - a) / (b - a))
      return f * f * (3 - 2 * f)
    }
    function hash(i) {
      i = Math.imul(i ^ (i >>> 16), 0x7feb352d)
      i = Math.imul(i ^ (i >>> 15), 0x846ca68b)
      return ((i ^ (i >>> 16)) >>> 0) / 4294967296
    }

    const $ = (s) => document.querySelector(s),
      sky = $('#sky').getContext('2d')
    let height = 844
    // Authentic 04 bird atlas & articulated ASCII rasteriser
    const masks = Array.from({ length: 1 }, () =>
      document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
    )
    let pen
    const letters = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%"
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

    const ink = '#181a20',
      muted = '#414854',
      blue = '#244fff'
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const params = new URLSearchParams(__win.location.search)
    const forceStatic = params.get('static') === '1'
    const forcePop = params.get('pop') === '1'
    const forceDecrypt = params.has('decrypt') ? clamp(parseFloat(params.get('decrypt')) || 0, 0, 1) : -1
    const forceBird = params.has('bird') ? clamp(parseFloat(params.get('bird')) || 0, 0, 1) : -1
    const recordMode = params.get('record') === '1'
    const selectedStory = () => (__win.location.hash === '#azhou' ? stories.azhou : stories.xiaoman)
    let story = __ctrl.getStory('07') || selectedStory()

    const paper = $('#paper').getContext('2d')
    const skip = $('#skip'),
      swapBtn = null,
      replay = $('#replay'),
      bubbleHit = $('#bubble-hit')
    const duration = 4.8

    let ratio = 1,
      c = 0,
      headY = 44,
      surfaceY = 134,
      waterY = 293,
      waterBottom = 551,
      bubbleX = 195,
      bubbleY = 453,
      bubbleR = 62
    let headlineY = 598,
      reflY = 670,
      btnTop = 770,
      quoteTop = 161
    let ready = false,
      start = 0,
      lastNow = 0,
      raf = 0,
      time = 0
    let active = 'later' // 'later' | 'early'
    let swapAnim = { active: false, t: 0, dur: 1.05, from: 'later', to: 'later', popped: true }
    let introBirdSplash = false
    let waveBoost = 0,
      ambientTimer = 0,
      trailTimer = 0
    let bubbles = [],
      splashes = [],
      popSparks = []
    const idxOf = (ch) => letters.indexOf(ch)
    const bubbleGlyphs = ['.', ':', '`', '+', '*', '0', 'o'].map(idxOf).filter((i) => i >= 0)
    const litGlyphs = ['0', 'o', '+', '=', '*', 'x'].map(idxOf).filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/'].map(idxOf).filter((i) => i >= 0)
    const sparkGlyphs = ['o', '*', '+', '~', ':', '.', '^', '0'].map(idxOf).filter((i) => i >= 0)
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map(idxOf)
      .filter((i) => i >= 0)
    const row0Glyphs = ['.', "'", '`', '-', '~'].map(idxOf).filter((i) => i >= 0)
    const row1Glyphs = ['~', '=', '-', ':', '~', '='].map(idxOf).filter((i) => i >= 0)
    const row2Glyphs = ['-', '~', '=', ':', '.'].map(idxOf).filter((i) => i >= 0)
    const row3Glyphs = [':', '.', '~', "'"].map(idxOf).filter((i) => i >= 0)

    const textFont = (size, bold) =>
      (bold ? '600 ' : '400 ') +
      (size * 0.91).toFixed(1) +
      'px "Glow Sans SC Extended","PingFang SC",sans-serif'
    function label(
      lines,
      y,
      size = 28,
      step = size * 1.24,
      bold = true,
      highlight = '',
      x = bold ? 28 : 29,
      track = bold ? 0.025 : 0.045,
    ) {
      const glyphs = []
      let width = 0
      for (const [row, line] of lines.entries()) {
        let u = x
        const from = highlight ? line.indexOf(highlight) : -1
        sky.font = textFont(size, bold)
        for (const [k, g] of [...line].entries()) {
          const gw = sky.measureText(g).width
          glyphs.push({
            g,
            row,
            w: gw,
            x: u,
            y: y + row * step + step * 0.5,
            lit: from >= 0 && k >= from && k < from + highlight.length,
          })
          u += gw + size * track
        }
        width = max(width, u - x)
      }
      return { glyphs, size, bold, x, y, width, step, height: lines.length * step, rowCount: lines.length }
    }
    function print(ctx, obj, opacity = 1, color = ink, offsetX = 0, offsetY = 0, litColor = blue) {
      if (opacity <= 0.001) return
      ctx.globalAlpha = min(1, opacity)
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      for (const g of obj.glyphs) {
        ctx.fillStyle = g.lit ? litColor : color
        ctx.fillText(g.g, g.x + offsetX, g.y + offsetY)
      }
      ctx.globalAlpha = 1
    }
    function printBuoyant(ctx, obj, u, fromY, live, color = ink, litColor = blue) {
      // Each line floats straight upward out of the waterline burst AND crystallizes from ASCII into Glow Sans SC Extended
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      const tickBase = floor(live * 10.5)
      for (let i = 0; i < obj.glyphs.length; i++) {
        const g = obj.glyphs[i]
        const delay = g.row * 0.07
        const p = clamp((u - delay) / 0.78)
        if (p <= 0.001) continue
        const e = 1 - pow(1 - p, 3)
        const dy = (fromY - g.y) * (1 - e)
        const cy = g.y + dy
        const cx = g.x + g.w * 0.5
        const isPunct = /[，。、「」『』？！,.\s·—]/.test(g.g)
        if (p < 0.68) {
          const sA = (1 - ease(0.28, 0.68, p)) * (isPunct ? 0.36 : 0.82)
          const h1 = hash(i * 83 + tickBase * 29)
          const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
          const jx = (hash(i * 41 + tickBase * 19) - 0.5) * (isPunct ? 1.4 : 2.8)
          mark(gIdx, 2, cx + jx, cy, obj.size * 0.64, obj.size * 0.78, sA)
        }
        const cA = ease(0.2, 0.8, p)
        if (cA > 0.01) {
          ctx.globalAlpha = cA
          ctx.fillStyle = p < 0.58 ? blue : g.lit ? litColor : color
          ctx.fillText(g.g, g.x, cy)
        }
      }
      ctx.globalAlpha = 1
    }
    function printScrambleReveal(ctx, obj, tEff, live, cfg) {
      // Generalised living electric-blue ASCII scramble -> crisp Glow Sans SC Extended crystallization
      const baseColor = cfg.baseColor || ink
      const litColor = cfg.litColor || blue
      if (forceBird >= 0) return
      if ((motion.matches || forceStatic) && forceDecrypt < 0) {
        print(ctx, obj, 1, baseColor, 0, 0, litColor)
        return
      }
      if (tEff >= cfg.start + cfg.span + cfg.charDur + 0.12) {
        print(ctx, obj, 1, baseColor, 0, 0, litColor)
        return
      }
      const bedA = ease(cfg.bedStart, cfg.bedEnd, tEff)
      if (bedA <= 0.01) return
      const n = max(1, obj.glyphs.length - 1)
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      const tickBase = floor(live * 10.5)
      for (let i = 0; i < obj.glyphs.length; i++) {
        const g = obj.glyphs[i]
        const isPunct = /[，。、「」『』？！,.\s·—]/.test(g.g)
        const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * 0.1
        const p = clamp((tEff - startT) / cfg.charDur)
        const cx = g.x + g.w * 0.5
        if (p < 0.92) {
          const sA = bedA * (1 - ease(0.35, 0.92, p)) * (isPunct ? 0.38 : 0.85)
          const h1 = hash(i * 89 + tickBase * 31)
          const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
          const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (isPunct ? 1.6 : 3.0)
          const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (isPunct ? 1.5 : 2.8)
          mark(gIdx, 2, cx + jx, g.y + jy, obj.size * 0.64, obj.size * 0.78, sA)
          if (!isPunct && p < 0.55) {
            const h2 = hash(i * 131 + tickBase * 47)
            const gIdx2 = softGlyphs[floor(h2 * softGlyphs.length)] || 0
            mark(gIdx2, 0, cx - jx * 1.3, g.y - jy * 1.1, obj.size * 0.48, obj.size * 0.58, sA * 0.52)
          }
        }
        const cA = ease(0.28, 0.95, p)
        if (cA > 0.01) {
          ctx.globalAlpha = cA
          ctx.fillStyle = p < 0.7 ? blue : g.lit ? litColor : baseColor
          ctx.fillText(g.g, g.x, g.y)
        }
      }
      ctx.globalAlpha = 1
    }

    // Offscreen rasteriser for inverted scanline reflection right beneath waterY
    const reflCanvas = document.createElement('canvas')
    reflCanvas.width = 340
    reflCanvas.height = 72
    const reflCtx = reflCanvas.getContext('2d')
    let lastReflKey = ''
    function drawScanlineReflection(text, live, color, alpha) {
      if (alpha <= 0.01) return
      const key = text + '|' + color
      if (key !== lastReflKey) {
        lastReflKey = key
        reflCtx.clearRect(0, 0, 340, 72)
        reflCtx.fillStyle = color
        reflCtx.textAlign = 'center'
        reflCtx.textBaseline = 'middle'
        reflCtx.font = '600 20px "Glow Sans SC Extended","PingFang SC",sans-serif'
        reflCtx.fillText(text, 170, 36)
      }
      // Inverted scanline reflection text beneath 4-row waterline
      const reflStart = waterY + 26
      const maxH = min(52, max(22, bubbleY - bubbleR - reflStart - 14))
      const sliceH = 2
      for (let sy = 0; sy < maxH; sy += sliceH) {
        const disp = sin(sy * 0.28 - live * 3.8) * (2.0 + waveBoost * 6.2) * (0.28 + sy / 44)
        const fade = 1 - sy / maxH
        sky.globalAlpha = alpha * fade * (0.55 + 0.45 * fade)
        sky.drawImage(
          reflCanvas,
          0,
          50 - sy,
          340,
          sliceH,
          25 + disp,
          reflStart + sy * 0.74,
          340,
          sliceH * 0.74,
        )
      }
      sky.globalAlpha = 1
    }

    let heading, earlyTag, laterTag, earlyQuote, laterQuote, headlineObj, reflObj
    let earlyTagB, laterTagB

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
        const d = max(2, min(4, devicePixelRatio * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }

      headY = 44 - 14 * c
      const headSize = 28 - 2 * c,
        headStep = 34 - 4 * c
      surfaceY = headY + headStep * 2 + 22 - 8 * c
      const fitLineSize = (lines, baseSize, bold, maxW) => {
        let sz = baseSize
        const track = bold ? 0.025 : 0.045
        while (sz > 13.5) {
          sky.font = textFont(sz, bold)
          const wMax = max(0, ...lines.map((l) => sky.measureText(l).width + [...l].length * sz * track))
          if (wMax <= maxW) break
          sz -= 0.5
        }
        return sz
      }
      const bSize = fitLineSize([...story.before.lines, ...story.after.lines], 18 - 1.5 * c, false, 332)
      const bStep = 30 - 5 * c
      const tagSize = 14 - 1 * c,
        tagStep = 21 - 2 * c
      quoteTop = surfaceY + tagStep + 6 - 2 * c

      waterY = quoteTop + bStep * 3 + 64 - 16 * c
      bubbleR = 60 - 9 * c
      bubbleX = 195
      bubbleY = waterY + 148 - 32 * c
      waterBottom = bubbleY + bubbleR + 34 - 8 * c

      const hSize = 21.5 - 2.5 * c,
        hStep = 30 - 4.5 * c
      const rSize = fitLineSize(story.reflection, 16.5 - 1.3 * c, false, 332),
        rStep = 28.5 - 4.8 * c
      // Check headline width against right safe margin (390-28=362)
      const hMaxW = 334
      let actualHSize = hSize
      while (actualHSize > 17.5) {
        sky.font = textFont(actualHSize, true)
        const wMax = max(
          ...story.headline.map((l) => sky.measureText(l).width + [...l].length * actualHSize * 0.025),
        )
        if (wMax <= hMaxW) break
        actualHSize -= 0.5
      }
      btnTop = height - 74 + 10 * c
      headlineY = max(waterBottom + 24 - 6 * c, height - 244 + 38 * c)
      reflY = headlineY + hStep * story.headline.length + 12 - 4 * c

      // Guarantee reflection never crowds bottom action button on short viewports
      const maxBottom = btnTop - 12
      const estBottom = reflY + rStep * story.reflection.length
      if (estBottom > maxBottom) {
        const shift = estBottom - maxBottom
        headlineY -= shift
        reflY -= shift
      }

      replay.style.top = headY - 6 + 'px'
      skip.style.top = btnTop + 'px'
      const hitSize = (bubbleR + 12) * 2
      bubbleHit.style.cssText =
        'left:' +
        (bubbleX - hitSize / 2) +
        'px;top:' +
        (bubbleY - hitSize / 2) +
        'px;width:' +
        hitSize +
        'px;height:' +
        hitSize +
        'px;'

      // Static paper dot-grid: dry gray above waterline, blue dots deepening below waterline (softened behind bottom prose)
      paper.clearRect(0, 0, 390, height)
      for (let y = 10; y < height; y += 12.5) {
        if (y >= waterY) {
          const d = clamp((y - waterY) / max(1, height - waterY))
          const behindProse = y >= headlineY - 12 && y <= reflY + 64
          paper.globalAlpha = behindProse ? 0.07 : lerp(0.12, 0.19, d)
          paper.fillStyle = blue
        } else {
          paper.globalAlpha = 0.048
          paper.fillStyle = '#414854'
        }
        paper.beginPath()
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
        paper.fill()
      }

      heading = label(headingLines, headY, headSize, headStep, true, '', 28, 0.025)
      earlyTag = label(
        [story.before.period + ' · ' + story.before.code],
        surfaceY,
        tagSize,
        tagStep,
        false,
        '',
        29,
        0.05,
      )
      laterTag = label(
        [story.after.period + ' · ' + story.after.code],
        surfaceY,
        tagSize,
        tagStep,
        false,
        '',
        29,
        0.05,
      )
      earlyQuote = label(story.before.lines, quoteTop, bSize, bStep, false, '', 29, 0.045)
      laterQuote = label(
        story.after.lines,
        quoteTop,
        bSize,
        bStep,
        false,
        story.after.highlight || '',
        29,
        0.045,
      )
      headlineObj = label(story.headline, headlineY, actualHSize, hStep, true, '', 28, 0.025)
      reflObj = label(story.reflection, reflY, rSize, rStep, false, '', 29, 0.045)

      // Excerpt labels for inside compact bubble
      earlyTagB = label([story.before.period], 0, 17 - 1.5 * c, 24, true, '', 0, 0.04)
      laterTagB = label([story.after.period], 0, 17 - 1.5 * c, 24, true, '', 0, 0.04)
      lastReflKey = ''

      __win.__layoutMetrics = {
        viewport: [w, h],
        ratio,
        height,
        c,
        heading: {
          left: heading.x,
          top: heading.y,
          right: heading.x + heading.width,
          bottom: heading.y + heading.height,
        },
        replay: { left: 390 - 16 - 46, top: headY - 6, right: 390 - 16, bottom: headY - 6 + 46 },
        surfaceText: {
          left: 29,
          top: surfaceY,
          right: 29 + max(earlyQuote.width, laterQuote.width),
          bottom: quoteTop + bStep * 3,
        },
        waterY,
        bubble: { cx: bubbleX, cy: bubbleY, r: bubbleR, top: bubbleY - bubbleR, bottom: bubbleY + bubbleR },
        headline: {
          left: headlineObj.x,
          top: headlineObj.y,
          right: headlineObj.x + headlineObj.width,
          bottom: headlineObj.y + headlineObj.height,
        },
        reflection: {
          left: reflObj.x,
          top: reflObj.y,
          right: reflObj.x + reflObj.width,
          bottom: reflObj.y + reflObj.height,
        },
        bottomBtn: { left: 20, top: btnTop, right: 140, bottom: btnTop + 48 },
      }
    }

    function splashAt(x, live, power) {
      let total = 0
      for (const sp of splashes) {
        const dist = abs(x - sp.x)
        const ringDist = abs(dist - sp.age * 165)
        total -= exp(-(ringDist * ringDist) / 540) * (1 - sp.age) * sp.power * power * sin(ringDist * 0.15)
      }
      return total
    }

    function drawWaterline(live) {
      // Full-height underwater blue gradient: 上浅下微深 (sunlit surface -> calm deeper blue at bottom)
      const grad = sky.createLinearGradient(0, waterY, 0, height)
      grad.addColorStop(0, 'rgba(36,79,255,.085)')
      grad.addColorStop(0.35, 'rgba(36,79,255,.135)')
      grad.addColorStop(0.72, 'rgba(36,79,255,.175)')
      grad.addColorStop(1, 'rgba(36,79,255,.215)')
      sky.fillStyle = grad
      sky.fillRect(0, waterY, 390, max(0, height - waterY))

      // 4 dense staggered surface wave rows
      const rows = [
        {
          dy: -5,
          cols: 28,
          glyphs: row0Glyphs,
          band: 0,
          sp: 0.3,
          amp: 1.3,
          spd: 2.0,
          phase: 0.4,
          w: 9.6,
          h: 12.5,
          aBase: 0.3,
          aVar: 0.26,
          rate: 4.2,
        },
        {
          dy: 4,
          cols: 48,
          glyphs: row1Glyphs,
          band: 2,
          sp: 1.0,
          amp: 2.2,
          spd: 2.8,
          phase: 0.0,
          w: 12.4,
          h: 15.5,
          aBase: 0.72,
          aVar: 0.26,
          rate: 6.4,
        },
        {
          dy: 15,
          cols: 44,
          glyphs: row2Glyphs,
          band: 0,
          sp: 0.78,
          amp: 1.8,
          spd: 2.2,
          phase: 1.8,
          w: 11.0,
          h: 14.0,
          aBase: 0.48,
          aVar: 0.3,
          rate: 5.2,
        },
        {
          dy: 27,
          cols: 34,
          glyphs: row3Glyphs,
          band: 0,
          sp: 0.48,
          amp: 1.2,
          spd: 1.6,
          phase: 3.1,
          w: 9.6,
          h: 12.0,
          aBase: 0.28,
          aVar: 0.22,
          rate: 3.8,
        },
      ]

      for (let r = 0; r < rows.length; r++) {
        const row = rows[r]
        const tick = floor(live * row.rate)
        for (let i = 0; i < row.cols; i++) {
          const x = lerp(14, 376, i / (row.cols - 1))
          const wave =
            (r % 2 === 0 ? sin : cos)(i * 0.38 - live * row.spd + row.phase) *
            (row.amp + waveBoost * 3.6 * row.sp)
          const bump = wave + splashAt(x, live, row.sp)
          const h = hash(i * 41 + r * 197 + tick * 13)
          const gIdx = row.glyphs[floor(h * row.glyphs.length)] || 0
          const shimmer = row.aBase + row.aVar * abs(sin(i * 0.29 + live * (1.5 + r * 0.25) + row.phase))
          mark(gIdx, row.band, x, waterY + row.dy + bump, row.w, row.h, shimmer)
        }
      }

      // 2 deep submerged caustic ripple bands wrapping the bubble inside blue water (strictly above bottom prose)
      const depth = waterBottom - waterY
      const causticRows = [
        waterY + min(98, depth * 0.44),
        waterY + min(162, depth * 0.72),
        waterY + depth - 24,
      ].filter((y) => y < headlineY - 26)
      for (let r = 0; r < causticRows.length; r++) {
        const cy = causticRows[r]
        const count = 16
        const tick = floor(live * (2.1 + r * 0.3))
        for (let i = 0; i < count; i++) {
          const x = lerp(22, 368, i / (count - 1)) + sin(live * 1.1 + i * 1.7 + r) * 8
          const dist = Math.hypot(x - bubbleX, cy - bubbleY)
          if (dist < bubbleR + 22) continue
          const h = hash(i * 67 + r * 313 + tick * 17)
          if (h < 0.42) continue
          const gIdx = row3Glyphs[floor(h * row3Glyphs.length)] || 0
          const a = (0.16 + 0.18 * (1 - r * 0.22)) * ease(waterBottom, waterBottom - 32, cy)
          mark(gIdx, 2, x, cy + sin(i * 0.8 + live * 1.4) * 2.5, 9.5, 11.5, a)
        }
      }
      sky.globalAlpha = 1
    }

    function drawAsciiBubble(
      cx,
      cy,
      r,
      sx,
      sy,
      isBlue,
      live,
      alpha,
      labelObj,
      codeText,
      cueText,
      showText = true,
    ) {
      if (alpha <= 0.02 || r < 14) return
      sky.save()
      sky.globalAlpha = alpha

      // Clean paper clearing inside bubble so text never clashes with ASCII membrane
      sky.fillStyle = 'rgba(250,250,246,.94)'
      sky.beginPath()
      sky.ellipse(cx, cy, r * 0.94 * sx, r * 0.94 * sy, 0, 0, tau)
      sky.fill()

      // Living airy ASCII membrane (light-angle glyph contrast keeps it lively, not noisy)
      const wobbleAmp = 2.0 + abs(sy - 1) * 18
      const count = 34
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * tau
        const w = wobbleAmp * (0.58 * sin(ang * 2 + live * 2.0) + 0.42 * cos(ang * 3 - live * 1.5))
        const rr = r + w
        const px = cx + cos(ang) * rr * sx
        const py = cy + sin(ang) * rr * sy

        const dLight = abs(((ang + 2.35 + PI * 3) % tau) - PI)
        const lit = dLight < 0.78
        const rate = 3.2 + 2.6 * hash(i * 29 + 11)
        const tick = floor(live * rate + i * 1.7)
        const h = hash(i * 97 + tick * 7919)

        if (lit) {
          const gIdx = litGlyphs[floor(h * litGlyphs.length)] || 0
          const a = isBlue ? lerp(0.74, 0.96, h) : lerp(0.68, 0.9, h)
          mark(gIdx, 2, px, py, 11.5, 14.2, a * alpha)
        } else {
          const gIdx = softGlyphs[floor(h * softGlyphs.length)] || 0
          const a = isBlue ? lerp(0.34, 0.66, h) : lerp(0.26, 0.54, h)
          mark(gIdx, isBlue ? 0 : 1, px, py, 9.5, 12.0, a * alpha)
        }
      }

      // Inner upper-left specular glint crescent made of delicate ASCII marks
      for (let i = 0; i < 6; i++) {
        const ang = lerp(-2.72, -1.92, i / 5)
        const gr = r * 0.79
        const tick = floor(live * 3.8 + i)
        const gIdx = bubbleGlyphs[floor(hash(i * 53 + tick * 17) * bubbleGlyphs.length)] || 0
        mark(
          gIdx,
          2,
          cx + cos(ang) * gr * sx,
          cy + sin(ang) * gr * sy,
          8.6,
          10.8,
          (i === 2 || i === 3 ? 0.84 : 0.6) * alpha,
        )
      }

      // Sparse outer drifting ASCII mist (gives buoyant floating vitality)
      for (let i = 0; i < 8; i++) {
        const baseAng = (i / 8) * tau + 0.35
        const driftAng = baseAng + sin(live * 0.9 + i * 2.1) * 0.08
        const dr = r + 9 + 5 * sin(live * 1.5 + i * 1.7)
        const gx = cx + cos(driftAng) * dr * sx
        const gy = cy + sin(driftAng) * dr * sy
        const gIdx = softGlyphs[i % 2 === 0 ? 0 : 1] || 0
        mark(gIdx, isBlue ? 2 : 1, gx, gy, 7.5, 9.5, (0.2 + 0.18 * abs(sin(live * 1.8 + i))) * alpha)
      }

      if (showText) {
        const _ringR = r + (4.5 + 2.5 * sin(live * 2.4))
        sky.save()
        sky.globalAlpha = alpha * (0.22 + 0.16 * sin(live * 2.4))
        sky.strokeStyle = isBlue ? blue : '#5a606d'
        sky.lineWidth = 1.1
        sky.setLineDash([3, 4])
        sky.beginPath()
        sky.ellipse(cx, cy, _ringR * sx, _ringR * sy, 0, 0, tau)
        sky.stroke()
        sky.restore()
        sky.globalAlpha = alpha
        sky.textAlign = 'center'
        sky.textBaseline = 'middle'
        sky.font = '400 11px ui-monospace,Menlo,monospace'
        sky.fillStyle = isBlue ? 'rgba(36,79,255,.92)' : 'rgba(65,72,84,.95)'
        sky.fillText(codeText, cx, cy - 18)

        if (labelObj) {
          sky.font = textFont(labelObj.size, true)
          sky.textAlign = 'left'
          sky.fillStyle = isBlue ? blue : ink
          let u = cx - labelObj.width / 2
          for (const g of labelObj.glyphs) {
            sky.fillText(g.g, u, cy + 2)
            u += sky.measureText(g.g).width + labelObj.size * 0.04
          }
        }

        sky.font = '400 11.5px "Glow Sans SC Extended"'
        sky.textAlign = 'center'
        sky.fillStyle = isBlue ? blue : 'rgba(65,72,84,.92)'
        sky.fillText(cueText, cx, cy + 24)
      }
      sky.restore()
    }

    function spawnPopSparks(x, y, isBlue = true) {
      if (motion.matches || (forceStatic && !forcePop)) return
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * tau + (hash(i * 19) - 0.5) * 0.16
        const spd = 90 + hash(i * 31 + 7) * 120
        popSparks.push({
          x: x + cos(ang) * 16,
          y: y + sin(ang) * 10,
          vx: cos(ang) * spd,
          vy: sin(ang) * spd * 0.68 - 54, // biased upward burst!
          sz: 9.5 + hash(i * 13 + 3) * 6.5,
          key: sparkGlyphs[i % sparkGlyphs.length] || 0,
          band: isBlue ? 2 : i % 3 === 0 ? 0 : 2,
          life: 1,
        })
      }
    }

    function spawnBubbles(x, y, count, spread = 48, power = 1, isBlue = true) {
      if (motion.matches || forceStatic) return
      for (let i = 0; i < count; i++) {
        const ang = hash(floor(performance.now()) + i * 31) * tau
        const dist = hash(i * 19 + floor(performance.now() * 0.1)) * spread
        bubbles.push({
          x: x + cos(ang) * dist,
          y: y + sin(ang) * dist * 0.5,
          vx: (hash(i * 7 + 3) - 0.5) * 42 * power,
          vy: -(55 + hash(i * 13 + 5) * 82) * power,
          sz: 8 + hash(i * 23 + 11) * 6,
          key: bubbleGlyphs[i % bubbleGlyphs.length] || 0,
          band: isBlue ? (i % 4 === 0 ? 1 : 2) : 0,
          phase: hash(i * 17) * tau,
          life: 1,
        })
      }
    }
    function addSplash(x, power = 10) {
      if (motion.matches || forceStatic) return
      splashes.push({ x, age: 0, power })
      waveBoost = min(1.15, waveBoost + 0.45)
    }

    function triggerSwap(target, instant = false) {
      if (instant || motion.matches || forceStatic) {
        active = target
        swapAnim = { active: false, t: 0, dur: 1.05, from: active, to: active, popped: true }
        bubbles = []
        splashes = []
        popSparks = []
        waveBoost = 0
        caption()
        compose(max(time, duration), 0)
        return
      }
      if (target === active && !swapAnim.active) return
      swapAnim = { active: true, t: 0, dur: 1.05, from: active, to: target, popped: false }
      trailTimer = 0
      spawnBubbles(bubbleX, bubbleY, 10, 40, 0.95, target === 'later')
    }

    function compose(seconds, dt = 0) {
      time = seconds
      const intro = min(seconds, duration)
      const live = motion.matches || forceStatic ? duration : seconds

      // Clean intro: bird flies cleanly across dry air first (NO auto-swap!), then quote & bubble appear calmly
      if (!forceStatic && !motion.matches && intro < duration) {
        if (!introBirdSplash && intro >= 0.85) {
          introBirdSplash = true
          addSplash(195, 8)
        }
      }

      // Advance unified upward buoyancy swap: rise straight up -> pop at waterY -> new text floats UP out of water -> next bubble rises UP from below!
      if (dt > 0 && !motion.matches && !forceStatic) {
        if (swapAnim.active) {
          swapAnim.t += dt
          const u = clamp(swapAnim.t / swapAnim.dur)
          if (u < 0.4) {
            trailTimer += dt
            if (trailTimer > 0.075) {
              trailTimer = 0
              const riseP = u / 0.4
              const curY = lerp(bubbleY, waterY + 6, riseP * riseP)
              spawnBubbles(
                bubbleX + (Math.random() - 0.5) * 22,
                curY + bubbleR * 0.5,
                2,
                18,
                0.6,
                swapAnim.to === 'later',
              )
            }
          }
          if (!swapAnim.popped && u >= 0.4) {
            swapAnim.popped = true
            active = swapAnim.to
            caption()
            addSplash(bubbleX, 16)
            spawnPopSparks(bubbleX, waterY, swapAnim.to === 'later')
            spawnBubbles(bubbleX, waterY + 26, 14, 48, 1.15, swapAnim.to === 'later')
          }
          if (u >= 1) {
            swapAnim.active = false
          }
        }

        waveBoost = max(0, waveBoost - dt * 0.62)
        for (let i = splashes.length - 1; i >= 0; i--) {
          splashes[i].age += dt * 1.05
          if (splashes[i].age >= 1) splashes.splice(i, 1)
        }
        for (let i = popSparks.length - 1; i >= 0; i--) {
          const sp = popSparks[i]
          sp.x += sp.vx * dt
          sp.y += sp.vy * dt
          sp.vy += 210 * dt // light splash gravity
          sp.vx *= 0.95
          sp.life -= dt * 1.75
          if (sp.life <= 0) popSparks.splice(i, 1)
        }

        // Ambient gentle underwater micro-bubbles
        ambientTimer += dt
        if (ambientTimer > 0.85) {
          ambientTimer = 0
          bubbles.push({
            x: bubbleX + (Math.random() - 0.5) * 108,
            y: bubbleY + bubbleR * 0.4 + Math.random() * 28,
            vx: (Math.random() - 0.5) * 12,
            vy: -(32 + Math.random() * 22),
            sz: 7.5 + Math.random() * 4.5,
            key: bubbleGlyphs[floor(Math.random() * bubbleGlyphs.length)] || 0,
            band: Math.random() > 0.35 ? 2 : 1,
            phase: Math.random() * tau,
            life: 1,
          })
        }
      }

      sky.globalAlpha = 1
      sky.clearRect(0, 0, 390, height)

      // 1) Rich 4-row ASCII waterline + scanline mirror echo (appears with surface quote after bird clears)
      const surfaceIntroA = motion.matches || forceStatic ? (forceBird >= 0 ? 0 : 1) : ease(1.65, 2.25, intro)
      drawWaterline(live)
      const activeObj = active === 'later' ? story.after : story.before
      const reflFade = swapAnim.active
        ? swapAnim.popped
          ? ease(0.46, 0.82, swapAnim.t / swapAnim.dur)
          : 1 - ease(0.0, 0.36, swapAnim.t / swapAnim.dur)
        : surfaceIntroA
      drawScanlineReflection(
        activeObj.echo,
        live,
        active === 'later' ? blue : ink,
        (active === 'later' ? 0.24 : 0.19) * reflFade,
      )

      // Subtle static micro-bubbles for reduced-motion / static snapshot previews
      if ((motion.matches || forceStatic) && forceBird < 0) {
        const snapBubbles = [
          [bubbleX - bubbleR - 14, bubbleY - 28, 11, 2, 0.55],
          [bubbleX + bubbleR + 16, bubbleY - 52, 9.5, 2, 0.45],
          [bubbleX - 30, bubbleY - bubbleR - 22, 10.5, 1, 0.48],
          [bubbleX + 38, bubbleY - bubbleR - 34, 8.5, 2, 0.4],
          [bubbleX - 8, bubbleY - bubbleR - 48, 9, 2, 0.34],
        ]
        for (const [bx, by, bsz, bband, ba] of snapBubbles) {
          mark(bubbleGlyphs[floor(bsz) % bubbleGlyphs.length] || 0, bband, bx, by, bsz, bsz * 1.1, ba)
        }
        sky.globalAlpha = 1
      }

      // 2) Fixed title anchor (always visible from t=0)
      print(sky, heading, 1, ink)

      // 3) Surface quote (after bird clears) & pure vertical rise-pop-replace bubble (user-triggered only!)
      const bubbleIntroA = motion.matches || forceStatic ? (forceBird >= 0 ? 0 : 1) : ease(1.7, 2.35, intro)
      const floatY = motion.matches || forceStatic ? 0 : sin(live * 1.85) * 3.2

      const drawSurfaceState = (which, alpha, yOff) => {
        if (alpha <= 0.01) return
        if (which === 'later') {
          print(sky, laterTag, alpha, blue, 0, yOff)
          print(sky, laterQuote, alpha, ink, 0, yOff, blue)
        } else {
          print(sky, earlyTag, alpha, muted, 0, yOff)
          print(sky, earlyQuote, alpha, ink, 0, yOff)
        }
      }

      const drawSubState = (which, cx, cy, r, sx, sy, alpha, showText = true) => {
        if (alpha <= 0.01) return
        if (which === 'later') {
          drawAsciiBubble(
            cx,
            cy,
            r,
            sx,
            sy,
            true,
            live,
            alpha,
            laterTagB,
            story.after.code,
            '轻点浮出 ↑',
            showText,
          )
        } else {
          drawAsciiBubble(
            cx,
            cy,
            r,
            sx,
            sy,
            false,
            live,
            alpha,
            earlyTagB,
            story.before.code,
            '轻点浮出 ↑',
            showText,
          )
        }
      }

      if (!swapAnim.active) {
        if (intro < duration && !motion.matches && !forceStatic && forceBird < 0 && forceDecrypt < 0) {
          printScrambleReveal(sky, laterTag, intro, live, {
            bedStart: 1.5,
            bedEnd: 1.76,
            start: 1.65,
            span: 0.32,
            charDur: 0.32,
            baseColor: blue,
            litColor: blue,
          })
          printScrambleReveal(sky, laterQuote, intro, live, {
            bedStart: 1.58,
            bedEnd: 1.92,
            start: 1.78,
            span: 0.65,
            charDur: 0.36,
            baseColor: ink,
            litColor: blue,
          })
        } else {
          drawSurfaceState(active, surfaceIntroA, 0)
        }
        const bIntroA = motion.matches || forceStatic ? (forceBird >= 0 ? 0 : 1) : ease(1.65, 2.3, intro)
        drawSubState(
          active === 'later' ? 'early' : 'later',
          bubbleX,
          bubbleY + floatY + (1 - bIntroA) * 22,
          bubbleR,
          1,
          1,
          bIntroA,
          bIntroA > 0.45,
        )
      } else {
        const u = clamp(swapAnim.t / swapAnim.dur)
        if (u < 0.4) {
          // Phase 1: old surface quote drifts UP & fades; underwater bubble accelerates straight UP & swells!
          const pRise = u / 0.4
          const accel = pRise * pRise
          const liftOut = ease(0, 0.38, u)
          drawSurfaceState(swapAnim.from, 1 - liftOut, -liftOut * 18)

          const bY = lerp(bubbleY, waterY + 4, accel)
          const bX = bubbleX + sin(pRise * PI * 2.5) * 2.2
          const bR = lerp(bubbleR, bubbleR * 1.16, accel)
          const sx = lerp(1, 0.93, accel)
          const sy = lerp(1, 1.1, accel)
          drawSubState(swapAnim.to, bX, bY, bR, sx, sy, 1, pRise < 0.72)
        } else {
          // Phase 3: new surface quote floats straight UP out of the popped waterline AND crystallizes from ASCII;
          // next waiting bubble rises straight UP from deeper underwater!
          const pReveal = clamp((u - 0.4) / 0.5)
          const tagAlpha = ease(0.42, 0.7, u)
          const tagDy = (1 - ease(0.42, 0.74, u)) * 32
          if (swapAnim.to === 'later') {
            print(sky, laterTag, tagAlpha, blue, 0, tagDy)
            printBuoyant(sky, laterQuote, pReveal, waterY - 16, live, ink, blue)
          } else {
            print(sky, earlyTag, tagAlpha, muted, 0, tagDy)
            printBuoyant(sky, earlyQuote, pReveal, waterY - 16, live, ink)
          }

          const pEmerg = ease(0.56, 1.0, u)
          const emergEase = 1 - pow(1 - pEmerg, 3)
          const bY = lerp(bubbleY + 54, bubbleY, emergEase)
          const bR = lerp(bubbleR * 0.42, bubbleR, emergEase)
          drawSubState(swapAnim.from, bubbleX, bY, bR, 1, 1, clamp(pEmerg * 1.4), pEmerg > 0.52)
        }
      }

      // 4) Rising micro-bubbles (pop tiny ripples when hitting waterline)
      if (!motion.matches && !forceStatic) {
        for (let i = bubbles.length - 1; i >= 0; i--) {
          const b = bubbles[i]
          if (dt > 0) {
            b.x += (b.vx + sin(live * 4.5 + b.phase) * 18) * dt
            b.y += b.vy * dt
            b.vx *= 0.96
            b.life -= dt * 0.34
          }
          if (b.y <= waterY + 2) {
            if (b.sz > 9.8 && dt > 0) addSplash(b.x, 4.5)
            bubbles.splice(i, 1)
            continue
          }
          if (b.life <= 0) {
            bubbles.splice(i, 1)
            continue
          }
          mark(b.key, b.band, b.x, b.y, b.sz, b.sz * 1.15, clamp(b.life) * 0.78)
        }
      }

      // 5) Radial ASCII pop droplets bursting at waterline
      for (const sp of popSparks) {
        mark(sp.key, sp.band, sp.x, sp.y, sp.sz, sp.sz * 1.15, clamp(sp.life) * 0.92)
      }
      sky.globalAlpha = 1

      // 6) Authentic 04 ASCII Bird flies cleanly in the open sky corridor above the waterline (zero wing overlap!)
      if ((!forceStatic && !motion.matches && intro > 0.05 && intro < 1.8) || forceBird >= 0) {
        const bu = forceBird >= 0 ? forceBird : ease(0.05, 1.75, intro)
        const bx = lerp(-44, 436, bu)
        const by = waterY - 90 + 20 * c + sin(bu * PI * 3.0) * 5
        const sc = (0.34 + 0.1 * sin(bu * PI)) * (1 - 0.16 * c)
        const ang = sin(bu * PI * 3.0) * 0.045
        const bAlpha = forceBird >= 0 ? 1 : ease(0.05, 0.25, intro) * ease(1.8, 1.5, intro)
        bird(bx, by, sc, ang, forceBird >= 0 ? 1.0 : live, bAlpha, false)
        bird(bx, waterY + 62 - 12 * c, sc * 0.9, -ang, forceBird >= 0 ? 1.0 : live, 0.18 * bAlpha, true)
      }

      // 7) Bottom insight headline + 老友补白 (BOTH crystallize from electric-blue ASCII!)
      printScrambleReveal(sky, headlineObj, forceDecrypt >= 0 ? lerp(2.4, 3.85, forceDecrypt) : intro, live, {
        bedStart: 2.35,
        bedEnd: 2.72,
        start: 2.62,
        span: 0.74,
        charDur: 0.38,
        baseColor: ink,
      })
      if (forceDecrypt < 0 && forceBird < 0) {
        printScrambleReveal(sky, reflObj, intro, live, {
          bedStart: 3.4,
          bedEnd: 3.74,
          start: 3.64,
          span: 0.72,
          charDur: 0.36,
          baseColor: ink,
        })
      }
      sky.globalAlpha = 1

      // Controls visibility
      const settled = intro >= duration
      skip.hidden = settled || motion.matches || forceStatic
      /* swapBtn removed; tap bubble directly */
      bubbleHit.hidden = !settled
    }

    function caption() {
      const cur = active === 'later' ? story.after : story.before
      $('#reading').textContent = [
        ...headingLines,
        cur.period,
        ...cur.lines,
        ...story.headline,
        ...story.reflection,
      ].join('')
      /* swapBtn caption removed */
      bubbleHit.setAttribute(
        'aria-label',
        active === 'later'
          ? '轻点水下泡泡，浮起' + story.before.period
          : '轻点水下泡泡，回到' + story.after.period,
      )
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

    function finish() {
      const focused = document.activeElement === skip
      active = 'later'
      introBirdSplash = true
      caption()
      swapAnim = { active: false, t: 0, dur: 1.05, from: 'later', to: 'later', popped: true }
      if (motion.matches || forceStatic) {
        cancelAnimationFrame(raf)
        bubbles = []
        splashes = []
        popSparks = []
        waveBoost = 0
        compose(duration, 0)
      } else {
        start = performance.now() - duration * 1000
        compose(duration, 0)
        tickLoop()
      }
      if (focused) bubbleHit.focus({ preventScroll: true })
    }

    function play() {
      cancelAnimationFrame(raf)
      bubbles = []
      splashes = []
      popSparks = []
      waveBoost = 0.25
      introBirdSplash = false
      if (motion.matches || forceStatic) {
        const target = params.get('state') === 'early' ? 'early' : 'later'
        active = target
        swapAnim = { active: false, t: 0, dur: 1.05, from: target, to: target, popped: true }
        if (forcePop) {
          swapAnim = { active: true, t: 0.5, dur: 1.05, from: 'early', to: 'later', popped: true }
          active = 'later'
          spawnPopSparks(bubbleX, waterY, true)
        }
        caption()
        compose(duration, 0)
        return
      }
      active = 'later'
      swapAnim = { active: false, t: 0, dur: 1.05, from: 'later', to: 'later', popped: true }
      caption()
      if (recordMode) {
        compose(0, 0)
        return
      }
      start = performance.now()
      compose(0, 0)
      tickLoop()
    }

    __win.__stepFrame = (tSec, dtSec) => compose(tSec, dtSec)
    __win.__triggerSwap = (target) => triggerSwap(target, false)

    replay.onclick = play
    skip.onclick = finish
    /* swapBtn removed */
    bubbleHit.onclick = () => {
      if (time < duration) finish()
      triggerSwap(active === 'later' ? 'early' : 'later')
    }
    __win.addEventListener('hashchange', () => {
      if (!ready) return
      story = selectedStory()
      layout()
      play()
    })
    __win.addEventListener('keydown', (e) => {
      if (!ready) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        if (time < duration) finish()
        triggerSwap('early')
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'Escape') {
        if (time < duration) finish()
        triggerSwap('later')
      }
    })
    __win.addEventListener('resize', () => {
      if (ready) {
        layout()
        compose(time, 0)
      }
    })
    motion.addEventListener('change', () => {
      if (ready) {
        replay.hidden = motion.matches
        finish()
      }
    })

    Promise.all([...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"'))]).then(
      () => {
        layout()
        ready = true
        replay.hidden = motion.matches || forceStatic
        play()
      },
    )

    __ctrl.registerActions({
      redraw: () => {
        if (ready && typeof compose === 'function') compose(time, 0)
      },
      autoplayStep: () => {
        if (typeof triggerSwap === 'function') triggerSwap(active === 'later' ? 'early' : 'later')
      },
      getState: () => ({ ready, time, active, waterY, bubbleY }),
    })
  },
}
