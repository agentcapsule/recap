import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { history } from './history.mjs'

const json = path => JSON.parse(readFileSync(path, 'utf8'))
const defaultOrder = new URL('../order.json', import.meta.url)

export function assemble(meta, order, load, evidence) {
  const messages = new Map(evidence.turns.map(t => [t.ref, t.text]))
  const modules = order.sections.flatMap(s => s.modules)
  const ids = [...modules, order.letter]
  if (new Set(ids).size !== ids.length || ids.some(id => !/^[a-z][a-z0-9-]*$/.test(id)))
    throw Error('模块 ID 重复或无效')

  function read(id) {
    const { skip, refs, body } = load(id)
    if (skip && !body && id !== order.letter) return null
    if (!body || !Array.isArray(refs) || !refs.length)
      throw Error(id + ' 缺少正文或证据')
    for (const ref of refs) {
      if (messages.has(ref)) continue
      if (ref.startsWith('facts.') && Object.hasOwn(evidence.facts, ref.slice(6))) continue
      throw Error(id + ' 的证据不存在：' + ref)
    }
    if (body.type === 'quote' && !refs.some(ref => messages.get(ref)?.includes(body.quote)))
      throw Error(id + ' 的引语不是所引用户消息的连续原文')
    return body
  }

  const chapters = modules.map(read).filter(Boolean)
  if (!chapters.length || chapters.length > 24) throw Error('需要 1 至 24 个章节')
  const { year, recipient, author, appearance, cover, posters } = meta
  return {
    version: 1, locale: 'zh-CN', year, recipient, author, appearance, cover,
    chapters, letter: read(order.letter), posters,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [dir, source, order] = process.argv.slice(2)
  if (!dir || !source) throw Error('assemble.mjs <工作目录> <导出目录> [顺序文件]')
  const meta = json(join(dir, 'meta.json'))
  const evidence = history(source, meta.year, meta.zone)
  const report = assemble(meta, json(order ?? defaultOrder), id => json(join(dir, id + '.json')), evidence)
  const output = join(dir, 'report.json')
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  console.log(output + ' · ' + report.chapters.length + ' 个章节 + 信件')
}
