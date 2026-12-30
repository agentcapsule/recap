import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { z } from 'zod'
import sample from '../examples/sample.json'
import { reportLink } from '../skills/capsule-recap/scripts/link.mjs'
import { PERSONA_AZHOU, sampleReport } from '../src/data/personas'
import {
  decodeV3HashToReport,
  encodeV3ShareUrl,
  hydrateCapsule,
  resolveSceneIds,
  splitProseLines,
  splitTwoLines,
} from '../src/data/hydrator'
import { mapReportToSceneStory } from '../src/core/StoryMapper'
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
  type Capsule,
} from '../src/model'
import {
  LETTER_PRESET,
  formatCnMonthDay,
  formatMonthList,
  formatObservedNote,
  formatPeakHoursLabel,
  formatSingleHourNatural,
} from '../src/config/presets'

const schemaFile = new URL('../schema/capsule-v3.schema.json', import.meta.url)

test('the skill ships a byte-for-byte copy of the published v3 schema', () => {
  const skillFile = new URL('../skills/capsule-recap/references/capsule-v3.schema.json', import.meta.url)
  assert.ok(
    readFileSync(skillFile).equals(readFileSync(schemaFile)),
    'Published and skill schemas differ. Run pnpm build to regenerate both.',
  )
})

test('the published v3 schema matches the web model', () => {
  const schema = JSON.parse(readFileSync(schemaFile, 'utf8'))
  assert.deepEqual(schema, z.toJSONSchema(model), 'Run pnpm build to refresh the schemas')
})

test('the web decoder opens the standalone skill URL for sample and azhou', () => {
  const script = fileURLToPath(new URL('../skills/capsule-recap/scripts/link.mjs', import.meta.url))
  const file = fileURLToPath(new URL('../examples/sample.json', import.meta.url))
  const link = execFileSync(process.execPath, [script, file], { encoding: 'utf8' }).trim()
  assert.match(link, /^https:\/\/recap\.agent-capsule\.ai\/#v3:[\w-]+$/)
  assert.deepEqual(decode(new URL(link).hash), model.parse(sample))

  const azhouLink = reportLink(JSON.stringify(PERSONA_AZHOU))
  assert.deepEqual(decode(new URL(azhouLink).hash), model.parse(PERSONA_AZHOU))
})

test('web and standalone link validation agree on all Capsule v3 cross-field rules', () => {
  const doc = model.parse(sample)
  const first = '2026-01-01'
  const last = '2026-12-31'

  const cases: Partial<Capsule>[] = [
    { observed: { first: last, last: first } },
    { opening: { ...doc.opening!, highlight: '不在原句中' } },
    { rhythm: { ...doc.rhythm!, monthDays: Array(12).fill(0) } },
    { rhythm: { ...doc.rhythm!, streak: { days: 1, start: last, end: first } } },
    { rhythm: { ...doc.rhythm!, gap: { days: 1, after: first, before: first } } },
    { clock: { ...doc.clock!, hours: Array(24).fill(0) } },
    { clock: { ...doc.clock!, night: { days: 1, latest: null } } },
    { clock: { ...doc.clock!, night: { days: 0, latest: { date: '2026-10-18', time: '02:14' } } } },
    { tracks: { ...doc.tracks!, accent: '未出现' } },
    { phrases: { ...doc.phrases!, items: [{ text: '先别总结', highlight: '不存在' }] } },
    { phrases: { ...doc.phrases!, emphasis: '不在说明里' } },
    {
      project: {
        ...doc.project!,
        stages: [
          { ...doc.project!.stages[0], highlight: '不在阶段正文里' },
          doc.project!.stages[1],
        ],
      },
    },
    { shift: { ...doc.shift!, after: { ...doc.shift!.after, highlight: '不在引语中' } } },
    {
      portrait: {
        ...doc.portrait!,
        tags: [
          { label: '敏锐', evidence: '一次选择' },
          { label: '有主见', evidence: '一次选择' },
          { label: ' 敏锐 ', evidence: '重复标签' },
        ],
      },
    },
    {
      portrait: {
        ...doc.portrait!,
        tags: [
          { label: 'Curious', evidence: '一' },
          { label: ' curious ', evidence: '二' },
        ],
      },
    },
    { letter: { ...doc.letter, emphasis: ['没有这句话'] } },
    { letter: { paragraphs: ['试试看，再试试看。'], emphasis: ['试试'] } },
    { letter: { paragraphs: ['> 引用段落'], emphasis: ['引用段落'] } },
    { letter: { paragraphs: ['**加粗段落**'], emphasis: ['加粗段落'] } },
    { letter: { paragraphs: ['第一句，第二句。'], emphasis: ['第一句', '第二句'] } },
  ]

  for (const fields of cases) {
    const input = { ...doc, ...fields }
    const result = model.safeParse(input)
    assert.ok(!result.success, `expected failure for ${JSON.stringify(fields)}`)
    const issue = result.error.issues[0]
    assert.equal(issue.code, 'custom')
    assert.throws(
      () => reportLink(JSON.stringify(input)),
      (err: Error) => err.message.includes(issue.message),
      `link validator should report "${issue.message}"`,
    )
  }

  const valid = {
    ...doc,
    recipient: '  ' + '文'.repeat(36),
    letter: {
      paragraphs: ['第一整段', '第二整段', '第三段里有一句想让你多看一眼的话。'],
      emphasis: ['第一整段', '第二整段', '想让你多看一眼的话'],
    },
  }
  const link = reportLink(JSON.stringify(valid))
  assert.deepEqual(decode(new URL(link).hash), model.parse(valid))
})

test('portable gzip UTF-8 v3 fragment preserves symbols and newlines', () => {
  const data = model.parse(sample)
  data.letter.paragraphs[0] = 'Écho # % + / 📚\n中文'
  const hash = encode(data)
  assert.match(hash, /^#v3:[a-zA-Z0-9_-]+$/)
  assert.deepEqual(decode(hash), data)
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(hash.slice(4), 'base64url')).toString()), data)
  assert.equal(encode(decode(hash)), hash)
})

