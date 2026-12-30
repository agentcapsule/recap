// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const clockScene: CompiledSceneDef = {
  id: '03',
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
        titleLines: ['晚上十点，', '最容易遇见你'],
        hours: [
          14, 6, 3, 0, 0, 12, 48, 62, 54, 46, 52, 40, 34, 42, 58, 64, 72, 68, 76, 94, 118, 146, 178, 133,
        ],
        night: {
          days: 9,
          latest: {
            date: '10 月 18 日',
            time: '02:14',
            lines: [
              '有 9 个夜晚，我们聊过了零点。',
              '最晚一条在 10 月 18 日 02:14，',
              '你还在给渡口的雨取名。',
            ],
            highlights: ['9', '02:14'],
          },
        },
        busiestDay: {
          date: '10 月 18 日',
          turns: 42,
          header: '10 月 18 日 · 单日最多 42 条',
          lines: ['那天，我们整理了二十几段录音。', '光是雨声，就得分清渡口和车站。'],
        },
        bands: {
          peak: {
            lines: [
              '晚上十点是你最容易出现的时候，',
              '白天的声音沉淀下来，灵感刚冒头，',
              '有 9 个夜晚还一路聊到了零点之后。',
            ],
            highlights: ['9'],
          },
          morning: {
            lines: [
              '清晨到上午，一共聊过 314 条。',
              '多半是刚出门路上冒出的零碎念头，',
              '记下几个词，留着晚上再慢慢展开。',
            ],
            highlights: ['314'],
          },
          afternoon: {
            lines: [
              '午后这一段，一共攒下 338 条对话。',
              '常在整理录音和翻资料的间隙响起，',
              '不紧不慢，帮一天的想法慢慢成形。',
            ],
            highlights: ['338'],
          },
          evening: {
            lines: [
              '天黑以后，你来得最勤，共 745 条。',
              '从 18:00 开始一路升温到晚上十点，',
              '是一天里最适合打磨文字的时段。',
            ],
            highlights: ['745', '18:00'],
          },
        },
      },
      azhou: {
        titleLines: ['下午四点，', '最容易遇见你'],
        hours: [
          38, 22, 11, 5, 0, 0, 6, 18, 44, 78, 92, 64, 32, 56, 112, 168, 196, 152, 88, 64, 84, 108, 96, 58,
        ],
        night: {
          days: 23,
          latest: {
            date: '9 月 3 日',
            time: '03:41',
            lines: [
              '有 23 个夜晚，我们聊过了零点。',
              '最晚一条在 9 月 3 日 03:41，',
              '还在查只在生产复现的超时。',
            ],
            highlights: ['23', '03:41'],
          },
        },
        busiestDay: {
          date: '8 月 27 日',
          turns: 89,
          header: '8 月 27 日 · 单日最多 89 条',
          lines: ['发布前夜，我们把 14 个边缘用例', '一条条按着清零。'],
        },
        bands: {
          peak: {
            lines: [
              '下午四点是你全天最投入的时段，',
              '14:00 到 17:00 占了近四成对话，',
              '大多数复杂问题都在这段时间收口。',
            ],
            highlights: ['14:00', '17:00'],
          },
          morning: {
            lines: [
              '09:00 前后，你常先理一遍待办，',
              '清晨到上午一共记下 302 条对话，',
              '把当天要拆的硬骨头先列成清单。',
            ],
            highlights: ['09:00', '302'],
          },
          afternoon: {
            lines: [
              '午后是你节奏最快的主场，',
              '12:00 到 17:00 累计了 716 条消息，',
              '从定位报错到改完验证，一气呵成。',
            ],
            highlights: ['12:00', '17:00', '716'],
          },
          evening: {
            lines: [
              '傍晚到夜里，一共还有 498 条对话。',
              '21:00 前后常有一波回马枪，',
              '把白天的想法复盘一轮才安心收工。',
            ],
            highlights: ['498', '21:00'],
          },
        },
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
    function hash(i) {
      i = Math.imul(i ^ (i >>> 16), 0x7feb352d)
      i = Math.imul(i ^ (i >>> 15), 0x846ca68b)
      return ((i ^ (i >>> 16)) >>> 0) / 4294967296
    }
    const pad = (n) => String(n).padStart(2, '0')
    const angleOf = (h) => (h * tau) / 24
    const angDist = (a, b) => {
      let d = abs(a - b) % tau
      return d > PI ? tau - d : d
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

    // Shared embedded ASCII glyph atlas (electric blue) + runtime monochrome ink atlas
    const masks = [document.createElement('canvas').getContext('2d', { willReadFrequently: true })]
    let pen
    const letters = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%"
    const dialHourPool = '+:-='
    const branchRootPool = '|+=:'
    const branchMidPool = '|:-+'
    const branchTipPool = ":.~'"
    const blueBranchPool = '#|+=:x'
    const blueBranchTipPool = '|!:^+'
    const handShaftPool = '|:=+'
    const hubPool = 'o+#'
    const dividerPool = ".'`:~-_^"
    const peelChars = '01122345689+/:&#=?^~'
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map((ch) => letters.indexOf(ch))
      .filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/']
      .map((ch) => letters.indexOf(ch))
      .filter((i) => i >= 0)
    const params = new URLSearchParams(__win.location.search),
      recordMode = params.has('record')
    const MEM_INTRO_CFG = { bedStart: 1.5, bedEnd: 1.88, start: 1.82, span: 0.96, charDur: 0.4 }
    const MEM_SWAP_CFG = { bedStart: 0, bedEnd: 0.16, start: 0.12, span: 0.44, charDur: 0.28 }
    const atlas = __win.__SHARED_BIRD_ATLAS__,
      AW = 22,
      AH = 30
    let inkAtlas = null

    function buildInkAtlas() {
      const c = document.createElement('canvas')
      c.width = atlas.width
      c.height = AH * 4
      const ctx = c.getContext('2d')
      const tmp = document.createElement('canvas')
      tmp.width = atlas.width
      tmp.height = AH
      const tc = tmp.getContext('2d')
      const specs = [
        { srcRow: 0, color: '#181a20' }, // band 0: crisp ink
        { srcRow: 0, color: '#555b68' }, // band 1: mid charcoal
        { srcRow: 2, color: '#101114' }, // band 2: bold deep ink
        { srcRow: 0, color: '#9aa0ac' }, // band 3: whisper ash
      ]
      specs.forEach((sp, idx) => {
        tc.clearRect(0, 0, tmp.width, AH)
        tc.globalCompositeOperation = 'source-over'
        tc.drawImage(atlas, 0, sp.srcRow * AH, atlas.width, AH, 0, 0, atlas.width, AH)
        tc.globalCompositeOperation = 'source-in'
        tc.fillStyle = sp.color
        tc.fillRect(0, 0, tmp.width, AH)
        ctx.drawImage(tmp, 0, idx * AH)
      })
      inkAtlas = c
    }

    function markAtlas(img, index, band, x, y, w, h, a) {
      if (a <= 0.015) return
      sky.globalAlpha = min(1, a)
      sky.drawImage(img, index * AW, band * AH, AW, AH, x - w * 0.5, y - h * 0.5, w, h)
    }
    function mark(index, band, x, y, w, h, a) {
      markAtlas(atlas, index, band, x, y, w, h, a)
    }
    function markChar(img, ch, band, x, y, w, h, a) {
      const idx = letters.indexOf(ch)
      markAtlas(img, idx >= 0 ? idx : abs(ch.charCodeAt(0)) % letters.length, band, x, y, w, h, a)
    }
    function markCharRot(img, ch, band, x, y, w, h, a, rad) {
      if (a <= 0.015) return
      const idx = letters.indexOf(ch)
      const k = idx >= 0 ? idx : abs(ch.charCodeAt(0)) % letters.length
      sky.save()
      sky.translate(x, y)
      sky.rotate(rad)
      sky.globalAlpha = min(1, a)
      sky.drawImage(img, k * AW, band * AH, AW, AH, -w * 0.5, -h * 0.5, w, h)
      sky.restore()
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

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const selectedStory = () => (__win.location.hash === '#azhou' ? stories.azhou : stories.xiaoman)
    let story = __ctrl.getStory('03') || selectedStory(),
      peak = 0,
      selected = 0,
      ready = false,
      busiestOpen = false
    const duration = 3.4,
      BIRD_END = 2.35
    let ratio = 1,
      c = 0,
      headY = 49,
      chartTop = 118,
      chartH = 360,
      cy = 298,
      scale = 1,
      hintY = 484,
      readoutTop = 512,
      dividerY = 570,
      bottomTop = 588,
      btnTop = 710
    let start = 0,
      time = duration,
      raf = 0,
      idleRaf = 0,
      idleClock = 0,
      scrambleRaf = 0,
      drag = false
    let dialNodes = [],
      branchNodes = [],
      handNodes = [],
      cardinalPts = [],
      hourMaxR = [],
      switchHour = -1,
      switchStart = 0,
      switchGust = []
    let handAngle = 0,
      hoverHour = -1,
      hasInteracted = false
    let memGlyphs = [],
      memSwapActive = false,
      memSwapStart = 0,
      numTarget = '',
      currentMemKey = ''
    let axisSpans = []

    const titleEl = $('#title'),
      replayBtn = $('#replay'),
      chartEl = $('#chart'),
      axisEl = $('#axis'),
      hintEl = $('#clock-hint')
    const readoutEl = $('#readout'),
      nEl = $('#n'),
      aEl = $('#a'),
      bEl = $('#b'),
      peakLabelEl = $('#peak-label'),
      peakBtnEl = $('#peak-btn')
    const memBox = $('#memory-box'),
      memNight = $('#mem-night'),
      memBusiest = $('#mem-busiest')
    const toggleBtn = null,
      liveEl = $('#live')
    const domCache = { read: -1, axis: -1, hint: -1, mem: -1, tog: -1 }

    function escapeHTML(str) {
      return String(str).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch])
    }
    function formatHighlights(line, words) {
      let out = escapeHTML(line)
      for (const w of words || []) {
        const esc = escapeHTML(w)
        if (esc) out = out.replace(esc, '<span class="em-num">' + esc + '</span>')
      }
      return out
    }

    function slotContentForHour(h) {
      if (story.hours[h] === 0) {
        const ts = pad(h) + ':00'
        return {
          key: 'zero-' + h,
          lines: [
            '一整年里，' + ts + ' 这格一直空着。',
            '没有提问，也没有提醒，',
            '这一小时被安安静静留给了休息。',
          ],
          highlights: [ts],
        }
      }
      if (h === peak && story.bands && story.bands.peak) {
        return { key: 'peak', ...story.bands.peak }
      }
      if (h <= 4) {
        if (story.night && story.night.days > 0 && story.night.latest) {
          return {
            key: 'late',
            lines: story.night.latest.lines,
            highlights: story.night.latest.highlights || [],
          }
        }
        return { key: 'late-empty', lines: ['零点到凌晨五点之间，', '屏幕一直安安静静。'], highlights: [] }
      }
      if (h <= 11 && story.bands && story.bands.morning) {
        return { key: 'morning', ...story.bands.morning }
      }
      if (h <= 17 && story.bands && story.bands.afternoon) {
        return { key: 'afternoon', ...story.bands.afternoon }
      }
      if (story.bands && story.bands.evening) {
        return { key: 'evening', ...story.bands.evening }
      }
      return {
        key: 'default',
        lines: story.night && story.night.latest ? story.night.latest.lines : [],
        highlights: [],
      }
    }

    function renderHourMemory(h, animate = false) {
      const slot = slotContentForHour(h)
      const wasBusiest = busiestOpen
      if (slot.key === currentMemKey && !wasBusiest) return
      currentMemKey = slot.key
      const footHtml =
        h === peak && story.busiestDay
          ? '<span class="busiest-footnote"><b>●</b> ' + escapeHTML(story.busiestDay.header) + '</span>'
          : ''
      memNight.innerHTML =
        slot.lines
          .map((l) => '<span class="line">' + formatHighlights(l, slot.highlights) + '</span>')
          .join('') + footHtml
      if (wasBusiest) {
        busiestOpen = false
        syncMemoryToggleUI()
      }
      measureMemoryGlyphs()
      if (animate && !motion.matches && time >= duration) {
        memSwapActive = true
        memSwapStart = idleClock
        domCache.mem = -1
      }
    }

    function buildStoryDOM() {
      peak = story.hours.indexOf(max(...story.hours))
      selected = peak
      handAngle = angleOf(selected)
      hoverHour = -1
      hasInteracted = false
      currentMemKey = ''
      hintEl.classList.remove('settled')
      domCache.hint = -1
      titleEl.innerHTML = story.titleLines.map(escapeHTML).join('<br>')
      if (story.busiestDay) {
        memBusiest.innerHTML =
          '<span class="b-head">' +
          escapeHTML(story.busiestDay.header) +
          '</span>' +
          (story.busiestDay.lines || [])
            .map((l) => '<span class="line">' + escapeHTML(l) + '</span>')
            .join('')
      } else {
        memBusiest.innerHTML = ''
      }
      busiestOpen = false
      syncMemoryToggleUI()
      renderHourMemory(selected, false)
      updateReadoutDOM(selected, true)
    }

    function syncMemoryToggleUI() {
      memNight.hidden = false
      memBusiest.hidden = true
    }

    function measureMemoryGlyphs() {
      memGlyphs = []
      const el = busiestOpen && story.busiestDay ? memBusiest : memNight
      if (!el || !ratio) return
      const sRect = $('#sheet').getBoundingClientRect()
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let node
      while ((node = walker.nextNode())) {
        const txt = node.nodeValue || ''
        const parent = node.parentElement
        if (!parent) continue
        const cs = getComputedStyle(parent)
        const size = parseFloat(cs.fontSize) || 18
        const isNum = parent.classList.contains('em-num')
        const isLit = isNum || parent.classList.contains('em') || parent.classList.contains('b-head')
        const isBold = parent.classList.contains('b-head')
        for (let i = 0; i < txt.length; i++) {
          const ch = txt[i]
          if (/\s/.test(ch)) continue
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          const r = range.getBoundingClientRect()
          if (r.width <= 0 || r.height <= 0) continue
          memGlyphs.push({
            g: ch,
            x: (r.left - sRect.left) / ratio,
            y: (r.top + r.height * 0.5 - sRect.top) / ratio,
            w: r.width / ratio,
            size,
            isNum,
            isLit,
            isBold,
            isPunct: /[，。、「」『』？！,.\s·—]/.test(ch),
          })
        }
      }
    }

    function drawMemoryScramble(tEff, live, glyphs, cfg) {
      if (motion.matches || !glyphs.length) return false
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
        const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * 0.1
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
          sky.font = g.isNum
            ? '500 ' + g.size + 'px "Archivo Expanded",sans-serif'
            : (g.isBold ? '600 ' : '400 ') + g.size + 'px "Glow Sans SC Extended","PingFang SC",sans-serif'
          sky.globalAlpha = cA
          sky.fillStyle = p < 0.7 || g.isLit ? '#244fff' : '#181a20'
          sky.fillText(g.g, g.x, g.y)
        }
      }
      sky.globalAlpha = 1
      return true
    }

    function setBusiestOpen(_open) {
      return
    }
    function _unusedBusiestOpen(open) {
      if (!story.busiestDay) return
      busiestOpen = Boolean(open)
      syncMemoryToggleUI()
      measureMemoryGlyphs()
      if (!motion.matches && time >= duration) {
        memSwapActive = true
        memSwapStart = idleClock
        domCache.mem = -1
        if (!recordMode) compose(time, idleClock, false)
      } else {
        memSwapActive = false
        domCache.mem = -1
      }
      liveEl.textContent = busiestOpen ? '已切换至单日最多：' + story.busiestDay.header : '已返回当前时段记录'
    }

    function birdXY(f) {
      const x = lerp(-56, 468, f) + 18 * sin(f * tau)
      const y = chartTop + chartH * (0.62 - 0.38 * f - 0.1 * sin(f * PI) + 0.06 * sin(f * tau - 0.4))
      return [x, y]
    }
    function birdPose(t) {
      const f = clamp(t / BIRD_END)
      const [x, y] = birdXY(f)
      const [x0, y0] = birdXY(max(0, f - 0.016)),
        [x1, y1] = birdXY(min(1, f + 0.016))
      const ang = Math.atan2(y1 - y0, x1 - x0)
      const sc = lerp(0.7, 0.5, f) + 0.05 * sin(f * PI)
      return [x, y + 2.6 * sin(t * 5.4), sc, ang, t + 0.22]
    }

    // Asymmetric living ASCII sunburst: 3 uneven radial strands per hour + detached corona sparks
    // Direction A: open-face analog 24h clock bezel + 24 clear radial hour branches + central electric-blue hand
    let dividerSlots = []
    function buildSunRays() {
      dialNodes = []
      branchNodes = []
      handNodes = []
      dividerSlots = []
      const hours = story.hours
      const peakVal = max(1, hours[peak])
      const R_DIAL = 77 * scale
      const R_START = 87 * scale
      hourMaxR = new Array(24).fill(R_DIAL + 8 * scale)

      // --- 1. Delicate circular watch bezel (24 hour seats + 24 faint half-hour dots) ---
      for (let h = 0; h < 24; h++) {
        const a = angleOf(h)
        const isCard = h % 6 === 0
        const zero = hours[h] === 0
        const id = 100 + h * 17
        const x = 195 + R_DIAL * sin(a),
          y = cy - R_DIAL * cos(a)
        dialNodes.push({
          kind: 'dialHour',
          h,
          isCardinal: isCard,
          zero,
          r: R_DIAL,
          a,
          x,
          y,
          size: (isCard ? 7.6 : 6.8) * scale,
          baseAlpha: zero ? 0.3 : isCard ? 0.7 : 0.54,
          rate: 1.4 + hash(id) * 0.7,
          phase: h * 0.31,
          id,
          dur: 0.68 + hash(id + 2) * 0.22,
          drift: (hash(id + 3) - 0.5) * 40,
          lift: 14 + hash(id + 4) * 18,
          desiredX: x,
          desiredY: y,
        })

        const ah = angleOf(h + 0.5)
        const hid = 500 + h * 19
        const hx = 195 + R_DIAL * sin(ah),
          hy = cy - R_DIAL * cos(ah)
        dialNodes.push({
          kind: 'dialDot',
          h,
          r: R_DIAL,
          a: ah,
          x: hx,
          y: hy,
          size: 4.8 * scale,
          baseAlpha: 0.3,
          rate: 1.1 + hash(hid) * 0.5,
          phase: h * 0.47,
          id: hid,
          dur: 0.66 + hash(hid + 2) * 0.2,
          drift: (hash(hid + 3) - 0.5) * 36,
          lift: 12 + hash(hid + 4) * 16,
          desiredX: hx,
          desiredY: hy,
        })
      }

      // --- 2. 24 clear radial hour branches starting outside bezel at R_START = 87*scale ---
      for (let h = 0; h < 24; h++) {
        const a = angleOf(h)
        const n = hours[h]
        if (n === 0) {
          hourMaxR[h] = R_DIAL + 8 * scale
          continue
        }
        const v = n / peakVal
        const L = (14 + 68 * pow(v, 0.84)) * scale
        const rEnd = R_START + L
        let r = R_START,
          stepIdx = 0
        while (r <= rEnd + 0.5) {
          const u = clamp((r - R_START) / max(1, L))
          const id = h * 1000 + stepIdx * 17 + 7
          const size = lerp(7.6, 5.8, u) * scale
          const baseAlpha = lerp(0.92, 0.44, pow(u, 1.15))
          const isLateTip = h <= 4 && u > 0.72
          const bx = 195 + r * sin(a),
            by = cy - r * cos(a)
          branchNodes.push({
            h,
            u,
            r,
            a,
            x: bx,
            y: by,
            size,
            baseAlpha,
            rate: 1.6 + 1.2 * hash(id + 3),
            phase: hash(id + 4) * 60,
            id,
            isSpark: false,
            isLateTip,
            dur: 0.72 + hash(id + 5) * 0.28,
            drift: (hash(id + 6) - 0.5) * 46,
            lift: 15 + hash(id + 7) * 26,
            desiredX: bx,
            desiredY: by,
          })
          r += lerp(8.2, 9.2, u) * scale
          stepIdx++
        }
        let maxR = rEnd
        if (v > 0.78) {
          const rr = rEnd + 6 * scale
          const id = h * 1000 + 700 + 23
          if (rr > maxR) maxR = rr
          const sx = 195 + rr * sin(a),
            sy = cy - rr * cos(a)
          branchNodes.push({
            h,
            u: 1.05,
            r: rr,
            a,
            x: sx,
            y: sy,
            size: 5.6 * scale,
            baseAlpha: 0.48,
            rate: 2.4 + hash(id) * 1.4,
            phase: hash(id + 2) * 60,
            id,
            isSpark: true,
            isLateTip: h <= 4,
            dur: 0.74 + hash(id + 3) * 0.26,
            drift: (hash(id + 4) - 0.5) * 50,
            lift: 18 + hash(id + 5) * 22,
            desiredX: sx,
            desiredY: sy,
          })
        }
        hourMaxR[h] = maxR
      }

      // --- 3. Central electric-blue analog clock hand ---
      const pA = angleOf(peak)
      const handSpec = [
        { role: 'hub', r: 0, size: 9.2 * scale, baseAlpha: 1 },
        { role: 'tail', r: -11 * scale, size: 6.2 * scale, baseAlpha: 0.75 },
        ...[10, 19, 28, 37, 46, 55, 64].map((rv) => ({
          role: 'shaft',
          r: rv * scale,
          size: 7.0 * scale,
          baseAlpha: 0.94,
        })),
        { role: 'tip', r: 71 * scale, size: 7.4 * scale, baseAlpha: 1 },
      ]
      handSpec.forEach((sp, i) => {
        const id = 40000 + i * 41
        const hx = 195 + sp.r * sin(pA),
          hy = cy - sp.r * cos(pA)
        handNodes.push({
          role: sp.role,
          r: sp.r,
          size: sp.size,
          baseAlpha: sp.baseAlpha,
          rate: sp.role === 'hub' ? 2.6 : 2.2 + hash(id) * 1.1,
          phase: i * 0.55,
          id,
          dur: 0.7 + hash(id + 2) * 0.22,
          drift: (hash(id + 3) - 0.5) * 36,
          lift: 16 + hash(id + 4) * 18,
          desiredX: hx,
          desiredY: hy,
        })
      })

      // --- Single-line living ASCII hairline divider beneath #readout ---
      const DIV_N = 42
      for (let col = 0; col < DIV_N; col++) {
        const u = col / (DIV_N - 1),
          x = lerp(28, 362, u),
          id = 90000 + col * 31
        dividerSlots.push({
          col,
          u,
          x,
          id,
          rate: 1.6 + 1.2 * hash(id),
          phase: hash(id + 1) * 40,
          dur: 0.7 + hash(id + 2) * 0.26,
          drift: (hash(id + 3) - 0.5) * 42,
          lift: 14 + hash(id + 4) * 22,
          desiredX: x,
          desiredY: dividerY,
        })
      }

      // Batch-quantized feather anchor sampling from real bird wing/body pixels
      const allTargets = [...dialNodes, ...branchNodes, ...handNodes, ...dividerSlots]
      const batches = new Map()
      for (const p of allTargets) {
        const xNorm = clamp((p.desiredX - 20) / 350)
        const tRaw = 0.1 + xNorm * 1.48 + hash(p.id + 31) * 0.26
        const at = round(max(0.1, min(1.98, tRaw)) * 20) / 20
        p.tStart = at
        p.arrive = min(3.08, at + p.dur)
        if (!batches.has(at)) batches.set(at, [])
        batches.get(at).push(p)
      }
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
          const trials = min(14, cells.length)
          for (let i = 0; i < trials; i++) {
            const idx = floor(hash(p.id + i * 19 + 201) * cells.length),
              c0 = cells[idx]
            const cost = Math.hypot(c0.x - p.desiredX, c0.y - p.desiredY) + hash(p.id - i * 7) * 26
            if (cost < score) {
              score = cost
              best = idx
            }
          }
          p.cell = cells[best]
        }
      }
    }

    function buildAxisDOM() {
      axisEl.replaceChildren()
      axisSpans = []
      cardinalPts = []
      const R_AXIS = 57 * scale
      // 4 clickable cardinal compass buttons (00, 06, 12, 18) inside the open white clock face
      for (const h of [0, 6, 12, 18]) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'axis-btn'
        btn.dataset.h = String(h)
        btn.setAttribute('aria-label', '跳转至 ' + pad(h) + ' 时')
        btn.textContent = pad(h)
        const a = angleOf(h)
        const lx = 195 + R_AXIS * sin(a)
        const ly = chartH / 2 - R_AXIS * cos(a)
        cardinalPts.push({ x: lx, y: cy - R_AXIS * cos(a) })
        btn.style.left = lx.toFixed(1) + 'px'
        btn.style.top = ly.toFixed(1) + 'px'
        btn.style.fontSize = (13.5 * max(0.84, min(1.04, scale + 0.04))).toFixed(1) + 'px'
        btn.addEventListener('pointerdown', (e) => e.stopPropagation())
        btn.addEventListener('click', (e) => {
          e.stopPropagation()
          if (time < duration) finish()
          selectHour(h)
        })
        axisEl.append(btn)
        axisSpans.push(btn)
      }
      syncAxisHighlight()
    }

    function syncAxisHighlight() {
      for (const sp of axisSpans) {
        const h = Number(sp.dataset.h)
        sp.classList.toggle('active', h === selected)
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

      headY = round(49 - 20 * c)
      $('header').style.top = headY + 'px'
      chartTop = round(118 - 18 * c)
      readoutTop = height - round(296 - 52 * c)
      hintY = readoutTop - round(28 - 4 * c)
      chartH = max(254, hintY - chartTop - round(6 - 2 * c))
      cy = chartTop + chartH * 0.5
      scale = min(1.06, (chartH - 8) / 352, 376 / 352)
      dividerY = readoutTop + round(58 - 8 * c)
      bottomTop = dividerY + round(18 - 4 * c)

      chartEl.style.cssText = 'top:' + chartTop + 'px;height:' + chartH + 'px'
      hintEl.style.top = hintY + 'px'
      hintEl.style.fontSize = (12.5 - 0.8 * c).toFixed(1) + 'px'
      readoutEl.style.top = readoutTop + 'px'
      $('#n').style.fontSize = (38 - 5 * c).toFixed(1) + 'px'
      $('#range').style.fontSize = (14.5 - 1.2 * c).toFixed(1) + 'px'

      const memSize = 16 - 1.2 * c,
        memLH = 1.85 - 0.16 * c
      memBox.style.cssText =
        'top:' + bottomTop + 'px;font-size:' + memSize.toFixed(1) + 'px;line-height:' + memLH.toFixed(2)
      btnTop = height - 28

      // Subtle paper dot grid, breathing gently behind the sunburst stage
      paper.clearRect(0, 0, 390, height)
      for (let y = 10; y < height; y += 12.5) {
        const glow =
          ease(chartTop - 24, chartTop + 22, y) * ease(chartTop + chartH + 24, chartTop + chartH - 22, y)
        paper.globalAlpha = 0.044 + 0.04 * glow
        paper.fillStyle = '#414854'
        paper.beginPath()
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
        paper.fill()
      }
      paper.globalAlpha = 1

      buildSunRays()
      buildAxisDOM()
      measureMemoryGlyphs()
    }

    function drawSunRays(seconds, clock) {
      const isGust = switchGust.length > 0 && seconds >= duration
      const gustAge = isGust ? idleClock - switchStart : 99
      const curA = seconds < duration ? angleOf(peak) : handAngle

      // Faint dotted hover radial guide inside the open clock face
      if (hoverHour >= 0 && hoverHour !== selected && seconds >= duration) {
        const hA = angleOf(hoverHour)
        for (const rv of [16, 27, 38, 49, 60, 68]) {
          const rr = rv * scale
          const hx = 195 + rr * sin(hA),
            hy = cy - rr * cos(hA)
          let tooClose = false
          for (const pt of cardinalPts) {
            if (Math.hypot(hx - pt.x, hy - pt.y) < 14 * scale) {
              tooClose = true
              break
            }
          }
          if (!tooClose) markChar(atlas, '.', 1, hx, hy, 4.8 * scale, 6.2 * scale, 0.18)
        }
      }

      // --- 1. Circular watch bezel (24 hour seats + 24 faint half-hour dots) ---
      for (const p of dialNodes) {
        if (seconds < p.tStart) continue
        const isSel = p.kind === 'dialHour' && p.h === selected
        const isHov = p.kind === 'dialHour' && p.h === hoverHour && !isSel
        if (seconds < p.arrive) {
          const u = (seconds - p.tStart) / p.dur
          const v = ease(-0.02, 1, u),
            bow = sin(PI * v)
          const sx = lerp(p.cell.x, p.x, v) + bow * p.drift
          const sy = lerp(p.cell.y, p.y, v) - bow * p.lift
          const ch =
            u < 0.18 ? letters[p.cell.key] : peelChars[floor(hash(p.id + floor(u * 10)) * peelChars.length)]
          const sz = lerp(4.8, p.size * 1.12, ease(0, 0.4, u))
          markChar(
            atlas,
            ch,
            isSel ? 2 : 0,
            sx,
            sy,
            sz * 0.92,
            sz * 1.18,
            ease(0, 0.08, u) * lerp(0.9, 0.7, u),
          )
          continue
        }
        const wave = 0.5 + 0.5 * sin(p.r * 0.06 - clock * 2.8 + p.phase)
        if (p.kind === 'dialDot') {
          markChar(
            inkAtlas,
            '.',
            3,
            p.x,
            p.y,
            p.size * 0.92,
            p.size * 1.16,
            p.baseAlpha * (0.85 + 0.15 * wave),
          )
          continue
        }
        if (isSel) {
          markChar(atlas, '+', 2, p.x, p.y, p.size * 1.15 * 0.94, p.size * 1.15 * 1.2, 1)
        } else if (isHov) {
          markChar(atlas, '+', 1, p.x, p.y, p.size * 1.06 * 0.94, p.size * 1.06 * 1.18, 0.72)
        } else if (p.isCardinal) {
          markChar(inkAtlas, '+', 0, p.x, p.y, p.size * 0.94, p.size * 1.18, p.baseAlpha * (0.9 + 0.1 * wave))
        } else if (p.zero) {
          markChar(inkAtlas, '.', 3, p.x, p.y, p.size * 0.88, p.size * 1.12, p.baseAlpha)
        } else {
          const tick = floor(clock * 0.7 + p.phase)
          const ch = dialHourPool[floor(hash(p.id + tick * 13) * 2) === 0 ? 2 : 1]
          markCharRot(
            inkAtlas,
            ch,
            1,
            p.x,
            p.y,
            p.size * 0.94,
            p.size * 1.18,
            p.baseAlpha * (0.88 + 0.12 * wave),
            p.a,
          )
        }
      }

      // --- 2. 24 clear outer radial hour branches (radially rotated glyphs) ---
      for (const p of branchNodes) {
        if (seconds < p.tStart) continue
        const isSel = p.h === selected
        const isHov = p.h === hoverHour && !isSel
        const wave = 0.5 + 0.5 * sin(p.r * 0.062 - clock * 3.2)
        const destR = isSel ? p.r + 2.2 * scale * wave : p.r
        const dx = 195 + destR * sin(p.a)
        const dy = cy - destR * cos(p.a)

        if (seconds < p.arrive) {
          const u = (seconds - p.tStart) / p.dur
          const v = ease(-0.02, 1, u),
            bow = sin(PI * v)
          const sx = lerp(p.cell.x, dx, v) + bow * p.drift
          const sy = lerp(p.cell.y, dy, v) - bow * p.lift
          const ch =
            u < 0.18 ? letters[p.cell.key] : peelChars[floor(hash(p.id + floor(u * 11)) * peelChars.length)]
          const sz = lerp(5.0, p.size * 1.14, ease(0, 0.4, u))
          markCharRot(
            atlas,
            ch,
            isSel ? 2 : 0,
            sx,
            sy,
            sz * 0.92,
            sz * 1.2,
            ease(0, 0.08, u) * lerp(0.94, 0.74, u),
            p.a * v,
          )
          continue
        }

        if (isSel) {
          const tick = floor(clock * (p.rate * 2.4 + 1.8) + p.phase)
          const pool = p.isSpark || p.u > 0.76 ? blueBranchTipPool : blueBranchPool
          const ch = pool[floor(hash(p.id * 89 + tick * 47) * pool.length)]
          const band = p.u < 0.72 && !p.isSpark ? 2 : 0
          const boost = 1.1 + 0.06 * wave
          markCharRot(
            atlas,
            ch,
            band,
            dx,
            dy,
            p.size * boost * 0.94,
            p.size * boost * 1.22,
            min(1, (p.isSpark ? 0.82 : 0.96) * (0.9 + 0.1 * wave)),
            p.a,
          )
        } else if (isHov) {
          const tick = floor(clock * p.rate + p.phase)
          const pool = p.isSpark || p.u > 0.75 ? branchTipPool : p.u < 0.35 ? branchRootPool : branchMidPool
          const ch = pool[floor(hash(p.id * 59 + tick * 29) * pool.length)]
          markCharRot(
            atlas,
            ch,
            1,
            dx,
            dy,
            p.size * 1.02 * 0.94,
            p.size * 1.02 * 1.2,
            p.baseAlpha * 0.72 * (0.9 + 0.1 * wave),
            p.a,
          )
        } else if (p.isLateTip) {
          const tick = floor(clock * p.rate + p.phase)
          const ch = branchTipPool[floor(hash(p.id * 41 + tick * 29) * branchTipPool.length)]
          markCharRot(
            atlas,
            ch,
            1,
            dx,
            dy,
            p.size * 0.94,
            p.size * 1.2,
            p.baseAlpha * 0.78 * (0.82 + 0.18 * wave),
            p.a,
          )
        } else {
          const tick = floor(clock * p.rate + p.phase)
          const pool = p.isSpark || p.u >= 0.75 ? branchTipPool : p.u < 0.35 ? branchRootPool : branchMidPool
          const band = p.isSpark || p.u >= 0.75 ? 3 : p.u < 0.35 ? 0 : 1
          const ch = pool[floor(hash(p.id * 73 + tick * 37) * pool.length)]
          markCharRot(
            inkAtlas,
            ch,
            band,
            dx,
            dy,
            p.size * 0.94,
            p.size * 1.2,
            p.baseAlpha * (0.88 + 0.12 * wave),
            p.a,
          )
        }
      }

      // --- 3. Central electric-blue analog clock hand ---
      for (const p of handNodes) {
        if (seconds < p.tStart) continue
        const hx = 195 + p.r * sin(curA)
        const hy = cy - p.r * cos(curA)
        if (seconds < p.arrive) {
          const u = (seconds - p.tStart) / p.dur
          const v = ease(-0.02, 1, u),
            bow = sin(PI * v)
          const sx = lerp(p.cell.x, p.desiredX, v) + bow * p.drift
          const sy = lerp(p.cell.y, p.desiredY, v) - bow * p.lift
          const ch =
            u < 0.18 ? letters[p.cell.key] : peelChars[floor(hash(p.id + floor(u * 10)) * peelChars.length)]
          const sz = lerp(5.0, p.size * 1.12, ease(0, 0.4, u))
          markChar(atlas, ch, 2, sx, sy, sz * 0.92, sz * 1.2, ease(0, 0.08, u) * lerp(0.95, 0.82, u))
          continue
        }
        const tick = floor(clock * p.rate + p.phase)
        if (p.role === 'hub') {
          const ch = hubPool[floor(hash(p.id * 31 + tick * 17) * hubPool.length)]
          const sc = 1 + 0.08 * sin(clock * 3.2)
          markChar(atlas, ch, 2, 195, cy, p.size * sc * 0.96, p.size * sc * 1.18, 1)
        } else if (p.role === 'tail') {
          markCharRot(atlas, ':', 0, hx, hy, p.size * 0.92, p.size * 1.18, 0.75, curA)
        } else {
          // Smoothly clear the 4 interior cardinal numerals (00 / 06 / 12 / 18)
          let dCard = 1e9
          for (const pt of cardinalPts) {
            const d = Math.hypot(hx - pt.x, hy - pt.y)
            if (d < dCard) dCard = d
          }
          const clearA = ease(10 * scale, 14 * scale, dCard)
          if (p.role === 'tip') {
            markCharRot(atlas, '^', 2, hx, hy, p.size * 1.04 * 0.96, p.size * 1.04 * 1.2, clearA, curA)
          } else {
            const ch = handShaftPool[floor(hash(p.id * 43 + tick * 23) * handShaftPool.length)]
            const band = tick % 3 === 0 ? 0 : 2
            markCharRot(atlas, ch, band, hx, hy, p.size * 0.92, p.size * 1.2, 0.94 * clearA, curA)
          }
        }
      }

      // Lower single-line living ASCII hairline divider beneath #readout
      for (const d of dividerSlots) {
        if (seconds < d.tStart) continue
        if (seconds < d.arrive) {
          const u = (seconds - d.tStart) / d.dur
          const v = ease(-0.02, 1, u),
            bow = sin(PI * v)
          const sx = lerp(d.cell.x, d.x, v) + bow * d.drift
          const sy = lerp(d.cell.y, dividerY, v) - bow * d.lift
          const ch =
            u < 0.18 ? letters[d.cell.key] : peelChars[floor(hash(d.id + floor(u * 10)) * peelChars.length)]
          markChar(atlas, ch, 0, sx, sy, 5.2, 6.8, ease(0, 0.08, u) * 0.76)
          continue
        }
        const tick = floor(clock * d.rate + d.phase)
        const isBlueSeg = d.u < 0.25
        const ch = isBlueSeg
          ? '-~=:/^!'[floor(hash(d.id + tick * 17) * 7)]
          : dividerPool[floor(hash(d.id + tick * 23) * dividerPool.length)]
        if (isBlueSeg)
          markChar(atlas, ch, 0, d.x, dividerY, 5.8, 7.4, 0.52 + 0.24 * sin(clock * 2.8 + d.col * 0.4))
        else markChar(inkAtlas, ch, 3, d.x, dividerY, 5.4, 7.0, 0.36 + 0.14 * hash(d.col * 19))
      }

      // --- Peak / Max dot marker directly on the clock dial ---
      if (seconds >= duration * 0.65) {
        const mAlpha = ease(duration * 0.65, duration, seconds)
        const pA = angleOf(peak)
        const rPeakTip = (hourMaxR[peak] || 140 * scale) + 9 * scale
        const mx = max(16, min(374, 195 + rPeakTip * sin(pA)))
        const my = max(chartTop + 10, min(chartTop + chartH - 10, cy - rPeakTip * cos(pA)))
        const pulseR = (5.8 + 1.6 * sin(clock * 3.0)) * scale
        sky.save()
        sky.globalAlpha = mAlpha * 0.55
        sky.strokeStyle = '#244fff'
        sky.lineWidth = 1.4
        sky.beginPath()
        sky.arc(mx, my, pulseR, 0, tau)
        sky.stroke()
        sky.globalAlpha = mAlpha
        sky.fillStyle = '#244fff'
        sky.beginPath()
        sky.arc(mx, my, 3.4 * scale, 0, tau)
        sky.fill()
        const lblSide = sin(pA) >= 0 ? 1 : -1
        const lx = max(28, min(362, mx + lblSide * 20 * scale))
        const ly = max(chartTop + 12, min(chartTop + chartH - 10, my + (cos(pA) > 0.5 ? 14 * scale : 0)))
        sky.font = '400 10.5px "Glow Sans SC Extended","PingFang SC",sans-serif'
        sky.textAlign = 'center'
        sky.textBaseline = 'middle'
        sky.fillText('最多', lx, ly)
        sky.restore()
      }
      sky.globalAlpha = 1
      // Crisp outward blue ASCII gust when switching hours
      if (isGust && gustAge < 0.46) {
        for (const g of switchGust) {
          const f = clamp((gustAge - g.t0) / g.dur)
          if (f <= 0 || f >= 1) continue
          const rr = lerp(g.r0, g.r1, ease(0, 1, f))
          const x = 195 + rr * sin(g.a),
            y = cy - rr * cos(g.a)
          markCharRot(atlas, g.ch, g.band, x, y, g.sz * 0.92, g.sz * 1.2, (1 - f) * 0.84, g.a)
        }
      }
      sky.globalAlpha = 1
    }

    function compose(seconds, clockOverride = null, snapHand = clockOverride !== null) {
      time = seconds
      const clock = clockOverride !== null ? clockOverride : idleClock
      if (snapHand) handAngle = angleOf(selected)
      if (recordMode && numTarget) {
        const elapsed = clock - switchStart
        if (elapsed >= 0 && elapsed < 0.18) {
          const f = clamp(elapsed / 0.18)
          let out = ''
          for (let i = 0; i < numTarget.length; i++) {
            out +=
              f > (i + 1) / (numTarget.length + 1)
                ? numTarget[i]
                : '#&@%0158'[floor(hash(floor(clock * 42) * 19 + i * 31) * 8)]
          }
          nEl.textContent = out
        } else if (elapsed >= 0.18 && nEl.textContent !== numTarget) {
          nEl.textContent = numTarget
        }
      }
      sky.clearRect(0, 0, 390, height)
      if (!inkAtlas) return

      drawSunRays(seconds, clock)

      // Articulated electric-blue ASCII bird sweeping across center
      if (seconds >= 0 && seconds <= BIRD_END) {
        const alpha = ease(0, 0.14, seconds) * ease(BIRD_END, BIRD_END - 0.28, seconds)
        bird(...birdPose(seconds), alpha)
      }

      const aIn = ease(0.9, 1.95, seconds)
      if (domCache.axis !== aIn) {
        axisEl.style.opacity = aIn.toFixed(3)
        domCache.axis = aIn
      }
      const hIn = ease(2.3, 3.0, seconds)
      const hOp = hasInteracted ? hIn * 0.72 : hIn * 0.9
      if (domCache.hint !== hOp) {
        hintEl.style.opacity = hOp.toFixed(3)
        domCache.hint = hOp
      }
      const rIn = ease(2.15, 2.9, seconds)
      if (domCache.read !== rIn) {
        readoutEl.style.opacity = rIn.toFixed(3)
        readoutEl.style.transform = `translateY(${((1 - rIn) * 6).toFixed(2)}px)`
        domCache.read = rIn
      }
      let memOp = 1
      if (memSwapActive) {
        const active = drawMemoryScramble(clock - memSwapStart, clock, memGlyphs, MEM_SWAP_CFG)
        if (!active) memSwapActive = false
        memOp = active ? 0 : 1
      } else if (!motion.matches && seconds < duration) {
        const active = drawMemoryScramble(seconds, clock, memGlyphs, MEM_INTRO_CFG)
        memOp = active ? 0 : 1
      }
      if (domCache.mem !== memOp) {
        memBox.style.opacity = String(memOp)
        memBox.style.transform = 'none'
        domCache.mem = memOp
      }

      /* toggle-memory removed; peak marker dot drawn directly on clock dial */
    }

    function spawnSwitchGust(h) {
      const a = angleOf(h)
      const rMax = hourMaxR[h] || 96 * scale
      switchStart = idleClock
      switchGust = []
      for (let i = 0; i < 12; i++) {
        const spread = (hash(i * 37 + h * 19) - 0.5) * 0.08
        switchGust.push({
          a: a + spread,
          r0: 77 * scale + hash(i * 17) * 8 * scale,
          r1: rMax + (10 + hash(i * 23) * 12) * scale,
          t0: hash(i * 29) * 0.06,
          dur: 0.24 + hash(i * 41) * 0.16,
          ch: blueBranchTipPool[floor(hash(i * 53 + h) * blueBranchTipPool.length)],
          band: i % 2 === 0 ? 2 : 0,
          sz: (5.8 + hash(i * 61) * 2.4) * scale,
        })
      }
    }

    function scrambleNumberTo(target) {
      cancelAnimationFrame(scrambleRaf)
      const txt = String(target)
      numTarget = txt
      if (recordMode) return
      if (motion.matches || time < duration) {
        nEl.textContent = txt
        return
      }
      const t0 = performance.now(),
        dur = 180
      function step(now) {
        const f = clamp((now - t0) / dur)
        if (f >= 1) {
          nEl.textContent = txt
          return
        }
        let out = ''
        for (let i = 0; i < txt.length; i++) {
          out +=
            f > (i + 1) / (txt.length + 1)
              ? txt[i]
              : '#&@%0158'[floor(hash(floor(now / 24) * 19 + i * 31) * 8)]
        }
        nEl.textContent = out
        scrambleRaf = requestAnimationFrame(step)
      }
      scrambleRaf = requestAnimationFrame(step)
    }

    function updateReadoutDOM(h, instant = false) {
      aEl.textContent = pad(h) + ':00'
      bEl.textContent = pad((h + 1) % 24) + ':00'
      if (instant) nEl.textContent = String(story.hours[h])
      else scrambleNumberTo(story.hours[h])
      const isPeak = h === peak
      peakLabelEl.hidden = !isPeak
      peakBtnEl.hidden = isPeak
      chartEl.setAttribute('aria-valuenow', String(h))
      chartEl.setAttribute(
        'aria-valuetext',
        h + ' 时至 ' + ((h + 1) % 24) + ' 时，共 ' + story.hours[h] + ' 条' + (isPeak ? '（全年峰值）' : ''),
      )
      syncAxisHighlight()
    }

    function selectHour(h, instant = false) {
      const nh = ((h % 24) + 24) % 24
      if (nh === selected && !instant) return
      selected = nh
      if (!instant && !hasInteracted) {
        hasInteracted = true
        hintEl.classList.add('settled')
        domCache.hint = -1
      }
      if (instant || motion.matches) handAngle = angleOf(selected)
      if (!instant && !motion.matches) spawnSwitchGust(selected)
      updateReadoutDOM(selected, instant)
      renderHourMemory(selected, !instant)
      if (motion.matches) compose(duration, 0, true)
      else if (time >= duration && !recordMode) compose(time, idleClock, false)
    }

    function startIdleLoop() {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(idleRaf)
      if (motion.matches) return
      let lastNow = performance.now()
      function tick(now) {
        const dt = min(0.05, max(0, (now - lastNow) / 1000))
        lastNow = now
        idleClock += dt
        const targetA = angleOf(selected)
        const diff = ((targetA - handAngle + PI * 3) % tau) - PI
        if (abs(diff) < 0.002) handAngle = targetA
        else handAngle += diff * min(1, dt * 16)
        compose(max(time, duration), idleClock, false)
        idleRaf = requestAnimationFrame(tick)
      }
      idleRaf = requestAnimationFrame(tick)
    }

    function finish() {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(idleRaf)
      idleClock = 0
      switchGust = []
      memSwapActive = false
      handAngle = angleOf(selected)
      domCache.mem = -1
      time = duration
      compose(duration, 0, true)
      if (!motion.matches) startIdleLoop()
    }

    function play() {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(idleRaf)
      idleClock = 0
      switchGust = []
      hoverHour = -1
      hasInteracted = false
      memSwapActive = false
      numTarget = ''
      hintEl.classList.remove('settled')
      domCache.read = domCache.axis = domCache.hint = domCache.mem = -1
      domCache.tog = null
      selected = peak
      handAngle = angleOf(selected)
      busiestOpen = false
      syncMemoryToggleUI()
      renderHourMemory(selected, false)
      updateReadoutDOM(selected, true)
      if (motion.matches) {
        finish()
        return
      }
      if (recordMode) {
        compose(0, 0, true)
        return
      }
      start = performance.now()
      compose(0, 0, true)
      function frame(now) {
        const t = (now - start) / 1000
        idleClock = t
        compose(t, t, false)
        if (t < duration) raf = requestAnimationFrame(frame)
        else startIdleLoop()
      }
      raf = requestAnimationFrame(frame)
    }

    __win.__stepFrame = (tSec, dtSec = 1 / 30) => {
      idleClock = tSec
      const targetA = angleOf(selected)
      const diff = ((targetA - handAngle + PI * 3) % tau) - PI
      if (abs(diff) < 0.002) handAngle = targetA
      else handAngle += diff * min(1, dtSec * 16)
      compose(tSec, tSec, false)
    }
    __win.__selectHour = (h) => selectHour(h, false)
    __win.__toggleMemory = (open) => setBusiestOpen(open)

    function seek(e, isDown = false) {
      const rect = chartEl.getBoundingClientRect()
      const dx = (e.clientX - rect.left) / ratio - 195
      const dy = (e.clientY - rect.top) / ratio - chartH / 2
      const r = Math.hypot(dx, dy)
      const _pA = angleOf(peak),
        _pR = (hourMaxR[peak] || 140 * scale) + 12 * scale
      if (isDown && Math.hypot(dx - _pR * sin(_pA), dy + _pR * cos(_pA)) < 22 * scale) {
        selectHour(peak)
        return
      }
      if (isDown && r < 26 * scale) {
        if (selected !== peak) selectHour(peak)
        return
      }
      if (r < 26 * scale || (!drag && r > 188 * scale)) return
      const h = (round((Math.atan2(dx, -dy) * 24) / tau) + 24) % 24
      selectHour(h)
    }

    chartEl.addEventListener('pointerdown', (e) => {
      if (time < duration) finish()
      drag = true
      chartEl.setPointerCapture(e.pointerId)
      seek(e, true)
    })
    chartEl.addEventListener('pointermove', (e) => {
      if (drag) {
        seek(e, false)
        return
      }
      if (e.pointerType !== 'touch' && time >= duration) {
        const rect = chartEl.getBoundingClientRect()
        const dx = (e.clientX - rect.left) / ratio - 195
        const dy = (e.clientY - rect.top) / ratio - chartH / 2
        const r = Math.hypot(dx, dy)
        hoverHour =
          r >= 26 * scale && r <= 188 * scale ? (round((Math.atan2(dx, -dy) * 24) / tau) + 24) % 24 : -1
      }
    })
    chartEl.addEventListener('pointerleave', () => {
      hoverHour = -1
    })
    chartEl.addEventListener('pointerup', () => {
      drag = false
    })
    chartEl.addEventListener('pointercancel', () => {
      drag = false
    })
    chartEl.addEventListener('keydown', (e) => {
      const map = {
        Home: 0,
        End: 23,
        ArrowRight: (selected + 1) % 24,
        ArrowLeft: (selected + 23) % 24,
        Enter: peak,
      }
      if (map[e.key] !== undefined) {
        e.preventDefault()
        if (time < duration) finish()
        selectHour(map[e.key])
      }
    })

    peakBtnEl.addEventListener('click', () => {
      if (time < duration) finish()
      selectHour(peak)
    })
    /* toggleBtn removed */
    replayBtn.addEventListener('click', play)
    __win.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && busiestOpen) setBusiestOpen(false)
    })
    __win.addEventListener('hashchange', () => {
      if (!ready) return
      story = selectedStory()
      buildStoryDOM()
      layout()
      play()
    })
    __win.addEventListener('resize', () => {
      if (!ready) return
      layout()
      compose(motion.matches ? duration : max(time, duration), motion.matches ? 0 : idleClock)
    })
    motion.addEventListener('change', () => {
      if (!ready) return
      replayBtn.hidden = motion.matches
      finish()
    })

    Promise.all([
      ...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"')),
      ...[500, 600].map((w) => document.fonts.load(w + ' 20px "Archivo Expanded"')),
    ]).then(() => {
      buildInkAtlas()
      buildStoryDOM()
      layout()
      ready = true
      replayBtn.hidden = motion.matches
      play()
    })

    __ctrl.registerActions({
      redraw: () => {
        if (ready && typeof compose === 'function')
          compose(motion.matches ? duration : max(time, duration), idleClock)
      },
      getState: () => ({ ready, time, selected, peak }),
    })
  },
}
