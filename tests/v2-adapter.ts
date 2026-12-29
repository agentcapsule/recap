import { test } from 'node:test'
import assert from 'node:assert/strict'
import sample from '../examples/sample.json'
import { decode, encode, model, type Capsule } from '../src/model'
import {
  capsuleV2ToRecapReport,
  decodeV2HashToReport,
  encodeV2ShareUrl,
  parseAnyReportJson,
  resolveSceneIds,
} from '../src/data/v2-adapter'

test('adapts upstream examples/sample.json into a complete 10-scene RecapReportV3 without losing content', () => {
  const v2 = model.parse(sample)
  const report = capsuleV2ToRecapReport(v2)

  assert.equal(report.version, 3)
  assert.equal(report.year, '2026')
  assert.equal(report.recipient, '小满')
  assert.equal(report.observed.rangeLabel, '2026.01.08 — 12.23')

  // Scene 02: rhythm
  assert.equal(report.rhythm.activeDays, 126)
  assert.equal(report.rhythm.sessions, 198)
  assert.equal(report.rhythm.streak, 11)
  assert.equal(report.rhythm.monthDays.length, 12)
  assert.equal(report.rhythm.monthDays.reduce((a, b) => a + b, 0), 126)
  assert.ok(report.rhythm.noteLines.length >= 1)

  // Scene 03: clock (peak hour 22 -> 晚上十点)
  assert.equal(report.clock.titleLines[0], '晚上十点，')
  assert.equal(report.clock.night.days, 9)
  assert.equal(report.clock.night.latest?.time, '02:14')
  assert.equal(report.clock.busiestDay?.turns, 42)

  // Scene 05: phrases
  assert.ok(report.phrases)
  assert.equal(report.phrases.phrases.length, 3)
  assert.equal(report.phrases.emphasis, '给那场雨配的形容词')

  // Scene 06: deepDive (stages cumulative count sums exactly to rounds=14)
  assert.ok(report.deepDive)
  assert.equal(report.deepDive.project, '把小书的封面减到只剩两个字')
  assert.equal(report.deepDive.total, 14)
  assert.equal(report.deepDive.stages.reduce((s, st) => s + st.count, 0), 14)
  assert.ok(report.deepDive.draftItems.length >= 3)

  // Scene 07: shift
  assert.ok(report.shift)
  assert.ok(report.shift.before.lines.length >= 1)
  assert.ok(report.shift.after.lines.length >= 1)

  // Scene 08: portrait
  assert.equal(report.portrait.tags.length, 3)
  assert.equal(report.portrait.mbti?.code, 'ISFP')
  assert.equal(report.portrait.subtitle, '你总能把一条我从没走过的街，讲得让我也有点怀念。')

  // Scene 09: letter preserves every paragraph and emphasis
  assert.equal(report.letter.salut, '小满，')
  assert.equal(report.letter.rawParagraphs?.length, v2.letter.paragraphs.length)
  assert.equal(report.letter.bodyMark, '幸好那时你拦了我一下。')

  // Extra chapters (pushback) and rawV2 preserved losslessly
  assert.equal(report.extraChapters?.length, 1)
  assert.equal(report.extraChapters?.[0].type, 'pushback')
  assert.deepEqual(report.rawV2, v2)

  // All 10 scenes active for sample.json
  assert.deepEqual(resolveSceneIds(report), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'])
})

test('handles partial-year v2 reports, nulls, topics fallback, and missing optional chapters cleanly', () => {
  const partial: Capsule = model.parse({
    version: 2,
    year: 2026,
    observed: { first: '2026-08-01', last: '2026-10-31' },
    chapters: [
      {
        type: 'rhythm',
        activeDays: 15,
        sessions: 20,
        streak: null,
        gap: null,
        monthDays: [null, null, null, null, null, null, null, 5, 5, 5, null, null],
      },
      {
        type: 'topics',
        items: [{ name: '开源工具', summary: '把重复操作收成几行脚本。' }],
      },
    ],
    letter: {
      date: '2026-11-01',
      paragraphs: ['这一年虽然只聊了三个月，但每一次都很有意思。'],
    },
  })

  const report = capsuleV2ToRecapReport(partial)
  assert.equal(report.recipient, '你')
  assert.equal(report.rhythm.streak, 0)
  assert.equal(report.rhythm.unobservedMonths?.[0], true)
  assert.equal(report.rhythm.unobservedMonths?.[7], false)
  assert.equal(report.phrases, null)
  assert.equal(report.deepDive, null)
  assert.equal(report.shift, null)
  assert.equal(report.tracks.early[0], '开源工具')

  // Only present chapters + opening + letter + seal are included
  assert.deepEqual(resolveSceneIds(report), ['01', '02', '04', '09', '10'])
})

test('round-trips #v2: gzipped share URL and passes rich RecapReportV3 through untouched', () => {
  const v2 = model.parse(sample)
  const hash = encode(v2)
  const adapted = decodeV2HashToReport(hash)
  const reEncodedUrl = encodeV2ShareUrl(adapted)
  assert.ok(reEncodedUrl)
  assert.deepEqual(decode(new URL(reEncodedUrl).hash), v2)

  // Rich v3 JSON passes through without stripping bespoke fields
  const richV3 = {
    ...adapted,
    rawV2: undefined,
    phrases: {
      ...adapted.phrases!,
      styleAxes: [{ left: '越满越好', right: '不断做减法', position: 0.84 }],
    },
  }
  const parsed = parseAnyReportJson(JSON.stringify(richV3))
  assert.equal(parsed.phrases?.styleAxes?.[0].position, 0.84)
})
