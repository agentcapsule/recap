import {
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
} from '../model'
import type {
  RecapClock,
  RecapClockBand,
  RecapLetter,
  RecapOpening,
  RecapPhrases,
  RecapPortrait,
  RecapProject,
  RecapReportV3,
  RecapRhythm,
  RecapSeal,
  RecapShift,
  RecapTracks,
} from './recap-v3-types'

export const ALL_SCENE_IDS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'] as const
export type SceneId = (typeof ALL_SCENE_IDS)[number]

function formatDotDate(iso: string): string {
  return iso.replaceAll('-', '.')
}

function formatRangeLabel(first: string, last: string): string {
  const f = formatDotDate(first)
  const l = last.slice(0, 4) === first.slice(0, 4) ? last.slice(5).replace('-', '.') : formatDotDate(last)
  return `${f} — ${l}`
}

function makeSlug(recipient: string, year: number): string {
  const ascii = recipient
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return ascii || `capsule-${year}`
}

const NO_LINE_START = /^[，。？！；：、》」』）】.,;:!?%…—]$/
const NO_LINE_END = /^[《「『（【(“‘]$/

function charVisualUnits(ch: string): number {
  if (/\s/.test(ch)) return 0.36
  if (/[\u0020-\u007e]/.test(ch)) return 0.56
  return 1
}

function textVisualUnits(str: string): number {
  let u = 0
  for (const ch of [...str]) u += charVisualUnits(ch)
  return u
}

function tokenizeKeep(text: string, keepTogether?: string): string[] {
  const parts: Array<{ text: string; atomic: boolean }> = []
  if (keepTogether && text.includes(keepTogether)) {
    const idx = text.indexOf(keepTogether)
    if (idx > 0) parts.push({ text: text.slice(0, idx), atomic: false })
    parts.push({ text: keepTogether, atomic: true })
    if (idx + keepTogether.length < text.length) {
      parts.push({ text: text.slice(idx + keepTogether.length), atomic: false })
    }
  } else {
    parts.push({ text, atomic: false })
  }

  const rawTokens: string[] = []
  for (const part of parts) {
    if (part.atomic) {
      rawTokens.push(part.text)
      continue
    }
    const chars = [...part.text]
    let i = 0
    while (i < chars.length) {
      const ch = chars[i]
      if (/[A-Za-z0-9]/.test(ch)) {
        let j = i + 1
        while (j < chars.length && /[A-Za-z0-9:./_-]/.test(chars[j])) j++
        rawTokens.push(chars.slice(i, j).join(''))
        i = j
      } else {
        rawTokens.push(ch)
        i++
      }
    }
  }

  // Attach trailing closing punctuation to previous token & opening punctuation to next token
  const merged: string[] = []
  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i]
    if (merged.length > 0 && tok.length === 1 && NO_LINE_START.test(tok)) {
      merged[merged.length - 1] += tok
    } else if (i + 1 < rawTokens.length && tok.length === 1 && NO_LINE_END.test(tok)) {
      rawTokens[i + 1] = tok + rawTokens[i + 1]
    } else {
      merged.push(tok)
    }
  }
  return merged
}

function wrapByUnits(text: string, maxUnits: number, keepTogether?: string): string[] {
  const clean = text.trim()
  if (!clean) return []
  if (textVisualUnits(clean) <= maxUnits) return [clean]

  const tokens = tokenizeKeep(clean, keepTogether)
  const lines: string[] = []
  let cur = ''
  let curUnits = 0

  for (const tok of tokens) {
    const trimmedTok = cur.length === 0 ? tok.replace(/^\s+/, '') : tok
    if (!trimmedTok) continue
    const tokUnits = textVisualUnits(trimmedTok)
    if (cur.length > 0 && curUnits + tokUnits > maxUnits) {
      lines.push(cur.trimEnd())
      const nextTok = tok.replace(/^\s+/, '')
      cur = nextTok
      curUnits = textVisualUnits(nextTok)
    } else {
      cur += trimmedTok
      curUnits += tokUnits
    }
  }
  if (cur.trim()) lines.push(cur.trimEnd())
  return lines.length ? lines : [clean]
}

