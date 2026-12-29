import {
  AUTHOR_NAME,
  LETTER_PRESET,
  formatCnMonthDay,
  formatMonthList,
  formatSingleHourNatural,
} from '../config/presets'
import {
  decode,
  encode,
  getLetterSalutation,
  getPeakHours,
  getPeakMonths,
  getRecipientName,
  model,
  parseJson,
  type Capsule,
  type Chapter,
} from '../model'
import type {
  ExtraNarrativeChapter,
  RecapClock,
  RecapDeepDive,
  RecapLetter,
  RecapOpening,
  RecapPhrases,
  RecapPortrait,
  RecapReportV3,
  RecapRhythm,
  RecapSeal,
  RecapShift,
  RecapTracks,
} from './recap-v3-types'

export type SceneId = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10'
export const ALL_SCENE_IDS: SceneId[] = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']

const CN_MONTHS = ['', '一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']

function findChapter<T extends Chapter['type']>(
  capsule: Capsule,
  type: T,
): Extract<Chapter, { type: T }> | undefined {
  return capsule.chapters.find((c): c is Extract<Chapter, { type: T }> => c.type === type)
}

function formatDotDate(iso: string): string {
  return iso.replaceAll('-', '.')
}

function formatRangeLabel(first: string, last: string): string {
  const f = formatDotDate(first)
  const l = last.slice(0, 4) === first.slice(0, 4) ? last.slice(5).replace('-', '.') : formatDotDate(last)
  return `${f} — ${l}`
}

/** Split a Chinese sentence cleanly into 2 balanced visual lines without orphan punctuation. */
export function splitTwoLines(text: string, maxFirst = 14): [string, string] {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (!clean) return ['', '']
  const puncts = ['，', '、', '；', '：', '。', '？', '！', '——', ' ']
  const mid = Math.ceil(clean.length / 2)
  let best = -1
  let bestDist = Infinity
  for (let i = 3; i < clean.length - 2; i++) {
    if (puncts.includes(clean[i])) {
      const dist = Math.abs(i + 1 - mid)
      if (dist < bestDist) {
        bestDist = dist
        best = i + 1
      }
    }
  }
  if (best > 0) {
    return [clean.slice(0, best).trim(), clean.slice(best).trim()]
  }
  if (clean.length <= maxFirst) return [clean, '']
  const cut = Math.min(maxFirst, Math.ceil(clean.length / 2))
  return [clean.slice(0, cut), clean.slice(cut)]
}

/** Split prose into 2–4 readable short lines for scramble/card display. */
export function splitProseLines(text: string, maxPerLine = 18, maxLines = 4): string[] {
  const clean = text.trim()
  if (!clean) return []
  const clauses = (clean.match(/[^，。？！；：\n]+[，。？！；：”’]?/g) ?? [clean])
    .map((s) => s.trim())
    .filter(Boolean)

  const lines: string[] = []
  for (const clause of clauses) {
    if (lines.length === 0) {
      lines.push(clause)
    } else if (lines[lines.length - 1].length + clause.length <= maxPerLine) {
      lines[lines.length - 1] += clause
    } else if (lines.length < maxLines) {
      lines.push(clause)
    } else {
      lines[lines.length - 1] += clause
    }
  }
  return lines
}

function makeSlug(recipient: string, year: number): string {
  const ascii = recipient
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return ascii || `capsule-${year}`
}

