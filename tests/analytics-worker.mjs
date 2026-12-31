import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { handle } from '../analytics/worker.mjs'
import { expireTraffic } from '../analytics/traffic.mjs'

const url = 'https://stats.example'
const origin = 'https://recap.agent-capsule.ai'
const token = 'test-only'
const midnight = Date.parse('2026-12-31T16:00:00Z')

function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../analytics/migrations/0001_daily.sql', import.meta.url), 'utf8'))
  db.exec(readFileSync(new URL('../analytics/migrations/0002_traffic.sql', import.meta.url), 'utf8'))
  const env = {
    DASHBOARD_TOKEN: token,
    LIMIT: { limit: () => ({ success: true }) },
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql)
        return { bind: (...args) => () => stmt.all(...args), all: () => stmt.all() }
      },
      batch: statements => statements.map(s => ({ results: typeof s === 'function' ? s() : s.all() })),
    },
  }
  function post(data, time = midnight, headers = {}) {
    const body = JSON.stringify(data)
    const request = new Request(url + '/event', {
      method: 'POST', body,
      headers: { Origin: origin, 'Content-Length': String(Buffer.byteLength(body)),
        'User-Agent': 'iPhone Mobile Safari/604.1', ...headers },
    })
    request.cf = { country: 'CN', region: 'Shanghai', city: 'Shanghai' }
    return handle(request, env, '', time)
  }
  const get = (days, secret = token) => handle(new Request(url + '/api/stats?days=' + days, {
    headers: { Authorization: 'Bearer ' + secret },
  }), env, '', midnight)
  const trend = (range, time = midnight, secret = token) => handle(new Request(url + '/api/trend?range=' + range, {
    headers: { Authorization: 'Bearer ' + secret },
  }), env, '', time)
  return { env, post, get, db, trend }
}

test('counts page attributes independently and groups events by Beijing day', async t => {
  const { post, get } = fixture(t)
  const view = { event: 'page_view', source: 'link' }
  const response = await post(view, midnight - 1)
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
  await post(view)
  await post(view)
  await post({ event: 'scene_10', source: 'import' })
  const stats = await (await get(1)).json()
  assert.equal(stats.today, '2027-01-01')
  assert.equal(stats.allTimeViews, 3)
  assert.deepEqual(stats.daily, [
    { ...view, day: stats.today, count: 2 },
    { event: 'scene_10', source: 'import', day: stats.today, count: 1 },
  ])
  assert.deepEqual(stats.breakdown.country, [{ label: 'CN', count: 2 }])
  assert.deepEqual(stats.breakdown.browser, [{ label: 'Safari', count: 2 }])
  assert.deepEqual(stats.breakdown.device, [{ label: '手机', count: 2 }])
  assert.equal((await (await get(7)).json()).daily.length, 3)
})

test('rejects other origins and non-enumerated data, honors opt-outs and rate limits', async t => {
  const { post, get, env } = fixture(t)
  const view = { event: 'page_view', source: 'home' }
  assert.equal((await post(view, midnight, { Origin: 'https://example.org' })).status, 403)
  for (const body of [{ ...view, note: 'private' }, { ...view, source: '#v3:secret' },
    { ...view, event: 'report_open' }, { source: 'link', event: 'scene_99' }]) {
    assert.equal((await post(body)).status, 400)
  }
  for (const name of ['Sec-GPC', 'DNT']) await post(view, midnight, { [name]: '1' })
  assert.deepEqual((await (await get(7)).json()).daily, [])
  env.LIMIT.limit = () => ({ success: false })
  assert.equal((await post(view)).status, 429)
})

test('only the configured credential can read bounded reports, even for an empty database', async t => {
  const { get, env } = fixture(t)
  assert.equal((await get(7, 'incorrect')).status, 401)
  assert.equal((await get(365)).status, 400)
  const response = await get(30)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.has('Access-Control-Allow-Origin'), false)
  assert.equal((await response.json()).allTimeViews, 0)
  delete env.DASHBOARD_TOKEN
  assert.equal((await get(7)).status, 503)
})

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour
const view = { event: 'page_view', source: 'home' }

