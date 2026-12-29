import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { history, query } from '../skills/capsule-recap/scripts/history.mjs'
import { assemble } from '../skills/capsule-recap/scripts/assemble.mjs'
import { reportLink, reportReply } from '../skills/capsule-recap/scripts/link.mjs'

function tempDir(t) {
  const root = mkdtempSync(join(tmpdir(), 'recap-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

function snapshot(t, groups) {
  const root = tempDir(t)
  const sessions = groups.map(({ rows, ...flags }, i) => {
    const path = i + '.jsonl'
    writeFileSync(join(root, path), rows.map(row => JSON.stringify(row)).join('\n'))
    return { path, ...flags }
  })
  writeFileSync(join(root, 'manifest.json'), JSON.stringify({ version: 1, sessions }))
  return root
}

const user = (time, text = '再听一次') => ({ time, text, role: 'user' })

test('local year, calendar runs, midnight and exclusive 05:00 boundary', t => {
  const root = snapshot(t, [{ rows: [
    user('2025-12-31T15:59:59Z'),
    user('2025-12-31T16:00:00Z'),
    user(Date.parse('2025-12-31T20:59:59Z')),
    user(Date.parse('2026-01-01T21:00:00Z') / 1000),
    user('2026-01-05T01:01:00+08:00'),
    user('2026-12-31T16:00:00Z'),
  ] }])
  const { facts } = history(root)
  assert.equal(facts.turns, 4)
  assert.deepEqual(facts.months[0], { month: 1, days: 3, turns: 4 })
  assert.equal(facts.months.length, 12)
  assert.equal(facts.hours.length, 24)
  assert.deepEqual(facts.peakHours, [0, 1, 4, 5])
  assert.equal(facts.nightDays, 2)
  assert.deepEqual(facts.latestNight, { at: '2026-01-01 04:59:59', ref: 's1:3' })
  assert.deepEqual(facts.busiestDay, { day: '2026-01-01', turns: 2 })
  assert.deepEqual(facts.streak, { days: 2, start: '2026-01-01', end: '2026-01-02' })
  assert.deepEqual(facts.gap, { days: 2, after: '2026-01-02', before: '2026-01-05' })
  assert.equal(history(root, 2026, 'UTC').facts.first, '2026-01-01')
  assert.equal(history(root, 2026, 'UTC').facts.turns, 3)
})

test('only distinct requests contribute to counts; literal lookup counts before pagination', t => {
  const row = user('2026-06-03T08:00:00Z', '再听一次，再听一次')
  const later = user('2026-06-04T08:00:00Z')
  const root = snapshot(t, [
    { rows: [row] },
    { rows: [row, user('2026-06-03T09:00:00Z', '# Files mentioned by the user:\nprivate\n## My request:\n再听一次')] },
    { rows: [later, { ...row, role: 'assistant' }, user(null), user(row.time, '<heartbeat>')] },
    { rows: [user(row.time, 'internal')], subagent: true },
  ])
  const { facts, turns } = history(root)
  assert.equal(facts.sessions, 2)
  assert.equal(facts.turns, 3)
  assert.equal(facts.coverage.duplicates, 1)
  assert.equal(facts.coverage.invalidTime, 1)
  assert.equal(facts.coverage.internal, 1)
  assert.equal(facts.latestNight, null)
  assert.equal(facts.gap, null)
  assert.deepEqual(query(turns, { find: '再听一次', offset: '1', limit: '1' }), {
    matches: 3, sessions: 2, rows: [{ at: '2026-06-03 17:00:00', ref: 's2:2', text: '再听一次' }],
  })
  assert.equal(query(turns, { session: 's2', month: '6', find: 'private' }).matches, 0)
  assert.equal(query(turns, { ref: 's3:1', day: '2026-06-04' }).matches, 1)
})

test('sampling preserves counts and covers short conversations and distant months', t => {
  const root = snapshot(t, [
    { rows: [1, 2, 3, 4].map(n => user('2026-01-0' + n + 'T08:00:00Z')) },
    { rows: [user('2026-01-05T01:01:00Z')] },
    { rows: [user('2026-12-25T00:30:00Z')] },
  ])
  const { turns } = history(root)
  const result = query(turns, { sample: true })
  assert.equal(result.matches, 6)
  assert.equal(result.sessions, 3)
  assert.deepEqual(result.rows.map(t => t.ref), ['s1:1', 's1:4', 's2:1', 's3:1'])
  assert.equal(query(turns, { sample: true, month: 12 }).rows.length, 1)
  assert.equal(query(turns, {}).rows.length, 6)
})

test('unobserved year has no invented extremes', t => {
  const { facts } = history(snapshot(t, [{ rows: [user('2025-03-04T12:00:00Z')] }]))
  assert.equal(facts.activeDays, 0)
  assert.deepEqual(facts.peakHours, [])
  assert.equal(facts.streak, null)
  assert.equal(facts.busiestDay, null)
})

test('prepare maps indexed hits to eligible original lines without copying messages', t => {
  const row = user('2025-12-31T16:00:00Z', '私有聊天')
  const root = snapshot(t, [
    { rows: [row], archived: true },
    { rows: [row] },
    { rows: [row], retained: true },
    { source: 'local', harness: 'codex', rows: [
      { ...row, role: 'assistant' },
      { ...row, sidechain: true, text: '旁支消息' },
      user('2025-12-31T15:59:59Z'),
      row,
      user('2026-01-03T12:00:00Z'),
    ] },
  ])
  const dir = tempDir(t)
  const script = new URL('../skills/capsule-recap/scripts/history.mjs', import.meta.url)
  const args = [realpathSync(script), root, '--prepare', dir, '--year', '2026', '--zone', 'Asia/Shanghai']
  const summary = execFileSync(process.execPath, args, { encoding: 'utf8', cwd: dir })
  const stats = readFileSync(join(dir, 'facts.json'), 'utf8')
  const map = readFileSync(join(dir, 'sessions.jsonl'), 'utf8')
  assert.equal(JSON.parse(summary).root, realpathSync(root))
  assert.equal(JSON.parse(stats).turns, 2)
  assert.doesNotMatch(summary + stats + map, /私有聊天|旁支消息|再听一次/)
  assert.deepEqual(JSON.parse(map), {
    session: 's4', path: '3.jsonl', source: 'local', harness: 'codex',
    days: { '2026-01-01': [4], '2026-01-03': [5] },
  })
  const refs = history(root).turns.map(turn => turn.ref)
  assert.deepEqual(refs, ['s4:4', 's4:5'])
  assert.throws(() => execFileSync(process.execPath, args, { stdio: 'pipe' }), /已有取证文件/)
  assert.throws(() => execFileSync(process.execPath, [args[0], root, '--prepare', root], {
    stdio: 'pipe',
  }), /快照目录之外/)
})

test('assembly rejects a later Capsule collection before opening its session files', t => {
  const source = snapshot(t, [{ rows: [user('2026-06-03T08:00:00Z')] }])
  const dir = tempDir(t)
  const scripts = new URL('../skills/capsule-recap/scripts/', import.meta.url)
  const run = (name, ...args) => execFileSync(process.execPath, [
    realpathSync(new URL(name, scripts)), ...args,
  ], { cwd: dir, stdio: 'pipe' })
  run('history.mjs', source, '--prepare', dir)
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ year: 2026, zone: 'UTC' }))
  assert.throws(() => run('assemble.mjs', dir, source), /时区已变化/)
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ year: 2026, zone: 'Asia/Shanghai' }))
  writeFileSync(join(source, 'manifest.json'), JSON.stringify({
    version: 1, started: '2026-12-30T00:00:00Z', sessions: [{ path: 'another.jsonl' }],
  }))
  assert.throws(() => run('assemble.mjs', dir, source), /采集批次/)
})

