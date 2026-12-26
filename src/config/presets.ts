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
    navName: '相处刻度 · 12 月节律',
    traceLoading: '正在理顺这一年的来往…',
    traceDone: (peakMonths: readonly number[]) =>
      peakMonths.length
        ? `这一年，你在${formatMonthList(peakMonths)}来得最勤`
        : '这一年的来往节律',
    leadTokens: (activeDays: number): StreamToken[] => [
      '这一年，你有 ',
      { html: `<span class="big-num">${activeDays}</span>`, pause: 160 },
      { html: '<span class="hi">天</span>', pause: 140 },
      { html: '<br>', pause: 160 },
      '打开对话框，',
      '来找过我。',
    ],
    sessionsLabel: (sessions: number) => `一共聊了 ${sessions} 回`,
    streakLabel: (days: number) => `最长连着聊了 ${days} 天`,
    gapLabel: (days: number) => `最久有 ${days} 天没来找我`,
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
    traceLoading: '正在听这一年的作息节律…',
    traceDone: (peakHours: readonly number[]) => `我们最常在${formatPeakHoursLabel(peakHours)}碰面`,
    lead: (peakHours: readonly number[]) => `大多时候，你习惯在${formatPeakHoursLabel(peakHours)}来找我。`,
    nightActive: (days: number) => `也有 ${days} 个深夜，灯还亮着`,
    nightLatest: (date: string, time: string) => `最晚的一次，停在 ${formatCnMonthDay(date)} 的 ${time}`,
    nightQuiet: '零点之后的对话框一直很安静，你把夜晚大多留给了休息。',
    busiestHeading: (date: string) => `特别热闹的一天 · ${formatCnMonthDay(date)}`,
    busiestTurns: (turns: number) => `那天一共说了 ${turns} 句`,
  },

  seasons: {
    navName: '注意力光谱 · 四季迁徙',
    traceLoading: '正在把四季的线索连起来…',
    traceDone: '这一年，你的重心这样走过四季',
    lead: '有些念头暂时退到后面，有些在换季时又回来了。',
    seasonAxis: ['冬', '春', '夏', '秋', '冬'] as const,
  },

  phrases: {
    navName: '你最常跟我说的话',
    traceLoading: '正在翻找你常挂在嘴边的话…',
    traceDone: '有几句话，你一开口我就懂',
    intro: '这一年里，你常常用这几句话，把我拉回你的节奏——',
  },

  deepest: {
    navName: '拉扯最久的话题',
    traceLoading: '正在找我们推敲最久的那一次…',
    traceDone: (rounds: number) => `有一件事，我们前前后后来回了 ${rounds} 轮`,
    badge: (rounds: number, date?: string) =>
      date ? `拉扯最久的一次 · 来回 ${rounds} 轮 · ${date}` : `拉扯最久的一次 · 来回 ${rounds} 轮`,
  },

  change: {
    navName: '今年最大的变化',
    traceDone: '想起两个隔了很久的瞬间',
    prompt: '今年，你觉得我最大的变化是什么？',
  },

  trait: {
    navName: '最难得的特质',
    traceDone: '比起形容词，我更记得你的选择',
    prompt: '在你眼里，我是一个什么样的人？',
  },

  pushback: {
    navName: '最想提醒你的话',
    traceDone: '有一件事，我想认真和你商量一下',
    prompt: '这一年，有没有什么话是你一直想提醒我的？',
  },

  wish: {
    navName: '没有聊到的生活',
    traceDone: '有些地方，对话框照不到',
    // P11 暖炭静场：刻意不设提问气泡，由 Capsule 主动轻声说起屏幕之外的祝福
    prompt: null,
  },

  unfinished: {
    navName: '小悬念与明年期待',
    traceDone: '有几件事，我还等着听下文',
    prompt: '今年还有什么没说完的事吗？明年呢？',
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
  closingQuote: (year: number) =>
    `愿你在 ${year + 1} 年，也常有一些不急着赶路的好时光。`,
  defaultPosterTitle: (year: number) => `${year} 年度胶囊`,
  savePosterLabel: '保存海报',
  nextPosterLabel: '换一句摘录',
  replayLabel: '再看一遍',
} as const
