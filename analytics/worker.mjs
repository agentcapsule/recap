import { createHmac, timingSafeEqual } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { dayAt, readTrend, trafficWrites } from './traffic.mjs'

const origin = 'https://recap.agent-capsule.ai'
const sources = new Set(['home', 'demo', 'link', 'import', 'api'])
const events = new Set([
  'page_view', 'report_open', 'seal', 'export_portrait', 'export_letter', 'export_seal', 'export_other',
  ...Array.from({ length: 10 }, (_, i) => 'scene_' + String(i + 1).padStart(2, '0')),
])
const dimensions = ['country', 'region', 'city', 'device', 'os', 'browser']
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }
const cors = { ...headers, 'Access-Control-Allow-Origin': origin }
const empty = (status, headersForResponse = headers) => new Response(null, { status, headers: headersForResponse })

// The client sends only an event and source. Derive coarse, independent buckets at the edge.
function viewLabels(request) {
  const cf = request.cf || {}
  const ua = request.headers.get('User-Agent') || ''
  const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? '平板'
    : /Mobile|iPhone|Android/i.test(ua) ? '手机' : ua ? '电脑' : '未知'
  const os = /iPhone|iPod|iPad|Macintosh.*Mobile/i.test(ua) ? 'iOS'
    : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows'
    : /Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : '其他'
  const browser = /MicroMessenger/i.test(ua) ? '微信' : /Edg(e|A|iOS)?\//i.test(ua) ? 'Edge'
    : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /Chrome|CriOS/i.test(ua) ? 'Chrome'
    : /Safari/i.test(ua) ? 'Safari' : '其他'
  return { country: cf.country || 'XX', region: cf.region || '未知', city: cf.city || '未知', device, os, browser }
}

async function record(request, db, now) {
  if (request.headers.get('Origin') !== origin) return empty(403)
  if (request.method !== 'POST') return empty(405)
  if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1') return empty(204, cors)
  if (!/^text\/plain(;|$)/i.test(request.headers.get('Content-Type') || '')) return empty(415)
  const length = Number(request.headers.get('Content-Length'))
  if (!length || length > 128) return empty(413)
  const body = await request.json().catch(() => null)
  if (!body || !events.has(body.event) || !sources.has(body.source) || Object.keys(body).length !== 2 ||
      (body.source === 'home' && body.event !== 'page_view')) return empty(400)

  const today = dayAt(now)
  const writes = [db.prepare(`
    INSERT INTO daily_events(day, event, source) VALUES (?, ?, ?)
    ON CONFLICT(day, event, source) DO UPDATE SET count = count + 1
  `).bind(today, body.event, body.source)]
  writes.push(...trafficWrites(db, now, body.event, body.source))
  if (body.event === 'page_view') {
    const increment = db.prepare(`
      INSERT INTO daily_views(day, dimension, label) VALUES (?, ?, ?)
      ON CONFLICT(day, dimension, label) DO UPDATE SET count = count + 1
    `)
    for (const [name, label] of Object.entries(viewLabels(request))) {
      writes.push(increment.bind(today, name, label))
    }
  }
  await db.batch(writes)
  return empty(204, cors)
}

async function readStats(db, now, days) {
  const today = dayAt(now)
  const start = dayAt(now - (days - 1) * 86400_000)
  const [events, labels, total] = await db.batch([
    db.prepare('SELECT * FROM daily_events WHERE day BETWEEN ? AND ? ORDER BY day').bind(start, today),
    db.prepare(`
      SELECT dimension, label, SUM(count) AS count FROM daily_views WHERE day BETWEEN ? AND ?
      GROUP BY dimension, label ORDER BY count DESC, label
    `).bind(start, today),
    db.prepare("SELECT COALESCE(SUM(count), 0) AS views FROM daily_events WHERE event = 'page_view'"),
  ])
  const breakdown = Object.fromEntries(dimensions.map(name => [name, []]))
  for (const { dimension, label, count } of labels.results) breakdown[dimension].push({ label, count })
  return Response.json({ today, daily: events.results, allTimeViews: total.results[0].views, breakdown }, { headers })
}

export async function handle(request, env, dashboard, now = Date.now()) {
  const url = new URL(request.url)
  if (url.pathname === '/' && request.method === 'GET') {
    const nonce = crypto.randomUUID()
    return new Response(dashboard.replace('<script>', '<script nonce="' + nonce + '">'), {
      headers: {
        ...headers,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      },
    })
  }
  if (!['/event', '/api/stats', '/api/trend'].includes(url.pathname)) return empty(404)
  if (!env.DASHBOARD_TOKEN) return empty(503)

  // Use a short-lived, opaque rate-limit key. Neither the key nor the address goes to D1.
  const key = createHmac('sha256', env.DASHBOARD_TOKEN)
    .update([url.pathname, Math.floor(now / 60000), request.headers.get('CF-Connecting-IP')].join('|')).digest('hex')
  if (!(await env.LIMIT.limit({ key })).success) return empty(429)
  if (url.pathname === '/event') return record(request, env.DB, now)

  if (request.method !== 'GET') return empty(405)
  const expected = Buffer.from('Bearer ' + env.DASHBOARD_TOKEN)
  const supplied = Buffer.from(request.headers.get('Authorization') || '')
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return empty(401)
  if (url.pathname === '/api/trend') {
    const trend = await readTrend(env.DB, now, url.searchParams.get('range') ?? 'today')
    return trend ? Response.json(trend, { headers }) : empty(400)
  }
  const days = Number(url.searchParams.get('days') ?? 7)
  if (![1, 7, 30, 90].includes(days)) return empty(400)
  return readStats(env.DB, now, days)
}
