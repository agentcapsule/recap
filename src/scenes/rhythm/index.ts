import type { SceneDefinition } from '../../core/SceneTypes'
import html from './template.html?raw'
import css from './style.css?raw'

type Glyph = {
  g: string
  x: number
  y: number
  w: number
  font: string
  size: number
  color: string
  isPunct: boolean
}
type Cell = { x: number; y: number; key: number; band: number }
type Anchor = 'cell' | 'endCell' | 'catchCell' | 'release'
type DayPoint = Record<Anchor, Cell> & {
  i: number
  j: number
  n: number
  k: number
  l: number
  h: number
  r: number
  m: number
  start: number
  duration: number
  home: number
  gather: number
  takeoff: number
  drop: number
  arrive: number
  back: number
  lift: number
}

export const rhythmScene: SceneDefinition<'02'> = {
  id: '02',
  initialPhase: '',
  css,
  html,
  mount(scene) {
    const { requestAnimationFrame, cancelAnimationFrame } = scene
    const $ = scene.query
    const main = $('main'),
      sheet = $('#sheet'),
      field = $<HTMLCanvasElement>('#field').getContext('2d')!,
      sky = $<HTMLCanvasElement>('#sky').getContext('2d')!,
      type = $<HTMLCanvasElement>('#type').getContext('2d')!
    const tau = Math.PI * 2,
      { sin, cos, abs, floor, round, min, max, sqrt, pow } = Math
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
    const width = 390,
      period = 16,
      beats = 10
    let height = 844,
      dpr = 2,
      fit = 1,
      noteY = 623
    const step = 12.5,
      origin = 34
    let trim = 0,
      numberTop = 146,
      gap = 12.5,
      airTop = 358
    const unit = $('.unit'),
      metrics = $('section'),
      lines = [...scene.root.querySelectorAll<HTMLElement>('article span')]
    const tracks = Array.from({ length: 12 }, (_, i) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      $('article svg').appendChild(el)
      return el
    })
    const data = scene.story
    {
      const stSpans = scene.root.querySelectorAll<HTMLElement>('section strong')
      if (stSpans[0]) stSpans[0].textContent = String(data.sessions)
      const streakVal = typeof data.streak === 'number' ? data.streak : data.streak?.days
      if (stSpans[1]) {
        if (streakVal && streakVal > 0) {
          stSpans[1].textContent = String(streakVal)
        } else if (stSpans[1].parentElement) {
          stSpans[1].parentElement.style.display = 'none'
        }
      }
      if (Array.isArray(data.noteLines) && data.noteLines.length) {
        lines.forEach((sp, idx) => {
          const svg = sp.querySelector('i')
          sp.textContent = data.noteLines[idx] || ''
          if (svg && idx === 0) sp.appendChild(svg)
        })
      }
    }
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
    const idxOf = (ch: string) => letters.indexOf(ch)
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map(idxOf)
      .filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/'].map(idxOf).filter((i) => i >= 0)
    const articleEl = $('article'),
      waveWrap = $('article i')
    let noteGlyphs: Glyph[] = [],
      metricGlyphs: Glyph[] = [],
      unitGlyphs: Glyph[] = []
    const UNIT_CFG = { bedStart: 1.95, bedEnd: 2.18, start: 2.1, span: 0.12, charDur: 0.32 }
    const METRICS_CFG = { bedStart: 2.1, bedEnd: 2.34, start: 2.24, span: 0.46, charDur: 0.28 }
    const NOTE_CFG = { bedStart: 2.28, bedEnd: 2.56, start: 2.46, span: 0.92, charDur: 0.34 }
    function measureDomGlyphs(root: HTMLElement) {
      const out: Glyph[] = []
      if (!root || !fit) return out
      const mr = main.getBoundingClientRect()
      if (!mr.width) return out
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let node
      while ((node = walker.nextNode())) {
        const parent = node.parentElement
        if (!parent || parent.closest('svg')) continue
        const txt = node.nodeValue || ''
        const cs = getComputedStyle(parent)
        const font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily
        const size = parseFloat(cs.fontSize) || 18
        const color = cs.color || '#181a20'
        for (let i = 0; i < txt.length; i++) {
          const ch = txt[i]
          if (/\s/.test(ch)) continue
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          const r = range.getBoundingClientRect()
          if (r.width <= 0 || r.height <= 0) continue
          out.push({
            g: ch,
            x: (r.left - mr.left) / fit,
            y: (r.top + r.height * 0.5 - mr.top) / fit,
            w: r.width / fit,
            font,
            size,
            color,
            isPunct: /[，。、「」『』？！,.\s·—]/.test(ch),
          })
        }
      }
      return out
    }
    function measureScrambleGlyphs() {
      const saved = [unit, metrics, ...lines].map((el) => el.style.transform)
      ;[unit, metrics, ...lines].forEach((el) => {
        el.style.transform = 'none'
      })
      noteGlyphs = measureDomGlyphs(articleEl)
      metricGlyphs = measureDomGlyphs(metrics)
      unitGlyphs = measureDomGlyphs(unit)
      ;[unit, metrics, ...lines].forEach((el, i) => {
        el.style.transform = saved[i]
      })
    }
    function drawDomScramble(glyphs: typeof noteGlyphs, tEff: number, live: number, cfg: typeof UNIT_CFG) {
      if (scene.reducedMotion || !glyphs.length) return false
      if (tEff >= cfg.start + cfg.span + cfg.charDur + 0.08) return false
      if (tEff < cfg.bedStart) return true
      const bedA = ease(cfg.bedStart, cfg.bedEnd, tEff)
      if (bedA <= 0.01) return true
      const tickBase = floor(live * 10.5)
      const n = max(1, glyphs.length - 1)
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      for (let i = 0; i < glyphs.length; i++) {
        const g = glyphs[i]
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
          sky.font = g.font
          sky.globalAlpha = cA
          sky.fillStyle = p < 0.7 ? accent : g.color
          sky.fillText(g.g, g.x, g.y)
        }
      }
      sky.globalAlpha = 1
      return true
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
        if (p[j].length === 6) pen.bezierCurveTo(p[j][0], p[j][1], p[j][2], p[j][3], p[j][4], p[j][5])
        else if (p[j].length === 4) pen.quadraticCurveTo(p[j][0], p[j][1], p[j][2], p[j][3])
        else pen.lineTo(p[j][0], p[j][1])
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
    function bird(
      cx: number,
      cy: number,
      scale: number,
      angle: number,
      time: number,
      id: number,
      opacity = 1,
      samples: Cell[] | null = null,
    ) {
      if (samples) return __rawBird(cx, cy, scale, angle, time, id, opacity, samples)
      const adjT = time + scene.wingOffset
      if (opacity > 0.02) scene.reportBird(cx, cy, scale, angle, adjT, opacity, false)
      if (scene.suppressBird) return
      return __rawBird(cx, cy, scale, angle, adjT, id, opacity, null)
    }
    function __rawBird(
      cx: number,
      cy: number,
      scale: number,
      angle: number,
      time: number,
      id: number,
      opacity = 1,
      samples: Cell[] | null = null,
    ) {
      pen = masks[id]
      const sample = pen.canvas
      const phase = (tau * time) / period
      const beat = stroke(time)
      const flap = cos(beat),
        flex = 0.08 + (0.61 + 0.22 * cos(phase * 3)) * flap
      const tipFlex = 0.08 + (0.69 + 0.19 * cos(phase * 3)) * cos(beat - 0.63)
      const bank = 0.54 + 0.25 * sin(phase * 2) + 0.07 * cos(beat - 0.5) + 0.3 * sin(angle * angle * 0.85)
      const sz = lerp(2.84 - 0.39 * trim, 3.95 - 0.57 * trim, ease(0.48, 0.99, scale)),
        sy = sz * 1.17
      const gw = Math.ceil((224 * scale) / sz),
        gh = Math.ceil((188 * scale) / sy)
      const gx = floor(cx / sz),
        gy = floor(cy / sy)
      if (sample.width !== 2 * gw || sample.height !== 2 * gh) {
        sample.width = 2 * gw
        sample.height = 2 * gh
      } else {
        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.clearRect(0, 0, gw * 2, gh * 2)
      }
      pen.setTransform(scale / sz, 0, 0, scale / sy, gw + cx / sz - gx, gh + cy / sy - gy)
      pen.rotate(angle)
      wing(-1, flex, tipFlex, bank)
      body(6 * sin(beat - 0.5), 7 * cos(phase * 4 + id))
      wing(1, flex, tipFlex, bank)
      const pixels = pen.getImageData(0, 0, 2 * gw, 2 * gh).data
      let offset = 0
      const margin = id === 0 ? 12 : 7
      const top = 1,
        bot = height - 1

      for (let j = -gh; j < gh; j++) {
        for (let i = -gw; i < gw; i++, offset += 4) {
          const a = pixels[offset + 3] / 255,
            shade = pixels[offset] / 255
          if (a < 0.07 || shade < 0.1) continue
          const x = (gx + i + 0.5) * sz,
            y = (gy + j + 0.5) * sy
          const rand = hash(401 * (gx + i) + (gy + j) * 19087 + id * 97)
          const ink = shade * (0.76 + 0.23 * rand) + 0.1 * cos(0.09 * x + 0.04 * y - 3 * phase)
          const flicker = hash(53 * (gx + i) + 926 * (gy + j) + floor((time * 3 + rand) % (period * 3)))
          const key = min(letters.length - 1, max(0, floor((ink * 0.78 + 0.27 * flicker) * letters.length)))
          const band = ink > 0.73 ? 2 : ink < 0.45 ? 1 : 0
          const alpha =
            a * opacity * min(1, 0.02 + ink * 1.32) * ease(top, top + margin, y) * ease(bot, bot - margin, y)
          if (samples) {
            if (alpha > 0.42) samples.push({ x, y, key, band })
          } else if (alpha > 0.015) mark(key, band, x, y, sz * 1.24, sy * 1.31, alpha)
        }
      }
    }
    // Open streams drift through the same grid on either side of the print.
    function breeze(q: number, flight: number, px: number, py: number, still: number) {
      const space = noteY - airTop
      const wind = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 18]
      function strand(
        n: number,
        x1: number,
        x2: number,
        ya: number,
        yb: number,
        curve: number,
        amt: number,
        weight: number,
        wave: number,
        ratio = 1,
      ) {
        const step = 6.25,
          lo = floor(min(x1, x2) / step) - 1,
          hi = floor(max(x1, x2) / step) + 1
        for (let j = lo; j <= hi; j++) {
          let x = step * j + 3,
            u = clamp((x - x1) / (x2 - x1))
          if (x < -4 || x > 395) continue
          let env = pow(sin(u * Math.PI), 0.64)
          const y0 =
            ya +
            (yb - ya) * u +
            sin(Math.PI * u) * curve +
            wave * (0.68 * sin(q + 5 * u + n) + 0.32 * sin(q * 2 + 8 * u - n))
          const ridge = 0.5 + 0.5 * cos(1.25 * q * 4 + u * 14 + 0.6 * n)
          const spread = amt * (0.28 + 0.72 * env) * (0.81 + 0.16 * sin(11 * u + q + n) + 0.21 * ridge)
          const start = floor((y0 - spread * 1.4) / step),
            end = Math.ceil((y0 + spread * 1.4) / step)
          for (let i = start; i <= end; i++) {
            const y = i * step + 2,
              a = (y - y0) / spread
            const id = 500003 * n + j * 4517 + i * 73
            const v = hash(id + 47),
              h = hash(id + 71)
            const phase = 0.022 * x + q * 2 + 8 * h + sin(n)
            const shell = 0.5 + 0.5 * cos(2.7 * a + 6 * u + 2 * q + n)
            const shape = 0.6 * pow(max(0, 1 - abs(a)), 0.53) + 0.4 * shell
            const val = env * (1 - ease(0.6, 1.31, abs(a))) * (0.54 + 0.46 * shape)
            const power = val * (0.55 + v * 0.68 + 0.18 * cos(phase) + 0.25 * cos(7 * u + q * 2 + n))
            if (power < 0.24) continue
            let alpha = weight * clamp((power - 0.24) / 0.61) * (0.4 + 0.59 * v)
            let index =
              wind[
                min(wind.length - 1, floor(clamp(0.66 * power + 0.31 * h + 0.11 * sin(phase)) * wind.length))
              ]
            if (hash(id) > 0.37) index = hash(id + 9) < 0.45 ? 5 : 4
            if (n === 2) alpha *= ease(210, 299, x) * ease(numberTop - 3, numberTop - 36, y) * (1 - flight)
            if (n >= 5 && n < 14)
              alpha *= ease(82 - 16 * trim, 113 - 15 * trim, y) * ease(noteY - 4, noteY - 38, y)
            if (n >= 14) {
              const clear = max(
                ease(312, 365, x),
                min(ease(noteY + 55, noteY + 82, y), ease(250, 315, x)),
                ease(noteY + 125 - 11 * trim, noteY + 157 - 19 * trim, y),
              )
              alpha *= clear * ease(height - 24 + 5 * trim, height - 62 + 8 * trim, y) * 0.82
            }
            if (alpha > 0.018) mark(index, 0, x, y, 5.7 * ratio, 7.6 * ratio, alpha)
          }
        }
      }
      // The wake follows the same climb and descent as the body.
      const h = lerp(1, 0.65, flight),
        y = py + 7
      strand(2, 177, 441, 72 - 15 * trim, 59 - 12 * trim, -26, 14, 0.41, 10)
      strand(7, -123, px + 6, y + 52 * h, y + 12 * h, 19 * h, 30 * h, 0.56, 14)
      strand(8, -54, px - 9, y + 58 * h, y - 28 * h, 21 * h, 10 * h, 0.51, 10)
      strand(9, -118, px + 55, y + 57 * h, y + 87 * h, 16 * h, 21 * h, 0.44, 13)
      strand(11, px + 12, 507, y - 20 * h, y - 63 * h, -21 * h, 23 * h, 0.48, 9)
      strand(12, px + 71, 532, y - 27 * h, y - 55 * h, 1, 17 * h, 0.41, 13)
      strand(14, 177, 516, noteY + 89, noteY + 15, 16, 22, 0.45, 15)
      strand(15, 250, 520, noteY + 137, noteY + 29, 20, 41, 0.56, 15)
      strand(16, 81, 478, noteY + 185, noteY + 80, 28, 24, 0.42, 14)
    }
    // A few wind lines pass through the top right in the same character set as
    // the plumage. The gust winds down once the bird reaches the upper air.
    function gust(q: number, alpha: number) {
      if (alpha <= 0) return
      // Two travelling crests and a curl of air, drawn with type only.
      for (let layer = 0; layer < 3; layer++) {
        for (let j = 0; j < 34; j++) {
          const u = (j / 34 + (q / tau) * (layer === 1 ? 4 : 3) + 0.13 * layer) % 1
          const a = 6.0 * u - 2 * q + 0.34 * layer,
            curl = sin(PI * u)
          const x = 236 + 173 * u + cos(a) * curl * 9
          const y = 58 - 14 * trim + 9 * (layer - 1) + 15 * sin(a) + 3 * cos(2 * a - layer)
          const light = 0.45 + 0.55 * cos(7 * u - 4 * q + 0.6 * layer)
          const ink = alpha * curl ** 1.3 * (0.26 + 0.67 * light) * (0.6 + 0.38 * hash(36 * layer + j))
          const slope = cos(a) - 0.4 * sin(2 * a - layer)
          const g = abs(slope) < 0.41 ? 5 : slope > 0 ? 3 : 10
          if (ink > 0.024) mark(j % 5 === 1 ? 13 : j % 7 === 2 ? 4 : g, 0, x, y, 7.1, 9.5, ink)
        }
      }
    }
    function stroke(t: number) {
      const q = (t * tau) / period
      return beats * q + 0.72 * sin(q * 3) + 0.35 * sin(5 * q)
    }
    function passage(t: number) {
      return ease(4.87, 6.79, t) - ease(13.67, 15.96, t)
    }
    // Cubic interpolation of the flight path in page coordinates. A banking turn
    // above the total lets the bird glide from January towards December.
    const path = [
      [-0.62, 178, 450, 0.916, 0.65],
      [0, 214, 460, 1.08, -0.15],
      [1.02, 226, 450, 1.05, -0.28],
      [2.67, 232, 462, 0.918, -0.28],
      [3.96, 205, 451, 0.93, -0.19],
      [4.79, 211, 478, 0.954, -0.12],
      [5.27, 247, 453, 0.884, -0.59],
      [5.74, 266, 353, 0.742, -1.53],
      [6.23, 209, 238, 0.682, -2.23],
      [6.62, 148, 191, 0.615, -1.35],
      [7.08, 135, 182, 0.625, -0.28],
      [7.48, 151, 191, 0.68, -0.07],
      [8.3, 208, 179, 0.694, -0.19],
      [9.17, 269, 193, 0.658, -0.12],
      [10.1, 288, 190, 0.66, -0.27],
      [11.75, 244, 188, 0.7, -0.31],
      [13.12, 219, 178, 0.688, -0.19],
      [13.72, 249, 202, 0.676, 0.265],
      [14.24, 264, 265, 0.677, 1.32],
      [14.84, 199, 372, 0.78, 2.01],
      [15.38, 178, 450, 0.916, 0.65],
      [16, 214, 460, 1.08, -0.15],
      [17.02, 226, 462, 1.05, -0.28],
    ]
    function pose(t: number, clock = t): [number, number, number, number, number, number] {
      let i = 1
      while (i < path.length - 3 && path[i + 1][0] < t) i++
      const a = path[i - 1],
        b = path[i],
        c = path[i + 1],
        d = path[i + 2]
      const dt = c[0] - b[0],
        u = clamp((t - b[0]) / dt),
        w = 1 - u
      function cubic(k: number) {
        const m = (c[k] - a[k]) / (c[0] - a[0]),
          n = (d[k] - b[k]) / (d[0] - b[0])
        return lerp(b[k], c[k], u * u * (3 - 2 * u)) + dt * u * w * (w * m - u * n)
      }
      const level = passage(t),
        beat = stroke(clock)
      const y = cubic(2),
        s = cubic(3),
        x = cubic(1)
      const drift = sin(((clock - t) * tau) / period) * 8
      const cy =
        lerp(85 - 11 * trim, noteY, (y - 85) / (624 - 85)) + (12 - 4.4 * level) * cos(beat - 0.42) + drift
      return [x + drift, cy, s * (1 - 0.244 * trim), cubic(4) + 0.04 * cos(beat - 0.4), clock, 0]
    }
    const ENTRY_DUR = 0.64
    let entryElapsed = 0.64
    function air(t: number, clock: number) {
      const q = (clock * tau) / period,
        level = passage(t),
        body = pose(t, clock)
      sky.clearRect(0, 0, width, height)
      const still = ease(5.03, 5.93, t) - ease(14.72, 15.47, t)
      if (entryElapsed < ENTRY_DUR) {
        const eu = ease(0, 1, entryElapsed / ENTRY_DUR)
        const bx = lerp(-64, body[0], eu)
        const by = lerp(body[1] - 52, body[1], eu) - sin(Math.PI * eu) * 24
        const bs = lerp(0.68, body[2], eu)
        const ba = lerp(0.14, body[3], eu)
        breeze(q, level, bx, by, still * eu)
        gust(q, (1 - still) * eu)
        bird(bx, by, bs, ba, body[4], body[5])
      } else {
        breeze(q, level, body[0], body[1], still)
        gust(q, 1 - still)
        bird(...body)
      }
      sky.globalAlpha = 1
    }
    const rows = [
      '..11 ..1111.. ...1111.',
      '.111 .111111. ..11111.',
      '1111 11....11 .11.....',
      '..11 11....11 11......',
      '..11 ......11 11......',
      '..11 .....11. 1111111.',
      '..11 ....111. 111..111',
      '..11 ...111.. 11....11',
      '..11 ..111... 11....11',
      '..11 .11..... 11....11',
      '..11 11111111 .111111.',
      '..11 11111111 ..1111..',
    ]
    // One-to-one minimum-distance mapping to the supplied monthly totals.
    const slots = [
      11, 22, 41, 43, 42, 65, 88, 102, 104, 103, 20, 21, 31, 40, 51, 64, 62, 63, 75, 100, 101, 114, 115, 125,
      4, 10, 19, 30, 39, 38, 61, 74, 87, 99, 18, 29, 28, 37, 60, 73, 85, 86, 9, 17, 59, 72, 84, 98, 8, 16, 58,
      71, 83, 96, 97, 113, 112, 111, 124, 3, 27, 50, 57, 70, 82, 95, 94, 110, 122, 123, 7, 15, 49, 48, 56, 80,
      81, 121, 120, 2, 14, 36, 47, 55, 79, 93, 109, 119, 1, 13, 26, 35, 78, 77, 118, 117, 0, 6, 25, 33, 34,
      46, 53, 54, 68, 69, 76, 91, 92, 108, 107, 116, 5, 12, 24, 23, 32, 44, 45, 52, 67, 66, 90, 89, 106, 105,
    ]
    const points: DayPoint[] = [],
      targets: { r: number; m: number }[] = []
    // Month assignment and layout populate the handoff anchors before the first draw.
    const originCell = { x: 0, y: 0, key: 0, band: 0 }
    const initialAnchors = {
      cell: originCell,
      endCell: originCell,
      catchCell: originCell,
      release: originCell,
      r: 0,
      m: 0,
      gather: 0,
      takeoff: 0,
      drop: 0,
      arrive: 0,
      back: 0,
      lift: 0,
    }
    data.monthDays.forEach((d, m) => {
      for (let r = 0; r < d; r++) targets.push({ r, m })
    })
    if (data.activeDays === 126 && targets.length === 126) {
      rows.forEach((row, j) =>
        [...row.replaceAll(' ', '..')].forEach((c, i) => {
          if (c !== '1') return
          const n = points.length * 37 + 94,
            k = hash(n),
            l = hash(n + 1),
            h = hash(n + 2)
          const start = 0.23 + round(24 * ((0.6 * i) / 23 + (0.15 * j) / (rows.length - 1) + 0.25 * l)) / 20
          const duration = 1.0 + 0.31 * k + 0.1 * (1 - j / (rows.length - 1))
          points.push({
            ...initialAnchors,
            i,
            j,
            n,
            k,
            l,
            h,
            start,
            duration,
            home: period - 0.18 - round(((0.5 * i) / 23 + 0.19 * h) * 20) / 20,
          })
        }),
      )
      points.forEach((p, i) => Object.assign(p, targets[slots[i]]))
    } else {
      const DIGS: Record<string, string[]> = {
        '0': [
          '.11111.',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '.11111.',
        ],
        '1': [
          '...11..',
          '..111..',
          '.1111..',
          '...11..',
          '...11..',
          '...11..',
          '...11..',
          '...11..',
          '...11..',
          '...11..',
          '...11..',
          '.11111.',
        ],
        '2': [
          '.11111.',
          '11...11',
          '.....11',
          '.....11',
          '....11.',
          '...11..',
          '..11...',
          '.11....',
          '11.....',
          '11.....',
          '1111111',
          '1111111',
        ],
        '3': [
          '.11111.',
          '11...11',
          '.....11',
          '....11.',
          '..111..',
          '....11.',
          '.....11',
          '.....11',
          '.....11',
          '11...11',
          '11...11',
          '.11111.',
        ],
        '4': [
          '....11.',
          '...111.',
          '..1111.',
          '.11.11.',
          '11..11.',
          '11..11.',
          '1111111',
          '1111111',
          '....11.',
          '....11.',
          '....11.',
          '....11.',
        ],
        '5': [
          '1111111',
          '11.....',
          '11.....',
          '111111.',
          '.....11',
          '.....11',
          '.....11',
          '.....11',
          '.....11',
          '11...11',
          '11...11',
          '.11111.',
        ],
        '6': [
          '..1111.',
          '.11....',
          '11.....',
          '11.....',
          '111111.',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '.11111.',
        ],
        '7': [
          '1111111',
          '1111111',
          '.....11',
          '....11.',
          '...11..',
          '...11..',
          '..11...',
          '..11...',
          '.11....',
          '.11....',
          '.11....',
          '.11....',
        ],
        '8': [
          '.11111.',
          '11...11',
          '11...11',
          '11...11',
          '.11111.',
          '.11111.',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '.11111.',
        ],
        '9': [
          '.11111.',
          '11...11',
          '11...11',
          '11...11',
          '11...11',
          '.111111',
          '.....11',
          '.....11',
          '.....11',
          '....11.',
          '...11..',
          '.1111..',
        ],
      }
      const str = String(data.activeDays)
      const dynRows = Array.from({ length: 12 }, (_, r) =>
        str
          .split('')
          .map((ch) => (DIGS[ch] || DIGS['0'])[r])
          .join('.'),
      )
      const rawCells: { i: number; j: number }[] = []
      const totalCols = Math.max(1, dynRows[0].length)
      dynRows.forEach((row, j) =>
        [...row].forEach((c, i) => {
          if (c === '1') rawCells.push({ i: (i * 23) / totalCols, j })
        }),
      )
      const totalN = targets.length || 1
      for (let idx = 0; idx < totalN; idx++) {
        const cell = rawCells[Math.floor((idx * rawCells.length) / totalN)] || { i: 10, j: 5 }
        const jx = ((idx % 3) - 1) * 0.22
        const i = cell.i + jx,
          j = cell.j
        const n = idx * 37 + 94,
          k = hash(n),
          l = hash(n + 1),
          h = hash(n + 2)
        const start = 0.23 + round(24 * (0.6 * clamp(i / 23) + (0.15 * j) / 11 + 0.25 * l)) / 20
        const duration = 1.0 + 0.31 * k + 0.1 * (1 - j / 11)
        points.push({
          ...initialAnchors,
          i,
          j,
          n,
          k,
          l,
          h,
          start,
          duration,
          home: period - 0.18 - round((0.5 * clamp(i / 23) + 0.19 * h) * 20) / 20,
        })
      }
      const sortedPts = points.map((p, idx) => ({ idx, x: p.i })).sort((a, b) => a.x - b.x)
      const sortedTgt = [...targets].sort((a, b) => a.m - b.m || a.r - b.r)
      sortedPts.forEach((item, rank) => Object.assign(points[item.idx], sortedTgt[rank]))
    }
    const mx = (m: number) => 33 + (324 * m) / 11
    const charSet = '0112234567889<+*/:&#=?^~'
    const ink = '#101114',
      blue = '#1645ff',
      accent = '#244fff'
    let skyHeight = 555,
      axisY = 292,
      dx = 13.55,
      dy = 13.1,
      coarseR = 5.45
    function disk(x: number, y: number, r: number, c: string) {
      type.fillStyle = c
      type.beginPath()
      type.arc(x, y, r, 0, tau)
      type.fill()
    }
    function transfer(p: DayPoint, u: number, destX: number, destY: number, back = false) {
      const { k, l, h, n } = p,
        cell = back ? p.endCell : p.cell
      const v = ease(-0.04, 1, u),
        bow = sin(PI * v)
      const drift = (l - 0.5) * 83 - 12 + 27 * sin(PI * (1.7 * v + h)) + 22 * cos(v * PI) * k
      const sx = lerp(cell.x, destX, v) + bow * drift * (drift < 0 ? lerp(0.41, 1, ease(21, 116, destX)) : 1)
      const sy = lerp(cell.y, destY, v) - bow * (27 + 47 * h + 14 * cos(v * PI + k))
      const collapse = ease(0.61, 0.86, u)
      if (collapse < 1) {
        const c = u < 0.16 ? letters[cell.key] : charSet[floor(hash(n + floor(9 * u)) * charSet.length)]
        const z = ease(0, 0.2, u)
        type.font = 'bold ' + round(5 + z * (7.6 - 1.0 * trim)) + 'px Menlo,Consolas,monospace'
        type.globalAlpha = (1 - collapse) * (0.72 + 0.28 * z) * ease(0, 0.055, u)
        type.fillStyle = blue
        type.fillText(c, sx, sy + 0.3)
      }
      if (collapse > 0) {
        const shade = ease(0.73, 0.97, u)
        type.globalAlpha = collapse
        disk(
          sx,
          sy,
          (1.8 + (coarseR - 1.8) * collapse) * (1 + 0.11 * sin(PI * ease(0.77, 1, u))),
          'rgb(' +
            round(22 - 6 * shade) +
            ',' +
            round(69 - 52 * shade) +
            ',' +
            round(255 - 235 * shade) +
            ')',
        )
      }
      type.globalAlpha = 1
    }
    const peak = data.monthDays.indexOf(max(...data.monthDays))
    const names = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ')
    const PI = Math.PI
    let inkBottom: number,
      barTop = 315,
      barStep = 14.5,
      barBase = 539,
      radius = 5.45
    function anchors() {
      // The point for each day touches the actual printed silhouette at all four
      // handoffs. Batching to 1/30 s lets playback and scrubbing share the anchors.
      const batches = new Map<number, { p: DayPoint; key: Anchor; desired: number; side: number }[]>()
      function sample(p: DayPoint, key: Anchor, t: number, desired: number, side: number) {
        const at = round(t * 30) / 30
        if (!batches.has(at)) batches.set(at, [])
        batches.get(at)!.push({ p, key, desired, side })
        return at
      }
      for (const p of points) {
        const { i, j, k, h, l, m, r } = p
        p.start = sample(p, 'cell', p.start, 55 + 265 * ((0.6 * i) / 23 + 0.4 * h), -1)
        p.gather = sample(p, 'endCell', 5.62 + 0.48 * (1 - i / 23) + 0.19 * h, 240 + 90 * (k - 0.5), -1)
        p.takeoff = p.gather - 0.67 - 0.15 * l - 0.09 * (1 - j / 11)
        p.drop = sample(
          p,
          'release',
          7.03 + (1.74 * m) / 11 + 0.034 * r + 0.043 * l,
          mx(m) + 85 * (k - 0.5),
          1,
        )
        p.arrive = p.drop + 1.07 - 0.014 * r + 0.042 * h
        p.back = sample(p, 'catchCell', 14.12 + (0.9 * m) / 11 + 0.19 * l, 204 + 119 * (h - 0.5), 0)
        p.lift = p.back - 0.72 - 0.15 * k + (0.13 * r) / 15
      }
      for (const [t, batch] of batches) {
        const cells: Cell[] = []
        const pos = pose(t)
        bird(...pos, 1, cells)
        for (const { p, key, desired, side } of batch) {
          let best = 0,
            score = 1e5
          for (let i = 0; i < 9; i++) {
            const n = floor(hash(p.n + i + 201) * cells.length),
              c = cells[n]
            const cost = abs(c.x - desired) - 0.44 * side * (c.y - pos[1]) + hash(p.n - i * 3) * 28
            if (cost < score) {
              score = cost
              best = n
            }
          }
          p[key] = cells.splice(best, 1)[0]
        }
      }
    }
    let gridAmount = -1
    function grid(amount: number) {
      if (gridAmount === amount) return
      gridAmount = amount
      field.clearRect(0, 0, width, height)
      for (let j = -14; j < height / dy; j++) {
        const y = numberTop + j * dy
        field.globalAlpha =
          (1 - amount * 0.93 * ease(barTop - 35, barTop - 6, y) * ease(axisY + 18, axisY - 10, y)) *
          (0.047 +
            0.12 * ease(numberTop - 78, numberTop, y) * ease(inkBottom + 85, inkBottom, y) +
            0.042 * ease(barTop - 36, barTop, y) * ease(barBase + 32, barBase, y))
        for (let i = -3; i < 30; i++) diskField(origin + dx * i, y)
      }
      field.globalAlpha = 1
    }
    function diskField(x: number, y: number) {
      field.fillStyle = '#414854'
      field.beginPath()
      field.arc(x, y, 0.88, 0, tau)
      field.fill()
    }
    // Loose letters fall under gravity and a varying crosswind. They become
    // circular ink marks in the last part of the fall, stacking from the baseline.
    function rain(p: DayPoint, u: number, x: number, y: number, returning: boolean) {
      const { k, h, l, n } = p,
        source = returning ? p.catchCell : p.release
      const v = ease(-0.04, 1, u),
        bow = sin(PI * u)
      const dx = 28 * (0.55 + k) * sin(4.7 * u + 6 * l) + 30 * (h - 0.5) + 9 * cos(10 * u + 5 * h)
      const x0 = lerp(source.x, x, v)
      const px = x0 + dx * bow * ease(5, 63, min(x0, 390 - x0))
      const py = lerp(source.y, y, u * (0.29 + 0.71 * u)) - bow * (13 + 20 * h) + sin(8 * u + 4 * k) * bow * 7
      const c = ease(0.72, 0.95, u)
      if (c < 1) {
        type.globalAlpha = ease(0, 0.054, u) * (1 - c) * (0.74 + 0.26 * l)
        const size = round(4 + ease(0, 0.24, u) * (8.6 - 1.7 * trim))
        type.font = 'bold ' + size + 'px Menlo,Consolas,monospace'
        type.fillStyle = blue
        type.fillText(
          u < 0.17 ? letters[source.key] : charSet[floor(hash(n + floor(u * 9)) * charSet.length)],
          px,
          py + 0.25,
        )
      }
      if (c > 0) {
        type.globalAlpha = c
        const a = ease(0.78, 1, u)
        disk(
          px,
          py,
          lerp(1.5, radius, c),
          'rgb(19,' + round(lerp(69, 23, a)) + ',' + round(lerp(255, 28, a)) + ')',
        )
      }
      type.globalAlpha = 1
    }
    function dots(t: number, month: number, lit: number) {
      type.clearRect(0, 0, 390, height)
      type.textAlign = 'center'
      type.textBaseline = 'middle'
      const axis = ease(7.15, 8.06, t) * ease(14.39, 13.51, t)
      if (axis > 0) {
        type.fillStyle = '#434d69'
        type.beginPath()
        for (let m = 0; m < 12; m++) {
          for (let i = 0; i < 16; i++) {
            const x = mx(m),
              y = barBase - i * barStep
            type.moveTo(x + 1.45, y)
            type.arc(x, y, 1.45, 0, tau)
          }
        }
        type.globalAlpha = axis * 0.245
        type.fill()
        type.font = '500 12px Menlo,Consolas,monospace'
        for (let m = 0; m < 12; m++) {
          const unobs = Array.isArray(data.unobservedMonths) && data.unobservedMonths[m]
          const a = axis * ease(7.14 + (1.32 * m) / 11, 7.66 + (1.32 * m) / 11, t) * (unobs ? 0.34 : 1),
            on = m === month ? lit : 0
          if (on) {
            type.globalAlpha = on * a
            disk(mx(m), axisY, 12.6, accent)
          }
          type.globalAlpha = a
          type.fillStyle = on > 0.5 ? '#fff' : '#424857'
          type.fillText(String(m + 1).padStart(2, '0'), mx(m), axisY + 0.4)
        }
        type.globalAlpha = 1
      }
      for (const p of points) {
        if (t <= p.start || t >= p.back) continue
        const x = origin + p.i * dx,
          y = numberTop + p.j * dy
        if (t < p.start + p.duration) {
          transfer(p, (t - p.start) / p.duration, x, y)
          continue
        }
        if (t <= p.takeoff) {
          disk(x, y, coarseR, ink)
          continue
        }
        if (t < p.gather) {
          transfer(p, (p.gather - t) / (p.gather - p.takeoff), x, y, true)
          continue
        }
        if (t <= p.drop) continue
        const tx = mx(p.m),
          ty = barBase - p.r * barStep
        if (t < p.arrive) {
          rain(p, (t - p.drop) / (p.arrive - p.drop), tx, ty, false)
          continue
        }
        if (t > p.lift) {
          rain(p, (p.back - t) / (p.back - p.lift), tx, ty, true)
          continue
        }
        const a = month === p.m ? ease((0.43 * p.r) / 15, (0.43 * p.r) / 15 + 0.56, lit) : 0
        const color =
          a === 0
            ? ink
            : a === 1
              ? accent
              : 'rgb(' + round(16 + 20 * a) + ',' + round(17 + 62 * a) + ',' + round(20 + 235 * a) + ')'
        const bounce = sin(PI * clamp((t - p.arrive) / 0.145))
        disk(tx, ty, radius * (1 + 0.09 * bounce + 0.045 * a), color)
      }
    }
    const phrase = $('#phrase'),
      summary = $('#summary'),
      stepBtn = $('#step'),
      stepIcon = $<SVGSVGElement>('#step svg'),
      graphic = $('#graphic'),
      readout = $('#readout')
    function reveal(el: HTMLElement, a: number, dy = 0) {
      el.style.opacity = String(a)
      el.style.transform = 'translateY(' + dy * (1 - a) + 'px)'
    }
    function stage(t: number, month: number, level: number, clock: number) {
      const chart = t >= 6.32 && t < 14.4,
        selected = chart && level > 0.46
      const value = selected ? data.monthDays[month] : data.activeDays
      const title = selected ? names[month] + '月，我们聊了' : '这一年，我们聊了'
      const a = ease(5.93, 6.84, t) * ease(14.72, 13.69, t)
      const v = 1 - ease(0.24, 0.46, level) * ease(0.72, 0.46, level)
      if (phrase.textContent !== title) phrase.textContent = title
      if (summary.dataset.n !== String(value)) {
        summary.dataset.n = String(value)
        summary.innerHTML = ' <b>' + value + '</b> 天'
      }
      summary.style.color = selected ? accent : ink
      reveal(phrase, v)
      reveal(summary, a * v, 7)
      if (!scene.reducedMotion && t < 3.0 && drawDomScramble(unitGlyphs, t, clock, UNIT_CFG)) {
        unit.style.opacity = '0'
        unit.style.transform = 'none'
      } else {
        reveal(unit, ease(2.13, 2.62, t) * ease(5.22, 4.76, t), 0)
      }
      if (!scene.reducedMotion && t < 3.3 && drawDomScramble(metricGlyphs, t, clock, METRICS_CFG)) {
        metrics.style.opacity = '0'
        metrics.style.transform = 'none'
      } else {
        reveal(metrics, ease(2.33, 2.89, t) * ease(5.22, 4.7, t), 0)
      }
      if (!scene.reducedMotion && t < 4.0 && drawDomScramble(noteGlyphs, t, clock, NOTE_CFG)) {
        lines.forEach((el) => {
          el.style.opacity = '1'
          el.style.transform = 'none'
        })
        articleEl.style.color = 'transparent'
        waveWrap.style.opacity = ease(2.68, 3.08, t).toFixed(3)
      } else {
        articleEl.style.color = ''
        waveWrap.style.opacity = '1'
        lines.forEach((el, i) =>
          reveal(
            el,
            ease(2.54 + i * 0.13, 3.12 + i * 0.13, t) * ease(15.71 - 0.08 * i, 14.96 - 0.08 * i, t),
            0,
          ),
        )
      }
      const q = (clock * tau) / period
      tracks.forEach((p, i) => {
        const h =
          1.05 + 5.3 * (0.54 + 0.46 * cos(i * 0.8 - 2 * q)) * abs(sin(i * 5 + 7 * q + 1 + sin(i - 5 * q)))
        p.setAttribute('d', 'M' + (2 + 3.32 * i) + ' ' + (8 - h) + 'v' + 2 * h)
      })
      const action = chart ? '回到全年' : '查看月份'
      const _tvEl = scene.query('#toggle-view')
      if (_tvEl) {
        const _tvTxt = chart ? '← 回到全年' : '展开 12 个月 →'
        if (_tvEl.textContent !== _tvTxt) _tvEl.textContent = _tvTxt
        const _tvVis = ease(2.4, 3.0, t)
        _tvEl.style.opacity = _tvVis.toFixed(3)
        _tvEl.style.pointerEvents = _tvVis > 0.3 ? 'auto' : 'none'
      }
      if (stepBtn.title !== action) {
        stepBtn.title = action
        stepBtn.setAttribute('aria-label', action)
        graphic.setAttribute('aria-label', chart ? '选择月份，左右键查看相邻月份' : '让飞鸟展开月份图')
      }
      stepIcon.style.transform = 'rotate(' + 180 * passage(t) + 'deg)'
      graphic.style.top = (chart ? barTop - 17 : numberTop - 18) + 'px'
      graphic.style.height = (chart ? axisY - barTop + 36 : inkBottom - numberTop + 36) + 'px'
      const reading = title + value + '天。每个点是聊过的一天。'
      if (readout.textContent !== reading) readout.textContent = reading
    }
    function compose(seconds: number, auto = true) {
      const t = seconds % period,
        clock = auto ? t : wingTime
      const selected = auto ? null : manual
      const m = selected ?? peak
      const lit = selected !== null ? 1 : ease(10.23, 11.11, t) * ease(13.48, 12.98, t)
      grid(ease(6.6, 7.46, t) * ease(14.8, 13.95, t))
      air(t, clock)
      dots(t, m, lit)
      stage(t, m, lit, clock)
    }
    const query = new URLSearchParams(location.search).get('t')
    let time = query === null ? (scene.reducedMotion ? 11.75 : 0) : max(0, Number(query) || 0) % period
    let phaseMode = scene.reducedMotion ? 'settled-months' : 'intro-to-months'
    entryElapsed = scene.reducedMotion ? ENTRY_DUR : 0
    let travel: { from: number; to: number; elapsed: number; duration: number } | null = null,
      wingTime = time,
      manual = scene.reducedMotion ? peak : null,
      stopAt: number | null = 11.75,
      playing = query === null && !scene.reducedMotion,
      raf = 0,
      last: number | null = null
    let holdTimer = 0
    function draw() {
      compose(time, false)
    }
    function layout() {
      const s = getComputedStyle(scene.root)
      const vw = max(scene.width || 0, scene.root.clientWidth || 0) || 390
      const vhRaw = max(scene.height || 0, scene.root.clientHeight || 0) || 844
      const vh = vhRaw - (parseFloat(s.paddingTop) || 0) - (parseFloat(s.paddingBottom) || 0)
      if (vw < 40 || vh < 40) {
        requestAnimationFrame(layout)
        return
      }
      fit = min(vw / 390, vh / (vw / vh > 2 / 3 ? 844 : 670))
      height = min(940, vh / fit)
      trim = clamp((844 - height) / 174)
      noteY = height - 238 + 29 * trim
      airTop = 341 - 54 * trim
      numberTop = 123 - 22 * trim
      dy = 12.5 - 0.79 * trim
      dx = 12.5
      inkBottom = numberTop + 11 * dy
      coarseR = 5.18 - 0.21 * trim
      axisY = noteY - 51 + 6 * trim
      barBase = axisY - 30 + 3 * trim
      barTop = 85 - 11 * trim + (noteY - 85 + 11 * trim) * 0.435
      barStep = (barBase - barTop) / 15
      radius = min(5.73, barStep * 0.412)
      $('h1').style.top = 49 - 14 * trim + 'px'
      unit.style.top = inkBottom - 19.2 + 'px'
      metrics.style.top = airTop - 32 + 'px'
      $('article').style.fontSize = 16 - 0.6 * trim + 'px'
      $('article').style.lineHeight = String(1.85 - 0.16 * trim)
      $('footer').style.bottom = 15 - 9 * trim + 'px'
      sheet.style.width = width * fit + 'px'
      sheet.style.height = height * fit + 'px'
      main.style.transform = 'scale(' + fit + ')'
      main.style.height = height + 'px'
      $('article').style.top = noteY + 'px'
      const _ru = scene.query('#replay-unified'),
        _tv = scene.query('#toggle-view')
      if (_ru) _ru.style.top = 43 - 14 * trim + 'px'
      if (_tv) {
        const _artH = $('article').getBoundingClientRect().height / fit
        _tv.style.top = min(height - 46, round(noteY + _artH + 16 - 4 * trim)) + 'px'
      }
      dpr = min(3.5, max(2, devicePixelRatio * fit))
      ;[field, sky, type].forEach((ctx) => {
        ctx.canvas.width = round(width * dpr)
        ctx.canvas.height = round(height * dpr)
        ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0)
      })
      gridAmount = -1
      anchors()
      measureScrambleGlyphs()
      draw()
    }
    function tick(now: number) {
      if (!playing || document.hidden) return
      const dt = last === null ? 0 : min(0.09, (now - last) / 1000)
      last = now
      if (entryElapsed < ENTRY_DUR) {
        entryElapsed = min(ENTRY_DUR, entryElapsed + dt)
        wingTime = (wingTime + dt) % period
        draw()
        raf = requestAnimationFrame(tick)
        return
      }
      if (phaseMode === 'settled-months' || phaseMode === 'settled-year') {
        wingTime = (wingTime + dt) % period
      } else if (manual === null) {
        if (travel) {
          travel.elapsed += dt
          const u = clamp(travel.elapsed / travel.duration)
          time = lerp(travel.from, travel.to, ease(0, 1, u))
          if (u === 1) travel = null
        } else if (holdTimer > 0) {
          holdTimer -= dt
          wingTime = (wingTime + dt) % period
        } else {
          const prev = time
          time += dt
          if (phaseMode === 'intro-to-months' && prev < 4.0 && time >= 4.0) {
            time = 4.0
            holdTimer = 1.25
          }
          if (phaseMode === 'returning-year') {
            if (time >= period) {
              time -= period
            }
            if (prev > 13.0 && time < 4.0) {
            } else if (time >= 4.0 && time < 6.0) {
              time = 4.0
              stopAt = null
              manual = null
              phaseMode = 'settled-year'
            }
          } else if (stopAt !== null && time >= stopAt) {
            time = stopAt
            stopAt = null
            manual = peak
            phaseMode = 'settled-months'
          }
        }
        if (holdTimer <= 0) {
          time %= period
          wingTime = phaseMode === 'settled-year' || phaseMode === 'settled-months' ? wingTime : time
        }
      } else {
        wingTime = (wingTime + dt) % period
      }
      draw()
      raf = requestAnimationFrame(tick)
    }
    function run(on: boolean) {
      playing = on
      last = null
      cancelAnimationFrame(raf)
      const label = on ? '暂停' : '继续',
        btn = $('#pause')
      btn.title = label
      btn.setAttribute('aria-pressed', String(!on))
      btn.setAttribute('aria-label', label)
      if (on && !document.hidden) raf = requestAnimationFrame(tick)
    }
    function replay() {
      travel = manual = null
      holdTimer = 0
      stopAt = 11.75
      phaseMode = 'intro-to-months'
      time = wingTime = 0
      entryElapsed = 0
      if (scene.reducedMotion) {
        entryElapsed = ENTRY_DUR
        time = wingTime = 11.75
        manual = peak
        stopAt = null
        phaseMode = 'settled-months'
        run(false)
        draw()
        return
      }
      draw()
      run(true)
    }
    function glideTo(dest: number) {
      const d = dest - time
      if (d > 0.05) travel = { from: time, to: dest, elapsed: 0, duration: min(1.6, 0.22 + d * 0.34) }
    }
    function advance(toChart = time < 6.32 || time >= 14.4) {
      entryElapsed = ENTRY_DUR
      travel = null
      holdTimer = 0
      if (scene.reducedMotion) {
        manual = toChart ? peak : null
        stopAt = null
        phaseMode = toChart ? 'settled-months' : 'settled-year'
        time = wingTime = toChart ? 11.75 : 4
        run(false)
        draw()
        return
      }
      if (toChart) {
        manual = null
        phaseMode = 'going-months'
        stopAt = 11.75
        if (time < 4.62) glideTo(4.62)
        else if (time >= 11.75) time = 4.62
      } else {
        manual = null
        phaseMode = 'returning-year'
        stopAt = null
        if (time > 6.3 && time < 13.05) glideTo(13.05)
        else if (time < 6.3) {
          time = 4
          phaseMode = 'settled-year'
          draw()
          return
        }
      }
      wingTime = time
      draw()
      run(true)
    }
    function choose(m: number) {
      travel = null
      if (manual === null) {
        time = max(10.1, min(time, 13.2))
        wingTime = time
      }
      manual = m
      stopAt = null
      draw()
    }
    scene.on($('#pause'), 'click', () => run(!playing))
    scene.on($('#replay'), 'click', replay)
    scene.on(stepBtn, 'click', () => advance())
    scene.on(graphic, 'click', (e) => {
      if (!e.detail || time < 6.3) {
        advance()
        return
      }
      if (time < 9.94 || time > 13.4) return
      const x = (e.clientX - main.getBoundingClientRect().left) / fit
      choose(max(0, min(11, round((x - mx(0)) / (mx(1) - mx(0))))))
    })
    let gesture: [number, number, number] | null = null,
      muteClick = 0
    scene.on(main, 'pointerdown', (e) => {
      if (e.isPrimary) gesture = [e.clientX, e.clientY, e.pointerId]
    })
    scene.on(main, 'pointercancel', () => (gesture = null))
    scene.on(main, 'pointerup', (e) => {
      if (!gesture || gesture[2] !== e.pointerId) return
      const dx = e.clientX - gesture[0],
        dy = e.clientY - gesture[1]
      gesture = null
      if (abs(dx) > 38 && abs(dx) > 1.45 * abs(dy)) {
        muteClick = performance.now() + 330
        advance(dx < 0)
      }
    })
    scene.on($('#replay-unified'), 'click', replay)
    scene.on($('#toggle-view'), 'click', () => advance())
    scene.on(
      main,
      'click',
      (e) => {
        if (e.detail > 0 && performance.now() < muteClick) {
          e.stopPropagation()
          return
        }
      },
      true,
    )
    scene.on(window, 'keydown', (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const d = e.key === 'ArrowLeft' ? -1 : 1
        if (document.activeElement === graphic && time >= 9.9 && time < 13.6)
          choose(((manual ?? peak) + d + 12) % 12)
        else advance(d === 1)
      } else if (e.code === 'Space' && !(e.target instanceof Element && e.target.closest('button')))
        run(!playing)
      else if (e.key.toLowerCase() === 'r') replay()
      else return
      e.preventDefault()
    })
    function onMotionChange() {
      travel = manual = stopAt = null
      time = wingTime = scene.reducedMotion ? 4 : 0
      draw()
      run(!scene.reducedMotion)
    }
    scene.on(document, 'visibilitychange', () => run(playing))
    scene.on(window, 'resize', layout)
    if (document.fonts && document.fonts.ready)
      document.fonts.ready.then(() => {
        if (scene.disposed) return
        measureScrambleGlyphs()
        draw()
      })
    layout()
    run(playing)

    return {
      onMotionChange,
      redraw: () => {
        if (typeof draw === 'function') draw()
      },
      getState: () => ({
        time,
        entryElapsed,
        phaseMode,
        activeDays: data.activeDays,
        dotCount: points.length,
        barBase,
      }),
    }
  },
}
