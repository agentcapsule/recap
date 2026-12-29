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
import { drawClockFace } from './capsule-charts'

export type PosterSlide = {
  edition: 'dark' | 'light'
  text: string
  label: string
  filenameSlug: string
} & (
  | { kind: 'overview' }
  | { kind: 'clock'; hours: number[]; night: Extract<Chapter, { type: 'clock' }>['night'] }
  | { kind: 'portrait'; labels: string[]; summary?: string }
  | { kind: 'quote'; indexNum: number; totalQuotes: number }
)

// Shared palette across the archive, clock, portrait and excerpts.
function posterColors(edition: PosterSlide['edition'], style: CapsuleStyle) {
  const signal = style === 'signal'
  return edition === 'light' ? {
    paper: ['#FBFEFD', '#EDF4F3', '#E1EBED'],
    inkHi: '#12232B', inkMid: '#374F58', inkSoft: '#506871', line: '#162F39',
    accent: signal ? '#076E62' : '#2B4857',
  } : {
    paper: ['#11151F', '#0A0C12', '#06070B'],
    inkHi: '#F8FAFF', inkMid: '#AAB4C6', inkSoft: '#8996A9', line: '#FFFFFF',
    accent: signal ? '#8CF0D5' : '#F8FAFF',
  }
}

type PosterColors = ReturnType<typeof posterColors>

function drawPosterCapsule(
  g: CanvasRenderingContext2D, cx: number, cy: number, scale: number,
  year: number, style: CapsuleStyle, edition: PosterSlide['edition'],
) {
  drawHeroCapsule(g, {
    cx, cy, scale, style, angleDeg: -24, gap: 0, phase: 0.2,
    showYear: true, yearText: String(year),
    lightSurface: edition === 'light',
    shadowAlpha: edition === 'light' ? .46 : 1,
  })
}

const FONT_DISPLAY = '"Space Grotesk","Avenir Next","Helvetica Neue",sans-serif'
const FONT_SERIF = '"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",Georgia,serif'
const FONT_SANS = '"PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif'

