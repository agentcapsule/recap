import type { SceneDefinition } from '../../core/SceneTypes'
import html from './template.html?raw'
import css from './style.css?raw'

interface RevealConfig {
  bedStart: number
  bedEnd: number
  start: number
  span: number
  charDur: number
  baseColor?: string
  litColor?: string
}

export const tracksScene: SceneDefinition<'04'> = {
  id: '04',
  initialPhase: '',
  css,
  html,
  mount(scene) {
    const { story, requestAnimationFrame, cancelAnimationFrame } = scene
    const tau = Math.PI * 2,
      { sin, cos, abs, floor, round, min, max, sqrt, pow, PI } = Math
    const clamp = (x: number) => max(0, min(1, x)),
      lerp = (a: number, b: number, t: number) => a + (b - a) * t
    function ease(a: number, b: number, t: number) {
      let f = clamp((t - a) / (b - a))
      return f * f * (3 - 2 * f)
    }
    function hash(i: number) {
      i = Math.imul(i ^ (i >>> 16), 0x7feb352d)
      i = Math.imul(i ^ (i >>> 15), 0x846ca68b)
      return ((i ^ (i >>> 16)) >>> 0) / 4294967296
    }
    const period = 16,
      beats = 11
    function stroke(t: number) {
      const q = (t * tau) / period
      return beats * q + 0.72 * sin(q * 3) + 0.35 * sin(5 * q)
    }
    const $ = scene.query,
      sky = $<HTMLCanvasElement>('#sky').getContext('2d')!
    let height = 844
    // Rasterise an articulated bird at a character cell per sample, then print the
    // actual ASCII marks. The near and far wings project at different angles.
    const masks = Array.from({ length: 1 }, () =>
      document.createElement('canvas').getContext('2d', { willReadFrequently: true })!,
    )
    let pen: CanvasRenderingContext2D
    const letters = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%"
    const atlas = scene.atlas,
      AW = 22,
      AH = 30
    function mark(index: number, band: number, x: number, y: number, w: number, h: number, a: number) {
      sky.globalAlpha = min(1, a)
      sky.drawImage(atlas, index * AW, band * AH, AW, AH, x - w * 0.5, y - h * 0.5, w, h)
    }
    function silhouette(d: string, k: number) {
      const v = round(k * 255)
      pen.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
      pen.fill(new Path2D(d))
    }
    function curve(p: number[][], k: number) {
      const v = round(k * 255)
      pen.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
      pen.beginPath()
      pen.moveTo(p[0][0], p[0][1])
      for (let j = 1; j < p.length; j++) {
        const [x, y, a, b, c, d] = p[j]
        if (p[j].length === 6) pen.bezierCurveTo(x, y, a, b, c, d)
        else if (p[j].length === 4) pen.quadraticCurveTo(x, y, a, b)
        else pen.lineTo(x, y)
      }
      pen.closePath()
      pen.fill()
    }
    function wing(sign: number, flex: number, tipFlex: number, bank: number) {
      // Project shoulder, elbow and wrist separately so the primaries trail a beat.
      const side = sign === 1 ? 1 : 0
      const z = bank + sign * flex,
        zz = bank + sign * tipFlex
      const y = sign * (side ? 6 : 7)
      const span = side ? 1.04 : 0.98
      const elbow = span * cos(z),
        tip = span * cos(zz)
      const bend = sin(z) * 11
      const m = (x: number, u: number) => {
        let v = clamp((u - 30) / 75),
          g = clamp((u - 40) / 88)
        return [
          x + (u / 125) * sign * 27 + bend * (u / 135) * sign - 15 * g * g * (sin(zz) - sin(z)),
          y + sign * (elbow * u + (tip - elbow) * v * v * (u - 26)) - 0.065 * x * v + sin(z * 2) * 5 * g,
        ]
      }
      const path = (arr: number[][], k: number) =>
        curve(
          arr.map((row) => {
            let pts = []
            for (let i = 0; i < row.length; i += 2) pts.push(...m(row[i], row[i + 1]))
            return pts
          }),
          k,
        )
      // The pinions open into a fan. The shafts stay attached to the wrist.
      const tone = side ? 1 : 0.92
      const base = [
        [-40, -3],
        [29, -9],
        [42, 20, 14, 69, -11, 81],
        [-47, 58, -58, 23, -40, -3],
      ]
      path(base, tone * 0.69)
      const vanes = [
        // root, raised leading curve, tip, trailing curve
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
    function body(twirl: number, tail: number) {
      // forked streamers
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
      // face and throat
      silhouette('M49 -3 L58 -9 L78 -5 Q67 10 47 9Z', 0.77)
      silhouette('M59 -11 A5.4 5.4 0 1 1 70 -11 A5.4 5.4 0 1 1 59 -11', 0.06)
      silhouette('M62 -11 A3 3 0 1 1 68 -11 A3 3 0 1 1 62 -11', 1)
    }
    // The print grid follows the torso, so the same character stays on each feather.
    // Bank flattens at the two head-on views, with the nearer wing drawn last.
    function bird(cx: number, cy: number, scale: number, angle: number, t: number) {
      const adjT = t + scene.wingOffset
      scene.reportBird(cx, cy, scale, angle, adjT, 1, false)
      if (scene.suppressBird) return
      return __rawBird(cx, cy, scale, angle, adjT)
    }
    function __rawBird(cx: number, cy: number, scale: number, angle: number, t: number) {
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
      // Foreshorten the body as the bird turns towards the reader.
      pen.scale(1 - 0.36 * turn ** 2, 1)
      wing(-1, flex, tipFlex, bank)
      body(6 * sin(beat - 0.5), 7 * cos(t * 1.4))
      wing(1, flex, tipFlex, bank)
      const pixels = pen.getImageData(0, 0, size, size).data
      for (let j = -gw; j < gw; j++) {
        const y = cy + (j + 0.5) * sy
        if (y < 0 || y > height) continue
        for (let i = -gw; i < gw; i++) {
          const offset = ((j + gw) * size + i + gw) * 4
          const a = pixels[offset + 3] / 255,
            shade = pixels[offset] / 255
          if (a < 0.055 || shade < 0.1) continue
          const x = cx + (i + 0.5) * sz
          if (x < -sz || x > 390 + sz) continue
          const seed = hash(i * 431 + j * 18911),
            ink = shade * (0.82 + 0.18 * seed) + 0.09 * cos(0.31 * i + 0.08 * j - 2 * t)
          const key = min(letters.length - 1, max(0, floor((ink * 0.73 + 0.32 * seed) * letters.length)))
          const band = ink > 0.73 ? 2 : ink < 0.45 ? 1 : 0
          mark(key, band, x, y, sz * 1.25, sy * 1.34, a * min(1, 0.1 + ink * 1.32))
        }
      }
      sky.globalAlpha = 1
    }

    const ink = '#181a20',
      blue = '#244fff'
    const idxOf = (ch: string) => letters.indexOf(ch)
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map(idxOf)
      .filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/'].map(idxOf).filter((i) => i >= 0)
    const paper = $<HTMLCanvasElement>('#paper').getContext('2d')!,
      skip = $('#skip'),
      memory = $('#memory'),
      replay = $('#replay')
    const duration = 5.0
    let ratio,
      c,
      headY,
      base,
      mid,
      foot,
      start: number,
      time = 0,
      raf = 0,
      opened = false,
      ready = false,
      memSwapAt = -1
    const textFont = (size: number, bold: boolean) =>
      (bold ? '600 ' : '400 ') +
      (size * 0.91).toFixed(1) +
      'px "Glow Sans SC Extended","PingFang SC",sans-serif'
    type Label = ReturnType<typeof label>
    function label(
      lines: string[],
      y: number,
      size = 28,
      step = size * 1.24,
      bold = true,
      highlight = '',
      x = bold ? 28 : 29,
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
            w: gw,
            x: u,
            y: y + row * step + step * 0.5,
            lit: from >= 0 && k >= from && k < from + highlight.length,
          })
          u += gw + size * (bold ? 0.025 : 0.045)
        }
        width = max(width, u - x)
      }
      return { glyphs, size, bold, x, y, width, step }
    }
    function print(ctx: CanvasRenderingContext2D, obj: Label, opacity = 1, color = ink, offset = 0) {
      if (opacity <= 0.001) return
      ctx.globalAlpha = min(1, opacity)
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      for (const g of obj.glyphs) {
        ctx.fillStyle = g.lit ? blue : color
        ctx.fillText(g.g, g.x, g.y + offset)
      }
      ctx.globalAlpha = 1
    }
    function printScrambleReveal(
      ctx: CanvasRenderingContext2D,
      obj: Label,
      tEff: number,
      live: number,
      cfg: RevealConfig,
    ) {
      const baseColor = cfg.baseColor || ink
      const litColor = cfg.litColor || blue
      if (scene.reducedMotion || tEff >= cfg.start + cfg.span + cfg.charDur + 0.12) {
        print(ctx, obj, 1, baseColor)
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
        const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * 0.09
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
    const headingLines = ['这一年，念头的变化']
    let heading: Label,
      early: Label,
      bridge: Label,
      last: Label,
      note: Label,
      detail: Label,
      date: Label,
      routeTop: number,
      routeScale: number,
      zoom: number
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
        const d = max(2, min(4, devicePixelRatio * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }
      const fitSize = (lines: string[], baseSize: number, bold: boolean, maxW: number) => {
        let sz = baseSize
        const track = bold ? 0.025 : 0.045
        while (sz > 13) {
          sky.font = textFont(sz, bold)
          const widest = max(0, ...lines.map((l) => sky.measureText(l).width + [...l].length * sz * track))
          if (widest <= maxW) break
          sz -= 0.5
        }
        return sz
      }
      headY = 49 - 18 * c
      base = height - 260 + 19 * c
      foot = height - 165 + 10 * c
      const bSize = fitSize([...story.early, ...story.middle], 18 - 1.4 * c, false, 332),
        bStep = 30 - 6 * c
      heading = label(headingLines, headY, 28, 35, true, '', 28)
      const earlyY = headY + 48 - 6 * c
      early = label(story.early, earlyY, bSize, bStep, false, '', 29)
      const earlyBottom = earlyY + bStep * 2
      routeTop = earlyBottom + 4
      routeScale = (base - routeTop - 10) / 430
      zoom = min(1.04, 0.06 + 0.94 * routeScale)
      mid = routeTop + 210 * routeScale
      replay.style.top = headY - 6 + 'px'
      for (const b of [skip, memory]) b.style.top = height - 62 + 6 * c + 'px'
      paper.clearRect(0, 0, 390, height)
      for (let y = 10; y < height; y += 12.5) {
        paper.globalAlpha = 0.047 + 0.04 * ease(routeTop, mid, y) * ease(base + 10, mid, y)
        paper.fillStyle = '#414854'
        paper.beginPath()
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
        paper.fill()
      }
      const bProbe = label(story.middle, mapY(306), bSize, bStep, false)
      bridge = label(story.middle, mapY(306), bSize, bStep, false, '', max(20, 362 - bProbe.width))
      const lSize = fitSize(story.later, 28, true, 334)
      last = label(story.later, base, lSize, round(lSize * 1.25), true, story.accent)
      const nSize = fitSize(story.note, 18, false, 332)
      note = label(story.note, foot, nSize, 32 - 4 * c, false)
      date = label([story.date], foot - 11 + 3 * c, 16, 25, false)
      const dSize = fitSize(story.detail, 17, false, 332)
      detail = label(story.detail, foot + 15 + 3 * c, dSize, 27 - 2 * c, false)
      buildRoad()
    }
    // Every row is a cross section of one continuous ASCII trail. No path or edge
    // outline is pre-drawn; cells appear only as the bird flies through them.
    const gates = [
      //   u         far edge: x,y,vx,vy      near edge: x,y,vx,vy
      [0, -52, 182, 150, -22, -52, 190, 150, -20],
      [1.1, 176, 154, 156, -8, 176, 171, 152, -2],
      [2.0, 336, 202, 0, 100, 296, 202, 0, 74],
      [2.95, 168, 314, -162, 84, 124, 286, -152, 72],
      [3.8, 124, 414, 0, 84, 38, 428, 0, 126],
      [4.6, 296, 430, 260, -20, 250, 532, 295, -8],
      [5.4, 760, 362, 340, -50, 745, 524, 350, 6],
    ]
    const maxU = gates[gates.length - 1][0]
    function mapY(y: number) {
      return routeTop + (y - 140) * routeScale
    }
    function path(u: number, lane = 0.5) {
      let i = 1
      while (i < gates.length - 1 && u > gates[i][0]) i++
      const a = gates[i - 1],
        b = gates[i],
        h = b[0] - a[0],
        t = clamp((u - a[0]) / h),
        v = 1 - t
      const axis = (k: number) => {
        const e = (j: number) => lerp(a[j], a[j + 4], lane),
          f = (j: number) => lerp(b[j], b[j + 4], lane)
        return (
          v * v * ((1 + 2 * t) * e(k) + h * t * e(k + 2)) + t * t * ((1 + 2 * v) * f(k) - h * v * f(k + 2))
        )
      }
      return [axis(1), mapY(axis(2))]
    }
    function pose(u: number, live: number): [number, number, number, number, number] {
      const [x, y] = path(u)
      const a = path(u - 0.22),
        b = path(u + 0.2)
      let theta = Math.atan2(b[1] - a[1], b[0] - a[0])
      if (u > 3.7 && theta < 0) theta += tau
      const scale = (0.24 + 0.035 * u + 0.018 * u * u + 0.72 * ease(3.75, 4.7, u)) * zoom
      return [x, y + 2.7 * scale * sin(u * 3.2), scale, theta, live]
    }
    let lettersOnRoad: Array<{
      t: number
      x: number
      y: number
      lane: number
      edgeDist: number
      size: number
      alpha: number
      id: number
      rate: number
      phase: number
    }>
    function buildRoad() {
      lettersOnRoad = []
      const lanes = 11
      let id = 1
      for (let k = 0; k < lanes; k++) {
        const lane = (k + 0.5) / lanes
        const edgeDist = 1 - abs(lane * 2 - 1)
        let dist = 0,
          prev = path(0, lane)
        for (let i = 0; i <= 1200; i++) {
          const u = (i / 1200) * maxU,
            p = path(u, lane)
          dist += Math.hypot(p[0] - prev[0], p[1] - prev[1])
          prev = p
          const d = 3.8 + 1.15 * u + 0.08 * u * u * u
          if (dist < d) continue
          dist -= d
          if (p[0] < -16 || p[0] > 406) continue
          if (u < 1.1 && k % 2 === 1) continue
          const seed = hash(17 * i + 8017 * k + 131)
          const keep = edgeDist > 0.45 ? 0.92 : edgeDist > 0.2 ? 0.78 : 0.48
          if (seed > keep) continue
          const jx = edgeDist < 0.25 ? (hash(i * 37 + k * 991) - 0.5) * d * 0.5 : 0
          const jy = edgeDist < 0.25 ? (hash(i * 61 + k * 577) - 0.5) * d * 0.5 : 0
          const alpha =
            edgeDist > 0.45
              ? lerp(0.62, 0.92, seed)
              : edgeDist > 0.2
                ? lerp(0.4, 0.72, seed)
                : lerp(0.2, 0.46, seed)
          lettersOnRoad.push({
            t: u,
            x: p[0] + jx,
            y: p[1] + jy,
            lane,
            edgeDist,
            size: d * lerp(0.9, 0.7, ease(3.2, 5.2, u)),
            alpha,
            id: id++,
            rate: 4.5 + 4.0 * hash(i * 103 + k * 313),
            phase: hash(i * 211 + k * 419) * 100,
          })
        }
      }
    }
    function road(birdU: number, live: number) {
      const maxIdx = letters.length - 1
      for (const p of lettersOnRoad) {
        if (p.t > birdU) continue
        const age = birdU - p.t
        const reveal = ease(0, 0.24, age)
        const wake = 1 - ease(0, 0.55, age)
        const speed = p.rate + 7.5 * wake
        const tick = floor(live * speed + p.phase)
        const wave = 0.5 + 0.5 * sin(p.t * 2.0 - live * 3.4 + p.lane * 3.8)
        const r = hash(p.id * 9973 + tick * 7919)
        const lo = p.edgeDist > 0.45 ? 12 : p.edgeDist > 0.2 ? 7 : 0
        const hi = p.edgeDist > 0.45 ? maxIdx : p.edgeDist > 0.2 ? 28 : 18
        const lift = min(1, max(0, r * 0.78 + wake * 0.22 + wave * 0.14))
        const key = min(maxIdx, max(0, floor(lerp(lo, hi + 0.99, lift))))
        const band =
          (wake > 0.35 || wave > 0.78) && p.edgeDist > 0.4 ? 2 : p.edgeDist <= 0.2 || r < 0.32 ? 1 : 0
        mark(
          key,
          band,
          p.x,
          p.y,
          p.size * 1.06,
          p.size * 1.26,
          p.alpha * reveal * (0.88 + 0.12 * wave + 0.18 * wake),
        )
      }
      sky.globalAlpha = 1
    }
    // Start right as the bird enters the left edge, slowing slightly for the close pass.
    function travel(s: number) {
      const q = clamp(s / 4.65)
      return lerp(0.22, maxU, q + 0.035 * sin(q * tau))
    }
    function compose(seconds: number) {
      time = seconds
      const intro = min(seconds, duration)
      const live = scene.reducedMotion ? duration : seconds
      sky.globalAlpha = 1
      sky.clearRect(0, 0, 390, height)
      const u = travel(intro)
      road(u - 0.04, live)
      print(sky, heading)
      printScrambleReveal(sky, early, intro, live, {
        bedStart: 0.02,
        bedEnd: 0.2,
        start: 0.14,
        span: 0.46,
        charDur: 0.32,
      })
      printScrambleReveal(sky, bridge, intro, live, {
        bedStart: 1.35,
        bedEnd: 1.62,
        start: 1.52,
        span: 0.52,
        charDur: 0.34,
      })
      if (u < 5.35) bird(...pose(u, live))
      printScrambleReveal(sky, last, intro, live, {
        bedStart: 3.0,
        bedEnd: 3.3,
        start: 3.2,
        span: 0.56,
        charDur: 0.36,
      })
      if (opened) {
        if (memSwapAt >= 0 && !scene.reducedMotion) {
          printScrambleReveal(sky, date, live - memSwapAt, live, {
            bedStart: 0,
            bedEnd: 0.1,
            start: 0.04,
            span: 0.2,
            charDur: 0.24,
            baseColor: blue,
          })
          printScrambleReveal(sky, detail, live - memSwapAt, live, {
            bedStart: 0.06,
            bedEnd: 0.2,
            start: 0.14,
            span: 0.42,
            charDur: 0.28,
          })
        } else {
          print(sky, date, 1, blue)
          print(sky, detail)
        }
      } else {
        if (memSwapAt >= 0 && !scene.reducedMotion) {
          printScrambleReveal(sky, note, live - memSwapAt, live, {
            bedStart: 0,
            bedEnd: 0.14,
            start: 0.06,
            span: 0.42,
            charDur: 0.28,
          })
        } else {
          printScrambleReveal(sky, note, intro, live, {
            bedStart: 3.82,
            bedEnd: 4.08,
            start: 4.0,
            span: 0.52,
            charDur: 0.34,
          })
        }
      }
      skip.hidden = intro >= duration
      memory.hidden = !skip.hidden || !story.revisit
    }

    function caption() {
      const lines = [
        ...headingLines,
        ...story.early,
        ...story.middle,
        ...story.later,
        ...(opened ? [story.date, ...story.detail] : story.note),
      ]
      $('#reading').textContent = lines.join('')
      $('#memory span').textContent = opened ? '返回' : story.revisit
      $<SVGSVGElement>('#memory svg').style.transform = opened ? 'scaleX(-1)' : ''
    }
    function tickLoop() {
      cancelAnimationFrame(raf)
      function frame(now: number) {
        const t = max(0, (now - start) / 1000)
        compose(t)
        raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }
    function finish() {
      const focus = document.activeElement === skip
      memSwapAt = -1
      if (scene.reducedMotion) {
        cancelAnimationFrame(raf)
        compose(duration)
      } else {
        start = performance.now() - duration * 1000
        compose(duration)
        tickLoop()
      }
      if (focus) memory.focus({ preventScroll: true })
    }
    function play() {
      cancelAnimationFrame(raf)
      opened = false
      memSwapAt = -1
      caption()
      if (scene.reducedMotion) return finish()
      start = performance.now()
      compose(0)
      tickLoop()
    }
    function setOpened(next: boolean) {
      if (opened === next && time >= duration) return
      opened = next
      caption()
      if (scene.reducedMotion) {
        memSwapAt = -1
        compose(duration)
      } else {
        if (time < duration) finish()
        memSwapAt = max(time, duration)
        compose(memSwapAt)
      }
    }
    scene.on(replay, 'click', play)
    scene.on(skip, 'click', finish)
    scene.on(memory, 'click', () => setOpened(!opened))
    scene.on(window, 'keydown', (e) => {
      if (!ready) return
      if (e.key === 'Escape' || e.key === 'ArrowRight') setOpened(false)
      if (e.key === 'ArrowLeft') setOpened(true)
    })
    scene.on(window, 'hashchange', () => {
      if (!ready) return
      layout()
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
        finish()
      }
    }
    Promise.all([...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"'))]).then(
      () => {
        if (scene.disposed) return
        layout()
        ready = true
        replay.hidden = scene.reducedMotion
        play()
      },
    )

    return {
      onMotionChange,
      redraw: () => {
        if (ready) compose(time)
      },
      getState: () => ({ ready, time, opened }),
    }
  },
}
