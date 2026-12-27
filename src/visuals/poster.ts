import {
  AUTHOR_NAME,
  SEAL_PRESET,
  formatPeakHoursLabel,
} from '../config/presets'
import type { CapsuleStyle } from '../config/theme'
import {
  getPeakHours,
  getPeakMonths,
  getRecipientName,
  type Capsule,
  type Chapter,
} from '../model'
import { drawHeroCapsule } from './capsule-hero'

export interface PosterSlide {
  kind: 'overview-dark' | 'overview-light' | 'quote'
  light: boolean
  text: string
  label: string
  indexNum?: number
  totalQuotes?: number
  filenameSlug: string
}

const FONT_DISPLAY = '"Space Grotesk","Avenir Next","Helvetica Neue",sans-serif'
const FONT_SERIF = '"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",Georgia,serif'
const FONT_SANS = '"PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif'

export function buildPosterSlides(capsule: Capsule): PosterSlide[] {
  const title = SEAL_PRESET.defaultPosterTitle(capsule.year)
  const quotes = capsule.posters ?? []
  const slides: PosterSlide[] = [
    {
      kind: 'overview-dark',
      light: false,
      text: title,
      label: '年度全景 · 暗室',
      filenameSlug: 'overview-dark',
    },
    {
      kind: 'overview-light',
      light: true,
      text: title,
      label: '年度全景 · 纸白',
      filenameSlug: 'overview-light',
    },
  ]
  quotes.forEach((quote, idx) => {
    slides.push({
      kind: 'quote',
      light: idx % 2 === 1,
      text: quote,
      label: `年度摘录 ${idx + 1}`,
      indexNum: idx + 1,
      totalQuotes: quotes.length,
      filenameSlug: `quote-${idx + 1}`,
    })
  })
  return slides
}

function wrapChineseLines(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const rawLine of text.split('\n')) {
    let cur = ''
    for (const ch of rawLine) {
      if (g.measureText(cur + ch).width > maxWidth && cur.length > 0) {
        // Avoid starting a new line with closing Chinese punctuation
        if (/^[，。？！、；：”’》）】]/.test(ch) && cur.length > 1) {
          lines.push(cur + ch)
          cur = ''
        } else {
          lines.push(cur)
          cur = ch
        }
      } else {
        cur += ch
      }
    }
    if (cur) lines.push(cur)
  }
  return lines
}

/**
 * Poetic, widow-free Chinese line wrapper for pull quotes.
 * Prefers natural pauses after Chinese punctuation (，。？！；：) and avoids lonely 1-2 char tail lines.
 */
function wrapPoeticQuote(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []

  // First try splitting on explicit newlines or major pauses when total length fits in 2–4 balanced lines
  const rawSegments = trimmed.split(/\n+/)
  const segments: string[] = []
  for (const seg of rawSegments) {
    // Split gently after Chinese sentence/clause punctuation while keeping the mark attached
    const parts = seg.match(/[^，。？！；：]+[，。？！；：”’]?/g) ?? [seg]
    // Merge very short trailing clauses (<= 3 chars) with previous clause
    for (const part of parts) {
      const p = part.trim()
      if (!p) continue
      if (segments.length > 0 && p.length <= 3 && g.measureText(segments[segments.length - 1] + p).width <= maxWidth) {
        segments[segments.length - 1] += p
      } else {
        segments.push(p)
      }
    }
  }

  // If every natural clause fits within maxWidth and produces 2..4 crisp lines, use it!
  if (segments.length >= 2 && segments.length <= 4 && segments.every((s) => g.measureText(s).width <= maxWidth)) {
    return segments
  }

  // Otherwise wrap greedily, then rebalance if the last line is an orphan (<= 2 chars)
  const lines = wrapChineseLines(g, trimmed, maxWidth)
  if (lines.length >= 2) {
    const last = lines[lines.length - 1]
    const prev = lines[lines.length - 2]
    if (last.length <= 2 && prev.length >= 5) {
      const move = Math.min(2, prev.length - 3)
      lines[lines.length - 2] = prev.slice(0, prev.length - move)
      lines[lines.length - 1] = prev.slice(prev.length - move) + last
    }
  }
  return lines
}

function drawTrackedText(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: 'left' | 'center' | 'right' = 'left',
  opticalCenterPunct = false,
): number {
  const chars = [...text]
  const widths = chars.map((ch) => g.measureText(ch).width)
  const totalW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1)
  // Optical centering: trailing full-width CJK punctuation carries half-em built-in air;
  // shifting right by ~0.24× its width aligns the actual ink strokes dead-center.
  const lastChar = chars[chars.length - 1]
  const punctComp =
    opticalCenterPunct && align === 'center' && lastChar && /[，。？！、；：”’》]/.test(lastChar)
      ? widths[widths.length - 1] * 0.26
      : 0
  let curX =
    align === 'center' ? x - totalW / 2 + punctComp : align === 'right' ? x - totalW : x
  g.textAlign = 'left'
  chars.forEach((ch, idx) => {
    g.fillText(ch, curX, y)
    curX += widths[idx] + tracking
  })
  return totalW
}

function drawTruncatedText(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
): void {
  if (g.measureText(text).width <= maxWidth) {
    g.fillText(text, x, y)
    return
  }
  let s = text
  while (s.length > 1 && g.measureText(s + '…').width > maxWidth) {
    s = s.slice(0, -1)
  }
  g.fillText(s + '…', x, y)
}

