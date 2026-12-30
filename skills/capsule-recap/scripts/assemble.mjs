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

function cleanText(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length ? trimmed : undefined
}

function assertCleanObject(id, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw Error(id + ' 必须是 JSON 对象')
  if ('refs' in raw || 'body' in raw || 'data' in raw)
    throw Error(id + ' 请直接输出语义字段，不要使用旧版 refs / data / body 包装')
}

function buildOpening(draft, facts) {
  assertCleanObject('opening', draft)
  const defaultFirstDate = facts.firstTurn?.date ?? facts.first
  if (draft.firstDate !== undefined) {
    if (typeof draft.firstDate !== 'string')
      throw Error('opening.firstDate 格式不正确')
    const d = draft.firstDate.trim()
    if (facts.first && facts.last && (d < facts.first || d > facts.last))
      throw Error('opening.firstDate 超出统计可见日期范围')
    return { ...draft, firstDate: d }
  }
  return {
    ...(defaultFirstDate ? { firstDate: defaultFirstDate } : {}),
    ...draft,
  }
}

function buildRhythm(draft, facts) {
  assertCleanObject('rhythm', draft)
  if (!facts.activeDays) throw Error('没有可用活跃日，rhythm 应输出 {"skip":"无有效对话"}')
  const monthDays = expectedMonthDays(facts)
  if (draft.activeDays !== undefined && draft.activeDays !== facts.activeDays)
    throw Error('rhythm.activeDays 与统计不符')
  if (draft.sessions !== undefined && draft.sessions !== facts.sessions)
    throw Error('rhythm.sessions 与统计不符')
  if (draft.turns !== undefined && draft.turns !== facts.turns)
    throw Error('rhythm.turns 与统计不符')
  if (draft.streak !== undefined && !sameJson(draft.streak, facts.streak))
    throw Error('rhythm.streak 与统计不符')
  if (draft.gap !== undefined && !sameJson(draft.gap, facts.gap))
    throw Error('rhythm.gap 与统计不符')
  if (draft.monthDays !== undefined && !sameJson(draft.monthDays, monthDays))
    throw Error('rhythm.monthDays 与统计或覆盖范围不符')

  const out = {
    activeDays: facts.activeDays,
    sessions: facts.sessions,
    turns: facts.turns,
    streak: facts.streak,
    gap: facts.gap,
    monthDays,
  }
  const note = cleanText(draft.note)
  if (note) out.note = note
  return out
}

function buildClock(draft, facts) {
  assertCleanObject('clock', draft)
  if (!facts.hours?.some(n => n > 0))
    throw Error('没有带具体时刻的对话，clock 应输出 {"skip":"缺少具体时刻记录"}')

  if (draft.hours !== undefined && !sameJson(draft.hours, facts.hours))
    throw Error('clock.hours 与统计不符')

  const expectedLatest = facts.latestNight
    ? {
        date: facts.latestNight.at.slice(0, 10),
        time: facts.latestNight.at.slice(11, 16),
      }
    : null

  if (draft.night !== undefined) {
    if (draft.night?.days !== facts.nightDays)
      throw Error('clock.night.days 与统计不符')
    if ((draft.night?.latest === null) !== (expectedLatest === null))
      throw Error('clock.night.latest 与统计不符')
    if (expectedLatest && draft.night?.latest) {
      if (
        draft.night.latest.date !== expectedLatest.date ||
        draft.night.latest.time !== expectedLatest.time
      )
        throw Error('clock.night.latest 日期或时刻与统计不符')
    }
  }

  const nightStory = cleanText(draft.nightStory ?? draft.night?.latest?.story)
  const night = {
    days: facts.nightDays,
    latest: expectedLatest
      ? {
          ...expectedLatest,
          ...(nightStory ? { story: nightStory } : {}),
        }
      : null,
  }

  let busiestDay = null
  if (draft.busiestDay === null) {
    busiestDay = null
  } else {
    if (draft.busiestDay !== undefined) {
      if (
        !facts.busiestDay ||
        (draft.busiestDay.date !== undefined && draft.busiestDay.date !== facts.busiestDay.day) ||
        (draft.busiestDay.turns !== undefined && draft.busiestDay.turns !== facts.busiestDay.turns)
      ) {
        throw Error('clock.busiestDay 与统计不符')
      }
    }
    if (facts.busiestDay) {
      busiestDay = {
        date: facts.busiestDay.day,
        turns: facts.busiestDay.turns,
      }
    }
  }

  const out = {
    hours: facts.hours,
    night,
    busiestDay,
  }
  if (draft.bands && typeof draft.bands === 'object') {
    const bands = {}
    for (const k of ['peak', 'morning', 'afternoon', 'evening']) {
      const val = cleanText(draft.bands[k])
      if (val) bands[k] = val
    }
    if (Object.keys(bands).length) out.bands = bands
  }
  return out
}

