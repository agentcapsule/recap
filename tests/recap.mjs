import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { gunzipSync } from 'node:zlib'
import { history, query } from '../skills/capsule-recap/scripts/history.mjs'
import { assemble } from '../skills/capsule-recap/scripts/assemble.mjs'
import {
  buildOpenHtml,
  createRedirectHandler,
  fileUrl,
  reportFilesReply,
  reportLink,
  startReportDelivery,
} from '../skills/capsule-recap/scripts/link.mjs'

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

test('local year, calendar runs, midnight, exclusive 05:00 boundary, tools and bandTurns', t => {
  const root = snapshot(t, [
    {
      source: 'macbook',
      harness: 'claude-code',
      rows: [
        user('2025-12-31T15:59:59Z'),
        user('2025-12-31T16:00:00Z'),
        user(Date.parse('2025-12-31T20:59:59Z')),
        user(Date.parse('2026-01-01T21:00:00Z') / 1000),
      ],
    },
    {
      source: 'studio',
      harness: 'codex',
      rows: [
        user('2026-01-05T01:01:00+08:00'),
        user('2026-12-31T16:00:00Z'),
      ],
    },
  ])
  const { facts } = history(root)
  assert.equal(facts.turns, 4)
  assert.deepEqual(facts.firstTurn, { date: '2026-01-01', at: '2026-01-01 00:00:00', ref: 's1:2' })
  assert.deepEqual(facts.tools, ['Claude Code', 'Codex'])
  assert.equal(facts.deviceCount, 2)
  assert.deepEqual(facts.months[0], { month: 1, days: 3, turns: 4 })
  assert.equal(facts.months.length, 12)
  assert.equal(facts.hours.length, 24)
  assert.deepEqual(facts.peakHours, [0, 1, 4, 5])
  assert.deepEqual(facts.bandTurns, { lateNight: 3, morning: 1, afternoon: 0, evening: 0 })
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
    { rows: [later, { ...row, role: 'assistant' }, user(null), user('not-a-date'), user(row.time, '<heartbeat>')] },
    { rows: [user(row.time, 'internal')], subagent: true },
  ])
  const { facts, turns } = history(root)
  assert.equal(facts.sessions, 2)
  assert.equal(facts.turns, 3)
  assert.equal(facts.coverage.duplicates, 1)
  assert.equal(facts.coverage.undated, 1)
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
  assert.equal(facts.firstTurn, null)
  assert.equal(facts.deviceCount, 0)
  assert.deepEqual(facts.peakHours, [])
  assert.equal(facts.streak, null)
  assert.equal(facts.busiestDay, null)
})

