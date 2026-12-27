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
 * Splits plain Chinese/English text into silky streaming chunks with gentle
 * punctuation pauses. 'fine' uses 1–2 char breaths for short poetic lines;
 * 'fluid' uses 2–3 char LLM-pace tokens for multi-paragraph prose.
 */
export function proseToTokens(text: string, mode: 'fine' | 'fluid' = 'fluid'): StreamToken[] {
  const tokens: StreamToken[] = []
  const lines = text.split('\n')
  const maxCjk = mode === 'fine' ? 2 : 3
  const maxAscii = mode === 'fine' ? 4 : 6
  const sentencePause = mode === 'fine' ? 210 : 185
  const commaPause = mode === 'fine' ? 105 : 95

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
        flush(sentencePause)
      } else if ('，、；：——'.includes(ch)) {
        flush(commaPause)
      } else if (ch === ' ' && chunkSize >= 3) {
        flush(0)
      } else if (chunkSize >= maxCjk && !/[A-Za-z0-9]/.test(ch)) {
        flush(0)
      } else if (chunkSize >= maxAscii) {
        flush(0)
      }
    }
    flush(0)

    if (lineIdx < lines.length - 1) {
      tokens.push({ html: '<br>', pause: mode === 'fine' ? 230 : 180 })
    }
  })

  return tokens
}

// Locate excerpts in the final copy, never by model-generated character offsets.
export function locateEmphasis(paragraphs: readonly string[], emphasis: readonly string[] = []) {
  const found = new Map<number, string>()
  for (const text of emphasis) {
    if (!text || /[\r\n]/.test(text)) continue
    const index = paragraphs.findIndex(p => p.includes(text))
    if (index < 0 || found.has(index)) continue
    const p = paragraphs[index]
    if (p.indexOf(text) !== p.lastIndexOf(text) || paragraphs.some((s, i) => i !== index && s.includes(text))) continue
    found.set(index, text)
  }
  return found
}

export function letterBlocks(paragraphs: readonly string[], emphasis?: readonly string[]) {
  const marks = locateEmphasis(paragraphs, emphasis)
  return paragraphs.map((text, i) => {
    if (text === '***') return { kind: 'rule' as const, text: '' }
    if (text.startsWith('> ')) return { kind: 'quote' as const, text: text.replace(/^>[ \t]?/gm, '') }
    if (/^\*\*.+\*\*$/.test(text)) return { kind: 'strong' as const, text: text.slice(2, -2) }
    return { kind: 'body' as const, text, excerpt: marks.get(i) }
  })
}

export function emphasisKind(text: string, excerpt: string) {
  if (excerpt === text) return 'line'
  return /^\d+(?:[.,:]\d+)*\s*(?:[\p{L}%]+)?$/u.test(excerpt) ? 'number' : 'phrase'
}

// A marked phrase appears in one beat, even when it crosses token boundaries.
export function readingTokens(text: string, excerpt?: string): StreamToken[] {
  if (!excerpt || !text.includes(excerpt)) return proseToTokens(text)
  const start = text.indexOf(excerpt)
  const end = start + excerpt.length
  const kind = emphasisKind(text, excerpt)
  return [
    ...proseToTokens(text.slice(0, start)),
    { html: `<strong class="prose-${kind}">${escapeHtml(excerpt)}</strong>`, pause: kind === 'line' ? 360 : 135 },
    ...proseToTokens(text.slice(end)),
  ]
}

export function tokensHtml(tokens: readonly StreamToken[]): string {
  return tokens.map(t => typeof t === 'string' ? t : t.html ?? '').join('')
}

export function paragraphsToTokens(paragraphs: readonly string[]): StreamToken[] {
  const out: StreamToken[] = []
  paragraphs.forEach((p, idx) => {
    out.push(...proseToTokens(p, 'fluid'))
    if (idx < paragraphs.length - 1) {
      out.push({ html: '<br><br>', pause: 240 })
    }
  })
  return out
}
