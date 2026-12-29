import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { z } from 'zod'
import sample from '../examples/sample.json'
import { reportLink } from '../skills/capsule-recap/scripts/link.mjs'
import { portraitPalette } from '../src/visuals/signal-field'
import { clockHourAt } from '../src/visuals/capsule-charts'
import { buildPosterSlides } from '../src/visuals/poster'
import { letterBlocks, locateEmphasis, readingTokens, tokensHtml } from '../src/config/story'
import { layoutLetter } from '../src/visuals/letter'
import {
  model,
  parseJson,
  encode,
  decode,
  getPeakMonths,
  getPeakHours,
  getActiveDays,
  getRecipientName,
  getLetterSalutation,
  MAX_BYTES,
} from '../src/model'
import {
  OPENING_PRESET,
  CHAPTER_PRESETS,
  SEAL_PRESET,
  formatMonthList,
  formatObservedNote,
  formatPeakHoursLabel,
} from '../src/config/presets'

const schemaFile = new URL('../schema/capsule-v2.schema.json', import.meta.url)

test('the skill ships a byte-for-byte copy of the published schema', () => {
  const skillFile = new URL('../skills/capsule-recap/references/capsule-v2.schema.json', import.meta.url)
  assert.ok(
    readFileSync(skillFile).equals(readFileSync(schemaFile)),
    'Published and skill schemas differ. Run pnpm build to regenerate both.',
  )
})

test('the published schema matches the web model', () => {
  const schema = JSON.parse(readFileSync(schemaFile, 'utf8'))
  assert.deepEqual(schema, z.toJSONSchema(model), 'Run pnpm build to refresh the schemas')
})

test('the web decoder opens the standalone skill URL', () => {
  const script = fileURLToPath(new URL('../skills/capsule-recap/scripts/link.mjs', import.meta.url))
  const file = fileURLToPath(new URL('../examples/sample.json', import.meta.url))
  const link = execFileSync(process.execPath, [script, file], { encoding: 'utf8' }).trim()
  assert.deepEqual(decode(new URL(link).hash), model.parse(sample))
})

test('web and standalone link validation agree on cross-field rules and trimmed text', () => {
  const doc = model.parse(sample)
  const rhythm = doc.chapters.find(ch => ch.type === 'rhythm')!
  const clock = doc.chapters.find(ch => ch.type === 'clock')!
  const seasons = doc.chapters.find(ch => ch.type === 'seasons')!
  const portrait = (labels: string[]) => ({
    type: 'portrait',
    tags: labels.map(label => ({ label, evidence: '一次选择' })),
    title: '收藏家',
  })
  const first = '2026-01-01'
  const last = '2026-12-31'
  const cases = [
    { observed: { first: last, last: first } },
    { chapters: [rhythm, rhythm] },
    { chapters: [{ ...rhythm, monthDays: Array(12).fill(0) }] },
    { chapters: [{ ...rhythm, streak: { days: 1, start: last, end: first } }] },
    { chapters: [{ ...rhythm, gap: { days: 1, after: first, before: first } }] },
    { chapters: [{ ...clock, hours: Array(24).fill(0) }] },
    { chapters: [{ ...clock, night: { days: 1, latest: null } }] },
    { chapters: [{ ...seasons, series: [{ name: '读书', months: [2, 1] }] }] },
    { chapters: [{ ...seasons, series: [{ name: '读书', months: [2, 2] }] }] },
    { chapters: [portrait(['敏锐', '有主见', '敏锐'])] },
    { chapters: [portrait(['Curious', ' curious '])] },
    { chapters: [portrait(['敏锐', ' intj '])] },
  ]
  for (const fields of cases) {
    const input = { ...doc, ...fields }
    const result = model.safeParse(input)
    assert.ok(!result.success)
    const issue = result.error.issues[0]
    assert.equal(issue.code, 'custom')
    assert.throws(() => reportLink(JSON.stringify(input)), (err: Error) => err.message.includes(issue.message))
  }
  const valid = { ...doc, chapters: [portrait(['敏锐', '有主见'])], recipient: '  ' + '文'.repeat(36) }
  const link = reportLink(JSON.stringify(valid))
  assert.deepEqual(decode(new URL(link).hash), model.parse(valid))
})