/**
 * Draws a precision Swiss-optical canvas substrate:
 * velvety darkroom obsidian or archival warm cotton paper, ambient lighting,
 * subtle tilted orbital arcs, and crisp L-shaped print registration corners.
 */
function drawPosterSubstrate(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  light: boolean,
  isSig: boolean,
  variant: 'overview' | 'quote',
): void {
  if (light) {
    const bg = g.createLinearGradient(0, 0, W * 0.25, H)
    bg.addColorStop(0, '#F7F3EA')
    bg.addColorStop(0.55, '#F1ECE0')
    bg.addColorStop(1, '#E7E0D0')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)

    const glow = g.createRadialGradient(
      variant === 'overview' ? W * 0.78 : W * 0.5,
      variant === 'overview' ? H * 0.19 : H * 0.29,
      20,
      variant === 'overview' ? W * 0.78 : W * 0.5,
      variant === 'overview' ? H * 0.22 : H * 0.31,
      620,
    )
    glow.addColorStop(0, 'rgba(255,253,248,0.84)')
    glow.addColorStop(0.55, 'rgba(255,250,242,0.22)')
    glow.addColorStop(1, 'rgba(255,250,242,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, W, H)

    // Delicate paper fiber dots
    g.fillStyle = 'rgba(28,24,18,0.032)'
    for (let py = 72; py < H - 72; py += 32) {
      for (let px = 72; px < W - 72; px += 32) {
        g.fillRect(px, py, 2, 2)
      }
    }
  } else {
    const bg = g.createLinearGradient(0, 0, W * 0.22, H)
    bg.addColorStop(0, '#11151F')
    bg.addColorStop(0.52, '#0A0C12')
    bg.addColorStop(1, '#06070B')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)

    const glow = g.createRadialGradient(
      variant === 'overview' ? W * 0.78 : W * 0.5,
      variant === 'overview' ? H * 0.19 : H * 0.28,
      20,
      variant === 'overview' ? W * 0.78 : W * 0.5,
      variant === 'overview' ? H * 0.22 : H * 0.32,
      620,
    )
    glow.addColorStop(0, isSig ? 'rgba(140,240,213,0.13)' : 'rgba(230,238,255,0.095)')
    glow.addColorStop(0.6, isSig ? 'rgba(140,240,213,0.03)' : 'rgba(210,224,250,0.025)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, W, H)

    // Subtle darkroom optical dotgrid
    g.fillStyle = 'rgba(255,255,255,0.028)'
    for (let py = 72; py < H - 72; py += 32) {
      for (let px = 72; px < W - 72; px += 32) {
        g.fillRect(px, py, 2, 2)
      }
    }
  }

  // Sweeping background architectural orbital arcs (subtle, poetic depth)
  g.save()
  const arcCol = light ? 'rgba(28,24,18,0.065)' : 'rgba(255,255,255,0.06)'
  const arcSoft = light ? 'rgba(28,24,18,0.045)' : 'rgba(255,255,255,0.04)'
  if (variant === 'overview') {
    g.translate(W * 0.78, H * 0.22)
    g.rotate((-24 * Math.PI) / 180)
    g.beginPath()
    g.ellipse(0, 0, 480, 220, 0, 0, Math.PI * 2)
    g.lineWidth = 1.4
    g.strokeStyle = arcSoft
    g.stroke()

    g.setLineDash([4, 12])
    g.beginPath()
    g.ellipse(0, 0, 620, 290, 0, 0, Math.PI * 2)
    g.lineWidth = 1.2
    g.strokeStyle = arcCol
    g.stroke()
    g.setLineDash([])
  } else {
    g.translate(W * 0.5, H * 0.34)
    g.rotate((-24 * Math.PI) / 180)
    g.beginPath()
    g.ellipse(0, 0, 470, 200, 0, 0, Math.PI * 2)
    g.lineWidth = 1.4
    g.strokeStyle = arcSoft
    g.stroke()

    g.setLineDash([4, 11])
    g.beginPath()
    g.ellipse(0, 0, 610, 268, 0, 0, Math.PI * 2)
    g.lineWidth = 1.2
    g.strokeStyle = arcCol
    g.stroke()
    g.setLineDash([])
  }
  g.restore()

  // Precision outer hairline + corner registration L-ticks
  const m = 42
  const tick = 22
  g.strokeStyle = light ? 'rgba(24,22,18,0.08)' : 'rgba(255,255,255,0.075)'
  g.lineWidth = 1.5
  g.strokeRect(m, m, W - m * 2, H - m * 2)

  g.strokeStyle = light ? 'rgba(24,22,18,0.34)' : 'rgba(255,255,255,0.32)'
  g.lineWidth = 2.2
  const corners: Array<[number, number, number, number]> = [
    [m, m, 1, 1],
    [W - m, m, -1, 1],
    [m, H - m, 1, -1],
    [W - m, H - m, -1, -1],
  ]
  for (const [cx, cy, sx, sy] of corners) {
    g.beginPath()
    g.moveTo(cx + sx * tick, cy)
    g.lineTo(cx, cy)
    g.lineTo(cx, cy + sy * tick)
    g.stroke()
  }
}

/**
 * Draws the circular horological optical calibration seal around the Capsule sculpture.
 */