function buildLetter(draft) {
  assertCleanObject('letter', draft)
  return draft
}

export function assemble(meta, order, load, evidence) {
  const { facts } = evidence
  const modules = order.modules
  if (!Array.isArray(modules) || !modules.includes('letter'))
    throw Error('order.json 必须包含 modules 数组且包含 letter')

  const report = { version: 3, year: meta.year }
  const recipient = typeof meta.recipient === 'string'
    ? cleanText(meta.recipient)
    : cleanText(meta.recipient?.name)
  if (recipient) report.recipient = recipient

  if (facts.first && facts.last) {
    report.observed = { first: facts.first, last: facts.last }
  }
  if (facts.tools?.length || facts.deviceCount > 0) {
    report.sources = {
      tools: facts.tools ?? [],
      ...(facts.deviceCount > 0 ? { deviceCount: facts.deviceCount } : {}),
    }
  }

  for (const id of modules) {
    const raw = load(id)
    if (raw === null) {
      if (id === 'letter') throw Error('缺少必需的 letter.json')
      continue
    }
    assertCleanObject(id, raw)
    if (typeof raw.skip === 'string' && Object.keys(raw).length === 1) {
      if (id === 'letter') throw Error('letter 不可跳过')
      continue
    }

    if (id === 'opening') report.opening = buildOpening(raw, facts)
    else if (id === 'rhythm') report.rhythm = buildRhythm(raw, facts)
    else if (id === 'clock') report.clock = buildClock(raw, facts)
    else if (id === 'letter') report.letter = buildLetter(raw)
    else if (['tracks', 'phrases', 'project', 'shift', 'portrait', 'seal'].includes(id)) {
      report[id] = raw
    } else {
      throw Error('未知模块：' + id)
    }
  }

  if (!report.seal && meta.seal && typeof meta.seal === 'object') {
    const seal = {}
    const sampleNote = cleanText(meta.seal.sampleNote)
    const posterQuote = cleanText(meta.seal.posterQuote)
    if (sampleNote) seal.sampleNote = sampleNote
    if (posterQuote) seal.posterQuote = posterQuote
    if (Object.keys(seal).length) report.seal = seal
  }

  return validateReport(report)
}

function main() {
  const [dir, source, orderPath] = process.argv.slice(2)
  if (!dir || !source) throw Error('assemble.mjs <工作目录> <导出目录> [顺序文件]')
  const meta = json(join(dir, 'meta.json'))
  const factsFile = join(dir, 'facts.json')
  const prepared = existsSync(factsFile) ? json(factsFile) : undefined
  const scope = {
    source: meta.source ?? meta.sources ?? prepared?.coverage?.scope?.sources,
    harness: meta.harness ?? meta.harnesses ?? prepared?.coverage?.scope?.harnesses,
  }
  const evidence = history(source, meta.year, meta.zone, prepared, scope)
  const order = json(orderPath ?? defaultOrder)
  const load = id => {
    const file = join(dir, id + '.json')
    if (!existsSync(file)) {
      if (id === 'seal') return null
      throw Error(`缺少模块文件：${id}.json（若无足够素材请写 {"skip":"原因"}）`)
    }
    return json(file)
  }
  const report = assemble(meta, order, load, evidence)
  const output = join(dir, 'report.json')
  const contents = JSON.stringify(report, null, 2) + '\n'
  checkSize(contents)
  writeFileSync(output, contents, { mode: 0o600, flag: 'wx' })
  const count = ['opening', 'rhythm', 'clock', 'tracks', 'phrases', 'project', 'shift', 'portrait', 'letter', 'seal']
    .filter(k => report[k] !== undefined).length
  console.log(output + ' · Capsule v3 · ' + count + ' 个板块')
}

if (isMain(import.meta)) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
