import { clamp, ease, hash, LETTERS } from '../../core/AsciiEffects'

export interface DomGlyph {
  g: string
  x: number
  y: number
  w: number
  font: string
  size: number
  color: string
  isPunct: boolean
}

interface ScrambleTiming {
  bedStart: number
  bedEnd: number
  start: number
  span: number
  charDur: number
}

type MarkGlyph = (
  index: number,
  band: number,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha: number,
) => void

const { floor, max } = Math
const idxOf = (ch: string) => LETTERS.indexOf(ch)
const scrambleGlyphs = Array.from('~:/+=xo0fHLX#?sk', idxOf).filter((i) => i >= 0)
const softGlyphs = Array.from(".:~-'`^/", idxOf).filter((i) => i >= 0)

/** Map DOM text ranges into the same logical coordinates as the scene canvas. */
export function measureDomGlyphs(
  root: HTMLElement,
  origin: HTMLElement,
  scale: number,
  styleFor?: (parent: HTMLElement, size: number) => { font: string; color: string },
): DomGlyph[] {
  const out: DomGlyph[] = []
  if (!scale) return out
  const bounds = origin.getBoundingClientRect()
  if (!bounds.width) return out
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let node
  while ((node = walker.nextNode())) {
    const parent = node.parentElement
    if (!parent || parent.closest('svg')) continue
    const text = node.nodeValue || ''
    const cs = getComputedStyle(parent)
    const size = parseFloat(cs.fontSize) || 18
    const { font, color } = styleFor?.(parent, size) ?? {
      font: cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily,
      color: cs.color || '#181a20',
    }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (/\s/.test(ch)) continue
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const r = range.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) continue
      out.push({
        g: ch,
        x: (r.left - bounds.left) / scale,
        y: (r.top + r.height * 0.5 - bounds.top) / scale,
        w: r.width / scale,
        font,
        size,
        color,
        isPunct: /[，。、「」『』？！,.\s·—]/.test(ch),
      })
    }
  }
  return out
}

/** Return true while the canvas replaces the original DOM text, including the initial delay. */
export function createDomScramble(sky: CanvasRenderingContext2D, mark: MarkGlyph, jitter = 0.08) {
  return function draw(glyphs: DomGlyph[], tEff: number, live: number, cfg: ScrambleTiming) {
    if (!glyphs.length) return false
    if (tEff >= cfg.start + cfg.span + cfg.charDur + 0.08) return false
    if (tEff < cfg.bedStart) return true
    const bedA = ease(cfg.bedStart, cfg.bedEnd, tEff)
    if (bedA <= 0.01) return true
    const tickBase = floor(live * 10.5)
    const n = max(1, glyphs.length - 1)
    sky.textBaseline = 'middle'
    sky.textAlign = 'left'
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i]
      const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * jitter
      const p = clamp((tEff - startT) / cfg.charDur)
      const cx = g.x + g.w * 0.5
      if (p < 0.92) {
        const sA = bedA * (1 - ease(0.35, 0.92, p)) * (g.isPunct ? 0.38 : 0.85)
        const h1 = hash(i * 89 + tickBase * 31)
        const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
        const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (g.isPunct ? 1.6 : 3.0)
        const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (g.isPunct ? 1.5 : 2.8)
        mark(gIdx, 2, cx + jx, g.y + jy, g.size * 0.64, g.size * 0.78, sA)
        if (!g.isPunct && p < 0.55) {
          const h2 = hash(i * 131 + tickBase * 47)
          const gIdx2 = softGlyphs[floor(h2 * softGlyphs.length)] || 0
          mark(gIdx2, 0, cx - jx * 1.3, g.y - jy * 1.1, g.size * 0.48, g.size * 0.58, sA * 0.52)
        }
      }
      const cA = ease(0.28, 0.95, p)
      if (cA > 0.01) {
        sky.font = g.font
        sky.globalAlpha = cA
        sky.fillStyle = p < 0.7 ? '#244fff' : g.color
        sky.fillText(g.g, g.x, g.y)
      }
    }
    sky.globalAlpha = 1
    return true
  }
}
