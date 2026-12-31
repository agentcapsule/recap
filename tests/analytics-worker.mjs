import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { handle } from '../analytics/worker.mjs'

const url = 'https://stats.example'
const origin = 'https://recap.agent-capsule.ai'
const token = 'test-only'
const midnight = Date.parse('2026-12-31T16:00:00Z')

function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../analytics/migrations/0001_daily.sql', import.meta.url), 'utf8'))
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
  return { env, post, get }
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