function deriveFragments(capsule: Capsule): string[] {
  const tokens: string[] = []
  const push = (s?: string | null) => {
    const v = s?.trim()
    if (v && !tokens.includes(v)) tokens.push(v)
  }

  if (capsule.observed) push(capsule.observed.first.slice(5).replace('-', '.'))

  const seasons = findChapter(capsule, 'seasons')
  if (seasons) {
    for (const s of seasons.series) push(s.name.slice(0, 6))
  }
  const topics = findChapter(capsule, 'topics')
  if (topics) {
    for (const it of topics.items) push(it.name.slice(0, 6))
  }
  const clock = findChapter(capsule, 'clock')
  if (clock?.night.latest) push(clock.night.latest.time)
  if (clock?.busiestDay) push(clock.busiestDay.date.slice(5).replace('-', '.'))

  const portrait = findChapter(capsule, 'portrait')
  if (portrait) {
    for (const t of portrait.tags) push(t.label)
  }
  const deepest = findChapter(capsule, 'deepest')
  if (deepest) push(deepest.topic.slice(0, 6))

  if (capsule.observed) push(capsule.observed.last.slice(5).replace('-', '.'))

  const fallbacks = [String(capsule.year), '对话', '夜晚', '片段', '回声', '胶囊']
  for (const fb of fallbacks) {
    if (tokens.length >= 8) break
    push(fb)
  }
  return tokens.slice(0, 10)
}

function buildOpening(capsule: Capsule, fragments: string[], firstIso: string): RecapOpening {
  const rhythm = findChapter(capsule, 'rhythm')
  const seasons = findChapter(capsule, 'seasons')
  const phrases = findChapter(capsule, 'phrases')
  const portrait = findChapter(capsule, 'portrait')

  const quoteSource =
    phrases?.phrases[0] ??
    seasons?.milestones[0]?.text ??
    capsule.posters?.[0] ??
    `${capsule.year} 年的对话，都收进这里了。`

  const quoteLines = splitTwoLines(
    quoteSource.startsWith('「') ? quoteSource : `「${quoteSource}」`,
    16,
  )
  const echoSource =
    portrait?.summary ??
    rhythm?.note ??
    `这一年里的每一次停顿与发问，都安静地留在了 ${capsule.year}。`

  return {
    sealedTitle: `${capsule.year} 年度胶囊`,
    openedTitle: '今年的第一声',
    gatherNote:
      rhythm != null
        ? [`散落在这 ${rhythm.activeDays} 天里的对话，`, '我都替你收进这里了。']
        : ['这一年散落在屏幕里的字，', '我都替你收进这里了。'],
    fragments,
    firstDate: formatDotDate(firstIso),
    firstMeta: '今年的第一声',
    quoteLines,
    highlight: phrases?.emphasis?.[0] ?? portrait?.tags[0]?.label,
    echoLines: splitTwoLines(echoSource, 16),
  }
}

function buildRhythm(capsule: Capsule): RecapRhythm {
  const ch = findChapter(capsule, 'rhythm')
  if (!ch) {
    return {
      activeDays: 0,
      sessions: 0,
      streak: 0,
      monthDays: Array(12).fill(0),
      unobservedMonths: Array(12).fill(true),
      noteLines: ['这一年断断续续地聊过不少次，', '每一次落字都算数。'],
    }
  }

  const monthDays = ch.monthDays.map((d) => d ?? 0)
  const unobservedMonths = ch.monthDays.map((d) => d === null)
  const peakMonths = getPeakMonths(ch.monthDays)
  const fallbackNote = peakMonths.length
    ? `${formatMonthList(peakMonths)}聊得最勤，全年共 ${ch.sessions} 段对话。`
    : `这一年里，有 ${ch.activeDays} 天我们说过话。`
  const noteLines = splitProseLines(ch.note ?? fallbackNote, 18, 4)

  return {
    activeDays: ch.activeDays,
    sessions: ch.sessions,
    streak: ch.streak?.days ?? 0,
    monthDays,
    unobservedMonths,
    noteLines,
    waveAfterLine: noteLines[0],
  }
}