function drawCapsuleSealRing(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  light: boolean,
  isSig: boolean,
): void {
  g.save()
  g.translate(cx, cy)

  // Outer fine solid ring
  g.beginPath()
  g.arc(0, 0, radius, 0, Math.PI * 2)
  g.lineWidth = 1.3
  g.strokeStyle = light ? 'rgba(24,22,18,0.14)' : 'rgba(255,255,255,0.13)'
  g.stroke()

  // Inner dashed calibration ring
  g.save()
  g.setLineDash([3, 9])
  g.beginPath()
  g.arc(0, 0, radius - 14, 0, Math.PI * 2)
  g.lineWidth = 1.1
  g.strokeStyle = light
    ? 'rgba(154,108,68,0.36)'
    : isSig
      ? 'rgba(140,240,213,0.28)'
      : 'rgba(255,255,255,0.18)'
  g.stroke()
  g.restore()

  // 4 cardinal optical ticks
  g.strokeStyle = light ? 'rgba(24,22,18,0.38)' : 'rgba(255,255,255,0.34)'
  g.lineWidth = 1.5
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    g.beginPath()
    g.moveTo(Math.cos(a) * (radius - 6), Math.sin(a) * (radius - 6))
    g.lineTo(Math.cos(a) * (radius + 7), Math.sin(a) * (radius + 7))
    g.stroke()
  }

  g.restore()
}

/**
 * Architectural Fine-Ink Capsule Renderer for the Warm Ivory Cotton Paper Edition
 */
function drawPaperInkCapsule(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  angleDeg: number,
  yearText: string,
): void {
  const r = 64
  const body = 72

  const traceHalf = (dir: -1 | 1, inset = 0) => {
    const rr = Math.max(2, r - inset)
    const bb = Math.max(0, body - inset * 0.12)
    g.beginPath()
    g.moveTo(dir * inset * 0.35, -rr)
    g.lineTo(dir * bb, -rr)
    g.arc(dir * bb, 0, rr, -Math.PI / 2, Math.PI / 2, dir < 0)
    g.lineTo(dir * inset * 0.35, rr)
    g.closePath()
  }

  // Soft warm paper contact shadow
  g.save()
  g.translate(cx - 4 * scale, cy + 92 * scale)
  g.scale(1.36, 0.2)
  const sh = g.createRadialGradient(0, 0, 8, 0, 0, 114 * scale)
  sh.addColorStop(0, 'rgba(30,24,18,0.18)')
  sh.addColorStop(0.58, 'rgba(30,24,18,0.06)')
  sh.addColorStop(1, 'rgba(30,24,18,0)')
  g.fillStyle = sh
  g.beginPath()
  g.arc(0, 0, 114 * scale, 0, Math.PI * 2)
  g.fill()
  g.restore()

  g.save()
  g.translate(cx, cy)
  g.scale(scale, scale)
  g.rotate((angleDeg * Math.PI) / 180)

  // Left half: deep obsidian-ink anodized shell
  g.save()
  traceHalf(-1)
  const lGr = g.createLinearGradient(0, -r, 0, r)
  lGr.addColorStop(0, '#2B2F38')
  lGr.addColorStop(0.44, '#181B22')
  lGr.addColorStop(1, '#101218')
  g.fillStyle = lGr
  g.fill()
  g.clip()

  for (let k = 0; k < 11; k++) {
    g.beginPath()
    g.ellipse(-6, 0, 126 - k * 9.2, 61 - k * 4.1, 0, 0, Math.PI * 2)
    g.lineWidth = k % 4 === 0 ? 0.72 : 0.45
    g.strokeStyle = k % 4 === 0 ? 'rgba(255,248,238,0.18)' : 'rgba(255,248,238,0.07)'
    g.stroke()
  }
  g.font = `500 28px ${FONT_DISPLAY}`
  g.fillStyle = '#F6F1E7'
  g.textBaseline = 'middle'
  drawTrackedText(g, yearText, -66, 2, 3.6, 'center')

  g.beginPath()
  g.ellipse(-62, -44, 54, 6.5, 0, 0, Math.PI * 2)
  g.fillStyle = 'rgba(255,255,255,0.14)'
  g.fill()
  g.restore()

  traceHalf(-1)
  g.lineWidth = 1.6
  g.strokeStyle = 'rgba(18,20,26,0.92)'
  g.stroke()

  // Right half: frosted crystal over ivory cotton stock
  g.save()
  traceHalf(1)
  const rGr = g.createLinearGradient(0, -r, 0, r)
  rGr.addColorStop(0, 'rgba(255,255,255,0.86)')
  rGr.addColorStop(0.54, 'rgba(235,228,216,0.52)')
  rGr.addColorStop(1, 'rgba(212,202,188,0.58)')
  g.fillStyle = rGr
  g.fill()
  g.clip()

  for (let k = 0; k < 14; k++) {
    const rx = 11 + k * 8.4
    const ry = Math.max(10, 60 - 0.0042 * Math.pow(rx - 34, 2))
    const key = k % 4 === 0
    g.beginPath()
    g.ellipse(rx, 0, 14.5, ry, -0.1, Math.PI / 2, (Math.PI * 3) / 2)
    g.lineWidth = key ? 1.2 : 0.68
    g.strokeStyle = key ? 'rgba(24,27,34,0.62)' : 'rgba(24,27,34,0.24)'
    g.stroke()
  }
  g.beginPath()
  g.ellipse(62, -45, 44, 2.8, 0, 0, Math.PI * 2)
  g.fillStyle = 'rgba(255,255,255,0.9)'
  g.fill()
  g.restore()

  traceHalf(1)
  g.lineWidth = 1.6
  g.strokeStyle = 'rgba(24,27,34,0.68)'
  g.stroke()

  // Center collar & calibration ticks
  g.fillStyle = 'rgba(24,27,34,0.78)'
  g.fillRect(-1.1, -r, 2.2, r * 2)
  g.beginPath()
  g.moveTo(0, -r - 8)
  g.lineTo(0, -r - 2)
  g.moveTo(0, r + 2)
  g.lineTo(0, r + 8)
  g.lineWidth = 1.2
  g.strokeStyle = 'rgba(24,27,34,0.44)'
  g.stroke()

  g.restore()
}