export function buildPosterSlides(capsule: Capsule): PosterSlide[] {
  const title = SEAL_PRESET.defaultPosterTitle(capsule.year)
  const quotes = capsule.posters ?? []
  const clock = capsule.chapters.find(ch => ch.type === 'clock')
  const slides: PosterSlide[] = []
  const nextEdition = (): PosterSlide['edition'] => slides.length % 2 === 0 ? 'dark' : 'light'
  if (!clock || capsule.chapters.some(ch => ch.type === 'rhythm')) {
    slides.push({
      kind: 'overview',
      edition: nextEdition(),
      text: title,
      label: '年度全景',
      filenameSlug: 'overview-dark',
    })
  }
  if (clock) {
    slides.push({
      kind: 'clock',
      edition: nextEdition(),
      text: '聊天生物钟',
      label: '聊天生物钟',
      hours: clock.hours,
      night: clock.night,
      filenameSlug: 'clock',
    })
  }
  const portrait = capsule.chapters.find(ch => ch.type === 'portrait')
  if (portrait) {
    // Only pass shareable text to the poster, never tag evidence or the MBTI guess.
    slides.push({
      kind: 'portrait',
      edition: nextEdition(),
      text: portrait.title,
      labels: portrait.tags.map(tag => tag.label),
      summary: portrait.summary,
      label: '年度画像',
      filenameSlug: 'portrait',
    })
  }
  quotes.forEach((quote, idx) => {
    slides.push({
      kind: 'quote',
      edition: nextEdition(),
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
 * a glass surface, ambient lighting,
 * subtle tilted orbital arcs, and crisp L-shaped print registration corners.
 */
function drawPosterSubstrate(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  { paper, line, accent }: PosterColors,
  variant: 'overview' | 'quote',
): void {
  const bg = g.createLinearGradient(0, 0, W * 0.22, H)
  bg.addColorStop(0, paper[0])
  bg.addColorStop(0.52, paper[1])
  bg.addColorStop(1, paper[2])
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
  glow.addColorStop(0, accent + '20')
  glow.addColorStop(0.6, accent + '08')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)

  // Subtle darkroom optical dotgrid
  g.fillStyle = line + '07'
  for (let py = 72; py < H - 72; py += 32) {
    for (let px = 72; px < W - 72; px += 32) {
      g.fillRect(px, py, 2, 2)
    }
  }

  // Sweeping background architectural orbital arcs (subtle, poetic depth)
  g.save()
  const arcCol = line + '0f'
  const arcSoft = line + '0a'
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
  g.strokeStyle = line + '13'
  g.lineWidth = 1.5
  g.strokeRect(m, m, W - m * 2, H - m * 2)

  g.strokeStyle = line + '52'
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
  { line, accent }: PosterColors,
): void {
  g.save()
  g.translate(cx, cy)

  // Outer fine solid ring
  g.beginPath()
  g.arc(0, 0, radius, 0, Math.PI * 2)
  g.lineWidth = 1.3
  g.strokeStyle = line + '21'
  g.stroke()

  // Inner dashed calibration ring
  g.save()
  g.setLineDash([3, 9])
  g.beginPath()
  g.arc(0, 0, radius - 14, 0, Math.PI * 2)
  g.lineWidth = 1.1
  g.strokeStyle = accent + '47'
  g.stroke()
  g.restore()

  // 4 cardinal optical ticks
  g.strokeStyle = line + '57'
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
 * Miniature inline capsule emblem for the poster colophon.
 */
export function drawTinyCapsuleMark(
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
  { line, inkHi, inkSoft }: PosterColors,
): void {
  const ruleCol = line + '21'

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
  { line, inkMid, inkSoft }: PosterColors,
): void {
  const ruleCol = line + '21'

  g.beginPath()
  g.moveTo(padX, H - 118)
  g.lineTo(W - padX, H - 118)
  g.lineWidth = 1.5
  g.strokeStyle = ruleCol
  g.stroke()

  g.textBaseline = 'middle'
  const footY = H - 80

  drawTinyCapsuleMark(g, padX + 12, footY, inkMid)
  g.font = `600 25px ${FONT_DISPLAY}`
  g.fillStyle = inkMid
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
  { line, accent, inkSoft }: PosterColors,
): void {
  const peaks = new Set(getPeakMonths(monthDays))
  const maxV = Math.max(1, ...monthDays.map((v) => v ?? 0))
  const step = w / 12
  const barW = Math.min(28, step * 0.44)
  const baseY = y + h - 38
  const maxBarH = h - 78

  // Subtle horizontal reference gridline at 50%
  g.save()
  g.setLineDash([4, 8])
  g.beginPath()
  g.moveTo(x, baseY - maxBarH * 0.55)
  g.lineTo(x + w, baseY - maxBarH * 0.55)
  g.lineWidth = 1
  g.strokeStyle = line + '14'
  g.stroke()
  g.restore()

  // Crisp baseline
  g.beginPath()
  g.moveTo(x, baseY)
  g.lineTo(x + w, baseY)
  g.lineWidth = 1.6
  g.strokeStyle = line + '2e'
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
      g.strokeStyle = line + '2e'
      g.stroke()
      g.restore()
    } else if (val === 0) {
      g.beginPath()
      g.arc(cx, baseY - 7, 3.6, 0, Math.PI * 2)
      g.fillStyle = line + '42'
      g.fill()
    } else {
      const bh = Math.max(22, (val / maxV) * maxBarH)
      const by = baseY - bh
      g.beginPath()
      g.roundRect(bx, by, barW, bh, barW / 2)
      if (isPeak) {
        g.fillStyle = accent
      } else {
        g.fillStyle = line + '29'
      }
      g.fill()

      if (isPeak) {
        g.lineWidth = 1.6
        g.strokeStyle = accent
        g.stroke()

        // Crisp peak day callout above the first peak bar
        if (!peakAnnotated) {
          peakAnnotated = true
          const label = `${idx + 1}月 · ${val}天`
          g.font = `500 22px ${FONT_SANS}`
          g.fillStyle = accent
          g.textAlign = cx > x + w - 96 ? 'right' : cx < x + 96 ? 'left' : 'center'
          g.textBaseline = 'bottom'
          g.fillText(label, cx, by - 10)
        }
      }
    }

    // Crisp Space Grotesk month index
    g.font = `${isPeak ? '700' : '400'} 23px ${FONT_DISPLAY}`
    g.fillStyle = isPeak ? accent : inkSoft
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.fillText(String(idx + 1).padStart(2, '0'), cx, baseY + 12)
  })
}

function renderOverviewPoster(
  g: CanvasRenderingContext2D,
  capsule: Capsule,
  edition: PosterSlide['edition'],
  style: CapsuleStyle,
): void {
  const W = 1080
  const H = 1440
  const padX = 82
  const innerW = W - padX * 2
  const colors = posterColors(edition, style)
  const { inkHi, inkMid, inkSoft, accent, line } = colors
  const recipient = getRecipientName(capsule)

  const rhythm = capsule.chapters.find((c): c is Extract<Chapter, { type: 'rhythm' }> => c.type === 'rhythm')
  const moments = capsule.chapters.some(ch => ch.type === 'portrait')
    ? undefined
    : capsule.chapters.find(ch => ch.type === 'moments')
  const clock = capsule.chapters.find((c): c is Extract<Chapter, { type: 'clock' }> => c.type === 'clock')
  const deepest = capsule.chapters.find((c): c is Extract<Chapter, { type: 'deepest' }> => c.type === 'deepest')

  drawPosterSubstrate(g, W, H, colors, 'overview')
  drawEditorialHeader(g, W, padX, `ARCHIVE ${capsule.year}`, colors)

  const ruleCol = line + '1f'

  /* ---- ZONE 1: ASYMMETRIC EDITORIAL MASTHEAD + CALIBRATED CAPSULE SEAL ---- */
  const sealCx = W - padX - 144
  const sealCy = 264
  drawCapsuleSealRing(g, sealCx, sealCy, 136, colors)
  drawPosterCapsule(g, sealCx, sealCy + 4, 1.05, capsule.year, style, edition)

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

  const epigraph = SEAL_PRESET.closingQuote(capsule.year)
  g.font = `400 29px ${FONT_SERIF}`
  g.fillStyle = inkMid
  const epiLines = wrapChineseLines(g, epigraph, mastMaxW + 18)
  epiLines.slice(0, 2).forEach((line, i) => g.fillText(line, padX, 306 + i * 42))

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
    g.fillStyle = accent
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
    const chartHeight = moments ? 188 : 384
    drawMiniMonthVials(g, rhythm.monthDays, padX, vialsTop, innerW, chartHeight, colors)
    curY = vialsTop + chartHeight + (moments ? 18 : 42)
  } else {
    curY += 32
  }

  if (moments) {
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
      g.fillStyle = line + '09'
      g.fill()
      g.lineWidth = 1.3
      g.strokeStyle = line + '1a'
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

  const facts: PosterFact[] = []
  if (rhythm?.turns && rhythm.streak) {
    facts.push({ label: '全年发言', hero: String(rhythm.turns), unit: '条消息' })
  }
  if (clock?.busiestDay) {
    facts.push({
      label: '单日最多',
      hero: String(clock.busiestDay.turns),
      unit: '条消息',
      sub: clock.busiestDay.date,
    })
  }
  if (deepest) {
    facts.push({
      label: '反复推敲',
      hero: String(deepest.rounds),
      unit: '次跟进',
      sub: deepest.date ?? deepest.topic,
    })
  }

  if (facts.length && curY < H - 220)
    drawPosterFacts(g, facts, Math.min(curY, H - 294), colors)
  drawEditorialFooter(g, W, H, padX, capsule.year, colors)
}

type PosterFact = { label: string; hero: string; unit?: string; sub?: string }

function drawPosterFacts(
  g: CanvasRenderingContext2D,
  facts: PosterFact[],
  bandY: number,
  { inkHi, inkMid, inkSoft, line }: PosterColors,
) {
  const W = g.canvas.width
  const padX = 82
  const innerW = W - padX * 2
  const ruleCol = line + '1f'
  g.beginPath()
  g.moveTo(padX, bandY)
  g.lineTo(W - padX, bandY)
  g.lineWidth = 1.5
  g.strokeStyle = ruleCol
  g.stroke()

  const colW = innerW / facts.length
  facts.forEach((f, idx) => {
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
    const maxWidth = colW - 36
    let heroWidth = Math.min(g.measureText(f.hero).width, maxWidth)
    if (f.unit) {
      g.save()
      g.font = `400 25px ${FONT_SANS}`
      heroWidth = Math.min(heroWidth, maxWidth - g.measureText(f.unit).width - 8)
      g.restore()
    }
    g.fillText(f.hero, fx, bandY + 54, maxWidth > 0 ? heroWidth : undefined)

    if (f.unit) {
      g.font = `400 25px ${FONT_SANS}`
      g.fillStyle = inkMid
      g.fillText(f.unit, fx + heroWidth + 8, bandY + 70)
    }

    if (f.sub) {
      g.font = `400 23px ${FONT_SANS}`
      g.fillStyle = inkMid
      drawTruncatedText(g, f.sub, fx, bandY + 112, colW - 36)
    }
  })
}

function renderClockPoster(
  g: CanvasRenderingContext2D,
  capsule: Capsule,
  slide: Extract<PosterSlide, { kind: 'clock' }>,
  style: CapsuleStyle,
) {
  const W = 1080
  const H = 1440
  const padX = 82
  const { hours, night, edition } = slide
  const colors = posterColors(edition, style)
  const light = edition === 'light'
  const peaks = getPeakHours(hours)
  const peak = peaks[0]
  drawPosterSubstrate(g, W, H, colors, 'overview')
  drawEditorialHeader(g, W, padX, `24H / ${capsule.year}`, colors)
  drawCapsuleSealRing(g, W - 208, 260, 110, colors)
  drawPosterCapsule(g, W - 208, 264, .84, capsule.year, style, edition)
  g.textAlign = 'left'
  g.textBaseline = 'top'
  g.fillStyle = colors.inkMid
  g.font = `500 36px ${FONT_SANS}`
  drawTruncatedText(g, `${getRecipientName(capsule)}的 ${capsule.year}`, padX, 184, 630)
  g.fillStyle = colors.inkHi
  g.font = `600 76px ${FONT_SERIF}`
  g.fillText(slide.text, padX, 246)

  const size = 704
  g.save()
  g.translate((W - size) / 2, 368)
  drawClockFace(g, size, hours, night.days, [colors.accent, light ? '#3f8193' : '#86afec'], peak, 1, light)
  g.restore()

  const range = [peak, peak + 1].map(h => String(h).padStart(2, '0') + ':00').join('–')
  const facts: PosterFact[] = [
    {
      label: peaks.length === 1 ? '消息最多的时段' : '并列高峰',
      hero: peaks.length === 1 ? range : formatPeakHoursLabel(peaks),
      sub: `${peaks.length === 1 ? '' : '每小时各 '}${hours[peak]} 条消息`,
    },
    { label: '深夜聊天', hero: String(night.days), unit: '天', sub: '00:00–05:00' },
  ]
  if (night.latest) {
    facts.push({ label: '最晚的一条消息', hero: night.latest.time, sub: night.latest.date })
  }
  drawPosterFacts(g, facts, 1118, colors)
  drawEditorialFooter(g, W, H, padX, capsule.year, colors)
}

function renderPortraitPoster(
  g: CanvasRenderingContext2D,
  capsule: Capsule,
  slide: Extract<PosterSlide, { kind: 'portrait' }>,
  style: CapsuleStyle,
): void {
  const W = 1080
  const H = 1440
  const padX = 88
  const innerW = W - padX * 2
  const cx = W / 2
  const colors = posterColors(slide.edition, style)
  const { inkHi, inkMid, accent } = colors
  drawPosterSubstrate(g, W, H, colors, 'quote')
  drawEditorialHeader(g, W, padX, `PORTRAIT ${capsule.year}`, colors)

  const sealY = slide.summary ? 374 : 434
  drawCapsuleSealRing(g, cx, sealY, 180, colors)
  drawPosterCapsule(g, cx, sealY + 6, 1.36, capsule.year, style, slide.edition)

  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = accent
  g.font = `500 32px ${FONT_SANS}`
  g.fillText('我眼里的你', cx, sealY + 252)

  g.fillStyle = inkHi
  g.font = `600 88px ${FONT_SERIF}`
  const titleSize = Math.min(88, Math.floor(88 * innerW / g.measureText(slide.text).width))
  g.font = `600 ${titleSize}px ${FONT_SERIF}`
  g.fillText(slide.text, cx, sealY + 358, innerW)

  // Size the entire label row together, including the capsule-shaped outlines.
  const gap = 18
  const padding = 46
  g.font = `500 34px ${FONT_SANS}`
  const textWidth = slide.labels.reduce((sum, label) => sum + g.measureText(label).width, 0)
  const spacing = slide.labels.length * (padding + gap) - gap
  const labelSize = Math.min(34, Math.floor(34 * (innerW - spacing) / textWidth))
  g.font = `500 ${labelSize}px ${FONT_SANS}`
  const widths = slide.labels.map(label => g.measureText(label).width + padding)
  let x = (W - widths.reduce((sum, w) => sum + w, 0) - (widths.length - 1) * gap) / 2
  const labelY = sealY + 478
  slide.labels.forEach((label, i) => {
    const w = widths[i]
    g.beginPath()
    g.roundRect(x, labelY - 34, w, 68, 34)
    g.strokeStyle = accent + '66'
    g.lineWidth = 2
    g.stroke()
    g.fillStyle = accent
    g.fillText(label, x + w / 2, labelY)
    x += w + gap
  })

  if (slide.summary) {
    const summary = slide.summary.replace(/\s+/g, ' ')
    const size = summary.length > 60 ? 36 : summary.length > 34 ? 42 : 48
    g.font = `400 ${size}px ${FONT_SERIF}`
    const lines = wrapPoeticQuote(g, summary, innerW - 44)
    const lineHeight = Math.round(size * 1.6)
    const y = 1088 - (lines.length - 1) * lineHeight / 2
    g.fillStyle = inkMid
    lines.forEach((line, i) => g.fillText(line, cx, y + i * lineHeight, innerW))
  }

  drawEditorialFooter(g, W, H, padX, capsule.year, colors)
}

function renderQuotePoster(
  g: CanvasRenderingContext2D,
  capsule: Capsule,
  slide: Extract<PosterSlide, { kind: 'quote' }>,
  style: CapsuleStyle,
): void {
  const W = 1080
  const H = 1440
  const padX = 88
  const { edition } = slide
  const colors = posterColors(edition, style)
  const { inkHi, inkMid, inkSoft, accent } = colors
  const recipient = getRecipientName(capsule)
  const rhythm = capsule.chapters.find((c): c is Extract<Chapter, { type: 'rhythm' }> => c.type === 'rhythm')

  drawPosterSubstrate(g, W, H, colors, 'quote')

  const numBadge = `EXCERPT ${String(slide.indexNum).padStart(2, '0')} / ${String(slide.totalQuotes).padStart(2, '0')}`
  drawEditorialHeader(g, W, padX, numBadge, colors)


  /* ---- UPPER OPTICAL SCULPTURE FOCAL ZONE ---- */
  const capCx = W / 2
  const capCy = 412
  drawCapsuleSealRing(g, capCx, capCy, 196, colors)

  drawPosterCapsule(g, capCx, capCy + 6, 1.44, capsule.year, style, edition)

  /* ---- EDITORIAL PULL-QUOTE ZONE ---- */
  // Restrained typographic opening quotation mark above the prose
  g.font = `400 104px ${FONT_SERIF}`
  g.fillStyle = accent + '47'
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

  drawEditorialFooter(g, W, H, padX, capsule.year, colors)
}

/**
 * Renders a crisp 1080 × 1440 (3:4) PNG poster.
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

  if (slide.kind === 'overview') {
    renderOverviewPoster(g, capsule, slide.edition, style)
  } else if (slide.kind === 'clock') {
    renderClockPoster(g, capsule, slide, style)
  } else if (slide.kind === 'portrait') {
    renderPortraitPoster(g, capsule, slide, style)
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

export async function exportCanvasPng(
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
  if (!dataUrl.startsWith('data:image/png')) throw Error('无法生成图片')
  triggerDirectDownload(dataUrl, filename, false)
  return 'downloaded'
}
