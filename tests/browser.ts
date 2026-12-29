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

  // Opening the bare URL must not silently start a fictional or personal report.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(base)
  const guide = page.locator('.entry-guide.active')
  await guide.locator('#s1TitleBlock.show').waitFor()
  assert.equal(await page.locator('.scene').count(), 1)
  assert.equal(await page.locator('.prog-seg').count(), 0)
  const guideTitle = '如何生成你的年度胶囊？'
  const guideButton = guide.getByRole('button', { name: guideTitle })
  const instructions = page.getByRole('dialog', { name: guideTitle })
  await guideButton.click()
  await instructions.waitFor()
  const details = instructions.getByRole('link', { name: '查看详情' })
  assert.equal(await details.getAttribute('href'), 'https://github.com/agentcapsule/recap#2026-%E5%B9%B4%E5%BA%A6%E8%83%B6%E5%9B%8A')
  assert.equal(await details.getAttribute('target'), '_blank')
  await page.keyboard.press('Shift+Tab')
  assert.ok(await details.evaluate(el => document.activeElement === el))
  const command = await instructions.locator('.entry-prompt').innerText()
  assert.match(command, /npx skills add agentcapsule\/recap --skill capsule-recap -g/)
  await page.keyboard.press('Escape')
  assert.ok(await guideButton.evaluate(el => document.activeElement === el))
  await guide.locator('#heroCapAnchor').press('Enter')
  await instructions.getByRole('button', { name: '关闭生成说明' }).click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('m')
  assert.ok(await guide.isVisible())
  assert.equal(await page.locator('#dirDrawer.open').count(), 0)
  await page.screenshot({ path: 'test-results/entry-mobile.png' })
  for (const [width, height] of [[320, 568], [375, 553], [667, 375], [1320, 900]]) {
    await page.setViewportSize({ width, height })
    const layout = await guide.evaluate(el => {
      const canvas = el.querySelector<HTMLCanvasElement>('.hero-cap-canvas')!
      const box = canvas.getBoundingClientRect()
      const title = el.querySelector('#s1TitleBlock')!.getBoundingClientRect()
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      return {
        fits: el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1,
        separate: box.bottom <= title.top || box.right <= title.left,
        drawn: pixels.data.some((v, i) => i % 4 === 3 && v > 128),
      }
    })
    assert.deepEqual(layout, { fits: true, separate: true, drawn: true }, `guide at ${width}×${height}`)
    await page.screenshot({ path: `test-results/entry-${width}.png` })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await guide.getByRole('link', { name: '查看示例' }).click()
  await page.locator('#s-ch-1').waitFor({ state: 'attached' })
  assert.equal(new URL(page.url()).hash, '#sample')
  await page.keyboard.press('End')
  await page.locator('#sealCapAnchor.clickable').click()
  const generate = page.getByRole('button', { name: '生成我的胶囊' })
  await generate.waitFor()
  assert.equal(await page.locator('#s-seal .seal-save-btn, #s-seal .seal-save-hint').count(), 0)
  await generate.click()
  await instructions.waitFor()
  assert.ok(await details.isVisible())
  assert.equal(await instructions.locator('.entry-prompt').innerText(), command)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Escape')
  assert.ok(await generate.evaluate(el => document.activeElement === el))
  assert.ok(await page.locator('#s-seal.active .seal-gallery.open').isVisible())
  await page.goBack()
  await guide.waitFor()
  const retry = page.waitForEvent('filechooser')
  await guide.getByRole('button', { name: '导入 JSON' }).click()
  await (await retry).setFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await page.locator('#stageToast.show').waitFor()
  assert.ok(await guide.isVisible())
  assert.equal(new URL(page.url()).hash, '')
  const chooser = page.waitForEvent('filechooser')
  await guide.getByRole('button', { name: '导入 JSON' }).click()
  await (await chooser).setFiles(inputPath)
  await page.locator('#s-opening.active:not(.entry-guide)').waitFor()
  assert.equal(await page.locator('#s-seal .generate-btn').count(), 0)
  assert.equal(new URL(page.url()).hash, hash)
  assert.equal(await page.locator('.prog-seg').count(), totalScreens)
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // 1. Load via #v2: URL hash -> Opening orbit -> clickable Hero Capsule (no top-left directory button)
  await page.goto(base + '?scene=0&beat=1' + hash)
  await page.locator('#heroCapAnchor.clickable').waitFor()
  await page.locator('#s1TitleBlock.show').waitFor()
  assert.equal(await page.locator('.prog-seg').count(), totalScreens)
  assert.equal(await page.locator('#rail').count(), 0)
  assert.equal(await page.locator('.stage-dir-fab').count(), 0)
  assert.equal(await page.locator('.chrome-dir-btn').count(), 0)
  assert.equal(await page.locator('.foot-arrow').count(), 0)
  assert.ok((await page.locator('.foot-brand-en').count()) >= totalScreens)
  assert.ok((await page.locator('.foot-brand-cn').count()) >= totalScreens)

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

  // 4. Traverse all dynamic screens in reduced-motion settled state
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (let idx = 1; idx < totalScreens; idx++) {
    await page.goto(base + `?scene=${idx}` + hash)
    await page.locator('.scene.active').waitFor()
    await page.waitForTimeout(320)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    assert.equal(overflow, false, `horizontal overflow on scene ${idx}`)
    const chapter = capsule.chapters[idx - 1]
    if (chapter?.type === 'clock') {
      const dial = page.locator('.scene.active .clock-dial-wrap.show canvas')
      await dial.waitFor()
      const peak = chapter.hours.indexOf(Math.max(...chapter.hours))
      assert.equal(await dial.getAttribute('aria-valuenow'), String(peak))
      const bounds = await dial.boundingBox()
      assert.ok(bounds)
      await dial.click({ position: { x: bounds.width * .8, y: bounds.height * .5 } })
      assert.equal(await dial.getAttribute('aria-valuenow'), '6')
      await dial.press('Home')
      assert.equal(await dial.getAttribute('aria-valuenow'), '0')
      await dial.press('ArrowRight')
      assert.equal(await dial.getAttribute('aria-valuenow'), '1')
    } else if (chapter?.type === 'portrait') {
      const scene = page.locator('.scene.active')
      const buttons = scene.locator('.portrait-tag')
      const evidence = scene.locator('.portrait-evidence')
      const entries = [...chapter.tags]
      if (chapter.mbti) entries.push({ label: '猜测 · ' + chapter.mbti.guess, evidence: chapter.mbti.evidence })
      await scene.locator('.portrait-title.show').waitFor()
      assert.deepEqual(await scene.locator('.portrait-summary').allTextContents(), chapter.summary ? [chapter.summary] : [])
      assert.equal(await scene.locator('.portrait-title').textContent(), chapter.title)
      assert.deepEqual(await buttons.allTextContents(), entries.map(t => t.label))
      assert.ok(await evidence.isHidden())
      for (const [i, entry] of entries.entries()) {
        await buttons.nth(i).click()
        assert.equal(await buttons.nth(i).getAttribute('aria-expanded'), 'true')
        assert.equal(await scene.locator('.portrait-tag[aria-expanded=true]').count(), 1)
        assert.ok(await evidence.isVisible())
        assert.equal(await evidence.textContent(), entry.evidence)
      }
      await buttons.last().click()
      assert.ok(await evidence.isHidden())
    } else if (chapter?.type === 'moments') {
      const entries = page.locator('.scene.active .memory-moment')
      await entries.last().waitFor()
      assert.deepEqual(await entries.locator('mark').allTextContents(), chapter.items.map(item => item.phrase))
      assert.deepEqual(await entries.locator(':scope > span').allTextContents(), chapter.items.map(item => item.text))
    }
  }

  // 5. Verify P13 Letter scrollability & P14 Two-Stage Seal -> Unfold 3:4 Poster Carousel
  await page.goto(base + `?scene=${totalScreens - 2}` + hash)
  await page.locator('#s-letter.active').waitFor()
  assert.ok((await page.locator('.letter-para').count()) >= 1)
  const [letterDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#letterSaveBtn').click(),
  ])
  assert.match(letterDownload.suggestedFilename(), /^capsule-\d+-letter(?:-1)?\.png$/)
  const png = readFileSync(await letterDownload.path())
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), 1080)
  assert.ok(png.readUInt32BE(20) > 600)

  await page.goto(base + `?scene=${totalScreens - 1}` + hash)
  await page.locator('#s-seal.active').waitFor()
  await page.locator('#sealCapAnchor.clickable').waitFor({ timeout: 6000 })
  await page.locator('#sealCapAnchor').click()
  await page.locator('.seal-gallery.open').waitFor({ timeout: 4000 })
  assert.equal(await page.locator('#s-seal .generate-btn').count(), 0)
  await page.waitForTimeout(300)
  assert.equal(await page.locator('.poster-caption').count(), 0)
  const firstSrc = await page.locator('#sealPosterImg').getAttribute('src')
  assert.ok(firstSrc?.startsWith('data:image/png;base64,'), 'first poster slide should render PNG')

  const labels: string[] = []
  const hasClock = capsule.chapters.some(ch => ch.type === 'clock')
  if (!hasClock || capsule.chapters.some(ch => ch.type === 'rhythm')) labels.push('年度全景')
  if (hasClock) labels.push('聊天生物钟')
  if (capsule.chapters.some(ch => ch.type === 'portrait')) labels.push('年度画像')
  capsule.posters?.forEach((_, i) => labels.push(`年度摘录 ${i + 1}`))
  assert.equal(await page.locator('.poster-dot').count(), labels.length)
  for (const [i, label] of labels.entries()) {
    assert.equal(await page.locator('.poster-dot[aria-current="true"]').getAttribute('aria-label'), label)
    const [min, max, alpha] = await page.locator('#sealPosterImg').evaluate(async el => {
      const img = el as HTMLImageElement
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const g = canvas.getContext('2d')!
      g.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1)
      const [r, gValue, b, a] = g.getImageData(0, 0, 1, 1).data
      return [Math.min(r, gValue, b), Math.max(r, gValue, b), a]
    })
    assert.equal(alpha, 255)
    assert.ok(i % 2 === 0 ? max < 80 : min > 180, 'wrong paper for poster ' + i)
    if (labels.length > 1) {
      await page.locator('.poster-nav-btn.next').click()
      await page.waitForTimeout(400)
    }
  }

  // Verify clicking Save on Desktop invokes direct PNG download immediately
  const downloadPromise = page.waitForEvent('download')
  await page.locator('#sealSaveBtn').click()
  const download = await downloadPromise
  assert.ok(download.suggestedFilename().endsWith('.png'), `expected .png download, got ${download.suggestedFilename()}`)

  // 6. Verify quiet page-index drawer navigation (no top-left directory pill)
  await page.locator('#s-seal .chrome-idx-btn').click()
  await page.locator('#dirDrawer.open').waitFor()
  assert.equal(await page.locator('.dir-item').count(), totalScreens)
  await page.locator('.dir-item').nth(2).click()
  await page.locator('#s-ch-2.active').waitFor()
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // 7. A damaged link offers recovery without substituting sample data.
  await page.goto(base + '#v2:invalid!')
  await guide.locator('#s1TitleBlock.show').waitFor()
  assert.match(await guide.innerText(), /链接不完整或已损坏/)
  assert.equal(await page.locator('#s-ch-1').count(), 0)

  // 8. Verify short mobile viewport (iPhone SE Safari bars 375x553) has zero clipping on clock
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 553 })
  const clockIndex = capsule.chapters.findIndex(ch => ch.type === 'clock') + 1
  await page.goto(base + '?scene=' + clockIndex + hash)
  await page.locator('#s-ch-' + clockIndex + '.active').waitFor()
  await page.waitForTimeout(260)
  const seClip = await page.evaluate(() => {
    const sec = document.querySelector('.scene.active') as HTMLElement
    const body = sec.querySelector('.scene-body') as HTMLElement
    return {
      horiz: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      secOverflow: sec.scrollHeight - sec.clientHeight,
      bodyOverflow: body.scrollHeight - body.clientHeight,
    }
  })
  assert.equal(seClip.horiz, 0, '375x553 horizontal overflow')
  assert.ok(seClip.secOverflow <= 2, `375x553 section overflow: ${seClip.secOverflow}`)
  assert.ok(seClip.bodyOverflow <= 2, `375x553 P04 body overflow: ${seClip.bodyOverflow}`)
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // 9. Verify Tablet Portrait (768x1024) keeps centered 9:16 stage instead of over-stretching
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto(base + '?scene=0&beat=1' + hash)
  const tabletStageW = await page.evaluate(() =>
    Math.round((document.getElementById('stage') as HTMLElement).getBoundingClientRect().width),
  )
  assert.ok(tabletStageW < 500, `tablet stage should stay centered narrow frame, got ${tabletStageW}`)

  // 10. Verify Desktop renders pure centered 9:16 stage with static darkroom atmosphere
  await page.setViewportSize({ width: 1320, height: 900 })
  await page.goto(base + '?scene=0&beat=1' + hash)
  assert.equal(await page.locator('#rail').count(), 0)
  assert.equal(await page.locator('#signalField').count(), 0)
  await page.locator('#s1TitleBlock.show').waitFor()
  const stage = page.locator('#stage')
  const atmosphere = page.locator('#stageAtmosphere')
  const frame = await stage.boundingBox()
  assert.ok(frame && frame.width <= 390 && frame.height <= 844)
  assert.ok(Math.abs(frame.x + frame.width / 2 - 660) < 1)
  assert.deepEqual(await atmosphere.boundingBox(), frame)
  assert.equal(await stage.getAttribute('data-cover'), 'true')
  assert.notEqual(await stage.evaluate(el => getComputedStyle(el).boxShadow), 'none')
  const tint = () => page.locator('#appShell').evaluate(el => el.style.getPropertyValue('--prism'))
  const coverTint = await tint()
  assert.ok(coverTint)
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'test-results/desktop-pure-stage.png' })
  await page.keyboard.press('ArrowRight')
  await page.locator('#s-ch-1.active').waitFor()
  assert.equal(await stage.getAttribute('data-cover'), 'false')
  assert.notEqual(await tint(), coverTint)
  await page.locator('#s-ch-1 .chrome-idx-btn').click()
  await page.locator('#dirDrawer.open').waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowLeft')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#s1TitleBlock.show').waitFor()
  await page.waitForTimeout(900)
  assert.deepEqual(await atmosphere.boundingBox(), await stage.boundingBox())
  assert.equal(await stage.getAttribute('data-cover'), 'true')
  await page.screenshot({ path: 'test-results/signal-mobile.png' })

  assert.deepEqual(errors, [])
  console.log(
    `Browser OK · Pure Production H5 (${totalScreens} screens) · studio rail stripped (0 bytes) · all flows verified`,
  )
} finally {
  await browser.close()
}