/**
 * Split a short Chinese sentence cleanly into 2 balanced visual lines without orphan punctuation
 * and without splitting across a `keepTogether` highlight span.
 */
export function splitTwoLines(text: string, maxFirst = 14, keepTogether?: string): [string, string] {
  const raw = text.trim()
  if (!raw) return ['', '']
  if (raw.includes('\n')) {
    const parts = raw.split('\n').map(s => s.trim()).filter(Boolean)
    if (parts.length >= 2) return [parts[0], parts.slice(1).join('')]
  }

  const clean = raw.replace(/\s+/g, ' ')
  const keepStart = keepTogether ? clean.indexOf(keepTogether) : -1
  const keepEnd = keepStart >= 0 && keepTogether ? keepStart + keepTogether.length : -1
  const splitsHighlight = (cut: number) => keepStart >= 0 && cut > keepStart && cut < keepEnd
  const isBadBoundary = (cut: number) => {
    if (cut <= 0 || cut >= clean.length) return true
    if (splitsHighlight(cut)) return true
    const nextCh = clean[cut]
    const prevCh = clean[cut - 1]
    if (NO_LINE_START.test(nextCh)) return true
    if (NO_LINE_END.test(prevCh)) return true
    return false
  }

  const puncts = ['，', '、', '；', '：', '。', '？', '！', '——', ' ']
  const mid = Math.ceil(clean.length / 2)
  let best = -1
  let bestDist = Infinity
  for (let i = 2; i < clean.length - 2; i++) {
    if (puncts.includes(clean[i])) {
      let cut = i + 1
      while (cut < clean.length && NO_LINE_START.test(clean[cut])) cut++
      if (isBadBoundary(cut)) continue
      const dist = Math.abs(cut - mid)
      if (dist < bestDist) {
        bestDist = dist
        best = cut
      }
    }
  }
  if (best > 0) {
    return [clean.slice(0, best).trim(), clean.slice(best).trim()]
  }
  if (textVisualUnits(clean) <= maxFirst) return [clean, '']

  let cut = Math.min(maxFirst, Math.ceil(clean.length / 2))
  if (splitsHighlight(cut)) {
    const before = keepStart
    const after = keepEnd
    if (before >= 2 && (after >= clean.length - 1 || Math.abs(before - mid) <= Math.abs(after - mid))) {
      cut = before
    } else if (after < clean.length - 1) {
      cut = after
    }
  }
  while (cut < clean.length - 1 && NO_LINE_START.test(clean[cut])) cut++
  while (cut > 2 && NO_LINE_END.test(clean[cut - 1])) cut--
  if (cut >= clean.length) return [clean, '']
  return [clean.slice(0, cut).trim(), clean.slice(cut).trim()]
}

/**
 * Split short prose into readable lines for card/scramble display,
 * keeping an optional `keepTogether` highlight unbroken on a single line
 * and never dumping overflowing text onto a single runaway line.
 */