test('prepare maps indexed hits to enriched sessions.jsonl without copying messages and preserves retained sessions', t => {
  const row = user('2025-12-31T16:00:00Z', '私有聊天')
  const retainedRow = user('2026-02-10T02:00:00Z', '保留的历史记录')
  const root = snapshot(t, [
    { rows: [row], archived: true },
    { rows: [row] },
    { source: 'ssh:studio', harness: 'claude', rows: [retainedRow], retained: true },
    {
      source: 'local',
      harness: 'codex',
      rows: [
        { ...row, role: 'assistant' },
        { ...row, sidechain: true, text: '旁支消息' },
        user('2025-12-31T15:59:59Z'),
        row,
        user('2026-01-03T12:00:00Z'),
      ],
    },
  ])
  const dir = tempDir(t)
  const script = new URL('../skills/capsule-recap/scripts/history.mjs', import.meta.url)
  const args = [realpathSync(script), root, '--prepare', dir, '--year', '2026', '--zone', 'Asia/Shanghai']
  const summary = execFileSync(process.execPath, args, { encoding: 'utf8', cwd: dir })
  const stats = readFileSync(join(dir, 'facts.json'), 'utf8')
  const map = readFileSync(join(dir, 'sessions.jsonl'), 'utf8')
  assert.equal(JSON.parse(summary).root, realpathSync(root))
  assert.deepEqual(JSON.parse(summary).tools, ['Claude Code', 'Codex'])
  assert.equal(JSON.parse(stats).turns, 3)
  assert.equal(JSON.parse(stats).deviceCount, 2)
  assert.doesNotMatch(summary + stats + map, /私有聊天|旁支消息|再听一次|保留的历史记录/)
  const sessionRows = map.trim().split('\n').map(l => JSON.parse(l))
  assert.deepEqual(sessionRows, [
    {
      session: 's4',
      path: '3.jsonl',
      source: 'local',
      harness: 'codex',
      turns: 2,
      firstDate: '2026-01-01',
      lastDate: '2026-01-03',
      days: { '2026-01-01': [4], '2026-01-03': [5] },
    },
    {
      session: 's3',
      path: '2.jsonl',
      source: 'ssh:studio',
      harness: 'claude',
      turns: 1,
      firstDate: '2026-02-10',
      lastDate: '2026-02-10',
      days: { '2026-02-10': [1] },
    },
  ])
  const refs = history(root).turns.map(turn => turn.ref)
  assert.deepEqual(refs, ['s4:4', 's4:5', 's3:1'])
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
  assert.throws(() => run('assemble.mjs', dir, source), /时区或来源范围已变化/)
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
    year: 2026,
    first: '2026-06-03',
    last: '2026-08-05',
    firstTurn: { date: '2026-06-03', at: '2026-06-03 22:00:00', ref: 's1:1' },
    activeDays: 2,
    sessions: 1,
    turns: 3,
    tools: ['Claude Code', 'Codex'],
    deviceCount: 1,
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
  turns: [],
}

const meta = {
  year: 2026,
  zone: 'Asia/Shanghai',
  recipient: '小满',
  seal: {
    sampleNote: '明年再回头听一遍录音。',
    posterQuote: '先别总结，让我再听一次。',
  },
}

const drafts = {
  opening: {
    quote: '先别总结，让我再听一次',
    highlight: '再听一次',
    echo: '这一年你总是先把声音听真切，再决定往哪儿走。',
    fragments: ['06.03', '01:15', '回听', '录音'],
  },
  rhythm: {
    note: '六月和八月各聊了一天，节奏留白很大。',
  },
  clock: {
    nightStory: '你又把录音重放了一遍。',
    bands: {
      peak: '晚上十点后，你最常来把当天零碎的想法摊开。',
    },
  },
  tracks: {
    early: '最初只是零散整理几段录音素材',
    middle: '后来开始反复试不同编排和留白',
    later: '慢慢摸出属于自己的节奏感',
    accent: '自己的节奏感',
    note: '主线其实没变，只是你越来越笃定。',
  },
  phrases: {
    items: [
      { text: '先别总结，让我再听一次', highlight: '再听一次' },
      { text: '先保留，不要急着删掉', highlight: '先保留' },
    ],
    note: '你习惯先留出观察空间，再亲手做决定。',
    emphasis: '先留出观察空间',
  },
  project: {
    name: '声音小书《附近》',
    span: '06–08 月',
    stamp: '定稿',
    items: [
      { text: '二十几段鸟声雨声' },
      { text: '街景封面照片', cut: true },
      { text: '米白纸面与留白' },
    ],
    stages: [
      { label: '起稿', period: '06 月', text: '零散素材先摊在桌面，排出了第一版目录。', highlight: '排出了第一版目录' },
      { label: '定稿', period: '08 月', text: '拿掉多余装饰之后，最后只留下真正想保留的部分。', highlight: '真正想保留的部分' },
    ],
    summary: '删到最后，封面只留两个字。',
  },
  shift: {
    before: { period: '年初', quote: '帮我看看这样排是不是太单调了？', echo: '当时还在等外部确认' },
    after: { period: '后来', quote: '我觉得留白多一点刚好，就按这版来。', highlight: '按这版来', echo: '开始相信自己的判断' },
    headline: '你越来越愿意按自己的尺子下判断',
    reflection: '变化不大声，但它已经藏在每一次落笔里。',
  },
  portrait: {
    titleLines: ['给日常留声的', '慢热收藏家'],
    subtitle: '习惯先听清细节，再亲手决定留与删',
    tags: [
      { label: '敏锐', evidence: '反复推敲音频开头的留白长度。' },
      { label: '笃定', evidence: '清楚知道什么不属于这份作品。' },
    ],
  },
  letter: {
    paragraphs: [
      '还记得六月那段录音吗？你一直没有急着替它下结论。',
      '后来在八月那个凌晨，你又回头把它听了一遍。',
      '这一年里，你悄悄学会了把节奏握在自己手里。',
    ],
    emphasis: ['把节奏握在自己手里'],
    ps: '明年如果又录到喜欢的雨声，记得继续收起来。',
  },
}

const order = modules => ({ version: 3, modules })

function unpackLink(link) {
  assert.match(link, /^https:\/\/recap\.agent-capsule\.ai\/#v3:[\w-]+$/)
  return JSON.parse(gunzipSync(Buffer.from(new URL(link).hash.slice(4), 'base64url')).toString('utf8'))
}

test('v3 assembly auto-injects deterministic stats without refs and merges meta.seal', () => {
  const allModules = ['opening', 'rhythm', 'clock', 'tracks', 'phrases', 'project', 'shift', 'portrait', 'letter']
  const report = assemble(meta, order(allModules), id => drafts[id], evidence)

  assert.equal(report.version, 3)
  assert.equal(report.year, 2026)
  assert.equal(report.recipient, '小满')
  assert.deepEqual(report.observed, { first: '2026-06-03', last: '2026-08-05' })
  assert.deepEqual(report.sources, { tools: ['Claude Code', 'Codex'], deviceCount: 1 })
  assert.equal(report.opening.firstDate, '2026-06-03')
  assert.equal(report.rhythm.activeDays, 2)
  assert.equal(report.rhythm.sessions, 1)
  assert.equal(report.rhythm.turns, 3)
  assert.deepEqual(report.rhythm.monthDays, [null, null, null, null, null, 1, 0, 1, null, null, null, null])
  assert.deepEqual(report.clock.hours, hours)
  assert.deepEqual(report.clock.night, {
    days: 1,
    latest: { date: '2026-08-05', time: '01:15', story: '你又把录音重放了一遍。' },
  })
  assert.deepEqual(report.clock.busiestDay, {
    date: '2026-06-03',
    turns: 2,
  })
  assert.equal(report.letter.date, undefined)
  assert.deepEqual(report.seal, meta.seal)
  assert.doesNotMatch(JSON.stringify(report), /refs|zone|skip|nightStory|mbti/)

  // opening.firstDate accepts an observed in-range date when skipping initial noise/greetings
  const shiftedOpening = assemble(
    meta,
    order(['opening', 'letter']),
    id => (id === 'opening' ? { ...drafts.opening, firstDate: '2026-07-01' } : drafts.letter),
    evidence,
  )
  assert.equal(shiftedOpening.opening.firstDate, '2026-07-01')
})

test('assembly supports skipping optional modules and blocks skipping letter', () => {
  const partial = assemble(
    meta,
    order(['opening', 'rhythm', 'portrait', 'letter']),
    id => (id === 'letter' ? drafts.letter : { skip: '素材不足' }),
    evidence,
  )
  assert.equal(partial.opening, undefined)
  assert.equal(partial.rhythm, undefined)
  assert.equal(partial.portrait, undefined)
  assert.ok(partial.letter)

  assert.throws(
    () => assemble(meta, order(['letter']), () => ({ skip: '不想写' }), evidence),
    /letter 不可跳过/,
  )
})

test('assembly rejects legacy refs/data/body wrappers and conflicting forged stats', () => {
  assert.throws(
    () => assemble(meta, order(['phrases', 'letter']), id => (
      id === 'phrases' ? { refs: ['s1:1'], body: drafts.phrases } : drafts.letter
    ), evidence),
    /不要使用旧版 refs/,
  )
  assert.throws(
    () => assemble(meta, order(['opening', 'letter']), id => (
      id === 'opening' ? { ...drafts.opening, firstDate: '2026-01-01' } : drafts.letter
    ), evidence),
    /opening\.firstDate/,
  )
  assert.throws(
    () => assemble(meta, order(['rhythm', 'letter']), id => (
      id === 'rhythm' ? { activeDays: 99, note: '伪造数字' } : drafts.letter
    ), evidence),
    /rhythm\.activeDays/,
  )
  assert.throws(
    () => assemble(meta, order(['clock', 'letter']), id => (
      id === 'clock' ? { night: { days: 5, latest: null } } : drafts.letter
    ), evidence),
    /clock\.night\.days/,
  )
  assert.throws(
    () => assemble(meta, order(['clock', 'letter']), id => (
      id === 'clock' ? { busiestDay: { date: '2026-06-03', turns: 999 } } : drafts.letter
    ), evidence),
    /clock\.busiestDay/,
  )
  assert.throws(
    () => assemble(meta, order(['portrait', 'letter']), id => (
      id === 'portrait'
        ? { ...drafts.portrait, tags: [{ label: '敏锐', evidence: '一' }, { label: ' 敏锐 ', evidence: '二' }] }
        : drafts.letter
    ), evidence),
    /重复/,
  )
  assert.throws(
    () => assemble(meta, order(['phrases', 'letter']), id => (
      id === 'phrases' ? { ...drafts.phrases, emphasis: '不在正文里' } : drafts.letter
    ), evidence),
    /phrases\.emphasis/,
  )
  assert.throws(
    () => assemble(meta, order(['letter']), () => ({ ...drafts.letter, date: '2026-08-05' }), evidence),
    /不允许额外字段/,
  )
})

test('skill links encode #v3: complete reports and reject legacy v2 or oversized payloads', () => {
  const sample = JSON.parse(readFileSync(new URL('../examples/sample.json', import.meta.url), 'utf8'))
  sample.letter.paragraphs.push('换行\n# % ? + /')
  const json = JSON.stringify(sample)
  assert.deepEqual(unpackLink(reportLink(json)), sample)
  assert.throws(() => reportLink(json.slice(0, -1)), /JSON/)
  assert.throws(() => reportLink(JSON.stringify({ version: 2, year: 2026, chapters: [], letter: { date: '2026-12-31', paragraphs: ['hi'] } })), /Capsule v3/)
  assert.throws(() => reportLink(JSON.stringify({ ...sample, refs: ['s1:1'] })), /Capsule v3/)
  assert.throws(() => reportLink(json + '大'.repeat(90000)), /256 KiB/)
})

test('chat delivery writes open.html + link.txt and serves a local loopback short link without echoing long URLs', async t => {
  const dir = tempDir(t)
  const file = join(dir, '年度报告 (2026).json')
  const txt = join(dir, 'link.txt')
  const htmlFile = join(dir, 'open.html')
  const report = JSON.parse(readFileSync(new URL('../examples/sample.json', import.meta.url), 'utf8'))
  writeFileSync(file, JSON.stringify(report))

  const filesReply = reportFilesReply(file)
  const link = readFileSync(txt, 'utf8').trim()
  const html = readFileSync(htmlFile, 'utf8')
  assert.deepEqual(unpackLink(link), report)
  assert.equal(html, buildOpenHtml(report, link))
  assert.ok(html.includes('location.replace(target)'))
  assert.ok(html.includes('name="referrer" content="no-referrer"'))
  assert.ok(html.includes(link))
  assert.equal(filesReply.includes('#v3:'), false)
  assert.deepEqual(filesReply.split('\n'), [
    `1. [本地打开页（HTML）](${fileUrl(htmlFile)})（双击用浏览器打开）`,
    `2. [完整网址（TXT）](${fileUrl(txt)})`,
    `3. [可导入报告（JSON）](${fileUrl(file)})`,
  ])
  assert.ok(fileUrl(file).startsWith('file:///'))
  assert.ok(fileUrl(file).includes('%282026%29'))
  assert.equal(reportFilesReply(file), filesReply)

  // Verify redirect handler behavior directly (works even in strict sandboxes)
  const handler = createRedirectHandler({ token: 'abcdef123456', html })
  const invoke = (method, url) => {
    let status = 0
    let headers = {}
    let body = ''
    handler(
      { method, url },
      {
        writeHead(s, h) { status = s; headers = h },
        end(chunk = '') { body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk) },
      },
    )
    return { status, headers, body }
  }
  const okGet = invoke('GET', '/abcdef123456')
  assert.equal(okGet.status, 200)
  assert.equal(okGet.headers['Cache-Control'], 'no-store')
  assert.equal(okGet.headers['Referrer-Policy'], 'no-referrer')
  assert.equal(okGet.headers['X-Content-Type-Options'], 'nosniff')
  assert.equal(okGet.body, html)

  const okHead = invoke('HEAD', '/abcdef123456')
  assert.equal(okHead.status, 200)
  assert.equal(okHead.body, '')

  assert.equal(invoke('GET', '/').status, 404)
  assert.equal(invoke('GET', '/favicon.ico').status, 404)
  assert.equal(invoke('GET', '/wrongtoken00').status, 404)
  assert.equal(invoke('POST', '/abcdef123456').status, 404)

  // Verify real detached loopback worker startup & Markdown short-link reply
  const delivery = await startReportDelivery(file, { ttlSeconds: 5 })
  t.after(() => { try { process.kill(delivery.pid, 'SIGTERM') } catch {} })
  assert.match(delivery.url, /^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]{12}$/)
  assert.equal(delivery.reply.includes('#v3:'), false)
  assert.deepEqual(delivery.reply.split('\n'), [
    `1. [点击打开我的 ${report.year} 年度胶囊](${delivery.url})（本机短链，5 秒内有效）`,
    `2. [本地打开页（HTML）](${fileUrl(htmlFile)})`,
    `3. [完整网址（TXT）](${fileUrl(txt)})`,
    `4. [可导入报告（JSON）](${fileUrl(file)})`,
  ])

  // Protect against silently overwriting link.txt / open.html belonging to another report
  writeFileSync(file, JSON.stringify({ ...report, recipient: '另一位读者' }))
  assert.throws(() => reportFilesReply(file), { code: 'EEXIST' })
  await assert.rejects(() => startReportDelivery(file, { ttlSeconds: 2 }), { code: 'EEXIST' })
  assert.equal(readFileSync(txt, 'utf8').trim(), link)
  assert.equal(readFileSync(htmlFile, 'utf8'), html)
})