test('real-time traffic crosses midnight, sums sources and compares only completed minutes', async t => {
  const { post, trend } = fixture(t)
  await post(view, midnight - 60 * minute)
  await post(view, midnight - 30 * minute)
  await post(view, midnight - 1)
  await post({ event: 'page_view', source: 'link' }, midnight - 1)
  await post(view)
  await post({ event: 'report_open', source: 'link' })
  const data = await (await trend('30m')).json()
  assert.equal(data.recentViews, 3)
  assert.equal(data.points.length, 30)
  assert.deepEqual(data.points[0], { time: '2026-12-31T23:31', value: 0, previous: 0 })
  assert.deepEqual(data.points.at(-2), { time: '2026-12-31T23:59', value: 2, previous: 0 })
  assert.deepEqual(data.points.at(-1), { time: '2027-01-01T00:00', value: 1, previous: 1 })
  assert.deepEqual(data.comparison, { current: 3, previous: 1 })
})

test('today compares with yesterday through the same completed minute, not the whole hour', async t => {
  const { post, trend } = fixture(t)
  const now = midnight + 10 * hour + 15 * minute + 123
  for (const time of [midnight - day, now - day - minute, now - day, now - day + minute, now - minute, now]) {
    await post(view, time)
  }
  const today = await (await trend('today', now)).json()
  assert.equal(today.unit, 'hour')
  assert.deepEqual(today.comparison, { current: 1, previous: 2 })
  assert.equal(today.points.length, 24)
  assert.deepEqual(today.points[10], { time: '2027-01-01T10:00', value: 2, previous: 3 })
  assert.equal(today.points[11].value, null)
  assert.deepEqual(await (await trend('2027-01-01', now)).json(), { ...today, range: '2027-01-01' })
  const yesterday = await (await trend('yesterday', now)).json()
  assert.equal(yesterday.points[23].value, 0)
  assert.equal(yesterday.comparison, null)
  const rolling = await (await trend('24h', now)).json()
  assert.equal(rolling.points[0].time, '2026-12-31T11:00')
  assert.equal(rolling.points.at(-1).value, 2)
})

test('historical daily counters remain available without inventing missing hours or growth', async t => {
  const { db, trend, post } = fixture(t)
  db.exec("INSERT INTO daily_events VALUES ('2026-12-29', 'page_view', 'demo', 38)")
  const weekly = await (await trend('7d')).json()
  assert.deepEqual(weekly.points.map(p => p.value), [null, null, null, 38, 0, 0, 0])
  assert.equal(weekly.comparison, null)
  const historical = await (await trend('2026-12-29')).json()
  assert.equal(historical.recentViews, null)
  assert.ok(historical.points.every(p => p.value === null))
  await post(view, midnight - 15 * minute)
  const live = await (await trend('30m')).json()
  assert.equal(live.points[13].value, null)
  assert.equal(live.points[14].value, 1)
  assert.equal(live.comparison, null)
})

test('hourly and daily comparisons use complete windows and retain distinct action counts', async t => {
  const { db, trend, post } = fixture(t)
  for (const time of [-14 * day, -7 * day, -2 * day, -24 * hour, -hour, 0]) await post(view, midnight + time)
  for (const event of ['report_open', 'scene_01', 'scene_10', 'seal', 'export_letter']) {
    await post({ event, source: 'import' })
  }
  assert.deepEqual((await (await trend('24h')).json()).comparison, { current: 2, previous: 1 })
  assert.deepEqual((await (await trend('7d')).json()).comparison, { current: 4, previous: 1 })
  assert.deepEqual((await (await trend('yesterday')).json()).comparison, { current: 2, previous: 1 })
  assert.equal(db.prepare("SELECT count(*) AS n FROM hourly_events WHERE source = 'import'").get().n, 4)
})

test('scheduled expiration only prunes the fine-grained counters', async t => {
  const { env, db, post, trend, get } = fixture(t)
  for (const offset of [91 * day, 90 * day, 48 * hour + minute, 48 * hour, 0]) await post(view, midnight - offset)
  await expireTraffic(env.DB, midnight)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM minute_views').get().n, 2)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hourly_events').get().n, 4)
  assert.equal((await (await get(90)).json()).allTimeViews, 5)
  assert.equal((await (await trend('24h')).json()).points[0].value, 0)
})

test('trend queries require the same credentials and reject invalid or expired dates', async t => {
  const { trend } = fixture(t)
  assert.equal((await trend('today', midnight, 'wrong')).status, 401)
  for (const range of ['60m', '2026-11-31', '2027-01-02', '2026-10-03', '2026-15-01']) {
    assert.equal((await trend(range)).status, 400)
  }
  for (const range of ['30d', '90d', '2026-10-04']) assert.equal((await trend(range)).status, 200)
})
