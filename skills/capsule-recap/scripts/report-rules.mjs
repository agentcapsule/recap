// @ts-check
// Shared by the web model and the standalone Skill. No Node or browser dependencies.
export const MAX_BYTES = 256 * 1024
export const MAX_FRAGMENT = 384 * 1024
export const FRAGMENT_PREFIX = '#v2:'

/** Cross-field checks that cannot be exported in the generated JSON Schema.
 * @param {import('../../../src/model').Capsule} doc
 */
export function reportIssues(doc) {
  /** @type {{ path: (string | number)[], message: string }[]} */
  const issues = []
  if (doc.observed && doc.observed.first > doc.observed.last)
    issues.push({ path: ['observed'], message: '可见范围起始日期不能晚于结束日期' })

  const seen = new Set()
  for (const [idx, ch] of doc.chapters.entries()) {
    const path = ['chapters', idx]
    if (seen.has(ch.type))
      issues.push({ path: [...path, 'type'], message: '章节类型重复：' + ch.type })
    seen.add(ch.type)

    if (ch.type === 'rhythm') {
      let sum = 0
      for (const days of ch.monthDays) sum += days ?? 0
      if (sum !== ch.activeDays)
        issues.push({
          path: [...path, 'monthDays'],
          message: `各月活跃天数之和（${sum}）与 activeDays（${ch.activeDays}）不一致`,
        })
      if (ch.streak && ch.streak.start > ch.streak.end)
        issues.push({ path: [...path, 'streak'], message: '连续天数起始日期不能晚于结束日期' })
      if (ch.gap && ch.gap.after >= ch.gap.before)
        issues.push({ path: [...path, 'gap'], message: '间隔起止日期顺序无效' })
    } else if (ch.type === 'clock') {
      if (!ch.hours.some(n => n > 0))
        issues.push({ path: [...path, 'hours'], message: '24 小时分布总计至少应有 1 条发言' })
      if ((ch.night.days === 0) !== (ch.night.latest === null))
        issues.push({ path: [...path, 'night'], message: '深夜活跃天数与最晚时刻状态不一致' })
    } else if (ch.type === 'portrait') {
      const labels = new Map()
      for (const [i, tag] of ch.tags.entries()) {
        const label = tag.label.trim().toUpperCase()
        const field = [...path, 'tags', i, 'label']
        if (labels.has(label))
          issues.push({ path: field, message: `形容词与 tags[${labels.get(label)}].label 重复` })
        else labels.set(label, i)
        if (/^[EI][NS][TF][JP]$/.test(label))
          issues.push({ path: field, message: 'MBTI 猜测请放在单独的 mbti 字段' })
      }
    } else if (ch.type === 'seasons') {
      for (const [s, series] of ch.series.entries()) {
        for (let m = 1; m < series.months.length; m++) {
          if (series.months[m] <= series.months[m - 1])
            issues.push({
              path: [...path, 'series', s, 'months', m],
              message: '主题活跃月份须按升序排列且不可重复',
            })
        }
      }
    }
  }
  return issues
}
