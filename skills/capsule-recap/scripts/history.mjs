import { closeSync, existsSync, openSync, readFileSync, readSync, realpathSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { parseArgs } from 'node:util'
import { isMain } from './is-main.mjs'

const DAY_ONLY_RE = /^\d{4}-\d\d-\d\d$/

const TOOL_NAMES = {
  'claude-code': 'Claude Code',
  claude: 'Claude Code',
  codex: 'Codex',
  pi: 'Pi',
  'pi-roam': 'Pi Roam',
  dsh: 'DSH',
  antigravity: 'Antigravity',
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  'gemini-cli': 'Gemini CLI',
  deepseek: 'DeepSeek',
  workbuddy: 'WorkBuddy',
  qwenwork: '千问办公',
  dumate: '百度搭子',
  doubao: '豆包',
  'doubao-work': '豆包',
  'doubao-cli': '豆包',
  'qoder-cli': 'Qoder CLI',
  'qoder-app': 'Qoder App',
  'qoder-cn-cli': 'Qoder CLI CN',
  'qoder-cn-app': 'Qoder CN App',
  cursor: 'Cursor',
  windsurf: 'Windsurf',
  opencode: 'OpenCode',
}

function normalizeTool(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  return TOOL_NAMES[trimmed.toLowerCase()] ?? trimmed
}

function normalizeList(value) {
  if (!value) return undefined
  const arr = (Array.isArray(value) ? value : String(value).split(','))
    .map(s => String(s).trim())
    .filter(Boolean)
  return arr.length ? [...new Set(arr)].sort() : undefined
}

function normalizeScope(scope = {}) {
  const sources = normalizeList(scope.source ?? scope.sources)
  const rawHarnesses = normalizeList(scope.harness ?? scope.harnesses)
  const harnesses = rawHarnesses
    ? [...new Set(rawHarnesses.flatMap(h => (h === 'doubao' ? ['doubao', 'doubao-work', 'doubao-cli'] : [h])))].sort()
    : undefined
  return {
    ...(sources ? { sources } : {}),
    ...(harnesses ? { harnesses } : {}),
  }
}

function matchesSource(source, allowedSources) {
  if (!allowedSources?.length) return true
  const s = typeof source === 'string' ? source : ''
  return allowedSources.some(target =>
    s === target || (!target.includes(':') && target !== 'local' && s === 'ssh:' + target),
  )
}

function matchesHarness(harness, allowedHarnesses) {
  if (!allowedHarnesses?.length) return true
  return typeof harness === 'string' && allowedHarnesses.includes(harness.toLowerCase())
}

function parseTimestamp(time) {
  if (time === null || time === undefined || time === '') return { kind: 'undated' }
  if (typeof time === 'string' && DAY_ONLY_RE.test(time)) {
    const ms = Date.parse(time + 'T00:00:00Z')
    if (Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === time) {
      return { kind: 'day', day: time, sortMs: Date.parse(time + 'T12:00:00Z') }
    }
    return { kind: 'invalid' }
  }
  if (typeof time === 'number' && Number.isFinite(time)) {
    const ms = Math.abs(time) < 1e11 ? time * 1000 : time
    return { kind: 'instant', ms }
  }
  if (typeof time === 'string' && /(?:Z|[+-]\d\d:?\d\d)$/i.test(time)) {
    const ms = Date.parse(time)
    if (Number.isFinite(ms)) return { kind: 'instant', ms }
  }
  return { kind: 'invalid' }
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

function summarize(turns, files) {
  const daily = new Map()
  const sessions = new Map()
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, days: 0, turns: 0 }))
  const hours = Array(24).fill(0)
  const nights = new Set()
  const tools = new Set()
  const machineSources = new Set()
  let latestNight = null
  let timedTurns = 0

  for (const { ref, at, day, hasTime, session } of turns) {
    const month = months[Number(day.slice(5, 7)) - 1]
    if (!daily.has(day)) month.days++
    daily.set(day, (daily.get(day) ?? 0) + 1)
    sessions.set(session, (sessions.get(session) ?? 0) + 1)
    month.turns++

    if (hasTime) {
      timedTurns++
      const hour = Number(at.slice(11, 13))
      hours[hour]++
      if (hour < 5) {
        nights.add(day)
        if (!latestNight || at.slice(11) >= latestNight.at.slice(11)) latestNight = { at, ref }
      }
    }

    const meta = files.get(session)
    if (meta) {
      const tool = normalizeTool(meta.harness)
      if (tool) tools.add(tool)
      if (typeof meta.source === 'string' && meta.source.trim() && !meta.source.startsWith('import:')) {
        machineSources.add(meta.source.trim())
      }
    }
  }

  const days = [...daily.keys()].sort()
  const [busiest] = [...daily].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const peak = Math.max(...hours)
  const firstDay = days[0] ?? null
  const firstCandidate = firstDay
    ? turns.find(t => t.day === firstDay && t.hasTime) ?? turns.find(t => t.day === firstDay)
    : null
  const firstTurn = firstCandidate
    ? { date: firstCandidate.day, at: firstCandidate.at, ref: firstCandidate.ref }
    : null
  const bandTurns = {
    lateNight: hours.slice(0, 5).reduce((a, b) => a + b, 0),
    morning: hours.slice(5, 12).reduce((a, b) => a + b, 0),
    afternoon: hours.slice(12, 18).reduce((a, b) => a + b, 0),
    evening: hours.slice(18, 24).reduce((a, b) => a + b, 0),
  }

  return {
    first: firstDay,
    last: days.at(-1) ?? null,
    firstTurn,
    activeDays: days.length,
    sessions: sessions.size,
    turns: turns.length,
    timedTurns,
    tools: [...tools].sort(),
    deviceCount: turns.length > 0 ? Math.max(1, machineSources.size) : 0,
    ...runs(days),
    months,
    hours,
    peakHours: hours.flatMap((n, h) => (n && n === peak ? [h] : [])),
    bandTurns,
    nightDays: nights.size,
    latestNight,
    busiestDay: busiest ? { day: busiest[0], turns: busiest[1] } : null,
    bySession: [...sessions].sort((a, b) => b[1] - a[1]),
  }
}