function buildClock(capsule: Capsule): RecapClock {
  const ch = findChapter(capsule, 'clock')
  if (!ch) {
    return {
      titleLines: ['熟悉的时刻，', '总会遇见你'],
      hours: Array(24).fill(0),
      night: { days: 0, latest: null },
      busiestDay: null,
      bands: {
        peak: { lines: ['这一年的对话，散落在不同的时刻。'] },
        morning: { lines: ['清晨与上午的零碎念头。'] },
        afternoon: { lines: ['午后慢慢成形的想法。'] },
        evening: { lines: ['天黑以后静下来的片刻。'] },
      },
    }
  }

  const peakHours = getPeakHours(ch.hours)
  const primaryPeak = peakHours[0] ?? 22
  const peakPhrase = formatSingleHourNatural(primaryPeak).replace(/前后$/, '')
  const morningSum = ch.hours.slice(5, 12).reduce((a, b) => a + b, 0)
  const afternoonSum = ch.hours.slice(12, 18).reduce((a, b) => a + b, 0)
  const eveningSum = ch.hours.slice(18, 24).reduce((a, b) => a + b, 0) + ch.hours.slice(0, 5).reduce((a, b) => a + b, 0)

  const latest = ch.night.latest
    ? {
        date: formatCnMonthDay(ch.night.latest.date),
        time: ch.night.latest.time,
        lines: [
          `有 ${ch.night.days} 个夜晚，我们聊过了零点。`,
          `最晚一条在 ${formatCnMonthDay(ch.night.latest.date)} ${ch.night.latest.time}，`,
          '屏幕还亮着。',
        ],
        highlights: [String(ch.night.days), ch.night.latest.time],
      }
    : null

  const busiestDay = ch.busiestDay
    ? {
        date: formatCnMonthDay(ch.busiestDay.date),
        turns: ch.busiestDay.turns,
        header: `${formatCnMonthDay(ch.busiestDay.date)} · 单日最多 ${ch.busiestDay.turns} 条`,
        lines: splitProseLines(ch.busiestDay.story, 20, 3),
      }
    : null

  return {
    titleLines: [`${peakPhrase}，`, '最容易遇见你'],
    hours: [...ch.hours],
    night: {
      days: ch.night.days,
      latest,
    },
    busiestDay,
    bands: {
      peak: {
        lines: [
          `${peakPhrase}是你最常出现的时候，`,
          `单时段累计聊过 ${ch.hours[primaryPeak]} 条，`,
          ch.night.days > 0
            ? `有 ${ch.night.days} 个夜晚还一路聊到了零点之后。`
            : '零点之后倒很少熬夜打字。',
        ],
        highlights: [String(ch.hours[primaryPeak]), ...(ch.night.days > 0 ? [String(ch.night.days)] : [])],
      },
      morning: {
        lines: [
          `清晨到上午，一共聊过 ${morningSum} 条。`,
          morningSum > 0 ? '多半是一天刚展开时冒出的念头。' : '这段时间大多安静地留给了生活本身。',
        ],
        highlights: morningSum > 0 ? [String(morningSum)] : undefined,
      },
      afternoon: {
        lines: [
          `午后这一段，一共攒下 ${afternoonSum} 条对话。`,
          afternoonSum > 0 ? '帮白天的想法一点点落定成形。' : '午后很少打扰屏幕。',
        ],
        highlights: afternoonSum > 0 ? [String(afternoonSum)] : undefined,
      },
      evening: {
        lines: [
          `傍晚到夜里，一共留下了 ${eveningSum} 条。`,
          eveningSum > 0 ? '天色暗下来后，更适合把思绪慢慢展开。' : '夜里大多早早休息了。',
        ],
        highlights: eveningSum > 0 ? [String(eveningSum)] : undefined,
      },
    },
  }
}

