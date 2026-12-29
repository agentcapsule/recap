import {
  AUTHOR_NAME,
  CHAPTER_PRESETS,
  OPENING_PRESET,
  formatShortRange,
} from '../config/presets'
import { escapeHtml, locateEmphasis, proseToTokens, readingTokens } from '../config/story'
import { themeStore } from '../config/theme'
import { streamParagraphs, streamTokens } from '../engine/chat-engine'
import type { Scheduler } from '../engine/scheduler'
import type { AtmosphereMode } from '../engine/transitions'
import { getPeakHours, getPeakMonths, type Chapter } from '../model'
import {
  createClockDial,
  animateMonthlyVials,
  animateSeasonsSpectrum,
  renderAmbientCapsule,
  renderEndCapRings,
} from '../visuals/capsule-charts'
import { setupHiDpiCanvas } from '../visuals/capsule-hero'
import type { SceneContext, SceneController } from './types'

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
  atmo: AtmosphereMode,
  index: number,
  total: number,
  year: number,
  onOpenDir: () => void,
): {
  sec: HTMLElement
  content: HTMLElement
  foot: HTMLElement
} {
  const sec = document.createElement('section')
  sec.className = `scene surface-${atmo}`
  sec.dataset.atmo = atmo
  sec.id = id

  const pageLabel = formatPageIndex(index, total)
  const top = document.createElement('div')
  top.className = 'chrome-top'
  top.innerHTML = `
    <button class="chrome-idx-btn" type="button" aria-label="第 ${pageLabel} 页，点击切换章节" title="章节跳转">${pageLabel}</button>
  `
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
  return { sec, content, foot }
}

/**
 * Unified Single-Line Inline Thought Trace (Used consistently across P02–P14)
 * Reveals softly -> rotates miniature capsule exactly one full 360° optical turn
 * while sweeping silver shimmer across the line -> settles calmly -> invokes onSettled().
 */
