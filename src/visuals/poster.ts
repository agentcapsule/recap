import { AUTHOR_NAME, SEAL_PRESET } from '../config/presets'
import type { CapsuleStyle } from '../config/theme'
import type { Capsule } from '../model'
import { drawHeroCapsule } from './capsule-hero'

export interface PosterSlide {
  kind: 'cover' | 'quote'
  text: string
  label: string
}

export function buildPosterSlides(capsule: Capsule): PosterSlide[] {
  const slides: PosterSlide[] = [
    {
      kind: 'cover',
      text: SEAL_PRESET.defaultPosterTitle(capsule.year),
      label: '封面海报',
    },
  ]
  for (const [idx, quote] of (capsule.posters ?? []).entries()) {
    slides.push({
      kind: 'quote',
      text: quote,
      label: `摘录 ${idx + 1}`,
    })
  }
  return slides
}

function wrapChineseLines(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const rawLine of text.split('\n')) {
    let cur = ''
    for (const ch of rawLine) {
      if (g.measureText(cur + ch).width > maxWidth && cur.length > 0) {
        lines.push(cur)
        cur = ch
      } else {
        cur += ch
      }
    }
    if (cur) lines.push(cur)
  }
  return lines
}

/**
 * Renders a crisp 1080 × 1440 (3:4) obsidian optical-capsule PNG poster.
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

  // 1. Obsidian darkroom background
  const bg = g.createLinearGradient(0, 0, W * 0.2, H)
  bg.addColorStop(0, '#0F131B')
  bg.addColorStop(0.54, '#090B10')
  bg.addColorStop(1, '#050609')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)

  // Soft overhead studio light
  const glow = g.createRadialGradient(W / 2, H * 0.28, 40, W / 2, H * 0.34, 620)
  glow.addColorStop(0, style === 'signal' ? 'rgba(140,240,213,0.11)' : 'rgba(255,255,255,0.075)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)

  // Subtle precision dot matrix
  g.fillStyle = 'rgba(255,255,255,0.035)'
  for (let y = 96; y < H - 96; y += 36) {
    for (let x = 96; x < W - 96; x += 36) {
      g.fillRect(x, y, 2, 2)
    }
  }

  // Hairline inner frame
  g.strokeStyle = 'rgba(255,255,255,0.11)'
  g.lineWidth = 2
  g.strokeRect(52, 52, W - 104, H - 104)

  // Top header
  g.fillStyle = 'rgba(255,255,255,0.48)'
  g.font = '400 26px "JetBrains Mono","SF Mono",monospace'
  g.textAlign = 'left'
  g.textBaseline = 'top'
  g.fillText(AUTHOR_NAME.toUpperCase(), 96, 102)
  g.textAlign = 'right'
  g.fillText(String(capsule.year), W - 96, 102)

  if (slide.kind === 'cover') {
    // Large hero capsule centered
    drawHeroCapsule(g, {
      cx: W / 2,
      cy: H * 0.45,
      scale: 2.35,
      angleDeg: -24,
      gap: 0,
      showYear: true,
      yearText: String(capsule.year),
      withShadow: true,
      style,
      phase: 0.2,
    })

    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#F5F7FC'
    g.font = '400 62px "Hiragino Sans GB","PingFang SC","Noto Sans SC",sans-serif'
    g.fillText(slide.text, W / 2, H * 0.74)

    g.fillStyle = 'rgba(159,170,184,0.85)'
    g.font = '300 30px "Hiragino Sans GB","PingFang SC","Noto Sans SC",sans-serif'
    g.fillText(SEAL_PRESET.closingQuote(capsule.year), W / 2, H * 0.81)
  } else {
    // Compact capsule above, luminous quote centered in lower-mid stage
    drawHeroCapsule(g, {
      cx: W / 2,
      cy: H * 0.31,
      scale: 1.52,
      angleDeg: -22,
      gap: 0,
      showYear: true,
      yearText: String(capsule.year),
      withShadow: true,
      style,
      phase: 0.2,
    })

    // Subtle hairline separator bar
    g.fillStyle = style === 'signal' ? 'rgba(140,240,213,0.75)' : 'rgba(255,255,255,0.55)'
    g.fillRect(W / 2 - 28, H * 0.49, 56, 3)

    g.font = '400 54px "Hiragino Sans GB","PingFang SC","Noto Sans SC",sans-serif'
    const lines = wrapChineseLines(g, slide.text, W - 240)
    const lineH = 88
    const startY = H * 0.59 - ((lines.length - 1) * lineH) / 2
    g.fillStyle = '#FFFFFF'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    lines.forEach((line, idx) => {
      g.fillText(line, W / 2, startY + idx * lineH)
    })
  }

  // Footer
  g.fillStyle = 'rgba(255,255,255,0.34)'
  g.font = '400 22px "JetBrains Mono","SF Mono",monospace'
  g.textAlign = 'left'
  g.textBaseline = 'bottom'
  g.fillText(`${capsule.year} · CAPSULE`, 96, H - 96)
  g.textAlign = 'right'
  g.fillText('agent-capsule.ai', W - 96, H - 96)
}

export async function exportPosterPng(
  canvas: HTMLCanvasElement,
  filename: string,
): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return

  // Try native file sharing when supported on mobile browsers
  try {
    const file = new File([blob], filename, { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] }) && navigator.share) {
      await navigator.share({ files: [file], title: filename })
      return
    }
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
