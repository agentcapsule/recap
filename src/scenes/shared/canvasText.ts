const NO_LINE_START = /^[，。？！；：、》」』）】.,;:!?%…—]$/
const NO_LINE_END = /^[《「『（【(“‘]$/

function tokenizeForWrap(text: string, highlight = ''): string[] {
  const parts: Array<{ text: string; atomic: boolean }> = []
  if (highlight && text.includes(highlight)) {
    const idx = text.indexOf(highlight)
    if (idx > 0) parts.push({ text: text.slice(0, idx), atomic: false })
    parts.push({ text: highlight, atomic: true })
    if (idx + highlight.length < text.length) {
      parts.push({ text: text.slice(idx + highlight.length), atomic: false })
    }
  } else {
    parts.push({ text, atomic: false })
  }

  const raw: string[] = []
  for (const part of parts) {
    if (part.atomic) {
      raw.push(part.text)
      continue
    }
    const chars = [...part.text]
    let i = 0
    while (i < chars.length) {
      const ch = chars[i]
      if (/[A-Za-z0-9]/.test(ch)) {
        let j = i + 1
        while (j < chars.length && /[A-Za-z0-9:./_-]/.test(chars[j])) j++
        raw.push(chars.slice(i, j).join(''))
        i = j
      } else {
        raw.push(ch)
        i++
      }
    }
  }

  const merged: string[] = []
  for (let i = 0; i < raw.length; i++) {
    const tok = raw[i]
    if (merged.length > 0 && tok.length === 1 && NO_LINE_START.test(tok)) {
      merged[merged.length - 1] += tok
    } else if (i + 1 < raw.length && tok.length === 1 && NO_LINE_END.test(tok)) {
      raw[i + 1] = tok + raw[i + 1]
    } else {
      merged.push(tok)
    }
  }
  return merged
}

/** Measure single-line width using the exact glyph-by-glyph tracking math of `label()`. */
export function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  trackPx = 0,
): number {
  const chars = [...text]
  if (!chars.length) return 0
  let w = 0
  for (const ch of chars) w += ctx.measureText(ch).width + trackPx
  return w - trackPx
}

/**
 * Wrap a single string cleanly to `maxW` pixels using the active `ctx.font`,
 * honoring Chinese punctuation rules and keeping an optional `highlight` unbroken.
 */
export function wrapCanvasLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  trackPx = 0,
  highlight = '',
): string[] {
  const clean = text.trim()
  if (!clean) return []
  if (measureTrackedText(ctx, clean, trackPx) <= maxW) return [clean]

  const keep = highlight && measureTrackedText(ctx, highlight, trackPx) <= maxW ? highlight : ''
  const tokens = tokenizeForWrap(clean, keep)
  const out: string[] = []
  let cur = ''

  const pushOversized = (token: string) => {
    for (const ch of [...token]) {
      const next = cur + ch
      if (cur && measureTrackedText(ctx, next, trackPx) > maxW) {
        out.push(cur.trimEnd())
        cur = ch.trimStart()
      } else {
        cur = next
      }
    }
  }

  for (const tok of tokens) {
    const piece = cur.length === 0 ? tok.replace(/^\s+/, '') : tok
    if (!piece) continue
    const candidate = cur + piece
    if (cur.length > 0 && measureTrackedText(ctx, candidate, trackPx) > maxW) {
      out.push(cur.trimEnd())
      const next = tok.replace(/^\s+/, '')
      if (measureTrackedText(ctx, next, trackPx) > maxW) {
        cur = ''
        pushOversized(next)
      } else {
        cur = next
      }
    } else if (cur.length === 0 && measureTrackedText(ctx, piece, trackPx) > maxW) {
      pushOversized(piece)
    } else {
      cur = candidate
    }
  }
  if (cur.trim()) out.push(cur.trimEnd())
  return out.length ? out : [clean]
}

