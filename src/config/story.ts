export type StreamToken = string | { html?: string; pause?: number }

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Splits plain Chinese/English text into smooth 2–4 character streaming chunks
 * with gentle breathing pauses at punctuation and newlines. HTML is always escaped.
 */
export function proseToTokens(text: string): StreamToken[] {
  const tokens: StreamToken[] = []
  const lines = text.split('\n')

  lines.forEach((line, lineIdx) => {
    let buf = ''
    let chunkSize = 0
    const flush = (pause = 0) => {
      if (buf) {
        const escaped = escapeHtml(buf)
        tokens.push(pause > 0 ? { html: escaped, pause } : escaped)
        buf = ''
        chunkSize = 0
      } else if (pause > 0) {
        tokens.push({ pause })
      }
    }

    const chars = [...line]
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]
      buf += ch
      chunkSize++
      if ('。！？…'.includes(ch)) {
        flush(220)
      } else if ('，、；：——'.includes(ch)) {
        flush(110)
      } else if (ch === ' ' && chunkSize >= 4) {
        flush(0)
      } else if (chunkSize >= 3 && !/[A-Za-z0-9]/.test(ch)) {
        flush(0)
      } else if (chunkSize >= 6) {
        flush(0)
      }
    }
    flush(0)

    if (lineIdx < lines.length - 1) {
      tokens.push({ html: '<br>', pause: 240 })
    }
  })

  return tokens
}

export function paragraphsToTokens(paragraphs: readonly string[]): StreamToken[] {
  const out: StreamToken[] = []
  paragraphs.forEach((p, idx) => {
    out.push(...proseToTokens(p))
    if (idx < paragraphs.length - 1) {
      out.push({ html: '<br><br>', pause: 320 })
    }
  })
  return out
}
