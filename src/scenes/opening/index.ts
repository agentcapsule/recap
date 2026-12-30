// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const openingScene: CompiledSceneDef = {
  id: '01',
  initialPhase: 'sealed',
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
    // P01 · 2026 年度胶囊开场（方向 A：电光蓝反相 3D ASCII 胶囊 → 破壳翻成纸白 → 飞鸟衔出今年的第一声）
    const stories = {
      xiaoman: {
        id: 'xiaoman',
        year: '2026',
        range: '2026.01.08 — 12.23',
        metaRight: '126 天',
        activeDays: 126,
        tools: [],
        sealedTitle: '2026 年度胶囊',
        openedTitle: '今年的第一声',
        gatherNote: ['这一年散落在屏幕里的字，', '我都替你收进这里了。'],
        fragments: ['01.08', '鸟叫', '渡口', '下雨', '10.18', '录音', '02:14', '挑纸', '附近', '12.23'],
        firstDate: '2026.01.08',
        firstMeta: '今年的第一声',
        quoteLines: ['「清早窗外有只鸟叫了两声就飞了，', '尾羽带点橘色，它叫什么？」'],
        highlight: '尾羽带点橘色',
        echoLines: ['那时候我们都还不知道，', '这一年会攒出一整本关于声音的小书。'],
      },
      azhou: {
        id: 'azhou',
        year: '2026',
        range: '2026.01.04 — 12.28',
        metaRight: '3 个窗口',
        activeDays: 241,
        tools: ['Claude Code', 'Codex', 'ChatGPT'],
        sealedTitle: '2026 年度胶囊',
        openedTitle: '今年的第一声',
        gatherNote: ['散落在 3 个窗口里的这一年，', '我都替你收进这里了。'],
        fragments: ['01.04', '周一', '报错', '架构图', '08.27', '开源', '03:41', '接口', '去吃面', '12.28'],
        firstDate: '2026.01.04',
        firstMeta: '3 个窗口里的第一声',
        quoteLines: ['「帮我看下这个报错，', '为什么只在周一早上出现。」'],
        highlight: '周一早上',
        echoLines: ['你这一年和 3 个窗口的漫长搭档，', '就是从那个周一早晨开始的。'],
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
    const metaTheme = $('#meta-theme')
    const replayBtn = $('#replay')
    const capsuleHit = $('#capsule-hit')
    const openBtn = $('#open-btn')
    const openHint = $('#open-hint')
    const skipBtn = $('#skip-btn')
    const openedActions = $('#opened-actions')
    const enterBtn = $('#enter-btn')
    const enterLabel = $('#enter-label')
    const resealBtn = $('#reseal-btn')
    const readingEl = $('#reading')

    const paperColor = '#fafaf6',
      inkColor = '#181a20',
      mutedColor = '#414854',
      blueColor = '#244fff',
      sealedColor = '#14161b'
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const params = new URLSearchParams(__win.location.search)
    const forceStatic = params.get('static') === '1'
    const forceOpened = params.get('state') === 'opened' || params.get('open') === '1'
    const handoffStay = params.get('handoff') === 'stay'
    const selectedStory = () => (__win.location.hash === '#azhou' ? stories.azhou : stories.xiaoman)
    let story = __ctrl.getStory('01') || selectedStory()

    // Authentic 04/07/08 articulated ASCII bird atlas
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

    // ---------- True 3D Perspective Ray-Traced Hollow Split-Capsule Engine ----------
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

    // Inbound chaotic memory chips & fragments (reused across chaos -> open -> inhale)
    const CHAOS_COUNT = 38
    const wisps = Array.from({ length: CHAOS_COUNT }, (_, i) => {
      const side = i % 4
      const x =
        side === 0 ? 38 + hash(i * 17) * 78 : side === 1 ? 274 + hash(i * 23) * 82 : 42 + hash(i * 31) * 306
      const y =
        side === 2 ? 138 + hash(i * 37) * 88 : side === 3 ? 480 + hash(i * 41) * 92 : 165 + hash(i * 43) * 380
      const gIdx = wispGlyphs[floor(hash(i * 101 + 5) * wispGlyphs.length)] || 0
      const isChip = i % 5 === 0
      return {
        sx: x,
        sy: y,
        rot: (hash(i * 53) - 0.5) * 1.4,
        bobPh: hash(i * 59) * tau,
        bobAmp: 5 + hash(i * 67) * 11,
        delay: (i / CHAOS_COUNT) * 0.82 + hash(i * 71) * 0.18,
        dur: 0.66 + hash(i * 79) * 0.28,
        gIdx,
        isChip,
        w: 18 + floor(hash(i * 83) * 26),
        id: i,
        sz: 0.85 + hash(i * 113 + 7) * 0.55,
      }
    })

    // Readable memory words floating chaotically then diving into the hollow capsule mouth
    const fragItems = Array.from({ length: 10 }, (_, i) => {
      const spots = [
        [78, 195],
        [298, 176],
        [64, 312],
        [322, 292],
        [88, 432],
        [308, 412],
        [132, 162],
        [258, 472],
        [72, 508],
        [296, 512],
      ]
      return {
        sx: spots[i][0],
        sy: spots[i][1],
        bobPh: i * 1.37,
        bobAmp: 6 + (i % 3) * 3,
        delay: 0.1 + i * 0.095,
        dur: 0.78,
        id: i,
      }
    })

    // Outgoing spark particles when capsule bursts open
    const burstPts = Array.from({ length: 48 }, (_, i) => {
      const ang = hash(i * 61 + 17) * tau
      const spd = 75 + hash(i * 47 + 29) * 165
      const gIdx = wispGlyphs[floor(hash(i * 73 + 11) * wispGlyphs.length)] || 0
      return { ang, spd, gIdx, id: i, sz: 0.82 + hash(i * 97 + 3) * 0.68 }
    })

    // Compute capsule interior clip path (projected ellipse-capsule contour) for Layer 2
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

    function drawCapsuleAssembly(
      cx,
      cy,
      sc,
      tSealed,
      live,
      openSep,
      openT,
      openAlpha,
      dragLift,
      lockFlash,
      usePaper,
    ) {
      if (openAlpha <= 0.005) return
      // Subtle alive nudge/thump every ~1.9s when closed & ready!
      const isReady = phase === 'sealed' && tSealed >= PROC_END
      const thumpPhase = (live * 0.55) % 1
      const thump =
        isReady && !(motion.matches || forceStatic) && thumpPhase < 0.16
          ? sin((thumpPhase / 0.16) * PI) * 2.4 * sc
          : 0
      const wobbleY = (openSep > 0 ? 0 : sin(live * 1.8) * 3.0 * sc) + thump * 0.4
      const cyB = cy + wobbleY
      const cxB = cx + thump * sin(live * 14) * 0.8

      const appearU = phase === 'sealed' ? ease(CHAOS_END - 0.12, APPEAR_END - 0.15, tSealed) : 1
      const capA = openAlpha * appearU
      const fillLevel = phase === 'sealed' ? ease(CHAOS_END + 0.88, PACK_END + 0.15, tSealed) : 1
      const procEnergy = phase === 'sealed' ? ease(CLOSE_END - 0.3, PROC_END, tSealed) : 1
      const pose = getCapPose(tSealed, live, openSep, openT, dragLift)
      const drawSz = round(282 * sc * lerp(0.72, 1.0, easeOutCubic(appearU)))

      // Ambient halo removed for crisp 1-bit print aesthetic

      const viewSpan = renderCapsuleBuffers(pose, fillLevel, procEnergy, live, usePaper, capA, lockFlash)
      const halfSz = drawSz * 0.5
      // Projected open mouth center of lower cup (target where falling fragments dive!)
      const mP = projectPoint(0, pose.sep * 0.52 + 0.12, 0, pose.M_bot)
      const mouthX = cxB + (mP[0] / viewSpan) * halfSz
      const mouthY = cyB + (mP[1] / viewSpan) * halfSz

      // --- LAYER 1: Inner concave cavity & far shell walls ---
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capBackCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // --- LAYER 2: TRUE OCCLUDED INTERIOR (falling items + rising ASCII scramble + stirring bird!) ---
      if (capA > 0.15 && (fillLevel > 0.02 || procEnergy > 0.05)) {
        const isClosed = phase === 'opening' || (phase === 'sealed' && tSealed >= CLOSE_END - 0.12)
        // Render interior onto offscreen clipped layer so it sits strictly BETWEEN back wall and front glass
        sky.save()
        traceCapsuleInterior(sky, cxB, cyB, drawSz, viewSpan, pose, !isClosed)
        sky.clip()

        // 2a. Rising boiling ASCII scramble filling the hollow capsule (softer so bird stands out)
        const denseCount = round(lerp(12, 42, fillLevel) * (isClosed ? 1.0 : 0.8))
        const fillTop = lerp(cyB + 92 * sc, cyB - 86 * sc, fillLevel)
        const tickB = floor(live * (6.5 + procEnergy * 5.0))
        for (let i = 0; i < denseCount; i++) {
          const gx = cxB + (hash(i * 37 + tickB * 3) - 0.5) * 96 * sc
          const gy = lerp(fillTop, cyB + 92 * sc, hash(i * 53 + tickB * 5))
          const p = hash(i * 71 + tickB * 11)
          const gIdx = scrambleGlyphs[floor(p * scrambleGlyphs.length)] || 6
          const band = p > 0.62 ? 2 : p > 0.28 ? 1 : 0
          const a = clamp((0.24 + 0.38 * p) * fillLevel * (1 - openSep * 0.85)) * capA
          markWhite(gIdx, band, gx, gy, (8.0 + p * 3.5) * sc, (9.8 + p * 4.0) * sc, a)
        }

        // 2b. Living winged creature stirring & flapping INSIDE the charged capsule (enlarged 1.5x!)
        if (procEnergy > 0.08 && openSep < 0.35) {
          const bStir = procEnergy * (1 - openSep * 2.5) * capA
          const bx = cxB + sin(live * 1.65) * 8 * sc
          const by = cyB + cos(live * 1.25) * 7 * sc - 2 * sc
          const bRot = -0.46 + sin(live * 2.1) * 0.22
          const bScale = 0.66 * sc * (1 + 0.06 * sin(live * 3.2))
          bird(bx, by, bScale, bRot, live * 1.35, min(1, bStir * 1.0), true, sky)
        }
        sky.restore()
      }

      // 2c. Fragments that have ALREADY crossed the rim and are falling inside Layer 2
      if (phase === 'sealed') {
        drawFragmentsLayer(tSealed, live, mouthX, mouthY, true)
      }

      // --- LAYER 3: Translucent front glass shell, specular highlights & crisp cut rim ---
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capFrontCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // 3b. Charged outer ASCII shimmer wrapping across the closed full capsule (visually distinct from empty!)
      if (procEnergy > 0.15 && openSep < 0.22 && capA > 0.1) {
        const tickO = floor(live * 7.5)
        const shN = round(34 * procEnergy)
        const { M_mid } = pose
        for (let i = 0; i < shN; i++) {
          const th = (hash(i * 41 + floor(live * 1.5) * 7) - 0.5) * 2.4
          const ly = (hash(i * 29 + 13) - 0.5) * (CAP_H * 2 + CAP_R * 1.1)
          const r = abs(ly) > CAP_H ? sqrt(max(0, CAP_R * CAP_R - (abs(ly) - CAP_H) ** 2)) : CAP_R
          const lx = r * 1.02 * sin(th),
            lz = r * 1.02 * cos(th)
          const p = projectPoint(lx, ly, lz, M_mid)
          if (p[2] < 0) continue
          const px = cxB + (p[0] / viewSpan) * halfSz,
            py = cyB + (p[1] / viewSpan) * halfSz
          const gIdx = scrambleGlyphs[floor(hash(i * 67 + tickO * 17) * scrambleGlyphs.length)] || 4
          const pulse = 0.35 + 0.65 * sin(live * 4.5 + i * 1.9)
          markWhite(gIdx, pulse > 0.6 ? 2 : 1, px, py, 6.8 * sc, 8.4 * sc, pulse * procEnergy * 0.68 * capA)
        }
      }

      // 3c. Lock-in seam pulse ring when halves latch shut
      if (lockFlash > 0.01) {
        const ringR = (72 + (1 - lockFlash) * 48) * sc
        const n = 32
        for (let i = 0; i < n; i++) {
          const th = (i / n) * tau + lockFlash * 0.35
          mark(
            idxOf(i % 3 === 0 ? '+' : '.'),
            2,
            cxB + cos(th) * ringR,
            cyB + sin(th) * ringR,
            7.5 * sc,
            9.5 * sc,
            lockFlash * 0.72,
          )
        }
      }

      // 3d. Fragments still OUTSIDE approaching the mouth (drawn IN FRONT of the cup!)
      if (phase === 'sealed') {
        drawFragmentsLayer(tSealed, live, mouthX, mouthY, false)
      }
      sky.globalAlpha = 1
    }

    // ---------- Typography & Scramble Reveal (07/08 Shared Language) ----------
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
    function print(ctx, obj, opacity = 1, color = inkColor, offsetX = 0, offsetY = 0, litColor = blueColor) {
      if (!obj || opacity <= 0.001) return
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
    function printScrambleReveal(ctx, obj, tEff, live, cfg) {
      if (!obj) return
      const baseColor = cfg.baseColor || inkColor
      const litColor = cfg.litColor || blueColor
      const useWhite = !!cfg.white
      if (motion.matches || forceStatic) {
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

    // ---------- Living Single-Line ASCII Divider (05/08 Shared Language) ----------
    function drawDivider(y, progress, live, alpha = 1) {
      if (progress <= 0.01 || alpha <= 0.01) return
      const cols = 46,
        x0 = 28,
        x1 = 362,
        dx = (x1 - x0) / (cols - 1)
      const tick = floor(live * 5.4)
      const resLen = 11
      const isStatic = motion.matches || forceStatic
      for (let i = 0; i < cols; i++) {
        const u = i / (cols - 1)
        if (u > progress) break
        const edgeFade = isStatic ? 1 : clamp((progress - u) * 9)
        const inRes = i >= 0 && i < resLen
        const tKey = isStatic ? i * 19 + 7 : i * 31 + tick * 13
        const h = hash(tKey)
        const gIdx = inRes
          ? divResGlyphs[floor(h * divResGlyphs.length)] || 20
          : divIdleGlyphs[floor(h * divIdleGlyphs.length)] || 4
        const band = inRes ? 2 : h > 0.62 ? 1 : 0
        const w = inRes ? 7.4 : 6.2
        const gh = inRes ? 9.6 : 7.8
        const a = (inRes ? 0.94 : 0.44 + 0.26 * h) * edgeFade * alpha
        mark(gIdx, band, x0 + i * dx, y, w, gh, a)
      }
      sky.globalAlpha = 1
    }

    // ---------- Background Dotted Canvas + Blue-to-Paper Expansion Wave ----------
    let height = 844,
      ratio = 1,
      c = 0
    let headY = 49,
      subY = 88,
      capX = 195,
      capY = 348,
      capScale = 1,
      gatherNoteY = 552,
      openBtnY = 654
    let skyMidY = 215,
      birdScale = 0.76,
      dateY = 322,
      dividerY = 348,
      quoteY = 374,
      echoY = 474,
      actionsY = 578
    let sealedHeadObj,
      openedHeadObj,
      gatherNoteObj,
      quoteObj,
      echoObj,
      fragObjs = []
    let blueDotPattern = null,
      paperDotPattern = null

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

    function drawBackground(_waveR, _waveAlpha, inPaper) {
      bg.save()
      bg.fillStyle = paperColor
      bg.fillRect(0, 0, 390, height)
      if (paperDotPattern) {
        bg.fillStyle = paperDotPattern
        bg.fillRect(0, 0, 390, height)
      }
      if (inPaper) {
        bg.globalAlpha = 0.68
        bg.fillStyle = paperColor
        bg.fillRect(18, dateY - 18, 354, echoY - dateY + 96)
        bg.globalAlpha = 1
      }
      bg.restore()
    }

    // ---------- Responsive Layout Across All 8 Viewports (320×568 .. 1440×900) ----------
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

      // --- Sealed layout ---
      capScale = clamp((height - 300) / 460, 0.78, 1.06)
      const noteSize = round((18 - 1.4 * c) * 10) / 10
      const noteStep = noteSize * 1.76
      const noteH = noteStep * 2
      const btnH = 48
      openBtnY = min(height - btnH - 42, height - 98 + 14 * c)
      gatherNoteY = openBtnY - noteH - (28 - 8 * c)
      // Tools line sits neatly above gatherNote if multi-tool story (azhou)
      const reserveTools = story.tools.length ? 24 : 0
      const capAvailTop = subY + 26
      const capAvailBottom = gatherNoteY - reserveTools - 20
      capX = 195
      capY = round((capAvailTop + capAvailBottom) / 2)
      const maxCapBySpace = (capAvailBottom - capAvailTop) / 246
      capScale = min(capScale, max(0.72, maxCapBySpace))

      // Capsule hit target centered tightly around capsule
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
      openBtn.style.top = round(openBtnY) + 'px'
      openHint.style.top = round(openBtnY + btnH + 6) + 'px'
      skipBtn.style.top = round(openBtnY) + 'px'

      // --- Opened layout ---
      // Fit quote cleanly inside 334px safe width (28..362)
      let qSize = round((22 - 1.8 * c) * 10) / 10
      while (qSize > 17.5) {
        sky.font = textFont(qSize, true)
        const wMax = max(
          ...story.quoteLines.map((l) => sky.measureText(l).width + [...l].length * qSize * 0.025),
        )
        if (wMax <= 334) break
        qSize -= 0.5
      }
      const qStep = qSize * 1.58
      const qH = qStep * story.quoteLines.length
      const eSize = round((18 - 1.4 * c) * 10) / 10
      const eStep = eSize * 1.82
      const eH = eStep * story.echoLines.length
      const topPad = headY + headStep + 16
      // Place opened block gracefully with generous upper bird sky
      const actionsBlockH = 86
      actionsY = min(height - actionsBlockH - 18, round(height - 134 + 24 * c))
      echoY = actionsY - eH - (34 - 10 * c)
      quoteY = echoY - qH - (24 - 6 * c)
      dividerY = quoteY - (26 - 6 * c)
      dateY = dividerY - (24 - 4 * c)
      // Ensure bird sky has ample room even on short viewports
      const minSkyH = 156
      if (dateY - 20 - topPad < minSkyH) {
        const shift = minSkyH - (dateY - 20 - topPad)
        dateY += shift * 0.55
        dividerY += shift * 0.55
        quoteY += shift * 0.55
        echoY += shift * 0.55
        actionsY = min(height - actionsBlockH - 10, echoY + eH + 16)
      }
      const skyTop = topPad + 6
      const skyBot = dateY - 28
      skyMidY = round((skyTop + skyBot) / 2)
      birdScale = clamp((skyBot - skyTop) / 278, 0.58, 0.82)

      openedActions.style.top = round(actionsY) + 'px'
      enterLabel.textContent = '进入 ' + story.year + ' · ' + story.activeDays + ' 天'

      // Build typography glyph objects
      sealedHeadObj = label([story.sealedTitle], headY, headSize, headStep, true, '', 28, 0.025)
      openedHeadObj = label([story.openedTitle], headY, headSize, headStep, true, '', 28, 0.025)
      gatherNoteObj = label(story.gatherNote, gatherNoteY, noteSize, noteStep, false, '', 28, 0.045)
      quoteObj = label(story.quoteLines, quoteY, qSize, qStep, true, story.highlight, 28, 0.025)
      echoObj = label(story.echoLines, echoY, eSize, eStep, false, '', 28, 0.045)

      // Keep reading mirror synced
      syncAria()
    }

    function syncAria() {
      if (phase === 'sealed') {
        readingEl.textContent =
          story.sealedTitle + '。' + story.range + '。' + story.gatherNote.join('') + '。点按打开胶囊。'
      } else if (phase === 'opened') {
        readingEl.textContent =
          story.openedTitle +
          '。' +
          story.firstDate +
          ' ' +
          story.firstMeta +
          '。' +
          story.quoteLines.join('') +
          ' ' +
          story.echoLines.join('')
      }
    }

    // ---------- 5-Beat State Machine ----------
    const CHAOS_END = 1.15
    const APPEAR_END = 2.05
    const PACK_END = 3.55
    const CLOSE_END = 4.35
    const PROC_END = 5.45
    const GATHER_DUR = PROC_END
    const OPEN_DUR = 2.85
    const EXIT_DUR = 0.85
    let phase = forceOpened ? 'opened' : 'sealed' // 'sealed' | 'opening' | 'opened' | 'exiting'
    let ready = false,
      raf = 0,
      lastNow = 0
    let gatherT = 0,
      openT = 0,
      exitT = 0,
      liveT = 0
    let dragStartY = null,
      dragLift = 0,
      dragOpened = false
    let maxWaveR = 980

    function updateBodyPhase() {
      const p = phase === 'opening' && openT >= 0.42 ? 'opened' : phase
      document.body.dataset.phase = p
      metaTheme.setAttribute('content', paperColor)
      const isStatic = motion.matches || forceStatic
      const showSkip = phase === 'sealed' && !isStatic && gatherT < CLOSE_END
      skipBtn.hidden = !showSkip
      const showSealedCtrls = phase === 'sealed' && (isStatic || gatherT >= PROC_END - 0.35)
      capsuleHit.hidden = phase !== 'sealed'
      openBtn.hidden = !showSealedCtrls
      openHint.hidden = !showSealedCtrls
      if (showSealedCtrls) {
        const a = isStatic ? 1 : clamp((gatherT - (PROC_END - 0.35)) / 0.35)
        openBtn.style.opacity = a.toFixed(3)
        openHint.style.opacity = (a * 0.84).toFixed(3)
      }
      const showOpenedCtrls = phase === 'opened' && (isStatic || openT >= 2.45)
      openedActions.hidden = !showOpenedCtrls
      if (showOpenedCtrls) {
        const a = isStatic ? 1 : clamp((openT - 2.45) / 0.35)
        openedActions.style.opacity = a.toFixed(3)
      }
      if (phase === 'exiting') {
        openedActions.style.opacity = clamp(1 - exitT / 0.3).toFixed(3)
      }
    }

    function drawFragmentsLayer(t, live, mouthX, mouthY, behindFront) {
      // Draw subtle multi-tool source labels for azhou on the front pass
      if (!behindFront && story.tools.length && phase === 'sealed') {
        const toolsA = ease(0.12, 0.6, t) * (t >= PACK_END ? clamp(1 - (t - PACK_END) / 0.4) : 1)
        if (toolsA > 0.01) {
          sky.save()
          sky.font = '400 10.5px "SF Mono",Menlo,monospace'
          sky.textBaseline = 'middle'
          sky.textAlign = 'center'
          const totalW = 270,
            xStart = 195 - totalW / 2
          const yTools = gatherNoteY - 18
          for (let i = 0; i < story.tools.length; i++) {
            const tx = xStart + (i / (story.tools.length - 1)) * totalW
            sky.globalAlpha = toolsA * 0.85
            sky.fillStyle = '#5c82ff'
            sky.beginPath()
            sky.arc(tx - sky.measureText(story.tools[i]).width / 2 - 7, yTools, 2.2, 0, tau)
            sky.fill()
            sky.globalAlpha = toolsA * 0.74
            sky.fillText(story.tools[i], tx + 2, yTools)
          }
          sky.restore()
        }
      }

      // 1. Scattered ASCII shards & tiny rounded dialogue chips -> dive into mouthX, mouthY
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i]
        const u = t < APPEAR_END ? 0 : clamp((t - (APPEAR_END + w.delay * 0.95)) / w.dur)
        if (u >= 1) continue
        const isInside = u > 0.62
        if (isInside !== behindFront) continue
        const bobX = sin(live * 1.1 + w.bobPh) * w.bobAmp * 0.6
        const bobY = cos(live * 1.4 + w.bobPh) * w.bobAmp
        const x0 = w.sx + bobX,
          y0 = w.sy + bobY
        // Control point arcs cleanly ABOVE the open mouth so it visibly drops down inside!
        const cpx = lerp(x0, mouthX, 0.58)
        const cpy = min(y0, mouthY) - 42 - hash(w.id * 29) * 38
        const eu = easeInOutCubic(u)
        const mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 14)
        const a = ease(0.05, 0.35, t) * (1 - ease(0.78, 1, u)) * (w.isChip ? 0.72 : 0.86)
        const sc = lerp(1, 0.52, eu)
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

      // 2. Readable memory words drifting in chaos, then plunging into the open capsule mouth!
      const frags = story.fragments
      sky.save()
      sky.font = textFont(13.5, false)
      sky.textBaseline = 'middle'
      sky.textAlign = 'center'
      for (let i = 0; i < fragItems.length; i++) {
        const f = fragItems[i]
        const u = t < APPEAR_END ? 0 : clamp((t - (APPEAR_END + f.delay)) / f.dur)
        if (u >= 1) continue
        const isInside = u > 0.64
        if (isInside !== behindFront) continue
        const x0 = f.sx + sin(live * 0.95 + f.bobPh) * 4.5
        const y0 = f.sy + cos(live * 1.15 + f.bobPh) * f.bobAmp
        const cpx = lerp(x0, mouthX, 0.55)
        const cpy = min(y0, mouthY) - 48
        const eu = easeInOutCubic(u)
        const mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 16)
        const a = ease(0.04, 0.32, t) * (1 - ease(0.72, 1, u))
        const sc = lerp(1, 0.42, eu)
        sky.save()
        sky.translate(px, py)
        sky.scale(sc, sc)
        sky.globalAlpha = a
        sky.fillStyle = behindFront ? '#fafaf6' : u > 0.4 ? blueColor : inkColor
        sky.fillText(frags[i % frags.length], 0, 0)
        sky.restore()
      }
      sky.restore()

      // 3. Subtle orbiting motes around the charged closed capsule (only on front pass)
      if (!behindFront && t >= CLOSE_END) {
        const idleA = ease(CLOSE_END, PROC_END, t)
        for (let i = 0; i < 14; i++) {
          const ang = hash(i * 37 + 5) * tau + live * (0.32 + 0.18 * hash(i * 19))
          const r = (96 + hash(i * 53 + 9) * 42) * capScale
          const px = capX + cos(ang) * r,
            py = capY + sin(ang) * r * 0.95 + sin(live * 1.5 + i) * 4
          const a = idleA * (0.26 + 0.34 * sin(live * 2.4 + i * 1.7))
          mark(i % 3 === 0 ? idxOf('+') : idxOf('.'), i % 2 ? 2 : 0, px, py, 6.5 * capScale, 8 * capScale, a)
        }
      }
    }

    // Single C∞ smooth emergence curve from capsule mouth to hover perch
    function birdPose(tOpen, live, tExit = 0) {
      const hx = 198,
        hy = skyMidY
      if (phase === 'exiting') {
        const u = clamp(tExit / EXIT_DUR)
        const e = u * u * (1.4 - 0.4 * u)
        const x = lerp(hx, 475, e)
        const y = lerp(hy, 460, e) - sin(u * PI) * 64
        const angle = -0.16 + 0.42 * sin(u * PI * 1.1) + 0.18 * u
        const sc = lerp(birdScale, 0.92, e)
        return { x, y, sc, angle, a: 1 - ease(0.72, 0.99, u) }
      }
      if (phase === 'opened' && (motion.matches || forceStatic)) {
        return { x: hx, y: hy, sc: birdScale, angle: -0.18, a: 1 }
      }
      // Emergence from (capX, capY) over tOpen in [0.34, 1.80]
      const u = clamp((tOpen - 0.34) / 1.46)
      const s = 1 - exp(-4.4 * u) * (1 + 4.4 * u) // Smooth damped critically-settled approach (C∞ feel, no hard brake)
      const norm = s / (1 - exp(-4.4) * (1 + 4.4))
      const x0 = capX,
        y0 = capY - 12 * capScale
      // Sweeping left-up then right-perch S-arc
      const x = lerp(x0, hx, norm) - sin(u * PI) * 72 * (1 - u * 0.3) + sin(live * 1.1) * 6 * ease(0.75, 1, u)
      const y =
        lerp(y0, hy, norm) - sin(u * PI) * 58 * (1 - u * 0.35) + sin(live * 1.9) * 5.2 * ease(0.7, 1, u)
      const sc = lerp(0.24, birdScale, easeOutCubic(clamp(u * 1.12)))
      // Tangent angle blends from crisp upward launch (-1.05 rad) to poised hover (-0.18 rad)
      const angle = lerp(-1.02, -0.18, easeInOutCubic(u)) + 0.06 * sin(live * 1.9 - 0.6) * ease(0.7, 1, u)
      const a = ease(0, 0.12, u)
      return { x, y, sc, angle, a }
    }

    function drawDateLine(tEff, live, a) {
      if (a <= 0.01) return
      sky.save()
      const isStatic = motion.matches || forceStatic
      const p = isStatic ? 1 : ease(1.12, 1.62, tEff)
      if (p <= 0.01) {
        sky.restore()
        return
      }
      sky.globalAlpha = p * a
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.font = '500 12.5px "Archivo Expanded",sans-serif'
      sky.fillStyle = blueColor
      sky.fillText(story.firstDate, 28, dateY)
      const dw = sky.measureText(story.firstDate).width
      sky.font = '400 13.5px "Glow Sans SC Extended",sans-serif'
      sky.fillStyle = mutedColor
      sky.fillText(' · ' + story.firstMeta, 28 + dw + 2, dateY)
      sky.restore()
    }

    function drawOpeningWaveRing(waveR, alpha) {
      if (waveR < 16 || waveR > maxWaveR * 0.96 || alpha <= 0.01) return
      const n = clamp(round(waveR * 0.34), 24, 96)
      for (let i = 0; i < n; i++) {
        const th = (i / n) * tau + waveR * 0.005
        const x = capX + cos(th) * waveR,
          y = capY + sin(th) * waveR
        if (x < -18 || x > 408 || y < -18 || y > height + 18) continue
        const gIdx = scrambleGlyphs[floor(hash(i * 53 + round(waveR * 0.4)) * scrambleGlyphs.length)] || 6
        mark(gIdx, i % 2 ? 2 : 1, x, y, 9.5, 11.5, alpha * (0.42 + 0.45 * hash(i * 19)))
      }
      sky.globalAlpha = 1
    }

    function drawOpeningSparks(openT) {
      const u = clamp((openT - 0.22) / 0.95)
      if (u <= 0 || u >= 1) return
      for (let i = 0; i < burstPts.length; i++) {
        const sp = burstPts[i]
        const r = sp.spd * easeOutCubic(u) * capScale + 18 * capScale
        const x = capX + cos(sp.ang) * r,
          y = capY + sin(sp.ang) * r
        const a = (1 - u) * 0.82
        mark(sp.gIdx, u < 0.4 ? 2 : 1, x, y, 8.5 * sp.sz, 10.5 * sp.sz, a)
      }
      sky.globalAlpha = 1
    }

    function compose() {
      maxWaveR = hypot(max(capX, 390 - capX), max(capY, height - capY)) * 1.08
      const isStatic = motion.matches || forceStatic
      sky.clearRect(0, 0, 390, height)

      // Compute background polarity wave
      let waveR = 0,
        inPaper = false
      if (phase === 'opening') {
        const wU = clamp((openT - 0.18) / 0.76)
        waveR = easeInOutCubic(wU) * maxWaveR
        inPaper = wU >= 1
      } else if (phase === 'opened' || phase === 'exiting') {
        inPaper = true
        waveR = maxWaveR
      }
      drawBackground(waveR, inPaper ? 1 : 0, inPaper)

      // --- SEALED (5-beat lifecycle: chaos -> open-empty -> inhale -> close -> processing/alive!) ---
      if (phase === 'sealed') {
        const gT = isStatic ? PROC_END + 0.2 : gatherT
        const lockFlash = isStatic
          ? 0
          : max(0, 1 - abs(gT - CLOSE_END) / 0.28) * (gT >= CLOSE_END - 0.08 ? 1 : 0)
        // Header + live phase status immediately visible at t = 0
        print(sky, sealedHeadObj, 1, inkColor, 0, 0, inkColor)
        const spinChars = ['|', '/', '-', '\\']
        const spin = spinChars[floor(liveT * 8) % 4]
        let statusText = story.metaRight + '已封存'
        if (!isStatic) {
          if (gT < CHAOS_END) statusText = '散落的这一年'
          else if (gT < APPEAR_END) statusText = '空胶囊已展开'
          else if (gT < PACK_END) statusText = '正在收进胶囊'
          else if (gT < CLOSE_END) statusText = '缓缓合拢中'
          else if (gT < PROC_END) statusText = '凝聚显影中 ' + spin
          else statusText = story.metaRight + '已封存'
        }
        sky.save()
        sky.font = '500 10.5px "Archivo Expanded",sans-serif'
        sky.textBaseline = 'middle'
        sky.textAlign = 'left'
        sky.fillStyle = blueColor
        sky.fillText(story.range, 29, subY)
        const rangeW = sky.measureText(story.range).width
        sky.fillStyle = gT >= CLOSE_END && gT < PROC_END ? inkColor : mutedColor
        sky.font = '400 12px "Glow Sans SC Extended",sans-serif'
        sky.fillText(' · ' + statusText, 29 + rangeW + 4, subY)
        sky.restore()

        drawCapsuleAssembly(
          capX,
          capY,
          capScale,
          gT,
          isStatic ? 1.2 : liveT,
          0,
          0,
          1,
          dragLift,
          lockFlash,
          true,
        )

        printScrambleReveal(sky, gatherNoteObj, gT, isStatic ? 0 : liveT, {
          bedStart: CLOSE_END + 0.12,
          bedEnd: CLOSE_END + 0.42,
          start: CLOSE_END + 0.36,
          span: 0.58,
          charDur: 0.4,
          white: false,
          baseColor: inkColor,
          litColor: blueColor,
        })
        updateBodyPhase()
        return
      }

      // --- OPENING (3D explosion burst + wave-edge polarity flip + bird emergence!) ---
      if (phase === 'opening') {
        if (waveR < maxWaveR) {
          sky.save()
          sky.beginPath()
          sky.rect(0, 0, 390, height)
          if (waveR > 1) sky.arc(capX, capY, waveR, 0, tau, true)
          sky.clip('evenodd')
          print(sky, sealedHeadObj, 1, inkColor, 0, 0, inkColor)
          sky.restore()
        }
        if (waveR > 1) {
          sky.save()
          sky.beginPath()
          sky.arc(capX, capY, waveR, 0, tau)
          sky.clip()
          print(sky, openedHeadObj, 1, inkColor, 0, 0, inkColor)
          sky.restore()
        }

        // Anticipation tremor (0..0.20s), then 3D tumbling explosion (0.18..1.05s)
        const tremor = openT < 0.2 ? sin(openT * 95) * 2.8 * clamp(openT / 0.2) : 0
        const openSep = ease(0.18, 1.02, openT)
        const capFade = clamp(1 - ease(0.54, 1.02, openT))
        const flare = openT < 0.24 ? ease(0, 0.2, openT) : clamp(1 - (openT - 0.2) / 0.3)
        if (waveR < 12) {
          drawCapsuleAssembly(
            capX + tremor,
            capY,
            capScale,
            PROC_END + 0.2,
            liveT,
            openSep,
            openT,
            capFade,
            0,
            flare,
            true,
          )
        } else {
          sky.save()
          sky.beginPath()
          sky.arc(capX, capY, waveR, 0, tau)
          sky.clip()
          drawCapsuleAssembly(
            capX + tremor,
            capY,
            capScale,
            PROC_END + 0.2,
            liveT,
            openSep,
            openT,
            capFade,
            0,
            flare,
            true,
          )
          sky.restore()
        }

        // Expanding paper shockwave ring + ASCII sparks
        drawOpeningWaveRing(waveR, clamp(1 - openT / 0.96))
        drawOpeningSparks(openT)

        // Articulated 3D electric-blue ASCII swallow breaks free
        if (openT >= 0.34) {
          const bp = birdPose(openT, liveT)
          bird(bp.x, bp.y, bp.sc, bp.angle, liveT * 0.92 + 1.2, bp.a)
        }

        // Reveal date, living divider, first quote & echo
        drawDateLine(openT, liveT, 1)
        drawDivider(dividerY, ease(1.02, 1.52, openT), liveT, 1)
        printScrambleReveal(sky, quoteObj, openT, liveT, {
          bedStart: 1.08,
          bedEnd: 1.28,
          start: 1.24,
          span: 0.64,
          charDur: 0.4,
          baseColor: inkColor,
          litColor: blueColor,
        })
        printScrambleReveal(sky, echoObj, openT, liveT, {
          bedStart: 1.72,
          bedEnd: 1.92,
          start: 1.86,
          span: 0.58,
          charDur: 0.38,
          baseColor: inkColor,
          litColor: blueColor,
        })
        updateBodyPhase()
        return
      }

      // --- OPENED & EXITING ---
      const exitFade = phase === 'exiting' ? clamp(1 - exitT / 0.45) : 1
      print(sky, openedHeadObj, exitFade, inkColor, 0, 0, inkColor)
      const bp = birdPose(OPEN_DUR, isStatic ? 0 : liveT, exitT)
      // Subtle ASCII slipstream trail during handoff to P02
      if (phase === 'exiting') {
        for (let i = 0; i < 18; i++) {
          const lag = 0.04 + i * 0.03
          const bp2 = birdPose(OPEN_DUR, liveT, max(0, exitT - lag))
          const jx = (hash(i * 37 + floor(exitT * 30)) - 0.5) * 22
          const jy = (hash(i * 53 + floor(exitT * 30)) - 0.5) * 22
          mark(
            scrambleGlyphs[i % scrambleGlyphs.length],
            i % 2 ? 2 : 1,
            bp2.x + jx,
            bp2.y + jy,
            7.5,
            9.5,
            (1 - i / 18) * 0.62 * bp.a,
          )
        }
      }
      bird(bp.x, bp.y, bp.sc, bp.angle, isStatic ? 1.45 : liveT * 0.92 + 1.2, bp.a)
      drawDateLine(OPEN_DUR, isStatic ? 0 : liveT, exitFade)
      drawDivider(dividerY, 1, isStatic ? 0 : liveT, exitFade)
      print(sky, quoteObj, exitFade, inkColor, 0, 0, blueColor)
      print(sky, echoObj, exitFade, inkColor, 0, 0, blueColor)
      updateBodyPhase()
    }

    // ---------- Animation Loop ----------
    function tick(now) {
      raf = 0
      if (!ready) return
      const dt = lastNow ? clamp((now - lastNow) / 1000, 0, 0.05) : 0.016
      lastNow = now
      liveT += dt
      if (phase === 'sealed') {
        gatherT += dt
      } else if (phase === 'opening') {
        openT += dt
        if (openT >= OPEN_DUR) {
          phase = 'opened'
          syncAria()
        }
      } else if (phase === 'exiting') {
        exitT += dt
        if (exitT >= EXIT_DUR) {
          if (!handoffStay) {
            __win.location.href = '../02-飞鸟转场/index.html' + (story.id === 'azhou' ? '#azhou' : '')
            return
          }
          compose()
          return
        }
      }
      compose()
      if (!motion.matches && !forceStatic) {
        raf = requestAnimationFrame(tick)
      }
    }
    function ensureLoop() {
      if (motion.matches || forceStatic) {
        compose()
        return
      }
      if (!raf) {
        lastNow = 0
        raf = requestAnimationFrame(tick)
      }
    }

    // ---------- Actions ----------
    function triggerOpen() {
      if (phase !== 'sealed') return
      dragLift = 0
      if (motion.matches || forceStatic) {
        phase = 'opened'
        openT = OPEN_DUR
        syncAria()
        compose()
        return
      }
      phase = 'opening'
      openT = 0
      syncAria()
      ensureLoop()
    }
    function triggerReseal() {
      if (phase !== 'opened' && phase !== 'exiting') return
      phase = 'sealed'
      gatherT = GATHER_DUR
      openT = 0
      exitT = 0
      dragLift = 0
      syncAria()
      compose()
      ensureLoop()
    }
    function triggerReplay() {
      if (motion.matches || forceStatic) {
        phase = 'sealed'
        gatherT = GATHER_DUR
        openT = 0
        exitT = 0
        dragLift = 0
        syncAria()
        compose()
        return
      }
      phase = 'sealed'
      gatherT = 0
      openT = 0
      exitT = 0
      dragLift = 0
      syncAria()
      compose()
      ensureLoop()
    }
    function triggerEnter() {
      if (phase !== 'opened') return
      __ctrl.requestNav(1)
    }

    // Events: click, skip, swipe-up on capsule, keyboard
    openBtn.addEventListener('click', triggerOpen)
    skipBtn.addEventListener('click', () => {
      if (phase === 'sealed') {
        gatherT = PROC_END + 0.05
        syncAria()
        compose()
        ensureLoop()
      }
    })
    resealBtn.addEventListener('click', triggerReseal)
    replayBtn.addEventListener('click', triggerReplay)
    enterBtn.addEventListener('click', triggerEnter)

    capsuleHit.addEventListener('pointerdown', (e) => {
      if (phase !== 'sealed') return
      dragStartY = e.clientY
      dragLift = 0
      dragOpened = false
      capsuleHit.setPointerCapture?.(e.pointerId)
    })
    capsuleHit.addEventListener('pointermove', (e) => {
      if (dragStartY === null || phase !== 'sealed' || dragOpened) return
      const dy = dragStartY - e.clientY
      dragLift = clamp(dy, 0, 58)
      if (dy >= 30) {
        dragOpened = true
        dragStartY = null
        triggerOpen()
      } else if (motion.matches || forceStatic) {
        compose()
      }
    })
    capsuleHit.addEventListener('pointerup', (e) => {
      if (dragStartY === null) return
      const dy = dragStartY - e.clientY
      dragStartY = null
      if (!dragOpened && phase === 'sealed') {
        if (abs(dy) < 14 || dy >= 22) triggerOpen()
        else {
          dragLift = 0
          compose()
        }
      }
    })
    capsuleHit.addEventListener('pointercancel', () => {
      dragStartY = null
      dragLift = 0
      compose()
    })
    capsuleHit.addEventListener('click', (e) => {
      // Keyboard activation (detail === 0)
      if (e.detail === 0) triggerOpen()
    })

    __win.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if (phase === 'sealed' && document.activeElement !== replayBtn) {
          e.preventDefault()
          triggerOpen()
        }
      } else if (e.key === 'ArrowRight') {
        if (phase === 'opened') {
          e.preventDefault()
          triggerEnter()
        }
      } else if (e.key === 'Escape') {
        if (phase === 'opened') {
          e.preventDefault()
          triggerReseal()
        }
      }
    })

    __win.addEventListener('hashchange', () => {
      story = selectedStory()
      layout()
      if (phase === 'opened') {
        openT = OPEN_DUR
      } else {
        gatherT = motion.matches || forceStatic ? GATHER_DUR : 0
      }
      syncAria()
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
      replayBtn.hidden = motion.matches || forceStatic
      if (motion.matches) {
        if (phase === 'opening') {
          phase = 'opened'
          openT = OPEN_DUR
        }
        if (phase === 'sealed') {
          gatherT = GATHER_DUR
        }
        compose()
      } else ensureLoop()
    })

    // Expose QA helpers cleanly on __win (read-only/state control for automated QA)
    __win.__capsuleQA = {
      getState: () => ({
        phase,
        gatherT,
        openT,
        exitT,
        liveT,
        height,
        ratio,
        capX,
        capY,
        capScale,
        dateY,
        dividerY,
        quoteY,
        echoY,
        actionsY,
        gatherNoteY,
        openBtnY,
        skyMidY,
        birdScale,
        storyId: story.id,
        ready,
      }),
      seek: (p, tVal, lVal) => {
        cancelAnimationFrame(raf)
        raf = 0
        phase = p
        if (p === 'sealed') {
          gatherT = tVal
          openT = 0
          exitT = 0
        } else if (p === 'opening') {
          openT = tVal
          exitT = 0
        } else if (p === 'opened') {
          openT = OPEN_DUR
          exitT = 0
        } else if (p === 'exiting') {
          openT = OPEN_DUR
          exitT = tVal
        }
        if (typeof lVal === 'number') liveT = lVal
        compose()
      },
      triggerOpen,
      triggerReseal,
      triggerEnter,
      triggerReplay,
      getBoxes: () => ({
        sealedHead: sealedHeadObj
          ? {
              y: sealedHeadObj.y,
              bottom: sealedHeadObj.y + sealedHeadObj.height,
              right: sealedHeadObj.x + sealedHeadObj.width,
            }
          : null,
        openedHead: openedHeadObj
          ? {
              y: openedHeadObj.y,
              bottom: openedHeadObj.y + openedHeadObj.height,
              right: openedHeadObj.x + openedHeadObj.width,
            }
          : null,
        gatherNote: gatherNoteObj
          ? { y: gatherNoteObj.y, bottom: gatherNoteObj.y + gatherNoteObj.height }
          : null,
        quote: quoteObj
          ? { y: quoteObj.y, bottom: quoteObj.y + quoteObj.height, right: quoteObj.x + quoteObj.width }
          : null,
        echo: echoObj
          ? { y: echoObj.y, bottom: echoObj.y + echoObj.height, right: echoObj.x + echoObj.width }
          : null,
      }),
    }

    // Bootstrap
    buildDotPatterns()
    /* shared atlas preloaded */
    Promise.all([
      Promise.resolve(),
      ...[400, 700].map((w) => document.fonts.load(w + ' 28px "Glow Sans SC Extended"')),
      document.fonts.load('400 14px "Archivo Expanded"').catch(() => {}),
    ]).then(() => {
      buildWhiteAtlas()
      layout()
      ready = true
      replayBtn.hidden = motion.matches || forceStatic
      if (motion.matches || forceStatic) {
        if (forceOpened) {
          phase = 'opened'
          openT = OPEN_DUR
        } else {
          phase = 'sealed'
          gatherT = GATHER_DUR
        }
        compose()
      } else {
        if (forceOpened) {
          phase = 'opened'
          openT = OPEN_DUR
        }
        compose()
        ensureLoop()
      }
    })

    __ctrl.registerActions({
      redraw: () => {
        if (typeof compose === 'function') compose()
      },
      autoplayStep: () => {
        if (phase === 'sealed' && typeof triggerOpen === 'function') triggerOpen()
      },
      getState: () => ({ phase, gatherT, openT, capX, capY, skyMidY, ready }),
    })
  },
}