function buildTracks(capsule: Capsule): RecapTracks {
  const seasons = findChapter(capsule, 'seasons')
  const topics = findChapter(capsule, 'topics')
  const clock = findChapter(capsule, 'clock')
  const rhythm = findChapter(capsule, 'rhythm')

  const peakMonths = rhythm ? getPeakMonths(rhythm.monthDays) : []
  const peakMonthName = peakMonths.length ? CN_MONTHS[peakMonths[0]] : '那阵子'

  const revisitDate = clock?.busiestDay
    ? formatCnMonthDay(clock.busiestDay.date)
    : seasons?.milestones[seasons.milestones.length - 1]?.label ?? peakMonthName
  const revisitDetail = clock?.busiestDay
    ? splitTwoLines(clock.busiestDay.story, 18)
    : seasons?.milestones[seasons.milestones.length - 1]
      ? splitTwoLines(seasons.milestones[seasons.milestones.length - 1].text, 18)
      : (['那段时间里，', '我们的对话明显密集了起来。'] as [string, string])

  if (seasons) {
    const m0 = seasons.milestones[0]
    const m1 = seasons.milestones[1] ?? m0
    const m2 = seasons.milestones[seasons.milestones.length - 1] ?? m1
    const accent = seasons.series[seasons.series.length - 1]?.name ?? seasons.series[0]?.name ?? ''
    const noteText = seasons.note ?? `${seasons.series.map((s) => s.name).join('、')}，串起了这一年的节奏。`
    return {
      early: splitTwoLines(m0?.text ?? '', 15),
      middle: splitTwoLines(m1?.text ?? '', 15),
      later: splitTwoLines(m2?.text ?? '', 15),
      accent,
      note: splitTwoLines(noteText, 16),
      revisit: `回到${peakMonthName}`,
      date: revisitDate,
      detail: revisitDetail,
    }
  }

  if (topics) {
    const t0 = topics.items[0]
    const t1 = topics.items[1] ?? t0
    const t2 = topics.items[2] ?? t1
    return {
      early: [t0.name, t0.summary],
      middle: [t1.name, t1.summary],
      later: [t2.name, t2.summary],
      accent: t2.name,
      note: splitTwoLines(topics.note ?? '这些反复提起的事，构成了这一年的主线。', 16),
      revisit: `回到${peakMonthName}`,
      date: revisitDate,
      detail: revisitDetail,
    }
  }

  return {
    early: ['起初，', '只是随手问起的一件事。'],
    middle: ['后来，', '问题慢慢连成了线。'],
    later: ['到了年底，', '它们已经长出了自己的轮廓。'],
    accent: '自己的轮廓',
    note: ['回头看时，', '很多念头早有伏笔。'],
    revisit: `回到${peakMonthName}`,
    date: revisitDate,
    detail: revisitDetail,
  }
}

function buildPhrases(capsule: Capsule): RecapPhrases | null {
  const ch = findChapter(capsule, 'phrases')
  if (!ch || ch.phrases.length === 0) return null

  const items = ch.phrases.slice(0, 4).map((phrase) => {
    const lines = splitTwoLines(phrase, 12)
    // Pick a natural short phrase from the second half (or end of first line) as subtle highlight
    const source = lines[1] || lines[0]
    const clean = source.replace(/[，。？！、；：”’「」]/g, '')
    const highlight = clean.slice(0, Math.min(4, clean.length))
    return { lines, highlight }
  })

  return {
    phrases: items,
    note: splitProseLines(ch.note, 18, 4),
    emphasis: ch.emphasis?.[0],
  }
}

function splitBeforeEmAfter(text: string, em?: string): { before: string; em: string; after: string } {
  if (em && text.includes(em)) {
    const idx = text.indexOf(em)
    return {
      before: text.slice(0, idx),
      em,
      after: text.slice(idx + em.length),
    }
  }
  const clean = text.trim()
  const midStart = Math.max(0, Math.floor(clean.length * 0.35))
  const midEnd = Math.min(clean.length, midStart + Math.min(8, Math.max(4, Math.floor(clean.length * 0.25))))
  return {
    before: clean.slice(0, midStart),
    em: clean.slice(midStart, midEnd),
    after: clean.slice(midEnd),
  }
}