function readSqliteIndex(root, checkedPath, year, zone, local, prepared, scope) {
  const dbPath = checkedPath('index.sqlite')
  const db = new DatabaseSync(dbPath, { readOnly: true })
  const fds = new Map()
  const closeFds = () => {
    for (const fd of fds.values()) {
      try { closeSync(fd) } catch { /* ignore */ }
    }
    fds.clear()
  }

  try {
    db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;')
    const state = db.prepare('SELECT version, run FROM state').get()
    if (!state || state.version !== 1 || typeof state.run !== 'string') {
      throw Error('需要 Capsule history v1 index.sqlite')
    }

    const totalSessions = Number(
      db.prepare('SELECT count(*) AS n FROM sessions WHERE agent = 0').get()?.n ?? 0,
    )
    const scopeKey = JSON.stringify(scope)
    if (
      prepared &&
      (prepared.year !== year ||
        prepared.zone !== zone ||
        prepared.coverage?.mode !== 'sqlite' ||
        prepared.coverage?.indexedAt !== state.run ||
        prepared.coverage?.totalSessions !== totalSessions ||
        JSON.stringify(prepared.coverage?.scope ?? {}) !== scopeKey)
    ) {
      throw Error('采集批次、年份、时区或来源范围已变化，请在新工作目录中重新准备并核对引用')
    }

    const hasTable = name =>
      Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name))
    const hasWebDates = hasTable('web_dates')
    const hasPreviewLines = hasTable('web_preview_lines')
    const hasTitles = hasTable('session_titles')

    const msgTable = hasWebDates
      ? `(SELECT m.sid, m.line, m.role, coalesce(d.at, m.at) AS at, m.start, m.size, m.identity, m.side, ` +
        `${hasPreviewLines ? 'p.day AS previewDay, p.inheritedDay AS inheritedDay' : 'NULL AS previewDay, NULL AS inheritedDay'} ` +
        `FROM messages m ` +
        `LEFT JOIN web_dates d ON d.sid = m.sid AND d.line = m.line ` +
        `${hasPreviewLines ? 'LEFT JOIN web_preview_lines p ON p.sid = m.sid AND p.line = m.line ' : ''}` +
        `WHERE coalesce(d.hidden, 0) = 0)`
      : `(SELECT m.sid, m.line, m.role, m.at, m.start, m.size, m.identity, m.side, NULL AS previewDay, NULL AS inheritedDay FROM messages m)`

    const where = ['s.agent = 0', 'm.side = 0', "m.role = 'user'"]
    const params = []
    if (scope.sources?.length) {
      const expanded = scope.sources.map(src =>
        src === 'local' || src.includes(':') ? src : 'ssh:' + src,
      )
      where.push(`s.source IN (${expanded.map(() => '?').join(',')})`)
      params.push(...expanded)
    }
    if (scope.harnesses?.length) {
      where.push(`lower(s.harness) IN (${scope.harnesses.map(() => '?').join(',')})`)
      params.push(...scope.harnesses.map(h => h.toLowerCase()))
    }
    const baseFilter = where.join(' AND ')

    // Count undated visible user turns in scope (cannot be placed in a calendar year)
    const undated = Number(
      db.prepare(
        `WITH visible AS (
          SELECT s.id, min(s.id) OVER (PARTITION BY m.identity) AS original
          FROM sessions s JOIN ${msgTable} m ON m.sid = s.id
          WHERE ${baseFilter} AND m.at IS NULL
        )
        SELECT count(*) AS n FROM visible WHERE id = original`,
      ).get(...params)?.n ?? 0,
    )

    // Padded UTC window covers every IANA timezone (-12 to +14) cleanly
    const sinceMs = Date.UTC(year - 1, 11, 30)
    const untilMs = Date.UTC(year + 1, 0, 2)
    const rows = db.prepare(
      `WITH visible AS (
        SELECT s.id, s.source, s.harness, s.path, s.sha, s.gaps,
          ${hasTitles ? 't.title' : 'NULL'} AS title,
          m.line, m.at, m.start, m.size, m.previewDay, m.inheritedDay,
          min(s.id) OVER (PARTITION BY m.identity) AS original
        FROM sessions s
        JOIN ${msgTable} m ON m.sid = s.id
        ${hasTitles ? 'LEFT JOIN session_titles t ON t.sid = s.id AND t.sha = s.sha' : ''}
        WHERE ${baseFilter} AND m.at >= ? AND m.at < ?
      )
      SELECT id, source, harness, path, gaps, title, line, at, start, size, previewDay, inheritedDay
      FROM visible WHERE id = original
      ORDER BY at ASC, id ASC, line ASC`,
    ).all(...params, sinceMs, untilMs)

    const coverage = {
      mode: 'sqlite',
      indexedAt: state.run,
      totalSessions,
      ...(Object.keys(scope).length ? { scope } : {}),
      gaps: 0,
      undated,
      dayOnly: 0,
      invalidTime: 0,
      unreadable: 0,
      duplicates: 0,
    }

    const gappedSessions = new Set()
    const files = new Map()
    const turns = []

    const readLineJson = (relPath, start, size) => {
      let fd = fds.get(relPath)
      if (fd === undefined) {
        const full = checkedPath(relPath)
        fd = openSync(full, 'r')
        fds.set(relPath, fd)
      }
      const buf = Buffer.allocUnsafe(size)
      let offset = 0
      while (offset < size) {
        const n = readSync(fd, buf, offset, size - offset, start + offset)
        if (n <= 0) break
        offset += n
      }
      return JSON.parse(buf.subarray(0, offset).toString('utf8'))
    }

    for (const row of rows) {
      let msg
      try {
        msg = readLineJson(row.path, Number(row.start), Number(row.size))
      } catch {
        coverage.unreadable++
        continue
      }
      const text = userText(msg)
      if (!text) continue

      const rawDay = typeof msg.time === 'string' && DAY_ONLY_RE.test(msg.time) ? msg.time : null
      const isDayOnly = Boolean(rawDay || row.previewDay === 1 || row.inheritedDay === 1)
      let day
      let at
      let hasTime
      let timeMs

      if (isDayOnly) {
        day = rawDay ?? new Date(Number(row.at)).toISOString().slice(0, 10)
        if (!day.startsWith(year + '-')) continue
        at = day
        hasTime = false
        timeMs = Date.parse(day + 'T12:00:00Z')
        coverage.dayOnly++
      } else {
        timeMs = Number(row.at)
        if (!Number.isFinite(timeMs)) {
          coverage.invalidTime++
          continue
        }
        at = local.format(timeMs)
        day = at.slice(0, 10)
        if (!day.startsWith(year + '-')) continue
        hasTime = true
      }

      const shortId = String(row.id).slice(0, 16)
      if (!files.has(shortId)) {
        files.set(shortId, {
          path: String(row.path).split(sep).join('/'),
          source: row.source,
          harness: row.harness,
          ...(row.title ? { title: row.title } : {}),
        })
      }
      if (row.gaps && row.gaps !== '[]' && !gappedSessions.has(shortId)) {
        gappedSessions.add(shortId)
        coverage.gaps++
      }
      turns.push({
        ref: shortId + ':' + Number(row.line),
        session: shortId,
        at,
        day,
        hasTime,
        time: timeMs,
        text,
      })
    }

    turns.sort((a, b) => a.time - b.time || a.ref.localeCompare(b.ref))
    return { facts: { year, zone, coverage, ...summarize(turns, files) }, turns, files, root }
  } finally {
    closeFds()
    db.close()
  }
}