for (const mode of ['copy', 'symlink']) {
  test(`standalone skill runs all CLIs outside the repository (${mode})`, t => {
    const root = tempDir(t)
    const copy = join(root, 'installed skills', 'capsule-recap')
    cpSync(new URL('../skills/capsule-recap/', import.meta.url), copy, { recursive: true })
    const skill = mode === 'copy' ? copy : join(root, 'capsule-recap')
    if (mode === 'symlink') symlinkSync(copy, skill, process.platform === 'win32' ? 'junction' : 'dir')

    const cwd = tempDir(t)
    const source = snapshot(t, [
      { source: 'mac', harness: 'codex', rows: [user('2026-06-03T14:00:00Z', '先别总结，让我再听一次')] },
    ])
    const run = (script, ...args) => execFileSync(process.execPath, [
      join(skill, 'scripts', script), ...args,
    ], { cwd, encoding: 'utf8' })
    const summary = run('history.mjs', source, '--prepare', cwd)
    assert.equal(JSON.parse(summary).sessions, 1)
    assert.equal(JSON.parse(readFileSync(join(cwd, 'facts.json'), 'utf8')).turns, 1)
    assert.equal(JSON.parse(readFileSync(join(cwd, 'sessions.jsonl'), 'utf8')).session, 's1')
    const setupMd = readFileSync(join(skill, 'references', 'setup.md'), 'utf8')
    assert.ok(setupMd.includes('agent-capsule@next') && setupMd.includes('recall/README.md'))
    assert.equal(existsSync(join(skill, 'references', 'collection.md')), false)

    const config = JSON.parse(readFileSync(join(skill, 'order.json'), 'utf8'))
    const write = (id, value) => writeFileSync(join(cwd, id + '.json'), JSON.stringify(value))
    write('meta', meta)
    for (const id of config.modules) {
      if (id === 'letter') write(id, drafts.letter)
      else if (id === 'rhythm') write(id, drafts.rhythm)
      else if (id === 'phrases') write(id, drafts.phrases)
      else write(id, { skip: '素材不足' })
    }
    run('assemble.mjs', cwd, source)
    const report = JSON.parse(readFileSync(join(cwd, 'report.json'), 'utf8'))
    assert.equal(report.version, 3)
    assert.equal(report.rhythm.activeDays, 1)
    assert.deepEqual(report.phrases, drafts.phrases)
    assert.deepEqual(report.observed, { first: '2026-06-03', last: '2026-06-03' })
    assert.deepEqual(report.sources, { tools: ['Codex'], deviceCount: 1 })
    assert.deepEqual(report.seal, meta.seal)

    const link = run('link.mjs', 'report.json').trim()
    assert.deepEqual(unpackLink(link), report)
    assert.equal(run('link.mjs', 'report.json', '--save').trim(), link)
    const filesOut = run('link.mjs', 'report.json', '--files').trim()
    assert.ok(filesOut.includes('open.html') && filesOut.includes('file:///') && !filesOut.includes('#v3:'))
    const replyOut = run('link.mjs', 'report.json', '--reply', '--ttl', '2').trim()
    assert.match(
      replyOut.split('\n')[0],
      new RegExp(`^1\\. \\[点击打开我的 ${report.year} 年度胶囊\\]\\(http://127\\.0\\.0\\.1:\\d+/[a-f0-9]{12}\\)（本机短链，2 秒内有效）$`),
    )
    assert.equal(replyOut.includes('#v3:'), false)
    assert.equal(readFileSync(join(cwd, 'link.txt'), 'utf8').trim(), link)
    assert.ok(readFileSync(join(cwd, 'open.html'), 'utf8').includes(link))
  })
}

