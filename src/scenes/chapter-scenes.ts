import {
  AUTHOR_NAME,
  CHAPTER_PRESETS,
  OPENING_PRESET,
  formatShortRange,
} from '../config/presets'
import { escapeHtml, proseToTokens } from '../config/story'
import { themeStore } from '../config/theme'
import { streamParagraphs, streamTokens } from '../engine/chat-engine'
import type { Scheduler } from '../engine/scheduler'
import { getPeakHours, getPeakMonths, type Chapter } from '../model'
import {
  animateClockDial,
  animateMonthlyVials,
  animateSeasonsSpectrum,
  renderAmbientCapsule,
  renderEndCapRings,
} from '../visuals/capsule-charts'
import { setupHiDpiCanvas } from '../visuals/capsule-hero'
import type { SceneContext, SceneController } from './types'

const MINI_CAP_SVG = `
  <svg class="mini-cap-svg spinning" viewBox="0 0 22 14" fill="none" aria-hidden="true">
    <g class="mc-ring">
      <rect x="2" y="3" width="18" height="8" rx="4" stroke="currentColor" stroke-width="1.2"/>
      <line x1="11" y1="3" x2="11" y2="11" stroke="currentColor" stroke-width="0.95"/>
      <path d="M11 3 H16 A4 4 0 0 1 16 11 H11 Z" fill="currentColor" opacity="0.26"/>
    </g>
  </svg>
`

const THOUGHT_CAP_SVG = `
  <svg class="thought-cap-svg" viewBox="0 0 22 14" fill="none" aria-hidden="true">
    <g class="tc-ring">
      <rect x="2" y="3" width="18" height="8" rx="4" stroke="currentColor" stroke-width="1.2"/>
      <line x1="11" y1="3" x2="11" y2="11" stroke="currentColor" stroke-width="0.95"/>
      <path d="M11 3 H16 A4 4 0 0 1 16 11 H11 Z" fill="currentColor" opacity="0.26"/>
    </g>
  </svg>
`

