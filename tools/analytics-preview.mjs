import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { handle } from '../analytics/worker.mjs'

const read = file => readFileSync(new URL('../analytics/' + file, import.meta.url), 'utf8')
const db = new DatabaseSync(':memory:')
db.exec(read('migrations/0001_daily.sql'))
db.exec(read('migrations/0002_traffic.sql'))
const minute = db.prepare('INSERT INTO minute_views (minute, count) VALUES (?, ?)')
const hourly = db.prepare('INSERT INTO hourly_events (hour, event, source, count) VALUES (?, ?, ?, ?)')
const view = db.prepare('INSERT INTO daily_views (day, dimension, label, count) VALUES (?, ?, ?, ?)')

// Use one Beijing-time snapshot so minute, hour and day totals always agree.
const now = Date.now()
const end = new Date(now + 8 * 3600_000)
const start = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - 20)
const stamp = ms => new Date(ms).toISOString().slice(0, 16)
db.prepare('INSERT INTO traffic_start (id, minute) VALUES (1, ?)').run(stamp(start))
for (let t = start; t <= end; t += 3600_000) {
  const hour = stamp(t)
  const h = new Date(t).getUTCHours()
  const scale = (h < 7 ? 0.2 : h < 18 ? 1 : 1.6) * (2.2 + Math.sin((t - start) / 14760000))
  let views = 0
  for (let m = 0; m < 60 && t + m * 60000 <= end; m++) {
    const count = Math.round(scale * (1 + Math.sin(m * 7 + h) * 0.8))
    if (count && t + m * 60000 >= +end - 48 * 3600_000) minute.run(stamp(t + m * 60000), count)
    views += count
  }
  const link = Math.round(views * 0.45)
  const home = views - link
  hourly.run(hour, 'page_view', 'home', home)
  hourly.run(hour, 'page_view', 'link', link)
  for (const [source, opens] of [['link', link], ['demo', Math.round(home * 0.6)], ['import', Math.round(home * 0.16)]]) {
    if (!opens) continue
    hourly.run(hour, 'report_open', source, opens)
    for (let i = 0; i < 10; i++) {
      const reached = Math.round(opens * (1 - i * (source === 'demo' ? 0.085 : 0.045)))
      if (reached) hourly.run(hour, 'scene_' + String(i + 1).padStart(2, '0'), source, reached)
    }
    for (const [event, rate] of Object.entries({ seal: 0.18, export_portrait: 0.12, export_letter: 0.08, export_seal: 0.06, export_other: 0.05 })) {
      if (Math.round(opens * rate)) hourly.run(hour, event, source, Math.round(opens * rate))
    }
  }
}
db.exec(`INSERT INTO daily_events (day, event, source, count)
  SELECT substr(hour, 1, 10), event, source, SUM(count) FROM hourly_events GROUP BY 1, 2, 3`)
const labels = {
  country: ['CN', 'US', 'SG', 'JP'], region: ['广东', '加利福尼亚', '新加坡', '东京都'],
  city: ['深圳', '旧金山', '新加坡', '东京'], device: ['手机', '电脑', '平板'],
  browser: ['Chrome', 'Safari', '微信', 'Edge'], os: ['iOS', 'Windows', 'Android', 'macOS'],
}
for (const { day, views } of db.prepare("SELECT day, SUM(count) views FROM daily_events WHERE event = 'page_view' GROUP BY day").all()) {
  for (const [dimension, names] of Object.entries(labels)) {
    let remaining = views
    names.forEach((name, i) => {
      const count = i === names.length - 1 ? remaining : Math.round(remaining * 0.55)
      if (count) view.run(day, dimension, name, count)
      remaining -= count
    })
  }
}

const env = {
  DASHBOARD_TOKEN: 'demo',
  LIMIT: { limit: () => ({ success: true }) },
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql)
      return { bind: (...args) => () => stmt.all(...args), all: () => stmt.all() }
    },
    batch: statements => statements.map(s => ({ results: typeof s === 'function' ? s() : s.all() })),
  },
}
const port = Number(process.argv[2] || process.env.PORT || 8791)
const base = 'http://127.0.0.1:' + port
createServer(async (req, res) => {
  if (req.method !== 'GET') return res.writeHead(405).end()
  try {
    const request = new Request(base + req.url, { headers: { Authorization: req.headers.authorization || '' } })
    const html = req.url === '/' ? read('dashboard.html').replace('<body>', '<body><div style="background:#e0edff;color:#143886;text-align:center;padding:6px">本地预览 · 模拟数据 · 口令 demo</div>') : ''
    const response = await handle(request, env, html, now)
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text())
  } catch (error) {
    console.error(error)
    res.writeHead(500).end()
  }
}).listen(port, '127.0.0.1', () => console.log(base + '/  模拟数据 · 口令 demo'))