export function splitProseLines(
  text: string,
  maxPerLine = 16,
  _maxLines = 4,
  keepTogether?: string,
): string[] {
  const raw = text.trim()
  if (!raw) return []
  if (raw.includes('\n')) {
    return raw
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .flatMap(line => wrapByUnits(line, maxPerLine, keepTogether))
  }

  // Keep consecutive closing punctuation (e.g. 。」 / ？」) attached to its clause
  const clauses = (raw.match(/[^，。？！；：\n]+[，。？！；：、”’」』）】]*/g) ?? [raw])
    .map(s => s.trim())
    .filter(Boolean)

  // Pack short adjacent clauses up to maxPerLine, and wrap any long clause cleanly
  const packed: string[] = []
  for (const clause of clauses) {
    if (packed.length > 0 && textVisualUnits(packed[packed.length - 1] + clause) <= maxPerLine) {
      packed[packed.length - 1] += clause
    } else {
      packed.push(clause)
    }
  }

  const lines = packed.flatMap(chunk =>
    textVisualUnits(chunk) > maxPerLine ? wrapByUnits(chunk, maxPerLine, keepTogether) : [chunk],
  )

  // Repair if keepTogether accidentally got split across adjacent lines
  if (keepTogether && !lines.some(l => l.includes(keepTogether))) {
    const joined = lines.join('')
    if (joined.includes(keepTogether)) {
      return wrapByUnits(joined, maxPerLine, keepTogether)
    }
  }

  return lines
}

function extractHighlights(lines: string[]): string[] {
  const found: string[] = []
  const text = lines.join(' ')
  for (const m of text.matchAll(/\b\d{2}:\d{2}\b|\b\d+\b/g)) {
    if (!found.includes(m[0])) found.push(m[0])
  }
  return found
}

function deriveFragments(capsule: Capsule): string[] {
  if (capsule.opening?.fragments?.length) return [...capsule.opening.fragments]
  const tokens: string[] = []
  const push = (s?: string | null) => {
    const v = s?.trim()
    if (v && !tokens.includes(v)) tokens.push(v)
  }
  if (capsule.observed) push(capsule.observed.first.slice(5).replace('-', '.'))
  if (capsule.clock?.night.latest) push(capsule.clock.night.latest.time)
  if (capsule.clock?.busiestDay) push(capsule.clock.busiestDay.date.slice(5).replace('-', '.'))
  if (capsule.portrait) {
    for (const t of capsule.portrait.tags) push(t.label)
  }
  if (capsule.project) push(capsule.project.name.slice(0, 6))
  if (capsule.tracks?.accent) push(capsule.tracks.accent)
  if (capsule.observed) push(capsule.observed.last.slice(5).replace('-', '.'))
  for (const fb of [String(capsule.year), '对话', '夜晚', '片段', '回声', '胶囊']) {
    if (tokens.length >= 8) break
    push(fb)
  }
  return tokens.slice(0, 10)
}

function buildOpening(capsule: Capsule, fragments: string[], firstIso: string): RecapOpening {
  const op = capsule.opening
  const toolCount = capsule.sources?.tools?.length ?? 0
  const activeDays = capsule.rhythm?.activeDays

  const gatherNote: [string, string] =
    toolCount >= 2
      ? [`这一年散落在 ${toolCount} 个窗口里的对话碎片，`, '我替你找回来了，一起收进胶囊吧。']
      : activeDays != null
        ? [`这一年散落在 ${activeDays} 天里的对话碎片，`, '我替你找回来了，一起收进胶囊吧。']
        : ['这一年散落在屏幕各处的对话碎片，', '我替你找回来了，一起收进胶囊吧。']

  const rawQuote = op?.quote ?? `${capsule.year} 年的对话，都收进这里了。`
  const wrappedQuote = /^[「『“]/.test(rawQuote) ? rawQuote : `「${rawQuote}」`
  const quoteLines = splitTwoLines(wrappedQuote, 16, op?.highlight)
  const echoSource = op?.echo ?? capsule.portrait?.subtitle ?? `这一年里的每一次停顿与发问，都安静地留在了 ${capsule.year}。`

  return {
    sealedTitle: `${capsule.year} 年度胶囊`,
    openedTitle: '今年的第一声',
    gatherNote,
    fragments,
    firstDate: formatDotDate(op?.firstDate ?? firstIso),
    firstMeta: toolCount >= 2 ? `${toolCount} 个窗口里的第一声` : '今年的第一声',
    quoteLines,
    highlight: op?.highlight,
    echoLines: splitTwoLines(echoSource, 16),
  }
}