function buildDeepDive(capsule: Capsule): RecapDeepDive | null {
  const ch = findChapter(capsule, 'deepest')
  if (!ch) return null

  const paras = ch.paragraphs
  const em0 = ch.emphasis?.[0]
  const em1 = ch.emphasis?.[1] ?? em0

  // Split rounds cleanly across 3 stages so cumulative count sums exactly to ch.rounds
  const c1 = Math.max(1, Math.floor(ch.rounds * 0.3))
  const c2 = Math.max(1, Math.floor(ch.rounds * 0.4))
  const c3 = Math.max(1, ch.rounds - c1 - c2)

  const p0 = paras[0]
  const p1 = paras[1] ?? paras[0]
  const p2 = paras[paras.length - 1]

  const s1 = splitBeforeEmAfter(p0, em0)
  const s2 = splitBeforeEmAfter(p1, em1)
  const s3 = splitBeforeEmAfter(p2, em1)

  // Extract up to 5 real short clauses from the chapter prose for the tactile draft sheet
  const rawClauses = paras
    .join('。')
    .split(/[，。？！；：]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3)
  const draftTexts = rawClauses.slice(0, 5)
  while (draftTexts.length < 3) draftTexts.push(ch.topic)
  const draftItems = draftTexts.map((text, idx) => ({
    code: String(idx + 1).padStart(2, '0'),
    text: text.length > 14 ? `${text.slice(0, 13)}…` : text,
    cut: idx === 1 || idx === 3,
  }))

  const spanLabel = ch.date ?? `${capsule.year}`

  return {
    title: '反复推敲的一件事',
    project: ch.topic,
    days: ch.rounds,
    spanLabel,
    total: ch.rounds,
    unit: '轮',
    intro: {
      before: '这件事，我们来回琢磨了很久。\n点一下，再走一遍',
      em: `这 ${ch.rounds} 轮推敲`,
      after: '。',
      cta: '开始重走一遍',
    },
    draftItems,
    stages: [
      {
        code: '01',
        label: '起念',
        months: spanLabel,
        count: c1,
        cta: '继续往下推敲',
        ...s1,
      },
      {
        code: '02',
        label: '取舍',
        months: spanLabel,
        count: c2,
        cta: '收口定稿',
        ...s2,
      },
      {
        code: '03',
        label: '落定',
        months: spanLabel,
        count: c3,
        cta: '再从头走一遍',
        ...s3,
        summaryNote: `${spanLabel} · 共往返 ${ch.rounds} 轮，落成「${ch.topic}」。`,
      },
    ],
  }
}

function buildShift(capsule: Capsule): RecapShift | null {
  const ch = findChapter(capsule, 'change')
  if (!ch || ch.paragraphs.length === 0) return null

  const paras = ch.paragraphs
  const headlineSrc = ch.emphasis?.[0] ?? paras[0]
  const bodySrc = paras.length >= 2 ? paras[1] : paras[0]
  const reflSrc = paras.length >= 3 ? paras[paras.length - 1] : paras[paras.length - 1]

  // Split comparative body cleanly into "before" vs "after" halves
  const sentences = (bodySrc.match(/[^。？！]+[。？！]?/g) ?? [bodySrc]).map((s) => s.trim()).filter(Boolean)
  const half = Math.max(1, Math.floor(sentences.length / 2))
  const beforeText = sentences.slice(0, half).join('') || paras[0]
  const afterText = sentences.slice(half).join('') || paras[paras.length - 1]
  const afterHighlight = ch.emphasis?.[1] ?? (afterText.includes(ch.emphasis?.[0] ?? '') ? ch.emphasis?.[0] : undefined)

  return {
    before: {
      period: '年初',
      code: 'BEFORE',
      lines: splitProseLines(beforeText, 16, 4),
      echo: beforeText.slice(0, 14),
    },
    after: {
      period: '后来',
      code: 'AFTER',
      lines: splitProseLines(afterText, 16, 4),
      highlight: afterHighlight,
      echo: (afterHighlight ?? afterText).slice(0, 14),
    },
    headline: splitTwoLines(headlineSrc, 14),
    reflection: splitTwoLines(reflSrc, 16),
  }
}