export function createInlineThought(text: string, extraClass = ''): {
  el: HTMLElement
  reset: () => void
  playTurn: (
    sched: Scheduler,
    onSettled: () => void,
    opts?: { settleDelay?: number; afterPause?: number },
  ) => void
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
      const { settleDelay = 860, afterPause = 220 } = opts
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
   Echo Pill (--t-body) -> Thought Turn -> Lead -> Stats -> 12 Vials -> Continuation Voice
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
    'obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const echoRow = document.createElement('div')
  echoRow.className = 'prompt-echo-row'
  const echo = document.createElement('div')
  echo.className = 'user-bubble'
  echo.textContent = OPENING_PRESET.userPrompt
  if (index === 1) {
    echoRow.appendChild(echo)
    content.appendChild(echoRow)
  }

  const thought = createInlineThought(preset.traceDone(peaks), 'scene-thought')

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

  const reply = document.createElement('p')
  reply.className = 'scene-closing-note voice-text'

  content.append(thought.el, lead, statsRow, chartBox)
  if (ch.note) content.appendChild(reply)

  return {
    id: sec.id,
    kind: 'rhythm',
    navName: preset.navName,
    tag: '坐标',
    dur: 12200,
    note: '回声气泡 → 胶囊旋一圈思考 → 主句 → 统计刻度 → 12 根光学玻璃柱 → 紧跟图表的延续口吻短评。',
    el: sec,
    play() {
      thought.reset()
      echo.classList.remove('show')
      lead.innerHTML = ''
      reply.innerHTML = ''
      reply.classList.remove('show')
      statsRow.classList.remove('show')
      chartBox.classList.remove('show')
      const cw = Math.max(240, Math.round(canvas.clientWidth || 354))
      const chH = Math.max(136, Math.round(canvas.clientHeight || 208))
      setupHiDpiCanvas(canvas, cw, chH).clearRect(0, 0, cw, chH)

      const startSequence = () => {
        // Step 3: Lead sentence streams calmly
        streamTokens(ctx.sched, lead, preset.leadTokens(ch.activeDays), {
          delay: 20,
          baseSpeed: 54,
          onDone: () => {
            // Step 4: Brief pause -> stats strip lands
            ctx.sched.later(() => {
              statsRow.classList.add('show')
              // Step 5: Brief pause -> 12 monthly vials grow sequentially
              ctx.sched.later(() => {
                chartBox.classList.add('show')
                animateMonthlyVials(
                  canvas,
                  ch.monthDays,
                  themeStore.get().capsuleStyle,
                  ctx.sched.reduced,
                  (id) => ctx.sched.trackRaf(id),
                )
                // Step 6: After vials settle -> continuation note directly beneath chart
                if (ch.note) {
                  ctx.sched.later(() => {
                    reply.classList.add('show')
                    streamTokens(ctx.sched, reply, proseToTokens(ch.note!, 'fluid'), {
                      delay: 40,
                      baseSpeed: 38,
                    })
                  }, 1180)
                }
              }, 300)
            }, 280)
          },
        })
      }

      if (index === 1) {
        // Step 1: Same-size user prompt echo lands first
        ctx.sched.later(() => echo.classList.add('show'), 120)
        // Step 2: Inline single-turn capsule thought below echo
        ctx.sched.later(() => {
          thought.playTurn(ctx.sched, startSequence, { settleDelay: 860, afterPause: 220 })
        }, 680)
      } else {
        ctx.sched.later(() => {
          thought.playTurn(ctx.sched, startSequence, { settleDelay: 860, afterPause: 220 })
        }, 160)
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
   2. TOPICS (P03 · 年度核心话题)
   Thought Turn -> Intro -> Sequential Topics 01..N -> Continuation Voice
   ========================================================================== */
function createTopicsScene(
  ch: Extract<Chapter, { type: 'topics' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.topics
  const { sec, content } = buildSceneShell(
    `s-ch-${index}`,
    'obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const thought = createInlineThought(preset.traceDone, 'scene-thought')

  const intro = document.createElement('p')
  intro.className = 'scene-intro voice-text'

  const list = document.createElement('div')
  list.className = 'topics-list'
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
  noteEl.className = 'scene-closing-note voice-text'

  content.append(thought.el, intro, list)
  if (ch.note) content.appendChild(noteEl)

  return {
    id: sec.id,
    kind: 'topics',
    navName: preset.navName,
    tag: '坐标',
    dur: 12000,
    note: '胶囊旋一圈思考 → 导语 → 话题逐条舒缓浮现 → 紧跟列表下方的延续口吻总结。',
    el: sec,
    play() {
      thought.reset()
      intro.innerHTML = ''
      noteEl.innerHTML = ''
      noteEl.classList.remove('show')
      entries.forEach((b) => b.classList.remove('show'))

      ctx.sched.later(() => {
        thought.playTurn(ctx.sched, () => {
          streamTokens(ctx.sched, intro, proseToTokens(preset.intro, 'fluid'), {
            delay: 20,
            baseSpeed: 38,
            onDone: () => {
              ctx.sched.later(() => {
                entries.forEach((entry, i) => {
                  ctx.sched.later(() => entry.classList.add('show'), i * 280)
                })
                if (ch.note) {
                  const afterList = Math.max(0, entries.length - 1) * 280 + 440
                  ctx.sched.later(() => {
                    noteEl.classList.add('show')
                    streamTokens(ctx.sched, noteEl, proseToTokens(ch.note!, 'fluid'), {
                      delay: 40,
                      baseSpeed: 38,
                    })
                  }, afterList)
                }
              }, 320)
            },
          })
        })
      }, 140)
    },
  }
}

/* ==========================================================================
   3. CLOCK (P04 · 24h 生物钟 & 深夜时刻)
   Thought Turn -> Lead -> Radial Clock Sweep -> Night Note -> Busiest Day
   ========================================================================== */
function createClockScene(
  ch: Extract<Chapter, { type: 'clock' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.clock
  const peakHours = getPeakHours(ch.hours)

  const { sec, content } = buildSceneShell(
    `s-ch-${index}`,
    'night',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const thought = createInlineThought(preset.traceDone(), 'scene-thought')

  const lead = document.createElement('p')
  lead.className = 'scene-intro voice-text'

  const dialWrap = document.createElement('div')
  dialWrap.className = 'clock-dial-wrap'
  const canvas = document.createElement('canvas')
  dialWrap.appendChild(canvas)
  const playDial = createClockDial(canvas, ch.hours, ch.night.days, id => ctx.sched.trackRaf(id))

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

  content.append(thought.el, lead, dialWrap, nightBlock)
  if (ch.busiestDay) content.appendChild(busiestNote)

  return {
    id: sec.id,
    kind: 'clock',
    navName: preset.navName,
    tag: '坐标',
    dur: 11800,
    note: '胶囊旋一圈思考 → 导语 → 24 小时表盘缓缓扫亮 → 深夜说明 → 紧随其后的最热闹一天。',
    el: sec,
    play() {
      thought.reset()
      lead.innerHTML = ''
      dialWrap.classList.remove('show')
      nightBlock.classList.remove('show')
      busiestNote.classList.remove('show')
      const cs = Math.max(148, Math.round(canvas.clientWidth || 244))
      setupHiDpiCanvas(canvas, cs, cs).clearRect(0, 0, cs, cs)

      ctx.sched.later(() => {
        thought.playTurn(ctx.sched, () => {
          streamTokens(ctx.sched, lead, proseToTokens(preset.lead(peakHours), 'fluid'), {
            delay: 20,
            baseSpeed: 38,
            onDone: () => {
              ctx.sched.later(() => {
                dialWrap.classList.add('show')
                playDial(themeStore.get().capsuleStyle, ctx.sched.reduced)
                ctx.sched.later(() => {
                  nightBlock.classList.add('show')
                  if (ch.busiestDay) {
                    ctx.sched.later(() => busiestNote.classList.add('show'), 420)
                  }
                }, 1020)
              }, 280)
            },
          })
        })
      }, 140)
    },
    refreshTheme() {
      playDial(themeStore.get().capsuleStyle, true)
    },
  }
}

/* ==========================================================================
   4. SEASONS (P05 · 注意力光谱 · 四季迁徙)
   Thought Turn -> Lead -> Spectral Ribbons -> Sequential Milestones -> Continuation Voice
   ========================================================================== */
function createSeasonsScene(
  ch: Extract<Chapter, { type: 'seasons' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.seasons
  const { sec, content } = buildSceneShell(
    `s-ch-${index}`,
    'obs',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const thought = createInlineThought(preset.traceDone, 'scene-thought')

  const lead = document.createElement('p')
  lead.className = 'scene-intro voice-text'

  const chartWrap = document.createElement('div')
  chartWrap.className = 'seasons-chart-wrap'
  const canvas = document.createElement('canvas')
  const chartH = 24 + ch.series.length * 44 + 22
  canvas.style.height = `${chartH}px`
  chartWrap.appendChild(canvas)

  const list = document.createElement('ol')
  list.className = 'seasons-milestones'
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
  noteEl.className = 'scene-closing-note voice-text'

  content.append(thought.el, lead, chartWrap, list)
  if (ch.note) content.appendChild(noteEl)

  return {
    id: sec.id,
    kind: 'seasons',
    navName: preset.navName,
    tag: '默契',
    dur: 12400,
    note: '胶囊旋一圈思考 → 导语 → 四季光谱逐轨滑出 → 节点依次点亮 → 紧随其后的延续口吻收尾。',
    el: sec,
    play() {
      thought.reset()
      lead.innerHTML = ''
      noteEl.innerHTML = ''
      noteEl.classList.remove('show')
      chartWrap.classList.remove('show')
      rows.forEach((r) => r.classList.remove('show'))
      const sw = Math.max(240, Math.round(canvas.clientWidth || 338))
      setupHiDpiCanvas(canvas, sw, chartH).clearRect(0, 0, sw, chartH)

      ctx.sched.later(() => {
        thought.playTurn(ctx.sched, () => {
          streamTokens(ctx.sched, lead, proseToTokens(preset.lead, 'fluid'), {
            delay: 20,
            baseSpeed: 38,
            onDone: () => {
              ctx.sched.later(() => {
                chartWrap.classList.add('show')
                animateSeasonsSpectrum(
                  canvas,
                  ch.series,
                  ctx.capsule.observed,
                  themeStore.get().capsuleStyle,
                  ctx.sched.reduced,
                  (id) => ctx.sched.trackRaf(id),
                )
                ctx.sched.later(() => {
                  rows.forEach((r, i) => ctx.sched.later(() => r.classList.add('show'), i * 260))
                  if (ch.note) {
                    const afterRows = Math.max(0, rows.length - 1) * 260 + 420
                    ctx.sched.later(() => {
                      noteEl.classList.add('show')
                      streamTokens(ctx.sched, noteEl, proseToTokens(ch.note!, 'fluid'), {
                        delay: 40,
                        baseSpeed: 38,
                      })
                    }, afterRows)
                  }
                }, 980)
              }, 280)
            },
          })
        })
      }, 140)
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
   5. PHRASES (P06 · 你最常跟我说的话)
   Unified --t-body Intro -> Same-Size User Pills -> Thought Turn -> AI Voice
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
    'intimate',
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
    dur: 11800,
    note: '导语说完 → 同字号原话气泡依次落定 → 下方胶囊旋一圈思考 → 从容无框流式回应。',
    el: sec,
    play() {
      intro.innerHTML = ''
      aiBody.innerHTML = ''
      thought.reset()
      aiProse.classList.remove('show')
      phraseBubbles.forEach((b) => b.classList.remove('show'))

      ctx.sched.later(() => {
        streamTokens(ctx.sched, intro, proseToTokens(preset.intro, 'fluid'), {
          delay: 20,
          baseSpeed: 38,
          onDone: () => {
            ctx.sched.later(() => {
              phraseBubbles.forEach((b, i) =>
                ctx.sched.later(() => b.classList.add('show'), i * 260),
              )
              const afterBubbles = Math.max(0, phraseBubbles.length - 1) * 260 + 460
              ctx.sched.later(() => {
                thought.playTurn(ctx.sched, () => {
                  aiProse.classList.add('show')
                  const excerpt = locateEmphasis([ch.note], ch.emphasis).get(0)
                  streamTokens(ctx.sched, aiBody, readingTokens(ch.note, excerpt), {
                    delay: 40,
                    baseSpeed: 38,
                  })
                })
              }, afterBubbles)
            }, 300)
          },
        })
      }, 140)
    },
  }
}

/* ==========================================================================
   6. DEEPEST (P07 · 拉扯最久的话题)
   Thought Turn -> Topic Title Anchor (+ Reading Pause) -> Unhurried AI Prose
   ========================================================================== */
function createDeepestScene(
  ch: Extract<Chapter, { type: 'deepest' }>,
  index: number,
  total: number,
  ctx: SceneContext,
): SceneController {
  const preset = CHAPTER_PRESETS.deepest
  const { sec, content } = buildSceneShell(
    `s-ch-${index}`,
    'intimate',
    index,
    total,
    ctx.capsule.year,
    ctx.onOpenDirectory,
  )

  const thought = createInlineThought(preset.traceDone(), 'scene-thought')

  const header = document.createElement('header')
  header.className = 'deepest-header'
  const badge = document.createElement('div')
  badge.className = 'deepest-badge'
  const count = document.createElement('strong')
  count.className = 'deepest-count'
  count.textContent = String(ch.rounds)
  badge.append(preset.badgePrefix(ch.date), count, preset.badgeSuffix)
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

  content.append(thought.el, header, scrollWrap)

  return {
    id: sec.id,
    kind: 'deepest',
    navName: preset.navName,
    tag: '默契',
    dur: 12200,
    note: '胶囊旋一圈思考 → 推敲最久的话题标题落定并停顿 → 无框叙述从容流淌。',
    el: sec,
    play() {
      thought.reset()
      header.classList.remove('show')
      aiProse.classList.remove('show')
      aiBody.innerHTML = ''
      renderAmbientCapsule(orbitCanvas, 'loop', themeStore.get().capsuleStyle)

      ctx.sched.later(() => {
        thought.playTurn(ctx.sched, () => {
          header.classList.add('show')
          ctx.sched.later(() => {
            aiProse.classList.add('show')
            streamParagraphs(ctx.sched, aiBody, ch.paragraphs, {
              emphasis: ch.emphasis,
              delay: 40,
              baseSpeed: 38,
              paraPause: 340,
              scrollEl: scrollWrap,
            })
          }, 520)
        })
      }, 140)
    },
    refreshTheme() {
      renderAmbientCapsule(orbitCanvas, 'loop', themeStore.get().capsuleStyle)
    },
  }
}

/* ==========================================================================
   7–11. SECTION 3 NARRATIVE DIALOGUE CHAPTERS
   change / portrait / pushback, plus legacy v2 prose
   ========================================================================== */
type NarrativeChapter = Extract<
  Chapter,
  { type: 'change' | 'portrait' | 'moments' | 'trait' | 'pushback' | 'wish' | 'unfinished' }
>

const AMBIENT_MAP: Record<
  Exclude<NarrativeChapter['type'], 'wish'>,
  'parted' | 'focus' | 'tilt' | 'ajar'
> = {
  change: 'parted',
  portrait: 'focus',
  moments: 'focus',
  trait: 'focus',
  pushback: 'tilt',
  unfinished: 'ajar',
}

const NARRATIVE_ATMO: Record<NarrativeChapter['type'], AtmosphereMode> = {
  change: 'intimate',
  portrait: 'intimate',
  moments: 'intimate',
  trait: 'intimate',
  pushback: 'ember',
  wish: 'warm',
  unfinished: 'dawn',
}

function showPortrait(
  ch: Extract<Chapter, { type: 'portrait' }>,
  container: HTMLElement,
  sched: Scheduler,
) {
  if (ch.summary) {
    const summary = document.createElement('p')
    summary.className = 'portrait-summary'
    summary.textContent = ch.summary
    container.appendChild(summary)
  }
  const tags = document.createElement('div')
  tags.className = 'portrait-tags'
  const evidence = document.createElement('p')
  evidence.className = 'portrait-evidence'
  evidence.id = 'portrait-evidence'
  evidence.setAttribute('aria-live', 'polite')
  evidence.hidden = true
  let active: HTMLButtonElement | null = null
  function addTag(label: string, text: string, guess = false) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = guess ? 'portrait-tag guess' : 'portrait-tag'
    button.textContent = label
    button.setAttribute('aria-controls', evidence.id)
    button.setAttribute('aria-expanded', 'false')
    button.onclick = () => {
      active?.setAttribute('aria-expanded', 'false')
      active = active === button ? null : button
      active?.setAttribute('aria-expanded', 'true')
      evidence.textContent = active ? text : ''
      evidence.hidden = !active
    }
    tags.appendChild(button)
  }
  for (const tag of ch.tags) addTag(tag.label, tag.evidence)
  if (ch.mbti) addTag('猜测 · ' + ch.mbti.guess, ch.mbti.evidence, true)
  const title = document.createElement('h2')
  title.className = 'portrait-title'
  title.textContent = ch.title
  container.append(tags, evidence, title)
  sched.later(() => title.classList.add('show'), 640)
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
    NARRATIVE_ATMO[ch.type],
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

  const ambientWrap = document.createElement('div')
  ambientWrap.className = isWish ? 's6-ghost-cap' : 'ambient-cap-wrap'
  const ambientCanvas = document.createElement('canvas')
  ambientWrap.appendChild(ambientCanvas)

  content.append(dialogueStage, ambientWrap)

  const drawAccent = () => {
    if (isWish) {
      renderEndCapRings(ambientCanvas, themeStore.get().capsuleStyle)
    } else {
      renderAmbientCapsule(ambientCanvas, AMBIENT_MAP[ch.type], themeStore.get().capsuleStyle)
    }
  }

  function showReply() {
    aiProse.classList.add('show')
    ambientWrap.classList.add('show')
    if (ch.type === 'portrait') {
      showPortrait(ch, aiBody, ctx.sched)
      return
    }
    if (ch.type === 'moments') {
      const { items } = ch
      function reveal(i: number) {
        const { phrase, text } = items[i]
        const line = document.createElement('p')
        line.className = 'memory-moment'
        const highlight = document.createElement('mark')
        highlight.textContent = phrase
        const description = document.createElement('span')
        line.append(highlight, description)
        aiBody.appendChild(line)
        streamTokens(ctx.sched, description, proseToTokens(text), {
          delay: 120,
          scrollEl: dialogueStage,
          onDone: () => {
            if (i + 1 < items.length) reveal(i + 1)
          },
        })
      }
      reveal(0)
      return
    }
    streamParagraphs(ctx.sched, aiBody, ch.paragraphs, {
      emphasis: 'emphasis' in ch ? ch.emphasis : undefined,
      delay: isWish ? 60 : 40,
      baseSpeed: isWish ? 42 : 38,
      paraPause: isWish ? 380 : 340,
      scrollEl: dialogueStage,
    })
  }

  return {
    id: sec.id,
    kind: ch.type,
    navName: preset.navName,
    tag: isWish ? '暖炭留白' : '弧光',
    dur: 12200,
    note: isWish
      ? '暖炭静场中胶囊轻旋一圈并落定单行念头，随后无框暖米白祝福从容浮现。'
      : `同字号用户提问气泡先落定 → 气泡下方胶囊旋一圈浮现单行思考 → 从容无框直出「${escapeHtml(preset.navName)}」。`,
    el: sec,
    play() {
      thought.reset()
      aiProse.classList.remove('show')
      ambientWrap.classList.remove('show')
      aiBody.innerHTML = ''
      promptEl?.classList.remove('show')
      drawAccent()

      if (promptEl) ctx.sched.later(() => promptEl!.classList.add('show'), 140)
      ctx.sched.later(() => {
        thought.playTurn(ctx.sched, showReply, {
          settleDelay: isWish ? 900 : 880,
          afterPause: isWish ? 240 : 220,
        })
      }, isWish ? 280 : 820)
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
    case 'portrait':
    case 'moments':
    case 'trait':
    case 'pushback':
    case 'wish':
    case 'unfinished':
      return createNarrativeChapterScene(ch, index, total, ctx)
  }
}