/**
 * Miniature inline capsule emblem for the poster colophon.
 */
function drawTinyCapsuleMark(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
): void {
  g.save()
  g.translate(cx, cy)
  g.rotate((-24 * Math.PI) / 180)
  const w = 22
  const h = 11
  const r = h / 2
  g.beginPath()
  g.roundRect(-w / 2, -h / 2, w, h, r)
  g.lineWidth = 1.6
  g.strokeStyle = color
  g.stroke()
  g.beginPath()
  g.moveTo(0, -h / 2)
  g.lineTo(0, h / 2)
  g.stroke()
  g.restore()
}

function drawEditorialHeader(
  g: CanvasRenderingContext2D,
  W: number,
  padX: number,
  rightText: string,
  light: boolean,
): void {
  const inkHi = light ? '#16181F' : '#F4F7FC'
  const inkSoft = light ? '#777167' : '#7D889B'
  const ruleCol = light ? 'rgba(24,22,18,0.14)' : 'rgba(255,255,255,0.13)'

  g.textBaseline = 'top'
  g.font = `600 28px ${FONT_DISPLAY}`
  g.fillStyle = inkHi
  const enW = drawTrackedText(g, AUTHOR_NAME.toUpperCase(), padX, 76, 5, 'left')

  g.font = `400 24px ${FONT_SANS}`
  g.fillStyle = inkSoft
  g.textAlign = 'left'
  g.fillText('年度胶囊', padX + enW + 18, 79)

  g.font = `500 26px ${FONT_DISPLAY}`
  g.fillStyle = inkSoft
  drawTrackedText(g, rightText, W - padX, 77, 3.5, 'right')

  g.beginPath()
  g.moveTo(padX, 126)
  g.lineTo(W - padX, 126)
  g.lineWidth = 1.5
  g.strokeStyle = ruleCol
  g.stroke()
}

function drawEditorialFooter(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  padX: number,
  year: number,
  light: boolean,
): void {
  const inkSoft = light ? '#726C62' : '#7C879A'
  const inkHi = light ? '#262930' : '#BCC6D8'
  const ruleCol = light ? 'rgba(24,22,18,0.14)' : 'rgba(255,255,255,0.13)'

  g.beginPath()
  g.moveTo(padX, H - 118)
  g.lineTo(W - padX, H - 118)
  g.lineWidth = 1.5
  g.strokeStyle = ruleCol
  g.stroke()

  g.textBaseline = 'middle'
  const footY = H - 80

  drawTinyCapsuleMark(g, padX + 12, footY, inkHi)
  g.font = `600 25px ${FONT_DISPLAY}`
  g.fillStyle = inkHi
  drawTrackedText(g, `${year} · ${AUTHOR_NAME.toUpperCase()}`, padX + 36, footY + 1, 3.2, 'left')

  g.font = `400 25px ${FONT_SERIF}`
  g.fillStyle = inkSoft
  g.textAlign = 'right'
  g.fillText('和你聊过的这一年', W - padX, footY + 1)
}

