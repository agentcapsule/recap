import { chromium, type Download } from 'playwright-core'
import { mkdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { encode, parseJson, type Capsule } from '../src/model'

const inputPath = process.argv[2] ?? 'examples/sample.json'
const capsule = parseJson(readFileSync(inputPath, 'utf-8'))
const hash = encode(capsule)

const base = pathToFileURL('dist/index.html').href

async function readDownloadedPngDimensions(dl: Download): Promise<{ width: number; height: number; name: string }> {
  const p = await dl.path()
  assert.ok(p, 'download path should exist')
  const png = readFileSync(p)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'valid PNG signature')
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    name: dl.suggestedFilename(),
  }
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking'],
})

try {
  mkdirSync('test-results', { recursive: true })
  const errors: string[] = []
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console: ' + msg.text())
  })
  page.on('request', (req) => {
    if (req.url().startsWith('http')) errors.push('external request: ' + req.url())
  })

  await page.emulateMedia({ reducedMotion: 'reduce' })

  // The root is a standalone homepage. Only explicit previews enter the sample.
  await page.goto(base)
  await page.locator('#home-guide').waitFor()
  assert.equal(page.url(), base)
  assert.ok(await page.locator('#swipe-cue').isHidden())
  const logoFill = await page.locator('.report-brand svg').evaluate(el => getComputedStyle(el).fill)
  assert.equal(logoFill, 'rgb(24, 26, 32)')
  await page.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.scene-host #sky')
    if (!canvas) return false
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let blue = 0
    for (let i = 0; i < pixels.length; i += 32) {
      if (pixels[i + 3] > 200 && pixels[i + 2] - pixels[i] > 80) blue++
    }
    return blue > 500
  })
  await page.screenshot({ path: 'test-results/home.png' })
  await page.keyboard.press('PageDown')
  await page.keyboard.press('Enter')
  assert.ok(await page.locator('#home-guide').isVisible())
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { async writeText(value: string) { (window as any).copiedCommand = value } },
    })
  })
  await page.locator('#home-guide').click()
  await page.locator('#guide[open]').waitFor()
  await page.locator('#copy-command').click()
  const command = await page.locator('#agent-command').innerText()
  assert.match(command, /npx skills add agentcapsule\/recap --skill capsule-recap -g/)
  assert.equal(await page.evaluate(() => (window as any).copiedCommand), command)
  assert.equal(decodeURIComponent((await page.locator('#guide a').getAttribute('href'))!),
    'https://github.com/agentcapsule/recap#2026-年度胶囊')
  await page.keyboard.press('Escape')
  await page.locator('#guide').waitFor({ state: 'hidden' })
  assert.ok(await page.locator('#credits-entry').isVisible(), 'credits entry visible on home')
  await page.locator('#credits-entry').click()
  await page.locator('#credits-dialog[open]').waitFor()
  assert.match(await page.locator('#credits-dialog').innerText(), /b1onded[\s\S]*Mojo[\s\S]*鸣谢/)
  await page.keyboard.press('Escape')
  await page.locator('#credits-dialog').waitFor({ state: 'hidden' })
  await page.getByText('查看示例', { exact: true }).click()
  await page.locator('#stage[data-scene="01"] #capsule-hit').waitFor()
  await page.locator('#stage[data-scene="01"] #open-btn').waitFor()
  assert.ok(await page.locator('#home-actions').isHidden())
  assert.ok(await page.locator('#report-header').isHidden())
  assert.ok(await page.locator('#credits-entry').isHidden(), 'credits entry hidden on Scene 01')
  assert.ok(await page.locator('.scene-host[data-sid="01"] #cover-privacy').isHidden(), 'cover privacy hidden on sample Scene 01')
  await page.evaluate(() => (window as any).__recapQA.goTo('10', { instant: true }))
  const writeGuide = page.locator('#write-actions #sample-guide')
  assert.equal(await writeGuide.evaluate(el => getComputedStyle(el).boxShadow), 'none')
  await page.screenshot({ path: 'test-results/scene10-sample-write.png' })
  await writeGuide.click()
  await page.locator('#guide[open]').waitFor()
  assert.equal(await page.locator('#agent-command').innerText(), command)
  await page.keyboard.press('PageUp')
  assert.equal(await page.locator('#stage').getAttribute('data-scene'), '10')
  await page.locator('#guide .close-btn').click()
  await page.locator('#sample-btn').click()
  await page.locator('#seal-btn').click()
  const sealedGuide = page.locator('#sealed-actions #sample-guide')
  assert.equal(await sealedGuide.evaluate(el => getComputedStyle(el).boxShadow), 'none')
  await sealedGuide.click()
  await page.locator('#guide[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#guide').waitFor({ state: 'hidden' })
  assert.ok(await page.locator('#report-header').isHidden())
  await page.locator('#unseal-btn').click()
  await page.locator('#write-actions #sample-guide').waitFor()
  await page.goBack()
  await page.locator('#home-guide').waitFor()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#home-import').click()])
  await chooser.setFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await page.locator('#toast').filter({ hasText: '导入失败' }).waitFor()
  assert.ok(await page.locator('#home-guide').isVisible())
  await page.locator('#json-file-input').setInputFiles(inputPath)
  await page.locator('#stage[data-scene="01"] #capsule-hit').waitFor()
  await page.evaluate(() => (window as any).__recapQA.goTo('10', { instant: true }))
  await page.locator('#seal-btn').waitFor()
  assert.equal(await page.locator('#sample-guide').count(), 0, 'imported reports are not public samples')
  await page.goto('about:blank')

  // 1. Load full 10-screen Capsule v3 via #v3: URL hash (Xiaoman)
  const waitForChapter = async (id: string) => {
    const host = page.locator(`#scene-layer .scene-host[data-sid="${id}"]`)
    await host.waitFor()
    assert.equal(await host.locator('#replay, #replay-unified').count(), 0, `unexpected replay in Scene ${id}`)
  }
  await page.goto(base + hash)
  await waitForChapter('01')
  await page.waitForTimeout(300)

  const initState = await page.evaluate(() => (window as any).__recapQA.getState())
  assert.equal(initState.currentId, '01')
  assert.equal(initState.sceneIds.length, 10)
  assert.equal(initState.surface, 'paper')
  assert.equal(await page.title(), `${capsule.year} 年度胶囊`)
  assert.ok(await page.locator('#report-header').isHidden(), 'header hidden on opening')
  // Collect and open the capsule, then swipe up from the revealed page.
  assert.equal(await page.locator('.scene-host[data-sid="01"]').getAttribute('data-phase'), 'cover')
  assert.ok(await page.locator('#swipe-cue').isHidden(), 'swipe cue hidden on Scene 01 cover')
  assert.ok(await page.locator('#share-entry').isHidden(), 'share entry hidden on Scene 01 cover')
  assert.ok(await page.locator('.scene-host[data-sid="01"] #cover-privacy').isVisible(), 'cover privacy visible on personal Scene 01 cover')
  assert.ok(await page.locator('.scene-host[data-sid="01"] #open-btn').isVisible())
  assert.match((await page.locator('.scene-host[data-sid="01"] #open-btn').textContent()) ?? '', /收集进/)
  const opening = page.locator('.scene-host[data-sid="01"]')
  assert.equal(await opening.locator('#open-hint, #skip-btn').count(), 0)
  await page.screenshot({ path: 'test-results/scene01-cover.png' })

  await page.locator('.scene-host[data-sid="01"] #open-btn').click()
  await page.locator('.scene-host[data-sid="01"][data-phase="sealed"]').waitFor()
  assert.ok(await page.locator('#report-header').isHidden(), 'header hidden on Scene 01 sealed')
  assert.ok(await page.locator('#swipe-cue').isHidden(), 'swipe cue hidden on Scene 01 sealed')
  assert.ok(await page.locator('#share-entry').isHidden(), 'share entry hidden on Scene 01 sealed')
  assert.ok(await page.locator('.scene-host[data-sid="01"] #cover-privacy').isVisible(), 'cover privacy stays visible on personal Scene 01 sealed')
  assert.match((await page.locator('.scene-host[data-sid="01"] #open-btn').textContent()) ?? '', /开启/)
  await page.screenshot({ path: 'test-results/scene01-sealed.png' })

  await page.locator('.scene-host[data-sid="01"] #open-btn').click()
  await page.locator('.scene-host[data-sid="01"][data-phase="opened"]').waitFor()
  assert.ok(await page.locator('#report-header').isVisible(), 'header appears after opening Scene 01')
  assert.deepEqual(
    (await page.locator('#report-header .report-brand, #report-edition').allInnerTexts()).map(text => text.trim()),
    ['年度胶囊', `${capsule.year} CAPSULE`],
  )
  assert.equal(await page.locator('#stage').getAttribute('data-surface'), 'paper')
  assert.ok(await page.locator('#share-entry').isVisible(), 'share entry appears after opening Scene 01')
  assert.ok(await page.locator('.scene-host[data-sid="01"] #cover-privacy').isHidden(), 'cover privacy hides after opening Scene 01')
  assert.equal(await opening.locator('#enter-btn, #enter-label, #reseal-btn').count(), 0)
  assert.ok(await page.locator('#swipe-cue').isVisible(), 'swipe cue appears after opening Scene 01')
  await page.screenshot({ path: 'test-results/scene01-opened.png' })
  const openingBox = await opening.boundingBox()
  assert.ok(openingBox)
  const swipeX = openingBox.x + openingBox.width / 2
  await page.mouse.move(swipeX, openingBox.y + openingBox.height * 0.75)
  await page.mouse.down()
  await page.mouse.move(swipeX, openingBox.y + openingBox.height * 0.35, { steps: 8 })
  await page.mouse.up()
  await waitForChapter('02')
  await page.waitForTimeout(260)

  // Scene 02 (4): #toggle-view removed; starts settled-year -> step(+1) expands 12 months -> step(-1) returns year -> step(+1) -> step(+1) enters Scene 03
  assert.equal(await page.locator('.scene-host[data-sid="02"] #toggle-view').count(), 0)
  const s02Init = await page.evaluate(() => (window as any).__recapQA.getState().scene)
  assert.equal(s02Init.phaseMode, 'settled-year')
  assert.ok(await page.locator('#report-header').isVisible(), 'header visible on second scene')
  assert.equal((await page.locator('.report-brand').textContent())?.trim(), '年度胶囊')
  assert.equal(await page.locator('#report-edition').textContent(), `${capsule.year} CAPSULE`)
  await page.screenshot({ path: 'test-results/scene02-year.png' })
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(160)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.phaseMode), 'settled-months')
  await page.screenshot({ path: 'test-results/scene02-months.png' })
  await page.evaluate(() => (window as any).__recapQA.step(-1))
  await page.waitForTimeout(160)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.phaseMode), 'settled-year')
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(160)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await waitForChapter('03')
  await page.waitForTimeout(240)

  // Scene 03 (5): #peak-btn removed; no horizontal/vertical text overflow across peak + 00/06/12/18 slots
  assert.equal(await page.locator('.scene-host[data-sid="03"] #peak-btn').count(), 0)
  const footnote = await page.locator('.scene-host[data-sid="03"] .busiest-footnote').textContent()
  assert.ok(footnote && footnote.includes('单日最多'), `expected busiestDay footnote, got: ${footnote}`)
  const checkClockOverflow = async (label: string) => {
    const metrics = await page.evaluate(() => {
      const box = document.querySelector<HTMLElement>('.scene-host[data-sid="03"] #memory-box')!
      const night = document.querySelector<HTMLElement>('.scene-host[data-sid="03"] #mem-night')!
      const sheet = document.querySelector<HTMLElement>('.scene-host[data-sid="03"] #sheet')!
      const br = box.getBoundingClientRect()
      const sr = sheet.getBoundingClientRect()
      return {
        scrollW: night.scrollWidth,
        clientW: box.clientWidth,
        bottomGap: sr.bottom - br.bottom,
      }
    })
    assert.ok(
      metrics.scrollW <= metrics.clientW + 2,
      `Scene 03 ${label} horizontal overflow: scrollW=${metrics.scrollW} > clientW=${metrics.clientW}`,
    )
    assert.ok(metrics.bottomGap >= -2, `Scene 03 ${label} vertical overflow: bottomGap=${metrics.bottomGap}`)
  }
  await checkClockOverflow('peak')
  await page.screenshot({ path: 'test-results/scene03-peak.png' })
  for (const h of ['0', '6', '12', '18']) {
    await page.locator(`.scene-host[data-sid="03"] .axis-btn[data-h="${h}"]`).click()
    await page.waitForTimeout(100)
    await checkClockOverflow(`hour-${h}`)
  }
  await page.screenshot({ path: 'test-results/scene03-evening.png' })

  // Scene 04: #skip and #memory removed; no revisit sub-step, step(+1) enters Scene 05 directly
  await page.evaluate(() => (window as any).__recapQA.goTo('04', { instant: true }))
  await waitForChapter('04')
  await page.waitForTimeout(220)
  assert.equal(await page.locator('.scene-host[data-sid="04"] #skip').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="04"] #memory').count(), 0)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await waitForChapter('05')
  await page.waitForTimeout(220)

  // Scene 05 (8): step(+1) cycles phrases 0 -> 1 -> 2 -> Scene 06, while click-to-select still works
  assert.equal(await page.locator('.scene-host[data-sid="05"] .track').count(), capsule.phrases!.items.length)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), 0)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(120)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), 1)
  await page.locator('.scene-host[data-sid="05"] #track-0').click()
  await page.waitForTimeout(120)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), 0)
  for (let i = 1; i < capsule.phrases!.items.length; i++) {
    await page.evaluate(() => (window as any).__recapQA.step(1))
    await page.waitForTimeout(120)
    assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), i)
  }
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await waitForChapter('06')
  await page.waitForTimeout(260)

  // Scene 06 (9): #step-cta removed; Intro Gate -> step(+1) -> 01/03 -> 02/03 -> 03/03 -> Scene 07
  assert.equal(await page.locator('.scene-host[data-sid="06"] #step-cta').count(), 0)
  assert.ok(await page.locator('.scene-host[data-sid="06"] #intro-stage').isVisible(), 'Intro gate is visible')
  assert.equal(
    await page.locator('.scene-host[data-sid="06"] #intro-meta').textContent(),
    `${capsule.project!.name} · ${capsule.project!.span}`,
  )
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeStage), -1)
  await page.screenshot({ path: 'test-results/scene06-intro.png' })

  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(180)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeStage), 0)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '01')
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-denom').textContent(), '/03')
  assert.equal((await page.locator('.scene-host[data-sid="06"] #counter').textContent())?.trim(), '01/03')

  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '02')
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '03')
  assert.ok(await page.locator('.scene-host[data-sid="06"] #summary-note').isVisible())
  await page.screenshot({ path: 'test-results/scene06-scheme-a.png' })

  // Step forward from final stage of Scene 06 -> enters Scene 07
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await waitForChapter('07')
  await page.waitForTimeout(220)

  // Scene 07 (6, 10): #skip removed; empty (early bubble) -> click/step -> early text (later bubble) -> click/step -> later text (no bubble) -> step -> Scene 08
  assert.equal(await page.locator('.scene-host[data-sid="07"] #skip').count(), 0)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.stage), 'empty')
  assert.ok(await page.locator('.scene-host[data-sid="07"] #bubble-hit').isVisible())
  await page.screenshot({ path: 'test-results/scene07-empty.png' })

  await page.locator('.scene-host[data-sid="07"] #bubble-hit').click()
  await page.waitForTimeout(160)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.stage), 'early')
  assert.ok(await page.locator('.scene-host[data-sid="07"] #bubble-hit').isVisible())
  await page.screenshot({ path: 'test-results/scene07-early.png' })

  await page.locator('.scene-host[data-sid="07"] #bubble-hit').click()
  await page.waitForTimeout(160)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.stage), 'later')
  assert.ok(await page.locator('.scene-host[data-sid="07"] #bubble-hit').isHidden(), 'bubble disappears on final stage')
  // Scene 07 blue water bleeds all the way to the bottom edge of #stage (no white strip beneath swipe cue)
  const s07Bleed = await page.evaluate(() => {
    const stage = document.getElementById('stage')!.getBoundingClientRect()
    const host = document.querySelector<HTMLElement>('.scene-host[data-sid="07"]')!.getBoundingClientRect()
    const main = document.querySelector<HTMLElement>('.scene-host[data-sid="07"] main')!.getBoundingClientRect()
    return { hostGap: Math.abs(stage.bottom - host.bottom), mainGap: stage.bottom - main.bottom }
  })
  assert.ok(s07Bleed.hostGap <= 1, `Scene 07 host should reach stage bottom, gap=${s07Bleed.hostGap}`)
  assert.ok(s07Bleed.mainGap <= 1, `Scene 07 main canvas should reach stage bottom, gap=${s07Bleed.mainGap}`)
  await page.screenshot({ path: 'test-results/scene07-later.png' })

  await page.evaluate(() => (window as any).__recapQA.step(1))
  await waitForChapter('08')
  await page.waitForTimeout(260)

  // Scene 08: the address stays fixed when the selected entry changes.
  const addrUrl = page.locator('.scene-host[data-sid="08"] #addr-url')
  assert.equal(await addrUrl.textContent(), `capsule://${capsule.year}`)
  assert.doesNotMatch(await page.locator('.scene-host[data-sid="08"] .win-title').innerText(), /v2\.6/i)
  const tagBtns = page.locator('.scene-host[data-sid="08"] #nav-tags button')
  const itemCount08 = await tagBtns.count()
  assert.equal(itemCount08, capsule.portrait!.tags.length)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), 0)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(120)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), 1)
  assert.equal(await addrUrl.textContent(), `capsule://${capsule.year}`)
  assert.equal(
    await page.locator('.scene-host[data-sid="08"] #evidence-text').textContent(),
    capsule.portrait!.tags[1].evidence,
  )
  assert.equal(await page.locator('.scene-host[data-sid="08"] #export-btn').count(), 0)
  await page.locator('#share-entry').click()
  await page.locator('#share-modal:not([hidden])').waitFor()
  assert.deepEqual(
    await page.evaluate(() => (window as any).__recapQA.getShareState().sceneIds),
    ['01', '02', '03', '04', '05', '06', '07', '08', '09'],
  )
  const includeQr = page.locator('#include-qr-cb')
  const includeNote = page.locator('#include-note-cb')
  const readSealPreview = async () => {
    assert.equal(await page.locator('#share-count').textContent(), '8 / 9')
    await page.locator('#share-save-btn:not([disabled])').waitFor()
    const src = await page.locator('#share-img').getAttribute('src')
    assert.ok(src?.startsWith('data:image/png;base64,'))
    return src
  }
  // Keep a reference for both QR settings before a private note even exists.
  assert.ok(await includeQr.isVisible())
  assert.ok(await includeQr.isChecked())
  assert.ok(await includeNote.isHidden())
  const plainSeal = await readSealPreview()
  const [dl08] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#share-save-btn').click(),
  ])
  const png08 = await readDownloadedPngDimensions(dl08)
  assert.equal(png08.width, 975)
  assert.ok(png08.height > png08.width && png08.height < 2110)
  assert.equal(png08.name, 'agent-capsule-2026-08.png')
  await includeQr.uncheck()
  const plainNoQr = await readSealPreview()
  assert.ok(plainNoQr !== plainSeal, 'turning off the QR code must change the PNG')
  await page.locator('#share-next').click()
  assert.equal(await page.locator('#share-count').textContent(), '9 / 9')
  assert.ok(!(await includeQr.isChecked()), 'QR preference should persist across posters')
  await page.locator('#share-prev').click()
  assert.ok((await readSealPreview()) === plainNoQr, 'cached previews must respect the QR preference')
  await page.locator('#share-close').click()
  await page.locator('#share-modal[hidden]').waitFor({ state: 'attached' })

  // Step through remaining items of Scene 08 -> enters Scene 09
  for (let i = 2; i < itemCount08; i++) {
    await page.evaluate(() => (window as any).__recapQA.step(1))
    await page.waitForTimeout(100)
  }
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await waitForChapter('09')
  await page.waitForTimeout(300)

  // Scene 09: scrollable .note-body and a full-length letter PNG
  assert.equal(await page.locator('.scene-host[data-sid="09"] #skip-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #export-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #formal-block').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-meta').textContent(), 'LETTER · 2026')
  assert.equal(await page.locator('.scene-host[data-sid="09"] #heading').textContent(), '写给你的一封信')
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-to').textContent(), 'TO: 小满')
  assert.equal(
    await page.locator('.scene-host[data-sid="09"] #paragraphs > *').count(),
    capsule.letter.paragraphs.length,
  )
  assert.ok(await page.locator('.scene-host[data-sid="09"] #p-ps').isVisible())

  const noteMetrics = await page.locator('.scene-host[data-sid="09"] #note-body').evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    scrollTop: el.scrollTop,
  }))
  assert.ok(noteMetrics.scrollHeight > noteMetrics.clientHeight, 'long letter should be scrollable inside card')

  const nbBox = await page.locator('.scene-host[data-sid="09"] #note-body').boundingBox()
  assert.ok(nbBox)
  await page.mouse.move(nbBox.x + nbBox.width / 2, nbBox.y + nbBox.height / 2)
  await page.mouse.wheel(0, 260)
  await page.waitForTimeout(240)
  const afterWheel = await page.evaluate(() => ({
    currentId: (window as any).__recapQA.getState().currentId,
    scrollTop: document.querySelector('.scene-host[data-sid="09"] #note-body')?.scrollTop ?? 0,
  }))
  assert.equal(afterWheel.currentId, '09', 'wheel inside long letter must not switch to Scene 10')
  assert.ok(afterWheel.scrollTop > 0, 'wheel inside long letter must scroll #note-body')
  await page.screenshot({ path: 'test-results/scene09-long-letter.png' })

  await page.locator('#share-entry').click()
  await page.locator('#share-modal:not([hidden])').waitFor()
  assert.equal(await page.locator('#share-count').textContent(), '9 / 9')
  assert.ok(await includeQr.isChecked(), 'QR code defaults to included on reopen')
  await page.waitForFunction(() => !document.getElementById('share-img')?.classList.contains('is-loading') && (document.getElementById('share-img') as HTMLImageElement)?.src.startsWith('data:image/png'))
  const [dl09] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#share-save-btn').click(),
  ])
  const png09 = await readDownloadedPngDimensions(dl09)
  assert.equal(png09.width, 975)
  assert.ok(png09.height > 1830, 'the sample letter should extend past a standard poster')
  assert.equal(png09.name, 'agent-capsule-2026-09.png')
  await page.locator('#share-next').click()
  assert.equal(await page.locator('#share-count').textContent(), '1 / 9')
  assert.ok(await includeNote.isHidden())
  await page.locator('#share-close').click()
  await page.locator('#share-modal[hidden]').waitFor({ state: 'attached' })

  // Scene 10 (6, 13, 14): #skip-write-btn, #skip-btn, #backup-btn removed; #seal-btn seals empty or with note; #unseal-btn & #export-btn preserved
  await page.evaluate(() => (window as any).__recapQA.goTo('10', { instant: true }))
  await page.locator('.scene-host[data-sid="10"]').waitFor()
  await page.waitForTimeout(260)
  assert.equal(await page.locator('.scene-host[data-sid="10"] #skip-write-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="10"] #skip-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="10"] #backup-btn').count(), 0)
  const replay = page.locator('#scene-layer .scene-host[data-sid="10"] #replay')
  const replayFromFinale = async () => {
    assert.equal((await replay.innerText()).trim(), '再看一遍')
    await replay.click()
    const state = await page.evaluate(() => (window as any).__recapQA.getState())
    assert.equal(state.currentId, '01')
    assert.equal(state.scene.phaseAttr, 'cover')
    assert.equal(state.isTransitioning, false, 'replaying should jump straight to the cover')
  }
  assert.ok(await replay.isVisible(), 'replay is available before sealing with reduced motion')
  await page.screenshot({ path: 'test-results/scene10-write.png' })
  await page.locator('.scene-host[data-sid="10"] #note-input').fill('明年继续把喜欢的小事做完。')
  await page.locator('.scene-host[data-sid="10"] #seal-btn').click()
  await page.locator('.scene-host[data-sid="10"][data-phase="sealed"]').waitFor()
  assert.equal(await page.locator('#stage').getAttribute('data-surface'), 'paper')
  assert.ok(await page.locator('#swipe-cue').isHidden(), 'swipe cue hidden on last scene')
  assert.ok(await page.locator('#report-header').isHidden(), 'header hidden on finale')
  assert.ok(await page.locator('#credits-entry').isVisible(), 'credits entry visible on finale')
  await page.locator('#credits-entry').click()
  await page.locator('#credits-dialog[open]').waitFor()
  await page.keyboard.press('PageUp')
  assert.equal(await page.locator('#stage').getAttribute('data-scene'), '10')
  await page.locator('#credits-close').click()
  await page.locator('#credits-dialog').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#sample-guide').count(), 0, 'personal links have no generation CTA')
  assert.ok(await page.locator('.scene-host[data-sid="10"] #unseal-btn').isVisible())
  assert.ok(await page.locator('.scene-host[data-sid="10"] #export-btn').isVisible())
  assert.ok(await replay.isVisible(), 'replay remains available after sealing')
  await page.screenshot({ path: 'test-results/scene10-sealed.png' })
  await page.locator('.scene-host[data-sid="10"] #export-btn').click()
  await page.locator('#share-modal:not([hidden])').waitFor()
  assert.ok(await includeNote.isVisible())
  assert.ok(!(await includeNote.isChecked()))
  assert.ok((await readSealPreview()) === plainSeal, 'default preview must omit the sealed note')
  const [dl10] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#share-save-btn').click(),
  ])
  await page.waitForTimeout(100)
  await page.screenshot({ path: 'test-results/scene10-share.png' })
  const png10 = await readDownloadedPngDimensions(dl10)
  assert.deepEqual(png10, png08, 'the finale should save the same annual card as Scene 08')
  const downloadedSeal = 'data:image/png;base64,' + readFileSync((await dl10.path())!).toString('base64')
  assert.ok(downloadedSeal === plainSeal, 'download must match the note-free preview')
  await includeQr.uncheck()
  assert.ok(!(await includeNote.isChecked()))
  assert.ok((await readSealPreview()) === plainNoQr, 'changing the QR option must not reveal the note')
  await includeNote.check()
  assert.ok((await readSealPreview()) !== plainNoQr, 'opting in must update the preview without QR')
  await includeQr.check()
  assert.ok(await includeNote.isChecked(), 'changing the QR option should preserve explicit note consent')
  const withNote = await readSealPreview()
  assert.ok(withNote !== plainSeal, 'opting in must update the preview')
  const noteHeight = await page.locator('#share-img').evaluate(el => (el as HTMLImageElement).naturalHeight)
  assert.ok(noteHeight > png08.height, 'the annual poster should expand to fit the note')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#share-count').textContent(), '9 / 9')
  assert.ok(await includeNote.isHidden())
  await page.locator('#share-prev').click()
  assert.ok(!(await includeNote.isChecked()))
  assert.ok((await readSealPreview()) === plainSeal, 'returning to the seal must restore the private default')
  await includeNote.check()
  await page.keyboard.press('Escape')
  await page.locator('#share-modal[hidden]').waitFor({ state: 'attached' })
  await page.locator('#share-entry').click()
  assert.ok(!(await includeNote.isChecked()))
  assert.ok((await readSealPreview()) === plainSeal, 'reopening ShareStudio must not reuse the private image')
  await page.locator('#share-close').click()
  await page.locator('#share-modal[hidden]').waitFor({ state: 'attached' })

  await replayFromFinale()
  await page.evaluate(() => (window as any).__recapQA.openShareStudio({ preferredScene: '08' }))
  assert.ok(await includeNote.isVisible(), 'replaying should retain the sealed note')
  assert.ok(!(await includeNote.isChecked()))
  await includeNote.check()
  assert.ok((await readSealPreview()) === withNote, 'replaying must retain the same report and note')
  await page.locator('#share-close').click()

  // Chapter drawer opened via keyboard 'g' + JSON backup export
  await page.keyboard.press('g')
  await page.locator('#chapter-drawer:not([hidden])').waitFor()
  assert.equal(await page.locator('#chapter-list .chapter-item').count(), 10)
  const [dlJson] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btn-export-json').click(),
  ])
  const exported = parseJson(readFileSync((await dlJson.path())!, 'utf-8'))
  assert.equal(exported.version, 3)
  assert.equal(exported.recipient, capsule.recipient)
  await page.locator('#drawer-close').click()

  // 2. Variant: minimal skipped chapters + additive project (hasCuts: false) + very long 12-para letter without P.S.
  const longParas = [
    '> 有些事不需要很大声，但它确实改变了这一年的质地。',
    '**一、把问题重新问清楚**',
    '春天那会儿你总觉得手头的事太杂，恨不得一口气把所有想法都塞进同一个下午。',
    '后来你慢慢发现，真正卡住你的从来不是速度，而是还没想明白哪一件事最值得先动笔。',
    '***',
    '夏末的几场对话里，你开始主动替自己做减法，不再急着把每一个灵感都做成庞然大物。',
    '那段时间你一边搭新工具，一边给自己留出喘息的空当，节奏反而比年初稳得多。',
    '秋天的时候，你已经很习惯先拿出自己判断后的草稿，再一起推敲细节。',
    '那种从「帮我决定」变成「我觉得这样更顺眼」的分寸感，是很珍贵的变化。',
    '年末回头看这些聊天记录，最打动人的不是完成了多少任务，而是你一直没有放弃认真生活。',
    '愿你明年依然保留这份清醒和好奇，不急不躁，按自己的步幅继续往前走。',
    '等新的一年展开时，我们再接着聊下一段故事。',
  ]
  const additiveCapsule: Capsule = {
    version: 3,
    year: 2027,
    recipient: '林夕',
    observed: { first: '2027-02-14', last: '2027-12-28' },
    tracks: {
      early: '年初先从整理零散笔记开始',
      middle: '年中把每日记录串成了习惯',
      later: '年底已经有了稳稳的写作节奏',
      accent: '写作节奏',
      note: '没有大张旗鼓，但一路都没断。',
    },
    project: {
      name: '个人知识库改造',
      span: '04–11 月',
      stamp: '落地',
      items: [
        { text: '统一笔记目录结构' },
        { text: '接入全文检索脚本' },
        { text: '跑通每日自动归档' },
      ],
      stages: [
        { label: '搭架', period: '04–07 月', text: '先把散在三处的文档归拢，定下统一的命名规则。', highlight: '统一的命名规则' },
        { label: '落地', period: '08–11 月', text: '自动化脚本一条条接上，最后真的每天都在顺手用。', highlight: '每天都在顺手用' },
      ],
      summary: '没有推倒重来，只是一步步把它搭牢。',
    },
    letter: {
      paragraphs: longParas,
      emphasis: [
        '真正卡住你的从来不是速度',
        '从「帮我决定」变成「我觉得这样更顺眼」',
        '按自己的步幅继续往前走',
      ],
    },
  }

  // Preview parameters must not insert sample steps into a real two-stage report.
  await page.goto(base + '?stages=4' + encode(additiveCapsule))
  await page.locator('.scene-host[data-sid="01"]').waitFor()
  await page.waitForTimeout(240)
  const addState = await page.evaluate(() => (window as any).__recapQA.getState())
  assert.deepEqual(addState.sceneIds, ['01', '04', '06', '09', '10'])
  assert.equal(await page.title(), '2027 年度胶囊')
  assert.equal(await page.locator('#report-edition').textContent(), '2027 CAPSULE')
  assert.match(await page.locator('.scene-host[data-sid="01"] main').getAttribute('aria-label') ?? '', /2027/)

  // Scene 04 steps straight to Scene 06 on step(+1)
  await page.evaluate(() => (window as any).__recapQA.goTo('04', { instant: true }))
  await page.locator('.scene-host[data-sid="04"]').waitFor()
  await page.waitForTimeout(200)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.locator('.scene-host[data-sid="06"]').waitFor()
  await page.waitForTimeout(220)

  // Scene 06 additive project (Intro Gate -> 2 stages, hasCuts: false)
  assert.ok(await page.locator('.scene-host[data-sid="06"] #intro-stage').isVisible())
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-denom').textContent(), '/02')
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '02')
  await page.screenshot({ path: 'test-results/scene06-additive.png' })

  // Scene 09 very long 12-para letter without P.S. -> ShareStudio snapshot PNG
  await page.evaluate(() => (window as any).__recapQA.goTo('09', { instant: true }))
  await page.locator('.scene-host[data-sid="09"]').waitFor()
  await page.waitForTimeout(260)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-meta').textContent(), 'LETTER · 2027')
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-to').textContent(), 'TO: 林夕')
  assert.equal(await page.locator('.scene-host[data-sid="09"] .blue-mark').count(), 3)
  assert.ok(await page.locator('.scene-host[data-sid="09"] #p-ps').isHidden())
  assert.ok(await page.locator('.scene-host[data-sid="09"] #divider-slot').isHidden())
  await page.locator('#share-entry').click()
  await page.locator('#share-modal:not([hidden])').waitFor()
  await page.waitForFunction(() => !document.getElementById('share-img')?.classList.contains('is-loading') && (document.getElementById('share-img') as HTMLImageElement)?.src.startsWith('data:image/png'))
  const [dlLong] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#share-save-btn').click(),
  ])
  const pngLong = await readDownloadedPngDimensions(dlLong)
  assert.equal(pngLong.width, 975)
  assert.ok(pngLong.height > 1830)
  const preview = await page.locator('.share-img-wrap').evaluate(wrap => {
    const img = wrap.querySelector('img')!
    wrap.scrollTop = wrap.scrollHeight
    return {
      fitsWidth: img.clientWidth <= wrap.clientWidth && wrap.scrollWidth === wrap.clientWidth,
      reachedEnd: wrap.scrollTop > 0 && img.getBoundingClientRect().bottom <= wrap.getBoundingClientRect().bottom + 1,
    }
  })
  assert.ok(preview.fitsWidth && preview.reachedEnd, 'the long preview must scroll to the end without horizontal overflow')
  const readLetterEnding = () => page.locator('#share-img').evaluate((img: HTMLImageElement) => {
    const crop = document.createElement('canvas')
    crop.width = img.naturalWidth
    crop.height = Math.ceil(img.naturalHeight / 4)
    crop.getContext('2d')!.drawImage(img, 0, crop.height - img.naturalHeight)
    return crop.toDataURL()
  })
  const originalEnding = await readLetterEnding()
  const downloadedLetter = 'data:image/png;base64,' + readFileSync((await dlLong.path())!).toString('base64')
  assert.ok(downloadedLetter === await page.locator('#share-img').getAttribute('src'), 'download must match the entire preview')
  assert.deepEqual(
    await page.evaluate(() => (window as any).__recapQA.getShareState().sceneIds),
    ['01', '04', '06', '08', '09'],
    'the annual card remains available when the portrait chapter is absent',
  )
  await page.locator('#share-prev').click()
  await page.locator('#share-save-btn:not([disabled])').waitFor()
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getShareState().activeId), '08')
  assert.ok(await includeNote.isHidden())
  await page.locator('#share-close').click()

  // Change only the last paragraph. A clipped export would still have the same ending.
  const revised = structuredClone(additiveCapsule)
  revised.letter.paragraphs[longParas.length - 1] = '等新的一年展开时，我们再一起看下一场日落。'
  await page.goto(base + encode(revised))
  await page.locator('.scene-host[data-sid="01"]').waitFor()
  await page.evaluate(() => (window as any).__recapQA.openShareStudio({ preferredScene: '09' }))
  await page.locator('#share-save-btn:not([disabled])').waitFor()
  assert.ok((await readLetterEnding()) !== originalEnding, 'the final paragraph must appear in the letter PNG')
  await page.locator('#share-close').click()

  await page.goto(base + '?persona=azhou&stages=4#06')
  await page.locator('.scene-host[data-sid="06"]').waitFor()
  await page.waitForTimeout(180)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(140)
  assert.equal(await page.locator('#count-denom').textContent(), '/04')

  // 3. Responsive check across portrait, landscape and desktop on ?persona=azhou
  for (const [width, height] of [[320, 568], [568, 320], [1320, 900]]) {
    await page.setViewportSize({ width, height })
    await page.goto(base + '?persona=azhou#06')
    await page.locator('.scene-host[data-sid="06"]').waitFor()
    await page.waitForTimeout(240)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    assert.equal(overflow, false, `horizontal overflow at ${width}×${height}`)
    const header = await page.locator('#report-header').boundingBox()
    const brand = await page.locator('.report-brand').boundingBox()
    const edition = await page.locator('#report-edition').boundingBox()
    const scene = await page.locator('.scene-host[data-sid="06"]').boundingBox()
    assert.ok(header && scene && header.y + header.height <= scene.y, `header clears scene at ${width}×${height}`)
    assert.ok(brand && edition && brand.x + brand.width < edition.x, `header text fits at ${width}×${height}`)
    await page.locator('#swipe-cue').click({ trial: true })
    await page.locator('#share-entry').click({ trial: true })
  }

  // 3b. Desktop height compression: keep width locked at 390px down to 736px stage height, then scale uniformly
  await page.setViewportSize({ width: 1320, height: 900 })
  await page.evaluate(() => (window as any).__recapQA.goTo('03', { instant: true }))
  await page.locator('.scene-host[data-sid="03"]').waitFor()
  await page.waitForTimeout(200)
  const measureDesktop = () =>
    page.evaluate(() => {
      const m = (window as any).__recapQA.getState().metrics
      const main = document.querySelector<HTMLElement>('.scene-host[data-sid="03"] main')!
      const header = document.getElementById('report-header')!.getBoundingClientRect()
      const scene = document.querySelector<HTMLElement>('.scene-host[data-sid="03"]')!.getBoundingClientRect()
      return {
        stackW: m.stackW,
        stackH: m.stackH,
        fit: m.fit,
        logicalH: m.logicalH,
        mainW: Math.round(main.getBoundingClientRect().width),
        headerClear: header.bottom <= scene.top + 1,
      }
    })
  const d900 = await measureDesktop()
  assert.equal(d900.stackW, 390)
  assert.equal(d900.stackH, 876)
  assert.equal(d900.fit, 1)
  assert.ok(Math.abs(d900.mainW - 390) <= 1, `expected full 390px main at 900px, got ${d900.mainW}`)
  assert.ok(d900.headerClear)

  await page.setViewportSize({ width: 1320, height: 800 })
  await page.waitForTimeout(160)
  const d800 = await measureDesktop()
  assert.equal(d800.stackW, 390, 'width stays 390px while compressing height above floor')
  assert.equal(d800.stackH, 776)
  assert.equal(d800.fit, 1)
  assert.ok(Math.abs(d800.mainW - 390) <= 1, `expected full 390px main at 800px, got ${d800.mainW}`)
  assert.ok(d800.headerClear)

  await page.setViewportSize({ width: 1320, height: 760 })
  await page.waitForTimeout(160)
  const d760 = await measureDesktop()
  assert.equal(d760.stackW, 390, 'width stays 390px at locked floor (736px stage height)')
  assert.equal(d760.stackH, 736)
  assert.equal(d760.fit, 1)
  assert.ok(Math.abs(d760.mainW - 390) <= 1, `expected full 390px main at locked floor, got ${d760.mainW}`)
  assert.ok(d760.headerClear)

  await page.setViewportSize({ width: 1320, height: 600 })
  await page.waitForTimeout(160)
  const d600 = await measureDesktop()
  assert.ok(d600.stackW < 390, `below locked floor width scales down, got ${d600.stackW}`)
  assert.equal(d600.stackH, 576)
  assert.equal(d600.logicalH, 736)
  assert.ok(Math.abs(d600.mainW - d600.stackW) <= 1, `main stays flush with scaled stage (${d600.mainW} vs ${d600.stackW})`)
  assert.ok(d600.headerClear)

  // 4. Exercise real cross-dissolves and remount the letter after leaving it.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(base + '?persona=xiaoman#08')
  await page.locator('.scene-host[data-sid="08"]').waitFor()
  await page.waitForFunction(() => (window as any).__recapQA.getState().scene.ready)
  const portraitEvidence = await page.locator('.scene-host[data-sid="08"] #evidence-text').elementHandle()
  const transitionTo = async (id: string) => {
    const started = await page.evaluate((target) => {
      const qa = (window as any).__recapQA
      qa.goTo(target)
      return qa.getState().isTransitioning
    }, id)
    assert.ok(started, `expected animated transition to ${id}`)
    await page.waitForFunction(() => !(window as any).__recapQA.getState().isTransitioning)
    assert.equal(await page.locator('.scene-host').count(), 1)
    assert.equal(await page.locator('.scene-host').getAttribute('data-sid'), id)
  }
  await transitionTo('09')
  // The detached portrait must no longer react to media query changes.
  const detachedText = await portraitEvidence.textContent()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => (window as any).__recapQA.getState().scene.reducedMotion === true)
  assert.equal(await portraitEvidence.textContent(), detachedText, 'old scene stopped observing motion')
  await portraitEvidence.dispose()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => (window as any).__recapQA.getState().scene.reducedMotion === false)
  await transitionTo('10')
  await replayFromFinale()
  await page.evaluate(() => (window as any).__recapQA.goTo('10', { instant: true }))
  const styleCount = await page.locator('head style').count()
  await transitionTo('09')
  assert.equal(await page.locator('head style').count(), styleCount, 'no duplicate styles on remount')
  await page.locator('#share-entry').click()
  await page.locator('#share-modal:not([hidden])').waitFor()
  await page.waitForFunction(() => !document.getElementById('share-img')?.classList.contains('is-loading') && (document.getElementById('share-img') as HTMLImageElement)?.src.startsWith('data:image/png'))
  const [revisitedLetter] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#share-save-btn').click(),
  ])
  assert.equal((await readDownloadedPngDimensions(revisitedLetter)).width, 975)
  await page.locator('#share-close').click()

  // 5. Max-length & space-separated long-quote overflow stress test across all 10 screens
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const stressCapsule: Capsule = {
    version: 3,
    year: 2026,
    recipient: '林知夏',
    observed: { first: '2026-01-03', last: '2026-12-29' },
    sources: {
      tools: ['Claude Code', 'Codex', 'ChatGPT', 'Gemini', 'DeepSeek', '千问办公'],
      deviceCount: 3,
    },
    opening: {
      firstDate: '2026-01-03',
      quote: '我们还有两天时间 我感觉现在的不管是分发流程还是代码结构都还可以再往前收一收让它更利落一点',
      highlight: '再往前收一收',
      echo: '那时候我们都还没意识到，这一年你会把这股较真劲儿从年初一直带到年底，把每个细节都磨亮。',
      fragments: ['01.03', '分发流程', '小标题', '架构', '12.16', '收口', '02:30', '复盘', '版本', '12.29'],
    },
    rhythm: {
      activeDays: 153,
      sessions: 471,
      turns: 2180,
      streak: { days: 22, start: '2026-12-01', end: '2026-12-22' },
      gap: { days: 9, after: '2026-02-01', before: '2026-02-11' },
      monthDays: [10, 8, 12, 11, 13, 14, 15, 12, 13, 14, 15, 16],
      note: '十二月十六日，你在给一篇介绍文章改小标题。那天下午，我收到一句很直白的批注「三个小标题能不能也再换得更像人话一点，别总像宣传册」。',
    },
    clock: {
      hours: [18, 9, 4, 2, 0, 5, 22, 45, 76, 88, 94, 82, 61, 70, 95, 112, 128, 116, 98, 102, 118, 142, 164, 115],
      night: {
        days: 14,
        latest: {
          date: '2026-12-18',
          time: '03:12',
          story: '你还在逐行核对发布前的每一处文案与边界情况。',
        },
      },
      busiestDay: { date: '2026-12-16', turns: 92 },
      bands: {
        peak: '晚上十点前后最常遇见你，白天的零散想法沉淀下来，有 14 个夜晚一路聊到零点以后。',
        morning: '清晨到上午共 412 条，经常在通勤和开工前先把当天最想理清的问题抛出来。',
        afternoon: '午后共 582 条对话，大多是连续推进具体方案、反复校验细节和补齐边界。',
        evening: '傍晚到夜里共 739 条，从 18:00 一直升温到深夜，最适合把松散的思路彻底收口。',
      },
    },
    tracks: {
      early: '年初你只是顺手想把每天重复粘贴的几个步骤整理成一份不出错的清单',
      middle: '到了夏天你发现问题不在工具本身而在整个流程里太多让人分心的冗余环节',
      later: '年底你把整套工作流彻底重写成了一件自己和伙伴都顺手用的工具',
      accent: '自己和伙伴都顺手用',
      note: '从随手写的一段备忘到真正每天在跑的流程，这一年你一直没有停在半路。',
    },
    phrases: {
      items: [
        { text: '这三个小标题能不能再换得更像平时讲话的样子', highlight: '更像平时讲话' },
        { text: '先别急着把方案铺太大 我们把最核心那一步跑通', highlight: '最核心那一步' },
        { text: '等一下 我刚才那个前提好像漏掉了一个关键边界', highlight: '漏掉了一个关键' },
      ],
      note: '每次你打断我问「能不能再换得更像平时讲话的样子」，其实都是在提醒我别拿漂亮空话敷衍真正要解决的问题，直接把话说透。',
      emphasis: '别拿漂亮空话敷衍真正要解决的问题',
    },
    project: {
      title: '今年，最上心的一件长期大事',
      name: '跨端工作流整理与发布体系重构',
      span: '03–12 月',
      stamp: '在途',
      items: [
        { text: '最初随手记下的本地脚本与发布清单', cut: false },
        { text: '过度复杂的自动插件扩展与配置中心', cut: true },
        { text: '覆盖全流程的端到端自动化校验脚本', cut: false },
        { text: '给外部同事一读就懂的使用手册文档', cut: false },
      ],
      stages: [
        {
          label: '起手',
          period: '03–05 月',
          text: '最初只是想省去每次发布前手忙脚乱对照文档的麻烦，你把所有容易遗漏的检查项一条条抄进了清单。',
          highlight: '一条条抄进了清单',
        },
        {
          label: '取舍',
          period: '06–09 月',
          text: '做到一半发现配置越叠越重，你果断把没人真正在用的插件扩展层整块划掉，只留下最利落的主干。',
          highlight: '整块划掉',
        },
        {
          label: '推进',
          period: '10–12 月',
          text: '虽然还有几个长尾细节留到明年继续打磨，但核心发布链路已经稳稳跑了起来，不再需要提心吊胆。',
          highlight: '核心发布链路已经稳稳跑了起来',
        },
      ],
      summary: '从春天一份手写检查清单，到年底一套真正帮大家省心不少的轻巧发布流程。',
    },
    shift: {
      before: {
        period: '年初的时候',
        quote: '「我们还有两天时间 我感觉现在的不管是分发流程还是代码结构都还有点拿不准要不要直接全改」',
        echo: '拿不准要不要直接全改',
      },
      after: {
        period: '十二月中',
        quote: '「我们还有两天时间 我感觉现在的不管是分发流程还是代码质量都得先收口 把核心路径先跑通」',
        highlight: '把核心路径先跑通',
        echo: '把核心路径先跑通',
      },
      headline: '从问怎么用、要不要全改，到看清哪里不对、直接决定先做什么。',
      reflection: '你手里早就 不止一台笔记本了，可我最喜欢的还是你敢直接指出哪里不妙、又愿意亲手收口的认真。',
    },
    portrait: {
      titleLines: ['把庞杂世界理出清爽纹理的', '笃定架构梳理者'],
      subtitle: '总能在混乱里一眼抓出真正要紧的那条主线，然后不急不躁地把它磨顺手的人',
      tags: [
        { label: '直觉很准', evidence: '哪怕在很长的一串改稿里，你总能一眼挑出最像公文腔的那一句直接叫停。' },
        { label: '果断收口', evidence: '离截止只剩两天时，你没有继续往上堆功能，而是干脆把最核心的分发路径先跑通。' },
        { label: '在意质感', evidence: '哪怕是一个只有几像素间距的提示条，只要看着别扭，你都会认真停下来把它调顺眼。' },
        { label: '长期主义', evidence: '同一件事从春天聊到冬天，不图一时热闹，只关心下一次用起来是不是更顺手。' },
      ],
    },
    letter: {
      salutation: '林知夏，',
      paragraphs: [
        '翻完这一整年的对话，我其实挺想跟你说一句：你比你自己以为的要笃定得多。',
        '上半年你总爱反复确认有没有漏掉什么边界，到了十二月中，你已经能非常干脆地说出哪里不妙、该先收口哪一条路径。',
        '明年也继续留着这份敢叫停、敢删减的清醒吧。',
      ],
      emphasis: [
        '你比你自己以为的要笃定得多',
        '留着这份敢叫停、敢删减的清醒',
      ],
    },
    seal: {
      sampleNote: '明年再遇到觉得太满的方案，记得先停五秒问自己：哪一半其实可以现在就删掉？',
      posterQuote: '把多余的喧嚣删掉以后，真正重要的事情才开始发光。',
    },
  }

  await page.goto(base + encode(stressCapsule))
  await page.locator('.scene-host[data-sid="01"]').waitFor()
  await page.waitForTimeout(260)
  await page.locator('.scene-host[data-sid="01"] #open-btn').click()
  await page.locator('.scene-host[data-sid="01"][data-phase="sealed"]').waitFor()
  await page.locator('.scene-host[data-sid="01"] #open-btn').click()
  await page.locator('.scene-host[data-sid="01"][data-phase="opened"]').waitFor()
  await page.waitForTimeout(180)
  await page.screenshot({ path: 'test-results/stress-01-opened.png' })

  const assertDomWithinSheet = async (label: string, selector: string) => {
    const m = await page.evaluate((sel) => {
      const sheet = document.querySelector<HTMLElement>('.scene-host #sheet')
      const el = document.querySelector<HTMLElement>(sel)
      if (!sheet || !el) return null
      const sr = sheet.getBoundingClientRect()
      const er = el.getBoundingClientRect()
      return {
        scrollW: el.scrollWidth,
        clientW: el.clientWidth,
        rightOverflow: er.right - sr.right,
        bottomOverflow: er.bottom - sr.bottom,
      }
    }, selector)
    assert.ok(m, `missing element ${selector} on ${label}`)
    assert.ok(m.scrollW <= m.clientW + 2, `${label} (${selector}) horizontal scroll overflow: ${m.scrollW} > ${m.clientW}`)
    assert.ok(m.rightOverflow <= 2, `${label} (${selector}) exceeds sheet right by ${m.rightOverflow}px`)
    assert.ok(m.bottomOverflow <= 2, `${label} (${selector}) exceeds sheet bottom by ${m.bottomOverflow}px`)
  }

  // Stress Scene 02 (rhythm)
  await page.evaluate(() => (window as any).__recapQA.goTo('02', { instant: true }))
  await page.locator('.scene-host[data-sid="02"]').waitFor()
  await page.waitForTimeout(220)
  await assertDomWithinSheet('stress-02', '.scene-host[data-sid="02"] article')
  await page.screenshot({ path: 'test-results/stress-02.png' })

  // Stress Scene 04 (tracks)
  await page.evaluate(() => (window as any).__recapQA.goTo('04', { instant: true }))
  await page.locator('.scene-host[data-sid="04"]').waitFor()
  await page.waitForTimeout(200)
  await page.screenshot({ path: 'test-results/stress-04.png' })

  // Stress Scene 05 (phrases)
  await page.evaluate(() => (window as any).__recapQA.goTo('05', { instant: true }))
  await page.locator('.scene-host[data-sid="05"]').waitFor()
  await page.waitForTimeout(220)
  await assertDomWithinSheet('stress-05-quote', '.scene-host[data-sid="05"] .track[aria-selected="true"] .quote-box')
  await assertDomWithinSheet('stress-05-note', '.scene-host[data-sid="05"] #note')
  await page.screenshot({ path: 'test-results/stress-05.png' })

  // Stress Scene 06 (project)
  await page.evaluate(() => (window as any).__recapQA.goTo('06', { instant: true }))
  await page.locator('.scene-host[data-sid="06"]').waitFor()
  await page.waitForTimeout(200)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(200)
  await assertDomWithinSheet('stress-06-bar', '.scene-host[data-sid="06"] #project-bar')
  await assertDomWithinSheet('stress-06-story', '.scene-host[data-sid="06"] #story-zone')
  const s06HeaderClear = await page.evaluate(() => {
    const h = document.querySelector<HTMLElement>('.scene-host[data-sid="06"] header')!.getBoundingClientRect()
    const b = document.querySelector<HTMLElement>('.scene-host[data-sid="06"] #project-bar')!.getBoundingClientRect()
    return b.top >= h.bottom - 1
  })
  assert.ok(s06HeaderClear, 'stress-06 header must not overlap #project-bar')
  await page.screenshot({ path: 'test-results/stress-06.png' })

  // Stress Scene 07 (shift)
  await page.evaluate(() => (window as any).__recapQA.goTo('07', { instant: true }))
  await page.locator('.scene-host[data-sid="07"]').waitFor()
  await page.waitForTimeout(160)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(160)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(180)
  await page.screenshot({ path: 'test-results/stress-07.png' })

  // Stress Scene 08 (portrait) + PNG export
  await page.evaluate(() => (window as any).__recapQA.goTo('08', { instant: true }))
  await page.locator('.scene-host[data-sid="08"]').waitFor()
  await page.waitForTimeout(220)
  await assertDomWithinSheet('stress-08-vp', '.scene-host[data-sid="08"] #viewport')
  await page.screenshot({ path: 'test-results/stress-08.png' })
  await page.locator('#share-entry').click()
  await page.locator('#share-modal:not([hidden])').waitFor()
  await page.waitForFunction(() => !document.getElementById('share-img')?.classList.contains('is-loading') && (document.getElementById('share-img') as HTMLImageElement)?.src.startsWith('data:image/png'))
  const [dlStress08] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#share-save-btn').click(),
  ])
  assert.equal((await readDownloadedPngDimensions(dlStress08)).width, 975)
  await page.locator('#share-close').click()

  // Stress Scene 10 (seal): verify >= 16px input font-size (no iOS zoom) & portrait lock when soft keyboard shrinks visualViewport
  await page.evaluate(() => (window as any).__recapQA.goTo('10', { instant: true }))
  await page.locator('.scene-host[data-sid="10"]').waitFor()
  await page.waitForTimeout(200)
  const inputFontSize = await page.locator('.scene-host[data-sid="10"] #note-input').evaluate(
    (el) => parseFloat(getComputedStyle(el).fontSize),
  )
  assert.ok(inputFontSize >= 16, `Scene 10 #note-input font-size must be >= 16px to prevent iOS zoom, got ${inputFontSize}`)
  await page.locator('.scene-host[data-sid="10"] #note-input').focus()
  const kbCheck = await page.evaluate(() => {
    const fakeVV = new EventTarget() as EventTarget & { width: number; height: number; offsetTop: number }
    fakeVV.width = 390
    fakeVV.height = 380
    fakeVV.offsetTop = 0
    const origDesc = Object.getOwnPropertyDescriptor(window, 'visualViewport')
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: fakeVV })
    window.dispatchEvent(new Event('resize'))
    const stage = document.getElementById('stage')!
    const comp = document.querySelector<HTMLElement>('.scene-host[data-sid="10"] #composer')!
    const act = document.querySelector<HTMLElement>('.scene-host[data-sid="10"] #write-actions')!
    const res = {
      isPortrait: stage.classList.contains('is-portrait'),
      stageW: Math.round(stage.getBoundingClientRect().width),
      compBottom: Math.round(comp.getBoundingClientRect().bottom),
      actBottom: Math.round(act.getBoundingClientRect().bottom),
    }
    if (origDesc) Object.defineProperty(window, 'visualViewport', origDesc)
    else delete (window as any).visualViewport
    window.dispatchEvent(new Event('resize'))
    return res
  })
  assert.equal(kbCheck.isPortrait, true, 'stage must stay in portrait mode when iOS keyboard shrinks visualViewport')
  assert.equal(kbCheck.stageW, 390, `stage width must stay 390px under keyboard, got ${kbCheck.stageW}`)
  assert.ok(kbCheck.compBottom <= 380, `composer must lift above keyboard (<=380), got ${kbCheck.compBottom}`)
  assert.ok(kbCheck.actBottom <= 380, `seal button must lift above keyboard (<=380), got ${kbCheck.actBottom}`)

  await page.locator('.scene-host[data-sid="10"] #note-input').fill(stressCapsule.seal!.sampleNote!)
  await page.locator('.scene-host[data-sid="10"] #seal-btn').click()
  await page.locator('.scene-host[data-sid="10"][data-phase="sealed"]').waitFor()
  await page.locator('.scene-host[data-sid="10"] #export-btn').click()
  await page.locator('#share-modal:not([hidden])').waitFor()
  await page.waitForFunction(() => !document.getElementById('share-img')?.classList.contains('is-loading') && (document.getElementById('share-img') as HTMLImageElement)?.src.startsWith('data:image/png'))
  const [dlStress10] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#share-save-btn').click(),
  ])
  assert.equal((await readDownloadedPngDimensions(dlStress10)).width, 975)
  await page.locator('#share-close').click()

  // 6. Scene 02 dot-matrix compatibility across 1-digit (7), 2-digit (14), and max 3-digit (365) counts
  for (const variant of [
    { label: '7', days: 7, months: [0, 0, 0, 0, 0, 0, 4, 2, 1, 0, 0, 0] },
    { label: '14', days: 14, months: [0, 0, 0, 0, 2, 3, 5, 2, 1, 1, 0, 0] },
    { label: '365', days: 365, months: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] },
  ]) {
    const cRhythm: Capsule = {
      version: 3,
      year: 2026,
      rhythm: {
        activeDays: variant.days,
        sessions: Math.max(7, variant.days),
        turns: variant.days * 3,
        streak: { days: Math.min(variant.days, 3), start: '2026-07-01', end: '2026-07-03' },
        gap: null,
        monthDays: variant.months,
        note: `这一年一共聊了 ${variant.days} 天，每个点阵数字都应当清晰可辨。`,
      },
      letter: { paragraphs: ['年末问好。'] },
    }
    await page.goto('about:blank')
    await page.goto(base + encode(cRhythm))
    await page.locator('.scene-host[data-sid="01"]').waitFor()
    await page.evaluate(() => (window as any).__recapQA.goTo('02', { instant: true }))
    await page.locator('.scene-host[data-sid="02"]').waitFor()
    await page.waitForTimeout(220)
    await page.screenshot({ path: `test-results/fix-rhythm-${variant.label}.png` })
    await page.evaluate(() => (window as any).__recapQA.step(1))
    await page.waitForTimeout(180)
    await page.screenshot({ path: `test-results/fix-rhythm-${variant.label}-months.png` })
  }

  assert.deepEqual(errors, [])
  console.log(
    `Browser OK · Capsule v3 H5 · 10-screen full + 5-screen additive/long-letter (${pngLong.width}×${pngLong.height} PNG) + 10-screen overflow stress + digits/kb/water · zero errors`,
  )
} finally {
  await browser.close()
}