const hours = Array(24).fill(0)
hours[1] = 1
hours[22] = 2
const evidence = {
  facts: {
    first: '2026-06-03',
    last: '2026-08-05',
    activeDays: 2,
    sessions: 1,
    turns: 3,
    streak: { days: 1, start: '2026-06-03', end: '2026-06-03' },
    gap: { days: 62, after: '2026-06-03', before: '2026-08-05' },
    months: Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      days: i === 5 || i === 7 ? 1 : 0,
      turns: i === 5 ? 2 : i === 7 ? 1 : 0,
    })),
    hours,
    nightDays: 1,
    latestNight: { at: '2026-08-05 01:15:00', ref: 's1:2' },
    busiestDay: { day: '2026-06-03', turns: 2 },
  },
  turns: [
    { ref: 's1:1', text: '先别总结，让我再听一次' },
    { ref: 's1:2', text: '这次再听一遍' },
  ],
}
const meta = {
  year: 2026, zone: 'Asia/Shanghai', recipient: '小满',
  posters: ['留住回声'],
}
const fragments = {
  rhythm: {
    refs: ['facts.activeDays', 'facts.months'],
    data: { private: true },
    body: {
      type: 'rhythm',
      activeDays: 2,
      sessions: 1,
      turns: 3,
      streak: { days: 1, start: '2026-06-03', end: '2026-06-03' },
      gap: { days: 62, after: '2026-06-03', before: '2026-08-05' },
      monthDays: [null, null, null, null, null, 1, 0, 1, null, null, null, null],
      note: '六月和八月各聊了一天。',
    },
  },
  clock: {
    refs: ['facts.hours', 'facts.latestNight', 's1:1'],
    body: {
      type: 'clock',
      hours,
      night: { days: 1, latest: { date: '2026-08-05', time: '01:15' } },
      busiestDay: { date: '2026-06-03', turns: 2, story: '那天你反复回听了两遍录音。' },
    },
  },
  phrases: {
    refs: ['s1:1'],
    body: {
      type: 'phrases',
      phrases: ['先别总结，让我再听一次'],
      note: '你总是习惯先自己听一遍，再决定要不要继续调整。',
    },
  },
  portrait: { skip: '证据不足' },
  letter: {
    refs: ['s1:1'],
    body: { date: '2026-12-26', salutation: '小满，', paragraphs: ['还记得那段录音吗？'] },
  },
}
const order = modules => ({ sections: [{ modules }], letter: 'letter' })

