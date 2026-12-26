import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import sample from '../examples/sample.json'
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
  assert.equal(CHAPTER_PRESETS.wish.prompt, null)
  assert.equal(SEAL_PRESET.closingQuote(2026), '愿你在 2027 年，也常有一些不急着赶路的好时光。')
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