test('portable gzip UTF-8 v2 fragment, including symbols and newlines', () => {
  const data = model.parse(sample)
  data.letter.paragraphs[0] = 'Écho # % + / 📚\n中文'
  const hash = encode(data)
  assert.match(hash, /^#v2:[a-zA-Z0-9_-]+$/)
  assert.deepEqual(decode(hash), data)
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(hash.slice(4), 'base64url')).toString()), data)
  assert.equal(encode(decode(hash)), hash)
})

test('derived helpers compute peak months, peak hours, active days and defaults', () => {
  const data = model.parse(sample)
  const rhythm = data.chapters.find((c) => c.type === 'rhythm')!
  const clock = data.chapters.find((c) => c.type === 'clock')!
  assert.deepEqual(getPeakMonths(rhythm.monthDays), [10])
  assert.deepEqual(getPeakHours(clock.hours), [22])
  assert.equal(getActiveDays(data), 126)
  assert.equal(getRecipientName(data), '小满')
  assert.equal(getLetterSalutation(data), '小满，')

  const anon = model.parse({
    version: 2,
    year: 2026,
    chapters: [{ type: 'wish', paragraphs: ['愿你过得松弛而自在。'] }],
    letter: { date: '2026-12-26', paragraphs: ['年末问好。'] },
  })
  assert.equal(getActiveDays(anon), null)
  assert.equal(getRecipientName(anon), '你')
  assert.equal(getLetterSalutation(anon), '你，')
})

test('portrait palettes follow the four personality groups with a neutral fallback', () => {
  const groups = [
    ['#d7b3ff', 'INTJ INTP ENTJ ENTP'],
    ['#92f3bc', 'INFJ INFP ENFJ ENFP'],
    ['#9dd8ff', 'ISTJ ISFJ ESTJ ESFJ'],
    ['#ffe187', 'ISTP ISFP ESTP ESFP'],
  ]
  for (const [color, guesses] of groups) {
    for (const guess of guesses.split(' ')) assert.equal(portraitPalette(guess)[0], color)
  }
  assert.equal(portraitPalette()[0], '#ffcd93')
})

test('public sample highlights resolve to its own prose and survive v2 encoding', () => {
  const data = model.parse(sample)
  function check(texts: string[], emphasis?: string[]) {
    assert.ok(emphasis?.length)
    assert.equal(locateEmphasis(texts, emphasis).size, emphasis.length)
  }
  for (const chapter of data.chapters) {
    if (chapter.type === 'phrases') check([chapter.note], chapter.emphasis)
    if (chapter.type === 'deepest' || chapter.type === 'change' || chapter.type === 'pushback')
      check(chapter.paragraphs, chapter.emphasis)
  }
  check(data.letter.paragraphs, data.letter.emphasis)
  assert.deepEqual(decode(encode(data)), data)
  assert.throws(() => model.parse({ ...data, letter: { ...data.letter, emphasis: ['x'.repeat(37)] } }))
})

test('reading accents are atomic escaped text, never instructions or extra copy', () => {
  const render = (text: string, part?: string) => tokensHtml(readingTokens(text, part))
  assert.equal(render('试了 12 次。', '12 次'), '试了 <strong class="prose-number">12 次</strong>。')
  assert.equal(render('我听见了。', '我听见了。'), '<strong class="prose-line">我听见了。</strong>')
  assert.equal(render('看 <b> &', '<b>'), '看 <strong class="prose-phrase">&lt;b&gt;</strong> &amp;')
  assert.equal(render('没有改。', '旧稿'), '没有改。')
  assert.equal(locateEmphasis(['试试', '再试一次'], ['试', '不存在']).size, 0)
})

test('letter display and image share paragraph formatting and retain every line on long exports', () => {
  const paragraphs = ['> 前一句\n> 后一句', '***', '**留给你**', '还有一点时间。']
  const blocks = letterBlocks(paragraphs, ['一点时间'])
  assert.deepEqual(blocks.map(b => b.kind), ['quote', 'rule', 'strong', 'body'])
  assert.equal(blocks[0].text, '前一句\n后一句')
  const doc = model.parse(sample)
  doc.letter.paragraphs = [...paragraphs, '反复推敲。'.repeat(560), '最后一行。']
  doc.letter.emphasis = ['一点时间']
  const context = { measureText: (s: string) => ({ width: s.length * 15 }) } as CanvasRenderingContext2D
  const pages = layoutLetter(context, doc)
  assert.ok(pages.length > 1)
  const runs = pages.flat().flatMap(row => row.runs)
  assert.ok(runs.some(r => r.style === 'phrase' && r.text === '一点时间'))
  assert.equal(runs.map(r => r.text).join(''), getLetterSalutation(doc) +
    letterBlocks(doc.letter.paragraphs).map(b => b.text.replaceAll('\n', '')).join(''))
})

