import { readFileSync } from 'node:fs'
import { MAX_BYTES, reportIssues } from './report-rules.mjs'

const schema = JSON.parse(readFileSync(new URL('../references/capsule-v2.schema.json', import.meta.url), 'utf8'))

export function checkSize(json) {
  if (Buffer.byteLength(json) > MAX_BYTES) throw Error('报告超过网页的 256 KiB 限制')
}

function fieldName(path) {
  return path.map(key => typeof key === 'number' ? '[' + key + ']' : '.' + key).join('').slice(1) || 'report'
}

function invalid(path, message) {
  throw Error(`Capsule v2 校验失败：${fieldName(path)}：${message}`)
}

// The standalone Skill uses the JSON Schema exported from Zod. Its only unions
// are chapters discriminated by type and nullable fields.
function checkShape(rule, value, path) {
  if (rule.oneOf) {
    const chapter = rule.oneOf.find(choice => choice.properties.type.const === value?.type)
    if (!chapter) invalid([...path, 'type'], '未知章节类型')
    return checkShape(chapter, value, path)
  }
  if (rule.anyOf) {
    if (value === null && rule.anyOf.some(choice => choice.type === 'null')) return
    return checkShape(rule.anyOf.find(choice => choice.type !== 'null'), value, path)
  }
  if ('const' in rule) {
    if (value !== rule.const) invalid(path, '应为 ' + rule.const)
    return
  }
  switch (rule.type) {
    case 'object':
      if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path, '应为对象')
      for (const key of rule.required)
        if (!Object.hasOwn(value, key)) invalid([...path, key], '缺少必填字段')
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(rule.properties, key)) invalid([...path, key], '不允许额外字段')
        checkShape(rule.properties[key], value[key], [...path, key])
      }
      break
    case 'array':
      if (!Array.isArray(value) || value.length < (rule.minItems ?? 0) || value.length > rule.maxItems)
        invalid(path, `应为包含 ${rule.minItems ?? 0} 至 ${rule.maxItems} 项的数组`)
      value.forEach((item, i) => checkShape(rule.items, item, [...path, i]))
      break
    case 'string':
      if (typeof value !== 'string') invalid(path, '应为字符串')
      if (rule.pattern && !new RegExp(rule.pattern).test(value)) invalid(path, '格式不正确')
      // The web model trims short text before checking its length, not dates or codes.
      const length = value.trim().length
      if (length < rule.minLength || length > rule.maxLength)
        invalid(path, `去掉首尾空白后须为 ${rule.minLength} 至 ${rule.maxLength} 字`)
      break
    case 'integer':
      if (!Number.isSafeInteger(value) || value < rule.minimum || value > rule.maximum)
        invalid(path, `须为 ${rule.minimum} 至 ${rule.maximum} 之间的整数`)
      break
    default:
      invalid(path, '不支持的校验类型')
  }
}

export function validateReport(report) {
  checkShape(schema, report, [])
  const issues = reportIssues(report)
  if (issues.length) {
    const problems = issues.map(({ path, message }) => {
      const section = path[0] === 'chapters' ? report.chapters[path[1]].type : 'report'
      return `${section} · ${fieldName(path)}：${message}`
    })
    throw Error('Capsule v2 校验失败：' + problems.join('\n'))
  }
  return report
}
