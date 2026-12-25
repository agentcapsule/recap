import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { history, query } from '../skills/capsule-recap/scripts/history.mjs'
import { assemble } from '../skills/capsule-recap/scripts/assemble.mjs'

function snapshot(t, groups) {
  const root = mkdtempSync(join(tmpdir(), 'recap-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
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

test('unobserved year has no invented extremes', t => {
  const { facts } = history(snapshot(t, [{ rows: [user('2025-03-04T12:00:00Z')] }]))
  assert.equal(facts.activeDays, 0)
  assert.deepEqual(facts.peakHours, [])
  assert.equal(facts.streak, null)
  assert.equal(facts.busiestDay, null)
})

const evidence = { facts: { activeDays: 1 }, turns: [{ ref: 's1:1', text: '再听一次' }] }
const meta = {
  year: 2026, zone: 'Asia/Shanghai', recipient: { name: '你' }, author: { name: 'Agent' },
  cover: { title: '回听' }, posters: [{ text: '留住回声' }],
}
const fragments = {
  grep: { refs: ['s1:1'], body: { type: 'quote', title: '回听', quote: '再听一次' } },
  rhythm: {
    refs: ['facts.activeDays'], data: { private: true },
    body: { type: 'overview', title: '足迹', items: [{ label: '活跃', text: '一天' }] },
  },
  trait: { skip: '证据不足' },
  letter: {
    refs: ['s1:1'],
    body: { date: '2026-12-25', salutation: '你好，', paragraphs: ['还记得吗？'], signature: 'Agent' },
  },
}
const order = modules => ({ sections: [{ modules }], letter: 'letter' })

test('reordering, skipping and dropping pages do not change independent fragments', () => {
  const build = ids => assemble(meta, order(ids), id => fragments[id], evidence)
  const a = build(['grep', 'trait', 'rhythm'])
  const b = build(['rhythm', 'grep'])
  assert.deepEqual(a.chapters, [fragments.grep.body, fragments.rhythm.body])
  assert.deepEqual(b.chapters, a.chapters.toReversed())
  assert.deepEqual(build(['grep']).letter, a.letter)
  assert.doesNotMatch(JSON.stringify(a), /refs|private|s1:1|zone|证据不足/)
  assert.throws(() => build(['grep', 'grep']), /重复/)
})

test('unsupported references and non-verbatim quotations fail assembly', () => {
  const build = source => assemble(meta, order(['grep']), id => fragments[id], source)
  assert.throws(() => build({ ...evidence, turns: [] }), /证据不存在/)
  assert.throws(() => build({ ...evidence, turns: [{ ref: 's1:1', text: '再听听' }] }), /连续原文/)
})

test('each configured page can be loaded without other prompts', () => {
  const base = new URL('../skills/capsule-recap/', import.meta.url)
  const config = JSON.parse(readFileSync(new URL('order.json', base), 'utf8'))
  const ids = [...config.sections.flatMap(s => s.modules), config.letter]
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) {
    assert.ok(readFileSync(new URL('prompts/' + id + '.md', base), 'utf8').trim())
  }
})
