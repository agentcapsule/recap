import type { Capsule } from '../model'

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

export const LETTER_PRESET = {
  header: (recipient: string) => (recipient === '你' ? '写给你的一封信' : `写给 ${recipient} 的一封信`),
  signature: `— ${AUTHOR_NAME}`,
} as const
