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
  assert.ok(await page.locator('#swipe-cue').isHidden(), 'swipe cue hidden while Scene 01 is sealed')

  // Unseal Scene 01 -> opened phase -> swipe cue visible -> enter Scene 02
  await page.locator('.scene-host[data-sid="01"] #open-btn').click()
  await page.locator('.scene-host[data-sid="01"][data-phase="opened"]').waitFor()
  assert.equal(await page.locator('#stage').getAttribute('data-surface'), 'paper')
  assert.ok(await page.locator('#swipe-cue').isVisible(), 'swipe cue visible after opening Scene 01')
  await page.locator('.scene-host[data-sid="01"] #enter-btn').click()
  await page.locator('.scene-host[data-sid="02"]').waitFor()
  await page.waitForTimeout(260)

  // Scene 02: verify activeDays rendered & toggle view works
  const s02Reading = await page.locator('.scene-host[data-sid="02"] #summary').textContent()
  assert.ok(s02Reading && s02Reading.length > 0)
  await page.locator('.scene-host[data-sid="02"] #toggle-view').click()
  await page.waitForTimeout(150)

  // Scene 03: clock dial renders busiestDay compact footnote
  await page.evaluate(() => (window as any).__recapQA.goTo('03', { instant: true }))
  await page.locator('.scene-host[data-sid="03"]').waitFor()
  await page.waitForTimeout(240)
  const footnote = await page.locator('.scene-host[data-sid="03"] .busiest-footnote').textContent()
  assert.ok(footnote && footnote.includes('单日最多'), `expected busiestDay footnote, got: ${footnote}`)

  // Scene 04: tracks + revisit memory button visible
  await page.evaluate(() => (window as any).__recapQA.goTo('04', { instant: true }))
  await page.locator('.scene-host[data-sid="04"]').waitFor()
  await page.waitForTimeout(220)
  assert.ok(await page.locator('.scene-host[data-sid="04"] #memory').isVisible())

  // Scene 05: phrases tracks (upstream removed styleAxes toggle)
  await page.evaluate(() => (window as any).__recapQA.goTo('05', { instant: true }))
  await page.locator('.scene-host[data-sid="05"]').waitFor()
  await page.waitForTimeout(220)
  assert.equal(await page.locator('.scene-host[data-sid="05"] .track').count(), capsule.phrases!.items.length)
  assert.equal(await page.locator('.scene-host[data-sid="05"] #toggle-axes').count(), 0)

  // Scene 06 (Scheme A + Intro Gate): starts on Intro Gate (no fake counts), enters Stage 0 -> 01/03 步
  await page.evaluate(() => (window as any).__recapQA.goTo('06', { instant: true }))
  await page.locator('.scene-host[data-sid="06"]').waitFor()
  await page.waitForTimeout(260)
  assert.ok(await page.locator('.scene-host[data-sid="06"] #intro-stage').isVisible(), 'Intro gate is visible')
  assert.equal(
    await page.locator('.scene-host[data-sid="06"] #intro-meta').textContent(),
    `${capsule.project!.name} · ${capsule.project!.span}`,
  )
  const s06Intro = await page.evaluate(() => (window as any).__recapQA.getState().scene)
  assert.equal(s06Intro.activeStage, -1)
  await page.screenshot({ path: 'test-results/scene06-intro.png' })

  await page.locator('.scene-host[data-sid="06"] #step-cta').click()
  await page.waitForTimeout(180)
  const s06Stage0 = await page.evaluate(() => (window as any).__recapQA.getState().scene)
  assert.equal(s06Stage0.activeStage, 0)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '01')
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-denom').textContent(), '/03')
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-unit').textContent(), '步')
  assert.equal(await page.locator('.scene-host[data-sid="06"] #project-name').textContent(), capsule.project!.name)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #project-meta').textContent(), capsule.project!.span)

  await page.locator('.scene-host[data-sid="06"] #step-cta').click()
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '02')
  await page.locator('.scene-host[data-sid="06"] #step-cta').click()
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '03')
  assert.ok(await page.locator('.scene-host[data-sid="06"] #summary-note').isVisible())
  await page.screenshot({ path: 'test-results/scene06-scheme-a.png' })

  // Scene 07: bubble hit swap (upstream removed #swap button)
  await page.evaluate(() => (window as any).__recapQA.goTo('07', { instant: true }))
  await page.locator('.scene-host[data-sid="07"]').waitFor()
  await page.waitForTimeout(220)
  await page.locator('.scene-host[data-sid="07"] #bubble-hit').click()
  await page.waitForTimeout(160)

  // Scene 08: portrait dynamic year, tag clicks & direct 1080×1440 PNG export
  await page.evaluate(() => (window as any).__recapQA.goTo('08', { instant: true }))
  await page.locator('.scene-host[data-sid="08"]').waitFor()
  await page.waitForTimeout(260)
  const addrUrl = await page.locator('.scene-host[data-sid="08"] #addr-url').textContent()
  assert.ok(addrUrl?.includes(String(capsule.year)), `portrait addr-url should include year: ${addrUrl}`)
  const tagBtns = page.locator('.scene-host[data-sid="08"] #nav-tags button')
  assert.ok((await tagBtns.count()) >= capsule.portrait!.tags.length)
  await tagBtns.nth(1).click()
  await page.waitForTimeout(120)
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

  // Scene 09: Pure long letter (new Glow Sans SC Extended + scrollable .note-body + wheel doesn't switch scene + adaptive PNG)
  await page.evaluate(() => (window as any).__recapQA.goTo('09', { instant: true }))
  await page.locator('.scene-host[data-sid="09"]').waitFor()
  await page.waitForTimeout(300)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #formal-block').count(), 0, 'no legacy formal strike-through')
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-meta').textContent(), 'LETTER · 2026.12.23')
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

  // Scene 10: write note -> seal (unified paper surface) -> export 1080×1440 PNG
  await page.evaluate(() => (window as any).__recapQA.goTo('10', { instant: true }))
  await page.locator('.scene-host[data-sid="10"]').waitFor()
  await page.waitForTimeout(260)
  await page.locator('.scene-host[data-sid="10"] #note-input').fill('明年继续把喜欢的小事做完。')
  await page.locator('.scene-host[data-sid="10"] #seal-btn').click()
  await page.locator('.scene-host[data-sid="10"][data-phase="sealed"]').waitFor()
  assert.equal(await page.locator('#stage').getAttribute('data-surface'), 'paper')
  assert.ok(await page.locator('#swipe-cue').isHidden(), 'swipe cue hidden on last scene')
  const [dl10] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.scene-host[data-sid="10"] #export-btn').click(),
  ])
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
      date: '2027-12-28',
      paragraphs: longParas,
      emphasis: ['按自己的步幅继续往前走'],
    },
  }

  // Preview parameters must not insert sample steps into a real two-stage report.
  await page.goto(base + '?stages=4' + encode(additiveCapsule))
  await page.locator('.scene-host[data-sid="01"]').waitFor()
  await page.waitForTimeout(240)
  const addState = await page.evaluate(() => (window as any).__recapQA.getState())
  assert.deepEqual(addState.sceneIds, ['01', '04', '06', '09', '10'])
  assert.equal(await page.title(), '2027 年度胶囊')
  assert.match(await page.locator('.scene-host[data-sid="01"] main').getAttribute('aria-label') ?? '', /2027/)

  // Scene 04 hides #memory when revisit is omitted
  await page.evaluate(() => (window as any).__recapQA.goTo('04', { instant: true }))
  await page.locator('.scene-host[data-sid="04"]').waitFor()
  await page.waitForTimeout(200)
  assert.ok(await page.locator('.scene-host[data-sid="04"] #memory').isHidden())

  // Scene 06 additive project (Intro Gate -> 2 stages, hasCuts: false)
  await page.evaluate(() => (window as any).__recapQA.goTo('06', { instant: true }))
  await page.locator('.scene-host[data-sid="06"]').waitFor()
  await page.waitForTimeout(220)
  assert.ok(await page.locator('.scene-host[data-sid="06"] #intro-stage').isVisible())
  await page.locator('.scene-host[data-sid="06"] #step-cta').click()
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-denom').textContent(), '/02')
  await page.locator('.scene-host[data-sid="06"] #step-cta').click()
  await page.waitForTimeout(160)
  assert.equal(await page.locator('.scene-host[data-sid="06"] #count-num').textContent(), '02')
  await page.screenshot({ path: 'test-results/scene06-additive.png' })

  // Scene 09 very long 12-para letter without P.S. -> adaptive tall PNG (> 2000px)
  await page.evaluate(() => (window as any).__recapQA.goTo('09', { instant: true }))
  await page.locator('.scene-host[data-sid="09"]').waitFor()
  await page.waitForTimeout(260)
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-meta').textContent(), 'LETTER · 2027.12.28')
  assert.equal(await page.locator('.scene-host[data-sid="09"] #draft-to').textContent(), 'TO: 林夕')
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
  await page.locator('.scene-host[data-sid="06"] #step-cta').click()
  assert.equal(await page.locator('#count-denom').textContent(), '/04')

  // 3. Responsive check across compact phone (320×568) & desktop (1320×900) on ?persona=azhou
  for (const [width, height] of [[320, 568], [1320, 900]]) {
    await page.setViewportSize({ width, height })
    await page.goto(base + '?persona=azhou#06')
    await page.locator('.scene-host[data-sid="06"]').waitFor()
    await page.waitForTimeout(240)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    assert.equal(overflow, false, `horizontal overflow at ${width}×${height}`)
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
