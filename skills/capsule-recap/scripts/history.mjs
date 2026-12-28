import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { isMain } from './is-main.mjs'

function timestamp(time) {
  if (typeof time === 'number') return Math.abs(time) < 1e11 ? time * 1000 : time
  if (typeof time === 'string' && /(?:Z|[+-]\d\d:?\d\d)$/i.test(time)) return Date.parse(time)
  return NaN
}

function userText(row) {
  if (row.role !== 'user' || row.sidechain || row.internal || row.subagent || typeof row.text !== 'string')
    return ''
  const text = row.text.trim()
  if (/^<(heartbeat|environment_context|turn_aborted|subagent_notification)\b/i.test(text))
    return ''
  // Codex Desktop prepends selections, paths and clipboard contents to the actual request.
  if (/^# (Files (mentioned|pasted)|Selected text:)|^## My request(?: for Codex)?:/i.test(text)) {
    const marker = /^## My request(?: for Codex)?:[ \t]*/im.exec(text)
    if (marker) return text.slice(marker.index + marker[0].length).trim()
  }
  return text
}

function runs(days) {
  let start = days[0]
  let streak = null
  let gap = null
  for (const [i, day] of days.entries()) {
    const previous = days[i - 1]
    const missing = (Date.parse(day) - Date.parse(previous)) / 86400000 - 1
    if (missing > 0) {
      if (missing > (gap?.days ?? 0)) gap = { days: missing, after: previous, before: day }
      start = day
    }
    const length = (Date.parse(day) - Date.parse(start)) / 86400000 + 1
    if (length > (streak?.days ?? 0)) streak = { days: length, start, end: day }
  }
  return { streak, gap }
}

function summarize(turns) {
  const daily = new Map()
  const sessions = new Map()
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, days: 0, turns: 0 }))
  const hours = Array(24).fill(0)
  const nights = new Set()
  let latestNight = null
  for (const { ref, at, session } of turns) {
    const day = at.slice(0, 10)
    const month = months[Number(at.slice(5, 7)) - 1]
    const hour = Number(at.slice(11, 13))
    if (!daily.has(day)) month.days++
    daily.set(day, (daily.get(day) ?? 0) + 1)
    sessions.set(session, (sessions.get(session) ?? 0) + 1)
    month.turns++
    hours[hour]++
    if (hour < 5) {
      nights.add(day)
      if (!latestNight || at.slice(11) >= latestNight.at.slice(11)) latestNight = { at, ref }
    }
  }
  const days = [...daily.keys()].sort()
  const [busiest] = [...daily].sort((a, b) => b[1] - a[1])
  const peak = Math.max(...hours)
  return {
    first: days[0] ?? null,
    last: days.at(-1) ?? null,
    activeDays: days.length,
    sessions: sessions.size,
    turns: turns.length,
    ...runs(days),
    months,
    hours,
    peakHours: hours.flatMap((n, h) => (n && n === peak ? [h] : [])),
    nightDays: nights.size,
    latestNight,
    busiestDay: busiest ? { day: busiest[0], turns: busiest[1] } : null,
    bySession: [...sessions].sort((a, b) => b[1] - a[1]),
  }
}

export function history(input, year = 2026, zone = 'Asia/Shanghai', prepared) {
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw Error('年份无效')
  const root = realpathSync(existsSync(join(input, 'history')) ? join(input, 'history') : input)
  function checkedPath(path) {
    const file = realpathSync(resolve(root, path))
    if (!file.startsWith(root + sep)) throw Error('文件超出导出目录')
    return file
  }
  const manifest = JSON.parse(readFileSync(checkedPath('manifest.json'), 'utf8'))
  if (manifest.version !== 1 || !Array.isArray(manifest.sessions))
    throw Error('需要 Capsule history v1 manifest')
  if (prepared && (prepared.year !== year || prepared.zone !== zone ||
      prepared.coverage?.started !== manifest.started))
    throw Error('采集批次、年份或时区已变化，请在新工作目录中重新准备并核对引用')
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone, dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23',
  })
  const coverage = {
    status: manifest.status,
    started: manifest.started,
    failures: manifest.failures?.length ?? 0,
    gaps: 0, internal: 0, invalidTime: 0, duplicates: 0,
  }
  const groups = []
  const files = new Map()
  for (const [i, session] of manifest.sessions.entries()) {
    if (session.subagent || session.sidechain || session.internal || session.archived || session.retained) {
      coverage.internal++
      continue
    }
    if (session.gaps?.length) coverage.gaps++
    const id = 's' + (i + 1)
    const file = checkedPath(session.path)
    const group = []
    for (const [j, line] of readFileSync(file, 'utf8').split('\n').entries()) {
      if (!line.trim()) continue
      const row = JSON.parse(line)
      const text = userText(row)
      if (!text) continue
      const time = timestamp(row.time)
      if (!Number.isFinite(time)) {
        coverage.invalidTime++
        continue
      }
      const at = local.format(time)
      if (!at.startsWith(year + '-')) continue
      group.push({ ref: id + ':' + (j + 1), session: id, at, time, text })
    }
    if (group.length) {
      files.set(id, {
        path: relative(root, file).split(sep).join('/'),
        source: session.source, harness: session.harness,
      })
      groups.push(group)
    }
  }

  // Forks can contain a shared transcript. Attribute identical events to the longest
  // path once, without collapsing genuine repeats at different timestamps.
  const seen = new Set()
  const turns = []
  for (const group of groups.sort((a, b) => b.length - a.length)) {
    for (const turn of group) {
      const key = turn.time + ':' + turn.text
      if (seen.has(key)) {
        coverage.duplicates++
        continue
      }
      seen.add(key)
      turns.push(turn)
    }
  }
  turns.sort((a, b) => a.time - b.time)
  return { facts: { year, zone, coverage, ...summarize(turns) }, turns, files, root }
}