function drawMiniMonthVials(
  g: CanvasRenderingContext2D,
  monthDays: readonly (number | null)[],
  x: number,
  y: number,
  w: number,
  h: number,
  light: boolean,
  isSig: boolean,
): void {
  const peaks = new Set(getPeakMonths(monthDays))
  const maxV = Math.max(1, ...monthDays.map((v) => v ?? 0))
  const step = w / 12
  const barW = Math.min(28, step * 0.44)
  const baseY = y + h - 38
  const maxBarH = h - 78
  const accent = light ? '#9A6842' : isSig ? '#8CF0D5' : '#FFFFFF'

  // Subtle horizontal reference gridline at 50%
  g.save()
  g.setLineDash([4, 8])
  g.beginPath()
  g.moveTo(x, baseY - maxBarH * 0.55)
  g.lineTo(x + w, baseY - maxBarH * 0.55)
  g.lineWidth = 1
  g.strokeStyle = light ? 'rgba(24,22,18,0.08)' : 'rgba(255,255,255,0.08)'
  g.stroke()
  g.restore()

  // Crisp baseline
  g.beginPath()
  g.moveTo(x, baseY)
  g.lineTo(x + w, baseY)
  g.lineWidth = 1.6
  g.strokeStyle = light ? 'rgba(24,22,18,0.18)' : 'rgba(255,255,255,0.18)'
  g.stroke()

  let peakAnnotated = false

  monthDays.forEach((val, idx) => {
    const cx = x + idx * step + step / 2
    const bx = cx - barW / 2
    const isPeak = peaks.has(idx + 1)

    if (val === null) {
      g.save()
      g.setLineDash([4, 4])
      g.beginPath()
      g.roundRect(bx, baseY - 28, barW, 28, barW / 2)
      g.lineWidth = 1.2
      g.strokeStyle = light ? 'rgba(24,22,18,0.16)' : 'rgba(255,255,255,0.18)'
      g.stroke()
      g.restore()
    } else if (val === 0) {
      g.beginPath()
      g.arc(cx, baseY - 7, 3.6, 0, Math.PI * 2)
      g.fillStyle = light ? 'rgba(24,22,18,0.22)' : 'rgba(255,255,255,0.26)'
      g.fill()
    } else {
      const bh = Math.max(22, (val / maxV) * maxBarH)
      const by = baseY - bh
      g.beginPath()
      g.roundRect(bx, by, barW, bh, barW / 2)
      if (isPeak) {
        g.fillStyle = light ? '#16181F' : accent
      } else {
        g.fillStyle = light ? 'rgba(24,22,18,0.15)' : 'rgba(255,255,255,0.16)'
      }
      g.fill()

      if (isPeak) {
        g.lineWidth = 1.6
        g.strokeStyle = light ? '#16181F' : isSig ? '#C4FCEE' : '#FFFFFF'
        g.stroke()

        // Crisp peak day callout above the first peak bar
        if (!peakAnnotated) {
          peakAnnotated = true
          const label = `${idx + 1}月 · ${val}天`
          g.font = `500 22px ${FONT_SANS}`
          g.fillStyle = light ? '#9A6842' : accent
          g.textAlign = cx > x + w - 96 ? 'right' : cx < x + 96 ? 'left' : 'center'
          g.textBaseline = 'bottom'
          g.fillText(label, cx, by - 10)
        }
      }
    }

    // Crisp Space Grotesk month index
    g.font = `${isPeak ? '700' : '400'} 23px ${FONT_DISPLAY}`
    g.fillStyle = isPeak
      ? light
        ? '#14171F'
        : accent
      : light
        ? 'rgba(24,22,18,0.44)'
        : 'rgba(176,188,208,0.52)'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.fillText(String(idx + 1).padStart(2, '0'), cx, baseY + 12)
  })
}

