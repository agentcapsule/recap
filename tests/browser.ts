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

  // 1. Load full 10-screen Capsule v3 via #v3: URL hash (Xiaoman)
  await page.goto(base + hash)
  await page.locator('.scene-host[data-sid="01"]').waitFor()
  await page.waitForTimeout(300)

  const initState = await page.evaluate(() => (window as any).__recapQA.getState())
  assert.equal(initState.currentId, '01')
  assert.equal(initState.sceneIds.length, 10)
  assert.equal(initState.surface, 'paper')
  assert.equal(await page.title(), `${capsule.year} 年度胶囊`)
  assert.ok(await page.locator('#report-header').isHidden(), 'header hidden on opening')
  // 1-3, 6: Swipe cue visible right on Page 01; #open-btn and #skip-btn removed; #open-hint sits below capsule
  assert.ok(await page.locator('#swipe-cue').isVisible(), 'swipe cue visible right on Scene 01 sealed')
  assert.equal(await page.locator('.scene-host[data-sid="01"] #open-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="01"] #skip-btn').count(), 0)
  assert.ok(await page.locator('.scene-host[data-sid="01"] #open-hint').isVisible())
  await page.screenshot({ path: 'test-results/scene01-sealed.png' })

  // Swipe-cue click / step(+1) opens Scene 01 -> opened phase -> step(+1) enters Scene 02
  await page.locator('#swipe-cue').click()
  await page.locator('.scene-host[data-sid="01"][data-phase="opened"]').waitFor()
  assert.equal(await page.locator('#stage').getAttribute('data-surface'), 'paper')
  assert.ok(await page.locator('#swipe-cue').isVisible(), 'swipe cue stays visible after opening Scene 01')
  await page.locator('#swipe-cue').click()
  await page.locator('.scene-host[data-sid="02"]').waitFor()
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
  await page.locator('.scene-host[data-sid="03"]').waitFor()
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
  await page.locator('.scene-host[data-sid="04"]').waitFor()
  await page.waitForTimeout(220)
  assert.equal(await page.locator('.scene-host[data-sid="04"] #skip').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="04"] #memory').count(), 0)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.locator('.scene-host[data-sid="05"]').waitFor()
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
  await page.locator('.scene-host[data-sid="06"]').waitFor()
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
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-unit').textContent(), '步')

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
  await page.locator('.scene-host[data-sid="07"]').waitFor()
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
  await page.screenshot({ path: 'test-results/scene07-later.png' })

  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.locator('.scene-host[data-sid="08"]').waitFor()
  await page.waitForTimeout(260)

  // Scene 08 (11): step(+1) advances through items 0 -> last -> Scene 09; export button preserved
  const addrUrl = await page.locator('.scene-host[data-sid="08"] #addr-url').textContent()
  assert.ok(addrUrl?.includes(String(capsule.year)), `portrait addr-url should include year: ${addrUrl}`)
  const tagBtns = page.locator('.scene-host[data-sid="08"] #nav-tags button')
  const itemCount08 = await tagBtns.count()
  assert.equal(itemCount08, capsule.portrait!.tags.length)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), 0)
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.waitForTimeout(120)
  assert.equal(await page.evaluate(() => (window as any).__recapQA.getState().scene.activeIdx), 1)
  assert.equal(
    await page.locator('.scene-host[data-sid="08"] #evidence-text').textContent(),
    capsule.portrait!.tags[1].evidence,
  )
  const [dl08] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.scene-host[data-sid="08"] #export-btn').click(),
  ])
  const png08 = await readDownloadedPngDimensions(dl08)
  assert.equal(png08.width, 1080)
  assert.equal(png08.height, 1440)
  assert.match(png08.name, /^agent-capsule-2026-.*\.png$/)

  // Step through remaining items of Scene 08 -> enters Scene 09
  for (let i = 2; i < itemCount08; i++) {
    await page.evaluate(() => (window as any).__recapQA.step(1))
    await page.waitForTimeout(100)
  }
  await page.evaluate(() => (window as any).__recapQA.step(1))
  await page.locator('.scene-host[data-sid="09"]').waitFor()
  await page.waitForTimeout(300)

  // Scene 09 (6, 12): #skip-btn removed, #export-btn preserved, scrollable .note-body + adaptive PNG
  assert.equal(await page.locator('.scene-host[data-sid="09"] #skip-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #formal-block').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-meta').textContent(), 'LETTER · 2026')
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

  const [dl09] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.scene-host[data-sid="09"] #export-btn').click(),
  ])
  const png09 = await readDownloadedPngDimensions(dl09)
  assert.equal(png09.width, 1080)
  assert.ok(png09.height >= 1440, `letter PNG height should be >= 1440, got ${png09.height}`)
  assert.equal(png09.name, 'agent-capsule-2026-letter.png')

  // Scene 10 (6, 13, 14): #skip-write-btn, #skip-btn, #backup-btn removed; #seal-btn seals empty or with note; #unseal-btn & #export-btn preserved
  await page.evaluate(() => (window as any).__recapQA.goTo('10', { instant: true }))
  await page.locator('.scene-host[data-sid="10"]').waitFor()
  await page.waitForTimeout(260)
  assert.equal(await page.locator('.scene-host[data-sid="10"] #skip-write-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="10"] #skip-btn').count(), 0)
  assert.equal(await page.locator('.scene-host[data-sid="10"] #backup-btn').count(), 0)
  await page.screenshot({ path: 'test-results/scene10-write.png' })
  await page.locator('.scene-host[data-sid="10"] #note-input').fill('明年继续把喜欢的小事做完。')
  await page.locator('.scene-host[data-sid="10"] #seal-btn').click()
  await page.locator('.scene-host[data-sid="10"][data-phase="sealed"]').waitFor()
  assert.equal(await page.locator('#stage').getAttribute('data-surface'), 'paper')
  assert.ok(await page.locator('#swipe-cue').isHidden(), 'swipe cue hidden on last scene')
  assert.ok(await page.locator('#report-header').isHidden(), 'header hidden on finale')
  assert.ok(await page.locator('.scene-host[data-sid="10"] #unseal-btn').isVisible())
  assert.ok(await page.locator('.scene-host[data-sid="10"] #export-btn').isVisible())
  const [dl10] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.scene-host[data-sid="10"] #export-btn').click(),
  ])
  await page.waitForTimeout(100)
  await page.screenshot({ path: 'test-results/scene10-sealed.png' })
  const png10 = await readDownloadedPngDimensions(dl10)
  assert.equal(png10.width, 1080)
  assert.equal(png10.height, 1440)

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

  // Scene 09 very long 12-para letter without P.S. -> adaptive tall PNG (> 2000px)
  await page.evaluate(() => (window as any).__recapQA.goTo('09', { instant: true }))
  await page.locator('.scene-host[data-sid="09"]').waitFor()
  await page.waitForTimeout(260)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-meta').textContent(), 'LETTER · 2027')
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-to').textContent(), 'TO: 林夕')
  assert.equal(await page.locator('.scene-host[data-sid="09"] .blue-mark').count(), 3)
  assert.ok(await page.locator('.scene-host[data-sid="09"] #p-ps').isHidden())
  assert.ok(await page.locator('.scene-host[data-sid="09"] #divider-slot').isHidden())
  const [dlLong] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.scene-host[data-sid="09"] #export-btn').click(),
  ])
  const pngLong = await readDownloadedPngDimensions(dlLong)
  assert.equal(pngLong.width, 1080)
  assert.ok(pngLong.height > 2000, `12-paragraph long letter PNG should grow > 2000px, got ${pngLong.height}`)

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
  }

  // 4. Exercise real cross-dissolves and remount the letter after leaving it.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(base + '?persona=xiaoman#08')
  await page.locator('.scene-host[data-sid="08"]').waitFor()
  await page.waitForFunction(() => (window as any).__recapQA.getState().scene.ready)
  const portraitReplay = await page.locator('.scene-host[data-sid="08"] #replay').elementHandle()
  assert.equal(await portraitReplay.getAttribute('hidden'), null)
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
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.scene-host[data-sid="09"] #replay[hidden]').waitFor({ state: 'attached' })
  assert.equal(await portraitReplay.getAttribute('hidden'), null, 'old scene stopped observing motion')
  await portraitReplay.dispose()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('.scene-host[data-sid="09"] #replay:not([hidden])').waitFor({ state: 'attached' })
  await transitionTo('10')
  const styleCount = await page.locator('head style').count()
  await transitionTo('09')
  assert.equal(await page.locator('head style').count(), styleCount, 'no duplicate styles on remount')
  const [revisitedLetter] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.scene-host[data-sid="09"] #export-btn').click(),
  ])
  assert.equal((await readDownloadedPngDimensions(revisitedLetter)).width, 1080)

  assert.deepEqual(errors, [])
  console.log(
    `Browser OK · Capsule v3 H5 · 10-screen full + 5-screen additive/long-letter (${pngLong.width}×${pngLong.height} PNG) · animated remount · zero errors`,
  )
} finally {
  await browser.close()
}