export function formatPageIndex(index: number, total: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(index + 1)} / ${pad(total)}`
}

export function buildSceneShell(
  id: string,
  surfaceClass: string,
  index: number,
  total: number,
  year: number,
  onOpenDir: () => void,
): {
  sec: HTMLElement
  topSlot: HTMLElement
  content: HTMLElement
  foot: HTMLElement
} {
  const sec = document.createElement('section')
  sec.className = `scene ${surfaceClass}`
  sec.dataset.surface = surfaceClass
  sec.id = id

  const pageLabel = formatPageIndex(index, total)
  const top = document.createElement('div')
  top.className = 'chrome-top'
  top.innerHTML = `
    <div class="chrome-top-slot"></div>
    <button class="chrome-idx-btn" type="button" aria-label="第 ${pageLabel} 页，点击切换章节" title="章节跳转">${pageLabel}</button>
  `
  const topSlot = top.querySelector('.chrome-top-slot') as HTMLElement
  top.querySelector<HTMLButtonElement>('.chrome-idx-btn')!.onclick = onOpenDir

  const content = document.createElement('div')
  content.className = 'scene-body scrollable-area'

  const foot = document.createElement('div')
  foot.className = 'chrome-foot'
  foot.innerHTML = `
    <span class="foot-year">${year}</span>
    <span class="foot-brand">
      <span class="foot-brand-en">${AUTHOR_NAME.toUpperCase()}</span>
      <span class="foot-brand-cn">年度胶囊</span>
    </span>
  `

  sec.append(top, content, foot)
  return { sec, topSlot, content, foot }
}

export function createTraceLine(initialText: string): {
  bar: HTMLElement
  svg: Element
  textEl: HTMLElement
  settle: (finalText: string) => void
  reset: (loadingText: string) => void
} {
  const bar = document.createElement('div')
  bar.className = 'trace'
  bar.innerHTML = `${MINI_CAP_SVG}<span class="trace-text"></span>`
  const svg = bar.querySelector('.mini-cap-svg')!
  const textEl = bar.querySelector('.trace-text') as HTMLElement
  textEl.textContent = initialText

  return {
    bar,
    svg,
    textEl,
    settle(finalText: string) {
      bar.classList.add('settled')
      svg.classList.remove('spinning')
      textEl.textContent = finalText
    },
    reset(loadingText: string) {
      bar.classList.remove('settled')
      svg.classList.add('spinning')
      textEl.textContent = loadingText
    },
  }
}

/**
 * Single-Line Inline Thought Trace
 * Placed directly beneath user prompt bubbles (or above proactive warm prose):
 * reveals softly -> rotates miniature capsule exactly one full 360° optical turn
 * while shimmering the thought line -> settles calmly -> invokes onSettled().
 */
function createInlineThought(text: string, extraClass = ''): {
  el: HTMLElement
  reset: () => void
  playTurn: (sched: Scheduler, onSettled: () => void, opts?: { settleDelay?: number; afterPause?: number }) => void
} {
  const el = document.createElement('div')
  el.className = extraClass ? `inline-thought ${extraClass}` : 'inline-thought'
  el.innerHTML = `${THOUGHT_CAP_SVG}<span class="thought-text"></span>`
  const txt = el.querySelector('.thought-text') as HTMLElement
  txt.textContent = text

  return {
    el,
    reset() {
      el.classList.remove('show', 'turning', 'settled')
    },
    playTurn(sched, onSettled, opts = {}) {
      const { settleDelay = 880, afterPause = 220 } = opts
      if (sched.reduced) {
        el.classList.add('show', 'settled')
        onSettled()
        return
      }
      el.classList.remove('turning', 'settled')
      void el.offsetWidth
      el.classList.add('show', 'turning')
      sched.later(() => {
        el.classList.remove('turning')
        el.classList.add('settled')
        sched.later(onSettled, afterPause)
      }, settleDelay)
    },
  }
}

/* ==========================================================================
   1. RHYTHM (P02 · 相处刻度 & 12 月节律)
   ========================================================================== */
function createRhythmScene(
  ch: Extract<Chapter, { type: 'rhythm' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.rhythm
  const peaks = getPeakMonths(ch.monthDays)
  const peakSet = new Set(peaks)
  const hasNull = ch.monthDays.some((d) => d === null)

  const { sec, content } = buildSceneShell(
    `s-ch-${index}`,
    'surface-obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const echoRow = document.createElement('div')
  echoRow.className = 'prompt-echo-row'
  const echo = document.createElement('span')
  echo.className = 'prompt-echo'
  echo.textContent = OPENING_PRESET.userPrompt
  if (index === 1) {
    echoRow.appendChild(echo)
    content.appendChild(echoRow)
  }

  const thought = createInlineThought(preset.traceDone(peaks), 'rhythm-thought')

  const lead = document.createElement('div')
  lead.className = 's2-lead voice-text'

  const statsRow = document.createElement('div')
  statsRow.className = 'rhythm-stats'
  const items: Array<{ main: string; sub?: string }> = [
    { main: preset.sessionsLabel(ch.sessions) },
  ]
  if (ch.streak) {
    items.push({
      main: preset.streakLabel(ch.streak.days),
      sub: formatShortRange(ch.streak.start, ch.streak.end),
    })
  }
  if (ch.gap) {
    items.push({
      main: preset.gapLabel(ch.gap.days),
      sub: formatShortRange(ch.gap.after, ch.gap.before),
    })
  }
  items.forEach(({ main, sub }) => {
    const item = document.createElement('div')
    item.className = 'rhythm-stat'
    const mEl = document.createElement('span')
    mEl.className = 'stat-main'
    mEl.textContent = main
    item.appendChild(mEl)
    if (sub) {
      const sEl = document.createElement('span')
      sEl.className = 'stat-sub'
      sEl.textContent = sub
      item.appendChild(sEl)
    }
    statsRow.appendChild(item)
  })

  const chartBox = document.createElement('div')
  chartBox.className = 's2-chart-box'
  const canvas = document.createElement('canvas')
  const monthsRow = document.createElement('div')
  monthsRow.className = 's2-months'
  ch.monthDays.forEach((d, i) => {
    const sp = document.createElement('span')
    sp.textContent = String(i + 1)
    if (peakSet.has(i + 1)) sp.classList.add('peak')
    if (d === null) sp.classList.add('unobserved')
    monthsRow.appendChild(sp)
  })
  chartBox.append(canvas, monthsRow)
  if (hasNull) {
    const legend = document.createElement('div')
    legend.className = 'chart-legend'
    legend.textContent = `虚线表示${preset.unobservedLabel}月份`
    chartBox.appendChild(legend)
  }

  const reply = document.createElement('div')
  reply.className = 's2-reply'

  content.append(thought.el, lead, statsRow, chartBox, reply)

  return {
    id: sec.id,
    kind: 'rhythm',
    navName: preset.navName,
    tag: '坐标',
    dur: 10200,
    note: '用户回声气泡 → 胶囊旋一圈单行思考 → 活跃天数与动态 12 根光学玻璃胶囊柱。',
    el: sec,
    play() {
      thought.reset()
      echo.classList.remove('show')
      lead.innerHTML = ''
      reply.innerHTML = ''
      statsRow.classList.remove('show')
      const cw = Math.max(240, Math.round(canvas.clientWidth || 354))
      const chH = Math.max(136, Math.round(canvas.clientHeight || 228))
      setupHiDpiCanvas(canvas, cw, chH).clearRect(0, 0, cw, chH)

      const revealContent = () => {
        animateMonthlyVials(canvas, ch.monthDays, themeStore.get().capsuleStyle, ctx.sched.reduced, (id) =>
          ctx.sched.trackRaf(id),
        )
        streamTokens(ctx.sched, lead, preset.leadTokens(ch.activeDays), {
          delay: 40,
          baseSpeed: 54,
          onDone: () => {
            statsRow.classList.add('show')
            if (ch.note) {
              streamTokens(ctx.sched, reply, proseToTokens(ch.note, 'fluid'), {
                delay: 140,
                baseSpeed: 34,
              })
            }
          },
        })
      }

      if (index === 1) {
        ctx.sched.later(() => echo.classList.add('show'), 120)
        ctx.sched.later(() => {
          thought.playTurn(ctx.sched, revealContent, { settleDelay: 860, afterPause: 160 })
        }, 520)
      } else {
        ctx.sched.later(() => {
          thought.playTurn(ctx.sched, revealContent, { settleDelay: 860, afterPause: 160 })
        }, 200)
      }
    },
    refreshTheme() {
      animateMonthlyVials(canvas, ch.monthDays, themeStore.get().capsuleStyle, true, (id) =>
        ctx.sched.trackRaf(id),
      )
    },
  }
}

/* ==========================================================================
   2. TOPICS (P03 · 年度核心话题 · 无气泡直出编排)
   ========================================================================== */
function createTopicsScene(
  ch: Extract<Chapter, { type: 'topics' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.topics
  const { sec, topSlot, content } = buildSceneShell(
    `s-ch-${index}`,
    'surface-obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const trace = createTraceLine(preset.traceLoading)
  topSlot.appendChild(trace.bar)

  const intro = document.createElement('p')
  intro.className = 'scene-intro voice-text'

  const list = document.createElement('div')
  list.className = 'topics-list scrollable-area'
  if (ch.items.length >= 4) list.classList.add('compact')

  const entries: HTMLElement[] = ch.items.map((item, i) => {
    const row = document.createElement('article')
    row.className = 'topic-entry'
    const num = document.createElement('span')
    num.className = 'topic-idx'
    num.textContent = String(i + 1).padStart(2, '0')

    const body = document.createElement('div')
    body.className = 'topic-body'
    const name = document.createElement('h3')
    name.className = 'topic-name'
    name.textContent = item.name
    const sum = document.createElement('p')
    sum.className = 'topic-summary'
    sum.textContent = item.summary

    body.append(name, sum)
    row.append(num, body)
    list.appendChild(row)
    return row
  })

  const noteEl = document.createElement('p')
  noteEl.className = 'scene-closing-note'

  content.append(intro, list, noteEl)

  return {
    id: sec.id,
    kind: 'topics',
    navName: preset.navName,
    tag: '坐标',
    dur: 9800,
    note: '全年 3–5 个核心话题以无气泡编辑清单直接浮现于暗室画布。',
    el: sec,
    play() {
      trace.reset(preset.traceLoading)
      intro.innerHTML = ''
      noteEl.innerHTML = ''
      entries.forEach((b) => b.classList.remove('show'))

      ctx.sched.later(() => {
        trace.settle(preset.traceDone)
        streamTokens(ctx.sched, intro, proseToTokens(preset.intro, 'fluid'), {
          delay: 40,
          baseSpeed: 34,
        })
        entries.forEach((entry, i) => {
          ctx.sched.later(() => entry.classList.add('show'), 460 + i * 165)
        })
        if (ch.note) {
          ctx.sched.later(() => {
            streamTokens(ctx.sched, noteEl, proseToTokens(ch.note!, 'fluid'), {
              delay: 80,
              baseSpeed: 34,
            })
          }, 640 + entries.length * 165)
        }
      }, 240)
    },
  }
}

/* ==========================================================================
   3. CLOCK (P04 · 24h 生物钟 & 深夜时刻)
   ========================================================================== */
function createClockScene(
  ch: Extract<Chapter, { type: 'clock' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.clock
  const peakHours = getPeakHours(ch.hours)

  const { sec, topSlot, content } = buildSceneShell(
    `s-ch-${index}`,
    'surface-night',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const trace = createTraceLine(preset.traceLoading)
  topSlot.appendChild(trace.bar)

  const lead = document.createElement('p')
  lead.className = 'scene-intro voice-text'

  const dialWrap = document.createElement('div')
  dialWrap.className = 'clock-dial-wrap'
  const canvas = document.createElement('canvas')
  dialWrap.appendChild(canvas)

  const nightBlock = document.createElement('div')
  nightBlock.className = 'clock-night-note'
  if (ch.night.days > 0 && ch.night.latest) {
    const line1 = document.createElement('div')
    line1.className = 'night-main'
    line1.textContent = preset.nightActive(ch.night.days)
    const line2 = document.createElement('div')
    line2.className = 'night-sub'
    line2.textContent = preset.nightLatest(ch.night.latest.date, ch.night.latest.time)
    nightBlock.append(line1, line2)
  } else {
    const line1 = document.createElement('div')
    line1.className = 'night-sub'
    line1.textContent = preset.nightQuiet
    nightBlock.appendChild(line1)
  }

  const busiestNote = document.createElement('div')
  busiestNote.className = 'busiest-note'
  if (ch.busiestDay) {
    const head = document.createElement('div')
    head.className = 'busiest-head'
    const title = document.createElement('span')
    title.textContent = preset.busiestHeading(ch.busiestDay.date)
    const count = document.createElement('span')
    count.className = 'busiest-count'
    count.textContent = preset.busiestTurns(ch.busiestDay.turns)
    head.append(title, count)

    const story = document.createElement('p')
    story.className = 'busiest-story'
    story.textContent = ch.busiestDay.story
    busiestNote.append(head, story)
  }

  content.append(lead, dialWrap, nightBlock)
  if (ch.busiestDay) content.appendChild(busiestNote)

  return {
    id: sec.id,
    kind: 'clock',
    navName: preset.navName,
    tag: '坐标',
    dur: 10000,
    note: '24 小时光学端面环、深夜陪伴时刻与特别热闹的那一天现场。',
    el: sec,
    play() {
      trace.reset(preset.traceLoading)
      lead.innerHTML = ''
      nightBlock.classList.remove('show')
      busiestNote.classList.remove('show')
      const cs = Math.max(148, Math.round(canvas.clientWidth || 256))
      setupHiDpiCanvas(canvas, cs, cs).clearRect(0, 0, cs, cs)

      ctx.sched.later(() => {
        trace.settle(preset.traceDone(peakHours))
        animateClockDial(
          canvas,
          ch.hours,
          ch.night.days,
          themeStore.get().capsuleStyle,
          ctx.sched.reduced,
          (id) => ctx.sched.trackRaf(id),
        )
        streamTokens(ctx.sched, lead, proseToTokens(preset.lead(peakHours), 'fluid'), {
          delay: 40,
          baseSpeed: 34,
        })
        ctx.sched.later(() => nightBlock.classList.add('show'), 560)
        if (ch.busiestDay) {
          ctx.sched.later(() => busiestNote.classList.add('show'), 860)
        }
      }, 240)
    },
    refreshTheme() {
      animateClockDial(canvas, ch.hours, ch.night.days, themeStore.get().capsuleStyle, true, (id) =>
        ctx.sched.trackRaf(id),
      )
    },
  }
}

/* ==========================================================================
   4. SEASONS (P05 · 注意力光谱 · 四季迁徙)
   ========================================================================== */
function createSeasonsScene(
  ch: Extract<Chapter, { type: 'seasons' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.seasons
  const { sec, topSlot, content } = buildSceneShell(
    `s-ch-${index}`,
    'surface-obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const trace = createTraceLine(preset.traceLoading)
  topSlot.appendChild(trace.bar)

  const lead = document.createElement('p')
  lead.className = 'scene-intro voice-text'

  const chartWrap = document.createElement('div')
  chartWrap.className = 'seasons-chart-wrap'
  const canvas = document.createElement('canvas')
  const chartH = 24 + ch.series.length * 44 + 22
  canvas.style.height = `${chartH}px`
  chartWrap.appendChild(canvas)

  const list = document.createElement('ol')
  list.className = 'seasons-milestones scrollable-area'
  const rows: HTMLElement[] = ch.milestones.map((m) => {
    const li = document.createElement('li')
    li.className = 'milestone-row'
    const lbl = document.createElement('span')
    lbl.className = 'milestone-label'
    lbl.textContent = m.label
    const txt = document.createElement('p')
    txt.className = 'milestone-text'
    txt.textContent = m.text
    li.append(lbl, txt)
    list.appendChild(li)
    return li
  })

  const noteEl = document.createElement('p')
  noteEl.className = 'scene-closing-note'

  content.append(lead, chartWrap, list, noteEl)

  return {
    id: sec.id,
    kind: 'seasons',
    navName: preset.navName,
    tag: '默契',
    dur: 10200,
    note: '多轨柔和光学光谱呈现 3–4 个主题的四季流动与交叠，配简短叙述。',
    el: sec,
    play() {
      trace.reset(preset.traceLoading)
      lead.innerHTML = ''
      noteEl.innerHTML = ''
      rows.forEach((r) => r.classList.remove('show'))
      const sw = Math.max(240, Math.round(canvas.clientWidth || 338))
      setupHiDpiCanvas(canvas, sw, chartH).clearRect(0, 0, sw, chartH)

      ctx.sched.later(() => {
        trace.settle(preset.traceDone)
        animateSeasonsSpectrum(
          canvas,
          ch.series,
          ctx.capsule.observed,
          themeStore.get().capsuleStyle,
          ctx.sched.reduced,
          (id) => ctx.sched.trackRaf(id),
        )
        streamTokens(ctx.sched, lead, proseToTokens(preset.lead, 'fluid'), {
          delay: 40,
          baseSpeed: 34,
        })
        rows.forEach((r, i) => ctx.sched.later(() => r.classList.add('show'), 480 + i * 170))
        if (ch.note) {
          ctx.sched.later(() => {
            streamTokens(ctx.sched, noteEl, proseToTokens(ch.note!, 'fluid'), {
              delay: 80,
              baseSpeed: 34,
            })
          }, 640 + rows.length * 170)
        }
      }, 240)
    },
    refreshTheme() {
      animateSeasonsSpectrum(
        canvas,
        ch.series,
        ctx.capsule.observed,
        themeStore.get().capsuleStyle,
        true,
        (id) => ctx.sched.trackRaf(id),
      )
    },
  }
}

/* ==========================================================================
   5. PHRASES (P06 · 你最常跟我说的话 · 用户气泡 → 下方胶囊旋一圈思考 → 无框直出)
   ========================================================================== */
function createPhrasesScene(
  ch: Extract<Chapter, { type: 'phrases' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.phrases
  const { sec, content } = buildSceneShell(
    `s-ch-${index}`,
    'surface-obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const intro = document.createElement('p')
  intro.className = 'scene-intro voice-text'

  const userStack = document.createElement('div')
  userStack.className = 'phrases-stack'
  const phraseBubbles: HTMLElement[] = ch.phrases.map((text) => {
    const b = document.createElement('div')
    b.className = 'user-bubble phrase-bubble'
    b.textContent = text
    userStack.appendChild(b)
    return b
  })

  const thought = createInlineThought(preset.traceDone, 'phrases-thought')

  const aiProse = document.createElement('div')
  aiProse.className = 'ai-direct-prose'
  const aiBody = document.createElement('div')
  aiBody.className = 'ai-direct-body voice-text'
  aiProse.appendChild(aiBody)

  content.append(intro, userStack, thought.el, aiProse)

  return {
    id: sec.id,
    kind: 'phrases',
    navName: preset.navName,
    tag: '默契',
    dur: 11000,
    note: '你的原话气泡依次落定 → 下方胶囊旋一圈浮现单行思考 → 从容无框流式回应。',
    el: sec,
    play() {
      intro.innerHTML = ''
      aiBody.innerHTML = ''
      thought.reset()
      aiProse.classList.remove('show')
      phraseBubbles.forEach((b) => b.classList.remove('show'))

      ctx.sched.later(() => {
        streamTokens(ctx.sched, intro, proseToTokens(preset.intro, 'fluid'), {
          delay: 30,
          baseSpeed: 36,
        })
        phraseBubbles.forEach((b, i) =>
          ctx.sched.later(() => b.classList.add('show'), 460 + i * 240),
        )
        const afterBubbles = 680 + phraseBubbles.length * 240
        ctx.sched.later(() => {
          thought.playTurn(ctx.sched, () => {
            aiProse.classList.add('show')
            streamTokens(ctx.sched, aiBody, proseToTokens(ch.note, 'fluid'), {
              delay: 40,
              baseSpeed: 38,
            })
          })
        }, afterBubbles)
      }, 180)
    },
  }
}

/* ==========================================================================
   6. DEEPEST (P07 · 拉扯最久的话题 · 编辑级无气泡直出)
   ========================================================================== */
function createDeepestScene(
  ch: Extract<Chapter, { type: 'deepest' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.deepest
  const { sec, topSlot, content } = buildSceneShell(
    `s-ch-${index}`,
    'surface-obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const trace = createTraceLine(preset.traceLoading)
  topSlot.appendChild(trace.bar)

  const header = document.createElement('header')
  header.className = 'deepest-header'
  const badge = document.createElement('div')
  badge.className = 'deepest-badge'
  badge.textContent = preset.badge(ch.rounds, ch.date)
  const topicTitle = document.createElement('h2')
  topicTitle.className = 'deepest-topic voice-text'
  topicTitle.textContent = ch.topic
  const orbitCanvas = document.createElement('canvas')
  orbitCanvas.className = 'deepest-orbit'
  header.append(badge, topicTitle, orbitCanvas)

  const scrollWrap = document.createElement('div')
  scrollWrap.className = 'story-scroll scrollable-area'
  const aiProse = document.createElement('div')
  aiProse.className = 'ai-direct-prose'
  const aiBody = document.createElement('div')
  aiBody.className = 'ai-direct-body voice-text'
  aiProse.appendChild(aiBody)
  scrollWrap.appendChild(aiProse)

  content.append(header, scrollWrap)

  return {
    id: sec.id,
    kind: 'deepest',
    navName: preset.navName,
    tag: '默契',
    dur: 11200,
    note: '点明来回推敲最久的话题与轮次，整段温情叙述直接流淌于暗室画布。',
    el: sec,
    play() {
      trace.reset(preset.traceLoading)
      header.classList.remove('show')
      aiProse.classList.remove('show')
      aiBody.innerHTML = ''
      renderAmbientCapsule(orbitCanvas, 'loop', themeStore.get().capsuleStyle)

      ctx.sched.later(() => {
        trace.settle(preset.traceDone(ch.rounds))
        header.classList.add('show')
        ctx.sched.later(() => {
          aiProse.classList.add('show')
          streamParagraphs(ctx.sched, aiBody, ch.paragraphs, {
            delay: 60,
            baseSpeed: 34,
            paraPause: 300,
            scrollEl: scrollWrap,
          })
        }, 360)
      }, 240)
    },
    refreshTheme() {
      renderAmbientCapsule(orbitCanvas, 'loop', themeStore.get().capsuleStyle)
    },
  }
}

/* ==========================================================================
   7–11. SECTION 3 NARRATIVE DIALOGUE CHAPTERS
   change / trait / pushback / wish (warm charcoal, no prompt!) / unfinished
   Beat 1: User prompt bubble lands -> Beat 2: Capsule spins 360° + single-line
   thought directly below bubble -> Beat 3: Unhurried borderless AI prose!
   ========================================================================== */
type NarrativeChapter = Extract<
  Chapter,
  { type: 'change' | 'trait' | 'pushback' | 'wish' | 'unfinished' }
>

const AMBIENT_MAP: Record<
  Exclude<NarrativeChapter['type'], 'wish'>,
  'parted' | 'focus' | 'tilt' | 'ajar'
> = {
  change: 'parted',
  trait: 'focus',
  pushback: 'tilt',
  unfinished: 'ajar',
}

function createNarrativeChapterScene(
  ch: NarrativeChapter,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS[ch.type]
  const isWish = ch.type === 'wish'
  const { sec, content } = buildSceneShell(
    `s-ch-${index}`,
    isWish ? 'surface-warm' : 'surface-obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )
  sec.classList.add(`scene-${ch.type}`)

  const dialogueStage = document.createElement('div')
  dialogueStage.className = 'dialogue-stage scrollable-area'
  if (isWish) dialogueStage.classList.add('wish-stage')

  let promptEl: HTMLElement | null = null
  if (preset.prompt) {
    const row = document.createElement('div')
    row.className = 'dialogue-user-row'
    promptEl = document.createElement('div')
    promptEl.className = 'user-bubble'
    promptEl.textContent = preset.prompt
    row.appendChild(promptEl)
    dialogueStage.appendChild(row)
  }

  const thought = createInlineThought(preset.traceDone, isWish ? 'wish-thought' : '')
  dialogueStage.appendChild(thought.el)

  const aiProse = document.createElement('div')
  aiProse.className = isWish ? 'wish-direct-prose' : 'ai-direct-prose'

  if (isWish) {
    const rule = document.createElement('div')
    rule.className = 'wish-accent-rule'
    aiProse.appendChild(rule)
  }

  const aiBody = document.createElement('div')
  aiBody.className = isWish ? 'wish-direct-body voice-text' : 'ai-direct-body voice-text'
  aiProse.appendChild(aiBody)
  dialogueStage.appendChild(aiProse)

  // Quiet ambient capsule posture or warm end-cap rings in negative space
  const ambientWrap = document.createElement('div')
  ambientWrap.className = isWish ? 's6-ghost-cap' : 'ambient-cap-wrap'
  const ambientCanvas = document.createElement('canvas')
  ambientWrap.appendChild(ambientCanvas)

  content.append(dialogueStage, ambientWrap)

  const drawAccent = () => {
    if (isWish) {
      renderEndCapRings(ambientCanvas)
    } else {
      renderAmbientCapsule(ambientCanvas, AMBIENT_MAP[ch.type], themeStore.get().capsuleStyle)
    }
  }

  return {
    id: sec.id,
    kind: ch.type,
    navName: preset.navName,
    tag: isWish ? '暖炭留白' : '弧光',
    dur: 12200,
    note: isWish
      ? '暖炭静场中胶囊轻旋一圈并落定单行念头，随后无框暖米白祝福从容浮现。'
      : `用户提问气泡先落定 → 气泡下方胶囊旋一圈浮现单行思考 → 从容无框直出「${escapeHtml(preset.navName)}」。`,
    el: sec,
    play() {
      thought.reset()
      aiProse.classList.remove('show')
      ambientWrap.classList.remove('show')
      aiBody.innerHTML = ''
      promptEl?.classList.remove('show')
      drawAccent()

      if (promptEl) {
        // Beat 1: User prompt lands calmly so reader absorbs the question first
        ctx.sched.later(() => promptEl!.classList.add('show'), 140)
        // Beat 2: Directly below user bubble, capsule spins one full 360° turn + single-line thought
        ctx.sched.later(() => {
          thought.playTurn(
            ctx.sched,
            () => {
              // Beat 3: Unhurried direct-canvas AI prose streams smoothly
              aiProse.classList.add('show')
              ambientWrap.classList.add('show')
              streamParagraphs(ctx.sched, aiBody, ch.paragraphs, {
                delay: 40,
                baseSpeed: 38,
                paraPause: 340,
                scrollEl: dialogueStage,
              })
            },
            { settleDelay: 880, afterPause: 220 },
          )
        }, 820)
      } else {
        // P11 wish: gentle beat -> capsule single turn -> unhurried warm cream prose
        ctx.sched.later(() => {
          thought.playTurn(
            ctx.sched,
            () => {
              aiProse.classList.add('show')
              ambientWrap.classList.add('show')
              streamParagraphs(ctx.sched, aiBody, ch.paragraphs, {
                delay: 60,
                baseSpeed: 42,
                paraPause: 380,
                scrollEl: dialogueStage,
              })
            },
            { settleDelay: 900, afterPause: 240 },
          )
        }, 280)
      }
    },
    refreshTheme() {
      drawAccent()
    },
  }
}

export function createChapterScene(
  ch: Chapter,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  switch (ch.type) {
    case 'rhythm':
      return createRhythmScene(ch, index, total, ctx)
    case 'topics':
      return createTopicsScene(ch, index, total, ctx)
    case 'clock':
      return createClockScene(ch, index, total, ctx)
    case 'seasons':
      return createSeasonsScene(ch, index, total, ctx)
    case 'phrases':
      return createPhrasesScene(ch, index, total, ctx)
    case 'deepest':
      return createDeepestScene(ch, index, total, ctx)
    case 'change':
    case 'trait':
    case 'pushback':
    case 'wish':
    case 'unfinished':
      return createNarrativeChapterScene(ch, index, total, ctx)
  }
}