test('order.json defines all 9 Capsule v3 modules with matching prompts and no legacy pushback/topics', () => {
  const base = new URL('../skills/capsule-recap/', import.meta.url)
  const config = JSON.parse(readFileSync(new URL('order.json', base), 'utf8'))
  const sample = JSON.parse(readFileSync(new URL('../../examples/sample.json', base), 'utf8'))
  assert.deepEqual(config.modules, [
    'opening', 'rhythm', 'clock', 'tracks', 'phrases', 'project', 'shift', 'portrait', 'letter',
  ])
  assert.equal(new Set(config.modules).size, config.modules.length)
  for (const id of config.modules) {
    assert.ok(sample[id], `examples/sample.json should populate ${id}`)
    assert.ok(readFileSync(new URL('prompts/' + id + '.md', base), 'utf8').trim())
  }
})

function buildSqliteHistory(t, entries, { run = '2026-12-20T00:00:00.000Z', webDates = [], previewLines = [] } = {}) {
  const root = tempDir(t)
  const db = new DatabaseSync(join(root, 'index.sqlite'))
  db.exec(`
    CREATE TABLE state (version INTEGER PRIMARY KEY, run TEXT, fts INTEGER);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT, harness TEXT, project TEXT, agent INTEGER, path TEXT UNIQUE, sha TEXT, seen TEXT, gaps TEXT);
    CREATE TABLE messages (sid TEXT, line INTEGER, role TEXT, at INTEGER, start INTEGER, size INTEGER, proof TEXT, identity TEXT, side INTEGER, UNIQUE(sid, line));
    CREATE TABLE web_dates (sid TEXT, line INTEGER, at INTEGER, hidden INTEGER, activity INTEGER, PRIMARY KEY(sid, line));
    CREATE TABLE web_preview_lines (sid TEXT, line INTEGER, token TEXT, day INTEGER, activity INTEGER, inheritedDay INTEGER, PRIMARY KEY(sid, line));
    CREATE TABLE session_titles (sid TEXT PRIMARY KEY, sha TEXT, title TEXT);
  `)
  db.prepare('INSERT INTO state VALUES (1, ?, 0)').run(run)

  const insSession = db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const insMsg = db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const insTitle = db.prepare('INSERT INTO session_titles VALUES (?, ?, ?)')

  for (const s of entries) {
    const relPath = s.path ?? `sessions/${s.harness}/${s.id.slice(0, 16)}.jsonl`
    const absPath = join(root, relPath)
    mkdirSync(join(absPath, '..'), { recursive: true })
    const lines = s.rows.map(r => JSON.stringify(r) + '\n')
    writeFileSync(absPath, lines.join(''))
    const sha = s.sha ?? s.id
    insSession.run(s.id, s.source, s.harness, s.project ?? null, s.subagent ? 1 : 0, relPath, sha, s.seen ?? run, JSON.stringify(s.gaps ?? []))
    if (s.title) insTitle.run(s.id, sha, s.title)

    let offset = 0
    for (const [i, row] of s.rows.entries()) {
      const size = Buffer.byteLength(lines[i])
      const at = row.time == null ? null : typeof row.time === 'number' ? row.time : Date.parse(row.time)
      const identity = row.identity ?? `${s.id}:${i + 1}`
      insMsg.run(s.id, i + 1, row.role, Number.isFinite(at) ? at : null, offset, size, `p${i}`, identity, row.sidechain ? 1 : 0)
      offset += size
    }
  }

  const insWebDate = db.prepare('INSERT INTO web_dates VALUES (?, ?, ?, ?, ?)')
  for (const d of webDates) insWebDate.run(d.sid, d.line, d.at ?? null, d.hidden ?? 0, d.activity ?? 0)

  const insPreview = db.prepare('INSERT INTO web_preview_lines VALUES (?, ?, ?, ?, ?, ?)')
  for (const p of previewLines) insPreview.run(p.sid, p.line, p.token ?? 'tok', p.day ?? 0, p.activity ?? 0, p.inheritedDay ?? null)

  db.close()
  return root
}

