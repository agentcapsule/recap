// @ts-check
// Shared by the web model and the standalone Skill. No Node or browser dependencies.
export const MAX_BYTES = 256 * 1024
export const MAX_FRAGMENT = 384 * 1024
export const FRAGMENT_PREFIX = '#v3:'

/**
 * Cross-field checks that cannot be expressed in plain JSON Schema.
 * @param {import('../../../src/model').Capsule} doc
 */
export function reportIssues(doc) {
  /** @type {{ path: (string | number)[], message: string }[]} */
  const issues = []

  if (doc.observed && doc.observed.first > doc.observed.last) {
    issues.push({ path: ['observed'], message: '可见范围起始日期不能晚于结束日期' })
  }

  if (doc.opening?.highlight && !doc.opening.quote.includes(doc.opening.highlight)) {
    issues.push({
      path: ['opening', 'highlight'],
      message: 'opening.highlight 必须逐字出现在 opening.quote 中',
    })
  }

  if (doc.rhythm) {
    let sum = 0
    for (const days of doc.rhythm.monthDays) sum += days ?? 0
    if (sum !== doc.rhythm.activeDays) {
      issues.push({
        path: ['rhythm', 'monthDays'],
        message: `各月活跃天数之和（${sum}）与 activeDays（${doc.rhythm.activeDays}）不一致`,
      })
    }
    if (doc.rhythm.streak && doc.rhythm.streak.start > doc.rhythm.streak.end) {
      issues.push({ path: ['rhythm', 'streak'], message: '连续天数起始日期不能晚于结束日期' })
    }
    if (doc.rhythm.gap && doc.rhythm.gap.after >= doc.rhythm.gap.before) {
      issues.push({ path: ['rhythm', 'gap'], message: '间隔起止日期顺序无效' })
    }
  }

  if (doc.clock) {
    if (!doc.clock.hours.some(n => n > 0)) {
      issues.push({ path: ['clock', 'hours'], message: '24 小时分布总计至少应有 1 条发言' })
    }
    if ((doc.clock.night.days === 0) !== (doc.clock.night.latest === null)) {
      issues.push({ path: ['clock', 'night'], message: '深夜活跃天数与最晚时刻状态不一致' })
    }
  }

  if (doc.tracks?.accent && !doc.tracks.later.includes(doc.tracks.accent)) {
    issues.push({
      path: ['tracks', 'accent'],
      message: 'tracks.accent 必须逐字出现在 tracks.later 中',
    })
  }

  if (doc.phrases) {
    for (const [i, item] of doc.phrases.items.entries()) {
      if (item.highlight && !item.text.includes(item.highlight)) {
        issues.push({
          path: ['phrases', 'items', i, 'highlight'],
          message: `phrases.items[${i}].highlight 必须逐字出现在对应 text 中`,
        })
      }
    }
    if (doc.phrases.emphasis && !doc.phrases.note.includes(doc.phrases.emphasis)) {
      issues.push({
        path: ['phrases', 'emphasis'],
        message: 'phrases.emphasis 必须逐字出现在 phrases.note 中',
      })
    }
  }

  if (doc.project) {
    for (const [i, stage] of doc.project.stages.entries()) {
      if (stage.highlight && !stage.text.includes(stage.highlight)) {
        issues.push({
          path: ['project', 'stages', i, 'highlight'],
          message: `project.stages[${i}].highlight 必须逐字出现在对应 text 中`,
        })
      }
    }
  }

  if (doc.shift?.after.highlight && !doc.shift.after.quote.includes(doc.shift.after.highlight)) {
    issues.push({
      path: ['shift', 'after', 'highlight'],
      message: 'shift.after.highlight 必须逐字出现在 shift.after.quote 中',
    })
  }

  if (doc.portrait) {
    const labels = new Map()
    for (const [i, tag] of doc.portrait.tags.entries()) {
      const label = tag.label.trim().toUpperCase()
      const field = ['portrait', 'tags', i, 'label']
      if (labels.has(label)) {
        issues.push({ path: field, message: `形容词与 tags[${labels.get(label)}].label 重复` })
      } else {
        labels.set(label, i)
      }
      if (/^[EI][NS][TF][JP]$/.test(label)) {
        issues.push({ path: field, message: 'MBTI 猜测请放在单独的 mbti 字段' })
      }
    }
  }

  if (doc.letter?.emphasis) {
    const paragraphs = doc.letter.paragraphs
    const used = new Set()
    let hasFullLine = false
    for (const [i, text] of doc.letter.emphasis.entries()) {
      const path = ['letter', 'emphasis', i]
      if (/[\r\n]/.test(text)) {
        issues.push({ path, message: 'emphasis 须为单行原文，不可跨行' })
        continue
      }
      const matches = paragraphs.filter(p => p.includes(text))
      const p = matches[0]
      if (
        matches.length !== 1 ||
        p.indexOf(text) !== p.lastIndexOf(text) ||
        /^(?:\*\*\*$|> |\*\*.+\*\*$)/.test(p)
      ) {
        issues.push({ path, message: 'letter.emphasis 必须在普通正文中恰好出现一次' })
        continue
      }
      if (used.has(p)) {
        issues.push({ path, message: 'letter.emphasis 每段至多一处' })
        continue
      }
      used.add(p)
      if (text === p) {
        if (hasFullLine) {
          issues.push({ path, message: 'letter.emphasis 整封信至多一个完整短段' })
        }
        hasFullLine = true
      }
    }
  }

  return issues
}
