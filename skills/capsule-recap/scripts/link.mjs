import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { isMain } from './is-main.mjs'

const schema = JSON.parse(readFileSync(new URL('../references/capsule-v2.schema.json', import.meta.url), 'utf8'))
const maxBytes = 256 * 1024

// A standalone Skill has no frontend dependencies. Check the bundled v2 schema
// before putting any data in a URL, including rejecting private draft fields.
function matches(rule, value) {
  if (rule.oneOf) return rule.oneOf.filter(choice => matches(choice, value)).length === 1
  if (rule.anyOf) return rule.anyOf.some(choice => matches(choice, value))
  if ('const' in rule) return value === rule.const
  switch (rule.type) {
    case 'object':
      return value !== null && typeof value === 'object' && !Array.isArray(value) &&
        rule.required.every(key => Object.hasOwn(value, key)) &&
        Object.keys(value).every(key => Object.hasOwn(rule.properties, key) && matches(rule.properties[key], value[key]))
    case 'array':
      return Array.isArray(value) && value.length >= (rule.minItems ?? 0) && value.length <= rule.maxItems &&
        value.every(item => matches(rule.items, item))
    case 'string':
      return typeof value === 'string' && value.trim().length >= (rule.minLength ?? 0) &&
        value.length <= (rule.maxLength ?? Infinity) && (!rule.pattern || new RegExp(rule.pattern).test(value))
    case 'integer':
      return Number.isSafeInteger(value) && value >= rule.minimum && value <= rule.maximum
    case 'null':
      return value === null
    default:
      return false
  }
}

function parseReport(json) {
  if (Buffer.byteLength(json) > maxBytes) throw Error('报告超过网页的 256 KiB 限制')
  let report
  try {
    report = JSON.parse(json)
  } catch {
    throw Error('无法解析报告 JSON')
  }
  if (!matches(schema, report)) throw Error('请选择符合 Capsule v2 格式的完整报告，不要使用快照或审校片段')
  if (new Set(report.chapters.map(ch => ch.type)).size !== report.chapters.length)
    throw Error('章节类型重复')
  return report
}

function encodeLink(report) {
  const payload = gzipSync(JSON.stringify(report), { level: 9 }).toString('base64url')
  return 'https://recap.agent-capsule.ai/#v2:' + payload
}

export function reportLink(json) {
  return encodeLink(parseReport(json))
}

function fileTarget(path) {
  const target = path.split(sep).join('/').replace(/[<>%?#\r\n\\]/g, encodeURIComponent)
  return '<' + target + '>'
}

export function reportReply(file) {
  const path = resolve(file)
  const report = parseReport(readFileSync(path, 'utf8'))
  const link = encodeLink(report)
  const txt = join(dirname(path), 'link.txt')
  try {
    writeFileSync(txt, link + '\n', { mode: 0o600, flag: 'wx' })
  } catch (error) {
    // Repeating delivery is safe only if the saved link still describes this report.
    if (error.code !== 'EEXIST' || !lstatSync(txt).isFile() || readFileSync(txt, 'utf8') !== link + '\n')
      throw error
  }
  const title = `点击打开我的 ${report.year} 年度胶囊`
  return [
    `1. [${title}]`,
    `2. [查看完整网址（TXT）](${fileTarget(txt)})`,
    `3. [获取可导入的报告（JSON）](${fileTarget(path)})`,
    '',
    `[${title}]: ${link}`,
  ].join('\n')
}

if (isMain(import.meta)) {
  try {
    const [file, flag] = process.argv.slice(2)
    if (!file || process.argv.length > 4 || ![undefined, '--save', '--reply'].includes(flag))
      throw Error('用法：node link.mjs <report.json> [--save | --reply]')
    if (flag === '--reply') {
      console.log(reportReply(file))
    } else {
      const link = reportLink(readFileSync(file, 'utf8'))
      if (flag === '--save')
        writeFileSync(join(dirname(file), 'link.txt'), link + '\n', { mode: 0o600, flag: 'wx' })
      console.log(link)
    }
  } catch (error) {
    console.error(error.code === 'EEXIST' ? 'link.txt 已存在，未覆盖。请先另存旧文件或不加 --save。' : error.message)
    process.exitCode = 1
  }
}