test('history.mjs reads cap@next index.sqlite across local, office, SSH and web imports with dedup and day-only isolation', t => {
  const sidCodexA = 'aaaaaaaaaaaaaaaa111111111111111111111111111111111111111111111111'
  const sidCodexB = 'bbbbbbbbbbbbbbbb222222222222222222222222222222222222222222222222'
  const sidOffice = 'cccccccccccccccc333333333333333333333333333333333333333333333333'
  const sidSsh = 'dddddddddddddddd444444444444444444444444444444444444444444444444'
  const sidWebPreview = 'eeeeeeeeeeeeeeee555555555555555555555555555555555555555555555555'
  const sidWebZip = 'ffffffffffffffff666666666666666666666666666666666666666666666666'
  const sidSubagent = '9999999999999999777777777777777777777777777777777777777777777777'

  const matchedMs = Date.parse('2026-07-04T15:30:00Z') // 2026-07-04 23:30:00 Asia/Shanghai
  const root = buildSqliteHistory(
    t,
    [
      {
        id: sidCodexA,
        source: 'local',
        harness: 'codex',
        title: '重构年度胶囊',
        rows: [
          { role: 'user', time: '2026-01-10T17:15:00Z', text: '凌晨一条提问', identity: 'shared-codex-turn' },
          { role: 'assistant', time: '2026-01-10T17:16:00Z', text: '助手回复' },
          { role: 'user', time: '2026-01-10T17:20:00Z', text: '旁支忽略', sidechain: true },
        ],
      },
      {
        // Inherited Codex fork with same identity -> must be deduplicated
        id: sidCodexB,
        source: 'local',
        harness: 'codex',
        rows: [
          { role: 'user', time: '2026-01-10T17:15:00Z', text: '凌晨一条提问', identity: 'shared-codex-turn' },
        ],
      },
      {
        id: sidOffice,
        source: 'local',
        harness: 'qwenwork',
        rows: [{ role: 'user', time: '2026-03-08T02:00:00Z', text: '整理周报' }],
      },
      {
        id: sidSsh,
        source: 'ssh:devbox',
        harness: 'claude',
        rows: [{ role: 'user', time: '2026-04-02T12:00:00Z', text: '远程排查' }],
      },
      {
        // ChatGPT browser preview: line 1 matched via web_dates, line 2 day-only, line 3 undated
        id: sidWebPreview,
        source: 'import:browser',
        harness: 'chatgpt',
        gaps: ['visible-only'],
        title: '网页端对话',
        rows: [
          { role: 'user', time: null, text: '网页匹配到时间戳的一句' },
          { role: 'user', time: '2026-05-12', text: '仅有日期的网页消息' },
          { role: 'user', time: null, text: '完全没有日期的侧边栏预览' },
        ],
      },
      {
        // Official ZIP duplicate of line 1 -> hidden by web_dates
        id: sidWebZip,
        source: 'import:chatgpt',
        harness: 'chatgpt',
        rows: [
          { role: 'user', time: '2026-07-04T15:30:00Z', text: '网页匹配到时间戳的一句' },
        ],
      },
      {
        id: sidSubagent,
        source: 'local',
        harness: 'codex',
        subagent: true,
        rows: [{ role: 'user', time: '2026-02-01T08:00:00Z', text: '子代理内部消息' }],
      },
    ],
    {
      webDates: [
        { sid: sidWebPreview, line: 1, at: matchedMs, hidden: 0, activity: 0 },
        { sid: sidWebZip, line: 1, at: matchedMs, hidden: 1, activity: 0 },
      ],
      previewLines: [
        { sid: sidWebPreview, line: 2, day: 1, activity: 0 },
      ],
    },
  )

  const { facts, turns } = history(root, 2026, 'Asia/Shanghai')
  assert.equal(facts.coverage.mode, 'sqlite')
  assert.equal(facts.turns, 5)
  assert.equal(facts.timedTurns, 4)
  assert.equal(facts.coverage.dayOnly, 1)
  assert.equal(facts.coverage.undated, 1)
  assert.equal(facts.coverage.gaps, 1)
  assert.equal(facts.activeDays, 5)
  assert.equal(facts.months[4].days, 1) // May day-only counts toward activeDays & monthDays
  assert.equal(facts.hours.reduce((a, b) => a + b, 0), 4) // day-only does NOT pollute hours[]
  assert.equal(facts.hours[8], 0) // 2026-05-12T00:00:00Z must NOT leak into 08:00 Asia/Shanghai
  assert.equal(facts.nightDays, 1)
  assert.deepEqual(facts.latestNight, { at: '2026-01-11 01:15:00', ref: `${sidCodexA.slice(0, 16)}:1` })
  assert.deepEqual(facts.tools, ['ChatGPT', 'Claude Code', 'Codex', '千问办公'])
  assert.equal(facts.deviceCount, 2) // local + ssh:devbox (import:* not counted as extra devices)
  assert.ok(turns.some(row => row.day === '2026-05-12' && row.at === '2026-05-12' && !row.hasTime))

  // Scoped harness query works cleanly
  const webOnly = history(root, 2026, 'Asia/Shanghai', undefined, { harness: 'chatgpt' })
  assert.equal(webOnly.facts.turns, 2)
  assert.deepEqual(webOnly.facts.tools, ['ChatGPT'])

  // End-to-end --prepare + assemble.mjs works without manifest.json and detects SQLite index drift
  const dir = tempDir(t)
  const scripts = new URL('../skills/capsule-recap/scripts/', import.meta.url)
  const run = (name, ...args) => execFileSync(process.execPath, [
    realpathSync(new URL(name, scripts)), ...args,
  ], { cwd: dir, encoding: 'utf8', stdio: 'pipe' })
  run('history.mjs', root, '--prepare', dir)
  const sessions = readFileSync(join(dir, 'sessions.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l))
  const codexMeta = sessions.find(s => s.session === sidCodexA.slice(0, 16))
  assert.equal(codexMeta.title, '重构年度胶囊')
  assert.equal(sessions.some(s => s.session === sidWebPreview.slice(0, 16)), true)

  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ year: 2026, zone: 'Asia/Shanghai', recipient: '小满' }))
  for (const id of ['opening', 'clock', 'tracks', 'phrases', 'project', 'shift', 'portrait']) {
    writeFileSync(join(dir, id + '.json'), JSON.stringify({ skip: '略' }))
  }
  writeFileSync(join(dir, 'rhythm.json'), JSON.stringify({ note: '全年跨越本地、办公与网页端。' }))
  writeFileSync(join(dir, 'letter.json'), JSON.stringify(drafts.letter))
  run('assemble.mjs', dir, root)
  const report = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))
  assert.deepEqual(report.sources, { tools: ['ChatGPT', 'Claude Code', 'Codex', '千问办公'], deviceCount: 2 })
  assert.equal(report.rhythm.activeDays, 5)

  // Mutating index.sqlite state.run invalidates prepared evidence
  const db = new DatabaseSync(join(root, 'index.sqlite'))
  db.prepare("UPDATE state SET run = '2026-12-25T00:00:00.000Z' WHERE version = 1").run()
  db.close()
  rmSync(join(dir, 'report.json'))
  assert.throws(() => run('assemble.mjs', dir, root), /采集批次、年份、时区或来源范围已变化/)
})

