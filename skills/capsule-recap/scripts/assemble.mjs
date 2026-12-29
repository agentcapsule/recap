import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { history } from './history.mjs'
import { isMain } from './is-main.mjs'
import { checkSize, validateReport } from './validate-report.mjs'

const json = path => JSON.parse(readFileSync(path, 'utf8'))
const defaultOrder = new URL('../order.json', import.meta.url)

function expectedMonthDays(facts) {
  if (!facts.first || !facts.last) return Array(12).fill(null)
  const firstMonth = Number(facts.first.slice(5, 7))
  const lastMonth = Number(facts.last.slice(5, 7))
  return facts.months.map(({ month, days }) =>
    month < firstMonth || month > lastMonth ? null : days,
  )
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function verifyStats(id, body, facts) {
  if (id === 'rhythm') {
    if (body.activeDays !== facts.activeDays) throw Error('rhythm.activeDays 与统计不符')
    if (body.sessions !== facts.sessions) throw Error('rhythm.sessions 与统计不符')
    if (body.turns !== undefined && body.turns !== facts.turns)
      throw Error('rhythm.turns 与统计不符')
    if (!sameJson(body.streak, facts.streak)) throw Error('rhythm.streak 与统计不符')
    if (!sameJson(body.gap, facts.gap)) throw Error('rhythm.gap 与统计不符')
    if (!sameJson(body.monthDays, expectedMonthDays(facts)))
      throw Error('rhythm.monthDays 与统计或覆盖范围不符')
  } else if (id === 'clock') {
    if (!sameJson(body.hours, facts.hours)) throw Error('clock.hours 与统计不符')
    if (body.night?.days !== facts.nightDays) throw Error('clock.night.days 与统计不符')
    const expectedLatest = facts.latestNight
      ? { date: facts.latestNight.at.slice(0, 10), time: facts.latestNight.at.slice(11, 16) }
      : null
    if (!sameJson(body.night?.latest, expectedLatest))
      throw Error('clock.night.latest 与统计不符')
    if (body.busiestDay !== null) {
      if (
        !facts.busiestDay ||
        body.busiestDay.date !== facts.busiestDay.day ||
        body.busiestDay.turns !== facts.busiestDay.turns
      )
        throw Error('clock.busiestDay 与统计不符')
    }
  }
}

function verifyEmphasis(id, body) {
  if (body.emphasis === undefined) return
  const paragraphs = id === 'phrases' ? [body.note] : body.paragraphs
  if (!['phrases', 'deepest', 'change', 'pushback', 'letter'].includes(id) ||
      !Array.isArray(paragraphs) || !Array.isArray(body.emphasis) ||
      !body.emphasis.length || body.emphasis.length > 2)
    throw Error(id + ' 的 emphasis 需要 1 至 2 处正文摘录')

  const used = new Set()
  let hasLine = false
  for (const text of body.emphasis) {
    if (typeof text !== 'string' || !text || text !== text.trim() || text.length > 36 || /[\r\n]/.test(text))
      throw Error(id + ' 的 emphasis 必须是 36 字以内的单行原文')
    const matches = paragraphs.filter(p => typeof p === 'string' && p.includes(text))
    const p = matches[0]
    if (matches.length !== 1 || p.indexOf(text) !== p.lastIndexOf(text) ||
        (id === 'letter' && /^(?:\*\*\*$|> |\*\*.+\*\*$)/.test(p)))
      throw Error(id + ' 的 emphasis 必须在普通正文中恰好出现一次')
    if (used.has(p)) throw Error(id + ' 的 emphasis 每段至多一处')
    used.add(p)
    if (text === p) {
      if (hasLine) throw Error(id + ' 的 emphasis 每页至多一个完整短段')
      hasLine = true
    }
  }
}

export function assemble(meta, order, load, evidence) {
  const messages = new Map(evidence.turns.map(t => [t.ref, t]))
  const modules = order.sections.flatMap(s => s.modules)
  const ids = [...modules, order.letter]
  if (new Set(ids).size !== ids.length || ids.some(id => !/^[a-z][a-z0-9-]*$/.test(id)))
    throw Error('模块 ID 重复或无效')

  function read(id) {
    const { skip, refs, body, data } = load(id)
    if (skip && !body && id !== order.letter) return null
    if (!body || !Array.isArray(refs) || !refs.length)
      throw Error(id + ' 缺少正文或证据')
    for (const ref of refs) {
      if (messages.has(ref)) continue
      if (ref.startsWith('facts.') && Object.hasOwn(evidence.facts, ref.slice(6))) continue
      throw Error(id + ' 的证据不存在：' + ref)
    }
    if (id === order.letter) {
      if ('type' in body || 'signature' in body)
        throw Error('letter 不应包含 type 或 signature')
    } else {
      if (body.type !== id) throw Error(id + ' 的 body.type 必须为 ' + id)
      verifyStats(id, body, evidence.facts)
      const cited = ref => refs.includes(ref) && messages.get(ref)
      const spansSessions = turns => new Set(turns.map(t => t.session)).size >= 2
      if (id === 'change') {
        const earlier = data?.earlierRefs
        const later = data?.laterRefs
        if (![earlier, later].every(group => Array.isArray(group) && group.length && group.every(cited)))
          throw Error('change 需要在 earlierRefs 和 laterRefs 中分别列出前后依据')
        const before = earlier.map(cited)
        const after = later.map(cited)
        if (!spansSessions([...before, ...after]))
          throw Error('change 的前后依据至少需要两个独立会话')
        if (Math.max(...before.map(t => t.time)) >= Math.min(...after.map(t => t.time)))
          throw Error('change 的前组依据必须早于后组')
      } else if (id === 'pushback') {
        if (!spansSessions(refs.map(ref => messages.get(ref)).filter(Boolean)))
          throw Error('pushback 至少需要两个独立会话的证据')
      } else if (id === 'portrait') {
        const groups = data?.tagRefs
        if (!Array.isArray(body.tags) || !Array.isArray(groups) ||
            groups.length !== body.tags.length + Number(!!body.mbti))
          throw Error('portrait 的每个标签都需要对应的 tagRefs')
        for (const group of groups) {
          if (!Array.isArray(group) || !group.every(cited) || !spansSessions(group.map(cited)))
            throw Error('portrait 的每个标签至少需要两个独立会话的证据')
        }
      } else if (id === 'deepest') {
        const first = cited(data?.initialRef)
        const followups = data?.followupRefs
        if (!first || !Array.isArray(followups) || followups.length !== body.rounds)
          throw Error('deepest 的轮数必须等于实际跟进数')
        let last = first
        for (const ref of followups) {
          const turn = cited(ref)
          if (!turn || turn.session !== first.session || turn.time <= last.time)
            throw Error('deepest 跟进必须来自同一会话且按时间递增')
          last = turn
        }
      }
    }
    verifyEmphasis(id, body)
    return body
  }

  const chapters = modules.map(read).filter(Boolean)
  if (!chapters.length || chapters.length > 11) throw Error('需要 1 至 11 个章节')

  const report = { version: 2, year: meta.year }
  if (typeof meta.recipient === 'string' && meta.recipient.trim()) {
    report.recipient = meta.recipient.trim()
  } else if (meta.recipient?.name) {
    report.recipient = meta.recipient.name.trim()
  }
  if (evidence.facts.first && evidence.facts.last) {
    report.observed = { first: evidence.facts.first, last: evidence.facts.last }
  }
  report.chapters = chapters
  report.letter = read(order.letter)
  if (Array.isArray(meta.posters) && meta.posters.length) {
    report.posters = meta.posters.map(p => (typeof p === 'string' ? p : p.text))
  }
  return validateReport(report)
}

function main() {
  const [dir, source, order] = process.argv.slice(2)
  if (!dir || !source) throw Error('assemble.mjs <工作目录> <导出目录> [顺序文件]')
  const meta = json(join(dir, 'meta.json'))
  const factsFile = join(dir, 'facts.json')
  const prepared = existsSync(factsFile) ? json(factsFile) : undefined
  const evidence = history(source, meta.year, meta.zone, prepared)
  const report = assemble(meta, json(order ?? defaultOrder), id => json(join(dir, id + '.json')), evidence)
  const output = join(dir, 'report.json')
  const contents = JSON.stringify(report, null, 2) + '\n'
  checkSize(contents)
  writeFileSync(output, contents, { mode: 0o600, flag: 'wx' })
  console.log(output + ' · ' + report.chapters.length + ' 个章节 + 信件')
}

if (isMain(import.meta)) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
