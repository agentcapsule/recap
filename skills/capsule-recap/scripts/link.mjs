import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { isMain } from './is-main.mjs'
import { FRAGMENT_PREFIX, MAX_FRAGMENT } from './report-rules.mjs'
import { checkSize, validateReport } from './validate-report.mjs'

export const DEFAULT_TTL_SECONDS = 900
const MIN_TTL_SECONDS = 1
const MAX_TTL_SECONDS = 3600
const WORKER_READY_TIMEOUT_MS = 5000
const SELF_PATH = fileURLToPath(import.meta.url)

function parseReport(json) {
  checkSize(json)
  let report
  try {
    report = JSON.parse(json)
  } catch {
    throw Error('无法解析报告 JSON')
  }
  return validateReport(report)
}

function encodeLink(report) {
  const json = JSON.stringify(report)
  checkSize(json)
  const payload = gzipSync(json, { level: 9 }).toString('base64url')
  const fragment = FRAGMENT_PREFIX + payload
  if (fragment.length > MAX_FRAGMENT) throw Error('链接超过网页长度限制')
  return 'https://recap.agent-capsule.ai/' + fragment
}

export function reportLink(json) {
  return encodeLink(parseReport(json))
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function fileUrl(absPath) {
  return pathToFileURL(resolve(absPath)).href.replaceAll('(', '%28').replaceAll(')', '%29')
}

export function buildOpenHtml(report, link) {
  const year = escapeHtml(report.year)
  const safeHref = escapeHtml(link)
  const jsLink = JSON.stringify(link).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>正在打开 ${year} 年度胶囊…</title>
<noscript><meta http-equiv="refresh" content="0;url=${safeHref}"></noscript>
<style>
  :root{--paper:#fafaf6;--ink:#181a20;--muted:#626775;--blue:#244fff}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--paper);color:var(--ink);font:400 15px/1.7 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif}
  main{width:min(380px,100%);padding:28px 24px;border:1px solid rgba(24,26,32,.18);background:#fff}
  h1{margin:0 0 8px;font-size:18px;font-weight:600}
  p{margin:0 0 18px;color:var(--muted);font-size:13.5px}
  .actions{display:flex;gap:10px;flex-wrap:wrap}
  a.btn,button.btn{display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 16px;font:inherit;font-size:14px;text-decoration:none;cursor:pointer;border:1px solid var(--blue)}
  a.btn{background:var(--blue);color:#fff}
  button.btn{background:transparent;color:var(--blue)}
  .note{margin:16px 0 0;font-size:12px;color:var(--muted)}
</style>
</head>
<body>
<main>
  <h1>正在打开你的 ${year} 年度胶囊…</h1>
  <p>如果没有自动跳转，请点击下方按钮打开，或复制完整网址粘贴到手机浏览器。</p>
  <div class="actions">
    <a class="btn" id="open-link" href="${safeHref}" rel="noreferrer">立即打开胶囊</a>
    <button class="btn" id="copy-btn" type="button">复制完整网址</button>
  </div>
  <p class="note" id="status">纯本地跳转，报告内容不会上传到任何服务器。</p>
</main>
<script>
  const target = ${jsLink};
  const status = document.getElementById('status');
  document.getElementById('copy-btn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(target);
      status.textContent = '已复制完整网址，可直接粘贴到手机或桌面浏览器。';
    } catch {
      status.textContent = '当前浏览器限制自动复制，请打开同目录下的 link.txt 复制。';
    }
  });
  try {
    location.replace(target);
  } catch {}
</script>
</body>
</html>
`
}

function checkExistingFile(filePath, expectedContent) {
  let stat
  try {
    stat = lstatSync(filePath)
  } catch (error) {
    if (error.code === 'ENOENT') return 'missing'
    throw error
  }
  if (!stat.isFile() || readFileSync(filePath, 'utf8') !== expectedContent) {
    const err = Error(`${filePath} 已存在且属于另一份报告，未覆盖`)
    err.code = 'EEXIST'
    throw err
  }
  return 'same'
}

export function writeDeliveryFiles(file) {
  const reportPath = resolve(file)
  const report = parseReport(readFileSync(reportPath, 'utf8'))
  const link = encodeLink(report)
  const html = buildOpenHtml(report, link)
  const dir = dirname(reportPath)
  const txtPath = join(dir, 'link.txt')
  const htmlPath = join(dir, 'open.html')
  const txtContent = link + '\n'

  const txtState = checkExistingFile(txtPath, txtContent)
  const htmlState = checkExistingFile(htmlPath, html)

  if (txtState === 'missing') writeFileSync(txtPath, txtContent, { mode: 0o600, flag: 'wx' })
  if (htmlState === 'missing') writeFileSync(htmlPath, html, { mode: 0o600, flag: 'wx' })

  return { report, link, html, reportPath, txtPath, htmlPath }
}

function formatTtlLabel(ttlSeconds) {
  if (ttlSeconds >= 60 && ttlSeconds % 60 === 0) return `${ttlSeconds / 60} 分钟内有效`
  if (ttlSeconds >= 60) return `约 ${Math.ceil(ttlSeconds / 60)} 分钟内有效`
  return `${ttlSeconds} 秒内有效`
}

export function formatDeliveryReply({ report, shortUrl, ttlSeconds = DEFAULT_TTL_SECONDS, reportPath, txtPath, htmlPath }) {
  const title = `点击打开我的 ${report.year} 年度胶囊`
  if (shortUrl) {
    return [
      `1. [${title}](${shortUrl})（本机短链，${formatTtlLabel(ttlSeconds)}）`,
      `2. [本地打开页（HTML）](${fileUrl(htmlPath)})`,
      `3. [完整网址（TXT）](${fileUrl(txtPath)})`,
      `4. [可导入报告（JSON）](${fileUrl(reportPath)})`,
    ].join('\n')
  }
  return [
    `1. [本地打开页（HTML）](${fileUrl(htmlPath)})（双击用浏览器打开）`,
    `2. [完整网址（TXT）](${fileUrl(txtPath)})`,
    `3. [可导入报告（JSON）](${fileUrl(reportPath)})`,
  ].join('\n')
}

export function reportFilesReply(file) {
  const delivered = writeDeliveryFiles(file)
  return formatDeliveryReply(delivered)
}

export function createRedirectHandler({ token, html }) {
  const expectedPath = '/' + token
  const body = Buffer.from(html, 'utf8')
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  }

  return (req, res) => {
    const method = req.method || ''
    let pathname = ''
    try {
      pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    } catch {
      pathname = ''
    }
    if (pathname !== expectedPath || (method !== 'GET' && method !== 'HEAD')) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(method === 'HEAD' ? '' : 'Not Found')
      return
    }
    if (method === 'HEAD') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end()
      return
    }
    res.writeHead(200, headers)
    res.end(body)
  }
}

function clampTtl(raw) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n < MIN_TTL_SECONDS || n > MAX_TTL_SECONDS) {
    throw Error(`--ttl 须为 ${MIN_TTL_SECONDS}–${MAX_TTL_SECONDS} 之间的秒数`)
  }
  return Math.round(n)
}

function startRedirectWorker(htmlPath, ttlSeconds) {
  const token = randomBytes(6).toString('hex')
  return new Promise((resolvePromise, rejectPromise) => {
    let settled = false
    const child = spawn(
      process.execPath,
      [SELF_PATH, '--worker', htmlPath, token, String(ttlSeconds)],
      {
        detached: true,
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      },
    )

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      try { child.kill('SIGTERM') } catch {}
      rejectPromise(Error('启动本机短链服务超时；可改用 --files 仅生成本地文件'))
    }, WORKER_READY_TIMEOUT_MS)

    const finishError = (message, code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const hint = code === 'EPERM' || code === 'EACCES'
        ? '请在沙盒外重试，或改用 --files 仅生成本地文件'
        : '可改用 --files 仅生成本地文件'
      rejectPromise(Error(`无法启动本机短链服务（${message}）；${hint}`))
    }

    child.once('error', error => finishError(error.message, error.code))
    child.once('exit', (code, signal) => {
      if (!settled) finishError(`worker 退出 (${code ?? signal ?? 'unknown'})`)
    })
    child.once('message', msg => {
      if (settled) return
      if (msg && typeof msg === 'object' && typeof msg.port === 'number') {
        settled = true
        clearTimeout(timer)
        child.disconnect()
        child.unref()
        resolvePromise({
          url: `http://127.0.0.1:${msg.port}/${token}`,
          port: msg.port,
          token,
          pid: child.pid,
          ttlSeconds,
        })
      } else {
        finishError(msg?.error || '未知错误', msg?.code)
      }
    })
  })
}