function buildRhythm(capsule: Capsule): RecapRhythm | null {
  const ch = capsule.rhythm
  if (!ch) return null

  const monthDays = ch.monthDays.map(d => d ?? 0)
  const unobservedMonths = ch.monthDays.map(d => d === null)
  const peakMonths = getPeakMonths(ch.monthDays)
  const fallbackNote = peakMonths.length
    ? `${formatMonthList(peakMonths)}聊得最勤，全年共 ${ch.sessions} 段对话。`
    : `这一年里，有 ${ch.activeDays} 天我们说过话。`

  return {
    activeDays: ch.activeDays,
    sessions: ch.sessions,
    turns: ch.turns,
    streak: ch.streak?.days ?? null,
    gap: ch.gap?.days ?? null,
    monthDays,
    unobservedMonths,
    noteLines: splitProseLines(ch.note ?? fallbackNote, 16, 4),
  }
}

function buildBand(customText: string | undefined, fallbackLines: string[]): RecapClockBand {
  const lines = customText ? splitProseLines(customText, 15, 4) : fallbackLines
  const highlights = extractHighlights(lines)
  return highlights.length ? { lines, highlights } : { lines }
}

function buildClock(capsule: Capsule): RecapClock | null {
  const ch = capsule.clock
  if (!ch) return null

  const peakHours = getPeakHours(ch.hours)
  const primaryPeak = peakHours[0] ?? 22
  const peakPhrase = formatSingleHourNatural(primaryPeak).replace(/前后$/, '')
  const morningSum = ch.hours.slice(5, 12).reduce((a, b) => a + b, 0)
  const afternoonSum = ch.hours.slice(12, 18).reduce((a, b) => a + b, 0)
  const eveningSum = ch.hours.slice(18, 24).reduce((a, b) => a + b, 0)

  const latest = ch.night.latest
    ? {
        date: formatCnMonthDay(ch.night.latest.date),
        time: ch.night.latest.time,
        lines: [
          `有 ${ch.night.days} 个夜晚，我们聊过了零点。`,
          `最晚一条在 ${formatCnMonthDay(ch.night.latest.date)} ${ch.night.latest.time}，`,
          ch.night.latest.story ?? '屏幕还亮着。',
        ],
        highlights: [String(ch.night.days), ch.night.latest.time],
      }
    : null

  const busiestDay = ch.busiestDay
    ? {
        date: formatCnMonthDay(ch.busiestDay.date),
        turns: ch.busiestDay.turns,
        header: `${formatCnMonthDay(ch.busiestDay.date)} · 单日最多 ${ch.busiestDay.turns} 条`,
        lines: [],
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
      peak: buildBand(ch.bands?.peak, [
        `${peakPhrase}是你最容易出现的时候，`,
        `单时段累计聊过 ${ch.hours[primaryPeak]} 条，`,
        ch.night.days > 0
          ? `有 ${ch.night.days} 个夜晚还一路聊到了零点之后。`
          : '零点之后倒很少熬夜打字。',
      ]),
      morning: buildBand(ch.bands?.morning, [
        `清晨到上午，一共聊过 ${morningSum} 条。`,
        morningSum > 0 ? '多半是一天刚展开时冒出的念头。' : '这段时间大多留给了生活本身。',
      ]),
      afternoon: buildBand(ch.bands?.afternoon, [
        `午后这一段，一共攒下 ${afternoonSum} 条对话。`,
        afternoonSum > 0 ? '不紧不慢，帮白天的想法一点点成形。' : '午后很少打扰屏幕。',
      ]),
      evening: buildBand(ch.bands?.evening, [
        `傍晚到夜里，一共留下了 ${eveningSum} 条。`,
        eveningSum > 0 ? '天色暗下来后，更适合把思绪慢慢展开。' : '夜里大多早早休息了。',
      ]),
    },
  }
}

