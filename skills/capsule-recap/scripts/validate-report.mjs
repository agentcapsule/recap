import { readFileSync } from 'node:fs'
import { MAX_BYTES, reportIssues } from './report-rules.mjs'

const schema = JSON.parse(readFileSync(new URL('../references/capsule-v3.schema.json', import.meta.url), 'utf8'))

export function checkSize(json) {
  if (Buffer.byteLength(json) > MAX_BYTES) throw Error('报告超过网页的 256 KiB 限制')
}

function fieldName(path) {
  return path.map(key => typeof key === 'number' ? '[' + key + ']' : '.' + key).join('').slice(1) || 'report'
}

function invalid(path, message) {
  throw Error(`Capsule v3 校验失败：${fieldName(path)}：${message}`)
}

function checkShape(rule, value, path) {
  if (rule.anyOf) {
    if (value === null && rule.anyOf.some(choice => choice.type === 'null')) return
    const branch = rule.anyOf.find(choice => choice.type !== 'null')
    if (!branch) invalid(path, '不支持的联合类型')
    return checkShape(branch, value, path)
  }
  if ('const' in rule) {
    if (value !== rule.const) invalid(path, '应为 ' + rule.const)
    return
  }
  switch (rule.type) {
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path, '应为对象')
      for (const key of rule.required ?? [])
        if (!Object.hasOwn(value, key)) invalid([...path, key], '缺少必填字段')
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(rule.properties ?? {}, key)) invalid([...path, key], '不允许额外字段')
        checkShape(rule.properties[key], value[key], [...path, key])
      }
      break
    }
    case 'array': {
      if (!Array.isArray(value)) invalid(path, '应为数组')
      const min = rule.minItems ?? 0
      const max = rule.maxItems ?? Infinity
      if (value.length < min || value.length > max)
        invalid(path, `应为包含 ${min} 至 ${max} 项的数组`)
      if (Array.isArray(rule.prefixItems)) {
        rule.prefixItems.forEach((itemRule, i) => {
          if (i < value.length) checkShape(itemRule, value[i], [...path, i])
        })
      } else if (rule.items) {
        value.forEach((item, i) => checkShape(rule.items, item, [...path, i]))
      }
      break
    }
    case 'string': {
      if (typeof value !== 'string') invalid(path, '应为字符串')
      if (rule.pattern && !new RegExp(rule.pattern).test(value)) invalid(path, '格式不正确')
      const length = value.trim().length
      const min = rule.minLength ?? 0
      const max = rule.maxLength ?? Infinity
      if (length < min || length > max)
        invalid(path, `去掉首尾空白后须为 ${min} 至 ${max} 字`)
      break
    }
    case 'integer': {
      const min = rule.minimum ?? -Infinity
      const max = rule.maximum ?? Infinity
      if (!Number.isSafeInteger(value) || value < min || value > max)
        invalid(path, `须为 ${min} 至 ${max} 之间的整数`)
      break
    }
    case 'number': {
      const min = rule.minimum ?? -Infinity
      const max = rule.maximum ?? Infinity
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
        invalid(path, `须为 ${min} 至 ${max} 之间的数字`)
      break
    }
    case 'boolean': {
      if (typeof value !== 'boolean') invalid(path, '应为布尔值')
      break
    }
    default:
      invalid(path, '不支持的校验类型')
  }
}

export function validateReport(report) {
  checkShape(schema, report, [])
  const issues = reportIssues(report)
  if (issues.length) {
    const problems = issues.map(({ path, message }) => `${fieldName(path)}：${message}`)
    throw Error('Capsule v3 校验失败：' + problems.join('\n'))
  }
  return report
}