function readManifestSnapshot(root, checkedPath, year, zone, local, prepared, scope) {
  const manifest = JSON.parse(readFileSync(checkedPath('manifest.json'), 'utf8'))
  if (manifest.version !== 1 || !Array.isArray(manifest.sessions))
    throw Error('需要 Capsule history v1 manifest')
  const scopeKey = JSON.stringify(scope)
  if (
    prepared &&
    (prepared.year !== year ||
      prepared.zone !== zone ||
      (prepared.coverage?.mode && prepared.coverage.mode !== 'manifest') ||
      prepared.coverage?.started !== manifest.started ||
      JSON.stringify(prepared.coverage?.scope ?? {}) !== scopeKey)
  ) {
    throw Error('采集批次、年份、时区或来源范围已变化，请在新工作目录中重新准备并核对引用')
  }

  const coverage = {
    mode: 'manifest',
    status: manifest.status,
    started: manifest.started,
    ...(Object.keys(scope).length ? { scope } : {}),
    failures: manifest.failures?.length ?? 0,
    gaps: 0,
    internal: 0,
    undated: 0,
    dayOnly: 0,
    invalidTime: 0,
    duplicates: 0,
  }
  const groups = []
  const files = new Map()
  for (const [i, session] of manifest.sessions.entries()) {
    // Keep session.retained (earlier valid scan); skip only subagent/sidechain/internal/archived.
    if (session.subagent || session.sidechain || session.internal || session.archived) {
      coverage.internal++
      continue
    }
    if (!matchesSource(session.source, scope.sources) || !matchesHarness(session.harness, scope.harnesses)) {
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
      const parsed = parseTimestamp(row.time)
      if (parsed.kind === 'undated') {
        coverage.undated++
        continue
      }
      if (parsed.kind === 'invalid') {
        coverage.invalidTime++
        continue
      }
      if (parsed.kind === 'day') {
        if (!parsed.day.startsWith(year + '-')) continue
        coverage.dayOnly++
        group.push({
          ref: id + ':' + (j + 1),
          session: id,
          at: parsed.day,
          day: parsed.day,
          hasTime: false,
          time: parsed.sortMs,
          text,
        })
      } else {
        const at = local.format(parsed.ms)
        const day = at.slice(0, 10)
        if (!day.startsWith(year + '-')) continue
        group.push({
          ref: id + ':' + (j + 1),
          session: id,
          at,
          day,
          hasTime: true,
          time: parsed.ms,
          text,
        })
      }
    }
    if (group.length) {
      files.set(id, {
        path: relative(root, file).split(sep).join('/'),
        source: session.source,
        harness: session.harness,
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
      const key = (turn.hasTime ? turn.time : turn.day) + ':' + turn.text
      if (seen.has(key)) {
        coverage.duplicates++
        continue
      }
      seen.add(key)
      turns.push(turn)
    }
  }
  turns.sort((a, b) => a.time - b.time || a.ref.localeCompare(b.ref))
  return { facts: { year, zone, coverage, ...summarize(turns, files) }, turns, files, root }
}

export function history(input, year = 2026, zone = 'Asia/Shanghai', prepared, rawScope = {}) {
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw Error('年份无效')
  const root = realpathSync(existsSync(join(input, 'history')) ? join(input, 'history') : input)
  function checkedPath(path) {
    const file = realpathSync(resolve(root, path))
    if (!file.startsWith(root + sep)) throw Error('文件超出导出目录')
    return file
  }
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone, dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23',
  })
  const scope = normalizeScope(rawScope)

  if (existsSync(join(root, 'index.sqlite'))) {
    return readSqliteIndex(root, checkedPath, year, zone, local, prepared, scope)
  }
  return readManifestSnapshot(root, checkedPath, year, zone, local, prepared, scope)
}