function buildPortrait(capsule: Capsule): RecapPortrait {
  const ch = findChapter(capsule, 'portrait')
  if (!ch) {
    return {
      titleLines: ['这一年认真生活的', '同行者'],
      subtitle: '把日常的提问一点点攒成答案的人',
      tags: [
        { id: 't1', label: '认真', evidence: '你把许多零散的念头都留了下来。' },
        { id: 't2', label: '好奇', evidence: '总在寻找更贴近自己的那一种说法。' },
      ],
      mbti: null,
    }
  }

  const titleLines = splitTwoLines(ch.title, 8)
  return {
    titleLines: titleLines[1] ? titleLines : [ch.title, ''],
    subtitle: ch.summary ?? `${getRecipientName(capsule)}的 ${capsule.year} 年度画像`,
    tags: ch.tags.map((t, idx) => ({
      id: `t${idx + 1}`,
      label: t.label,
      evidence: t.evidence,
    })),
    mbti: ch.mbti ? { code: ch.mbti.guess, evidence: ch.mbti.evidence } : null,
  }
}

function buildLetter(capsule: Capsule): RecapLetter {
  const L = capsule.letter
  const recipient = getRecipientName(capsule)
  const paras = L.paragraphs.filter((p) => p !== '***')
  const firstPara = paras[0] ?? ''
  const middleParas = paras.length >= 3 ? paras.slice(1, -1) : paras.length === 2 ? [paras[1]] : []
  const lastPara = paras.length >= 3 ? paras[paras.length - 1] : ''

  const bodyJoined = middleParas.join('\n\n')
  const em = L.emphasis?.find((e) => bodyJoined.includes(e)) ?? L.emphasis?.[0]

  let bodyPre = bodyJoined
  let bodyMark = ''
  let bodyPost = ''

  if (em && bodyJoined.includes(em)) {
    const idx = bodyJoined.indexOf(em)
    bodyPre = bodyJoined.slice(0, idx)
    bodyMark = em
    bodyPost = bodyJoined.slice(idx + em.length)
  }

  // Optional pushback chapter can become a resonant P.S. if present and no separate scene consumes it
  const pushback = findChapter(capsule, 'pushback')
  const psBody = pushback?.emphasis?.[0] ?? pushback?.paragraphs[pushback.paragraphs.length - 1]

  return {
    heading: LETTER_PRESET.header(recipient),
    salut: getLetterSalutation(capsule),
    formal1: `这一年你在 ${capsule.year} 留下了很多记录，`,
    formal2: '祝你明年一切顺利。',
    pivot: '算了，这话太像汇报了。',
    memory: firstPara,
    bodyPre,
    bodyMark,
    bodyPost,
    close: lastPara,
    sign: `— ${AUTHOR_NAME}`,
    psLabel: psBody ? 'P.S.' : undefined,
    psBody,
    date: formatDotDate(L.date),
    to: recipient,
    rawParagraphs: [...L.paragraphs],
    rawEmphasis: L.emphasis ? [...L.emphasis] : undefined,
  }
}

function buildSeal(capsule: Capsule, fragments: string[]): RecapSeal {
  const nextYear = capsule.year + 1
  const posterQuote =
    capsule.posters?.[0] ??
    capsule.letter.emphasis?.[0] ??
    `我们把 ${capsule.year} 年的这些瞬间，收进了同一枚胶囊。`

  return {
    writeTitle: `留给 ${nextYear}`,
    sealedTitle: `${capsule.year} 年度胶囊`,
    promptLabel: '封存之前，给明年的自己留一句话',
    placeholder: '写一句，连同这一年一起收进去',
    sampleNote: posterQuote,
    closingPlain: ['这一年散落在屏幕里的字，', '都已经安安静静收进这里了。'],
    closingWithNote: ['这一年，连同你留给明年的这句话，', '都已经安安静静收进这里了。'],
    fallbackTokens: fragments,
    posterQuote,
  }
}

/**
 * Losslessly adapts any valid Capsule v2 document into the rich 10-scene RecapReportV3 model
 * while preserving the original Capsule v2 document (`rawV2`) and extra narrative chapters
 * (`pushback`, `moments`, `trait`, `wish`, `unfinished`).
 */
