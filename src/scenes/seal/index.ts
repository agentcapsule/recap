// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const sealScene: CompiledSceneDef = {
  id: '10',
  initialPhase: 'write',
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
    // P10 · 封存 2026（完全呼应 01-开场胶囊：纸白留字 + 大飞鸟 → 圆形极性反转为哑光墨黑暗匣 → 3D Bayer 立体像素胶囊张开吸入 → 合拢满载封存）
    const stories = {
      xiaoman: {
        id: 'xiaoman',
        name: '小满',
        year: '2026',
        range: '2026.01.08 — 12.23',
        metaRight: '126 天',
        activeDays: 126,
        writeTitle: '留给 2027',
        sealedTitle: '2026 年度胶囊',
        promptLabel: '封存之前，给明年的自己留一句话',
        placeholder: '写一句，连同这一年一起收进去',
        sampleNote: '明年冬天北红尾鸲再来的时候，别光顾着录，先站着听完。',
        closingPlain: ['这一年散落在屏幕里的字，', '都已经安安静静收进这里了。'],
        closingWithNote: ['这一年，连同你留给明年的这句话，', '都已经安安静静收进这里了。'],
        fallbackTokens: ['01.08', '鸟叫', '渡口', '下雨', '10.18', '录音', '挑纸', '附近', '12.23'],
        archetype: '给日常留声的收藏家',
        posterQuote: '有些声音，听见了就已经算你的了。',
      },
      azhou: {
        id: 'azhou',
        name: '阿周',
        year: '2026',
        range: '2026.01.04 — 12.28',
        metaRight: '241 天',
        activeDays: 241,
        writeTitle: '留给 2027',
        sealedTitle: '2026 年度胶囊',
        promptLabel: '封存之前，给明年的自己留一句话',
        placeholder: '写一句，连同这一年一起收进去',
        sampleNote: '明年开新坑前先问自己一句：能不能先留个最笨的接口？',
        closingPlain: ['散落在 3 个窗口里的这一年，', '都已经安安静静收进这里了。'],
        closingWithNote: ['这一年，连同你留给明年的这句话，', '都已经安安静静收进这里了。'],
        fallbackTokens: ['01.04', '周一', '报错', '架构图', '08.27', '开源', '接口', '去吃面', '12.28'],
        archetype: '把复杂世界削薄的造物者',
        posterQuote: '删掉多余的东西，剩下的才跑得快。',
      },
    }

    const tau = Math.PI * 2,
      { sin, cos, abs, floor, ceil, round, min, max, sqrt, exp, pow, hypot, PI } = Math
    const clamp = (x, a = 0, b = 1) => max(a, min(b, x)),
      lerp = (a, b, t) => a + (b - a) * t
    function ease(a, b, t) {
      const f = clamp((t - a) / (b - a))
      return f * f * (3 - 2 * f)
    }
    function easeOutCubic(t) {
      const f = clamp(t)
      return 1 - pow(1 - f, 3)
    }
    function easeInOutCubic(t) {
      const f = clamp(t)
      return f < 0.5 ? 4 * f * f * f : 1 - pow(-2 * f + 2, 3) / 2
    }
    function hash(i) {
      i = Math.imul(i ^ (i >>> 16), 0x7feb352d)
      i = Math.imul(i ^ (i >>> 15), 0x846ca68b)
      return ((i ^ (i >>> 16)) >>> 0) / 4294967296
    }

    const $ = (s) => document.querySelector(s)
    const bg = $('#bg').getContext('2d')
    const sky = $('#sky').getContext('2d')
    const sheet = $('#sheet')
    const metaTheme = $('#meta-theme')
    const replayBtn = $('#replay')
    const capsuleHit = $('#capsule-hit')
    const composer = $('#composer')
    const promptDot = $('#prompt-dot')
    const promptText = $('#prompt-text')
    const noteInput = $('#note-input')
    const sampleBtn = $('#sample-btn')
    const charCount = $('#char-count')
    const writeActions = $('#write-actions')
    const sealBtn = $('#seal-btn')
    const sealLabel = $('#seal-label')
    const skipWriteBtn = $('#skip-write-btn')
    const skipBtn = $('#skip-btn')
    const noteSummary = $('#note-summary')
    const peekBtn = $('#peek-btn')
    const notePeek = $('#note-peek')
    const peekQuote = $('#peek-quote')
    const includeNoteCb = $('#include-note-cb')
    const toastEl = $('#toast')
    const sealedActions = $('#sealed-actions')
    const exportBtn = $('#export-btn')
    const backupBtn = $('#backup-btn')
    const unsealBtn = $('#unseal-btn')
    const readingEl = $('#reading')

    const paperColor = '#fafaf6',
      inkColor = '#181a20',
      mutedColor = '#414854',
      blueColor = '#244fff',
      sealedColor = '#14161b'
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const selectedStory = () => (__win.location.hash === '#azhou' ? stories.azhou : stories.xiaoman)
    let story = __ctrl.getStory('10') || selectedStory()

    // Authentic 01/04/07/08 articulated ASCII bird atlas (blue + white gradient)
    const masks = Array.from({ length: 1 }, () =>
      document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
    )
    let pen
    const letters = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%"
    const atlas = __win.__SHARED_BIRD_ATLAS__,
      AW = 22,
      AH = 30
    let whiteAtlas = null
    function buildWhiteAtlas() {
      const cv = document.createElement('canvas')
      cv.width = atlas.naturalWidth
      cv.height = atlas.naturalHeight
      const cx = cv.getContext('2d')
      cx.drawImage(atlas, 0, 0)
      cx.globalCompositeOperation = 'source-in'
      const g = cx.createLinearGradient(0, 0, 0, AH * 3)
      g.addColorStop(0, '#244fff')
      g.addColorStop(0.332, '#244fff')
      g.addColorStop(0.334, '#5c82ff')
      g.addColorStop(0.665, '#5c82ff')
      g.addColorStop(0.667, '#dce7ff')
      g.addColorStop(1, '#dce7ff')
      cx.fillStyle = g
      cx.fillRect(0, 0, cv.width, cv.height)
      cx.globalCompositeOperation = 'source-over'
      whiteAtlas = cv
    }
    function markOn(ctx, img, index, band, x, y, w, h, a) {
      if (a <= 0.004 || !img || index < 0) return
      ctx.globalAlpha = min(1, a)
      ctx.drawImage(img, index * AW, band * AH, AW, AH, x - w * 0.5, y - h * 0.5, w, h)
    }
    function mark(index, band, x, y, w, h, a) {
      markOn(sky, atlas, index, band, x, y, w, h, a)
    }
    function markWhite(index, band, x, y, w, h, a) {
      markOn(sky, whiteAtlas || atlas, index, band, x, y, w, h, a)
    }

    const idxOf = (ch) => letters.indexOf(ch)
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map(idxOf)
      .filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/'].map(idxOf).filter((i) => i >= 0)
    const divIdleGlyphs = ['~', ':', '-', '=', '+', '/', '|', '^', '.'].map(idxOf).filter((i) => i >= 0)
    const divResGlyphs = ['#', '@', '&', '%', 'H', 'X', '=', '+', '0', '1', '5', '8']
      .map(idxOf)
      .filter((i) => i >= 0)
    const capShellGlyphs = ['.', ':', '~', '-', '=', '+', '/', 'o', '0', 'x', 'H', 'X', '#', '@']
      .map(idxOf)
      .filter((i) => i >= 0)
    const seamGlyphs = ['=', '-', '+', '~', '#'].map(idxOf).filter((i) => i >= 0)
    const wispGlyphs = ['.', ':', "'", '`', '~', '-', '+', '/', 'o', 'x'].map(idxOf).filter((i) => i >= 0)

    // Exact articulated 3D swallow from 04/07/08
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
    function bird(cx, cy, scale, angle, t, alphaMul = 1, useWhite = false, targetCtx = sky) {
      const adjT = t + __ctrl.wingOffset
      if (alphaMul > 0.02) __ctrl.reportBird(cx, cy, scale, angle, adjT, alphaMul, !!useWhite)
      if (__ctrl.suppressBird && !useWhite) return
      return __rawBird(cx, cy, scale, angle, adjT, alphaMul, useWhite, targetCtx)
    }
    function __rawBird(cx, cy, scale, angle, t, alphaMul = 1, useWhite = false, targetCtx = sky) {
      if (alphaMul <= 0.005) return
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
      const img = useWhite ? whiteAtlas || atlas : atlas
      for (let j = -gw; j < gw; j++) {
        const y = cy + (j + 0.5) * sy
        if (y < -sy || y > height + sy) continue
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
          markOn(
            targetCtx,
            img,
            key,
            band,
            x,
            y,
            sz * 1.25,
            sy * 1.34,
            a * min(1, 0.1 + inkVal * 1.32) * alphaMul,
          )
        }
      }
      targetCtx.globalAlpha = 1
    }

    // True 3D perspective ray-traced Bayer-dithered hollow capsule engine from 01-开场胶囊
    const CAP_N = 136 // Crisp volumetric raster resolution (reused buffers, <1.5ms/frame)
    const capBackCv = document.createElement('canvas')
    capBackCv.width = capBackCv.height = CAP_N
    const capBackCtx = capBackCv.getContext('2d')
    const capBackImg = capBackCtx.createImageData(CAP_N, CAP_N)
    const capFrontCv = document.createElement('canvas')
    capFrontCv.width = capFrontCv.height = CAP_N
    const capFrontCtx = capFrontCv.getContext('2d')
    const capFrontImg = capFrontCtx.createImageData(CAP_N, CAP_N)
    const capIntCv = document.createElement('canvas')
    capIntCv.width = capIntCv.height = 280
    const capIntCtx = capIntCv.getContext('2d')

    const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
    const CAP_R = 0.41,
      CAP_RIN = 0.335,
      CAP_H = 0.37 // Distinct hollow wall thickness (0.075)
    const CAP_L = -0.42,
      CAP_LY = -0.62,
      CAP_LZ = 0.66
    const CAP_LL = hypot(CAP_L, CAP_LY, CAP_LZ)
    const L_X = CAP_L / CAP_LL,
      L_Y = CAP_LY / CAP_LL,
      L_Z = CAP_LZ / CAP_LL
    const HX_raw = L_X,
      HY_raw = L_Y,
      HZ_raw = L_Z + 1,
      HL = hypot(HX_raw, HY_raw, HZ_raw)
    const H_X = HX_raw / HL,
      H_Y = HY_raw / HL,
      H_Z = HZ_raw / HL

    function makeRotMatrix(rx, ry, rz) {
      const cx = cos(rx),
        sx = sin(rx),
        cy = cos(ry),
        sy = sin(ry),
        cz = cos(rz),
        sz = sin(rz)
      // M = Rz * Ry * Rx (maps local -> camera)
      return [
        cy * cz,
        sx * sy * cz - cx * sz,
        cx * sy * cz + sx * sz,
        cy * sz,
        sx * sy * sz + cx * cz,
        cx * sy * sz - sx * cz,
        -sy,
        sx * cy,
        cx * cy,
      ]
    }

    // Analytical closed-form intersection with canonical hollow cup:
    // y = 0 is open mouth, cylinder extends down to y = +CAP_H, hemisphere cap to +(CAP_H+CAP_R)
    // Returns [fT,fNx,fNy,fNz,fKind (1=outer,2=rim), bT,bNx,bNy,bNz] in preallocated out[]
    const _hit = new Float64Array(9)
    function intersectCup(ox, oy, oz, dx, dy, dz, out) {
      let fT = 1e9,
        fNx = 0,
        fNy = 0,
        fNz = 0,
        fK = 0
      let bT = -1,
        bNx = 0,
        bNy = 0,
        bNz = 0
      const R2 = CAP_R * CAP_R,
        Rin2 = CAP_RIN * CAP_RIN,
        H = CAP_H

      // 1. Outer cylinder: x^2 + z^2 = R^2, 0 <= y <= H
      const aC = dx * dx + dz * dz
      if (aC > 1e-7) {
        const bC = 2 * (ox * dx + oz * dz)
        const cC = ox * ox + oz * oz - R2
        const discC = bC * bC - 4 * aC * cC
        if (discC >= 0) {
          const s = sqrt(discC),
            inv = 1 / (2 * aC)
          const t1 = (-bC - s) * inv,
            t2 = (-bC + s) * inv
          if (t1 > 0) {
            const y = oy + t1 * dy
            if (y >= 0 && y <= H && t1 < fT) {
              fT = t1
              fNx = (ox + t1 * dx) / CAP_R
              fNy = 0
              fNz = (oz + t1 * dz) / CAP_R
              fK = 1
            }
          }
          if (t2 > 0) {
            const y = oy + t2 * dy
            if (y >= 0 && y <= H && t2 > bT) {
              bT = t2
              bNx = (ox + t2 * dx) / CAP_R
              bNy = 0
              bNz = (oz + t2 * dz) / CAP_R
            }
          }
        }
      }
      // 2. Outer hemisphere: x^2 + (y-H)^2 + z^2 = R^2, y >= H
      const oyH = oy - H
      const bS = 2 * (ox * dx + oyH * dy + oz * dz)
      const cS = ox * ox + oyH * oyH + oz * oz - R2
      const discS = bS * bS - 4 * cS
      if (discS >= 0) {
        const s = sqrt(discS)
        const t1 = (-bS - s) * 0.5,
          t2 = (-bS + s) * 0.5
        if (t1 > 0) {
          const y = oy + t1 * dy
          if (y >= H && t1 < fT) {
            fT = t1
            fNx = (ox + t1 * dx) / CAP_R
            fNy = (y - H) / CAP_R
            fNz = (oz + t1 * dz) / CAP_R
            fK = 1
          }
        }
        if (t2 > 0) {
          const y = oy + t2 * dy
          if (y >= H && t2 > bT) {
            bT = t2
            bNx = (ox + t2 * dx) / CAP_R
            bNy = (y - H) / CAP_R
            bNz = (oz + t2 * dz) / CAP_R
          }
        }
      }
      // 3. Annular open mouth rim: y = 0, Rin^2 <= x^2 + z^2 <= R^2
      if (abs(dy) > 1e-6) {
        const tR = -oy / dy
        if (tR > 0 && tR < fT) {
          const x = ox + tR * dx,
            z = oz + tR * dz,
            rr = x * x + z * z
          if (rr >= Rin2 && rr <= R2) {
            fT = tR
            fNx = 0
            fNy = -1
            fNz = 0
            fK = 2
          }
        }
      }
      out[0] = fT
      out[1] = fNx
      out[2] = fNy
      out[3] = fNz
      out[4] = fK
      out[5] = bT
      out[6] = bNx
      out[7] = bNy
      out[8] = bNz
    }

    function projectPoint(lx, ly, lz, M, camDist = 3.45) {
      // local -> camera
      const cx = M[0] * lx + M[1] * ly + M[2] * lz
      const cy = M[3] * lx + M[4] * ly + M[5] * lz
      const cz = M[6] * lx + M[7] * ly + M[8] * lz
      // Invert perspective mapping used by rays: Oc=(u*.18,v*.18,camDist), Dc=norm(u*.92,v*.92,-camDist)
      // Exact forward perspective projection matching ray parameter:
      const d = max(0.4, camDist - cz)
      const u = cx * (camDist / (d * 1.08))
      const v = cy * (camDist / (d * 1.08))
      return [u, v, cz]
    }

    // Compute camera-to-sheet transform & mouth projection for Layer 2 interior world
    function getCapPose(tSealed, live, openSep, openT, dragLift) {
      let sep = 0,
        rx = 0.46,
        ry = -0.22 + sin(live * 0.62) * 0.2,
        rz = 0.56
      let topRx = 0,
        topRy = 0,
        topRz = 0,
        botRx = 0,
        botRy = 0,
        botRz = 0
      let topShiftX = 0,
        botShiftX = 0
      if (phase === 'sealed') {
        const appearU = ease(CHAOS_END, APPEAR_END, tSealed)
        const closeU = ease(PACK_END, CLOSE_END, tSealed)
        // Start wide open (0.60) so empty hollow mouths are unmistakably readable!
        sep = lerp(0.6, 0.0, closeU)
        // Slight expressive pitch open while catching fragments
        rx = 0.48 + 0.14 * (1 - closeU) + sin(live * 0.9) * 0.04
        ry = -0.24 + sin(live * 0.65) * 0.22 + (1 - appearU) * 0.5
        rz = 0.58 - 0.14 * (1 - closeU) + sin(live * 0.7) * 0.035
        if (dragLift > 0) {
          sep += clamp(dragLift / 165, 0, 0.34)
        }
      } else if (phase === 'opening') {
        const bU = clamp((openT - 0.18) / 0.84)
        sep = easeOutCubic(bU) * 1.75
        const tumble = easeInOutCubic(bU)
        rx = 0.46
        ry = -0.22
        rz = 0.56
        topRx = -tumble * 0.72
        topRy = tumble * 0.85
        topRz = -tumble * 0.62
        botRx = tumble * 0.64
        botRy = -tumble * 0.74
        botRz = tumble * 0.58
        topShiftX = tumble * 0.32
        botShiftX = -tumble * 0.28
      }
      const M_top = makeRotMatrix(rx + topRx, ry + topRy, rz + topRz)
      const M_bot = makeRotMatrix(rx + botRx, ry + botRy, rz + botRz)
      const M_mid = makeRotMatrix(rx, ry, rz)
      return { sep, rx, ry, rz, M_top, M_bot, M_mid, topShiftX, botShiftX }
    }

    function renderCapsuleBuffers(pose, fillLevel, energy, live, usePaper, alphaMul, lockFlash) {
      const N = CAP_N,
        bd = capBackImg.data,
        fd = capFrontImg.data
      bd.fill(0)
      fd.fill(0)
      const { sep, M_top, M_bot, topShiftX, botShiftX } = pose
      const halfSep = sep * 0.52
      const camDist = 3.45
      const viewSpan = 1.18 + min(sep * 0.48, 0.55)
      const invN = 2 / N
      const aScale = clamp(alphaMul)

      // Centers in camera space: lower cup at +halfSep along local Y, upper cap at -halfSep along local Y
      const tCx = M_top[1] * -halfSep + topShiftX,
        tCy = M_top[4] * -halfSep,
        tCz = M_top[7] * -halfSep
      const bCx = M_bot[1] * +halfSep + botShiftX,
        bCy = M_bot[4] * +halfSep,
        bCz = M_bot[7] * +halfSep
      const maxRad2 = (CAP_H + CAP_R + 0.08) ** 2

      const hitB = _hit
      let k = 0
      for (let j = 0; j < N; j++) {
        const v = ((j + 0.5) * invN - 1) * viewSpan
        const by = (j & 3) * 4
        for (let i = 0; i < N; i++, k += 4) {
          const u = ((i + 0.5) * invN - 1) * viewSpan
          const bayer = BAYER4[by + (i & 3)] / 16 - 0.5
          // Perspective ray in camera space
          const ocx = u * 0.18,
            ocy = v * 0.18,
            ocz = camDist
          let dcx = u * 0.92,
            dcy = v * 0.92,
            dcz = -camDist
          const dl = 1 / hypot(dcx, dcy, dcz)
          dcx *= dl
          dcy *= dl
          dcz *= dl

          let bestFT = 1e9,
            fNx = 0,
            fNy = 0,
            fNz = 0,
            fK = 0,
            fIsTop = false,
            fLocalY = 0
          let bestBT = 1e9,
            bNx = 0,
            bNy = 0,
            bNz = 0,
            bIsTop = false,
            bLocalY = 0

          // --- Test lower cup (half = +1, M_bot) ---
          {
            const px = ocx - bCx,
              py = ocy - bCy,
              pz = ocz - bCz
            // Transform into local space (transpose of M_bot)
            const ox = M_bot[0] * px + M_bot[3] * py + M_bot[6] * pz
            const oy = M_bot[1] * px + M_bot[4] * py + M_bot[7] * pz
            const oz = M_bot[2] * px + M_bot[5] * py + M_bot[8] * pz
            const dx = M_bot[0] * dcx + M_bot[3] * dcy + M_bot[6] * dcz
            const dy = M_bot[1] * dcx + M_bot[4] * dcy + M_bot[7] * dcz
            const dz = M_bot[2] * dcx + M_bot[5] * dcy + M_bot[8] * dcz
            // Bounding sphere quick reject (sphere centered at (0, H*0.5, 0))
            const qy = oy - CAP_H * 0.5
            const bb = ox * dx + qy * dy + oz * dz
            if (ox * ox + qy * qy + oz * oz - bb * bb < maxRad2) {
              intersectCup(ox, oy, oz, dx, dy, dz, hitB)
              if (hitB[4] > 0 && hitB[0] < bestFT) {
                bestFT = hitB[0]
                fIsTop = false
                fK = hitB[4]
                const lnx = hitB[1],
                  lny = hitB[2],
                  lnz = hitB[3]
                fNx = M_bot[0] * lnx + M_bot[1] * lny + M_bot[2] * lnz
                fNy = M_bot[3] * lnx + M_bot[4] * lny + M_bot[5] * lnz
                fNz = M_bot[6] * lnx + M_bot[7] * lny + M_bot[8] * lnz
                fLocalY = oy + bestFT * dy
              }
              if (hitB[5] > 0 && hitB[5] < bestBT) {
                bestBT = hitB[5]
                bIsTop = false
                const lnx = hitB[6],
                  lny = hitB[7],
                  lnz = hitB[8]
                bNx = M_bot[0] * lnx + M_bot[1] * lny + M_bot[2] * lnz
                bNy = M_bot[3] * lnx + M_bot[4] * lny + M_bot[5] * lnz
                bNz = M_bot[6] * lnx + M_bot[7] * lny + M_bot[8] * lnz
                bLocalY = oy + bestBT * dy
              }
            }
          }

          // --- Test upper cap (half = -1, M_top, reuse intersectCup with negated y) ---
          {
            const px = ocx - tCx,
              py = ocy - tCy,
              pz = ocz - tCz
            const ox = M_top[0] * px + M_top[3] * py + M_top[6] * pz
            const oy = -(M_top[1] * px + M_top[4] * py + M_top[7] * pz)
            const oz = M_top[2] * px + M_top[5] * py + M_top[8] * pz
            const dx = M_top[0] * dcx + M_top[3] * dcy + M_top[6] * dcz
            const dy = -(M_top[1] * dcx + M_top[4] * dcy + M_top[7] * dcz)
            const dz = M_top[2] * dcx + M_top[5] * dcy + M_top[8] * dcz
            const qy = oy - CAP_H * 0.5
            const bb = ox * dx + qy * dy + oz * dz
            if (ox * ox + qy * qy + oz * oz - bb * bb < maxRad2) {
              intersectCup(ox, oy, oz, dx, dy, dz, hitB)
              if (hitB[4] > 0 && hitB[0] < bestFT) {
                bestFT = hitB[0]
                fIsTop = true
                fK = hitB[4]
                const lnx = hitB[1],
                  lny = -hitB[2],
                  lnz = hitB[3]
                fNx = M_top[0] * lnx + M_top[1] * lny + M_top[2] * lnz
                fNy = M_top[3] * lnx + M_top[4] * lny + M_top[5] * lnz
                fNz = M_top[6] * lnx + M_top[7] * lny + M_top[8] * lnz
                fLocalY = oy + bestFT * dy
              }
              if (hitB[5] > 0 && hitB[5] < bestBT) {
                bestBT = hitB[5]
                bIsTop = true
                const lnx = hitB[6],
                  lny = -hitB[7],
                  lnz = hitB[8]
                bNx = M_top[0] * lnx + M_top[1] * lny + M_top[2] * lnz
                bNy = M_top[3] * lnx + M_top[4] * lny + M_top[5] * lnz
                bNz = M_top[6] * lnx + M_top[7] * lny + M_top[8] * lnz
                bLocalY = oy + bestBT * dy
              }
            }
          }

          // Shade concave inner cavity (BACK layer — sits BEHIND falling fragments & living bird!)
          if (bestBT < 1e8) {
            // Flip normal inward for concave shading
            const inx = -bNx,
              iny = -bNy,
              inz = -bNz
            const ndl = max(0, inx * L_X + iny * L_Y + inz * L_Z)
            const depthShade = clamp(1 - (bLocalY / (CAP_H + CAP_R)) * 0.72)
            const cavityLit = clamp(
              0.12 + 0.48 * ndl * depthShade + (bIsTop ? 0.06 : fillLevel * 0.26 * (1 - depthShade * 0.4)),
            )
            const dithered = clamp(cavityLit + bayer * 0.2)
            if (usePaper) {
              // Deep cobalt-blue cavity so white bird & glyphs inside pop with crisp contrast
              const r = round(lerp(16, 66, dithered))
              const g = round(lerp(34, 108, dithered))
              const b = round(lerp(146, 248, dithered))
              bd[k] = r
              bd[k + 1] = g
              bd[k + 2] = b
              bd[k + 3] = round((bIsTop ? 226 : 214) * aScale)
            } else {
              const r = round(lerp(8, 30, dithered))
              const g = round(lerp(14, 58, dithered))
              const b = round(lerp(38, 178, dithered))
              const innerRimGlow = bLocalY < 0.09 ? 0.28 : 0
              bd[k] = min(255, round(r + innerRimGlow * 36))
              bd[k + 1] = min(255, round(g + innerRimGlow * 68))
              bd[k + 2] = min(255, round(b + innerRimGlow * 145))
              bd[k + 3] = round((bIsTop ? 232 : 220) * aScale)
            }
          }

          // Shade front translucent glass shell + crisp annular open-mouth rim (FRONT layer!)
          if (bestFT < 1e8) {
            const ndv = max(0, fNz)
            const ndl = max(0, fNx * L_X + fNy * L_Y + fNz * L_Z)
            const spec = pow(max(0, fNx * H_X + fNy * H_Y + fNz * H_Z), 15)
            const fresnel = pow(clamp(1 - ndv), 2.2)
            const isRim = fK === 2
            const isOutline = ndv < 0.26

            if (usePaper) {
              if (isRim) {
                fd[k] = 24
                fd[k + 1] = 26
                fd[k + 2] = 32
                fd[k + 3] = round(240 * aScale)
              } else if (isOutline) {
                fd[k] = 24
                fd[k + 1] = 44
                fd[k + 2] = 160
                fd[k + 3] = round(220 * aScale)
              } else {
                const shade = clamp(0.22 + 0.55 * ndl + 0.65 * spec + 0.25 * fresnel + bayer * 0.16)
                fd[k] = round(lerp(36, 195, shade))
                fd[k + 1] = round(lerp(79, 212, shade))
                fd[k + 2] = 255
                const baseA = fIsTop ? 74 + 78 * shade : 32 + 114 * fresnel + 96 * spec
                fd[k + 3] = round(clamp(baseA, 24, 192) * aScale)
              }
            } else {
              if (isRim) {
                const rimLit = clamp(0.78 + 0.22 * ndl + lockFlash * 0.22)
                fd[k] = round(lerp(212, 250, rimLit))
                fd[k + 1] = round(lerp(216, 250, rimLit))
                fd[k + 2] = round(lerp(224, 246, rimLit))
                fd[k + 3] = round(250 * aScale)
              } else if (isOutline) {
                const edgeLit = ndl > 0.32 || fresnel > 0.72
                if (edgeLit) {
                  fd[k] = 244
                  fd[k + 1] = 246
                  fd[k + 2] = 252
                  fd[k + 3] = round(240 * aScale)
                } else {
                  fd[k] = 40
                  fd[k + 1] = 70
                  fd[k + 2] = 190
                  fd[k + 3] = round(230 * aScale)
                }
              } else if (fIsTop) {
                const tone = clamp(
                  0.32 + 0.46 * ndl + 0.78 * spec + 0.34 * fresnel + energy * 0.08 + lockFlash * 0.18,
                )
                const d = clamp(tone + bayer * 0.16)
                const crisp = d > 0.64
                fd[k] = crisp ? 248 : round(lerp(96, 204, d))
                fd[k + 1] = crisp ? 248 : round(lerp(112, 214, d))
                fd[k + 2] = crisp ? 246 : round(lerp(146, 242, d))
                const a = lerp(
                  56,
                  222,
                  clamp(fresnel * 0.85 + spec * 1.2 + ndl * 0.22 + (d > 0.76 ? 0.32 : 0)),
                )
                fd[k + 3] = round(clamp(a, 56, 226) * aScale)
              } else {
                const tone = clamp(
                  0.16 + 0.4 * ndl + 0.88 * spec + 0.48 * fresnel + fillLevel * 0.12 + lockFlash * 0.16,
                )
                const d = clamp(tone + bayer * 0.14)
                const hl = spec > 0.24 || fresnel > 0.68
                fd[k] = hl ? 248 : round(lerp(110, 212, d))
                fd[k + 1] = hl ? 248 : round(lerp(134, 224, d))
                fd[k + 2] = hl ? 246 : round(lerp(190, 255, d))
                const a = 26 + 186 * fresnel + 205 * spec + energy * 20 * d
                fd[k + 3] = round(clamp(a, 26, 230) * aScale)
              }
            }
          }
        }
      }
      capBackCtx.putImageData(capBackImg, 0, 0)
      capFrontCtx.putImageData(capFrontImg, 0, 0)
      return viewSpan
    }

    // Interior capsule clip path from 01-开场胶囊
    function traceCapsuleInterior(ctx, cx, cy, drawSz, viewSpan, pose, isOpen) {
      const { M_mid, M_bot, sep } = pose
      const toScr = (lx, ly, lz, M) => {
        const p = projectPoint(lx, ly, lz, M)
        return [cx + (p[0] / viewSpan) * (drawSz * 0.5), cy + (p[1] / viewSpan) * (drawSz * 0.5)]
      }
      ctx.beginPath()
      if (isOpen) {
        // Clip to lower hollow cup interior so rising ASCII fills ONLY the lower cup while falling in!
        const pts = []
        for (let i = 0; i <= 12; i++) {
          const th = (i / 12) * PI // bottom arc
          pts.push(toScr(CAP_RIN * cos(th), CAP_H + CAP_RIN * sin(th) * 0.82, 0, M_bot))
        }
        for (let i = 12; i >= 0; i--) {
          const th = PI + (i / 12) * PI // mouth back rim ellipse
          pts.push(toScr(CAP_RIN * cos(th), sep * 0.52 - 0.02, CAP_RIN * sin(th) * 0.45, M_bot))
        }
        ctx.moveTo(pts[0][0], pts[0][1])
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
        ctx.closePath()
      } else {
        // Closed capsule interior: sample silhouette around vertical capsule outline
        const steps = 28
        const halfH = CAP_H,
          r = CAP_RIN * 1.02
        for (let i = 0; i <= steps; i++) {
          const a = i / steps
          let lx, ly
          if (a < 0.25) {
            const th = PI * (a / 0.25)
            lx = r * cos(th)
            ly = halfH + r * sin(th)
          } else if (a < 0.5) {
            const u = (a - 0.25) / 0.25
            lx = -r
            ly = lerp(halfH, -halfH, u)
          } else if (a < 0.75) {
            const th = PI + PI * ((a - 0.5) / 0.25)
            lx = r * cos(th)
            ly = -halfH + r * sin(th)
          } else {
            const u = (a - 0.75) / 0.25
            lx = r
            ly = lerp(-halfH, halfH, u)
          }
          const p = toScr(lx, ly, 0, M_mid)
          if (i === 0) ctx.moveTo(p[0], p[1])
          else ctx.lineTo(p[0], p[1])
        }
        ctx.closePath()
      }
    }

    // Typography helpers (identical to 01-开场胶囊)
    const textFont = (size, bold) =>
      (bold ? '600 ' : '400 ') +
      (size * 0.92).toFixed(1) +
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
    function print(ctx, obj, opacity = 1, color = inkColor, litColor = blueColor) {
      if (!obj || opacity <= 0.001) return
      ctx.globalAlpha = min(1, opacity)
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      for (const g of obj.glyphs) {
        ctx.fillStyle = g.lit ? litColor : color
        ctx.fillText(g.g, g.x, g.y)
      }
      ctx.globalAlpha = 1
    }
    function printScrambleReveal(ctx, obj, tEff, live, cfg) {
      if (!obj) return
      const baseColor = cfg.baseColor || inkColor
      const litColor = cfg.litColor || blueColor
      const useWhite = !!cfg.white
      if (motion.matches || tEff >= cfg.start + cfg.span + cfg.charDur + 0.12) {
        print(ctx, obj, 1, baseColor, litColor)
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
        const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * 0.08
        const p = clamp((tEff - startT) / cfg.charDur)
        const cx = g.x + g.w * 0.5
        if (p < 0.92) {
          const sA = bedA * (1 - ease(0.35, 0.92, p)) * (isPunct ? 0.38 : 0.88)
          const h1 = hash(i * 89 + tickBase * 31)
          const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
          const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (isPunct ? 1.4 : 2.8)
          const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (isPunct ? 1.4 : 2.6)
          markOn(
            ctx,
            useWhite ? whiteAtlas || atlas : atlas,
            gIdx,
            2,
            cx + jx,
            g.y + jy,
            obj.size * 0.64,
            obj.size * 0.78,
            sA,
          )
          if (!isPunct && p < 0.55) {
            const h2 = hash(i * 131 + tickBase * 47)
            const gIdx2 = softGlyphs[floor(h2 * softGlyphs.length)] || 0
            markOn(
              ctx,
              useWhite ? whiteAtlas || atlas : atlas,
              gIdx2,
              0,
              cx - jx * 1.2,
              g.y - jy * 1.1,
              obj.size * 0.48,
              obj.size * 0.58,
              sA * 0.52,
            )
          }
        }
        const cA = ease(0.28, 0.95, p)
        if (cA > 0.01) {
          ctx.globalAlpha = cA
          ctx.fillStyle = p < 0.7 ? (useWhite ? '#7c9bff' : blueColor) : g.lit ? litColor : baseColor
          ctx.fillText(g.g, g.x, g.y)
        }
      }
      ctx.globalAlpha = 1
    }

    // Inbound ASCII shards & tiny pill wisps (same aesthetic as 01-开场胶囊)
    const WISP_COUNT = 32
    const wisps = Array.from({ length: WISP_COUNT }, (_, i) => {
      const side = i % 4
      const x =
        side === 0 ? 38 + hash(i * 17) * 78 : side === 1 ? 274 + hash(i * 23) * 82 : 42 + hash(i * 31) * 306
      const y =
        side === 2 ? 140 + hash(i * 37) * 88 : side === 3 ? 470 + hash(i * 41) * 88 : 170 + hash(i * 43) * 360
      const gIdx = wispGlyphs[floor(hash(i * 101 + 5) * wispGlyphs.length)] || 0
      const isChip = i % 5 === 0
      return {
        sx: x,
        sy: y,
        rot: (hash(i * 53) - 0.5) * 1.4,
        bobPh: hash(i * 59) * tau,
        bobAmp: 5 + hash(i * 67) * 10,
        delay: (i / WISP_COUNT) * 0.72 + hash(i * 71) * 0.16,
        dur: 0.68 + hash(i * 79) * 0.26,
        gIdx,
        isChip,
        w: 18 + floor(hash(i * 83) * 24),
        id: i,
        sz: 0.85 + hash(i * 113 + 7) * 0.55,
      }
    })

    // Layout metrics
    let height = 844,
      ratio = 1,
      c = 0,
      isCompact = false
    let headY = 48,
      subY = 86,
      skyMidY = 250,
      birdScale = 0.72
    let composerY = 490,
      writeActionsY = 732
    let capX = 195,
      capY = 330,
      capScale = 0.98,
      closingY = 538,
      summaryY = 622,
      sealedActionsY = 732
    let writeHeadObj, sealedHeadObj, closingObj
    let blueDotPattern = null,
      paperDotPattern = null,
      maxWaveR = 980

    // State machine
    const SEAL_DUR = 3.6
    const WAVE_END = 0.88
    const CAP_APPEAR_END = 1.02
    const INHALE_START = 0.68
    const CLOSE_START = 2.18
    const CLOSE_END = 2.98

    let ready = false,
      raf = 0,
      lastNow = 0
    let phase = 'write' // 'write' | 'sealing' | 'sealed'
    let sealT = 0,
      liveT = 0,
      nudgeT = 0
    let sealedNote = '',
      sealedAtIso = '',
      peekOpen = false,
      isComposing = false,
      toastTimer = 0
    let inhaleTokens = []

    function sanitizeNote(raw) {
      return raw
        .replace(/\r?\n+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, 48)
    }

    function tokenizeNote(note) {
      const clean = sanitizeNote(note)
      const items = []
      if (clean) {
        // Break user's note into poetic 3-5 char floating phrases so their actual words dive into the cup
        const parts = clean
          .split(/[，。！？；、：,.;:!?]+/)
          .map((s) => s.trim())
          .filter(Boolean)
        for (const part of parts) {
          const chars = [...part]
          if (chars.length <= 5) items.push(part)
          else {
            for (let i = 0; i < chars.length; i += 4) {
              const seg = chars.slice(i, i + 4).join('')
              if (seg) items.push(seg)
              if (items.length >= 8) break
            }
          }
          if (items.length >= 8) break
        }
      }
      // Top up with a few subtle year echoes so the capsule feels full of 2026 + the note
      for (const tok of story.fallbackTokens) {
        if (items.length >= 10) break
        items.push(tok)
      }
      const spots = [
        [82, 196],
        [296, 182],
        [68, 314],
        [318, 298],
        [88, 430],
        [306, 418],
        [132, 166],
        [258, 470],
        [74, 506],
        [296, 502],
      ]
      return items.slice(0, 10).map((text, i) => ({
        text,
        sx: spots[i][0],
        sy: spots[i][1],
        bobPh: i * 1.29,
        bobAmp: 5 + (i % 3) * 3,
        delay: 0.04 + i * 0.085,
        dur: 0.82,
        isUser:
          i < min(8, clean ? items.length : 0) && clean.length > 0 && !story.fallbackTokens.includes(text),
      }))
    }

    function buildDotPatterns() {
      const mk = (color, alpha) => {
        const cv = document.createElement('canvas')
        cv.width = 25
        cv.height = 25
        const cx = cv.getContext('2d')
        cx.fillStyle = color
        cx.globalAlpha = alpha
        for (const [x, y] of [
          [6.25, 6.25],
          [18.75, 6.25],
          [6.25, 18.75],
          [18.75, 18.75],
        ]) {
          cx.beginPath()
          cx.arc(x, y, 0.88, 0, tau)
          cx.fill()
        }
        return bg.createPattern(cv, 'repeat')
      }
      blueDotPattern = mk('#fafaf6', 0.085)
      paperDotPattern = mk(mutedColor, 0.26)
    }

    // Paper <-> Matte Dark-Capsule circular polarity wave (exact reverse mirror of 01-开场胶囊!)
    function drawBackground(_blueWaveR) {
      bg.save()
      bg.fillStyle = paperColor
      bg.fillRect(0, 0, 390, height)
      if (paperDotPattern) {
        bg.fillStyle = paperDotPattern
        bg.fillRect(0, 0, 390, height)
      }
      if (phase === 'write') {
        bg.globalAlpha = 0.68
        bg.fillStyle = paperColor
        bg.fillRect(18, composerY - 18, 354, 132)
        bg.globalAlpha = 1
      }
      bg.restore()
    }

    function drawSealWaveRing(waveR, alpha) {
      if (waveR < 18 || waveR > maxWaveR * 0.97 || alpha <= 0.01) return
      const n = clamp(round(waveR * 0.34), 24, 96)
      for (let i = 0; i < n; i++) {
        const th = (i / n) * tau + waveR * 0.005
        const x = capX + cos(th) * waveR,
          y = capY + sin(th) * waveR
        if (x < -18 || x > 408 || y < -18 || y > height + 18) continue
        const gIdx = scrambleGlyphs[floor(hash(i * 53 + round(waveR * 0.4)) * scrambleGlyphs.length)] || 6
        mark(gIdx, i % 2 ? 2 : 0, x, y, 9.5, 11.5, alpha * (0.46 + 0.44 * hash(i * 19)))
      }
      sky.globalAlpha = 1
    }

    function getCapPose(tSeal, live) {
      let sep = 0,
        rx = 0.46,
        ry = -0.22 + sin(live * 0.62) * 0.2,
        rz = 0.56
      if (phase === 'sealing') {
        const appearU = ease(0.26, CAP_APPEAR_END, tSeal)
        const closeU = ease(CLOSE_START, CLOSE_END, tSeal)
        sep = lerp(0.62, 0.0, closeU)
        rx = 0.48 + 0.14 * (1 - closeU) + sin(live * 0.9) * 0.04
        ry = -0.24 + sin(live * 0.65) * 0.22 + (1 - appearU) * 0.5
        rz = 0.58 - 0.14 * (1 - closeU) + sin(live * 0.7) * 0.035
      } else {
        // Gentle living bob + tap nudge when sealed
        const nAmt = nudgeT > 0 ? sin(nudgeT * PI) * 0.14 : 0
        rx = 0.46 + nAmt
        ry = -0.22 + sin(live * 0.62) * 0.2 + nAmt * 0.9
        rz = 0.56 + sin(live * 0.7) * 0.03
      }
      const M_top = makeRotMatrix(rx, ry, rz)
      const M_bot = makeRotMatrix(rx, ry, rz)
      const M_mid = makeRotMatrix(rx, ry, rz)
      return { sep, rx, ry, rz, M_top, M_bot, M_mid, topShiftX: 0, botShiftX: 0 }
    }

    function drawInhaleLayer(tSeal, live, mouthX, mouthY, behindFront) {
      if (phase !== 'sealing') return
      // 1. ASCII wisps & tiny dialogue chips curving over rim into lower cup
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i]
        const u = tSeal < INHALE_START ? 0 : clamp((tSeal - (INHALE_START + w.delay * 0.9)) / w.dur)
        if (u <= 0 || u >= 1) continue
        const isInside = u > 0.62
        if (isInside !== behindFront) continue
        const x0 = w.sx + sin(live * 1.1 + w.bobPh) * w.bobAmp * 0.6
        const y0 = w.sy + cos(live * 1.4 + w.bobPh) * w.bobAmp
        const cpx = lerp(x0, mouthX, 0.58)
        const cpy = min(y0, mouthY) - 42 - hash(w.id * 29) * 36
        const eu = easeInOutCubic(u),
          mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 14)
        const a =
          ease(INHALE_START, INHALE_START + 0.25, tSeal) * (1 - ease(0.78, 1, u)) * (w.isChip ? 0.74 : 0.88)
        const sc = lerp(1, 0.5, eu)
        if (w.isChip) {
          sky.save()
          sky.translate(px, py)
          sky.rotate(w.rot * (1 - eu))
          sky.globalAlpha = a
          sky.strokeStyle = behindFront ? 'rgba(250,250,246,.78)' : 'rgba(36,79,255,.62)'
          sky.lineWidth = 1
          sky.fillStyle = behindFront ? 'rgba(250,250,246,.22)' : 'rgba(36,79,255,.10)'
          const rw = w.w * sc,
            rh = 7 * sc
          sky.beginPath()
          sky.roundRect(-rw / 2, -rh / 2, rw, rh, 3.5 * sc)
          sky.fill()
          sky.stroke()
          sky.restore()
        } else {
          if (behindFront)
            markWhite(w.gIdx, u > 0.45 ? 2 : 1, px, py, (7 + w.sz * 4) * sc, (9 + w.sz * 4.5) * sc, a)
          else mark(w.gIdx, u > 0.45 ? 2 : 0, px, py, (7 + w.sz * 4) * sc, (9 + w.sz * 4.5) * sc, a)
        }
      }

      // 2. Readable tokens from the user's 2027 note + year echoes diving straight into the cup
      sky.save()
      sky.font = textFont(13.5, false)
      sky.textBaseline = 'middle'
      sky.textAlign = 'center'
      for (let i = 0; i < inhaleTokens.length; i++) {
        const f = inhaleTokens[i]
        const u = tSeal < INHALE_START ? 0 : clamp((tSeal - (INHALE_START + f.delay)) / f.dur)
        if (u <= 0 || u >= 1) continue
        const isInside = u > 0.64
        if (isInside !== behindFront) continue
        const x0 = f.sx + sin(live * 0.95 + f.bobPh) * 4.5
        const y0 = f.sy + cos(live * 1.15 + f.bobPh) * f.bobAmp
        const cpx = lerp(x0, mouthX, 0.55)
        const cpy = min(y0, mouthY) - 48
        const eu = easeInOutCubic(u),
          mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 16)
        const a = ease(INHALE_START, INHALE_START + 0.26, tSeal) * (1 - ease(0.72, 1, u))
        const sc = lerp(1, 0.42, eu)
        sky.save()
        sky.translate(px, py)
        sky.scale(sc, sc)
        sky.globalAlpha = a
        sky.fillStyle = behindFront ? '#fafaf6' : f.isUser ? blueColor : inkColor
        sky.fillText(f.text, 0, 0)
        sky.restore()
      }
      sky.restore()

      // 3. Orbiting motes once capsule seals
      if (!behindFront && tSeal >= CLOSE_START + 0.3) {
        const idleA = ease(CLOSE_START + 0.3, SEAL_DUR, tSeal)
        drawOrbitMotes(idleA, live)
      }
    }

    function drawOrbitMotes(alpha, live) {
      for (let i = 0; i < 14; i++) {
        const ang = hash(i * 37 + 5) * tau + live * (0.32 + 0.18 * hash(i * 19))
        const r = (96 + hash(i * 53 + 9) * 42) * capScale
        const px = capX + cos(ang) * r,
          py = capY + sin(ang) * r * 0.95 + sin(live * 1.5 + i) * 4
        const a = alpha * (0.26 + 0.34 * sin(live * 2.4 + i * 1.7))
        mark(i % 3 === 0 ? idxOf('+') : idxOf('.'), i % 2 ? 2 : 0, px, py, 6.5 * capScale, 8 * capScale, a)
      }
    }

    function drawCapsuleAssembly(tSeal, live) {
      const isSealed = phase === 'sealed'
      const appearU = isSealed ? 1 : ease(0.26, CAP_APPEAR_END - 0.12, tSeal)
      if (appearU <= 0.01) return
      const isStatic = motion.matches
      const thumpPhase = (live * 0.55) % 1
      const thump =
        isSealed && !isStatic && thumpPhase < 0.16 ? sin((thumpPhase / 0.16) * PI) * 2.4 * capScale : 0
      const lockFlash =
        !isSealed && !isStatic
          ? max(0, 1 - abs(tSeal - CLOSE_END) / 0.28) * (tSeal >= CLOSE_END - 0.08 ? 1 : 0)
          : 0
      const fillLevel = isSealed ? 1 : ease(INHALE_START + 0.12, CLOSE_START + 0.12, tSeal)
      const procEnergy = isSealed ? 1 : ease(CLOSE_END - 0.32, SEAL_DUR - 0.25, tSeal)

      const pose = getCapPose(tSeal, live)
      const wobbleY = (pose.sep > 0 ? 0 : sin(live * 1.8) * 2.8 * capScale) + thump * 0.4
      const cxB = capX + thump * sin(live * 14) * 0.8
      const cyB = capY + wobbleY
      const drawSz = round(282 * capScale * lerp(0.7, 1.0, easeOutCubic(appearU)))
      const halfSz = drawSz * 0.5

      // Ambient halo removed for crisp 1-bit print aesthetic

      const viewSpan = renderCapsuleBuffers(pose, fillLevel, procEnergy, live, true, appearU, lockFlash)
      const mP = projectPoint(0, pose.sep * 0.52 + 0.12, 0, pose.M_bot)
      const mouthX = cxB + (mP[0] / viewSpan) * halfSz
      const mouthY = cyB + (mP[1] / viewSpan) * halfSz

      // LAYER 1: Concave inner cavity
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capBackCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // LAYER 2: Occluded interior (rising white ASCII + stirring white bird!)
      if (fillLevel > 0.02 || procEnergy > 0.05) {
        const isClosed = isSealed || tSeal >= CLOSE_END - 0.14
        sky.save()
        traceCapsuleInterior(sky, cxB, cyB, drawSz, viewSpan, pose, !isClosed)
        sky.clip()

        const denseCount = round(lerp(12, 42, fillLevel) * (isClosed ? 1.0 : 0.8))
        const fillTop = lerp(cyB + 92 * capScale, cyB - 86 * capScale, fillLevel)
        const tickB = isStatic ? 0 : floor(live * (6.5 + procEnergy * 5.0))
        for (let i = 0; i < denseCount; i++) {
          const gx = cxB + (hash(i * 37 + tickB * 3) - 0.5) * 96 * capScale
          const gy = lerp(fillTop, cyB + 92 * capScale, hash(i * 53 + tickB * 5))
          const p = hash(i * 71 + tickB * 11)
          const gIdx = scrambleGlyphs[floor(p * scrambleGlyphs.length)] || 6
          const band = p > 0.62 ? 2 : p > 0.28 ? 1 : 0
          const a = clamp((0.24 + 0.38 * p) * fillLevel * (1 - pose.sep * 0.85)) * appearU
          markWhite(gIdx, band, gx, gy, (8.0 + p * 3.5) * capScale, (9.8 + p * 4.0) * capScale, a)
        }

        // Living white winged creature flapping inside the sealed capsule (enlarged 1.5x!)
        if (procEnergy > 0.08 && pose.sep < 0.35) {
          const bStir = procEnergy * (1 - pose.sep * 2.5) * appearU
          const bx = cxB + (isStatic ? 0 : sin(live * 1.65) * 8 * capScale)
          const by = cyB + (isStatic ? -2 * capScale : cos(live * 1.25) * 7 * capScale - 2 * capScale)
          const bRot = -0.46 + (isStatic ? 0 : sin(live * 2.1) * 0.22)
          const bScale = 0.66 * capScale * (1 + (isStatic ? 0 : 0.06 * sin(live * 3.2)))
          bird(bx, by, bScale, bRot, isStatic ? 1.2 : live * 1.35, min(1, bStir), true, sky)
        }
        sky.restore()
      }

      // Fragments diving inside lower cup
      if (!isSealed) drawInhaleLayer(tSeal, live, mouthX, mouthY, true)

      // LAYER 3: Translucent front glass shell & crisp white cut rim
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capFrontCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // Outer ASCII shimmer across closed glass
      if (procEnergy > 0.15 && pose.sep < 0.22 && appearU > 0.1) {
        const tickO = isStatic ? 0 : floor(live * 7.5)
        const shN = round(34 * procEnergy)
        const { M_mid } = pose
        for (let i = 0; i < shN; i++) {
          const th = (hash(i * 41 + (isStatic ? 0 : floor(live * 1.5) * 7)) - 0.5) * 2.4
          const ly = (hash(i * 29 + 13) - 0.5) * (CAP_H * 2 + CAP_R * 1.1)
          const r = abs(ly) > CAP_H ? sqrt(max(0, CAP_R * CAP_R - (abs(ly) - CAP_H) ** 2)) : CAP_R
          const lx = r * 1.02 * sin(th),
            lz = r * 1.02 * cos(th)
          const p = projectPoint(lx, ly, lz, M_mid)
          if (p[2] < 0) continue
          const px = cxB + (p[0] / viewSpan) * halfSz,
            py = cyB + (p[1] / viewSpan) * halfSz
          const gIdx = scrambleGlyphs[floor(hash(i * 67 + tickO * 17) * scrambleGlyphs.length)] || 4
          const pulse = isStatic ? 0.72 : 0.35 + 0.65 * sin(live * 4.5 + i * 1.9)
          markWhite(
            gIdx,
            pulse > 0.6 ? 2 : 1,
            px,
            py,
            6.8 * capScale,
            8.4 * capScale,
            pulse * procEnergy * 0.68 * appearU,
          )
        }
      }

      // Lock-in seam pulse ring when halves latch shut
      if (lockFlash > 0.01) {
        const ringR = (72 + (1 - lockFlash) * 48) * capScale
        for (let i = 0; i < 32; i++) {
          const th = (i / 32) * tau + lockFlash * 0.35
          mark(
            idxOf(i % 3 === 0 ? '+' : '.'),
            2,
            cxB + cos(th) * ringR,
            cyB + sin(th) * ringR,
            7.5 * capScale,
            9.5 * capScale,
            lockFlash * 0.72,
          )
        }
      }

      if (!isSealed) drawInhaleLayer(tSeal, live, mouthX, mouthY, false)
      else drawOrbitMotes(1, isStatic ? 0.4 : live)
      sky.globalAlpha = 1
    }

    // ---------- Responsive Layout (320×568 .. 1440×900) ----------
    function layout() {
      const w = __win.innerWidth,
        h = __win.innerHeight
      ratio = min(w / 390, h / (w / h > 2 / 3 ? 844 : 670))
      height = min(925, h / ratio)
      c = clamp((844 - height) / 174)
      isCompact = height < 760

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

      for (const ctx of [bg, sky]) {
        const d = max(2, min(4, min(devicePixelRatio || 1, 2.5) * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }

      const headSize = round((28 - 2 * c) * 10) / 10
      const headStep = headSize * 1.24
      headY = round(46 - 12 * c)
      subY = headY + headStep + 6
      replayBtn.style.top = round(headY - 6) + 'px'

      // --- Act 1 (paper-white write mode) ---
      const writeBlockH = isCompact ? 76 : 86
      writeActionsY = min(height - writeBlockH - 12, round(height - 104 + 14 * c))
      const compEstH = isCompact ? 104 : 126
      composerY = writeActionsY - compEstH - (isCompact ? 26 : 38)
      const skyTop = subY + 14
      const skyBot = composerY - 20
      skyMidY = round((skyTop + skyBot) / 2)
      birdScale = clamp((skyBot - skyTop) / 290, 0.54, 0.78)

      composer.style.top = composerY + 'px'
      writeActions.style.top = writeActionsY + 'px'
      skipBtn.style.top = writeActionsY + 'px'

      // --- Act 2 (electric-blue sealed 3D capsule mode) ---
      const sealedBlockH = isCompact ? 76 : 86
      sealedActionsY = min(height - sealedBlockH - 12, round(height - 104 + 14 * c))
      const noteSize = round((17.5 - 1.5 * c) * 10) / 10
      const noteStep = noteSize * 1.74
      const noteH = noteStep * 2
      // Reserve room beneath closing lines for the optional peek toggle + expanded strip with >=14px clearance
      const reservePeek = isCompact ? 112 : 128
      const hasNote = sealedNote.length > 0
      const bottomBlockH = noteH + (hasNote ? reservePeek : 12)
      closingY = sealedActionsY - bottomBlockH - (isCompact ? 18 : 24)
      summaryY = closingY + noteH + (isCompact ? 8 : 12)

      const capAvailTop = subY + 18
      const capAvailBot = closingY - (isCompact ? 14 : 22)
      capX = 195
      capY = round((capAvailTop + capAvailBot) / 2)
      capScale = clamp((capAvailBot - capAvailTop) / 246, 0.66, 1.02)

      const hitW = round(194 * capScale),
        hitH = round(220 * capScale)
      capsuleHit.style.cssText =
        'left:' +
        round(capX - hitW / 2) +
        'px;top:' +
        round(capY - hitH / 2) +
        'px;width:' +
        hitW +
        'px;height:' +
        hitH +
        'px'
      noteSummary.style.top = round(summaryY) + 'px'
      sealedActions.style.top = sealedActionsY + 'px'
      toastEl.style.top = sealedActionsY - 26 + 'px'

      maxWaveR = hypot(max(capX, 390 - capX), max(capY, height - capY)) * 1.08

      // Typography glyph objects
      writeHeadObj = label([story.writeTitle], headY, headSize, headStep, true, '', 28, 0.025)
      sealedHeadObj = label([story.sealedTitle], headY, headSize, headStep, true, '', 28, 0.025)
      const closeLines = sealedNote.length > 0 ? story.closingWithNote : story.closingPlain
      closingObj = label(closeLines, closingY, noteSize, noteStep, false, '', 28, 0.045)

      // Metrics hook for QA
      const sRect = sheet.getBoundingClientRect()
      const rel = (r) => ({
        left: (r.left - sRect.left) / ratio,
        top: (r.top - sRect.top) / ratio,
        right: (r.right - sRect.left) / ratio,
        bottom: (r.bottom - sRect.top) / ratio,
        width: r.width / ratio,
        height: r.height / ratio,
      })
      __win.__layoutMetrics = {
        viewport: [w, h],
        ratio,
        height,
        isCompact,
        overflowX: document.documentElement.scrollWidth > __win.innerWidth,
        heading: {
          left: 28,
          top: headY,
          bottom: headY + headStep,
          right: writeHeadObj.x + writeHeadObj.width,
        },
        replay: rel(replayBtn.getBoundingClientRect()),
        cap: {
          cx: capX,
          cy: capY,
          scale: capScale,
          top: capY - 110 * capScale,
          bottom: capY + 110 * capScale,
        },
        closing: { top: closingY, bottom: closingY + noteH },
        composer: rel(composer.getBoundingClientRect()),
        writeActions: rel(writeActions.getBoundingClientRect()),
        sealedActions: rel(sealedActions.getBoundingClientRect()),
        sheet: { width: 390, height },
      }
    }

    function updateInputUi() {
      const yr = story.year || '2026'
      const len = [...noteInput.value].length
      charCount.textContent = len + ' / 48'
      const has = sanitizeNote(noteInput.value).length > 0
      sampleBtn.textContent = len > 0 ? '清空' : '填入一句示例 ›'
      sealLabel.textContent = has ? `把这句话封进 ${yr}` : `封存进 ${yr}`
    }

    function updatePeekUi() {
      const nextYr = String(Number(story.year || 2026) + 1)
      const has = sealedNote.length > 0
      noteSummary.hidden = !(phase === 'sealed' && has)
      peekBtn.setAttribute('aria-expanded', String(peekOpen))
      peekBtn.textContent = peekOpen ? '收起字条 ‹' : `已封入 ${nextYr} 字条 · 查看 ›`
      notePeek.hidden = !peekOpen
      peekQuote.textContent = has ? '「' + sealedNote + '」' : ''
    }

    function syncDom() {
      const isSealedSurface = phase === 'sealed' || (phase === 'sealing' && sealT >= 0.24)
      document.body.dataset.phase = isSealedSurface ? 'sealed' : 'write'
      metaTheme.setAttribute('content', paperColor)

      composer.hidden = phase === 'sealed' || (phase === 'sealing' && sealT >= 0.38)
      composer.classList.toggle('is-fading', phase === 'sealing')
      writeActions.hidden = phase !== 'write'
      skipBtn.hidden = !(phase === 'sealing' && !motion.matches)
      sealedActions.hidden = phase !== 'sealed'
      capsuleHit.hidden = phase !== 'sealed'
      updatePeekUi()
    }

    function showToast(msg) {
      toastEl.textContent = msg
      toastEl.classList.add('is-show')
      clearTimeout(toastTimer)
      toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2200)
      $('#live').textContent = msg
    }

    function drawSubline(text, isWhite, alpha = 1) {
      sky.save()
      sky.globalAlpha = alpha
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.font = '500 10.5px "Archivo Expanded",sans-serif'
      sky.fillStyle = isWhite ? '#7c9bff' : blueColor
      sky.fillText(story.range, 29, subY)
      const rw = sky.measureText(story.range).width
      sky.font = '400 12px "Glow Sans SC Extended",sans-serif'
      sky.fillStyle = isWhite ? 'rgba(250,250,246,.62)' : mutedColor
      sky.fillText(' · ' + text, 29 + rw + 4, subY)
      sky.restore()
    }

    function compose() {
      const isStatic = motion.matches
      sky.clearRect(0, 0, 390, height)

      // --- ACT 1 · Paper-White Writing Canvas ---
      if (phase === 'write') {
        drawBackground(0)
        print(sky, writeHeadObj, 1, inkColor, inkColor)
        drawSubline(story.metaRight, false, 1)
        // Subtle caret blink next to prompt
        promptDot.style.opacity = isStatic ? '.9' : sin(liveT * 4.2) > -0.15 ? '.9' : '.2'
        // Large articulated electric-blue ASCII swallow hovering calmly in open sky
        const hy = skyMidY + (isStatic ? 0 : sin(liveT * 1.85) * 5.5)
        const hx = 198 + (isStatic ? 0 : sin(liveT * 1.05) * 6.0)
        const rot = -0.16 + (isStatic ? 0 : sin(liveT * 1.6 - 0.4) * 0.06)
        const eu = isStatic ? 1 : ease(0, 0.72, liveT)
        const ex = lerp(-58, hx, eu)
        const ey = lerp(hy + 18, hy, eu) - sin(PI * eu) * 22
        const es = lerp(0.46, birdScale, eu)
        const er = lerp(0.1, rot, eu)
        bird(ex, ey, es, er, isStatic ? 1.45 : liveT * 0.92 + 1.2, 1, false, sky)
        syncDom()
        return
      }

      // --- TRANSITION · Polarity wave flip → 3D capsule inhale → close & lock ---
      if (phase === 'sealing') {
        const wU = clamp(sealT / WAVE_END)
        const waveR = easeInOutCubic(wU) * maxWaveR
        drawBackground(waveR)

        // Polarity-flipped header & subline across wave edge!
        if (waveR < maxWaveR) {
          sky.save()
          sky.beginPath()
          sky.rect(0, 0, 390, height)
          if (waveR > 1) sky.arc(capX, capY, waveR, 0, tau, true)
          sky.clip('evenodd')
          print(sky, writeHeadObj, 1, inkColor, inkColor)
          drawSubline(story.metaRight, false, 1)
          sky.restore()
        }
        if (waveR > 1) {
          sky.save()
          sky.beginPath()
          sky.arc(capX, capY, waveR, 0, tau)
          sky.clip()
          print(sky, sealedHeadObj, 1, inkColor, inkColor)
          const spin = ['|', '/', '-', '\\'][floor(liveT * 8) % 4]
          let st = story.metaRight + '已封存'
          if (sealT < INHALE_START + 0.25) st = '空胶囊已展开'
          else if (sealT < CLOSE_START) st = '正在收进胶囊'
          else if (sealT < CLOSE_END) st = '缓缓合拢中'
          else if (sealT < SEAL_DUR) st = '凝聚显影中 ' + spin
          drawSubline(st, false, 1)
          sky.restore()
        }

        // Shockwave ASCII edge on expanding blue circle
        drawSealWaveRing(waveR, clamp(1 - sealT / 0.92))

        // Bird dives from hover perch straight into the open 3D cup mouth
        if (sealT < 2.02) {
          const bu = easeInOutCubic(clamp((sealT - 0.16) / 1.78))
          const x0 = 198,
            y0 = skyMidY
          const cpx = lerp(x0, capX, 0.5) - 48 * (1 - bu)
          const cpy = min(y0, capY) - 56
          const m = 1 - bu
          const bx = m * m * x0 + 2 * m * bu * cpx + bu * bu * capX
          const by = m * m * y0 + 2 * m * bu * cpy + bu * bu * (capY + 18 * capScale)
          const bsc = lerp(birdScale, 0.18 * capScale, pow(bu, 0.85))
          const bAng = lerp(-0.16, 1.05, bu)
          const bAlpha = 1 - ease(0.82, 1, bu)
          const useWhite = false
          bird(bx, by, bsc, bAng, liveT * 1.25 + 1.2, bAlpha, useWhite, sky)
        }

        drawCapsuleAssembly(sealT, liveT)

        printScrambleReveal(sky, closingObj, sealT, liveT, {
          bedStart: CLOSE_END - 0.02,
          bedEnd: CLOSE_END + 0.22,
          start: CLOSE_END + 0.14,
          span: 0.44,
          charDur: 0.32,
          white: false,
          baseColor: inkColor,
          litColor: blueColor,
        })
        syncDom()
        return
      }

      // --- ACT 2 · Unified Paper-White Sealed 3D Capsule ---
      drawBackground(maxWaveR)
      print(sky, sealedHeadObj, 1, inkColor, inkColor)
      drawSubline(story.metaRight + '已封存', false, 1)
      drawCapsuleAssembly(SEAL_DUR, isStatic ? 1.2 : liveT)
      print(sky, closingObj, 1, inkColor, blueColor)
      syncDom()
    }

    function tick(now) {
      raf = 0
      if (!ready) return
      const dt = lastNow ? clamp((now - lastNow) / 1000, 0, 0.05) : 0.016
      lastNow = now
      liveT += dt
      if (nudgeT > 0) nudgeT = max(0, nudgeT - dt * 2.4)
      if (phase === 'sealing') {
        sealT += dt
        if (sealT >= SEAL_DUR) {
          phase = 'sealed'
          layout()
          syncDom()
          const yr = story.year || '2026'
          $('#live').textContent =
            sealedNote.length > 0 ? `${yr} 与你留给明年的字条已一并封存` : `${yr} 已封存`
        }
      }
      compose()
      if (!motion.matches) raf = requestAnimationFrame(tick)
    }
    function ensureLoop() {
      if (motion.matches) {
        compose()
        return
      }
      if (!raf) {
        lastNow = 0
        raf = requestAnimationFrame(tick)
      }
    }

    function startSeal(rawOverride) {
      if (phase === 'sealing' || phase === 'sealed') return
      const raw = typeof rawOverride === 'string' ? rawOverride : noteInput.value
      sealedNote = sanitizeNote(raw)
      sealedAtIso = new Date().toISOString()
      peekOpen = false
      noteInput.blur()
      inhaleTokens = tokenizeNote(sealedNote)
      layout()

      if (motion.matches) {
        cancelAnimationFrame(raf)
        raf = 0
        phase = 'sealed'
        sealT = SEAL_DUR
        syncDom()
        compose()
        const yr = story.year || '2026'
        $('#live').textContent = sealedNote.length > 0 ? `${yr} 与你留给明年的字条已一并封存` : `${yr} 已封存`
        return
      }
      phase = 'sealing'
      sealT = 0
      syncDom()
      ensureLoop()
    }

    function unseal() {
      cancelAnimationFrame(raf)
      raf = 0
      phase = 'write'
      sealT = 0
      peekOpen = false
      includeNoteCb.checked = false
      layout()
      updateInputUi()
      syncDom()
      compose()
      ensureLoop()
      showToast('已展开，可以重新改写')
    }

    function replayAll() {
      cancelAnimationFrame(raf)
      raf = 0
      phase = 'write'
      sealT = 0
      peekOpen = false
      sealedNote = ''
      includeNoteCb.checked = false
      layout()
      updateInputUi()
      syncDom()
      compose()
      ensureLoop()
    }

    // High-res 1080×1440 matte dark-capsule 3D keepsake card (mirrors 01-开场胶囊 Scheme A)
    function buildExportCanvas() {
      const W = 1080,
        H = 1440
      const cv = document.createElement('canvas')
      cv.width = W
      cv.height = H
      const ctx = cv.getContext('2d')

      // Unified paper-white background + subtle ink micro-dots (Scheme A)
      ctx.fillStyle = paperColor
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = 'rgba(65,72,84,.06)'
      ctx.beginPath()
      for (let y = 22; y < H; y += 30) {
        for (let x = 22; x < W; x += 30) {
          ctx.moveTo(x + 1.9, y)
          ctx.arc(x, y, 1.9, 0, tau)
        }
      }
      ctx.fill()

      // Subtle hairline frame
      ctx.strokeStyle = 'rgba(24,26,32,.16)'
      ctx.lineWidth = 2
      ctx.strokeRect(48, 48, W - 96, H - 96)

      // Top bar
      const yr = story.year || '2026'
      const nextYr = String(Number(yr) + 1)
      ctx.textBaseline = 'middle'
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.textAlign = 'left'
      ctx.fillText(`AGENT CAPSULE · ${yr}`, 92, 108)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#181a20'
      ctx.fillText('SEALED', W - 92, 108)
      ctx.fillStyle = blueColor
      ctx.fillRect(W - 212, 102, 12, 12)

      // Render authentic 3D Bayer-dithered blue glass capsule on paper white
      const exPose = {
        sep: 0,
        rx: 0.46,
        ry: -0.22,
        rz: 0.56,
        M_top: makeRotMatrix(0.46, -0.22, 0.56),
        M_bot: makeRotMatrix(0.46, -0.22, 0.56),
        M_mid: makeRotMatrix(0.46, -0.22, 0.56),
        topShiftX: 0,
        botShiftX: 0,
      }
      const exViewSpan = renderCapsuleBuffers(exPose, 1, 1, 1.2, true, 1, 0)
      const cx = W / 2,
        cy = 490,
        drawSz = 640,
        halfSz = drawSz / 2
      ctx.save()
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(capBackCv, cx - halfSz, cy - halfSz, drawSz, drawSz)
      ctx.restore()

      // Clipped interior softer white ASCII + enlarged white bird
      ctx.save()
      traceCapsuleInterior(ctx, cx, cy, drawSz, exViewSpan, exPose, false)
      ctx.clip()
      for (let i = 0; i < 50; i++) {
        const gx = cx + (hash(i * 37 + 11) - 0.5) * 220
        const gy = lerp(cy - 188, cy + 188, hash(i * 53 + 19))
        const p = hash(i * 71 + 23)
        const gIdx = scrambleGlyphs[floor(p * scrambleGlyphs.length)] || 6
        markOn(
          ctx,
          whiteAtlas || atlas,
          gIdx,
          p > 0.62 ? 2 : 1,
          gx,
          gy,
          20 + p * 8,
          24 + p * 9,
          0.26 + 0.34 * p,
        )
      }
      // Render enlarged interior bird on a 390-wide scratch canvas so bird()'s 390px cull bounds never drop pixels at cx=540
      const bCv = document.createElement('canvas')
      bCv.width = 390
      bCv.height = 390
      const bCtx = bCv.getContext('2d')
      bird(195, 190, 0.66, -0.46, 1.2, 1.0, true, bCtx)
      const bScale = drawSz / 282
      ctx.drawImage(bCv, cx - 195 * bScale, cy - 195 * bScale, 390 * bScale, 390 * bScale)
      ctx.restore()

      ctx.save()
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(capFrontCv, cx - halfSz, cy - halfSz, drawSz, drawSz)
      ctx.restore()

      // Subtle blue orbiting motes
      for (let i = 0; i < 18; i++) {
        const ang = hash(i * 37 + 5) * tau + 0.5
        const r = 245 + hash(i * 53 + 9) * 95
        const px = cx + cos(ang) * r,
          py = cy + sin(ang) * r * 0.92
        markOn(
          ctx,
          atlas,
          i % 3 === 0 ? idxOf('+') : idxOf('.'),
          i % 2 ? 2 : 0,
          px,
          py,
          16,
          20,
          0.46 + 0.36 * hash(i * 19),
        )
      }
      ctx.globalAlpha = 1

      // SEALED badge + range/days
      const bw = 260,
        bh = 48,
        bx = (W - bw) / 2,
        by = 818
      ctx.fillStyle = 'rgba(36,79,255,.08)'
      ctx.fillRect(bx, by, bw, bh)
      ctx.strokeStyle = '#244fff'
      ctx.lineWidth = 2
      ctx.strokeRect(bx, by, bw, bh)
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#244fff'
      ctx.textAlign = 'center'
      ctx.fillText(`SEALED · ${yr}`, W / 2, by + bh / 2 + 1)

      ctx.font = '500 20px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#244fff'
      ctx.fillText(
        story.activeDays > 0 ? story.range + '  ·  ' + story.activeDays + ' DAYS' : story.range,
        W / 2,
        908,
      )

      // Archetype title + public quote
      ctx.font = '600 48px "Glow Sans SC Extended",sans-serif'
      ctx.fillStyle = '#181a20'
      ctx.fillText(story.archetype, W / 2, 1022)
      ctx.font = '400 28px "Glow Sans SC Extended",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.fillText(story.posterQuote, W / 2, 1098)

      // Opt-in 2027 note strip (default OFF for privacy-safe sharing)
      if (includeNoteCb.checked && sealedNote.length > 0) {
        const nw = 820,
          nh = 92,
          nx = (W - nw) / 2,
          ny = 1168
        ctx.fillStyle = 'rgba(36,79,255,.06)'
        ctx.fillRect(nx, ny, nw, nh)
        ctx.strokeStyle = 'rgba(36,79,255,.28)'
        ctx.lineWidth = 2
        ctx.strokeRect(nx, ny, nw, nh)
        ctx.fillStyle = '#244fff'
        ctx.fillRect(nx, ny, 6, nh)
        ctx.font = '400 21px "Glow Sans SC Extended",sans-serif'
        ctx.fillStyle = '#181a20'
        ctx.textAlign = 'left'
        const disp = sealedNote.length > 26 ? sealedNote.slice(0, 25) + '…' : sealedNote
        ctx.fillText(`给 ${nextYr}：「${disp}」`, nx + 28, ny + nh / 2 + 2)
      }

      // Footer
      ctx.font = '400 20px "Glow Sans SC Extended",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.textAlign = 'left'
      ctx.fillText('FOR ' + story.name, 92, 1346)
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText('PAGE 10 / 10', W - 92, 1346)
      return cv
    }

    function exportSealPng() {
      const yr = story.year || '2026'
      const c = buildExportCanvas()
      const a = document.createElement('a')
      a.download = `agent-capsule-${yr}-sealed-${story.id}.png`
      a.href = c.toDataURL('image/png')
      document.body.appendChild(a)
      a.click()
      a.remove()
      showToast('已保存 1080×1440 封存卡')
    }

    function buildBackupPayload() {
      const yr = Number(story.year) || 2026
      return {
        schema: 'agent-capsule-seal/v3',
        year: yr,
        sealedAt: sealedAtIso || new Date().toISOString(),
        recipient: story.name,
        span: story.range,
        days: story.activeDays,
        archetype: story.archetype,
        noteForNextYear: sealedNote || null,
      }
    }

    function backupJson() {
      const yr = story.year || '2026'
      const payload = buildBackupPayload()
      const jsonStr = JSON.stringify(payload, null, 2)
      __win.__lastBackupJson = jsonStr
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.download = `agent-capsule-${yr}-${story.id}.json`
      a.href = url
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 400)
      showToast('已导出本地 JSON 备份')
    }

    // QA hooks
    __win.__qaApi = {
      getState: () => ({
        ready,
        story: story.id,
        phase,
        sealT,
        liveT,
        sealedNote,
        peekOpen,
        includeNote: includeNoteCb.checked,
        noteInputValue: noteInput.value,
        capScale,
        dataPhase: document.body.dataset.phase,
        tokensCount: inhaleTokens.length,
      }),
      seek: (p, tVal, lVal) => {
        cancelAnimationFrame(raf)
        raf = 0
        phase = p
        if (typeof tVal === 'number') sealT = tVal
        if (typeof lVal === 'number') liveT = lVal
        if ((p === 'sealing' || p === 'sealed') && inhaleTokens.length === 0)
          inhaleTokens = tokenizeNote(sealedNote)
        layout()
        syncDom()
        compose()
      },
      sealWithNote: (txt) => {
        if (typeof txt === 'string') {
          noteInput.value = txt
          updateInputUi()
        }
        startSeal(txt)
      },
      unseal,
      getExportInfo: () => {
        const c = buildExportCanvas()
        return { w: c.width, h: c.height, dataUrlLen: c.toDataURL('image/png').length }
      },
      getBackup: buildBackupPayload,
    }

    // Event listeners
    noteInput.addEventListener('compositionstart', () => {
      isComposing = true
    })
    noteInput.addEventListener('compositionend', () => {
      isComposing = false
      updateInputUi()
    })
    noteInput.addEventListener('input', updateInputUi)
    noteInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !isComposing) {
        e.preventDefault()
        startSeal()
      }
    })
    sampleBtn.addEventListener('click', () => {
      noteInput.value = [...noteInput.value].length > 0 ? '' : story.sampleNote
      updateInputUi()
      noteInput.focus()
    })
    sealBtn.addEventListener('click', () => startSeal())
    skipWriteBtn.addEventListener('click', () => startSeal(''))
    skipBtn.addEventListener('click', () => {
      if (phase === 'sealing') {
        sealT = SEAL_DUR
        phase = 'sealed'
        layout()
        syncDom()
        compose()
        ensureLoop()
      }
    })
    capsuleHit.addEventListener('click', () => {
      if (phase === 'sealed') {
        nudgeT = 1
        ensureLoop()
      }
    })
    peekBtn.addEventListener('click', () => {
      peekOpen = !peekOpen
      updatePeekUi()
    })
    exportBtn.addEventListener('click', exportSealPng)
    backupBtn.addEventListener('click', backupJson)
    unsealBtn.addEventListener('click', unseal)
    replayBtn.addEventListener('click', replayAll)

    __win.addEventListener('keydown', (e) => {
      if (e.target === noteInput) return
      if (e.key === 'r' || e.key === 'R') replayAll()
      else if (e.key === 'Escape' && peekOpen) {
        peekOpen = false
        updatePeekUi()
      }
    })
    __win.addEventListener('hashchange', () => {
      story = selectedStory()
      noteInput.value = ''
      sealedNote = ''
      peekOpen = false
      promptText.textContent = story.promptLabel
      noteInput.placeholder = story.placeholder
      layout()
      updateInputUi()
      syncDom()
      compose()
      ensureLoop()
    })
    __win.addEventListener('resize', () => {
      if (ready) {
        layout()
        compose()
      }
    })
    motion.addEventListener('change', () => {
      if (!ready) return
      replayBtn.hidden = motion.matches
      if (phase === 'sealing') {
        phase = 'sealed'
        sealT = SEAL_DUR
        layout()
        syncDom()
      }
      compose()
    })

    // Bootstrap
    buildDotPatterns()
    /* shared atlas preloaded */
    Promise.all([
      Promise.resolve(),
      ...[400, 700].map((w) => document.fonts.load(w + ' 28px "Glow Sans SC Extended"')),
      document.fonts.load('400 14px "Archivo Expanded"').catch(() => {}),
    ]).then(() => {
      buildWhiteAtlas()
      promptText.textContent = story.promptLabel
      noteInput.placeholder = story.placeholder
      readingEl.textContent = story.writeTitle + '。' + story.promptLabel + '。'
      updateInputUi()
      layout()
      ready = true
      replayBtn.hidden = motion.matches
      syncDom()
      compose()
      ensureLoop()
    })

    __ctrl.registerActions({
      redraw: () => {
        if (typeof compose === 'function') compose()
      },
      autoplayStep: () => {
        if (phase === 'write' && typeof startSeal === 'function') startSeal(story.sampleNote)
      },
      getState: () => ({ ready, phase, sealT, capX, capY, skyMidY }),
    })
  },
}