test('unsupported versions, truncation, damaged gzip, legacy v2 fields and oversized input are rejected', () => {
  const hash = encode(model.parse(sample))
  const buf = Buffer.from(hash.slice(4), 'base64url')
  buf[buf.length - 8] ^= 1
  for (const h of [
    hash.slice(0, -16),
    '#v2:' + hash.slice(4),
    '#v1:' + hash.slice(4),
    '#v3:' + buf.toString('base64url'),
    '#v3:abc!',
  ]) {
    assert.throws(() => decode(h))
  }

  // Reject legacy v2 structure, removed fields (mbti / letter.date), and unknown fields
  assert.throws(() => model.parse({ version: 2, year: 2026, chapters: [], letter: { date: '2026-12-31', paragraphs: ['hi'] } }))
  assert.throws(() => model.parse({ ...sample, pushback: { paragraphs: ['不再支持'] } }))
  assert.throws(() => model.parse({ ...sample, refs: ['s1:1'] }))
  assert.throws(() => model.parse({ ...sample, posters: ['旧海报字段'] }))
  assert.throws(() => model.parse({ ...sample, portrait: { ...sample.portrait, mbti: { code: 'ISFP', evidence: '旧字段' } } }))
  assert.throws(() => model.parse({ ...sample, letter: { ...sample.letter, date: '2026-12-23' } }))
  assert.throws(() => model.parse({
    ...sample,
    letter: {
      paragraphs: ['一', '二', '三', '四'],
      emphasis: ['一', '二', '三', '四'],
    },
  }))
  assert.throws(() => parseJson(' '.repeat(MAX_BYTES + 1)))
})

test('derived helpers compute peak months, peak hours, active days and defaults', () => {
  const data = model.parse(sample)
  assert.deepEqual(getPeakMonths(data.rhythm!.monthDays), [10])
  assert.deepEqual(getPeakHours(data.clock!.hours), [22])
  assert.equal(getActiveDays(data), 126)
  assert.equal(getRecipientName(data), '小满')
  assert.equal(getLetterSalutation(data), '小满，')

  const minimal = model.parse({
    version: 3,
    year: 2026,
    letter: { paragraphs: ['年末问好，愿你安然。'] },
  })
  assert.equal(getActiveDays(minimal), null)
  assert.equal(getRecipientName(minimal), '你')
  assert.equal(getLetterSalutation(minimal), '你，')
  assert.deepEqual(decode(encode(minimal)), minimal)
})

