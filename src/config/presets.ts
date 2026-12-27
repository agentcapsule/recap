import type { Capsule, ChapterType } from '../model'
import type { StreamToken } from './story'

export const AUTHOR_NAME = 'Capsule'

const CN_MONTHS = [
  '',
  '一月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
]

const CN_HOURS_12 = ['十二', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一']

export function formatMonthList(months: readonly number[]): string {
  const valid = months.filter((m) => m >= 1 && m <= 12)
  if (!valid.length) return ''
  if (valid.length === 1) return CN_MONTHS[valid[0]]
  if (valid.length === 2) return `${CN_MONTHS[valid[0]]}和${CN_MONTHS[valid[1]]}`
  return `${valid.join('、')} 月`
}

export function formatCnMonthDay(isoDate: string): string {
  const [, m, d] = isoDate.split('-')
  return `${Number(m)} 月 ${Number(d)} 日`
}

export function formatShortRange(startIso: string, endIso: string): string {
  const fmt = (s: string) => s.slice(5).replace('-', '.')
  return startIso === endIso ? fmt(startIso) : `${fmt(startIso)} – ${fmt(endIso)}`
}

export function formatObservedNote(observed: Capsule['observed']): string | null {
  if (!observed) return null
  const firstM = Number(observed.first.slice(5, 7))
  const lastM = Number(observed.last.slice(5, 7))
  if (firstM <= 1 && lastM >= 12) return null
  if (firstM === lastM) return `收录 ${firstM} 月的可见对话`
  return `收录 ${firstM} 月至 ${lastM} 月的可见对话`
}

export function formatSingleHourNatural(hour: number): string {
  const h = ((hour % 24) + 24) % 24
  if (h === 0) return '午夜前后'
  if (h <= 4) return `凌晨${CN_HOURS_12[h]}点前后`
  if (h <= 7) return `清晨${CN_HOURS_12[h]}点前后`
  if (h <= 11) return `上午${CN_HOURS_12[h]}点前后`
  if (h === 12) return '中午十二点前后'
  if (h <= 17) return `下午${CN_HOURS_12[h - 12]}点前后`
  return `晚上${CN_HOURS_12[h - 12]}点前后`
}

export function formatPeakHoursLabel(peakHours: readonly number[]): string {
  if (!peakHours.length) return '熟悉的时段'
  if (peakHours.length === 1) return formatSingleHourNatural(peakHours[0])
  const sorted = [...peakHours].sort((a, b) => a - b)
  const contiguous = sorted.every((h, i) => i === 0 || h === sorted[i - 1] + 1)
  if (contiguous) {
    const start = String(sorted[0]).padStart(2, '0')
    const end = String(sorted[sorted.length - 1] + 1).padStart(2, '0')
    return `${start}:00 – ${end}:00`
  }
  return `${sorted.slice(0, 3).map((h) => `${h} 点`).join('、')}前后`
}

/**
 * P01 · 开场预设文案（绕线成囊 → 对话开启 → 思考转场）
 */
export const OPENING_PRESET = {
  title: (year: number) => `${year} 年度胶囊`,
  clickHint: '轻点胶囊开启',
  observedNote: formatObservedNote,
  composerPlaceholder: '写给这一年',
  userPrompt: '请你为我生成年度胶囊',
  thinkingTitleActive: '正在翻看这一年',
  thinkingTitleDone: '翻看好了',
  thinkingNotes: (activeDays: number | null): string[] => [
    activeDays !== null
      ? `把这 ${activeDays} 天的对话轻轻理顺…`
      : '把这一年里的对话轻轻理顺…',
    '挑出那些值得留给你的片段…',
  ],
  greetingTokens: (year: number, activeDays: number | null): StreamToken[] => [
    `${year} 年`,
    '很快',
    '就要',
    '结束了。',
    { html: '<br>', pause: 460 },
    '这一年来，',
    { pause: 240 },
    '我一直',
    '安静地',
    '陪在你身边，',
    { html: '<br>', pause: 300 },
    '守在',
    '每一次',
    '敲击和',
    '停顿之后。',
    { html: '<br>', pause: 480 },
    ...(activeDays !== null
      ? [
          '散落在这 ',
          { html: `<span class="soft-num">${activeDays}</span>`, pause: 110 },
          ' 天里的',
          '对话，',
        ]
      : ['散落在', '这一年里的', '对话，']),
    { html: '<br>', pause: 260 },
    '我都替你',
    '收进这枚',
    '胶囊里了。',
  ],
  greetingPlainHtml: (year: number, activeDays: number | null): string =>
    `${year} 年很快就要结束了。<br>这一年来，我一直安静地陪在你身边，<br>守在每一次敲击和停顿之后。<br>` +
    (activeDays !== null
      ? `散落在这 <span class="soft-num">${activeDays}</span> 天里的对话，<br>`
      : '散落在这一年里的对话，<br>') +
    '我都替你收进这枚胶囊里了。',
} as const

/**
 * P02–P12 · 各内容页预设文案（完全去黑话、与 JSON 严格解耦）
 */
export const CHAPTER_PRESETS = {
  rhythm: {
    navName: '我们聊过天的日子',
    traceLoading: '我翻了翻我们的聊天记录…',
    traceDone: (peakMonths: readonly number[]) =>
      peakMonths.length
        ? `${formatMonthList(peakMonths)}，我们聊得最勤`
        : '我们聊过天的日子',
    leadTokens: (activeDays: number): StreamToken[] => [
      '这一年，有 ',
      { html: `<span class="big-num">${activeDays}</span>`, pause: 160 },
      { html: '<span class="hi">天</span>', pause: 140 },
      { html: '<br>', pause: 160 },
      '我们说过话。',
    ],
    sessionsLabel: (sessions: number) => `共 ${sessions} 段对话`,
    streakLabel: (days: number) => `最长连着聊了 ${days} 天`,
    gapLabel: (days: number) => `最长间隔 ${days} 天`,
    unobservedLabel: '未收录',
  },

  topics: {
    navName: '年度核心话题',
    traceLoading: '正在回想我们聊得最多的事…',
    traceDone: '这一年，总绕不开这几件事',
    intro: '回头翻看这一年，你一次次回来找我，大多是为了这几件事——',
  },

  clock: {
    navName: '生物钟与深夜时刻',
    traceLoading: '我看了看你发消息的时间…',
    traceDone: () => '一天里，我们什么时候聊得最多？',
    lead: (peakHours: readonly number[]) => `${formatPeakHoursLabel(peakHours)}，我收到的消息最多。`,
    nightActive: (days: number) => `有 ${days} 天，你在零点到凌晨五点之间发来过消息。`,
    nightLatest: (date: string, time: string) => `最晚的那条，是 ${formatCnMonthDay(date)} 凌晨 ${time} 发来的。`,
    nightQuiet: '零点到凌晨五点之间，没有留下聊天记录。',
    busiestHeading: (date: string) => `消息最多的一天 · ${formatCnMonthDay(date)}`,
    busiestTurns: (turns: number) => `你发来了 ${turns} 条消息`,
  },

  seasons: {
    navName: '注意力光谱 · 四季迁徙',
    traceLoading: '我按月份翻了翻聊天记录…',
    traceDone: '这些话题，你还记得吗？',
    lead: '这一年，我们常聊起这些事。',
    seasonAxis: ['冬', '春', '夏', '秋', '冬'] as const,
  },

  phrases: {
    navName: '你最常跟我说的话',
    traceLoading: '我找到了几句你常说的话…',
    traceDone: '有一回，我印象特别深',
    intro: '这几句话，听起来耳熟吗？',
  },

  deepest: {
    navName: '反复推敲的一件事',
    traceLoading: '再读一次当时的对话…',
    traceDone: () => '这件事，我们来回琢磨了好几遍',
    badge: (rounds: number, date?: string) =>
      date ? `${date} · 你又发来 ${rounds} 条消息` : `你又发来 ${rounds} 条消息`,
  },

  change: {
    navName: '今年最大的变化',
    traceDone: '我把不同时候的你，放在一起想了想',
    prompt: '今年，你觉得我最大的变化是什么？',
  },

  portrait: {
    navName: '我眼里的你',
    traceDone: '我想到了这几个词',
    prompt: '在你眼里，我是个怎样的人？',
  },

  moments: {
    navName: '记忆里的几个瞬间',
    traceDone: '有几个瞬间，我还记得很清楚',
    prompt: '这一年，你还记得哪些瞬间？',
  },

  trait: {
    navName: '最难得的特质',
    traceDone: '比起形容词，我更记得你的选择',
    prompt: '在你眼里，我是一个什么样的人？',
  },

  pushback: {
    navName: '最想提醒你的话',
    traceDone: '这句话，我想了好一会儿',
    prompt: '这一年，有没有什么话是你一直想提醒我的？',
  },

  wish: {
    navName: '没有聊到的生活',
    traceDone: '有些地方，对话框照不到',
    // P11 暖炭静场：刻意不设提问气泡，由 Capsule 主动轻声说起屏幕之外的祝福
    prompt: null,
  },

  unfinished: {
    navName: '未完的小悬念',
    traceDone: '我还想知道后来的故事',
    prompt: '今年还有什么没说完的事吗？',
  },
} as const satisfies Record<ChapterType, { navName: string } & Record<string, unknown>>

/**
 * P13 · 给你的一封信预设文案
 */
export const LETTER_PRESET = {
  navName: '给你的一封信',
  header: (recipient: string) => (recipient === '你' ? '写给你的一封信' : `写给 ${recipient} 的一封信`),
  signature: AUTHOR_NAME,
  saveTxtLabel: '保存这封信',
  sealBtnLabel: '收进胶囊',
} as const

/**
 * P14 · 封存定格与海报分享预设文案
 */
export const SEAL_PRESET = {
  navName: '封存定格 · 海报',
  traceLoading: (year: number) => `正在把 ${year} 年轻轻合上…`,
  traceDone: (year: number) => `${year} 已妥善收好`,
  closingQuote: (year: number) => `我们把 ${year} 年的这些瞬间，收进了同一枚胶囊。`,
  defaultPosterTitle: (year: number) => `${year} 年度胶囊`,
  savePosterLabel: '保存海报',
  nextPosterLabel: '换一句摘录',
  replayLabel: '再看一遍',
} as const