test('day-only snapshots count activeDays/monthDays cleanly and require skipping clock', t => {
  const root = snapshot(t, [
    {
      source: 'import:browser',
      harness: 'deepseek',
      rows: [
        { role: 'user', time: '2026-06-15', text: '只有日期的网页对话' },
        { role: 'user', time: '2026-06-18', text: '另一天只有日期的对话' },
      ],
    },
  ])
  const ev = history(root, 2026, 'Asia/Shanghai')
  assert.equal(ev.facts.turns, 2)
  assert.equal(ev.facts.timedTurns, 0)
  assert.equal(ev.facts.activeDays, 2)
  assert.equal(ev.facts.coverage.dayOnly, 2)
  assert.deepEqual(ev.facts.hours, Array(24).fill(0))
  assert.deepEqual(ev.facts.tools, ['DeepSeek'])

  assert.throws(
    () => assemble(meta, order(['clock', 'letter']), id => (id === 'clock' ? {} : drafts.letter), ev),
    /缺少具体时刻记录/,
  )
  const report = assemble(
    meta,
    order(['rhythm', 'clock', 'letter']),
    id => (id === 'rhythm' ? { note: '六月聊了两天。' } : id === 'clock' ? { skip: '缺少具体时刻记录' } : drafts.letter),
    ev,
  )
  assert.equal(report.rhythm.activeDays, 2)
  assert.equal(report.clock, undefined)
})
