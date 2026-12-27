import { LETTER_PRESET } from '../config/presets'
import { emphasisKind, letterBlocks } from '../config/story'
import { getLetterSalutation, getRecipientName, type Capsule } from '../model'
import { drawTinyCapsuleMark } from './poster'
import { letterPalette } from './signal-field'

const width = 360
const margin = 25
const scale = 3
const sans = '"PingFang SC","Hiragino Sans GB","Noto Sans SC",sans-serif'
const serif = '"Songti SC","Noto Serif SC",serif'
const display = '"Space Grotesk",' + sans
const [accent] = letterPalette
const ink = {
  body: ['400 15px ' + sans, '#ddd8ce'],
  strong: ['500 15px ' + sans, '#fffaf5'],
  quote: ['400 14px ' + sans, '#ccc6bd'],
  phrase: ['600 15px ' + sans, accent],
  number: ['700 21px ' + display, accent],
  line: ['600 20px ' + serif, accent],
  title: ['600 18px ' + sans, '#f5f1ea'],
} as const

type Run = { style: keyof typeof ink; text: string; width: number }
type Row = { runs: Run[]; height: number; gap: number; quote?: boolean; center?: boolean; rule?: boolean }
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null
function* graphemes(text: string) {
  if (segmenter) return yield* segmenter.segment(text)
  let index = 0
  for (const segment of text) {
    yield { segment, index }
    index += segment.length
  }
}

// Break at grapheme boundaries, keeping short Latin words and closing punctuation together.
function wrap(g: CanvasRenderingContext2D, text: string, style: keyof typeof ink, excerpt?: string, inset = 0): Row[] {
  const focus = excerpt && emphasisKind(text, excerpt)
  const start = excerpt ? text.indexOf(excerpt) : -1
  const center = focus === 'line'
  const quote = style === 'quote'
  const limit = width - 2 * margin - (quote ? 16 : 0) - inset
  const height = center ? 34 : quote ? 26 : 29
  const rows: Row[] = []
  let runs: Run[] = []
  let used = 0
  const flush = () => {
    rows.push({ runs, height, gap: 0, center, quote })
    used = 0
    runs = []
  }
  for (const { segment, index } of graphemes(text)) {
    if (segment.includes('\n')) {
      flush()
      continue
    }
    const key = focus && excerpt && index >= start && index < start + excerpt.length ? focus : style
    g.font = ink[key][0]
    const size = g.measureText(segment).width
    const tail = runs.at(-1)
    if (used + size > limit && tail) {
      const word = /[a-zA-Z0-9]/.test(segment) && tail.style === key && /[a-zA-Z0-9]+$/.exec(tail.text)
      const carry = word ? word[0] : /^[，。、！？：；”’）》」】]/.test(segment) || /[“‘（《「【]$/.test(tail.text)
        ? Array.from(graphemes(tail.text)).at(-1)?.segment : undefined
      if (carry && carry !== tail.text) {
        g.font = ink[tail.style][0]
        const part = g.measureText(carry).width
        if (part + size <= limit) {
          tail.text = tail.text.slice(0, -carry.length)
          tail.width -= part
          flush()
          runs.push({ style: tail.style, text: carry, width: part })
          used = part
        } else flush()
      } else flush()
    }
    const last = runs.at(-1)
    if (last?.style === key) {
      last.text += segment
      last.width += size
    } else runs.push({ style: key, text: segment, width: size })
    used += size
  }
  // Let a short final line borrow a few characters, without changing explicit breaks.
  if (!inset && rows.length > 0 && used < 46 && !text.includes('\n')) {
    return wrap(g, text, style, excerpt, 32)
  }
  flush()
  rows[0].gap = center ? 22 : 14
  return rows
}

// Keep each backing store below 13 MP. Only exceptionally long letters need more than one PNG.
export function layoutLetter(g: CanvasRenderingContext2D, capsule: Capsule) {
  const { letter } = capsule
  const pages: Row[][] = [[]]
  let used = 0
  function append(rows: Row[]) {
    const height = rows.reduce((sum, row) => sum + row.gap + row.height, 0)
    if (height <= 3600 && used + height > 3600) {
      pages.push([])
      used = 0
    }
    for (const row of rows) {
      if (used + row.gap + row.height > 3600) {
        pages.push([])
        used = 0
      }
      pages[pages.length - 1].push(row)
      used += row.gap + row.height
    }
  }
  append(wrap(g, getLetterSalutation(capsule), 'strong'))
  for (const block of letterBlocks(letter.paragraphs, letter.emphasis)) {
    if (block.kind === 'rule') append([{ runs: [], gap: 12, height: 18, rule: true }])
    else append(wrap(g, block.text, block.kind, block.kind === 'body' ? block.excerpt : undefined))
  }
  return pages
}