function unpackLink(link) {
  assert.match(link, /^https:\/\/recap\.agent-capsule\.ai\/#v2:[\w-]+$/)
  return JSON.parse(gunzipSync(Buffer.from(new URL(link).hash.slice(4), 'base64url')).toString('utf8'))
}

test('skill links contain the complete report and reject private drafts and oversized input', () => {
  const sample = JSON.parse(readFileSync(new URL('../examples/sample.json', import.meta.url), 'utf8'))
  sample.letter.paragraphs.push('换行\n# % ? + /')
  const json = JSON.stringify(sample)
  assert.deepEqual(unpackLink(reportLink(json)), sample)
  assert.throws(() => reportLink(json.slice(0, -1)), /JSON/)
  assert.throws(() => reportLink(JSON.stringify(fragments.letter)), /Capsule v2/)
  assert.throws(() => reportLink(JSON.stringify({ ...sample, refs: ['s1:1'] })), /Capsule v2/)
  assert.throws(() => reportLink(json + '大'.repeat(90000)), /256 KiB/)
})

test('chat reply links to one report as a titled URL, plain text and importable JSON', t => {
  const dir = tempDir(t)
  const file = join(dir, '年度报告 (2026).json')
  const txt = join(dir, 'link.txt')
  const report = JSON.parse(readFileSync(new URL('../examples/sample.json', import.meta.url), 'utf8'))
  writeFileSync(file, JSON.stringify(report))
  const reply = reportReply(file)
  const link = readFileSync(txt, 'utf8').trim()
  assert.deepEqual(unpackLink(link), report)
  assert.deepEqual(reply.split('\n'), [
    `1. [点击打开我的 ${report.year} 年度胶囊]`,
    `2. [查看完整网址（TXT）](<${txt.replaceAll('\\', '/')}>)`,
    `3. [获取可导入的报告（JSON）](<${file.replaceAll('\\', '/')}>)`,
    '',
    `[点击打开我的 ${report.year} 年度胶囊]: ${link}`,
  ])
  assert.equal(reportReply(file), reply)
  writeFileSync(file, JSON.stringify({ ...report, recipient: '另一位读者' }))
  assert.throws(() => reportReply(file), { code: 'EEXIST' })
  assert.equal(readFileSync(txt, 'utf8').trim(), link)
})

for (const mode of ['copy', 'symlink']) {
  test(`standalone skill runs all CLIs outside the repository (${mode})`, t => {
    const root = tempDir(t)
    const copy = join(root, 'installed skills', 'capsule-recap')
    cpSync(new URL('../skills/capsule-recap/', import.meta.url), copy, { recursive: true })
    const skill = mode === 'copy' ? copy : join(root, 'capsule-recap')
    if (mode === 'symlink') symlinkSync(copy, skill, process.platform === 'win32' ? 'junction' : 'dir')

    const cwd = tempDir(t)
    const source = snapshot(t, [{ rows: [user('2026-06-03T08:00:00Z', evidence.turns[0].text)] }])
    const run = (script, ...args) => execFileSync(process.execPath, [
      join(skill, 'scripts', script), ...args,
    ], { cwd, encoding: 'utf8' })
    const summary = run('history.mjs', source, '--prepare', cwd)
    assert.equal(JSON.parse(summary).sessions, 1)
    assert.equal(JSON.parse(readFileSync(join(cwd, 'facts.json'), 'utf8')).turns, 1)
    assert.equal(JSON.parse(readFileSync(join(cwd, 'sessions.jsonl'), 'utf8')).session, 's1')
    assert.ok(readFileSync(join(skill, 'references', 'collection.md'), 'utf8').includes('cap recall --local --json'))

    const config = JSON.parse(readFileSync(join(skill, 'order.json'), 'utf8'))
    const write = (id, value) => writeFileSync(join(cwd, id + '.json'), JSON.stringify(value))
    write('meta', meta)
    for (const id of config.sections.flatMap(s => s.modules)) {
      write(id, id === 'phrases' ? fragments.phrases : { skip: '证据不足' })
    }
    write(config.letter, fragments.letter)
    run('assemble.mjs', cwd, source)
    const report = JSON.parse(readFileSync(join(cwd, 'report.json'), 'utf8'))
    assert.deepEqual(report.chapters, [fragments.phrases.body])
    assert.deepEqual(report.letter, fragments.letter.body)
    assert.deepEqual(report.observed, { first: '2026-06-03', last: '2026-06-03' })
    const link = run('link.mjs', 'report.json').trim()
    assert.deepEqual(unpackLink(link), report)
    assert.equal(run('link.mjs', 'report.json', '--save').trim(), link)
    assert.ok(run('link.mjs', 'report.json', '--reply').trim().endsWith(`[点击打开我的 ${report.year} 年度胶囊]: ${link}`))
    assert.equal(readFileSync(join(cwd, 'link.txt'), 'utf8').trim(), link)
  })
}

test('v2 assembly supports reordering, skipping, observed range and privacy stripping', () => {
  const build = ids => assemble(meta, order(ids), id => fragments[id], evidence)
  const a = build(['rhythm', 'portrait', 'clock', 'phrases'])
  const b = build(['phrases', 'rhythm'])
  assert.equal(a.version, 2)
  assert.equal(a.recipient, '小满')
  assert.deepEqual(a.observed, { first: '2026-06-03', last: '2026-08-05' })
  assert.deepEqual(a.chapters, [fragments.rhythm.body, fragments.clock.body, fragments.phrases.body])
  assert.deepEqual(b.chapters, [fragments.phrases.body, fragments.rhythm.body])
  assert.deepEqual(a.posters, ['留住回声'])
  assert.doesNotMatch(JSON.stringify(a), /refs|private|s1:1|zone|证据不足|author|signature/)
  assert.throws(() => build(['phrases', 'phrases']), /重复/)
})

test('assembly rejects missing refs, mismatched body.type and forged rhythm/clock stats', () => {
  assert.throws(
    () => assemble(meta, order(['phrases']), id => fragments[id], { ...evidence, turns: [] }),
    /证据不存在/,
  )
  assert.throws(
    () =>
      assemble(
        meta,
        order(['phrases']),
        id => (id === 'phrases' ? { refs: ['s1:1'], body: { type: 'wish', paragraphs: ['愿望'] } } : fragments[id]),
        evidence,
      ),
    /body\.type/,
  )
  assert.throws(
    () =>
      assemble(
        meta,
        order(['rhythm']),
        id =>
          id === 'rhythm'
            ? { ...fragments.rhythm, body: { ...fragments.rhythm.body, activeDays: 99 } }
            : fragments[id],
        evidence,
      ),
    /rhythm\.activeDays/,
  )
  assert.throws(
    () =>
      assemble(
        meta,
        order(['clock']),
        id =>
          id === 'clock'
            ? { ...fragments.clock, body: { ...fragments.clock.body, night: { days: 5, latest: null } } }
            : fragments[id],
        evidence,
      ),
    /clock\.night\.days/,
  )
})

function buildChapter(body, data, refs) {
  const turns = ['s1:1', 's1:2', 's1:3', 's2:1', 's3:1'].map((ref, time) =>
    ({ ref, time, session: ref.split(':')[0] }))
  const part = { body, data, refs: refs ?? turns.map(t => t.ref) }
  return assemble(meta, order([body.type]), id => id === 'letter' ? fragments.letter : part,
    { ...evidence, turns })
}

test('optional emphasis points to unambiguous, separate passages without rewriting them', () => {
  const paragraphs = ['听了 12 次，还是第一遍好。', '你可以喜欢第一遍。']
  const build = emphasis => buildChapter({ type: 'pushback', paragraphs, emphasis })
  const selected = ['12 次', paragraphs[1]]
  assert.deepEqual(build(selected).chapters[0], { type: 'pushback', paragraphs, emphasis: selected })
  for (const invalid of [['第一遍'], ['没有这句话'], ['听了', '还是'], paragraphs, ['你可以', '还是', '12 次']]) {
    assert.throws(() => build(invalid), /emphasis/)
  }
  const phrases = { type: 'phrases', phrases: ['慢一点'], note: '再听一遍。' }
  assert.throws(() => buildChapter({ ...phrases, emphasis: ['慢一点'] }), /emphasis/)
})

test('change needs distinct conversations and ordered earlier and later evidence', () => {
  const body = { type: 'change', paragraphs: ['你越来越愿意相信自己的感受了。'] }
  const build = (earlierRefs, laterRefs) => buildChapter(body, { earlierRefs, laterRefs })
  assert.deepEqual(build(['s1:1', 's1:3'], ['s2:1']).chapters, [body])
  assert.throws(() => build([], ['s2:1']), /earlierRefs/)
  assert.throws(() => build(['s1:1'], ['s4:1']), /laterRefs/)
  assert.throws(() => build(['s1:1'], ['s1:3']), /独立会话/)
  assert.throws(() => build(['s1:1', 's3:1'], ['s2:1']), /早于/)
})

test('pushback cannot rest on one incident plus statistics', () => {
  const body = { type: 'pushback', paragraphs: ['有些声音，听见的那一刻就已经归你了。'] }
  const build = refs => buildChapter(body, undefined, refs)
  assert.throws(() => build(['s1:1', 's1:3', 'facts.turns']), /独立会话/)
  assert.deepEqual(build(['s1:1', 's2:1']).chapters, [body])
})

test('each adjective and optional guess needs its own cross-session support', () => {
  const tags = ['敏锐', '念旧'].map(label => ({ label, evidence: '两段对话' }))
  const body = { type: 'portrait', tags, title: '给日常留声的收藏家' }
  const tagRefs = [['s1:1', 's2:1'], ['s2:1', 's3:1']]
  const report = buildChapter(body, { tagRefs })
  assert.deepEqual(report.chapters, [body])
  assert.doesNotMatch(JSON.stringify(report), /tagRefs|s1:1/)
  assert.throws(() => buildChapter(body, { tagRefs: [tagRefs[0], ['s1:1', 's1:2']] }), /独立会话/)
  const guessed = { ...body, mbti: { guess: 'ISFP', evidence: '只是一种印象' } }
  assert.throws(() => buildChapter(guessed, { tagRefs }), /tagRefs/)
  assert.deepEqual(buildChapter(guessed, { tagRefs: [...tagRefs, ['s1:2', 's3:1']] }).chapters, [guessed])
})

test('invalid portrait is blocked before assembly or delivery, then succeeds after correction', t => {
  const tags = ['敏锐', '有主见', ' 敏锐 '].map(label => ({ label, evidence: '两段对话' }))
  const body = { type: 'portrait', tags, title: '给日常留声的收藏家' }
  const tagRefs = tags.map(() => ['s1:1', 's2:1'])
  const duplicate = /portrait.*chapters\[0\]\.tags\[2\]\.label.*tags\[0\]\.label.*重复/
  assert.throws(() => buildChapter(body, { tagRefs }), duplicate)
  const dir = tempDir(t)
  const file = join(dir, 'report.json')
  const invalid = { version: 2, year: meta.year, chapters: [body], letter: fragments.letter.body }
  writeFileSync(file, JSON.stringify(invalid))
  assert.throws(() => reportReply(file), duplicate)
  assert.throws(() => readFileSync(join(dir, 'link.txt')), { code: 'ENOENT' })

  tags.pop()
  tagRefs.pop()
  const report = buildChapter(body, { tagRefs })
  writeFileSync(file, JSON.stringify(report))
  assert.ok(reportReply(file).includes(reportLink(JSON.stringify(report))))
})

test('assembly checks the web schema even when private evidence checks pass', () => {
  const body = { ...fragments.phrases.body, note: '字'.repeat(221) }
  assert.throws(() => buildChapter(body), /chapters\[0\]\.note.*220/)
  assert.throws(() => buildChapter({ ...body, note: '内容', refs: [] }), /chapters\[0\]\.refs/)
})

test('deepest counts follow-ups in order, not the initial request or a whole thread', () => {
  const body = { type: 'deepest', topic: '排版', rounds: 2, paragraphs: ['改封面。'] }
  const build = (...followupRefs) => buildChapter(body, { initialRef: 's1:1', followupRefs })
  assert.deepEqual(build('s1:2', 's1:3').chapters, [body])
  assert.throws(() => build('s1:2'), /跟进数/)
  assert.throws(() => build('s1:1', 's1:2'), /递增/)
  assert.throws(() => build('s1:3', 's1:2'), /递增/)
  assert.throws(() => build('s1:2', 's2:1'), /同一会话/)
})

test('the public sample follows the active order and every module has a prompt', () => {
  const base = new URL('../skills/capsule-recap/', import.meta.url)
  const config = JSON.parse(readFileSync(new URL('order.json', base), 'utf8'))
  const ids = [...config.sections.flatMap(s => s.modules), config.letter]
  const sample = JSON.parse(readFileSync(new URL('../../examples/sample.json', base), 'utf8'))
  assert.deepEqual(sample.chapters.map(ch => ch.type), ids.slice(0, -1))
  assert.ok(ids.includes('portrait'))
  assert.ok(!ids.some(id => ['topics', 'moments', 'trait', 'wish', 'unfinished'].includes(id)))
  assert.deepEqual(ids.slice(-2), ['pushback', 'letter'])
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) {
    assert.ok(readFileSync(new URL('prompts/' + id + '.md', base), 'utf8').trim())
  }
})