test('dial reads midnight at the top and progresses clockwise through all 24 hours', () => {
  for (let hour = 0; hour < 24; hour++) {
    const a = hour * Math.PI / 12
    assert.equal(clockHourAt(.7 * Math.sin(a), -.7 * Math.cos(a)), hour)
  }
  assert.equal(clockHourAt(0, 0), null)
  assert.equal(clockHourAt(1, 1), null)
})

test('the gallery starts with annual and hourly statistics, then the portrait and excerpts', () => {
  const doc = model.parse(sample)
  const slides = buildPosterSlides(doc)
  const clock = doc.chapters.find(ch => ch.type === 'clock')!
  const portrait = doc.chapters.find(ch => ch.type === 'portrait')!
  assert.equal(slides[0].kind, 'overview')
  assert.deepEqual(slides[1], {
    kind: 'clock', edition: 'light', text: '聊天生物钟', label: '聊天生物钟',
    hours: clock.hours, night: clock.night, filenameSlug: 'clock',
  })
  assert.deepEqual(slides[2], {
    kind: 'portrait', edition: 'dark', text: portrait.title, label: '年度画像',
    labels: portrait.tags.map(tag => tag.label), summary: portrait.summary, filenameSlug: 'portrait',
  })
  assert.deepEqual(slides.slice(3).map(s => s.text), sample.posters)
  slides.forEach((slide, i) => assert.equal(slide.edition, i % 2 === 0 ? 'dark' : 'light'))
  assert.equal(new Set(slides.map(s => s.filenameSlug)).size, slides.length)
})

test('the gallery skips missing statistics and portraits without repeating a slide', () => {
  const doc = model.parse(sample)
  const clock = doc.chapters.find(ch => ch.type === 'clock')!
  doc.chapters = doc.chapters.filter(ch => ch.type !== 'portrait' && ch.type !== 'clock')
  doc.posters = ['第一句', '第二句']
  const slides = buildPosterSlides(doc)
  assert.deepEqual(slides.map(s => [s.kind, s.edition]), [
    ['overview', 'dark'], ['quote', 'light'], ['quote', 'dark'],
  ])
  assert.deepEqual(slides.slice(1).map(s => s.text), doc.posters)
  assert.equal(buildPosterSlides({ ...doc, posters: [] }).length, 1)
  const onlyClock = buildPosterSlides({ ...doc, chapters: [clock], posters: [] })
  assert.deepEqual(onlyClock.map(s => s.kind), ['clock'])
})

test('portrait has distinct adjectives and a separate, optional MBTI guess', () => {
  const tags = ['敏锐', '念旧'].map(label => ({ label, evidence: '两段录音的故事' }))
  const parse = (fields: object) => model.parse({
    ...sample, chapters: [{ type: 'portrait', tags, title: '给日常留声的收藏家', ...fields }],
  })
  for (const fields of [{}, { summary: '字'.repeat(90), mbti: { guess: 'ISFP', evidence: '一种猜测' } }]) {
    const data = parse(fields)
    assert.deepEqual(decode(encode(data)), data)
    assert.deepEqual(decode(new URL(reportLink(JSON.stringify(data))).hash), data)
  }
  assert.throws(() => parse({ summary: '   ' }))
  assert.throws(() => parse({ summary: '字'.repeat(91) }))
  assert.throws(() => parse({ tags: tags.slice(0, 1) }))
  assert.throws(() => parse({ tags: [...tags, tags[0]] }))
  assert.throws(() => parse({ tags: [...tags, { label: 'INTJ', evidence: '猜测' }] }))
  assert.throws(() => parse({ mbti: { guess: 'XXXX', evidence: '猜测' } }))
  assert.throws(() => parse({ mbti: { guess: 'ISFP' } }))
  assert.throws(() => parse({ title: ' ' }))
})