// Keep the original session IDs and JSONL line numbers after filtering and deduplication.
function prepare(dir, { facts, turns, files, root }) {
  const out = realpathSync(dir)
  if (out === root || out.startsWith(root + sep)) throw Error('私有工作目录必须在快照目录之外')
  if (existsSync(join(out, 'facts.json')) || existsSync(join(out, 'sessions.jsonl')))
    throw Error('已有取证文件，请使用新的私有工作目录')
  const days = new Map()
  const counts = new Map()
  for (const { session, day, ref } of turns) {
    if (!days.has(session)) days.set(session, {})
    const lines = days.get(session)[day] ??= []
    lines.push(Number(ref.split(':')[1]))
    counts.set(session, (counts.get(session) ?? 0) + 1)
  }
  const rows = []
  for (const [session, dates] of days) {
    const sortedDates = Object.keys(dates).sort()
    rows.push(
      JSON.stringify({
        session,
        ...files.get(session),
        turns: counts.get(session),
        firstDate: sortedDates[0],
        lastDate: sortedDates.at(-1),
        days: dates,
      }) + '\n',
    )
  }
  const options = { mode: 0o600, flag: 'wx' }
  writeFileSync(join(out, 'sessions.jsonl'), rows.join(''), options)
  writeFileSync(join(out, 'facts.json'), JSON.stringify(facts, null, 2) + '\n', options)
  const { year, zone, first, last, sessions, turns: totalTurns, timedTurns, tools, coverage } = facts
  console.log(JSON.stringify({ root, year, zone, first, last, sessions, turns: totalTurns, timedTurns, tools, coverage }))
}