function buildTracks(capsule: Capsule): RecapTracks | null {
  const tr = capsule.tracks
  if (!tr) return null

  return {
    early: splitTwoLines(tr.early, 14),
    middle: splitTwoLines(tr.middle, 14),
    later: splitTwoLines(tr.later, 11, tr.accent),
    accent: tr.accent ?? '',
    note: splitTwoLines(tr.note, 15),
  }
}

function buildPhrases(capsule: Capsule): RecapPhrases | null {
  const ph = capsule.phrases
  if (!ph || ph.items.length === 0) return null

  return {
    phrases: ph.items.map(item => ({
      lines: splitTwoLines(item.text, 10, item.highlight),
      highlight: item.highlight ?? '',
    })),
    note: splitProseLines(ph.note, 17, 4, ph.emphasis),
    emphasis: ph.emphasis,
  }
}

function splitAroundHighlight(text: string, highlight?: string): { before: string; em: string; after: string } {
  if (highlight && text.includes(highlight)) {
    const idx = text.indexOf(highlight)
    return {
      before: text.slice(0, idx),
      em: highlight,
      after: text.slice(idx + highlight.length),
    }
  }
  return { before: text, em: '', after: '' }
}

function buildProject(capsule: Capsule): RecapProject | null {
  const pr = capsule.project
  if (!pr || pr.stages.length === 0) return null

  const items = pr.items.map((it, idx) => ({
    code: String(idx + 1).padStart(2, '0'),
    text: it.text,
    cut: Boolean(it.cut),
  }))
  const hasCuts = items.some(it => it.cut)

  const stages = pr.stages.map((st, idx) => {
    const isLast = idx === pr.stages.length - 1
    const next = pr.stages[idx + 1]
    const cta = isLast
      ? '再从头走一遍'
      : `下一步：${next.label}`
    const { before, em, after } = splitAroundHighlight(st.text, st.highlight)
    return {
      code: String(idx + 1).padStart(2, '0'),
      label: st.label,
      period: st.period,
      cta,
      before,
      em,
      after,
      summaryNote: isLast ? pr.summary : undefined,
    }
  })

  return {
    title: pr.title ?? '今年，最上心的一件事',
    project: pr.name,
    span: pr.span,
    year: String(capsule.year),
    stamp: pr.stamp ?? '成形',
    hasCuts,
    items,
    stages,
  }
}

function buildShift(capsule: Capsule): RecapShift | null {
  const sh = capsule.shift
  if (!sh) return null

  return {
    before: {
      period: sh.before.period,
      lines: splitProseLines(sh.before.quote, 15, 4),
      echo: sh.before.echo,
    },
    after: {
      period: sh.after.period,
      lines: splitProseLines(sh.after.quote, 15, 4, sh.after.highlight),
      highlight: sh.after.highlight,
      echo: sh.after.echo,
    },
    headline: splitTwoLines(sh.headline, 13),
    reflection: splitTwoLines(sh.reflection, 16),
  }
}

function buildPortrait(capsule: Capsule): RecapPortrait | null {
  const pt = capsule.portrait
  if (!pt) return null

  return {
    titleLines: [pt.titleLines[0], pt.titleLines[1]],
    subtitle: pt.subtitle,
    tags: pt.tags.map((t, idx) => ({
      id: `t${idx + 1}`,
      label: t.label,
      evidence: t.evidence,
    })),
  }
}

function buildLetter(capsule: Capsule): RecapLetter {
  const L = capsule.letter
  const recipient = getRecipientName(capsule)

  return {
    heading: LETTER_PRESET.header(recipient),
    salut: getLetterSalutation(capsule),
    paragraphs: [...L.paragraphs],
    emphasis: L.emphasis ? [...L.emphasis] : undefined,
    ps: L.ps,
    sign: LETTER_PRESET.signature,
    to: recipient,
    year: String(capsule.year),
  }
}