test('moments are two to four short phrases with one description each', () => {
  const item = { phrase: '等风来', text: '开头那几秒，留给了远处的一声车铃。' }
  const parse = (items: unknown[]) =>
    model.parse({ ...sample, chapters: [{ type: 'moments', items }] })
  for (const size of [2, 3, 4]) {
    const data = parse(Array.from({ length: size }, (_, i) => ({ ...item, phrase: '片段' + i })))
    assert.deepEqual(decode(encode(data)), data)
  }
  assert.throws(() => parse([item]))
  assert.throws(() => parse(Array(5).fill(item)))
  assert.throws(() => parse([item, { phrase: '   ', text: '一段回忆' }]))
  assert.throws(() => parse([item, { ...item, phrase: '字'.repeat(17) }]))
  assert.throws(() => parse([item, { ...item, text: '字'.repeat(73) }]))
})

test('unsupported versions, truncation and damaged gzip', () => {
  const hash = encode(model.parse(sample))
  const buf = Buffer.from(hash.slice(4), 'base64url')
  buf[buf.length - 8] ^= 1
  for (const h of [
    hash.slice(0, -16),
    '#v1:' + hash.slice(4),
    '#v2:' + buf.toString('base64url'),
    '#v2:abc!',
  ])
    assert.throws(() => decode(h))
})

test('strict v2 validation rejects mismatched stats, duplicate chapter types and legacy fields', () => {
  // Reject unknown/preset fields like author or theme
  assert.throws(() => model.parse({ ...sample, author: 'Capsule' }))
  assert.throws(() => model.parse({ ...sample, theme: { capsuleStyle: 'wireframe' } }))

  // Reject mismatched monthDays sum vs activeDays
  const badRhythm = { ...sample.chapters[0], activeDays: 99 }
  assert.throws(() => model.parse({ ...sample, chapters: [badRhythm] }))

  // Reject night.days=0 paired with non-null latest
  const badClock = {
    type: 'clock',
    hours: Array(24).fill(1),
    night: { days: 0, latest: { date: '2026-10-18', time: '02:14' } },
    busiestDay: null,
  }
  assert.throws(() => model.parse({ ...sample, chapters: [badClock] }))

  // Reject duplicate chapter types
  assert.throws(() =>
    model.parse({
      ...sample,
      chapters: [
        { type: 'wish', paragraphs: ['第一段'] },
        { type: 'wish', paragraphs: ['第二段'] },
      ],
    }),
  )

  // Reject oversized input
  assert.throws(() => parseJson(' '.repeat(MAX_BYTES + 1)))
})

test('supports arbitrary chapter ordering, partial year nulls and skipping optional modules', () => {
  const partial = model.parse({
    version: 2,
    year: 2026,
    observed: { first: '2026-08-01', last: '2026-10-31' },
    chapters: [
      { type: 'wish', paragraphs: ['屏幕之外，也愿你吃好睡好。'] },
      {
        type: 'rhythm',
        activeDays: 15,
        sessions: 20,
        streak: null,
        gap: null,
        monthDays: [null, null, null, null, null, null, null, 5, 0, 10, null, null],
      },
    ],
    letter: { date: '2026-11-01', paragraphs: ['写给这段短暂而专注的秋天。'] },
  })
  assert.deepEqual(decode(encode(partial)), partial)
})

test('frontend presets format dynamic stats cleanly without jargon', () => {
  assert.equal(OPENING_PRESET.userPrompt, '请你为我生成年度胶囊')
  assert.match(CHAPTER_PRESETS.moments.prompt, /瞬间/)
  assert.match(CHAPTER_PRESETS.portrait.prompt, /怎样的人/)
  assert.doesNotMatch(CHAPTER_PRESETS.unfinished.prompt, /明年/)
  assert.doesNotMatch(SEAL_PRESET.closingQuote(2026), /2027|明年/)
  assert.equal(formatMonthList([10]), '十月')
  assert.equal(formatMonthList([9, 10]), '九月和十月')
  assert.equal(formatPeakHoursLabel([22]), '晚上十点前后')
  assert.equal(formatPeakHoursLabel([22, 23]), '22:00 – 24:00')
  assert.equal(formatObservedNote({ first: '2026-01-08', last: '2026-12-23' }), null)
  assert.equal(
    formatObservedNote({ first: '2026-03-04', last: '2026-11-20' }),
    '收录 3 月至 11 月的可见对话',
  )
})