export async function startReportDelivery(file, { ttlSeconds = DEFAULT_TTL_SECONDS } = {}) {
  const ttl = clampTtl(ttlSeconds)
  const delivered = writeDeliveryFiles(file)
  const server = await startRedirectWorker(delivered.htmlPath, ttl)
  const reply = formatDeliveryReply({ ...delivered, shortUrl: server.url, ttlSeconds: ttl })
  return { ...delivered, ...server, reply }
}

export async function reportReply(file, options = {}) {
  const { reply } = await startReportDelivery(file, options)
  return reply
}

function runWorker(htmlPath, token, rawTtl) {
  if (!htmlPath || !/^[a-f0-9]{8,64}$/.test(token || '')) {
    if (typeof process.send === 'function') process.send({ error: '无效的短链参数' })
    process.exit(1)
  }
  const ttlSeconds = clampTtl(rawTtl)
  let html
  try {
    html = readFileSync(resolve(htmlPath), 'utf8')
  } catch (error) {
    if (typeof process.send === 'function') process.send({ error: error.message, code: error.code })
    process.exit(1)
  }

  const server = createServer(createRedirectHandler({ token, html }))
  const shutdown = () => {
    server.closeAllConnections?.()
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 1000).unref()
  }

  server.on('error', error => {
    if (typeof process.send === 'function') process.send({ error: error.message, code: error.code })
    process.exit(1)
  })
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)

  server.listen(0, '127.0.0.1', () => {
    const addr = server.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0
    if (typeof process.send === 'function') process.send({ port })
    setTimeout(shutdown, ttlSeconds * 1000)
  })
}