function buildSeal(capsule: Capsule, fragments: string[]): RecapSeal {
  const toolCount = capsule.sources?.tools?.length ?? 0
  const posterQuote =
    capsule.seal?.posterQuote ??
    capsule.letter.emphasis?.[0] ??
    `我们把 ${capsule.year} 年的这些瞬间，收进了同一枚胶囊。`
  const sampleNote =
    capsule.seal?.sampleNote ??
    `明年再聊起这些事的时候，记得回头看看 ${capsule.year} 年的自己。`

  return {
    writeTitle: '轮到你说了',
    sealedTitle: `${capsule.year} 年度胶囊`,
    promptLabel: `看完 AI 眼里的 ${capsule.year}，你有什么感触或想补充的话吗？`,
    placeholder: '写下今年的感触或补充，可生成分享图',
    sampleNote,
    closingPlain:
      toolCount >= 2
        ? [`散落在 ${toolCount} 个窗口里的这一年，`, '都已经安安静静收进这里了。']
        : ['这一年散落在屏幕里的字，', '都已经安安静静收进这里了。'],
    closingWithNote: ['这一年，连同你的这句补充，', '都已经安安静静收进这里了。'],
    fallbackTokens: fragments,
    posterQuote,
  }
}

/** Hydrate a canonical Capsule v3 semantic document into the 10-screen UI view model. */
export function hydrateCapsule(input: unknown): RecapReportV3 {
  return hydrateValidated(model.parse(input))
}

function hydrateValidated(capsule: Capsule): RecapReportV3 {
  const recipient = getRecipientName(capsule)
  const firstIso = capsule.observed?.first ?? capsule.opening?.firstDate ?? `${capsule.year}-01-01`
  const lastIso = capsule.observed?.last ?? `${capsule.year}-12-31`
  const fragments = deriveFragments(capsule)
  const slug = makeSlug(recipient, capsule.year)

  return {
    version: 3,
    id: slug,
    year: String(capsule.year),
    recipient,
    slug,
    observed: {
      first: firstIso,
      last: lastIso,
      rangeLabel: formatRangeLabel(firstIso, lastIso),
    },
    sources: capsule.sources ? { tools: [...capsule.sources.tools], deviceCount: capsule.sources.deviceCount } : undefined,
    opening: buildOpening(capsule, fragments, firstIso),
    rhythm: buildRhythm(capsule),
    clock: buildClock(capsule),
    tracks: buildTracks(capsule),
    phrases: buildPhrases(capsule),
    project: buildProject(capsule),
    shift: buildShift(capsule),
    portrait: buildPortrait(capsule),
    letter: buildLetter(capsule),
    seal: buildSeal(capsule, fragments),
    raw: capsule,
  }
}

/** Resolve visible scene IDs dynamically so any omitted optional chapter skips cleanly. */
export function resolveSceneIds(report: RecapReportV3, skipped: Set<string> = new Set()): SceneId[] {
  const ids: SceneId[] = ['01']
  if (report.rhythm) ids.push('02')
  if (report.clock) ids.push('03')
  if (report.tracks) ids.push('04')
  if (report.phrases && report.phrases.phrases.length > 0) ids.push('05')
  if (report.project && report.project.stages.length > 0) ids.push('06')
  if (report.shift) ids.push('07')
  if (report.portrait) ids.push('08')
  ids.push('09', '10')
  return ids.filter(id => !skipped.has(id))
}

export function parseCapsuleJson(jsonText: string): RecapReportV3 {
  return hydrateValidated(parseJson(jsonText))
}

export function decodeV3HashToReport(hash: string): RecapReportV3 {
  return hydrateValidated(decode(hash))
}

export function encodeV3ShareUrl(report: RecapReportV3, baseHref = 'https://recap.agent-capsule.ai/'): string {
  const url = new URL(baseHref)
  url.hash = encode(report.raw)
  return url.href
}
