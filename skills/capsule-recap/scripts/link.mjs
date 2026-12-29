import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { isMain } from './is-main.mjs'
import { FRAGMENT_PREFIX, MAX_FRAGMENT } from './report-rules.mjs'
import { checkSize, validateReport } from './validate-report.mjs'

function parseReport(json) {
  checkSize(json)
  let report
  try {
    report = JSON.parse(json)
  } catch {
    throw Error('无法解析报告 JSON')
  }
  return validateReport(report)
}

function encodeLink(report) {
  const json = JSON.stringify(report)
  checkSize(json)
  const payload = gzipSync(json, { level: 9 }).toString('base64url')
  const fragment = FRAGMENT_PREFIX + payload
  if (fragment.length > MAX_FRAGMENT) throw Error('链接超过网页长度限制')
  return 'https://recap.agent-capsule.ai/' + fragment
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