function renderOverviewPoster(
  g: CanvasRenderingContext2D,
  capsule: Capsule,
  light: boolean,
  style: CapsuleStyle,
): void {
  const W = 1080
  const H = 1440
  const padX = 82
  const innerW = W - padX * 2
  const isSig = style === 'signal'
  const recipient = getRecipientName(capsule)

  const rhythm = capsule.chapters.find((c): c is Extract<Chapter, { type: 'rhythm' }> => c.type === 'rhythm')
  const moments = capsule.chapters.find((c) => c.type === 'moments')
  const portrait = capsule.chapters.find((c) => c.type === 'portrait')
  const clock = capsule.chapters.find((c): c is Extract<Chapter, { type: 'clock' }> => c.type === 'clock')
  const deepest = capsule.chapters.find((c): c is Extract<Chapter, { type: 'deepest' }> => c.type === 'deepest')

  drawPosterSubstrate(g, W, H, light, isSig, 'overview')
  drawEditorialHeader(g, W, padX, `ARCHIVE ${capsule.year}`, light)

  const inkHi = light ? '#14171F' : '#F8FAFF'
  const inkMid = light ? '#555149' : '#AAB4C6'
  const inkSoft = light ? '#827B70' : '#7A8598'
  const accent = light ? '#9A6842' : isSig ? '#8CF0D5' : '#FFFFFF'
  const ruleCol = light ? 'rgba(24,22,18,0.13)' : 'rgba(255,255,255,0.12)'

  /* ---- ZONE 1: ASYMMETRIC EDITORIAL MASTHEAD + CALIBRATED CAPSULE SEAL ---- */
  const sealCx = W - padX - 144
  const sealCy = 264
  drawCapsuleSealRing(g, sealCx, sealCy, 136, light, isSig)
  if (light) {
    drawPaperInkCapsule(g, sealCx, sealCy + 4, 1.05, -24, String(capsule.year))
  } else {
    drawHeroCapsule(g, {
      cx: sealCx,
      cy: sealCy + 4,
      scale: 1.05,
      angleDeg: -24,
      gap: 0,
      showYear: true,
      yearText: String(capsule.year),
      withShadow: true,
      style,
      phase: 0.2,
    })
  }

  const mastMaxW = innerW - 314
  g.textAlign = 'left'
  g.textBaseline = 'top'

  if (recipient === '你') {
    g.font = `600 42px ${FONT_DISPLAY}`
    g.fillStyle = accent
    drawTrackedText(g, String(capsule.year), padX, 152, 4, 'left')

    g.font = `600 76px ${FONT_SERIF}`
    g.fillStyle = inkHi
    g.fillText('年度胶囊', padX - 2, 206)
  } else {
    g.font = `500 38px ${FONT_SANS}`
    g.fillStyle = inkMid
    drawTruncatedText(g, `${recipient}的 ${capsule.year}`, padX, 154, mastMaxW)

    g.font = `600 76px ${FONT_SERIF}`
    g.fillStyle = inkHi
    g.fillText('年度胶囊', padX - 2, 206)
  }

  // Poetic epigraph tucked cleanly beneath masthead (with classic CJK hanging opening bracket)
  const epigraph = capsule.posters?.[0]
    ? `「${capsule.posters[0].replace(/[。？！]$/, (m) => m)}」`
    : SEAL_PRESET.closingQuote(capsule.year)
  g.font = `400 29px ${FONT_SERIF}`
  g.fillStyle = inkMid
  const epiLines = wrapChineseLines(g, epigraph, mastMaxW + 18)
  epiLines.slice(0, 2).forEach((line, i) => {
    const hangX = i === 0 && line.startsWith('「') ? padX - 13 : padX
    g.fillText(line, hangX, 306 + i * 42)
  })

  /* ---- ZONE 2: MONUMENTAL STAT BAND + 12-MONTH OPTICAL SILHOUETTE ---- */
  let curY = 412
  g.beginPath()
  g.moveTo(padX, curY)
  g.lineTo(W - padX, curY)
  g.lineWidth = 1.5
  g.strokeStyle = ruleCol
  g.stroke()

  if (rhythm) {
    const statTop = curY + 24
    // Left Hero Metric: Active Days
    g.textAlign = 'left'
    g.textBaseline = 'top'
    g.font = `400 25px ${FONT_SANS}`
    g.fillStyle = inkSoft
    g.fillText('这一年相伴', padX, statTop)

    g.font = `500 134px ${FONT_DISPLAY}`
    g.fillStyle = light ? '#14171F' : accent
    const numStr = String(rhythm.activeDays)
    g.fillText(numStr, padX - 6, statTop + 30)
    const numW = g.measureText(numStr).width

    g.font = `400 38px ${FONT_SERIF}`
    g.fillStyle = inkMid
    g.fillText('天', padX + numW + 10, statTop + 106)

    // Vertical Swiss divider + Stacked Secondary Metrics on Right
    const splitX = padX + Math.max(380, numW + 110)
    g.beginPath()
    g.moveTo(splitX, statTop + 4)
    g.lineTo(splitX, statTop + 162)
    g.lineWidth = 1.4
    g.strokeStyle = ruleCol
    g.stroke()

    const rightX = splitX + 42
    // Secondary Stat 1: Sessions
    g.font = `400 23px ${FONT_SANS}`
    g.fillStyle = inkSoft
    g.fillText('我们聊了', rightX, statTop)

    g.font = `500 46px ${FONT_DISPLAY}`
    g.fillStyle = inkHi
    const sessStr = String(rhythm.sessions)
    g.fillText(sessStr, rightX, statTop + 28)
    const sessW = g.measureText(sessStr).width
    g.font = `400 25px ${FONT_SANS}`
    g.fillStyle = inkMid
    g.fillText('段对话', rightX + sessW + 8, statTop + 45)

    // Secondary Stat 2: Streak OR Turns
    const sub2Y = statTop + 98
    if (rhythm.streak) {
      g.font = `400 23px ${FONT_SANS}`
      g.fillStyle = inkSoft
      g.fillText('最长连聊', rightX, sub2Y)

      g.font = `500 44px ${FONT_DISPLAY}`
      g.fillStyle = inkHi
      const stkStr = String(rhythm.streak.days)
      g.fillText(stkStr, rightX, sub2Y + 26)
      const stkW = g.measureText(stkStr).width
      g.font = `400 25px ${FONT_SANS}`
      g.fillStyle = inkMid
      g.fillText('天', rightX + stkW + 8, sub2Y + 41)
    } else if (rhythm.turns) {
      g.font = `400 23px ${FONT_SANS}`
      g.fillStyle = inkSoft
      g.fillText('共说出口', rightX, sub2Y)

      g.font = `500 44px ${FONT_DISPLAY}`
      g.fillStyle = inkHi
      const tStr = String(rhythm.turns)
      g.fillText(tStr, rightX, sub2Y + 26)
      const tW = g.measureText(tStr).width
      g.font = `400 25px ${FONT_SANS}`
      g.fillStyle = inkMid
      g.fillText('句', rightX + tW + 8, sub2Y + 41)
    }

    // 12-Month Optical Rhythm Vials
    const vialsTop = statTop + 186
    drawMiniMonthVials(g, rhythm.monthDays, padX, vialsTop, innerW, 188, light, isSig)
    curY = vialsTop + 206
  } else {
    curY += 32
  }

  /* Keep personal evidence and speculative labels inside the private reader. */
  if (portrait) {
    g.beginPath()
    g.moveTo(padX, curY)
    g.lineTo(W - padX, curY)
    g.lineWidth = 1.5
    g.strokeStyle = ruleCol
    g.stroke()
    g.textAlign = 'left'
    g.textBaseline = 'top'
    g.font = `400 24px ${FONT_SANS}`
    g.fillStyle = inkSoft
    g.fillText('我眼里的你', padX, curY + 26)
    g.font = `500 30px ${FONT_SANS}`
    g.fillStyle = inkMid
    const labels = portrait.tags.map(t => t.label).join('  /  ')
    g.fillText(labels, padX, curY + 84, innerW)
    g.fillStyle = inkHi
    g.font = `600 54px ${FONT_SERIF}`
    g.fillText(portrait.title, padX, curY + 150, innerW)
    curY += 256
  } else if (moments) {
    g.beginPath()
    g.moveTo(padX, curY)
    g.lineTo(W - padX, curY)
    g.lineWidth = 1.5
    g.strokeStyle = ruleCol
    g.stroke()
    curY += 26

    g.textAlign = 'left'
    g.textBaseline = 'top'
    g.font = `400 24px ${FONT_SANS}`
    g.fillStyle = inkSoft
    g.fillText('记忆里的几个瞬间', padX, curY)
    curY += 42

    const { items } = moments
    const cols = items.length === 4 ? 2 : 1
    const gapX = 22
    const gapY = 18
    const cellW = (innerW - gapX * (cols - 1)) / cols
    const cellH = items.length === 3 ? 50 : 82

    items.forEach((item, idx) => {
      const col = idx % cols
      const row = Math.floor(idx / cols)
      const cx = padX + col * (cellW + gapX)
      const cy = curY + row * (cellH + gapY)

      // Airy architectural card tile
      g.beginPath()
      g.roundRect(cx, cy, cellW, cellH, 14)
      g.fillStyle = light ? 'rgba(24,22,18,0.036)' : 'rgba(255,255,255,0.036)'
      g.fill()
      g.lineWidth = 1.3
      g.strokeStyle = light ? 'rgba(24,22,18,0.11)' : 'rgba(255,255,255,0.10)'
      g.stroke()

      // Small accent index number (01..04)
      g.font = `600 22px ${FONT_DISPLAY}`
      g.fillStyle = accent
      g.textAlign = 'left'
      g.textBaseline = 'middle'
      g.fillText(String(idx + 1).padStart(2, '0'), cx + 22, cy + cellH / 2 + 1)

      g.font = `500 30px ${FONT_SANS}`
      g.fillStyle = inkHi
      drawTruncatedText(g, item.phrase, cx + 66, cy + cellH / 2 + 1, cellW - 86)
    })

    const rows = Math.ceil(items.length / cols)
    curY += rows * cellH + (rows - 1) * gapY + 28
  }

  /* ---- ZONE 4: LEICA SPEC-PLATE MEMORY STAMPS ---- */
  const facts: Array<{ label: string; hero: string; unit?: string; sub?: string }> = []
  if (clock) {
    const peakHours = getPeakHours(clock.hours)
    const hourStr = formatPeakHoursLabel(peakHours)
    if (peakHours.length === 1) {
      const h = peakHours[0]
      const range = [h, h + 1].map(n => String(n).padStart(2, '0') + ':00').join('–')
      facts.push({ label: '消息最多的时段', hero: range, sub: `${clock.hours[h]} 条消息` })
    } else {
      facts.push({ label: '消息最多的时段', hero: hourStr })
    }
    if (clock.night.days > 0 && clock.night.latest) {
      facts.push({
        label: '深夜亮灯',
        hero: String(clock.night.days),
        unit: '夜',
        sub: `最晚 ${clock.night.latest.time}`,
      })
    }
  }
  if (deepest && facts.length < 3) {
    facts.push({
      label: '反复推敲',
      hero: String(deepest.rounds),
      unit: '次跟进',
      sub: deepest.date ?? deepest.topic,
    })
  }

  if (facts.length > 0 && curY < H - 220) {
    const bandY = Math.min(curY, H - 294)
    g.beginPath()
    g.moveTo(padX, bandY)
    g.lineTo(W - padX, bandY)
    g.lineWidth = 1.5
    g.strokeStyle = ruleCol
    g.stroke()

    const count = Math.min(facts.length, 3)
    const colW = innerW / count
    facts.slice(0, count).forEach((f, idx) => {
      const fx = padX + idx * colW + (idx > 0 ? 28 : 0)

      if (idx > 0) {
        g.beginPath()
        g.moveTo(padX + idx * colW, bandY + 22)
        g.lineTo(padX + idx * colW, bandY + 134)
        g.lineWidth = 1.2
        g.strokeStyle = ruleCol
        g.stroke()
      }

      g.textAlign = 'left'
      g.textBaseline = 'top'
      g.font = `400 23px ${FONT_SANS}`
      g.fillStyle = inkSoft
      g.fillText(f.label, fx, bandY + 20)

      const isNumericHero = /^[0-9:.\s–-]+$/.test(f.hero)
      g.font = isNumericHero ? `600 46px ${FONT_DISPLAY}` : `500 34px ${FONT_SANS}`
      g.fillStyle = inkHi
      g.fillText(f.hero, fx, bandY + 54, colW - 36)

      if (f.unit) {
        const hw = g.measureText(f.hero).width
        g.font = `400 25px ${FONT_SANS}`
        g.fillStyle = inkMid
        g.fillText(f.unit, fx + hw + 8, bandY + 70)
      }

      if (f.sub) {
        g.font = `400 23px ${FONT_SANS}`
        g.fillStyle = inkMid
        drawTruncatedText(g, f.sub, fx, bandY + 112, colW - 36)
      }
    })
  }

  drawEditorialFooter(g, W, H, padX, capsule.year, light)
}

