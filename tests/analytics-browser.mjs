// Run after VITE_RECAP_ANALYTICS=1 pnpm build. No request leaves the browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'

const origin = 'https://recap.agent-capsule.ai'
const endpoint = 'https://recap-stats.uqbarz.workers.dev/event'
const html = readFileSync('dist/index.html', 'utf8')
const sample = 'examples/sample.json'
const link = '#v3:' + gzipSync(readFileSync(sample)).toString('base64url')
assert.ok(html.includes(endpoint), 'Build with VITE_RECAP_ANALYTICS=1 first')

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] })
try {
  const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' })
  const requests = []
  const failures = []
  let offline = false
  await context.route('**/*', route => {
    const req = route.request()
    if (req.isNavigationRequest() && [origin, 'http://localhost'].includes(new URL(req.url()).origin)) {
      return route.fulfill({ contentType: 'text/html', body: html })
    }
    if (req.url() !== endpoint) {
      failures.push(req.url())
      return route.abort()
    }
    requests.push(req)
    if (offline) return route.abort()
    return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': origin } })
  })

  const page = await context.newPage()
  page.on('pageerror', error => failures.push(error.message))
  const open = async (url, target) => {
    await page.goto(url)
    await page.locator(target).waitFor()
  }
  const check = async (...expected) => {
    await page.waitForLoadState('networkidle')
    assert.deepEqual(failures, [])
    const actual = requests.splice(0).map(req => {
      assert.equal(req.method(), 'POST')
      assert.equal(req.headers().origin, origin)
      assert.equal(req.headers().referer, undefined)
      assert.match(req.headers()['content-type'], /^text\/plain/i)
      const body = JSON.parse(req.postData())
      assert.deepEqual(Object.keys(body).sort(), ['event', 'source'])
      return body.source + '/' + body.event
    })
    assert.deepEqual(actual.sort(), expected.sort())
  }

  await open(origin, '#home-guide')
  await page.locator('#json-file-input').setInputFiles(sample)
  await page.locator('#open-btn').waitFor()
  await check('home/page_view', 'import/report_open', 'import/scene_01')

  offline = true
  await open(origin + '/?private=never-send' + link, '#open-btn')
  for (const id of ['02', '01', '02', '10']) {
    await page.evaluate(id => window.__recapQA.goTo(id, { instant: true }), id)
    await page.locator('#stage[data-scene="' + id + '"]').waitFor()
  }
  await page.locator('#note-input').fill('Private test note')
  await page.locator('#seal-btn').click()
  await page.locator('.scene-host[data-phase="sealed"]').waitFor()
  await check('link/page_view', 'link/report_open', 'link/scene_01', 'link/scene_02', 'link/scene_10', 'link/seal')

  offline = false
  await open('http://localhost/' + link, '#open-btn')
  await check()
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }))
  await open(origin + '/' + link, '#open-btn')
  await check()
  console.log('Analytics browser checks passed')
} finally {
  await browser.close()
}