export function capsuleV2ToRecapReport(input: Capsule): RecapReportV3 {
  const capsule = model.parse(input)
  const recipient = getRecipientName(capsule)
  const firstIso = capsule.observed?.first ?? `${capsule.year}-01-01`
  const lastIso = capsule.observed?.last ?? capsule.letter.date
  const fragments = deriveFragments(capsule)

  const extraChapters = capsule.chapters.filter((ch): ch is ExtraNarrativeChapter =>
    ch.type === 'pushback' ||
    ch.type === 'moments' ||
    ch.type === 'trait' ||
    ch.type === 'wish' ||
    ch.type === 'unfinished',
  )

  return {
    version: 3,
    id: makeSlug(recipient, capsule.year),
    year: String(capsule.year),
    recipient,
    slug: makeSlug(recipient, capsule.year),
    observed: {
      first: firstIso,
      last: lastIso,
      rangeLabel: formatRangeLabel(firstIso, lastIso),
    },
    opening: buildOpening(capsule, fragments, firstIso),
    rhythm: buildRhythm(capsule),
    clock: buildClock(capsule),
    tracks: buildTracks(capsule),
    phrases: buildPhrases(capsule),
    deepDive: buildDeepDive(capsule),
    shift: buildShift(capsule),
    portrait: buildPortrait(capsule),
    letter: buildLetter(capsule),
    seal: buildSeal(capsule, fragments),
    posters: capsule.posters ? [...capsule.posters] : undefined,
    extraChapters: extraChapters.length ? extraChapters : undefined,
    rawV2: capsule,
  }
}

/** Dynamically resolve visible scenes so missing optional chapters skip cleanly. */
export function resolveSceneIds(report: RecapReportV3, skipped: Set<string> = new Set()): SceneId[] {
  const rawTypes = report.rawV2 ? new Set(report.rawV2.chapters.map((c) => c.type)) : null
  const ids: SceneId[] = ['01']

  if (!rawTypes || rawTypes.has('rhythm')) ids.push('02')
  if (!rawTypes || rawTypes.has('clock')) ids.push('03')
  if (!rawTypes || rawTypes.has('seasons') || rawTypes.has('topics')) ids.push('04')
  if (!skipped.has('05') && report.phrases && report.phrases.phrases.length > 0) ids.push('05')
  if (!skipped.has('06') && report.deepDive && report.deepDive.stages.length > 0) ids.push('06')
  if (!skipped.has('07') && report.shift) ids.push('07')
  if (!rawTypes || rawTypes.has('portrait')) ids.push('08')
  ids.push('09', '10')

  return ids.filter((id) => !skipped.has(id))
}

/**
 * Parse either an upstream Capsule v2 JSON string or a rich RecapReportV3 JSON string.
 * - Capsule v2 (`version: 2`) is strictly validated via `parseJson` and adapted losslessly.
 * - Rich RecapReportV3 (`version: 3`) passes through untouched so bespoke H5 presentation never degrades.
 */
export function parseAnyReportJson(jsonText: string): RecapReportV3 {
  const raw = JSON.parse(jsonText) as Record<string, unknown>
  if (!raw || typeof raw !== 'object') throw new Error('无效的 JSON 对象')

  if (raw.version === 2) {
    return capsuleV2ToRecapReport(parseJson(jsonText))
  }

  if (raw.version === 3 && raw.opening && raw.rhythm && raw.clock && raw.portrait && raw.letter && raw.seal) {
    return raw as unknown as RecapReportV3
  }

  throw new Error('不支持的年度胶囊数据格式（需要 Capsule v2 或 RecapReportV3）')
}

/** Decode an upstream `#v2:` gzipped fragment directly into a ready-to-render RecapReportV3. */
export function decodeV2HashToReport(hash: string): RecapReportV3 {
  return capsuleV2ToRecapReport(decode(hash))
}

/** Generate an upstream-compatible `#v2:` share link when rawV2 is attached. */
export function encodeV2ShareUrl(report: RecapReportV3, baseHref = 'https://recap.agent-capsule.ai/'): string | null {
  if (!report.rawV2) return null
  const url = new URL(baseHref)
  url.hash = encode(report.rawV2)
  return url.href
}
