import type { Capsule, Chapter } from '../model'

export interface RecapSources {
  tools: string[]
  deviceCount?: number
}

export interface RecapOpening {
  sealedTitle: string
  openedTitle: string
  gatherNote: [string, string]
  fragments: string[]
  firstDate: string
  firstMeta: string
  quoteLines: [string, string]
  highlight?: string
  echoLines: [string, string]
}

export interface RecapRhythm {
  activeDays: number
  sessions: number
  streak: number
  monthDays: number[] // length 12, sums to activeDays
  /** Optional mask of unobserved months from Capsule v2 (monthDays[i] === null) */
  unobservedMonths?: boolean[]
  noteLines: string[]
  /** Optional wave highlight line index (default 0). */
  waveAfterLine?: string
  totalChars?: number
}

export interface RecapClockBand {
  lines: string[]
  highlights?: string[]
}

export interface RecapClock {
  titleLines: [string, string]
  hours: number[] // length 24
  night: {
    days: number
    latest: {
      date: string
      time: string
      lines: string[]
      highlights?: string[]
    } | null
  }
  busiestDay: {
    date: string
    turns: number
    header: string
    lines: string[]
  } | null
  bands: {
    peak: RecapClockBand
    morning: RecapClockBand
    afternoon: RecapClockBand
    evening: RecapClockBand
  }
}

export interface RecapTracks {
  early: [string, string]
  middle: [string, string]
  later: [string, string]
  accent: string
  note: [string, string]
  revisit: string
  date: string
  detail: [string, string]
}

export interface RecapPhraseItem {
  lines: [string, string]
  highlight: string
}

export interface RecapPhrases {
  phrases: RecapPhraseItem[]
  note: string[]
  emphasis?: string
  styleAxes?: Array<{ left: string; right: string; position: number }>
}

export interface RecapDeepDiveStage {
  code: string
  label: string
  months: string
  count: number
  cta: string
  before: string
  em: string
  after: string
  summaryNote?: string
}

export interface RecapDeepDive {
  title: string
  project: string
  days: number
  spanLabel: string
  total: number
  unit: string
  intro: {
    before: string
    em: string
    after: string
    cta: string
  }
  draftItems: Array<{ code: string; text: string; cut: boolean }>
  stages: RecapDeepDiveStage[]
}

export interface RecapShift {
  before: {
    period: string
    code: string
    lines: string[]
    echo: string
  }
  after: {
    period: string
    code: string
    lines: string[]
    highlight?: string
    echo: string
  }
  headline: [string, string]
  reflection: [string, string]
}

export interface RecapPortrait {
  titleLines: [string, string]
  subtitle: string
  tags: Array<{ id: string; label: string; evidence: string }>
  mbti?: { code: string; evidence: string } | null
}

export interface RecapLetter {
  heading: string
  salut: string
  formal1: string
  formal2: string
  pivot: string
  memory: string
  bodyPre: string
  bodyMark: string
  bodyPost: string
  close: string
  sign: string
  psLabel?: string
  psBody?: string
  date: string
  to: string
  /** Preserved raw paragraphs from Capsule v2 when full verbatim rendering is desired */
  rawParagraphs?: string[]
  rawEmphasis?: string[]
}

export interface RecapSeal {
  writeTitle: string
  sealedTitle: string
  promptLabel: string
  placeholder: string
  sampleNote: string
  closingPlain: [string, string]
  closingWithNote: [string, string]
  fallbackTokens: string[]
  posterQuote: string
}

export type ExtraNarrativeChapter = Extract<
  Chapter,
  { type: 'pushback' | 'moments' | 'trait' | 'wish' | 'unfinished' }
>

export interface RecapReportV3 {
  version: 3
  id: string
  year: string
  recipient: string
  slug: string
  observed: { first: string; last: string; rangeLabel: string }
  sources?: RecapSources
  opening: RecapOpening
  rhythm: RecapRhythm
  clock: RecapClock
  tracks: RecapTracks
  /** Optional — omitted automatically if null/empty */
  phrases?: RecapPhrases | null
  /** Optional — omitted automatically if null/empty */
  deepDive?: RecapDeepDive | null
  /** Optional — omitted automatically if null/empty */
  shift?: RecapShift | null
  portrait: RecapPortrait
  letter: RecapLetter
  seal: RecapSeal
  posters?: string[]
  /** Extra v2 chapters (pushback, moments, trait, wish, unfinished) preserved losslessly */
  extraChapters?: ExtraNarrativeChapter[]
  /** Original Capsule v2 document when loaded from v2 JSON / #v2: link, enabling lossless re-encode & export */
  rawV2?: Capsule
}
