import { hash } from '../../core/AsciiEffects'

export const scramblePool = '~:/+=xo0fHLX#?sk'

export function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  )
}

/** Position and seed always refer to the whole line, including marked text and breaks. */
function scramble(text: string, progress: number, tickSeed: number, multiline: boolean, emphasis?: string) {
  const chars = [...text]
  const punct = multiline ? /[，。！？、：「」『』《》·—\s]/ : /[，。！？、：「」『』·—\s]/
  const start = emphasis ? text.indexOf(emphasis) : -1
  const end = start + (emphasis?.length ?? 0)
  let html = ''
  let offset = 0
  for (const [i, ch] of chars.entries()) {
    if (offset === start) html += `<span class="blue-mark${progress >= 0.92 ? ' is-lit' : ''}">`
    const threshold = (i / chars.length) * 0.58
    if (multiline && ch === '\n') html += '<br>'
    else if (progress < threshold) html += `<span style="opacity:0">${escapeHtml(ch)}</span>`
    else if (progress >= threshold + 0.38 || punct.test(ch)) html += escapeHtml(ch)
    else {
      const g = scramblePool[Math.floor(hash(i * 53 + tickSeed * 19) * scramblePool.length)]
      html += `<span class="sc-glyph">${escapeHtml(g)}</span>`
    }
    offset += ch.length
    if (start >= 0 && offset === end) html += '</span>'
  }
  return html
}

export function scramblePortrait(text: string, progress: number, tickSeed: number) {
  return scramble(text, progress, tickSeed, false)
}

export function scrambleLetter(text: string, progress: number, tickSeed: number, emphasis?: string) {
  return scramble(text, progress, tickSeed, true, emphasis)
}
