import type { Capsule } from '../model'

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
  turns?: number
  streak: number | null
  gap: number | null
  monthDays: number[] // length 12, sums to activeDays
  unobservedMonths: boolean[] // length 12
  noteLines: string[]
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
    lines?: string[]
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
}

export interface RecapProjectStage {
  code: string
  label: string
  period: string
  cta: string
  before: string
  em: string
  after: string
  summaryNote?: string
}

export interface RecapProject {
  title: string
  project: string
  span: string
  year: string
  stamp: string
  hasCuts: boolean
  items: Array<{ code: string; text: string; cut: boolean }>
  stages: RecapProjectStage[]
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
  paragraphs: string[]
  emphasis?: string[]
  ps?: string
  sign: string
  date: string
  to: string
  year: string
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

export interface RecapReportV3 {
  version: 3
  id: string
  year: string
  recipient: string
  slug: string
  observed: { first: string; last: string; rangeLabel: string }
  sources?: RecapSources
  opening: RecapOpening
  rhythm: RecapRhythm | null
  clock: RecapClock | null
  tracks: RecapTracks | null
  phrases: RecapPhrases | null
  project: RecapProject | null
  shift: RecapShift | null
  portrait: RecapPortrait | null
  letter: RecapLetter
  seal: RecapSeal
  /** Canonical Capsule v3 payload for lossless backup JSON and #v3: share links */
  raw: Capsule
}