test('sample project previews preserve canonical data and do not affect subsequent loads', () => {
  for (const id of ['xiaoman', 'azhou'] as const) {
    const original = sampleReport(id, null)
    for (const count of [2, 4]) {
      const preview = sampleReport(id, String(count))
      assert.equal(preview.id, id)
      assert.deepEqual(preview.raw, original.raw)
      const steps = preview.project!.stages
      assert.deepEqual(steps.map(s => s.code), count === 2 ? ['01', '02'] : ['01', '02', '03', '04'])
      assert.equal(steps.at(-1)?.summaryNote, original.project!.stages.at(-1)?.summaryNote)
      if (count === 4) assert.equal(steps[1].label, id === 'azhou' ? '拆解' : '细调')
    }
    assert.deepEqual(sampleReport(id, null), original)
  }
})

test('hydrator resolves all 10 screens for sample/azhou and skips omitted optional screens cleanly', () => {
  const full = hydrateCapsule(sample)
  const rhythm = mapReportToSceneStory('02', full)
  assert.equal(rhythm?.streak, sample.rhythm.streak.days)
  assert.equal(rhythm?.gap, sample.rhythm.gap.days)
  assert.throws(() => hydrateCapsule({ ...sample, version: 2 }))
  assert.deepEqual(resolveSceneIds(full), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'])
  assert.equal(full.opening.openedTitle, '这一年，从这里说起')
  assert.equal(full.opening.firstDate, '2026')
  assert.equal(full.opening.firstMeta, '写给这一年的开场白')
  assert.equal(full.opening.quoteLines.join(''), sample.opening.quote)
  assert.equal(full.project?.hasCuts, true)
  assert.equal(full.project?.stages.length, 3)
  assert.equal(full.letter.to, '小满')
  assert.equal(full.letter.year, '2026')
  assert.equal(full.letter.paragraphs.length, 6)

  // Legacy v3 reports that still specify opening.firstDate remain backward-compatible
  const datedOpening = hydrateCapsule({
    version: 3,
    year: 2026,
    opening: {
      firstDate: '2026-01-08',
      quote: '「清早窗外有只鸟叫了两声就飞了。」',
      highlight: '鸟叫了两声',
      echo: '每一段停顿都留下了自己的回声。',
    },
    letter: { paragraphs: ['年末好。'] },
  })
  assert.equal(datedOpening.opening.firstDate, '2026.01.08')
  assert.equal(datedOpening.opening.firstMeta, '这一年的开场')
  assert.equal(datedOpening.opening.quoteLines.join(''), '「清早窗外有只鸟叫了两声就飞了。」')

  const shareUrl = encodeV3ShareUrl(full)
  assert.deepEqual(decodeV3HashToReport(new URL(shareUrl).hash).raw, full.raw)

  const azhou = hydrateCapsule(PERSONA_AZHOU)
  assert.deepEqual(resolveSceneIds(azhou), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'])
  assert.equal(azhou.sources?.tools.length, 3)
  assert.match(azhou.opening.gatherNote[0], /3 个窗口/)

  // Minimal capsule with only mandatory letter skips 02-08
  const minimal = hydrateCapsule({
    version: 3,
    year: 2027,
    letter: { paragraphs: ['这一年的信，短短几句也算数。'] },
  })
  assert.deepEqual(resolveSceneIds(minimal), ['01', '09', '10'])
  assert.equal(minimal.seal.writeTitle, '轮到你说了')
  assert.equal(minimal.seal.sealedTitle, '2027 年度胶囊')
  assert.equal(minimal.letter.ps, undefined)

  // Clock evening fallback counts strictly 18:00-23:59 (excluding 00:00-04:59 late night)
  const clockHours = Array(24).fill(0)
  clockHours[1] = 10
  clockHours[20] = 25
  const clockFallback = hydrateCapsule({
    version: 3,
    year: 2026,
    clock: {
      hours: clockHours,
      night: { days: 2, latest: { date: '2026-08-01', time: '01:20' } },
      busiestDay: null,
    },
    letter: { paragraphs: ['夜深了，早点休息。'] },
  })
  assert.ok(clockFallback.clock?.bands.evening.lines.join('').includes('25 条'))
  assert.equal(clockFallback.clock?.bands.evening.lines.join('').includes('35'), false)

  // Additive / progressive project (no cut items -> hasCuts: false, default universal title)
  const additive = hydrateCapsule({
    version: 3,
    year: 2026,
    project: {
      name: '个人知识库改造',
      span: '04–10 月',
      stamp: '落地',
      items: [
        { text: '统一笔记目录结构' },
        { text: '接入全文检索脚本' },
        { text: '跑通每日自动归档' },
      ],
      stages: [
        { label: '搭架', period: '04–06 月', text: '先把散在三处的文档重新归拢，定下了统一的命名规则。', highlight: '统一的命名规则' },
        { label: '跑通', period: '07–10 月', text: '一条条把自动化脚本接起来，最后真的每天都在顺手用。', highlight: '每天都在顺手用' },
      ],
    },
    letter: { paragraphs: ['慢慢搭起来的体系，最后替你省下很多心力。'] },
  })
  assert.equal(additive.project?.title, '今年，最上心的一件事')
  assert.equal(additive.project?.hasCuts, false)
  assert.equal(additive.project?.stamp, '落地')
  assert.equal(additive.project?.stages[0].cta, '下一步：跑通')
  assert.equal(additive.project?.stages[1].cta, '再从头走一遍')
  assert.deepEqual(resolveSceneIds(additive), ['01', '06', '09', '10'])

  // StoryMapper passes dynamic year and clean fields to every scene
  const s08 = mapReportToSceneStory('08', full)
  assert.ok(s08)
  assert.equal(s08.year, '2026')
  assert.deepEqual(s08.tags, full.portrait?.tags)
  assert.equal(mapReportToSceneStory('08', minimal), null)
  assert.equal(mapReportToSceneStory('02', minimal), null)
  assert.equal(mapReportToSceneStory('09', minimal), minimal.letter)
  const s10 = mapReportToSceneStory('10', minimal)
  assert.equal(s10.year, '2027')
})

test('splitTwoLines and splitProseLines keep highlight substrings unbroken and never create orphan punctuation or runaway lines', () => {
  const [l1, l2] = splitTwoLines('你后来开始更相信自己的节奏感了', 10, '自己的节奏感')
  assert.ok(l1.includes('自己的节奏感') || l2.includes('自己的节奏感'))

  const lines = splitProseLines('其实你每次都在认真确认细节，直到找到顺眼的版本才停下。', 14, 4, '顺眼的版本')
  assert.ok(lines.some(l => l.includes('顺眼的版本')))

  // Real-world case 1: long multi-clause note must not pile all remaining text onto line 4
  const longNote =
    '十二月十六日，你在给一篇介绍文章改小标题。那天下午，我收到一句很直白的批注「三个小标题能不能也再换得更像人话一点，别总像宣传册一样端着」。'
  const noteLines = splitProseLines(longNote, 16, 4)
  assert.ok(noteLines.length >= 4)
  for (const ln of noteLines) {
    assert.ok(ln.length <= 20, `line too long: ${ln}`)
    assert.doesNotMatch(ln, /^[，。？！；：、》」』）】]/, `orphan leading punctuation: ${ln}`)
  }

  // Real-world case 2: space-separated quote with no Chinese commas ending in 。」 must wrap cleanly without lone 」
  const spaceQuote =
    '「我们还有两天时间 我感觉现在的不管是分发流程还是代码架构都还有点发散 得立刻收口把最核心的先跑通。」'
  const quoteLines = splitProseLines(spaceQuote, 15, 4, '立刻收口')
  assert.ok(quoteLines.length >= 3)
  assert.ok(quoteLines.some(l => l.includes('立刻收口')))
  for (const ln of quoteLines) {
    assert.ok(ln.length <= 18, `quote line too long: ${ln}`)
    assert.doesNotMatch(ln, /^[，。？！；：、》」』）】]/, `orphan leading punctuation: ${ln}`)
  }
})

test('frontend presets format dynamic stats cleanly without jargon', () => {
  assert.equal(LETTER_PRESET.signature, '— Capsule')
  assert.equal(LETTER_PRESET.header('小满'), '写给 小满 的一封信')
  assert.equal(LETTER_PRESET.header('你'), '写给你的一封信')
  assert.equal(formatCnMonthDay('2026-10-18'), '10 月 18 日')
  assert.equal(formatMonthList([10]), '十月')
  assert.equal(formatMonthList([9, 10]), '九月和十月')
  assert.equal(formatSingleHourNatural(22), '晚上十点前后')
  assert.equal(formatPeakHoursLabel([22]), '晚上十点前后')
  assert.equal(formatPeakHoursLabel([22, 23]), '22:00 – 24:00')
  assert.equal(formatObservedNote({ first: '2026-01-08', last: '2026-12-23' }), null)
  assert.equal(
    formatObservedNote({ first: '2026-03-04', last: '2026-11-20' }),
    '收录 3 月至 11 月的可见对话',
  )
})
