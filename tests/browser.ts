import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { encode, parseJson } from '../src/model'

const inputPath = process.argv[2] ?? 'examples/sample.json'
const capsule = parseJson(readFileSync(inputPath, 'utf-8'))
const totalScreens = capsule.chapters.length + 3
const hash = encode(capsule)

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

  // 1. Load via #v2: URL hash -> Opening orbit -> clickable Hero Capsule
  await page.goto(base + '?scene=0&beat=1' + hash)
  await page.locator('#heroCapAnchor.clickable').waitFor()
  await page.locator('#s1TitleBlock.show').waitFor()
  assert.equal(await page.locator('.prog-seg').count(), totalScreens)

  // 2. Click Hero Capsule -> 4-stage sequential morph -> ChatGPT AI bubble appears
  await page.locator('#heroCapAnchor').click()
  await page.locator('.ai-bubble-shell.mounted').waitFor({ timeout: 7000 })

  // 3. Thinking trace + Frosted Glass Veil -> Scene 2 (rhythm) transition
  await page.goto(base + '?scene=0&beat=5' + hash)
  await page.locator('.user-bubble.show').waitFor()
  await page.locator('.thinking-block.show').waitFor()
  await page.locator('#frostedVeil.active').waitFor({ timeout: 7000 })
  await page.locator('#s-ch-1.active').waitFor({ timeout: 7000 })

  // 4. Traverse ALL dynamic screens (P02..P14) in reduced-motion settled state to verify full layouts
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (let idx = 1; idx < totalScreens; idx++) {
    await page.goto(base + `?scene=${idx}` + hash)
    await page.locator('.scene.active').waitFor()
    await page.waitForTimeout(320)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    assert.equal(overflow, false, `horizontal overflow on scene ${idx}`)
    await page.screenshot({ path: `test-results/scene-${String(idx + 1).padStart(2, '0')}.png` })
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
  await page.waitForTimeout(380)
  const imgSrc = await page.locator('#posterPreviewImg').getAttribute('src')
  assert.ok(imgSrc?.startsWith('data:image/png;base64,'), 'poster image should render PNG')
  await page.screenshot({ path: 'test-results/poster-modal.png' })
  await page.locator('#posterModal .icon-close-btn').click()

  // 6. Verify Directory Drawer navigation
  await page.locator('#s-seal .chrome-dir-btn').click()
  await page.locator('#dirDrawer.open').waitFor()
  await page.waitForTimeout(360)
  await page.screenshot({ path: 'test-results/directory-drawer.png' })
  assert.equal(await page.locator('.dir-item').count(), totalScreens)
  await page.locator('.dir-item').nth(2).click()
  await page.locator('#s-ch-2.active').waitFor()
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // 7. Verify damaged hash recovery falls back safely to public sample with toast
  await page.goto(base + '#v2:invalid!')
  await page.locator('#stageToast.show').waitFor()
  await page.locator('#s-opening.active').waitFor()

  // 8. Verify Desktop Studio Rail & Clean Stage toggle
  await page.setViewportSize({ width: 1320, height: 900 })
  await page.goto(base + '?scene=0&beat=1' + hash)
  assert.equal(await page.locator('#rail').isVisible(), true)
  assert.equal(await page.locator('#sceneNav .scene-btn').count(), totalScreens)
  await page.locator('#btnHideRail').click()
  assert.equal(await page.locator('#studio.clean-mode').count(), 1)
  assert.equal(await page.locator('#rail').isVisible(), false)
  await page.locator('#btnShowRail').click()
  assert.equal(await page.locator('#rail').isVisible(), true)

  assert.deepEqual(errors, [])
  console.log(
    `Browser OK · Capsule v2 (${totalScreens} screens) · morph, frosted veil, all chapters, letter, 3:4 poster, directory, hash recovery & desktop studio verified`,
  )
} finally {
  await browser.close()
}