/**
 * Wrap pre-split lines only when a line exceeds `maxW` pixels.
 * When `reflowOnOverflow` is true, overflowing pre-split lines are re-joined and wrapped evenly
 * so two-line splits don't turn into lopsided 3-line breaks.
 */
export function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  lines: readonly string[],
  maxW: number,
  trackPx = 0,
  highlight = '',
  reflowOnOverflow = false,
): string[] {
  const clean = lines.map(s => s.trim()).filter(Boolean)
  if (!clean.length) return []
  const overflows = clean.some(l => measureTrackedText(ctx, l, trackPx) > maxW)
  if (!overflows) return clean
  if (reflowOnOverflow) {
    return wrapCanvasLine(ctx, clean.join(''), maxW, trackPx, highlight)
  }
  const wrapped = clean.flatMap(l => wrapCanvasLine(ctx, l, maxW, trackPx, highlight))
  if (highlight && !wrapped.some(l => l.includes(highlight))) {
    const joined = clean.join('')
    if (joined.includes(highlight)) {
      return wrapCanvasLine(ctx, joined, maxW, trackPx, highlight)
    }
  }
  return wrapped
}

/** The paper scenes measure one glyph at a time so animation and highlights share positions. */
export function createCanvasText(sky: CanvasRenderingContext2D, fontScale: number) {
  const textFont = (size: number, bold: boolean) =>
    (bold ? '600 ' : '400 ') +
    (size * fontScale).toFixed(1) +
    'px "Glow Sans SC Extended","PingFang SC",sans-serif'

  function wrapLines(
    lines: readonly string[],
    size: number,
    bold: boolean,
    maxW: number,
    track = bold ? 0.025 : 0.045,
    highlight = '',
    reflowOnOverflow = false,
  ): string[] {
    sky.font = textFont(size, bold)
    return wrapCanvasLines(sky, lines, maxW, size * track, highlight, reflowOnOverflow)
  }

  /**
   * Fit text into `maxW` (guaranteeing zero horizontal overflow) while staying within
   * `maxRows` whenever possible by gently shrinking down to `minSize` and auto-wrapping.
   */
  function fitLines(
    lines: readonly string[],
    baseSize: number,
    minSize: number,
    bold: boolean,
    maxW: number,
    maxRows: number,
    track = bold ? 0.025 : 0.045,
    highlight = '',
    reflowOnOverflow = false,
  ): { size: number; lines: string[] } {
    let size = baseSize
    let wrapped = wrapLines(lines, size, bold, maxW, track, highlight, reflowOnOverflow)
    while (wrapped.length > maxRows && size > minSize) {
      size = Math.max(minSize, Math.round((size - 0.5) * 10) / 10)
      wrapped = wrapLines(lines, size, bold, maxW, track, highlight, reflowOnOverflow)
    }
    return { size, lines: wrapped }
  }

  function label(
    lines: string[],
    y: number,
    size = 28,
    step = size * 1.24,
    bold = true,
    highlight = '',
    x = bold ? 28 : 29,
    track = bold ? 0.025 : 0.045,
  ) {
    const glyphs = []
    let width = 0
    for (const [row, line] of lines.entries()) {
      let u = x
      const rawIdx = highlight ? line.indexOf(highlight) : -1
      const from = rawIdx >= 0 ? [...line.slice(0, rawIdx)].length : -1
      const hlLen = highlight ? [...highlight].length : 0
      sky.font = textFont(size, bold)
      for (const [k, g] of [...line].entries()) {
        const gw = sky.measureText(g).width
        glyphs.push({
          g,
          row,
          w: gw,
          x: u,
          y: y + row * step + step * 0.5,
          lit: from >= 0 && k >= from && k < from + hlLen,
        })
        u += gw + size * track
      }
      width = Math.max(width, u - x)
    }
    return { glyphs, size, bold, x, y, width, step, height: lines.length * step, rowCount: lines.length }
  }

  return { textFont, label, wrapLines, fitLines }
}