function parseCliArgs(argv) {
  if (argv[0] === '--worker') {
    return { mode: 'worker', htmlPath: argv[1], token: argv[2], ttl: argv[3] }
  }
  const file = argv[0]
  if (!file || file.startsWith('--')) throw Error('用法：node link.mjs <report.json> [--reply [--ttl <秒>] | --files | --save]')
  let mode = 'raw'
  let ttl = DEFAULT_TTL_SECONDS
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--reply' || arg === '--files' || arg === '--save') {
      if (mode !== 'raw') throw Error('用法：node link.mjs <report.json> [--reply [--ttl <秒>] | --files | --save]')
      mode = arg.slice(2)
    } else if (arg === '--ttl') {
      ttl = clampTtl(argv[++i])
    } else {
      throw Error('用法：node link.mjs <report.json> [--reply [--ttl <秒>] | --files | --save]')
    }
  }
  if (mode !== 'reply' && argv.includes('--ttl')) {
    throw Error('--ttl 仅可与 --reply 搭配使用')
  }
  return { mode, file, ttl }
}

if (isMain(import.meta)) {
  try {
    const parsed = parseCliArgs(process.argv.slice(2))
    if (parsed.mode === 'worker') {
      runWorker(parsed.htmlPath, parsed.token, parsed.ttl)
    } else if (parsed.mode === 'reply') {
      const { reply } = await startReportDelivery(parsed.file, { ttlSeconds: parsed.ttl })
      console.log(reply)
    } else if (parsed.mode === 'files') {
      console.log(reportFilesReply(parsed.file))
    } else if (parsed.mode === 'save') {
      const { link } = writeDeliveryFiles(parsed.file)
      console.log(link)
    } else {
      console.log(reportLink(readFileSync(parsed.file, 'utf8')))
    }
  } catch (error) {
    console.error(
      error.code === 'EEXIST'
        ? 'link.txt 或 open.html 已存在且属于另一份报告，未覆盖。请先另存旧文件，或换新目录。'
        : error.message,
    )
    process.exitCode = 1
  }
}