function renderQuotePoster(
  g: CanvasRenderingContext2D,
  capsule: Capsule,
  slide: PosterSlide,
  style: CapsuleStyle,
): void {
  const W = 1080
  const H = 1440
  const padX = 88
  const light = slide.light
  const isSig = style === 'signal'
  const recipient = getRecipientName(capsule)
  const rhythm = capsule.chapters.find((c): c is Extract<Chapter, { type: 'rhythm' }> => c.type === 'rhythm')

  drawPosterSubstrate(g, W, H, light, isSig, 'quote')

  const numBadge =
    slide.indexNum && slide.totalQuotes
      ? `EXCERPT ${String(slide.indexNum).padStart(2, '0')} / ${String(slide.totalQuotes).padStart(2, '0')}`
      : `ARCHIVE ${capsule.year}`
  drawEditorialHeader(g, W, padX, numBadge, light)

  const inkHi = light ? '#14171F' : '#FFFFFF'
  const inkMid = light ? '#5D574E' : '#A6B1C4'
  const inkSoft = light ? '#878074' : '#737E92'
  const accent = light ? '#9A6842' : isSig ? '#8CF0D5' : 'rgba(255,255,255,0.58)'

  /* ---- UPPER OPTICAL SCULPTURE FOCAL ZONE ---- */
  const capCx = W / 2
  const capCy = 412
  drawCapsuleSealRing(g, capCx, capCy, 196, light, isSig)

  if (light) {
    drawPaperInkCapsule(g, capCx, capCy + 6, 1.44, -24, String(capsule.year))
  } else {
    drawHeroCapsule(g, {
      cx: capCx,
      cy: capCy + 6,
      scale: 1.44,
      angleDeg: -24,
      gap: 0,
      showYear: true,
      yearText: String(capsule.year),
      withShadow: true,
      style,
      phase: 0.2,
    })
  }

  /* ---- EDITORIAL PULL-QUOTE ZONE ---- */
  // Restrained typographic opening quotation mark above the prose
  g.font = `400 104px ${FONT_SERIF}`
  g.fillStyle = light ? 'rgba(154,104,66,0.28)' : isSig ? 'rgba(140,240,213,0.28)' : 'rgba(255,255,255,0.22)'
  g.textAlign = 'center'
  g.textBaseline = 'top'
  g.fillText('“', W / 2, 668)

  // Adaptive editorial serif sizing based on quote length
  const charLen = [...slide.text].length
  const fontSize = charLen <= 18 ? 66 : charLen <= 34 ? 58 : 48
  const lineH = Math.round(fontSize * 1.64)
  g.font = `400 ${fontSize}px ${FONT_SERIF}`
  const lines = wrapPoeticQuote(g, slide.text, W - padX * 2 - 44)

  const blockCenterY = 890
  const startY = blockCenterY - ((lines.length - 1) * lineH) / 2
  g.fillStyle = inkHi
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach((line, idx) => {
    drawTrackedText(g, line, W / 2, startY + idx * lineH, 2.2, 'center', true)
  })

  /* ---- PERSONALIZED SPECIMEN ATTRIBUTION ---- */
  const attrTop = Math.max(1078, startY + (lines.length - 1) * lineH + 92)
  g.fillStyle = accent
  g.fillRect(W / 2 - 26, attrTop, 52, 2.5)

  const who = recipient === '你' ? `${capsule.year} 年度回响` : `${recipient}的 ${capsule.year} 年度回响`
  const subMeta = rhythm ? `${who}  ·  相伴 ${rhythm.activeDays} 天` : who
  g.font = `400 26px ${FONT_SANS}`
  g.fillStyle = inkMid
  g.textAlign = 'center'
  g.textBaseline = 'top'
  g.fillText(subMeta, W / 2, attrTop + 26)

  if (capsule.observed) {
    g.font = `400 21px ${FONT_DISPLAY}`
    g.fillStyle = inkSoft
    drawTrackedText(
      g,
      `${capsule.observed.first.replaceAll('-', '.')} — ${capsule.observed.last.replaceAll('-', '.')}`,
      W / 2,
      attrTop + 70,
      2.6,
      'center',
    )
  }

  drawEditorialFooter(g, W, H, padX, capsule.year, light)
}

