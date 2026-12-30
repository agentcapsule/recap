import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { encode, parseJson } from '../src/model'

const update = process.argv.includes('--update')
const motion = process.argv.includes('--motion')
const output = motion ? 'test-results/visual-motion' : 'test-results/visual'
const input =
  process.argv.find((arg) => arg.startsWith('--html='))?.slice('--html='.length) ?? 'dist/index.html'
const url = pathToFileURL(input).href + encode(parseJson(readFileSync('examples/sample.json', 'utf8')))
const viewports = motion
  ? [[390, 844]]
  : [
      [320, 568],
      [390, 844],
      [1320, 900],
    ]
const differences: string[] = []
const errors: string[] = []
if (!update && !existsSync(`${output}/baseline`)) {
  throw new Error(
    'Missing visual baseline. Build the reference version and run pnpm test:visual --update first.',
  )
}
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking', '--disable-gpu'],
})

try {
  for (const [width, height] of viewports) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: motion ? 'no-preference' : 'reduce',
    })
    page.on('pageerror', (error) => errors.push(`${width}x${height}: ${error.message}`))
    if (motion) {
      // Start the director and each scene on exact frame boundaries, independent of page load time.
      await page.addInitScript(() => {
        let now = 0
        let id = 0
        let seed = 42
        const pending = new Map<number, FrameRequestCallback>()
        Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        performance.now = () => now
        window.requestAnimationFrame = (callback) => {
          pending.set(++id, callback)
          return id
        }
        window.cancelAnimationFrame = (id) => {
          pending.delete(id)
        }
        ;(window as any).__advanceFrames = (count: number) => {
          for (let i = 0; i < count; i++) {
            now += 16
            for (const [key, callback] of [...pending]) {
              if (pending.delete(key)) callback(now)
            }
          }
        }
      })
    } else {
      // The director advances its shared animation clock even in reduced-motion mode.
      await page.clock.install({ time: new Date('2026-12-31T00:00:00Z') })
      await page.clock.pauseAt(new Date('2026-12-31T00:00:01Z'))
    }
    await page.goto(url)
    const waitOptions = motion ? { polling: 20 } : {}
    await page.waitForFunction(
      () => (window as any).__recapQA?.getState().scene.ready,
      undefined,
      waitOptions,
    )
    const ids: string[] = await page.evaluate(() => (window as any).__recapQA.getState().sceneIds)
    assert.equal(ids.length, 10)
    for (const id of ids) {
      await page.evaluate((sid) => (window as any).__recapQA.goTo(sid, { instant: true }), id)
      await page.waitForFunction(
        (sid) => {
          const state = (window as any).__recapQA.getState()
          const ready = sid === '02' ? state.scene.dotCount > 0 : state.scene.ready
          return state.currentId === sid && !state.isTransitioning && ready
        },
        id,
        waitOptions,
      )
      await page.evaluate(async () => {
        await document.fonts.ready
      })
      // Advance through intermediate canvas frames instead of jumping to the final state.
      if (motion) await page.evaluate(() => (window as any).__advanceFrames(50))
      const name = `${width}x${height}-${id}.png`
      const png = await page.screenshot({
        path: `${output}/${update ? 'baseline' : 'actual'}/${name}`,
        animations: 'disabled',
      })
      if (!update && !png.equals(readFileSync(`${output}/baseline/${name}`))) differences.push(name)
    }
    await page.close()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(differences, [], 'Screenshots differ: ' + differences.join(', '))
  console.log(`${viewports.length * 10} screenshots ${update ? 'recorded' : 'matched'} in ${output}`)
} finally {
  await browser.close()
}
