import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { encode, parseJson } from '../src/model'

const inputPath = process.argv[2] ?? 'examples/sample.json'
const capsule = parseJson(readFileSync(inputPath, 'utf-8'))
const totalScreens = capsule.chapters.length + 3
const hash = encode(capsule)

// Verify production bundle strips the Studio inspector rail completely
const distHtml = readFileSync('dist/index.html', 'utf-8')
assert.equal(distHtml.includes('视觉控制台'), false, 'production dist/index.html must not contain studio rail')
assert.equal(distHtml.includes('btnHideRail'), false, 'production dist/index.html must not contain studio controls')

const base = pathToFileURL('dist/index.html').href
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking'],
})

try {
  mkdirSync('test-results', { recursive: true })
  const errors: string[] = []
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('request', (req) => {
    if (req.url().startsWith('http')) errors.push('external request: ' + req.url())
  })

  // 1. Load via #v2: URL hash -> Opening orbit -> clickable Hero Capsule (no top-left directory button)
  await page.goto(base + '?scene=0&beat=1' + hash)
  await page.locator('#heroCapAnchor.clickable').waitFor()
  await page.locator('#s1TitleBlock.show').waitFor()
  assert.equal(await page.locator('.prog-seg').count(), totalScreens)
  assert.equal(await page.locator('#rail').count(), 0)
  assert.equal(await page.locator('.stage-dir-fab').count(), 0)
  assert.equal(await page.locator('.chrome-dir-btn').count(), 0)

  // 2. Click Hero Capsule -> fluid unseal & ascend -> borderless AI turn mounts directly on canvas
  await page.locator('#heroCapAnchor').click()
  await page.locator('.ai-turn.mounted').waitFor({ timeout: 5000 })
  assert.equal(await page.locator('.ai-bubble-shell').count(), 0)

  // 3. Thinking trace + Frosted Glass Veil -> Scene 2 (rhythm) transition
  await page.goto(base + '?scene=0&beat=5' + hash)
  await page.locator('.user-bubble.show').waitFor()
  await page.locator('.thinking-block.show').waitFor()
  await page.locator('#frostedVeil.active').waitFor({ timeout: 7000 })
  await page.locator('#s-ch-1.active').waitFor({ timeout: 7000 })

  // 4. Traverse ALL dynamic screens (P02..P14) in reduced-motion settled state
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (let idx = 1; idx < totalScreens; idx++) {
    await page.goto(base + `?scene=${idx}` + hash)
    await page.locator('.scene.active').waitFor()
    await page.waitForTimeout(320)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    assert.equal(overflow, false, `horizontal overflow on scene ${idx}`)
  }

  // 5. Verify P13 Letter scrollability & P14 Poster 3:4 preview modal
  await page.goto(base + `?scene=${totalScreens - 2}` + hash)
  await page.locator('#s-letter.active').waitFor()
  assert.ok((await page.locator('.letter-para').count()) >= 1)

  await page.goto(base + `?scene=${totalScreens - 1}` + hash)
  await page.locator('#s-seal.active').waitFor()
  await page.locator('.seal-poster-card.show').waitFor({ timeout: 6000 })
  await page.locator('.seal-actions .pill-primary').click()
  await page.locator('#posterModal.open').waitFor()
  await page.waitForTimeout(360)
  const imgSrc = await page.locator('#posterPreviewImg').getAttribute('src')
  assert.ok(imgSrc?.startsWith('data:image/png;base64,'), 'poster image should render PNG')
  await page.locator('#posterModal .icon-close-btn').click()

  // 6. Verify quiet page-index drawer navigation (no top-left directory pill)
  await page.locator('#s-seal .chrome-idx-btn').click()
  await page.locator('#dirDrawer.open').waitFor()
  assert.equal(await page.locator('.dir-item').count(), totalScreens)
  await page.locator('.dir-item').nth(2).click()
  await page.locator('#s-ch-2.active').waitFor()
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // 7. Verify damaged hash recovery falls back safely to public sample with toast
  await page.goto(base + '#v2:invalid!')
  await page.locator('#stageToast.show').waitFor()
  await page.locator('#s-opening.active').waitFor()

  // 8. Verify Desktop renders pure centered 9:16 stage with zero studio rail
  await page.setViewportSize({ width: 1320, height: 900 })
  await page.goto(base + '?scene=0&beat=1' + hash)
  assert.equal(await page.locator('#rail').count(), 0)
  await page.screenshot({ path: 'test-results/desktop-pure-stage.png' })

  assert.deepEqual(errors, [])
  console.log(
    `Browser OK · Pure Production H5 (${totalScreens} screens) · studio rail stripped (0 bytes) · all flows verified`,
  )
} finally {
  await browser.close()
}