// Keep the original manifest positions and JSONL line numbers after filtering and deduplication.
function prepare(dir, { facts, turns, files, root }) {
  const out = realpathSync(dir)
  if (out === root || out.startsWith(root + sep)) throw Error('私有工作目录必须在快照目录之外')
  if (existsSync(join(out, 'facts.json')) || existsSync(join(out, 'sessions.jsonl')))
    throw Error('已有取证文件，请使用新的私有工作目录')
  const days = new Map()
  for (const { session, at, ref } of turns) {
    if (!days.has(session)) days.set(session, {})
    const date = at.slice(0, 10)
    const lines = days.get(session)[date] ??= []
    lines.push(Number(ref.split(':')[1]))
  }
  const rows = []
  for (const [session, dates] of days)
    rows.push(JSON.stringify({ session, ...files.get(session), days: dates }) + '\n')
  const options = { mode: 0o600, flag: 'wx' }
  writeFileSync(join(out, 'sessions.jsonl'), rows.join(''), options)
  writeFileSync(join(out, 'facts.json'), JSON.stringify(facts) + '\n', options)
  const { year, zone, first, last, sessions, coverage } = facts
  console.log(JSON.stringify({ root, year, zone, first, last, sessions, coverage }))
}

// Take a few starting points per month, even when one long thread dominates it.
function monthlySample(turns) {
  const rows = []
  for (const month of Object.values(Object.groupBy(turns, t => t.at.slice(0, 7)))) {
    const sessions = Object.values(Object.groupBy(month, t => t.session))
    const count = Math.min(3, sessions.length)
    for (let i = 0; i < count; i++) {
      const group = sessions[Math.floor((i + 0.5) * sessions.length / count)]
      rows.push(group[0])
      if (group.length > 1) rows.push(group.at(-1))
    }
  }
  return rows.sort((a, b) => a.time - b.time)
}

export function query(turns, { month, day, session, ref, find, sample, offset = 0, limit = sample ? 72 : 20, width = 90 }) {
  const hits = turns.filter(t =>
    (!month || Number(t.at.slice(5, 7)) === Number(month)) &&
    (!day || t.at.startsWith(day)) &&
    (!session || t.session === session) &&
    (!ref || t.ref === ref) &&
    (!find || t.text.includes(find)))
  const rows = sample ? monthlySample(hits) : hits
  return {
    matches: hits.length,
    sessions: new Set(hits.map(t => t.session)).size,
    rows: rows.slice(+offset, +offset + +limit).map(({ at, ref, text }) => ({
      at, ref, text: text.length > width ? text.slice(0, +width) + '...' : text,
    })),
  }
}

if (isMain(import.meta)) {
  const keys = ['year', 'zone', 'prepare', 'month', 'day', 'session', 'ref', 'find', 'offset', 'limit', 'width']
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { ...Object.fromEntries(keys.map(k => [k, { type: 'string' }])), sample: { type: 'boolean' } },
  })
  if (positionals.length !== 1) throw Error('history.mjs <导出目录> [--prepare 工作目录] [--year 2026] [--zone Asia/Shanghai]')
  const { year, zone, prepare: dir, ...filters } = values
  const filtered = Object.keys(filters).length > 0
  if (dir !== undefined && (!dir || filtered)) throw Error('--prepare 需要工作目录且不能与筛选参数混用')
  const snapshot = history(positionals[0], Number(year ?? 2026), zone)
  if (dir) prepare(dir, snapshot)
  else console.log(JSON.stringify(filtered ? query(snapshot.turns, filters) : snapshot.facts))
}
