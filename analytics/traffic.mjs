const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const OFFSET = 8 * HOUR
const minuteAt = ms => new Date(ms + OFFSET).toISOString().slice(0, 16)
const hourAt = ms => minuteAt(ms).slice(0, 13) + ':00'
export const dayAt = ms => minuteAt(ms).slice(0, 10)

export function trafficWrites(db, now, event, source) {
  const writes = []
  if (event === 'page_view') {
    writes.push(
      db.prepare('INSERT OR IGNORE INTO traffic_start(id, minute) VALUES (1, ?)').bind(minuteAt(now)),
      db.prepare(`INSERT INTO minute_views(minute) VALUES (?)
        ON CONFLICT(minute) DO UPDATE SET count = count + 1`).bind(minuteAt(now)),
    )
  }
  // Intermediate chapters already have daily counts. Keep only major actions at hourly resolution.
  if (!event.startsWith('scene_') || event === 'scene_10') {
    writes.push(db.prepare(`INSERT INTO hourly_events(hour, event, source) VALUES (?, ?, ?)
      ON CONFLICT(hour, event, source) DO UPDATE SET count = count + 1`).bind(hourAt(now), event, source))
  }
  return writes
}

export function expireTraffic(db, now) {
  return db.batch([
    db.prepare('DELETE FROM minute_views WHERE minute < ?').bind(minuteAt(now - 48 * HOUR)),
    db.prepare('DELETE FROM hourly_events WHERE hour < ?').bind(hourAt(now - 90 * DAY)),
  ])
}

function windowFor(range, now) {
  const today = Math.floor((now + OFFSET) / DAY) * DAY - OFFSET
  if (range === '30m') return { unit: 'minute', step: MINUTE, size: 30 }
  if (range === '24h') return { unit: 'hour', step: HOUR, size: 24 }
  if (['7d', '30d', '90d'].includes(range)) return { unit: 'day', step: DAY, size: Number(range.slice(0, -1)) }
  let start
  if (range === 'today') start = today
  else if (range === 'yesterday') start = today - DAY
  else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(range)) return
    start = Date.parse(range + 'T00:00:00+08:00')
    if (!Number.isFinite(start) || dayAt(start) !== range || start > today || start < today - 89 * DAY) return
  }
  return { unit: 'hour', step: HOUR, size: 24, start }
}

// Only these three fixed queries are used, even when a date comes from the client.
function buckets(db, unit, from, to) {
  if (unit === 'minute') return db.prepare(`
    SELECT minute AS time, count FROM minute_views WHERE minute BETWEEN ? AND ?
  `).bind(minuteAt(from), minuteAt(to))
  if (unit === 'hour') return db.prepare(`
    SELECT hour AS time, SUM(count) AS count FROM hourly_events
    WHERE hour BETWEEN ? AND ? AND event = 'page_view' GROUP BY hour
  `).bind(hourAt(from), hourAt(to))
  return db.prepare(`
    SELECT day || 'T00:00' AS time, SUM(count) AS count FROM daily_events
    WHERE day BETWEEN ? AND ? AND event = 'page_view' GROUP BY day
  `).bind(dayAt(from), dayAt(to))
}

export async function readTrend(db, now, range) {
  const window = windowFor(range, now)
  if (!window) return null
  const { unit, step, size } = window
  const span = size * step
  const current = Math.floor((now + OFFSET) / step) * step - OFFSET
  const start = window.start ?? current - span + step
  const end = Math.min(current, start + span - step)
  const dateIsToday = window.start !== undefined && dayAt(start) === dayAt(now)
  const queries = [
    db.prepare(`SELECT (SELECT minute FROM traffic_start WHERE id = 1) AS fine,
      (SELECT MIN(day) FROM daily_events) AS daily`),
    buckets(db, unit, start - span - step, end),
    db.prepare('SELECT COALESCE(SUM(count), 0) AS views FROM minute_views WHERE minute BETWEEN ? AND ?')
      .bind(minuteAt(now - 29 * MINUTE), minuteAt(now)),
  ]
  // Use minutes for the unfinished hour only, so a 10:15 comparison ends at 10:15 on both days.
  if (dateIsToday) {
    for (const offset of [0, DAY]) {
      queries.push(db.prepare('SELECT COALESCE(SUM(count), 0) AS views FROM minute_views WHERE minute >= ? AND minute < ?')
        .bind(hourAt(now - offset), minuteAt(now - offset)))
    }
  }
  const [coverage, series, recent, ...partial] = await db.batch(queries)
  const { fine, daily } = coverage.results[0]
  const first = unit === 'day' ? daily && daily + 'T00:00' : fine
  const cutoff = unit === 'day' ? '' : unit === 'hour' ? hourAt(now - 90 * DAY) : minuteAt(now - 48 * HOUR)
  const counts = new Map(series.results.map(row => [row.time, row.count]))
  function value(time) {
    const stamp = minuteAt(time)
    if (!first || time > current || stamp < cutoff || minuteAt(time + step) <= first) return null
    return counts.get(stamp) ?? 0
  }
  const points = Array.from({ length: size }, (_, i) => {
    const time = start + i * step
    return { time: minuteAt(time), value: value(time), previous: value(time - span) }
  })

  // Rolling comparisons exclude the open bucket. Calendar days use midnight as their boundary.
  const from = window.start ?? current - span
  const until = dateIsToday ? current : from + span
  let comparison = null
  if (first && minuteAt(from - span) >= first && minuteAt(from - span) >= cutoff &&
      (!dateIsToday || now - start >= MINUTE)) {
    comparison = { current: partial[0]?.results[0].views ?? 0, previous: partial[1]?.results[0].views ?? 0 }
    for (let t = from; t < until; t += step) {
      comparison.current += value(t)
      comparison.previous += value(t - span)
    }
  }
  return {
    range, unit, asOf: minuteAt(now), points, comparison,
    recentViews: fine ? recent.results[0].views : null,
  }
}
