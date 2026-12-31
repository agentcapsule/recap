import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { analyticsFor } from '../src/analytics'
import { exportPngDataUrl } from '../src/core/ShareExporter'

function mockBrowser(t: TestContext) {
  const location = { origin: 'https://recap.agent-capsule.ai', hash: '#v3:private', search: '?api=private' }
  const navigator = { doNotTrack: '0', globalPrivacyControl: false }
  for (const [key, value] of Object.entries({ location, navigator })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }))
  return { request, location, navigator }
}

test('analytics sends only allowlisted sources, omitting credentials, referrer and report contents', t => {
  const { request } = mockBrowser(t)
  for (const [label, source] of Object.entries({
    home: 'home', 'persona:xiaoman': 'demo', 'persona:azhou': 'demo', 'hash-v3': 'link', import: 'import', api: 'api',
  })) {
    analyticsFor(label)('page_view')
    assert.deepEqual(request.mock.calls.at(-1)?.arguments, [
      'https://recap-stats.uqbarz.workers.dev/event',
      {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ event: 'page_view', source }),
      },
    ])
  }
})

test('privacy preferences, local and third-party copies, injected and unknown reports stay silent', t => {
  const { request, location, navigator } = mockBrowser(t)
  analyticsFor('injected')('report_open')
  analyticsFor('persona:private')('report_open')
  const track = analyticsFor('hash-v3')
  navigator.doNotTrack = '1'
  track('seal')
  navigator.doNotTrack = '0'
  navigator.globalPrivacyControl = true
  track('scene_10')
  navigator.globalPrivacyControl = false
  for (location.origin of ['null', 'http://localhost:5173', 'https://recap.agent-capsule.ai.example.org']) {
    analyticsFor('hash-v3')('page_view')
  }
  assert.equal(request.mock.callCount(), 0)
})

test('blocking the stats endpoint cannot interrupt the reader', t => {
  const { request } = mockBrowser(t)
  const track = analyticsFor('import')
  request.mock.mockImplementationOnce(() => { throw new TypeError('blocked') })
  track('report_open')
  request.mock.mockImplementationOnce(async () => { throw new TypeError('offline') })
  track('scene_01')
  assert.equal(request.mock.callCount(), 2)
})

test('system share cancellation and long-press prompts are not confirmed exports', async t => {
  const { navigator } = mockBrowser(t)
  const share = t.mock.fn(async () => {})
  Object.assign(navigator, { userAgent: 'iPhone', share })
  const ui = { showToast() {}, openModal: t.mock.fn() }
  const save = () => exportPngDataUrl('data:image/png;base64,YQ==', 'test.png', 'test', ui)
  share.mock.mockImplementationOnce(async () => { throw new DOMException('cancel', 'AbortError') })
  assert.equal(await save(), false)
  assert.equal(await save(), true)
  Object.assign(navigator, { userAgent: 'MicroMessenger' })
  assert.equal(await save(), false)
  assert.equal(ui.openModal.mock.callCount(), 1)
})