/**
 * Renders a crisp 1080 × 1440 (3:4) PNG poster (Darkroom Overview, Ivory Cotton Paper Overview, or Literary Quote Print).
 */
export function renderPosterCanvas(
  canvas: HTMLCanvasElement,
  capsule: Capsule,
  slide: PosterSlide,
  style: CapsuleStyle,
): void {
  const W = 1080
  const H = 1440
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')!

  if (slide.kind === 'overview-dark') {
    renderOverviewPoster(g, capsule, false, style)
  } else if (slide.kind === 'overview-light') {
    renderOverviewPoster(g, capsule, true, style)
  } else {
    renderQuotePoster(g, capsule, slide, style)
  }
}

export type ExportOutcome = 'shared' | 'downloaded' | 'wechat-longpress' | 'cancelled'

function isAppleMobileDevice(): boolean {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  // iPadOS 13+ reports Macintosh UA alongside multi-touch pointer support
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true
  return false
}

function triggerDirectDownload(href: string, filename: string, revokeAfter: boolean): void {
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  if (revokeAfter) {
    setTimeout(() => URL.revokeObjectURL(href), 2000)
  }
}

export async function exportPosterPng(
  canvas: HTMLCanvasElement,
  filename: string,
): Promise<ExportOutcome> {
  // WeChat built-in browser blocks Web Share files & blob downloads; guide native long-press on <img>
  if (/MicroMessenger/i.test(navigator.userAgent)) {
    return 'wechat-longpress'
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))

  // On iOS/iPadOS Safari, invoke native Share Sheet so users get 1-tap "存储图像" directly to Photos.
  // On Desktop (macOS/Windows/Linux) and Android Chrome, trigger direct PNG file download immediately.
  if (blob && isAppleMobileDevice()) {
    try {
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: filename })
        return 'shared'
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }

  if (blob) {
    triggerDirectDownload(URL.createObjectURL(blob), filename, true)
    return 'downloaded'
  }

  // Fallback to data URL if toBlob was unavailable
  const dataUrl = canvas.toDataURL('image/png')
  if (!dataUrl) return 'cancelled'
  triggerDirectDownload(dataUrl, filename, false)
  return 'downloaded'
}
