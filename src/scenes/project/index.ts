// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const projectScene: CompiledSceneDef = {
  id: '06',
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
    // Minimal Skill JSON Schema — Agent emits only text/counts; Manuscript Page auto-generates.
    const STORIES = {
      xiaoman: {
        title: '今年，最上心的作品',
        project: '声音小书《附近》',
        days: 39,
        spanLabel: '05–11 月',
        total: 26,
        unit: '场',
        intro: {
          before: '这是今年你反复磨得最久的作品。\n点一下，陪它',
          em: '从草稿走到定稿',
          after: '。',
          cta: '开始重走一遍',
        },
        draftItems: [
          { code: '01', text: '二十几段鸟声雨声', cut: false },
          { code: '02', text: '街景封面照片', cut: true },
          { code: '03', text: '按时间排的目录', cut: false },
          { code: '04', text: '封面年份与日期', cut: true },
          { code: '05', text: '米白纸面与留白', cut: false },
        ],
        stages: [
          {
            code: '01',
            label: '起稿',
            months: '05–07 月',
            count: 7,
            cta: '划掉多余的两项',
            before: '零散的鸟声和雨声摊满一页，\n你挑出二十几段，第一次',
            em: '排出了目录',
            after: '。',
          },
          {
            code: '02',
            label: '删减',
            months: '08–09 月',
            count: 11,
            cta: '收拢成书，落印定稿',
            before: '最胶着的十一场都在做减法——\n照片和日期',
            em: '接连拿掉',
            after: '，\n不想它像过期台历。',
          },
          {
            code: '03',
            label: '印样',
            months: '10–11 月',
            count: 8,
            cta: '再从头走一遍',
            before: '你花最多力气的，不是往上加，\n而是一点点',
            em: '减到只剩真正想留下的',
            after: '。',
            summaryNote: '三十九天、二十六场对话，\n米白封面上最后只留两个字：《附近》。',
          },
        ],
      },
      azhou: {
        title: '今年，最在意的项目',
        project: '开源小工具 · Relay',
        days: 47,
        spanLabel: '03–11 月',
        total: 38,
        unit: '场',
        intro: {
          before: '这是今年你投入最深的一个项目。\n点一下，陪它',
          em: '从草稿走到开源',
          after: '。',
          cta: '开始重走一遍',
        },
        draftItems: [
          { code: '01', text: '几行替代命令脚本', cut: false },
          { code: '02', text: '多端插件扩展层', cut: true },
          { code: '03', text: '零依赖核心转发', cut: false },
          { code: '04', text: '复杂的预加载缓存', cut: true },
          { code: '05', text: '给别人用的说明文档', cut: false },
        ],
        stages: [
          {
            code: '01',
            label: '起手',
            months: '03–05 月',
            count: 11,
            cta: '推倒多余的两项',
            before: '最初只想写',
            em: '几行脚本',
            after: '，\n省掉每天重复敲的那串命令。',
          },
          {
            code: '02',
            label: '推倒',
            months: '06–08 月',
            count: 15,
            cta: '收口开源，落印定稿',
            before: '写到一半嫌太重，十五场往返里，\n你干脆把臃肿架构',
            em: '推倒重来',
            after: '。',
          },
          {
            code: '03',
            label: '落地',
            months: '09–11 月',
            count: 12,
            cta: '再从头走一遍',
            before: '你没有急着把它做大，\n反而让它',
            em: '真正跑进了别人的电脑里',
            after: '。',
            summaryNote: '四十七天、三十八个短窗口，\n从自用脚本磨成了开源工具 Relay。',
          },
        ],
      },
    }

    function buildActiveStory() {
      const isAz = __win.location.hash === '#azhou'
      const base = __ctrl.getStory('06') || (isAz ? STORIES.azhou : STORIES.xiaoman)
      const params = new URLSearchParams(__win.location.search)
      const stParam = params.get('stages')
      if (stParam === '2') {
        const s0 = base.stages[0],
          s1 = base.stages[base.stages.length - 1]
        return {
          ...base,
          stages: [
            { ...s0, code: '01', cta: '直接落印定稿' },
            { ...s1, code: '02' },
          ],
        }
      }
      if (stParam === '4') {
        const extra = isAz
          ? {
              code: '02',
              label: '拆解',
              period: '05–06 月',
              cta: '推倒多余的两项',
              before: '把重复逻辑拆成模块，\n先让核心流程',
              em: '单独跑通',
              after: '。',
            }
          : {
              code: '02',
              label: '细调',
              period: '07–08 月',
              cta: '划掉多余的两项',
              before: '给每段雨声反复校准留白，\n顺手把',
              em: '字距收窄',
              after: '。',
            }
        const s0 = base.stages[0],
          s1 = base.stages[1],
          s2 = base.stages[2]
        return {
          ...base,
          stages: [
            { ...s0, code: '01', cta: isAz ? '先拆解核心' : '先细调留白' },
            extra,
            { ...s1, code: '03' },
            { ...s2, code: '04' },
          ],
        }
      }
      return base
    }

    const tau = Math.PI * 2,
      { sin, cos, abs, floor, round, min, max, sqrt, pow, exp, atan2, PI } = Math
    const clamp = (x) => max(0, min(1, x)),
      lerp = (a, b, t) => a + (b - a) * t
    function ease(a, b, t) {
      let f = clamp((t - a) / (b - a))
      return f * f * (3 - 2 * f)
    }
    function easeOut(t) {
      let f = clamp(t)
      return 1 - pow(1 - f, 3)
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
    const masks = [document.createElement('canvas').getContext('2d', { willReadFrequently: true })]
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
      // Project shoulder, elbow and wrist separately so the primaries trail a beat.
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
    function body(twirl, tail) {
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
    function bird(cx, cy, scale, angle, time, id, opacity = 1, samples = null) {
      if (samples) return __rawBird(cx, cy, scale, angle, time, id, opacity, samples)
      const adjT = time + __ctrl.wingOffset
      if (opacity > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, opacity, false)
      if (__ctrl.suppressBird) return
      return __rawBird(cx, cy, scale, angle, adjT, id, opacity, null)
    }
    function __rawBird(cx, cy, scale, angle, time, id, opacity = 1, samples = null) {
      pen = masks[id]
      const sample = pen.canvas
      const phase = (tau * time) / period
      const beat = stroke(time)
      const flap = cos(beat),
        flex = 0.08 + (0.61 + 0.22 * cos(phase * 3)) * flap
      const tipFlex = 0.08 + (0.69 + 0.19 * cos(phase * 3)) * cos(beat - 0.63)
      const bank = 0.54 + 0.25 * sin(phase * 2) + 0.07 * cos(beat - 0.5) + 0.3 * sin(angle * angle * 0.85)
      const sz = lerp(1.54, 3.9, ease(0.22, 0.95, scale)),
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
          if (x < -sz || x > 390 + sz) continue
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

    // =====================================================================
    // Manuscript Page Glyph Pools & Constants (方向 1 · 一页稿纸的诞生)
    // =====================================================================
    const glyphPool = (str) => [...str].map((ch) => letters.indexOf(ch)).filter((i) => i >= 0)
    const draftGlyphs = glyphPool('~-=:/+?x')
    const keptGlyphs = glyphPool('=+xoHL')
    const strikeGlyphs = glyphPool('#=/-~')
    const ornamentGlyphs = glyphPool('.:~-=')
    const sparkGlyphs = glyphPool('+=xo*#/@')
    const scrambleGlyphs = glyphPool('~:/+=xo0fHLX#?sk')
    const markGlyphs = glyphPool('?:!')

    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const pad = (n) => String(n).padStart(2, '0')
    const INTRO_END = 2.75
    const BIRD_END = 1.65
    const INTRO_BED_START = 1.15
    const INTRO_BED_END = 1.45
    const INTRO_COPY_START = 1.32
    const INTRO_COPY_SPAN = 0.72
    const INTRO_CHAR_DUR = 0.34
    const SWITCH_MS_INTRO_OUT = 740
    const SWITCH_MS_BASE = 680
    const SWITCH_MS_FINAL = 760

    let story = buildActiveStory()
    let activeStage = -1,
      prevStage = -1,
      hoverPage = false
    let switchT0 = -1,
      switchProg = 1,
      switchDurMs = SWITCH_MS_BASE
    let ratio = 1,
      c = 0,
      headY = 49
    let pageRect = { x: 72, y: 186, w: 246, h: 300, cx: 195, cy: 336 }
    let introOrnY = { top: 290, bot: 510 },
      introSkyY = 195
    let introPeel = [],
      introOutSparks = [],
      strikeCrumbs = [],
      stampSparks = [],
      charMetrics = [],
      summaryCharMetrics = [],
      introCharMetrics = []
    let segFillEls = [],
      stepBtns = []
    let ready = false,
      raf = 0,
      start = 0,
      time = 0,
      settled = false
    let dragX = null,
      didSwipe = false,
      swipeTimer = 0

    const replayBtn = $('#replay'),
      frameHitEl = $('#frame-hit'),
      stepCtaEl = $('#step-cta')
    const introStageEl = $('#intro-stage'),
      introHitEl = $('#intro-hit'),
      introMetaEl = $('#intro-meta'),
      introCopyEl = $('#intro-copy')
    const projectBarEl = $('#project-bar')
    const progressWrapEl = $('#progress-wrap'),
      progressBarEl = $('#progress-bar'),
      progressStepsEl = $('#progress-steps')
    const titleEl = $('#page-title'),
      nameEl = $('#project-name'),
      metaEl = $('#project-meta')
    const countNumEl = $('#count-num'),
      countDenomEl = $('#count-denom'),
      countUnitEl = $('#count-unit')
    const storyZoneEl = $('#story-zone'),
      bodyEl = $('#stage-body'),
      summaryNoteEl = $('#summary-note')
    const actionBarEl = $('#action-bar')
    let stageActionTop = 0,
      introActionTop = 0

    const devOf = (idx) => (story.stages.length <= 1 ? 1 : idx / (story.stages.length - 1))
    const archetypeOf = (idx) => {
      const n = story.stages.length
      if (idx <= 0) return 'draft'
      if (idx >= n - 1) return 'final'
      return 'revise'
    }
    const tiltOf = (idx) => (archetypeOf(idx) === 'draft' ? -0.02 : 0)
    const foldOf = (idx) => (archetypeOf(idx) === 'draft' ? 18 : archetypeOf(idx) === 'revise' ? 11 : 0)
    const looseOf = (idx) => (archetypeOf(idx) === 'draft' ? 1 : 0)
    const getItems = () => story.items || story.draftItems || []
    const hasCuts = () =>
      typeof story.hasCuts === 'boolean' ? story.hasCuts : getItems().some((it) => it.cut)
    const stagePeriod = (st) => st.period || st.months || ''
    const projectSpan = () => story.span || story.spanLabel || ''
    const DRAFT_INDENTS = [-3, 4, -2, 5, -1]
    function cutStageOf(itemIdx) {
      const items = getItems()
      if (!items[itemIdx] || !items[itemIdx].cut) return Infinity
      const n = story.stages.length
      const revCount = max(1, n - 2)
      let cutRank = 0
      for (let i = 0; i < itemIdx; i++) if (items[i].cut) cutRank++
      if (revCount === 1) return 1
      return 1 + min(revCount - 1, cutRank)
    }
    function keptCountAt(stageIdx) {
      const items = getItems()
      let kept = 0
      for (let i = 0; i < items.length; i++) {
        if (cutStageOf(i) > stageIdx) kept++
      }
      return kept
    }
    function totalCutCount() {
      return getItems().filter((it) => it.cut).length
    }

    // 100% Skill-generic finished cover title splitter
    function splitProjectTitle(project) {
      const str = String(project || '').trim()
      const mBook = str.match(/^(.*?)([《「『][^》」』]+[》」』])$/)
      if (mBook) return { sub: mBook[1].trim(), main: mBook[2].trim() }
      const mSep = str.match(/^(.+?)\s*[·•—\-]\s*(.+)$/)
      if (mSep) return { sub: mSep[1].trim(), main: mSep[2].trim() }
      return { sub: '', main: str }
    }

    // =====================================================================
    // Copy + Weighted Progress + CTA + 07-style Electric-Blue ASCII Scramble
    // =====================================================================
    function appendCharSpans(container, text, isEm) {
      const lines = text.split('\n')
      lines.forEach((ln, li) => {
        if (li > 0) container.append(document.createElement('br'))
        for (const ch of [...ln]) {
          const sp = document.createElement('span')
          sp.className = isEm ? 'ch em' : 'ch'
          sp.textContent = ch
          container.append(sp)
        }
      })
    }

    function updateStepCta() {
      if (activeStage < 0) {
        const label = (story.intro && story.intro.cta) || '开始重走一遍'
        stepCtaEl.innerHTML = label + ' <span class="cta-arr">›</span>'
        stepCtaEl.setAttribute('aria-label', label)
        introHitEl.setAttribute('aria-label', label)
        return
      }
      const n = story.stages.length
      const st = story.stages[activeStage]
      const isFinal = activeStage >= n - 1
      const label = st.cta || (isFinal ? '再从头走一遍' : '下一步')
      const arr = isFinal ? '↺' : '›'
      stepCtaEl.innerHTML = label + ' <span class="cta-arr">' + arr + '</span>'
      stepCtaEl.setAttribute('aria-label', label)
      frameHitEl.setAttribute('aria-label', '稿纸，当前 ' + st.code + ' ' + st.label + '，' + label)
    }

    function renderCopy() {
      const n = story.stages.length
      const isIntro = activeStage < 0
      const idx = isIntro ? 0 : max(0, min(n - 1, activeStage))
      const st = story.stages[idx]
      const isFinal = !isIntro && idx >= n - 1
      titleEl.textContent = story.title || '今年，最在意的项目'
      nameEl.textContent = story.project
      metaEl.textContent = projectSpan()
      countNumEl.textContent = pad(idx + 1)
      countDenomEl.textContent = '/' + pad(n)
      countUnitEl.textContent = '步'
      countNumEl.classList.toggle('is-final', isFinal)

      // Intro Gate copy (no fake days/session counts; auto-generated from project + span + stamp)
      const stampWord = String(story.stamp || '成形')
      const noun = (story.title || '').includes('作品') ? '作品' : '项目'
      const defaultIntro = {
        before: '这是今年你投入最深的' + noun + '。\n点一下，陪它',
        em: hasCuts() ? '从草稿走到' + stampWord : '一步步走向' + stampWord,
        after: '。',
        cta: '开始重走一遍',
      }
      const intro = story.intro || defaultIntro
      introStageEl.hidden = false
      introStageEl.style.display = ''
      introMetaEl.textContent = projectSpan() ? story.project + ' · ' + projectSpan() : story.project
      introCopyEl.replaceChildren()
      appendCharSpans(introCopyEl, intro.before, false)
      if (intro.em) appendCharSpans(introCopyEl, intro.em, true)
      if (intro.after) appendCharSpans(introCopyEl, intro.after, false)

      // Journey stage copy
      bodyEl.replaceChildren()
      appendCharSpans(bodyEl, st.before, false)
      if (st.em) appendCharSpans(bodyEl, st.em, true)
      if (st.after) appendCharSpans(bodyEl, st.after, false)

      if (isFinal && st.summaryNote) {
        summaryNoteEl.replaceChildren()
        appendCharSpans(summaryNoteEl, st.summaryNote, false)
        summaryNoteEl.hidden = false
      } else {
        summaryNoteEl.replaceChildren()
        summaryNoteEl.hidden = true
        summaryNoteEl.style.opacity = '0'
      }

      introStageEl.setAttribute('aria-hidden', String(!isIntro))
      introStageEl.style.pointerEvents = isIntro ? 'auto' : 'none'
      introHitEl.style.pointerEvents = isIntro ? 'auto' : 'none'
      projectBarEl.setAttribute('aria-hidden', String(isIntro))
      projectBarEl.style.pointerEvents = isIntro ? 'none' : 'auto'
      frameHitEl.setAttribute('aria-hidden', String(isIntro))
      frameHitEl.style.pointerEvents = isIntro ? 'none' : 'auto'
      progressWrapEl.setAttribute('aria-hidden', String(isIntro))
      progressWrapEl.style.pointerEvents = isIntro ? 'none' : 'auto'
      storyZoneEl.setAttribute('aria-hidden', String(isIntro))
      storyZoneEl.style.pointerEvents = isIntro ? 'none' : 'auto'
      if (stageActionTop || introActionTop) {
        actionBarEl.style.top = (isIntro ? introActionTop : stageActionTop) + 'px'
      }

      if (isIntro) {
        $('#reading').textContent =
          (story.title || '今年，最在意的项目') +
          '。' +
          story.project +
          (projectSpan() ? '，' + projectSpan() : '') +
          '。' +
          (intro.before + (intro.em || '') + (intro.after || '')).replace(/\n/g, '')
      } else {
        $('#reading').textContent =
          (story.title || '今年，最在意的项目') +
          '。' +
          story.project +
          '，' +
          projectSpan() +
          '。第 ' +
          (idx + 1) +
          '/' +
          n +
          ' 步：' +
          st.code +
          ' ' +
          st.label +
          '（' +
          stagePeriod(st) +
          '）。' +
          (st.before + (st.em || '') + (st.after || '')).replace(/\n/g, '') +
          (isFinal && st.summaryNote ? ' ' + st.summaryNote : '')
      }
      updateStepCta()
    }

    function measureIntroChars() {
      const sr = $('#sheet').getBoundingClientRect(),
        s = ratio || 1
      const spans = [...introCopyEl.querySelectorAll('.ch')]
      introCharMetrics = spans.map((el, i) => {
        const r = el.getBoundingClientRect()
        const isEm = el.classList.contains('em')
        const isPunct = /[，。、「」『』？！,.\s·—《》：]/.test(el.textContent || '')
        const u = spans.length > 1 ? i / (spans.length - 1) : 0
        return {
          el,
          isEm,
          isPunct,
          cx: (r.left - sr.left) / s + r.width / s / 2,
          cy: (r.top - sr.top) / s + r.height / s / 2,
          u,
          vis: -1,
        }
      })
      const mR = introMetaEl.getBoundingClientRect()
      const cR = introCopyEl.getBoundingClientRect()
      const hdrBot = $('header').getBoundingClientRect().bottom
      const actTop = actionBarEl.getBoundingClientRect().top
      const minTop = (hdrBot - sr.top) / s + 16
      const maxBot = (actTop - sr.top) / s - 16
      const _maxOrnBot = introActionTop ? min(maxBot, introActionTop - 16) : maxBot
      introOrnY = {
        top: max(minTop, round((mR.top - sr.top) / s - 22)),
        bot: min(_maxOrnBot, round((cR.bottom - sr.top) / s + 22)),
      }
      introSkyY = max(
        round((hdrBot - sr.top) / s + 44),
        min(round(introOrnY.top - 48), round((mR.top - sr.top) / s - 66)),
      )
    }

    function buildIntroOutSparks() {
      introOutSparks = []
      const cx = 195,
        cy = round((introOrnY.top + introOrnY.bot) / 2)
      for (let i = 0; i < 24; i++) {
        const t0 = 0.04 + (i / 23) * 0.24
        const tx = pageRect.x + 22 + hash(i * 53 + 17) * (pageRect.w - 44)
        const ty = pageRect.y + 30 + hash(i * 71 + 9) * (pageRect.h - 60)
        const ang = (i / 24) * tau
        introOutSparks.push({
          t0,
          t1: min(0.76, t0 + 0.36 + hash(i * 19 + 5) * 0.14),
          sx: cx + cos(ang) * lerp(18, 92, hash(i * 29)),
          sy: cy + sin(ang) * lerp(12, 42, hash(i * 37)),
          tx,
          ty,
          key: scrambleGlyphs[floor(hash(i * 61 + 11) * scrambleGlyphs.length)] || 0,
          band: i % 3 === 0 ? 2 : 1,
          sz: lerp(6.8, 10.6, hash(i * 23 + 3)),
        })
      }
    }

    function measureBodyChars() {
      const sr = $('#sheet').getBoundingClientRect(),
        s = ratio || 1
      const spans = [...bodyEl.querySelectorAll('.ch')]
      charMetrics = spans.map((el, i) => {
        const r = el.getBoundingClientRect()
        const isEm = el.classList.contains('em')
        const isPunct = /[，。、「」『』？！,.\s·—《》：]/.test(el.textContent || '')
        const u = spans.length > 1 ? i / (spans.length - 1) : 0
        const swStart = u * 0.34 + (hash(i * 37 + activeStage * 13 + 11) - 0.5) * 0.06
        const swLock = min(0.94, max(swStart + 0.14, swStart + (isEm ? 0.34 : 0.26)))
        return {
          el,
          isEm,
          isPunct,
          cx: (r.left - sr.left) / s + r.width / s / 2,
          cy: (r.top - sr.top) / s + r.height / s / 2,
          u,
          swStart: max(0, swStart),
          swLock,
          vis: -1,
        }
      })
      if (!summaryNoteEl.hidden) {
        const nSpans = [...summaryNoteEl.querySelectorAll('.ch')]
        summaryCharMetrics = nSpans.map((el, i) => {
          const r = el.getBoundingClientRect()
          const isPunct = /[，。、「」『』？！,.\s·—《》：]/.test(el.textContent || '')
          const u = nSpans.length > 1 ? i / (nSpans.length - 1) : 0
          const swStart = 0.42 + u * 0.28 + (hash(i * 41 + 19) - 0.5) * 0.05
          const swLock = min(0.98, max(swStart + 0.14, swStart + 0.22))
          return {
            el,
            isPunct,
            cx: (r.left - sr.left) / s + r.width / s / 2,
            cy: (r.top - sr.top) / s + r.height / s / 2,
            swStart: max(0.36, swStart),
            swLock,
            vis: -1,
          }
        })
      } else {
        summaryCharMetrics = []
      }
    }

    function buildProgress() {
      progressBarEl.replaceChildren()
      progressStepsEl.replaceChildren()
      segFillEls = []
      stepBtns = []
      story.stages.forEach((st, i) => {
        const seg = document.createElement('div')
        seg.className = 'seg'
        seg.style.flex = '1 1 0'
        const fill = document.createElement('div')
        fill.className = 'seg-fill'
        seg.append(fill)
        progressBarEl.append(seg)
        segFillEls.push(fill)

        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'step-btn'
        b.setAttribute('role', 'tab')
        const periodTxt = stagePeriod(st)
        b.innerHTML =
          '<span class="step-top"><span class="step-code">' +
          st.code +
          '</span><span class="step-lbl">' +
          st.label +
          '</span></span><span class="step-cnt">' +
          periodTxt +
          '</span>'
        b.setAttribute('aria-label', st.code + ' ' + st.label + '，' + periodTxt)
        b.onclick = () => selectStage(i)
        progressStepsEl.append(b)
        stepBtns.push(b)
      })
      syncProgress(INTRO_END, true, false)
    }

    function syncProgress(seconds, isSettledNow, isSwitching) {
      for (let i = 0; i < segFillEls.length; i++) {
        let pct = 0
        if (activeStage < 0) {
          pct = 0
        } else if (i < activeStage) {
          pct = 100
        } else if (i === activeStage) {
          if (motion.matches) pct = 100
          else if (prevStage < 0 && isSwitching) pct = easeOut(clamp((switchProg - 0.18) / 0.72)) * 100
          else if (isSwitching && activeStage > prevStage) pct = easeOut(switchProg) * 100
          else pct = 100
        }
        segFillEls[i].style.width = pct.toFixed(2) + '%'
      }
      for (let i = 0; i < stepBtns.length; i++) {
        const state =
          activeStage < 0 ? 'future' : i < activeStage ? 'done' : i === activeStage ? 'active' : 'future'
        stepBtns[i].dataset.state = state
        stepBtns[i].setAttribute('aria-selected', String(i === activeStage))
      }
    }

    // =====================================================================
    // Pure 2D Physical Manuscript Page Renderer (稿纸演进 -> 删改/推进 -> 落印)
    // =====================================================================
    function itemRowGeom(x, y, w, h) {
      const topY = y + round(h * 0.34)
      const botY = y + round(h * 0.8)
      const n = max(1, getItems().length)
      const gapY = n > 1 ? (botY - topY) / (n - 1) : 0
      return { topY, gapY, alignX: x + 22 }
    }

    function computeItemFontSize(w) {
      const items = getItems()
      let sz = min(13.8, max(10.5, round(w * 0.056 * 10) / 10))
      const maxTW = w - 62
      while (sz > 9.5) {
        sky.font = '400 ' + sz + 'px "Glow Sans SC Extended", "PingFang SC", sans-serif'
        let widest = 0
        for (const it of items) {
          const tw = sky.measureText(it.text).width
          if (tw > widest) widest = tw
        }
        if (widest <= maxTW) break
        sz -= 0.5
      }
      return sz
    }

    function buildIntroPeel() {
      introPeel = []
      const N = 26
      for (let i = 0; i < N; i++) {
        const t0 = 0.18 + (i / (N - 1)) * 1.05
        const [bx, by] = birdPose(t0)
        const tx = 66 + hash(i * 41 + 7) * 258
        const ty = introOrnY.top + hash(i * 59 + 13) * max(40, introOrnY.bot - introOrnY.top)
        introPeel.push({
          t0,
          t1: t0 + 0.48 + hash(i * 19 + 3) * 0.24,
          sx: bx + (hash(i * 23) - 0.5) * 16,
          sy: by + (hash(i * 29) - 0.5) * 12,
          tx,
          ty,
          key: draftGlyphs[floor(hash(i * 61 + 5) * draftGlyphs.length)] || 0,
          band: i % 3 === 0 ? 2 : 1,
          sz: lerp(6.6, 10.0, hash(i * 17 + 11)),
        })
      }
    }

    function buildStrikeCrumbs(stageIdx) {
      strikeCrumbs = []
      const items = getItems()
      const { x, y, w, h } = pageRect
      const { topY, gapY, alignX } = itemRowGeom(x, y, w, h)
      const fsz = computeItemFontSize(w)
      sky.font = '400 ' + fsz + 'px "Glow Sans SC Extended", "PingFang SC", sans-serif'
      const newlyCut = []
      items.forEach((it, idx) => {
        if (cutStageOf(idx) === stageIdx) newlyCut.push({ it, idx })
      })
      let k = 0
      newlyCut.forEach(({ it, idx }, orderIdx) => {
        const ly = topY + idx * gapY
        const tx0 = alignX + 26
        const tw = sky.measureText(it.text).width
        const per = 12
        for (let j = 0; j < per; j++) {
          const u = hash(k * 31 + idx * 17 + 3)
          strikeCrumbs.push({
            t0: 0.14 + orderIdx * 0.14 + u * 0.14,
            t1: 0.64 + u * 0.34,
            sx: tx0 + u * tw,
            sy: ly + (hash(k * 43) - 0.5) * 7,
            vx: lerp(26, 70, hash(k * 53 + 7)),
            vy: lerp(-22, 30, hash(k * 61 + 11)),
            key: strikeGlyphs[floor(hash(k * 71 + 5) * strikeGlyphs.length)] || 0,
            band: k % 3 === 0 ? 2 : 0,
            sz: lerp(6.6, 10.0, hash(k * 19 + 3)),
          })
          k++
        }
      })
    }

    function buildStampSparks() {
      stampSparks = []
      const scx = pageRect.x + pageRect.w - 46
      const scy = pageRect.y + pageRect.h - 48
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * tau + (hash(i * 19) - 0.5) * 0.22
        const dist = lerp(28, 62, hash(i * 31 + 7))
        stampSparks.push({
          ang,
          dist,
          cx: scx,
          cy: scy,
          key: sparkGlyphs[floor(hash(i * 41 + 13) * sparkGlyphs.length)] || 0,
          band: i % 3 === 0 ? 2 : 1,
          sz: lerp(6.6, 10.2, hash(i * 23 + 5)),
        })
      }
    }

    function birdXY(f) {
      const x = lerp(-44, 436, f)
      const y = introSkyY + sin(f * PI * 2.1) * 11
      return [x, y]
    }

    function birdPose(t) {
      const f = clamp(t / BIRD_END)
      const [x, y] = birdXY(f)
      const [x0, y0] = birdXY(max(0, f - 0.015)),
        [x1, y1] = birdXY(min(1, f + 0.015))
      const ang = atan2(y1 - y0, x1 - x0) * 0.65
      const sc = lerp(0.36, 0.42, sin(f * PI)) * (1 - 0.1 * c)
      return [x, y + 1.8 * sin(t * 5.2), sc, ang, t + 0.24]
    }

    // Helper to trace a rectangle with folded top-right dog-ear corner
    function traceFoldedRect(ctx, x, y, w, h, fold) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + w - fold, y)
      if (fold > 0.5) {
        ctx.lineTo(x + w, y + fold)
      }
      ctx.lineTo(x + w, y + h)
      ctx.lineTo(x, y + h)
      ctx.closePath()
    }

    function drawDogEarFlap(ctx, x, y, w, fold, alpha) {
      if (fold <= 0.8 || alpha <= 0.01) return
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.moveTo(x + w - fold, y)
      ctx.lineTo(x + w - fold, y + fold)
      ctx.lineTo(x + w, y + fold)
      ctx.closePath()
      ctx.fillStyle = '#eef2ff'
      ctx.fill()
      ctx.strokeStyle = 'rgba(36,79,255,0.42)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.restore()
    }

    // Offset electric-blue halftone dot-matrix shadow behind manuscript sheet
    function drawHalftoneShadow(x, y, w, h, fold, dev, alphaMult) {
      if (alphaMult <= 0.01) return
      const ox = x + 9,
        oy = y + 10
      sky.save()
      traceFoldedRect(sky, ox, oy, w, h, fold)
      sky.fillStyle = 'rgba(36,79,255,' + (lerp(0.075, 0.145, dev) * alphaMult).toFixed(4) + ')'
      sky.fill()
      sky.clip()
      sky.fillStyle = 'rgba(36,79,255,' + (lerp(0.2, 0.3, dev) * alphaMult).toFixed(4) + ')'
      sky.beginPath()
      for (let py = oy + 3; py < oy + h; py += 6) {
        for (let px = ox + 3; px < ox + w; px += 6) {
          sky.moveTo(px + 1.0, py)
          sky.arc(px, py, 1.0, 0, tau)
        }
      }
      sky.fill()
      sky.restore()
    }

    // Draw skewed loose draft sheets underneath (fade/slide out after draft stage)
    function drawUnderSheets(cx, cy, w, h, looseWeight, alphaMult) {
      if (looseWeight <= 0.02 || alphaMult <= 0.01) return
      const sheets = [
        { ang: -0.058, ox: -10, oy: 5, fill: 'rgba(244,247,255,0.92)', stroke: 'rgba(36,79,255,0.28)' },
        { ang: 0.044, ox: 9, oy: 7, fill: 'rgba(249,250,255,0.95)', stroke: 'rgba(36,79,255,0.24)' },
      ]
      for (const sh of sheets) {
        const slide = (1 - looseWeight) * 28
        sky.save()
        sky.translate(cx + sh.ox * looseWeight + (sh.ox < 0 ? -slide : slide), cy + sh.oy)
        sky.rotate(sh.ang * (0.4 + 0.6 * looseWeight))
        sky.globalAlpha = looseWeight * alphaMult
        sky.fillStyle = sh.fill
        sky.strokeStyle = sh.stroke
        sky.lineWidth = 1
        sky.fillRect(-w / 2, -h / 2, w, h)
        sky.strokeRect(-w / 2, -h / 2, w, h)
        sky.restore()
      }
    }

    // Draw the core manuscript interior based on archetype: draft | revise | final
    // Unified manuscript catalog interior: Draft -> Revise -> Converge to Final
    function drawCatalogInterior(x, y, w, h, clock, alphaMult, stageIdx, opts = {}) {
      const items = getItems()
      const cutMode = hasCuts()
      const { topY, gapY, alignX } = itemRowGeom(x, y, w, h)
      const fsz = computeItemFontSize(w)
      const alignP = opts.alignProgress ?? (archetypeOf(stageIdx) === 'draft' ? 0 : 1)
      const strikeP = opts.strikeProgress ?? 1
      const convergeP = opts.convergeProgress ?? 0

      // Faint horizontal ruled notebook guidelines
      sky.save()
      sky.strokeStyle =
        'rgba(36,79,255,' + (lerp(0.085, 0.055, alignP) * (1 - convergeP) * alphaMult).toFixed(4) + ')'
      sky.lineWidth = 0.8
      sky.beginPath()
      for (let i = 0; i < items.length; i++) {
        const ly = round(topY + i * gapY + 12) + 0.5
        sky.moveTo(x + 16, ly)
        sky.lineTo(x + w - 16, ly)
      }
      sky.stroke()

      // Top header box transitions smoothly: dashed "草稿目录" -> solid aligned "删改整理中"
      const boxX = lerp(x + 18, alignX + 6, alignP)
      const boxY = y + 36
      const boxW = lerp(round(w * 0.62), round(w * 0.5), alignP)
      const boxH = lerp(24, 21, alignP)
      const boxA = (1 - convergeP) * alphaMult
      if (boxA > 0.02) {
        if (alignP > 0.15) {
          sky.fillStyle = 'rgba(36,79,255,' + (0.1 * alignP * boxA).toFixed(4) + ')'
          sky.fillRect(boxX, boxY, boxW, boxH)
        }
        sky.strokeStyle = 'rgba(36,79,255,' + (lerp(0.36, 0.62, alignP) * boxA).toFixed(4) + ')'
        sky.lineWidth = 1
        if (alignP < 0.5) sky.setLineDash([4, 3])
        sky.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1)
        sky.setLineDash([])

        sky.textAlign = 'left'
        sky.textBaseline = 'middle'
        sky.fillStyle = 'rgba(36,79,255,' + (lerp(0.76, 0.92, alignP) * boxA).toFixed(4) + ')'
        sky.font = '400 10.5px "Glow Sans SC Extended", "PingFang SC", sans-serif'
        const draftTitle = cutMode ? '草稿目录' : '起步清单'
        const revTitle = cutMode ? '删改整理中' : '逐步推进中'
        sky.fillText(alignP < 0.5 ? draftTitle : revTitle, boxX + 8, boxY + boxH / 2)

        // Subtle living ASCII shimmer on the right inside draft dashed box
        if (alignP < 0.65) {
          const tickT = floor(clock * 2.6)
          const phGlyphs = glyphPool('~?-·')
          for (let i = 0; i < 3; i++) {
            const gx = boxX + boxW - 30 + i * 10
            const h0 = hash(i * 41 + tickT * 17)
            const gIdx = phGlyphs[floor(h0 * phGlyphs.length)] || 0
            mark(gIdx, i % 2 === 0 ? 1 : 0, gx, boxY + boxH / 2, 6.8, 8.6, (1 - alignP / 0.65) * 0.55 * boxA)
          }
          sky.globalAlpha = 1
        }
      }

      // Vertical electric-blue alignment rule draws down during revise
      if (alignP > 0.02 && boxA > 0.02) {
        const ruleEnd = lerp(y + 38, y + h - 36, easeOut(alignP))
        sky.strokeStyle = 'rgba(36,79,255,' + (0.46 * boxA).toFixed(4) + ')'
        sky.lineWidth = 1.1
        sky.beginPath()
        sky.moveTo(alignX + 0.5, y + 36)
        sky.lineTo(alignX + 0.5, ruleEnd)
        for (let i = 0; i < items.length; i++) {
          const ly = round(topY + i * gapY) + 0.5
          if (ly <= ruleEnd) {
            sky.moveTo(alignX - 3, ly)
            sky.lineTo(alignX + 3, ly)
          }
        }
        sky.stroke()
      }
      sky.restore()

      // Compute newly cut order for staggered strikethroughs
      const newlyCut = []
      items.forEach((it, idx) => {
        if (cutStageOf(idx) === stageIdx) newlyCut.push(idx)
      })

      // Render real project draft items
      const tickL = floor(clock * 3.0)
      const cxSheet = x + w / 2
      const cySheet = y + h / 2 - 8

      items.forEach((it, idx) => {
        const cutAt = cutStageOf(idx)
        const isAlreadyCut = cutAt < stageIdx
        const isNewlyCut = cutAt === stageIdx
        const isKept = cutAt > stageIdx

        const draftX = alignX + 9 + (DRAFT_INDENTS[idx % DRAFT_INDENTS.length] || 0)
        const revX = alignX + 9
        let rowX = lerp(draftX, revX, easeIO(alignP))
        let rowY = topY + idx * gapY

        // During revise -> final transition, kept items glide toward center and fade out
        let rowAlpha = alphaMult
        if (convergeP > 0.01) {
          if (isKept) {
            rowX = lerp(rowX, cxSheet - 44, easeIO(convergeP))
            rowY = lerp(rowY, cySheet, easeIO(convergeP))
            rowAlpha *= 1 - ease(0.08, 0.92, convergeP)
          } else {
            rowX += easeOut(convergeP) * 28
            rowAlpha *= 1 - ease(0.0, 0.55, convergeP)
          }
        }
        if (rowAlpha <= 0.015) return

        const localStrikeP = isAlreadyCut
          ? 1
          : isNewlyCut
            ? clamp((strikeP - newlyCut.indexOf(idx) * 0.14) / 0.44)
            : 0

        sky.save()
        sky.textBaseline = 'middle'
        sky.textAlign = 'left'

        // Item code (01..05)
        sky.font = '400 10px "Archivo Expanded", monospace'
        const codeColor =
          isKept && alignP > 0.3
            ? 'rgba(36,79,255,' + (0.94 * rowAlpha).toFixed(4) + ')'
            : localStrikeP > 0.25
              ? 'rgba(24,26,32,' + (0.28 * rowAlpha).toFixed(4) + ')'
              : 'rgba(36,79,255,' + (0.58 * rowAlpha).toFixed(4) + ')'
        sky.fillStyle = codeColor
        sky.fillText(it.code, rowX, rowY + 0.5)

        // Item text (real Chinese draft entry)
        const textX = rowX + 19
        sky.font = '400 ' + fsz + 'px "Glow Sans SC Extended", "PingFang SC", sans-serif'
        const tw = sky.measureText(it.text).width
        const textAlpha = isAlreadyCut
          ? 0.26
          : isNewlyCut
            ? lerp(0.88, 0.26, localStrikeP)
            : lerp(0.84, 0.98, alignP)
        sky.fillStyle = 'rgba(24,26,32,' + (textAlpha * rowAlpha).toFixed(4) + ')'
        sky.fillText(it.text, textX, rowY)

        // Quirky margin "?" hint beside items that will later be cut (in draft mode)
        if (it.cut && alignP < 0.72 && convergeP < 0.05) {
          const pulse = 0.62 + 0.32 * sin(clock * 2.2 + idx * 1.4)
          mark(markGlyphs[0] || 0, 2, x + 12, rowY, 7.6, 9.8, (1 - alignP / 0.72) * 0.72 * pulse * rowAlpha)
          sky.globalAlpha = 1
        }

        // Small electric-blue retention node on kept items during revise mode
        if (isKept && alignP > 0.35 && convergeP < 0.25) {
          const dotA = alignP * (1 - convergeP * 4) * rowAlpha
          if (dotA > 0.02) {
            sky.fillStyle = 'rgba(36,79,255,' + (0.92 * dotA).toFixed(4) + ')'
            sky.fillRect(alignX - 6.5, rowY - 2, 4, 4)
          }
        }

        // Bold electric-blue strikethrough across the exact measured text width
        if (localStrikeP > 0.01) {
          const lineStart = textX - 3
          const lineEnd = lineStart + (tw + 7) * easeOut(localStrikeP)
          sky.strokeStyle = 'rgba(36,79,255,' + (0.94 * rowAlpha).toFixed(4) + ')'
          sky.lineWidth = 2.0
          sky.beginPath()
          sky.moveTo(lineStart, rowY + 0.5)
          sky.lineTo(lineEnd, rowY - 0.5)
          sky.stroke()

          // Subtle living ASCII slash accents on the struck line
          if (convergeP < 0.3) {
            const sCount = max(2, floor((lineEnd - lineStart) / 30))
            for (let s = 0; s < sCount; s++) {
              const sx = lineStart + (s + 0.5) * ((lineEnd - lineStart) / sCount)
              const hs = hash(idx * 59 + s * 17 + tickL * 7)
              const gIdx = strikeGlyphs[floor(hs * strikeGlyphs.length)] || 0
              mark(gIdx, 2, sx, rowY + (hs - 0.5) * 2.5, 6.8, 8.6, 0.42 * rowAlpha)
            }
            sky.globalAlpha = 1
          }
        }

        sky.restore()
      })
      sky.globalAlpha = 1
    }

    function drawFinalInterior(x, y, w, h, clock, alphaMult, titleP, stampScale, stampAlpha) {
      const cx = x + w / 2
      const cy = y + h / 2 - 4

      // Delicate inner Swiss hairline frame
      sky.save()
      sky.strokeStyle = 'rgba(36,79,255,' + (0.16 * alphaMult).toFixed(4) + ')'
      sky.lineWidth = 0.8
      sky.strokeRect(x + 14.5, y + 32.5, w - 29, h - 62)
      sky.restore()

      // Two refined centered horizontal living ASCII ornaments
      const tickO = floor(clock * 2.4)
      for (const oy of [cy - 72, cy + 54]) {
        const count = 9
        const span = min(w - 64, 118)
        for (let i = 0; i < count; i++) {
          const gx = cx - span / 2 + i * (span / (count - 1))
          const h0 = hash(i * 41 + oy + tickO * 11)
          const isCenter = i === 4
          const gIdx = isCenter ? ornamentGlyphs[4] : ornamentGlyphs[floor(h0 * 4)]
          mark(
            gIdx,
            isCenter ? 2 : 1,
            gx,
            oy,
            isCenter ? 9.0 : 7.6,
            isCenter ? 11.2 : 9.4,
            (isCenter ? 0.82 : 0.45 + 0.25 * h0) * alphaMult,
          )
        }
      }
      sky.globalAlpha = 1

      // Centered Finished Work Title (auto-split subtitle + hero title)
      const { sub, main } = splitProjectTitle(story.project)
      sky.save()
      sky.textAlign = 'center'
      sky.textBaseline = 'middle'

      if (sub) {
        sky.globalAlpha = 0.62 * alphaMult * ease(0.05, 0.55, titleP)
        sky.fillStyle = '#181a20'
        sky.font = '400 13px "Glow Sans SC Extended", "PingFang SC", sans-serif'
        sky.fillText(sub, cx, cy - 44)
      }

      // Hero work title — auto-shrinks gracefully if longer than pageW - 44
      let heroSize = 28
      sky.font =
        '600 ' + (heroSize * 0.9).toFixed(1) + 'px "Glow Sans SC Extended", "PingFang SC", sans-serif'
      const maxTW = w - 44
      while (heroSize > 20 && sky.measureText(main).width > maxTW) {
        heroSize -= 1
        sky.font =
          '600 ' + (heroSize * 0.9).toFixed(1) + 'px "Glow Sans SC Extended", "PingFang SC", sans-serif'
      }

      const chars = [...main]
      if (titleP < 0.96 && !motion.matches) {
        const tTick = floor(clock * 18)
        const totalW = sky.measureText(main).width
        let curX = cx - totalW / 2
        sky.textAlign = 'left'
        chars.forEach((ch, ci) => {
          const cw = sky.measureText(ch).width
          const cp = clamp((titleP - ci * 0.08) / 0.55)
          if (cp < 0.82) {
            const gIdx = scrambleGlyphs[floor(hash(ci * 59 + tTick * 17) * scrambleGlyphs.length)] || 0
            mark(gIdx, 2, curX + cw / 2, cy - 10, 15, 19, 0.92 * alphaMult)
          }
          if (cp > 0.25) {
            sky.globalAlpha = ease(0.25, 0.9, cp) * alphaMult
            sky.fillStyle = cp < 0.72 ? '#244fff' : '#181a20'
            sky.fillText(ch, curX, cy - 10)
          }
          curX += cw
        })
      } else {
        sky.globalAlpha = alphaMult
        sky.fillStyle = '#181a20'
        sky.fillText(main, cx, cy - 10)
      }

      // Summary meta + concise outcome under finished title
      sky.textAlign = 'center'
      sky.globalAlpha = 0.88 * alphaMult * ease(0.2, 0.75, titleP)
      sky.fillStyle = '#244fff'
      sky.font = '400 11.5px "Glow Sans SC Extended", "PingFang SC", sans-serif'
      sky.fillText(projectSpan(), cx, cy + 20)

      const totalItems = getItems().length
      const cutCnt = totalCutCount()
      const keptCnt = max(0, totalItems - cutCnt)
      sky.globalAlpha = 0.58 * alphaMult * ease(0.3, 0.85, titleP)
      sky.fillStyle = '#181a20'
      let microSz = 10.5
      const microTxt =
        cutCnt > 0
          ? '保留 ' + keptCnt + ' 处核心 · 删去 ' + cutCnt + ' 处多余'
          : '沉淀 ' + totalItems + ' 处核心成果'
      sky.font = '400 ' + microSz + 'px "Glow Sans SC Extended", "PingFang SC", sans-serif'
      while (microSz > 9 && sky.measureText(microTxt).width > w - 38) {
        microSz -= 0.5
        sky.font = '400 ' + microSz + 'px "Glow Sans SC Extended", "PingFang SC", sans-serif'
      }
      sky.fillText(microTxt, cx, cy + 37)
      sky.restore()

      // Signature rotated electric-blue double-border completion stamp (bottom-right)
      if (stampAlpha > 0.01) {
        const scx = x + w - 46
        const scy = y + h - 46
        const sSize = 44
        const stampLabel = String(story.stamp || '成形').slice(0, 4)
        const stampYear = String(story.year || '2026')
        sky.save()
        sky.translate(scx, scy)
        sky.rotate(-0.11)
        sky.scale(stampScale, stampScale)
        sky.globalAlpha = stampAlpha * alphaMult

        // Translucent ink pad tint
        sky.fillStyle = 'rgba(36,79,255,0.085)'
        sky.fillRect(-sSize / 2, -sSize / 2, sSize, sSize)
        // Double border electric-blue seal
        sky.strokeStyle = '#244fff'
        sky.lineWidth = 1.6
        sky.strokeRect(-sSize / 2, -sSize / 2, sSize, sSize)
        sky.lineWidth = 0.8
        sky.strokeRect(-sSize / 2 + 3.2, -sSize / 2 + 3.2, sSize - 6.4, sSize - 6.4)

        // Dynamic stamp text: <stamp> / <year>
        sky.textAlign = 'center'
        sky.textBaseline = 'middle'
        sky.fillStyle = '#244fff'
        sky.font =
          '600 ' +
          (stampLabel.length > 2 ? '10.5px' : '13.5px') +
          ' "Glow Sans SC Extended", "PingFang SC", sans-serif'
        sky.fillText(stampLabel, 0, -6)
        sky.font = '400 8.5px "Archivo Expanded", monospace'
        sky.fillText(stampYear, 0, 10.5)
        sky.restore()

        // Subtle living ASCII corner glints around finished stamp
        if (stampScale <= 1.05) {
          const gTick = floor(clock * 3.0)
          const glints = [
            [-27, -23],
            [27, -25],
            [28, 21],
          ]
          glints.forEach(([ox, oy], gi) => {
            const pulse = 0.4 + 0.45 * abs(sin(clock * 2.2 + gi * 1.9))
            mark(
              sparkGlyphs[(gTick + gi * 2) % sparkGlyphs.length] || 0,
              2,
              scx + ox,
              scy + oy,
              6.4,
              8.0,
              pulse * stampAlpha * alphaMult,
            )
          })
          sky.globalAlpha = 1
        }
      }
    }

    function drawManuscriptPage(stageIdx, clock, alphaMult, isHovered, opts = {}) {
      const st = story.stages[stageIdx]
      const dev = devOf(stageIdx)
      const arch = archetypeOf(stageIdx)
      const { x: px, y: py, w: pw, h: ph, cx, cy } = pageRect

      const tilt = opts.tilt ?? tiltOf(stageIdx)
      const fold = opts.fold ?? foldOf(stageIdx)
      const looseW = opts.looseWeight ?? looseOf(stageIdx)
      const alignP = opts.alignProgress ?? (arch === 'draft' ? 0 : 1)
      const strikeP = opts.strikeProgress ?? 1
      const titleP = opts.titleProgress ?? 1
      const stampScale = opts.stampScale ?? 1
      const stampAlpha = opts.stampAlpha ?? 1
      const convergeP = opts.convergeProgress ?? 0

      // 1) Loose underneath draft sheets (slide out smoothly on transition)
      drawUnderSheets(cx, cy, pw, ph, looseW, alphaMult)

      // 2) Main sheet transform (subtle tilt on draft, smoothly upright on revise/final)
      sky.save()
      sky.translate(cx, cy)
      sky.rotate(tilt)
      sky.translate(-cx, -cy)

      // Offset electric-blue halftone dot-matrix shadow
      drawHalftoneShadow(px, py, pw, ph, fold, dev, alphaMult)

      // Main paper white sheet face
      traceFoldedRect(sky, px, py, pw, ph, fold)
      sky.fillStyle = arch === 'final' ? '#ffffff' : '#fdfdfa'
      sky.globalAlpha = alphaMult
      sky.fill()
      sky.strokeStyle = isHovered
        ? 'rgba(36,79,255,0.88)'
        : arch === 'final'
          ? 'rgba(36,79,255,0.52)'
          : arch === 'revise'
            ? 'rgba(36,79,255,0.36)'
            : 'rgba(24,26,32,0.22)'
      sky.lineWidth = isHovered ? 1.45 : 1.15
      sky.stroke()

      // Subtle folded top-right dog-ear flap
      drawDogEarFlap(sky, px, py, pw, fold, alphaMult)

      // Unified sheet micro-header (zero text duplication with DOM)
      const tagPrefix = arch === 'draft' ? 'DRAFT' : arch === 'revise' ? 'REV' : 'FINAL'
      sky.fillStyle = 'rgba(36,79,255,' + (0.68 * alphaMult).toFixed(4) + ')'
      sky.font = '400 10px ui-monospace, Menlo, monospace'
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.fillText(tagPrefix + ' ' + st.code, px + 14, py + 15)
      sky.textAlign = 'right'
      sky.fillText(stagePeriod(st).replace(/\s*月/g, ''), px + pw - 14 - fold * 0.72, py + 15)

      // Quiet bottom-left status (adapts cleanly to both cut-type and additive projects)
      const totalItems = getItems().length
      const stampWord = String(story.stamp || '成形')
      const footerTxt =
        arch === 'draft'
          ? (hasCuts() ? '待整理 ' : '已立项 ') + totalItems + ' 项'
          : arch === 'revise'
            ? hasCuts()
              ? '保留 ' + keptCountAt(stageIdx) + ' / ' + totalItems + ' 项'
              : '推进中 ' + totalItems + ' / ' + totalItems + ' 项'
            : '已' + stampWord
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.fillStyle =
        arch === 'revise'
          ? 'rgba(36,79,255,' + (0.78 * alphaMult).toFixed(4) + ')'
          : 'rgba(24,26,32,' + (0.5 * alphaMult).toFixed(4) + ')'
      sky.font = '400 11px "Glow Sans SC Extended", "PingFang SC", sans-serif'
      sky.fillText(footerTxt, px + 14, py + ph - 16)

      // Interior artwork
      if (arch === 'final') {
        if (convergeP > 0.01 && convergeP < 0.99) {
          drawCatalogInterior(px, py, pw, ph, clock, alphaMult, max(0, prevStage), {
            alignProgress: 1,
            strikeProgress: 1,
            convergeProgress: convergeP,
          })
        }
        const finalA = convergeP > 0 ? alphaMult * ease(0.22, 0.55, convergeP) : alphaMult
        if (finalA > 0.01) {
          drawFinalInterior(px, py, pw, ph, clock, finalA, titleP, stampScale, stampAlpha)
        }
      } else {
        drawCatalogInterior(px, py, pw, ph, clock, alphaMult, stageIdx, {
          alignProgress: alignP,
          strikeProgress: strikeP,
          convergeProgress: 0,
        })
      }

      sky.restore()
      sky.globalAlpha = 1
    }

    // =====================================================================
    // Layout & Render Loop
    // =====================================================================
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
        const d = max(2, min(3, devicePixelRatio * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }

      headY = round(49 - 18 * c)
      $('header').style.top = headY + 'px'
      $('#project-bar').style.top = round(102 - 18 * c) + 'px'
      $('#count-num').style.fontSize = round(36 - 5 * c) + 'px'
      $('#count-denom').style.fontSize = round(14 - 1.5 * c) + 'px'

      // Responsive intro prompt typography for 320x568
      const introFs = c > 0.45 ? round((16.2 - 1.7 * clamp((c - 0.45) / 0.55)) * 2) / 2 : 16.2
      introCopyEl.style.fontSize = introFs + 'px'
      introMetaEl.style.fontSize = (c > 0.45 ? 11.2 : 12) + 'px'

      // Responsive story-zone typography so Stage 2 + summaryNote fit cleanly at 320x568
      const bodyFs = c > 0.45 ? round((15.2 - 1.6 * clamp((c - 0.45) / 0.55)) * 2) / 2 : 15.2
      const bodyLh = c > 0.45 ? (1.82 - 0.14 * clamp((c - 0.45) / 0.55)).toFixed(2) : '1.82'
      bodyEl.style.fontSize = bodyFs + 'px'
      bodyEl.style.lineHeight = bodyLh
      const noteFs = c > 0.45 ? round((12.6 - 1.1 * clamp((c - 0.45) / 0.55)) * 2) / 2 : 12.6
      summaryNoteEl.style.fontSize = noteFs + 'px'
      summaryNoteEl.style.marginTop = round(10 - 3 * c) + 'px'

      // Measure worst-case storyZone height across all stages (including final summaryNote)
      let maxStoryH = 0
      for (let i = 0; i < story.stages.length; i++) {
        const st = story.stages[i]
        const isFinal = i >= story.stages.length - 1
        bodyEl.replaceChildren()
        appendCharSpans(bodyEl, st.before, false)
        if (st.em) appendCharSpans(bodyEl, st.em, true)
        if (st.after) appendCharSpans(bodyEl, st.after, false)
        if (isFinal && st.summaryNote) {
          summaryNoteEl.replaceChildren()
          appendCharSpans(summaryNoteEl, st.summaryNote, false)
          summaryNoteEl.hidden = false
        } else {
          summaryNoteEl.replaceChildren()
          summaryNoteEl.hidden = true
        }
        const hz = Math.ceil(storyZoneEl.getBoundingClientRect().height / (ratio || 1))
        if (hz > maxStoryH) maxStoryH = hz
      }
      const reservedStoryH = max(round(126 - 12 * c), maxStoryH + 2)

      renderCopy()
      buildProgress()

      // Bottom-up vertical allocation: Action Bar -> Story Zone -> Progress Track
      const bottomPad = round(22 - 10 * c)
      const actionH = 38
      const actionTop = round(height - bottomPad - actionH)
      stageActionTop = actionTop
      const storyGap = round(18 - 6 * c)
      const storyTop = round(actionTop - storyGap - reservedStoryH)
      const progH = 50
      const progGap = round(16 - 4 * c)
      const progTop = round(storyTop - progGap - progH)

      storyZoneEl.style.top = storyTop + 'px'
      progressWrapEl.style.top = progTop + 'px'

      // Center Intro Gate + CTA as ONE unified hero group vertically
      const hdrBotLocal = round(headY + 40)
      const introBoxH = Math.ceil(introStageEl.getBoundingClientRect().height / (ratio || 1)) || 136
      const ctaGap = 38
      const groupH = introBoxH + ctaGap + actionH
      const availH = max(groupH + 24, height - 36 - hdrBotLocal)
      const introTop = max(hdrBotLocal + 18, round(hdrBotLocal + (availH - groupH) * 0.44))
      introStageEl.style.top = introTop + 'px'
      introActionTop = round(introTop + introBoxH + ctaGap)
      actionBarEl.style.top = (activeStage < 0 ? introActionTop : stageActionTop) + 'px'

      // Manuscript page fills available corridor between project bar and progress track
      const corridorTop = round(156 - 18 * c)
      const corridorBot = progTop - round(18 - 6 * c)
      const corridorH = max(200, corridorBot - corridorTop)
      const pageH = max(190, min(corridorH - 4, round(308 - 44 * c)))
      const pageW = round(min(278, pageH * 0.8))
      const pageX = round((390 - pageW) / 2)
      const pageY = round(corridorTop + (corridorH - pageH) / 2)
      pageRect = { x: pageX, y: pageY, w: pageW, h: pageH, cx: 195, cy: pageY + pageH / 2 }

      frameHitEl.style.cssText =
        'left:' +
        (pageX - 10) +
        'px;top:' +
        (pageY - 6) +
        'px;width:' +
        (pageW + 20) +
        'px;height:' +
        (pageH + 12) +
        'px;'

      // Quiet warm paper workbench dot grid
      paper.clearRect(0, 0, 390, height)
      paper.fillStyle = '#414854'
      paper.globalAlpha = 0.044
      paper.beginPath()
      for (let y = 10; y < height; y += 12.5) {
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
      }
      paper.fill()
      paper.globalAlpha = 1

      measureIntroChars()
      buildIntroPeel()
      buildIntroOutSparks()
      buildStrikeCrumbs(max(0, min(max(0, activeStage), max(0, story.stages.length - 2))))
      buildStampSparks()
      measureBodyChars()

      const sr = $('#sheet').getBoundingClientRect(),
        s = ratio || 1
      const boxOf = (el) => {
        const r = el.getBoundingClientRect()
        return {
          left: round((r.left - sr.left) / s),
          top: round((r.top - sr.top) / s),
          right: round((r.right - sr.left) / s),
          bottom: round((r.bottom - sr.top) / s),
        }
      }
      __win.__layoutMetrics = {
        viewport: [w, h],
        ratio,
        height,
        c,
        header: boxOf($('header')),
        introStage: boxOf(introStageEl),
        introHit: boxOf(introHitEl),
        projectBar: boxOf(projectBarEl),
        pageRect: { left: pageX, top: pageY, right: pageX + pageW, bottom: pageY + pageH },
        progressWrap: boxOf(progressWrapEl),
        storyZone: boxOf(storyZoneEl),
        stageBody: boxOf(bodyEl),
        summaryNote: summaryNoteEl.hidden ? null : boxOf(summaryNoteEl),
        actionBar: boxOf(actionBarEl),
        stepCta: boxOf(stepCtaEl),
      }
    }

    function drawIntroOrnaments(clock, alphaMult) {
      if (alphaMult <= 0.01) return
      const tickO = floor(clock * 2.2)
      const span = 128
      const cx = 195
      for (const oy of [introOrnY.top, introOrnY.bot]) {
        const count = 9
        for (let i = 0; i < count; i++) {
          const gx = cx - span / 2 + i * (span / (count - 1))
          const h0 = hash(i * 41 + oy + tickO * 11)
          const isCenter = i === 4
          const gIdx = isCenter ? ornamentGlyphs[4] : ornamentGlyphs[floor(h0 * 4)]
          mark(
            gIdx,
            isCenter ? 2 : 1,
            gx,
            oy,
            isCenter ? 9.0 : 7.4,
            isCenter ? 11.2 : 9.2,
            (isCenter ? 0.78 : 0.36 + 0.22 * h0) * alphaMult,
          )
        }
      }
      sky.globalAlpha = 1
    }

    function compose(seconds) {
      time = seconds
      const isSettledNow = seconds >= INTRO_END
      if (isSettledNow && !settled) settled = true
      const now = performance.now()
      if (switchT0 >= 0) {
        switchProg = clamp((now - switchT0) / switchDurMs)
        if (switchProg >= 1) switchT0 = -1
      }
      const isSwitching = switchT0 >= 0 && switchProg < 1
      const clock = motion.matches ? 0.25 : seconds

      sky.clearRect(0, 0, 390, height)

      // Case A: Centered Intro Prompt Gate (activeStage === -1)
      if (activeStage < 0) {
        projectBarEl.style.opacity = '0'
        progressWrapEl.style.opacity = '0'
        storyZoneEl.style.opacity = '0'
        introStageEl.style.opacity = '1'

        const ornA = isSettledNow || motion.matches ? 1 : ease(0.85, 1.55, seconds)
        drawIntroOrnaments(clock, ornA)

        const metaA = isSettledNow || motion.matches ? 1 : ease(0.95, 1.55, seconds)
        introMetaEl.style.opacity = String(metaA)

        if (introCharMetrics.length) {
          const tickBase = floor(clock * 11.5)
          for (let i = 0; i < introCharMetrics.length; i++) {
            const cm = introCharMetrics[i]
            if (motion.matches || isSettledNow) {
              if (cm.vis !== 1) {
                cm.el.style.opacity = '1'
                cm.vis = 1
              }
            } else {
              const bedA = ease(INTRO_BED_START, INTRO_BED_END, seconds)
              const startT = INTRO_COPY_START + cm.u * INTRO_COPY_SPAN + (hash(i * 37 + 11) - 0.5) * 0.08
              const p = clamp((seconds - startT) / INTRO_CHAR_DUR)
              if (bedA <= 0.01) {
                if (cm.vis !== 0) {
                  cm.el.style.opacity = '0'
                  cm.vis = 0
                }
              } else if (p < 0.88) {
                if (cm.vis !== 0) {
                  cm.el.style.opacity = '0'
                  cm.vis = 0
                }
                const sA = bedA * (1 - ease(0.35, 0.88, p)) * (cm.isPunct ? 0.38 : 0.86)
                const gIdx = scrambleGlyphs[floor(hash(i * 89 + tickBase * 31) * scrambleGlyphs.length)] || 0
                const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (cm.isPunct ? 1.5 : 2.8)
                const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (cm.isPunct ? 1.3 : 2.4)
                mark(gIdx, 2, cm.cx + jx, cm.cy + jy, 11.6, 14.8, sA)
              } else {
                if (cm.vis !== 1) {
                  cm.el.style.opacity = '1'
                  cm.vis = 1
                }
              }
            }
          }
          sky.globalAlpha = 1
        }

        if (!isSettledNow && !motion.matches) {
          for (const sp of introPeel) {
            if (seconds < sp.t0 || seconds >= sp.t1) continue
            const f = ease(sp.t0, sp.t1, seconds)
            const px = lerp(sp.sx, sp.tx, f)
            const py = lerp(sp.sy, sp.ty, f) - sin(PI * f) * 14
            mark(sp.key, sp.band, px, py, sp.sz * 0.85, sp.sz * 1.1, 0.84 * (1 - f * 0.45))
          }
          sky.globalAlpha = 1
        }

        syncProgress(seconds, isSettledNow, false)

        const ctaA = isSettledNow || motion.matches ? 1 : ease(INTRO_END - 0.55, INTRO_END, seconds)
        stepCtaEl.style.opacity = String(ctaA)
        stepCtaEl.style.pointerEvents = ctaA > 0.2 ? 'auto' : 'none'

        if (!motion.matches && seconds < BIRD_END) {
          const p = birdPose(seconds)
          const fadeIn = ease(0.0, 0.16, seconds)
          const fadeOut = 1 - ease(BIRD_END - 0.3, BIRD_END, seconds)
          bird(...p, 0, fadeIn * fadeOut)
        }
        return
      }

      // Case B: Transitioning out of Intro Gate (-1 -> 0)
      const isFromIntro = prevStage < 0 && isSwitching
      if (isFromIntro) {
        const outA = 1 - ease(0.0, 0.28, switchProg)
        introStageEl.style.opacity = String(outA)
        introMetaEl.style.opacity = '1'
        drawIntroOrnaments(clock, outA)

        const inA = ease(0.18, 0.58, switchProg)
        projectBarEl.style.opacity = String(inA)
        progressWrapEl.style.opacity = String(inA)
        storyZoneEl.style.opacity = String(inA)

        const pageA = ease(0.2, 0.7, switchProg)
        if (pageA > 0.01) {
          drawManuscriptPage(activeStage, clock, pageA, hoverPage, {
            tilt: tiltOf(0),
            fold: foldOf(0),
            looseWeight: pageA,
            alignProgress: 0,
          })
        }
        for (const sp of introOutSparks) {
          if (switchProg < sp.t0 || switchProg >= sp.t1) continue
          const f = ease(sp.t0, sp.t1, switchProg)
          const px = lerp(sp.sx, sp.tx, f)
          const py = lerp(sp.sy, sp.ty, f) - sin(PI * f) * 18
          mark(sp.key, sp.band, px, py, sp.sz * 0.88, sp.sz * 1.12, (1 - f * 0.65) * 0.9)
        }
        sky.globalAlpha = 1
      } else {
        // Case C: Settled or switching within 0..n-1
        introStageEl.style.opacity = '0'
        projectBarEl.style.opacity = '1'
        progressWrapEl.style.opacity = '1'
        storyZoneEl.style.opacity = '1'

        const activeArch = archetypeOf(activeStage)
        if (isSwitching) {
          const geoT = easeIO(switchProg)
          const tilt = lerp(tiltOf(prevStage), tiltOf(activeStage), geoT)
          const fold = lerp(foldOf(prevStage), foldOf(activeStage), geoT)
          const looseW = lerp(looseOf(prevStage), looseOf(activeStage), ease(0.0, 0.45, switchProg))

          if (activeArch === 'revise') {
            const prevArch = archetypeOf(prevStage)
            const alignP = prevArch === 'draft' ? easeIO(clamp(switchProg / 0.45)) : 1
            const strikeP = clamp((switchProg - 0.14) / 0.62)
            drawManuscriptPage(activeStage, clock, 1, hoverPage, {
              tilt,
              fold,
              looseWeight: looseW,
              alignProgress: alignP,
              strikeProgress: strikeP,
            })
            for (const cb of strikeCrumbs) {
              if (switchProg < cb.t0 || switchProg >= cb.t1) continue
              const f = (switchProg - cb.t0) / (cb.t1 - cb.t0)
              const ef = easeOut(f)
              mark(
                cb.key,
                cb.band,
                cb.sx + cb.vx * ef,
                cb.sy + cb.vy * ef,
                cb.sz * 0.85,
                cb.sz * 1.1,
                (1 - f) * 0.88,
              )
            }
            sky.globalAlpha = 1
          } else if (activeArch === 'final') {
            const convergeP = clamp(switchProg / 0.46)
            const titleP = ease(0.18, 0.72, switchProg)
            const rawS = clamp((switchProg - 0.46) / 0.4)
            let stampScale = 1,
              stampAlpha = 0
            if (rawS > 0) {
              stampAlpha = ease(0.0, 0.28, rawS)
              stampScale =
                rawS < 0.65 ? lerp(1.55, 0.94, easeOut(rawS / 0.65)) : lerp(0.94, 1.0, (rawS - 0.65) / 0.35)
            }
            drawManuscriptPage(activeStage, clock, 1, hoverPage, {
              tilt,
              fold,
              looseWeight: looseW,
              convergeProgress: convergeP,
              titleProgress: titleP,
              stampScale,
              stampAlpha,
            })
            if (switchProg > 0.68) {
              const sf = clamp((switchProg - 0.68) / 0.32)
              for (const sp of stampSparks) {
                const ef = easeOut(sf)
                const sx = sp.cx + cos(sp.ang) * lerp(18, sp.dist, ef)
                const sy = sp.cy + sin(sp.ang) * lerp(18, sp.dist, ef)
                mark(sp.key, sp.band, sx, sy, sp.sz * 0.88, sp.sz * 1.1, (1 - sf) * 0.92)
              }
              sky.globalAlpha = 1
            }
          } else {
            const aIn = ease(0.0, 0.55, switchProg)
            drawManuscriptPage(activeStage, clock, aIn, hoverPage, {
              tilt,
              fold,
              looseWeight: aIn,
              alignProgress: 0,
            })
          }
        } else {
          drawManuscriptPage(activeStage, clock, 1, hoverPage)
        }
      }

      // 3) Electric-blue ASCII scramble reveal for #stage-body
      if (charMetrics.length) {
        const tickBase = floor(clock * 11.5)
        for (let i = 0; i < charMetrics.length; i++) {
          const cm = charMetrics[i]
          if (motion.matches || !isSwitching || switchProg >= cm.swLock) {
            if (cm.vis !== 1) {
              cm.el.style.opacity = '1'
              cm.vis = 1
            }
          } else if (switchProg < cm.swStart) {
            if (cm.vis !== 0) {
              cm.el.style.opacity = '0'
              cm.vis = 0
            }
          } else {
            if (cm.vis !== 0) {
              cm.el.style.opacity = '0'
              cm.vis = 0
            }
            const gIdx = scrambleGlyphs[floor(hash(i * 89 + tickBase * 31) * scrambleGlyphs.length)] || 0
            const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (cm.isPunct ? 1.4 : 2.8)
            const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (cm.isPunct ? 1.2 : 2.4)
            mark(gIdx, cm.isEm ? 2 : 1, cm.cx + jx, cm.cy + jy, 11.2, 14.2, cm.isPunct ? 0.45 : 0.92)
          }
        }
      }
      sky.globalAlpha = 1

      // 4) Closing summary note ASCII scramble reveal on final stage after main takeaway locks
      if (!summaryNoteEl.hidden) {
        summaryNoteEl.style.opacity = '1'
        if (summaryCharMetrics.length) {
          const tickBase = floor(clock * 11.5)
          for (let i = 0; i < summaryCharMetrics.length; i++) {
            const cm = summaryCharMetrics[i]
            if (motion.matches || !isSwitching || switchProg >= cm.swLock) {
              if (cm.vis !== 1) {
                cm.el.style.opacity = '1'
                cm.vis = 1
              }
            } else if (switchProg < cm.swStart) {
              if (cm.vis !== 0) {
                cm.el.style.opacity = '0'
                cm.vis = 0
              }
            } else {
              if (cm.vis !== 0) {
                cm.el.style.opacity = '0'
                cm.vis = 0
              }
              const gIdx = scrambleGlyphs[floor(hash(i * 97 + tickBase * 31) * scrambleGlyphs.length)] || 0
              const jx = (hash(i * 47 + tickBase * 17) - 0.5) * (cm.isPunct ? 1.2 : 2.2)
              const jy = (hash(i * 73 + tickBase * 23) - 0.5) * (cm.isPunct ? 1.0 : 2.0)
              mark(gIdx, 1, cm.cx + jx, cm.cy + jy, 9.6, 12.2, cm.isPunct ? 0.42 : 0.88)
            }
          }
          sky.globalAlpha = 1
        }
      }

      // 5) Equal-step progress track & CTA stay ready inside journey
      syncProgress(seconds, isSettledNow, isSwitching)
      stepCtaEl.style.opacity = '1'
      stepCtaEl.style.pointerEvents = 'auto'

      // 6) Step counter (01 / 03 步)
      countNumEl.textContent = pad(activeStage + 1)
    }

    function tick() {
      cancelAnimationFrame(raf)
      function frame(now) {
        const t = max(0, (now - start) / 1000)
        compose(t)
        raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }

    function finish() {
      settled = true
      switchProg = 1
      switchT0 = -1
      cancelAnimationFrame(raf)
      compose(INTRO_END)
      if (!motion.matches) {
        start = performance.now() - INTRO_END * 1000
        tick()
      }
    }

    function play() {
      cancelAnimationFrame(raf)
      activeStage = -1
      prevStage = -1
      hoverPage = false
      switchProg = 1
      switchT0 = -1
      renderCopy()
      measureIntroChars()
      measureBodyChars()
      buildIntroPeel()
      buildIntroOutSparks()
      if (motion.matches) {
        replayBtn.hidden = true
        finish()
        return
      }
      replayBtn.hidden = false
      settled = false
      start = performance.now()
      compose(0)
      tick()
    }

    function selectStage(idx) {
      const n = story.stages.length
      const next = max(-1, min(n - 1, idx))
      if (!settled) {
        settled = true
        start = performance.now() - INTRO_END * 1000
      }
      if (next === activeStage) return
      prevStage = activeStage
      activeStage = next
      if (next < 0) {
        switchDurMs = SWITCH_MS_BASE
        renderCopy()
        measureIntroChars()
        switchProg = 1
        switchT0 = -1
        compose(INTRO_END)
        return
      }
      switchDurMs =
        prevStage < 0 ? SWITCH_MS_INTRO_OUT : archetypeOf(next) === 'final' ? SWITCH_MS_FINAL : SWITCH_MS_BASE

      renderCopy()
      measureBodyChars()
      if (prevStage < 0) buildIntroOutSparks()
      if (archetypeOf(next) === 'revise') buildStrikeCrumbs(next)
      if (archetypeOf(next) === 'final') buildStampSparks()

      if (motion.matches) {
        switchProg = 1
        switchT0 = -1
        compose(INTRO_END)
      } else {
        switchProg = 0
        switchT0 = performance.now()
        charMetrics.forEach((cm) => {
          cm.el.style.opacity = '0'
          cm.vis = 0
        })
        summaryCharMetrics.forEach((cm) => {
          cm.el.style.opacity = '0'
          cm.vis = 0
        })
        if (!summaryNoteEl.hidden) summaryNoteEl.style.opacity = '1'
      }
    }

    const advanceStage = () => {
      if (activeStage < 0) selectStage(0)
      else selectStage((activeStage + 1) % story.stages.length)
    }
    introHitEl.onclick = () => {
      if (activeStage < 0) selectStage(0)
    }
    frameHitEl.onclick = () => {
      if (activeStage < 0) return
      if (didSwipe) {
        didSwipe = false
        return
      }
      advanceStage()
    }
    stepCtaEl.onclick = advanceStage
    frameHitEl.onpointerenter = () => {
      hoverPage = true
    }
    frameHitEl.onpointerleave = () => {
      hoverPage = false
    }
    frameHitEl.addEventListener('pointerdown', (e) => {
      dragX = e.clientX
      didSwipe = false
    })
    frameHitEl.addEventListener('pointerup', (e) => {
      if (dragX === null) return
      const dx = e.clientX - dragX
      dragX = null
      if (abs(dx) > 36) {
        didSwipe = true
        clearTimeout(swipeTimer)
        swipeTimer = setTimeout(() => {
          didSwipe = false
        }, 120)
        const n = story.stages.length
        if (dx < 0) selectStage((activeStage + 1) % n)
        else selectStage(activeStage <= 0 ? -1 : activeStage - 1)
      }
    })

    __win.compose = compose
    __win.selectStage = selectStage
    __win._setSwitchProg = (p) => {
      if (activeStage >= 0) {
        if (archetypeOf(activeStage) === 'revise') buildStrikeCrumbs(activeStage)
        if (archetypeOf(activeStage) === 'final') buildStampSparks()
      }
      switchT0 = performance.now() - clamp(p) * switchDurMs
      switchProg = clamp(p)
      compose(max(time, INTRO_END))
    }
    Object.defineProperty(__win, '__state', {
      get: () => ({
        activeStage,
        prevStage,
        stageCount: story.stages.length,
        hasCuts: hasCuts(),
        switchProg,
        settled,
      }),
    })
    Object.defineProperty(__win, 'raf', {
      get: () => raf,
      set: (v) => {
        raf = v
      },
    })
    Object.defineProperty(__win, 'ready', { get: () => ready })

    replayBtn.onclick = play
    __win.addEventListener('keydown', (e) => {
      if (!ready) return
      const n = story.stages.length
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        advanceStage()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (activeStage === 0) selectStage(-1)
        else if (activeStage > 0) selectStage(activeStage - 1)
      } else if (e.key === '1') selectStage(0)
      else if (e.key === '2') selectStage(min(1, n - 1))
      else if (e.key === '3') selectStage(min(2, n - 1))
      else if (e.key === '4') selectStage(min(3, n - 1))
      else if (e.key === 'Enter') {
        e.preventDefault()
        advanceStage()
      } else if (e.key === 'Escape') selectStage(-1)
    })
    __win.addEventListener('hashchange', () => {
      if (!ready) return
      story = buildActiveStory()
      activeStage = -1
      prevStage = -1
      layout()
      play()
    })
    __win.addEventListener('resize', () => {
      if (!ready) return
      layout()
      compose(settled ? max(time, INTRO_END) : time)
    })
    motion.addEventListener('change', () => {
      if (!ready) return
      replayBtn.hidden = motion.matches
      finish()
    })

    Promise.all([
      document.fonts.load('600 26px "Glow Sans SC Extended"'),
      document.fonts.load('400 16px "Glow Sans SC Extended"'),
      ...[500, 600].map((w) => document.fonts.load(w + ' 36px "Archivo Expanded"')),
    ]).then(() => {
      layout()
      ready = true
      replayBtn.hidden = motion.matches
      play()
    })

    __ctrl.registerActions({
      redraw: () => {
        if (ready && typeof compose === 'function') compose(settled ? max(time, INTRO_END) : time)
      },
      autoplayStep: () => {
        if (typeof selectStage === 'function')
          selectStage(activeStage < story.stages.length - 1 ? activeStage + 1 : 0)
      },
      getState: () => ({ ready, time, activeStage }),
    })
  },
}
