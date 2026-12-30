// @ts-nocheck
import type { CompiledSceneDef } from '../../core/SceneRunner'
import html from './template.html?raw'
import css from './style.css?raw'

export const portraitScene: CompiledSceneDef = {
  id: '08',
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
    const CAP_PATH =
      'M-240 -229 A230 209 0 0 0 -240 189 H-48 C157 189 157 12 58 12 H-78 A32 32 0 0 1 -78 -52 H74 C240 -52 240 -229 42 -229Z'
    const stories = {
      xiaoman: {
        name: '小满',
        slug: 'xiaoman',
        days: 126,
        span: '2026.01.08 — 12.23',
        titleLines: ['给日常留声的', '收藏家'],
        subtitle: '把城里的雨和鸟声装订成册的人',
        tags: [
          {
            id: 't1',
            label: '敏锐',
            evidence: '两段听起来差不多的雨声，你一眼就能分清哪一场落在渡口、哪一场落在清早的车站。',
          },
          {
            id: 't2',
            label: '有主见',
            evidence: '书封那一行日期来回改了十四轮。我劝你留着，你说印上日期就像一本到年底会过期的台历。',
          },
          {
            id: 't3',
            label: '念旧',
            evidence: '十月忙着收尾时，你又把春天随手问过的一只北红尾鸲翻出来，放进了小书的第一页。',
          },
        ],
        mbti: {
          code: 'ISFP',
          evidence: '你总先相信亲耳听到的质地，不喜欢被抽象结论推着走；决定往往很轻，但落定后绝不敷衍。',
        },
      },
      azhou: {
        name: '阿周',
        slug: 'azhou',
        days: 241,
        span: '2026.01.04 — 12.27',
        titleLines: ['把复杂世界削薄的', '造物者'],
        subtitle: '总能用删减找到出路的实用派',
        tags: [
          {
            id: 't1',
            label: '直给',
            evidence:
              '每次动手前你总会先拦住我：「先别写代码，先对齐思路。」三句话定清前提，省掉两小时返工。',
          },
          {
            id: 't2',
            label: '做减法',
            evidence: '为了把首屏从 1.8 秒压到 300 毫秒，我提了缓存方案，你反手直接删了三个冗余依赖。',
          },
          {
            id: 't3',
            label: '夜航稳定',
            evidence: '全年二十三个零点后的深夜，哪怕线上刚冒出超时报错，你问问题的方式也始终冷静不慌。',
          },
        ],
        mbti: {
          code: 'INTJ',
          evidence:
            '你习惯先拆结构再谈实现，对冗余方案有天然警觉，但只要看见真正能跑通的最小路径就会果断推进。',
        },
      },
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
      browserWrap = $('#browser-wrap'),
      browser = $('#browser')
    const headingEl = $('#heading'),
      replayBtn = $('#replay')
    const btnPrev = $('#btn-prev'),
      btnNext = $('#btn-next'),
      btnRefresh = $('#btn-refresh')
    const addrUrl = $('#addr-url'),
      throbberEl = $('#throbber')
    const titleStripeEl = $('#title-stripe'),
      metaDaysEl = $('#meta-days')
    const heroLine1 = $('#hero-line1'),
      heroLine2 = $('#hero-line2'),
      heroSub = $('#hero-sub')
    const navTagsEl = $('#nav-tags'),
      dividerSlot = $('#divider-slot')
    const secLabel = $('#sec-label'),
      secStatus = $('#sec-status'),
      evidenceText = $('#evidence-text')
    const statusText = $('#status-text')
    const shareBtn = null,
      exportBtn = $('#export-btn')
    const tickTL = $('#tick-tl'),
      tickTR = $('#tick-tr'),
      tickBL = $('#tick-bl'),
      tickBR = $('#tick-br')
    const actionsEl = $('#actions')

    let height = 844,
      ratio = 1,
      comp = 0

    // Shared 04/07 bird atlas & articulated ASCII rasteriser
    const masks = [document.createElement('canvas').getContext('2d', { willReadFrequently: true })]
    let pen
    const letters = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%"
    const activeLineChars = '-~=:/|^+!i|='
    const peakLineChars = '#@&%HX=+0158'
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
    const selectedStory = () => (__win.location.hash === '#azhou' ? stories.azhou : stories.xiaoman)
    let story = __ctrl.getStory('08') || selectedStory()

    function buildItems(st) {
      const arr = st.tags.map((t, i) => ({
        key: t.id,
        idx: i,
        isMbti: false,
        code: `0${i + 1}`,
        label: t.label,
        hash: t.label,
        sec: `SECTION · 0${i + 1} ${t.label}`,
        evidence: t.evidence,
      }))
      if (st.mbti) {
        arr.push({
          key: 'mbti',
          idx: arr.length,
          isMbti: true,
          code: '猜测',
          label: `猜测·${st.mbti.code}`,
          hash: st.mbti.code,
          sec: `SECTION · 猜测 ${st.mbti.code}`,
          evidence: st.mbti.evidence,
        })
      }
      return arr
    }

    let items = buildItems(story)
    let activeIdx = clamp(parseInt(params.get('tag'), 10) || 0, 0, items.length - 1)
    let mode = params.get('state') === 'share' ? 'share' : 'browse' // 'browse' | 'share'
    let ready = false,
      raf = 0,
      start = 0,
      lastNow = 0,
      live = 0,
      introTime = 0
    const duration = 3.35 // Smooth entrance; no skip button needed (< 4s, matching 03 & 05)
    let dividerRect = { x: 36, y: 400, w: 318 }
    let throbberRect = { x: 320, y: 200, w: 28, h: 24 }
    let spanCur = { x0: 36, x1: 100 },
      spanFrom = { x0: 36, x1: 100 },
      spanTo = { x0: 36, x1: 100 },
      spanProg = 1
    let lastStripeTick = -1
    let evAnim = { active: false, t: 0, dur: 0.42, text: '' }
    let lastEvHtml = ''
    let lastHeroKey = ''

    const idxOf = (ch) => letters.indexOf(ch)
    function markChar(ch, band, x, y, w, h, a) {
      const i = idxOf(ch)
      if (i < 0 || a <= 0.01) return
      mark(i, band, x, y, w, h, a)
    }

    function escapeHtml(s) {
      return s.replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
      )
    }

    function renderScrambleString(target, progress, tickSeed, isPunctLit = false) {
      const chars = [...target]
      const punct = /[，。！？、：「」『』·—\s]/
      const n = max(1, chars.length)
      let html = ''
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i]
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

    function renderTagNav() {
      navTagsEl.innerHTML = ''
      items.forEach((it, i) => {
        const btn = document.createElement('button')
        btn.className =
          'web-link' +
          (it.isMbti ? ' is-mbti' : '') +
          (mode === 'browse' && i === activeIdx ? ' is-active' : '')
        btn.type = 'button'
        btn.dataset.idx = String(i)
        btn.setAttribute('aria-pressed', mode === 'browse' && i === activeIdx ? 'true' : 'false')
        if (it.isMbti) {
          btn.textContent = `#${it.label}`
        } else {
          const s1 = document.createElement('span')
          s1.className = 'idx'
          s1.textContent = `#${it.code}`
          const s2 = document.createElement('span')
          s2.textContent = it.label
          btn.append(s1, s2)
        }
        btn.addEventListener('click', () => selectItem(i, true))
        navTagsEl.appendChild(btn)
      })
    }

    function getItemSpan(idx) {
      const btns = navTagsEl.querySelectorAll('.web-link')
      const el = btns[idx] || btns[0]
      if (!el) return { x0: dividerRect.x, x1: dividerRect.x + 64 }
      const sr = sheet.getBoundingClientRect()
      const br = el.getBoundingClientRect()
      const x0 = (br.left - sr.left) / ratio
      const x1 = (br.right - sr.left) / ratio
      return { x0, x1 }
    }

    function syncDynamicText(triggerScramble = false) {
      const cur = items[activeIdx] || items[0]
      const yr = story.year || '2026'
      addrUrl.textContent =
        mode === 'share' ? `capsule://${yr}/${story.slug}` : `capsule://${yr}/${story.slug}#${cur.hash}`
      metaDaysEl.textContent = story.days > 0 ? `${yr} · ${story.days} 天` : `${yr} 年度档案`
      statusText.textContent = `Done · ${story.span}`
      secLabel.textContent = cur.sec
      secStatus.textContent = `${activeIdx + 1}/${items.length} · 200 OK`
      browserWrap.classList.toggle('is-share', mode === 'share')
      exportBtn.hidden = false

      const btns = navTagsEl.querySelectorAll('.web-link')
      btns.forEach((b, i) => {
        const on = mode === 'browse' && i === activeIdx
        b.classList.toggle('is-active', on)
        b.setAttribute('aria-pressed', on ? 'true' : 'false')
      })

      if (triggerScramble && !motion.matches && !forceStatic && mode === 'browse') {
        evAnim = { active: true, t: 0, dur: 0.4, text: cur.evidence }
        lastEvHtml = ''
      } else if (mode === 'browse') {
        evAnim.active = false
        if (introTime >= duration || motion.matches || forceStatic) {
          evidenceText.textContent = cur.evidence
          lastEvHtml = cur.evidence
        }
      }
      $('#reading').textContent = [
        '我眼里的你',
        ...story.titleLines,
        story.subtitle,
        ...items.map((i) => i.label),
        mode === 'browse' ? cur.evidence : `${story.span}`,
      ].join(' ')
      $('#live').textContent = mode === 'share' ? '已切换为零隐私分享视图' : `${cur.label}：${cur.evidence}`
    }

    function measureCanvasSlots() {
      const sr = sheet.getBoundingClientRect()
      const dr = dividerSlot.getBoundingClientRect()
      dividerRect = {
        x: (dr.left - sr.left) / ratio,
        y: (dr.top + dr.height * 0.5 - sr.top) / ratio,
        w: dr.width / ratio,
      }
      const tr = throbberEl.getBoundingClientRect()
      throbberRect = {
        x: (tr.left - sr.left) / ratio,
        y: (tr.top - sr.top) / ratio,
        w: tr.width / ratio,
        h: tr.height / ratio,
      }
      const nextSpan = getItemSpan(activeIdx)
      spanTo = nextSpan
      if (spanProg >= 1) spanCur = { ...nextSpan }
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

      // Give the retro browser card taller editorial proportions and center vertically
      const headBottom = headY + headSize * 1.24
      const availTop = headBottom + (isCompact ? 12 : 18)
      const availBot = btnTop - (isCompact ? 14 : 20)
      const targetH = round(clamp(availBot - availTop - 8, isCompact ? 420 : 520, 620))
      browser.style.minHeight = targetH + 'px'
      const winH = browser.offsetHeight || targetH
      const winTop = round(
        clamp(availTop + (availBot - availTop - winH) * 0.45, availTop, max(availTop, availBot - winH)),
      )
      browserWrap.style.top = winTop + 'px'

      // Static dotted paper canvas
      paper.clearRect(0, 0, 390, height)
      paper.fillStyle = '#fafaf6'
      paper.fillRect(0, 0, 390, height)
      paper.fillStyle = '#414854'
      paper.globalAlpha = 0.048
      paper.beginPath()
      for (let y = 10; y < height; y += 12.5) {
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
      }
      paper.fill()
      paper.globalAlpha = 1

      measureCanvasSlots()

      const hRect = headingEl.getBoundingClientRect()
      const rRect = replayBtn.getBoundingClientRect()
      const bRect = browser.getBoundingClientRect()
      const aRect = exportBtn.getBoundingClientRect()
      const sRect = sheet.getBoundingClientRect()
      __win.__layoutMetrics = {
        viewport: [w, h],
        ratio,
        height,
        comp,
        isCompact,
        mode,
        overflowX: document.documentElement.scrollWidth > __win.innerWidth,
        heading: {
          left: (hRect.left - sRect.left) / ratio,
          top: (hRect.top - sRect.top) / ratio,
          right: (hRect.right - sRect.left) / ratio,
          bottom: (hRect.bottom - sRect.top) / ratio,
        },
        replay: {
          left: (rRect.left - sRect.left) / ratio,
          top: (rRect.top - sRect.top) / ratio,
          right: (rRect.right - sRect.left) / ratio,
          bottom: (rRect.bottom - sRect.top) / ratio,
        },
        browser: {
          left: (bRect.left - sRect.left) / ratio,
          top: (bRect.top - sRect.top) / ratio,
          right: (bRect.right - sRect.left) / ratio,
          bottom: (bRect.bottom - sRect.top) / ratio,
        },
        bottomBtn: {
          left: (aRect.left - sRect.left) / ratio,
          top: (aRect.top - sRect.top) / ratio,
          right: (aRect.right - sRect.left) / ratio,
          bottom: (aRect.bottom - sRect.top) / ratio,
        },
        sheet: { width: 390, height },
      }
    }

    function drawDivider(clock, alpha = 1) {
      if (alpha <= 0.01 || mode === 'share') return
      const cols = 42
      const x0 = dividerRect.x,
        w = dividerRect.w,
        y = dividerRect.y
      const span = mode === 'browse' ? spanCur : { x0: -999, x1: -999 }
      for (let c = 0; c < cols; c++) {
        const x = x0 + (c / (cols - 1)) * w
        const inRes = mode === 'browse' && x >= span.x0 - 3 && x <= span.x1 + 3
        const wave = floor(clock * 4.4 + c * 0.42 + hash(c * 31) * 5)
        const pulse = 0.78 + 0.22 * sin(clock * 3.2 + c * 0.38)
        if (inRes) {
          const ch = peakLineChars[abs(wave) % peakLineChars.length]
          const sz = 8.6 * (0.92 + 0.08 * pulse)
          markChar(ch, 2, x, y, sz * 0.92, sz * 1.2, alpha)
        } else {
          const ch = activeLineChars[abs(wave) % activeLineChars.length]
          markChar(
            ch,
            mode === 'browse' ? 0 : 1,
            x,
            y,
            5.6,
            7.0,
            (mode === 'browse' ? 0.48 : 0.34) * pulse * alpha,
          )
        }
      }
      sky.globalAlpha = 1
    }

    function drawThrobberBird(t, alpha = 1) {
      if (alpha <= 0.01) return
      // Compact crisp ASCII swallow perched & gently flapping inside the 28×24 throbber frame
      const cx = throbberRect.x + throbberRect.w * 0.5
      const cy = throbberRect.y + throbberRect.h * 0.5
      sky.save()
      sky.beginPath()
      sky.rect(throbberRect.x + 1, throbberRect.y + 1, throbberRect.w - 2, throbberRect.h - 2)
      sky.clip()
      bird(cx, cy + sin(t * 2.6) * 0.8, 0.085, sin(t * 1.8) * 0.1, t, alpha, false)
      sky.restore()
    }

    function updateAmbientDom(t) {
      const tick = floor(t * 4.5)
      if (tick === lastStripeTick) return
      lastStripeTick = tick
      let stripe = ''
      for (let i = 0; i < 14; i++) stripe += '=-~:'[abs(floor(hash(i * 7 + tick * 3) * 4))]
      titleStripeEl.textContent = stripe
      const c1 = scramblePool[abs(floor(hash(tick * 11 + 2) * scramblePool.length))]
      const c2 = scramblePool[abs(floor(hash(tick * 13 + 9) * scramblePool.length))]
      tickTL.textContent = '┌' + c1
      tickTR.textContent = c2 + '┐'
      tickBL.textContent = '└' + c2
      tickBR.textContent = c1 + '┘'
    }

    function updateTextReveals(sec, clock) {
      const isSettled = motion.matches || forceStatic || sec >= duration
      const cur = items[activeIdx] || items[0]
      const tickSeed = floor(clock * 14)

      // Hero lines scramble-reveal during opening (0.45 - 1.55s)
      const heroKey = isSettled ? 'done' : `${story.slug}|${floor(sec * 30)}`
      if (heroKey !== lastHeroKey) {
        lastHeroKey = heroKey
        if (isSettled) {
          heroLine1.textContent = story.titleLines[0]
          heroLine2.textContent = story.titleLines[1]
          heroSub.textContent = story.subtitle
        } else {
          heroLine1.innerHTML = renderScrambleString(story.titleLines[0], ease(0.4, 1.08, sec), tickSeed + 1)
          heroLine2.innerHTML = renderScrambleString(story.titleLines[1], ease(0.62, 1.35, sec), tickSeed + 7)
          heroSub.innerHTML = renderScrambleString(story.subtitle, ease(0.92, 1.62, sec), tickSeed + 13)
        }
      }

      // Evidence text reveal (opening OR user tag switch)
      if (mode === 'browse') {
        if (evAnim.active && !motion.matches && !forceStatic) {
          const p = clamp(evAnim.t / evAnim.dur)
          const h = p >= 1 ? escapeHtml(evAnim.text) : renderScrambleString(evAnim.text, p, tickSeed + 23)
          if (h !== lastEvHtml) {
            evidenceText.innerHTML = h
            lastEvHtml = h
          }
          if (p >= 1) evAnim.active = false
        } else if (!isSettled) {
          const p = ease(1.85, 3.15, sec)
          const h = p >= 1 ? escapeHtml(cur.evidence) : renderScrambleString(cur.evidence, p, tickSeed + 29)
          if (h !== lastEvHtml) {
            evidenceText.innerHTML = h
            lastEvHtml = h
          }
        } else if (lastEvHtml !== cur.evidence) {
          evidenceText.textContent = cur.evidence
          lastEvHtml = cur.evidence
        }
      }
    }

    function birdPosOnCurve(u) {
      // Single C∞ continuous cubic Bezier curve sweeping cleanly into the throbber box
      const p0 = { x: -44, y: dividerRect.y - 110 }
      const p1 = { x: 95, y: dividerRect.y - 185 }
      const p2 = { x: 255, y: dividerRect.y + 28 }
      const p3 = { x: throbberRect.x + throbberRect.w * 0.5, y: throbberRect.y + throbberRect.h * 0.5 }
      const m = 1 - u
      const x = m * m * m * p0.x + 3 * m * m * u * p1.x + 3 * m * u * u * p2.x + u * u * u * p3.x
      const y = m * m * m * p0.y + 3 * m * m * u * p1.y + 3 * m * u * u * p2.y + u * u * u * p3.y
      const dx = 3 * m * m * (p1.x - p0.x) + 6 * m * u * (p2.x - p1.x) + 3 * u * u * (p3.x - p2.x)
      const dy = 3 * m * m * (p1.y - p0.y) + 6 * m * u * (p2.y - p1.y) + 3 * u * u * (p3.y - p2.y)
      return { x, y, ang: Math.atan2(dy, dx) * 0.42 }
    }

    function compose(sec, dt = 0) {
      introTime = sec
      const isReduced = motion.matches || forceStatic
      if (!isReduced) live += dt
      if (evAnim.active) evAnim.t += dt
      if (spanProg < 1) {
        spanProg = min(1, spanProg + (dt > 0 ? dt / 0.26 : 1))
        const f = easeIO(spanProg)
        spanCur = { x0: lerp(spanFrom.x0, spanTo.x0, f), x1: lerp(spanFrom.x1, spanTo.x1, f) }
      }

      sky.clearRect(0, 0, 390, height)
      if (!isReduced) updateAmbientDom(live)
      else if (lastStripeTick === -1) updateAmbientDom(0)

      updateTextReveals(sec, isReduced ? 0 : live)

      // Divider fades in smoothly as bird sweeps across
      const divA = isReduced ? 1 : ease(1.3, 1.95, sec)
      drawDivider(isReduced ? 0 : live, divA)

      // Articulated swallow entrance -> docks into the browser Throbber box!
      const dockT = 1.72
      if (!isReduced && sec < dockT) {
        const u = easeIO(clamp(sec / dockT))
        const pos = birdPosOnCurve(u)
        const sc = lerp(0.32, 0.085, pow(u, 0.82))
        bird(pos.x, pos.y, sc, pos.ang, live, ease(0.0, 0.18, sec), false)
      } else {
        drawThrobberBird(isReduced ? 0.4 : live, 1)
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

    function selectItem(idx, userAction = false) {
      const next = clamp(idx, 0, items.length - 1)
      const wasShare = mode === 'share'
      if (wasShare) mode = 'browse'
      const prevSpan = { ...spanCur }
      activeIdx = next
      layout()
      spanFrom = prevSpan
      spanTo = getItemSpan(activeIdx)
      spanProg = motion.matches || forceStatic ? 1 : 0
      syncDynamicText(userAction)
      if (motion.matches || forceStatic) {
        compose(duration, 0)
      } else if (introTime < duration) {
        start = performance.now() - duration * 1000
        compose(duration, 0)
      }
    }

    function stepItem(delta) {
      const next = (activeIdx + delta + items.length) % items.length
      selectItem(next, true)
    }

    function toggleShare() {
      mode = mode === 'browse' ? 'share' : 'browse'
      syncDynamicText(false)
      layout()
      if (motion.matches || forceStatic) compose(duration, 0)
    }

    function drawCapsulePath(ctx, cx, cy, scale, color, lw) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(scale, scale)
      ctx.rotate((-41 * PI) / 180)
      const p = new Path2D(CAP_PATH)
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.stroke(p)
      ctx.rotate(PI)
      ctx.strokeStyle = '#244fff'
      ctx.lineWidth = lw
      ctx.stroke(p)
      ctx.restore()
    }

    function exportSharePng() {
      const W = 1080,
        H = 1440
      const cvs = document.createElement('canvas')
      cvs.width = W
      cvs.height = H
      const ctx = cvs.getContext('2d')
      // Dotted warm paper background
      ctx.fillStyle = '#fafaf6'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#414854'
      ctx.globalAlpha = 0.055
      for (let y = 28; y < H; y += 34) {
        for (let x = 26; x < W; x += 34) {
          ctx.beginPath()
          ctx.arc(x, y, 2.4, 0, tau)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1

      // Top header
      ctx.fillStyle = '#181a20'
      ctx.font = '600 60px "Glow Sans SC Extended",sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText('我眼里的你', 86, 104)

      // Retro Browser Window
      const bx = 86,
        by = 300,
        bw = 908,
        bh = 840
      // 1-bit blue stipple offset shadow
      ctx.fillStyle = 'rgba(36,79,255,.42)'
      for (let y = by + 18; y <= by + bh + 18; y += 9) {
        for (let x = bx + 18; x <= bx + bw + 18; x += 9) {
          if (x > bx + bw || y > by + bh) {
            ctx.beginPath()
            ctx.arc(x, y, 2.5, 0, tau)
            ctx.fill()
          }
        }
      }
      ctx.fillStyle = '#fafaf6'
      ctx.fillRect(bx, by, bw, bh)
      ctx.strokeStyle = '#181a20'
      ctx.lineWidth = 3.5
      ctx.strokeRect(bx, by, bw, bh)

      // Title bar
      ctx.fillStyle = '#f3f3ed'
      ctx.fillRect(bx, by, bw, 62)
      ctx.strokeRect(bx, by, bw, 62)
      ctx.fillStyle = '#181a20'
      ctx.font = '500 21px "Archivo Expanded",sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText('CAPSULE BROWSER v2.6', bx + 24, by + 31)
      ctx.fillStyle = '#244fff'
      ctx.textAlign = 'right'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText('=-~:=~-:=~:=~', bx + bw - 24, by + 31)

      // Toolbar
      const ty = by + 62,
        th = 88
      ctx.fillStyle = '#fafaf6'
      ctx.fillRect(bx, ty, bw, th)
      ctx.strokeRect(bx, ty, bw, th)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#181a20'
      ctx.font = '400 32px Menlo,monospace'
      ;['‹', '›', '↻'].forEach((g, i) => {
        const qx = bx + 18 + i * 66,
          qy = ty + 16
        ctx.strokeStyle = '#181a20'
        ctx.lineWidth = 2.5
        ctx.strokeRect(qx, qy, 56, 56)
        ctx.fillText(g, qx + 28, qy + 29)
      })
      // Address bar
      const yr = story.year || '2026'
      const ax = bx + 222,
        ay = ty + 16,
        aw = bw - 222 - 92,
        ah = 56
      ctx.fillStyle = '#fff'
      ctx.fillRect(ax, ay, aw, ah)
      ctx.strokeRect(ax, ay, aw, ah)
      drawCapsulePath(ctx, ax + 28, ay + 28, 0.045, '#181a20', 55)
      ctx.textAlign = 'left'
      ctx.fillStyle = '#181a20'
      ctx.font = '400 25px Menlo,monospace'
      ctx.fillText(`capsule://${yr}/${story.slug}`, ax + 58, ay + 29)
      // Throbber box
      const tx = bx + bw - 76,
        tqy = ty + 16
      ctx.fillStyle = 'rgba(36,79,255,.07)'
      ctx.fillRect(tx, tqy, 58, 56)
      ctx.strokeRect(tx, tqy, 58, 56)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#244fff'
      ctx.font = '700 18px Menlo,monospace'
      ctx.fillText('v~v', tx + 29, tqy + 29)

      // Viewport content
      const vx = bx + 56,
        vy = ty + th + 62
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = '#244fff'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText('┌~', vx, vy)
      ctx.textAlign = 'right'
      ctx.fillText('~┐', bx + bw - 56, vy)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#5a606d'
      ctx.font = '500 21px "Archivo Expanded",sans-serif'
      ctx.fillText(story.days > 0 ? `${yr} · ${story.days} 天` : `${yr} 年度档案`, bx + bw / 2, vy + 2)

      ctx.textAlign = 'left'
      ctx.fillStyle = '#181a20'
      ctx.font = '600 58px "Glow Sans SC Extended",sans-serif'
      ctx.fillText(story.titleLines[0], vx, vy + 116)
      ctx.fillStyle = '#244fff'
      ctx.font = '600 88px "Glow Sans SC Extended",sans-serif'
      ctx.fillText(story.titleLines[1], vx, vy + 202)
      ctx.fillStyle = '#5a606d'
      ctx.font = '400 35px "Glow Sans SC Extended",sans-serif'
      ctx.fillText(story.subtitle, vx, vy + 342)

      // Anchor tags
      let ux = vx,
        uy = vy + 446
      items.forEach((it) => {
        const txt = it.isMbti ? `#${it.label}` : `#${it.code} ${it.label}`
        ctx.font = '400 28px "Glow Sans SC Extended",sans-serif'
        const tw = ctx.measureText(txt).width + 18
        if (ux + tw > bx + bw - 56) {
          ux = vx
          uy += 64
        }
        ctx.fillStyle = it.isMbti ? '#244fff' : '#181a20'
        ctx.fillText(txt, ux, uy)
        ctx.strokeStyle = it.isMbti ? 'rgba(36,79,255,.6)' : 'rgba(24,26,32,.4)'
        ctx.setLineDash([6, 5])
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(ux, uy + 42)
        ctx.lineTo(ux + tw - 14, uy + 42)
        ctx.stroke()
        ctx.setLineDash([])
        ux += tw + 28
      })

      // Corner bottom ticks (clean zero-privacy share card — no divider or OBSERVED note)
      ctx.fillStyle = '#244fff'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText('└~', vx, by + bh - 118)
      ctx.textAlign = 'right'
      ctx.fillText('~┘', bx + bw - 56, by + bh - 118)

      // Status bar (no dot fingerprint)
      const sy = by + bh - 64
      ctx.fillStyle = '#f3f3ed'
      ctx.fillRect(bx, sy, bw, 64)
      ctx.strokeStyle = '#181a20'
      ctx.lineWidth = 3.5
      ctx.strokeRect(bx, sy, bw, 64)
      ctx.fillStyle = '#244fff'
      ctx.fillRect(bx + 26, sy + 24, 16, 16)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#181a20'
      ctx.font = '400 24px Menlo,monospace'
      ctx.fillText(`Done · ${story.span}`, bx + 56, sy + 32)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#5a606d'
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillText('AGENT CAPSULE', bx + bw - 48, sy + 32)

      // Download PNG
      const a = document.createElement('a')
      a.download = `agent-capsule-${yr}-${story.slug}.png`
      a.href = cvs.toDataURL('image/png')
      a.click()
    }

    function play() {
      cancelAnimationFrame(raf)
      lastHeroKey = ''
      lastEvHtml = ''
      lastStripeTick = -1
      evAnim.active = false
      if (motion.matches || forceStatic) {
        syncDynamicText(false)
        layout()
        compose(duration, 0)
        return
      }
      syncDynamicText(false)
      layout()
      start = performance.now()
      compose(0, 0)
      tickLoop()
    }

    btnPrev.addEventListener('click', () => stepItem(-1))
    btnNext.addEventListener('click', () => stepItem(1))
    btnRefresh.addEventListener('click', (e) => {
      if (e.shiftKey) {
        play()
        return
      }
      if (mode === 'share') {
        mode = 'browse'
        syncDynamicText(true)
        layout()
      } else {
        syncDynamicText(true)
      }
    })
    replayBtn.addEventListener('click', play)
    /* shareBtn removed; exportBtn saves directly */
    exportBtn.addEventListener('click', exportSharePng)

    __win.addEventListener('hashchange', () => {
      if (!ready) return
      story = selectedStory()
      items = buildItems(story)
      activeIdx = 0
      renderTagNav()
      play()
    })
    __win.addEventListener('keydown', (e) => {
      if (!ready) return
      if (e.key === 'ArrowLeft') {
        stepItem(-1)
      } else if (e.key === 'ArrowRight') {
        stepItem(1)
      } else if (e.key === 'Home') {
        selectItem(0, true)
      } else if (e.key === 'End') {
        selectItem(items.length - 1, true)
      } else if (e.key === 'Escape' && mode === 'share') {
        toggleShare()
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
        compose(duration, 0)
      }
    })

    Promise.all([
      ...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"')),
      ...[500, 600].map((w) => document.fonts.load(w + ' 12px "Archivo Expanded"')),
    ]).then(() => {
      renderTagNav()
      syncDynamicText(false)
      layout()
      ready = true
      replayBtn.hidden = motion.matches || forceStatic
      play()
    })

    __ctrl.registerActions({
      redraw: () => {
        if (ready && typeof compose === 'function') compose(introTime, 0)
      },
      getState: () => ({ ready, introTime, activeIdx, mode, throbberRect }),
    })
  },
}