export function renderLetterCanvas(
  canvas: HTMLCanvasElement, capsule: Capsule, pages: Row[][], page: number,
): void {
  const g = canvas.getContext('2d')!
  const title = wrap(g, LETTER_PRESET.header(getRecipientName(capsule)), 'title')
  const top = 52 + title.length * 29
  const rows = pages[page]
  const height = Math.ceil(top + rows.reduce((sum, row) => sum + row.height + row.gap, 0) + 114)
  canvas.width = width * scale
  canvas.height = height * scale
  g.scale(scale, scale)
  // Quiet desk-lamp darkroom paper matching the web letter atmosphere (no wave lines).
  const bg = g.createLinearGradient(0, 0, width * 0.06, height)
  bg.addColorStop(0, '#0f0f12')
  bg.addColorStop(.58, '#0b0b0e')
  bg.addColorStop(1, '#07080a')
  g.fillStyle = bg
  g.fillRect(0, 0, width, height)

  g.save()
  g.translate(width * 0.5, 0)
  g.scale(1, 0.72)
  const topLamp = g.createRadialGradient(0, 0, 8, 0, 0, width * 0.68)
  topLamp.addColorStop(0, 'rgba(246,232,208,0.068)')
  topLamp.addColorStop(.55, accent + '0a')
  topLamp.addColorStop(1, 'rgba(246,232,208,0)')
  g.fillStyle = topLamp
  g.fillRect(-width, 0, width * 2, width)
  g.restore()

  const footGlow = g.createRadialGradient(width * 0.5, height * 0.96, 6, width * 0.5, height * 0.96, width * 0.62)
  footGlow.addColorStop(0, 'rgba(230,210,184,0.036)')
  footGlow.addColorStop(1, 'rgba(230,210,184,0)')
  g.fillStyle = footGlow
  g.fillRect(0, Math.max(0, height - width * 0.8), width, width * 0.8)
  g.textBaseline = 'middle'
  drawTinyCapsuleMark(g, margin + 11, 27, accent)
  g.font = '500 10px ' + display
  g.fillStyle = accent
  g.fillText('CAPSULE   /   ' + capsule.year, margin + 31, 27)
  g.textAlign = 'right'
  g.fillStyle = '#bab5ae'
  g.fillText(capsule.letter.date, width - margin, 27)
  g.textAlign = 'left'

  function drawRow(row: Row, y: number) {
    const mid = y + row.height / 2
    let x = margin
    if (row.rule) {
      g.fillStyle = accent + '70'
      g.fillRect(width / 2 - 20, mid, 40, .7)
    }
    if (row.quote) {
      g.fillStyle = accent + '88'
      g.fillRect(x, y, 1.5, row.height)
      x += 13
    }
    if (row.center) x = (width - row.runs.reduce((w, r) => w + r.width, 0)) / 2
    for (const run of row.runs) {
      const [font, color] = ink[run.style]
      g.font = font
      g.fillStyle = color
      g.fillText(run.text, x, mid, run.width)
      x += run.width
    }
  }
  title.forEach((row, i) => drawRow(row, 41 + i * 29))
  g.fillStyle = accent + '44'
  g.fillRect(margin, top, width - margin * 2, .6)
  let y = top
  for (const row of rows) {
    y += row.gap
    drawRow(row, y)
    y += row.height
  }
  if (page === pages.length - 1) {
    g.textAlign = 'right'
    g.font = '600 16px ' + display
    g.fillStyle = '#f5f1ea'
    g.fillText(LETTER_PRESET.signature, width - margin, y + 44)
    g.fillStyle = '#bab5ae'
    g.font = '400 11px ' + display
    g.fillText(capsule.letter.date, width - margin, y + 65)
  }
  if (pages.length > 1) {
    g.textAlign = 'left'
    g.font = '500 11px ' + display
    g.fillStyle = accent
    g.fillText(`${page + 1} / ${pages.length}`, margin, y + 65)
  }
}