// Take a few starting points per month, even when one long thread dominates it.
function monthlySample(turns) {
  const rows = []
  for (const month of Object.values(Object.groupBy(turns, t => t.day.slice(0, 7)))) {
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
    (!month || Number(t.day.slice(5, 7)) === Number(month)) &&
    (!day || t.day === day) &&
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
  const keys = ['year', 'zone', 'prepare', 'source', 'harness', 'month', 'day', 'session', 'ref', 'find', 'offset', 'limit', 'width']
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { ...Object.fromEntries(keys.map(k => [k, { type: 'string' }])), sample: { type: 'boolean' } },
  })
  if (positionals.length !== 1) throw Error('history.mjs <历史目录> [--prepare 工作目录] [--year 2026] [--zone Asia/Shanghai] [--source ...] [--harness ...]')
  const { year, zone, prepare: dir, source, harness, ...filters } = values
  const filtered = Object.keys(filters).length > 0
  if (dir !== undefined && (!dir || filtered)) throw Error('--prepare 需要工作目录且不能与筛选参数混用')
  const snapshot = history(positionals[0], Number(year ?? 2026), zone, undefined, { source, harness })
  if (dir) prepare(dir, snapshot)
  else console.log(JSON.stringify(filtered ? query(snapshot.turns, filters) : snapshot.facts))
}
