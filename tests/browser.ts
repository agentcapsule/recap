import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { model, decode, encode } from '../src/model'

const out = 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--disable-background-networking',
  ],
})
try {
  const errors: string[] = []
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text())
      console.error(msg.text().slice(0, 900))
    }
  })
  p.on('request', (req) => {
    if (req.url().startsWith('http')) errors.push('external request')
  })
  p.setDefaultTimeout(5500)
  const privatePath = process.argv[2],
    preview = !!privatePath
  const base = pathToFileURL('dist/index.html').href
  const c = model.parse(JSON.parse(await readFile(privatePath ?? 'examples/sample.json', 'utf8')))
  const hash = encode(c)
  const visit = async (addr: string) => {
    await p.goto(addr)
    await p.locator('main h1').waitFor()
  }
  const shot = async (name: string, delay = 900) => {
    await p.waitForTimeout(delay)
    return PNG.sync.read(await p.screenshot({ path: out + '/' + name + '.png' }))
  }
  if (preview) {
    const html = await readFile('dist/index.html', 'utf8')
    assert(!html.includes(hash))
    assert(!html.includes(c.letter.paragraphs[0]))
  }
  await visit(preview ? pathToFileURL('local/demo.html').href : base + hash)
  assert.deepEqual(decode(await p.evaluate(() => location.hash)), c)
  const top = await shot('phone')
  const later = await shot('later', 420)
  function check(image: PNG, next: PNG) {
    let vivid = 0,
      changed = 0
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i + 2] - image.data[i] > 80) vivid++
      if (Math.abs(image.data[i] - next.data[i]) > 8) changed++
    }
    console.log(image.width, image.height, 'blue pixels', vivid, 'animated', changed)
    assert(vivid > 3300 && changed > 260)
  }
  check(top, later)
  await p.setViewportSize({ width: 1366, height: 850 })
  check(await shot('desktop', 450), await shot('desktop2', 550))
  const expectKind = async (page: string) => {
    await p.locator('#app[data-page="' + page + '"]').waitFor({ state: 'attached' })
  }
  const click = async (name: string) => p.getByRole('button', { name, exact: true }).first().click()
  await click('开启音乐')
  await click('关闭音乐')
  await click('开启胶囊')
  await expectKind(c.chapters[0].type)
  await shot('first')
  await p.setViewportSize({ width: 375, height: 812 })
  for (let i = 0; i < c.chapters.length; i++) {
    const type = c.chapters[i].type
    await expectKind(type)
    await shot('chapter-' + i)
    assert(await p.locator('main').evaluate((e) => e.scrollWidth <= e.clientWidth + 2))
    await p.locator('footer button').last().click()
  }
  await expectKind('letter')
  await shot('letter')
  assert((await p.locator('article').innerText()).includes(c.letter.salutation))
  await p.locator('article button').click()
  await expectKind('finale')
  await shot('end')
  const slot = await p.locator('.object').boundingBox()
  assert(slot)
  await p.mouse.move(slot.x + 45, slot.y + 100)
  await p.mouse.down()
  await p.mouse.move(slot.x + 115, slot.y + 100, { steps: 12 })
  await p.mouse.up()
  await shot('turn', 450)
  await click('生成海报')
  for (let i = 0; i <= c.posters.length; i++) {
    await p.waitForFunction(
      () => document.querySelector<HTMLImageElement>('.preview')?.naturalWidth === 1080,
    )
    const img = await p.locator('.preview').getAttribute('src')
    const buf = Buffer.from(img!.split(',')[1], 'base64')
    assert.equal(PNG.sync.read(buf).height, 1440)
    await writeFile(out + '/poster' + i + '.png', buf)
    if (!i) await shot('sheet', 100)
    await click('下一张')
  }
  const downloaded = p.waitForEvent('download')
  await click('保存图片')
  assert((await downloaded).suggestedFilename().endsWith('.png'))
  await click('关闭')
  await click('重新阅读')
  await expectKind('cover')
  await click('章节目录')
  if (!preview) await click('关闭')
  else await p.locator('input[type=file]').setInputFiles('examples/sample.json')
  await p.locator('.recipient').getByText(/小满/).waitFor()
  if (!preview) {
    await p.goto(base + '#v1:bad')
    await p.getByText('无法打开胶囊').waitFor()
    await click('关闭')
    await p.locator('.recipient').getByText(/小满/).waitFor()
  }
  await p.goto('about:blank')
  await p.goto(base + '#v1:bad')
  await p.getByText('无法打开胶囊').waitFor()
  await click('阅读公开示例')
  await expectKind('cover')
  await p.setViewportSize({ width: 320, height: 568 })
  await shot('small', 500)
  await p
    .locator('main')
    .dispatchEvent('touchstart', { touches: [{ identifier: 0, clientX: 120, clientY: 445 }] })
  await p
    .locator('main')
    .dispatchEvent('touchend', {
      touches: [],
      changedTouches: [{ identifier: 0, clientX: 120, clientY: 345 }],
    })
  await expectKind('quote')
  await shot('smallquote')
  await p.setViewportSize({ width: 812, height: 375 })
  await shot('landscape')
  assert(await p.locator('main').evaluate((e) => e.scrollWidth <= e.clientWidth + 2))
  await click('章节目录')
  await p.locator('.menu button').last().click()
  await expectKind('finale')
  assert.deepEqual(errors, [])
  console.log(
    'Browser OK · ' + (c.chapters.length + 3) + ' scenes · ' + (c.posters.length + 1) + ' posters',
  )
} finally {
  await browser.close()
}
