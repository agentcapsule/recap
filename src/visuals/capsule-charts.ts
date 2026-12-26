import type { CapsuleStyle } from '../config/theme'
import { getPeakHours, getPeakMonths, type Capsule } from '../model'
import { setupHiDpiCanvas } from './capsule-hero'

/**
 * P02 · Dynamic 12-Month Optical Capsule Vials
 * Distinguishes unobserved months (null -> faint dashed capsule outline),
 * observed zero months (0 -> subtle baseline dot), normal active months, and peak month(s).
 */
export function animateMonthlyVials(
  canvas: HTMLCanvasElement,
  monthDays: readonly (number | null)[],
  style: CapsuleStyle,
  reduced: boolean,
  onRaf: (id: number) => void,
): void {
  const W = Math.max(240, Math.round(canvas.clientWidth || 354))
  const H = Math.max(136, Math.round(canvas.clientHeight || 228))
  const g = setupHiDpiCanvas(canvas, W, H)
  const start = performance.now()
  const baseY = H - 24
  const isSig = style === 'signal'
  const peaks = new Set(getPeakMonths(monthDays))
  const maxV = Math.max(1, ...monthDays.map((v) => v ?? 0))

  function frame(now: number): void {
    const elapsed = reduced ? 2000 : now - start
    g.clearRect(0, 0, W, H)

    const padX = Math.max(10, Math.round(W * 0.038))
    const step = (W - padX * 2) / 12
    const colW = Math.min(18, Math.max(11, Math.round(step * 0.56)))

    // Soft halo behind peak month(s)
    peaks.forEach((m) => {
      const peakX = padX + (m - 1) * step + step / 2
      const halo = g.createRadialGradient(peakX, baseY - 82, 6, peakX, baseY - 82, 92)
      halo.addColorStop(0, isSig ? 'rgba(140,240,213,0.18)' : 'rgba(255,255,255,0.13)')
      halo.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = halo
      g.fillRect(0, 0, W, H)
    })

    // Horizon hairline
    const lineGr = g.createLinearGradient(10, baseY, W - 10, baseY)
    lineGr.addColorStop(0, 'rgba(255,255,255,0)')
    lineGr.addColorStop(0.15, 'rgba(255,255,255,0.22)')
    lineGr.addColorStop(0.85, 'rgba(255,255,255,0.22)')
    lineGr.addColorStop(1, 'rgba(255,255,255,0)')
    g.beginPath()
    g.moveTo(10, baseY)
    g.lineTo(W - 10, baseY)
    g.strokeStyle = lineGr
    g.lineWidth = 1
    g.stroke()

    let done = true
    monthDays.forEach((val, idx) => {
      const x = padX + idx * step + (step - colW) / 2
      const delay = idx * 54
      const tRaw = Math.max(0, Math.min(1, (elapsed - delay) / 820))
      if (tRaw < 1) done = false
      const ease = 1 - Math.pow(1 - tRaw, 3)

      // Unobserved month: delicate dashed empty capsule frame
      if (val === null) {
        const ghostH = 26
        g.save()
        g.globalAlpha = 0.28 * ease
        g.setLineDash([2.5, 3])
        g.beginPath()
        g.roundRect(x, baseY - ghostH, colW, ghostH, colW / 2)
        g.strokeStyle = 'rgba(255,255,255,0.34)'
        g.lineWidth = 0.8
        g.stroke()
        g.restore()
        return
      }

      // Observed zero active days: tiny quiet floor mark
      if (val === 0) {
        g.save()
        g.globalAlpha = 0.45 * ease
        g.beginPath()
        g.arc(x + colW / 2, baseY - 5, 2.2, 0, Math.PI * 2)
        g.fillStyle = 'rgba(255,255,255,0.38)'
        g.fill()
        g.restore()
        return
      }

      const fullH = Math.max(22, (val / maxV) * (baseY - 34))
      const h = fullH * ease
      const y = baseY - h
      const isPeak = peaks.has(idx + 1)
      if (h < 3) return

      // Ground reflection
      const refH = Math.min(18, h * 0.2)
      const refGr = g.createLinearGradient(0, baseY + 1, 0, baseY + 1 + refH)
      refGr.addColorStop(
        0,
        isPeak
          ? isSig
            ? 'rgba(140,240,213,0.24)'
            : 'rgba(255,255,255,0.22)'
          : 'rgba(255,255,255,0.08)',
      )
      refGr.addColorStop(1, 'rgba(0,0,0,0)')
      g.beginPath()
      g.roundRect(x + 1, baseY + 1.5, colW - 2, refH, [3, 3, colW / 2, colW / 2])
      g.fillStyle = refGr
      g.fill()

      // Vial body
      g.save()
      g.beginPath()
      g.roundRect(x, y, colW, h, colW / 2)
      const gr = g.createLinearGradient(x, y, x, y + h)
      if (isPeak) {
        if (isSig) {
          gr.addColorStop(0, '#A5F7DF')
          gr.addColorStop(1, '#2D9E88')
        } else {
          gr.addColorStop(0, '#FFFFFF')
          gr.addColorStop(0.55, 'rgba(235,240,248,0.84)')
          gr.addColorStop(1, 'rgba(162,172,190,0.58)')
        }
      } else {
        gr.addColorStop(0, 'rgba(255,255,255,0.18)')
        gr.addColorStop(0.5, 'rgba(255,255,255,0.07)')
        gr.addColorStop(1, 'rgba(255,255,255,0.14)')
      }
      g.fillStyle = gr
      g.fill()
      g.clip()

      for (let ry = y + 7; ry < y + h - 4; ry += 7.5) {
        g.beginPath()
        g.moveTo(x + 2, ry)
        g.lineTo(x + colW - 2, ry)
        g.lineWidth = 0.6
        g.strokeStyle = isPeak ? 'rgba(10,14,22,0.22)' : 'rgba(255,255,255,0.16)'
        g.stroke()
      }
      g.restore()

      // Fresnel rim
      g.beginPath()
      g.roundRect(x, y, colW, h, colW / 2)
      g.lineWidth = isPeak ? 1.1 : 0.8
      g.strokeStyle = isPeak ? (isSig ? '#B8FBE8' : '#FFFFFF') : 'rgba(255,255,255,0.34)'
      g.stroke()

      // Peak day count label
      if (isPeak && ease > 0.7) {
        g.save()
        g.globalAlpha = (ease - 0.7) / 0.3
        g.fillStyle = isSig ? '#8CF0D5' : '#FFFFFF'
        g.font = '500 10px "Hiragino Sans GB","PingFang SC",sans-serif'
        g.textAlign = 'center'
        g.fillText(`${val}天`, x + colW / 2, y - 8)
        g.restore()
      }
    })

    if (!done) onRaf(requestAnimationFrame(frame))
  }
  onRaf(requestAnimationFrame(frame))
}

/**
 * P04 · 24-Hour Optical Radial Clock Dial
 * 00:00 at top, clockwise to 23:00; highlights peak hour(s) and 00:00–05:00 midnight arc.
 */
export function animateClockDial(
  canvas: HTMLCanvasElement,
  hours: readonly number[],
  nightDays: number,
  style: CapsuleStyle,
  reduced: boolean,
  onRaf: (id: number) => void,
): void {
  const S = Math.max(148, Math.round(canvas.clientWidth || 256))
  const k = S / 256
  const W = S
  const H = S
  const g = setupHiDpiCanvas(canvas, W, H)
  const cx = W / 2
  const cy = H / 2
  const innerR = 54 * k
  const maxBar = 46 * k
  const isSig = style === 'signal'
  const peaks = new Set(getPeakHours(hours))
  const maxV = Math.max(1, ...hours)
  const start = performance.now()

  function frame(now: number): void {
    const elapsed = reduced ? 2000 : now - start
    const progress = Math.min(1, elapsed / 1150)
    const ease = 1 - Math.pow(1 - progress, 3)
    g.clearRect(0, 0, W, H)

    // Subtle midnight glow (00:00 -> 05:00 arc) when night activity exists
    if (nightDays > 0) {
      const a0 = -Math.PI / 2 - (Math.PI / 24)
      const a1 = -Math.PI / 2 + (5 / 24) * Math.PI * 2 - (Math.PI / 24)
      g.save()
      g.beginPath()
      g.arc(cx, cy, innerR + 18 * k, a0, a1)
      g.strokeStyle = `rgba(228,118,90,${0.22 * ease})`
      g.lineWidth = 22 * k
      g.lineCap = 'round'
      g.stroke()
      g.restore()
    }

    // Concentric optical guide rings
    for (const [r, alpha] of [
      [innerR - 4 * k, 0.24],
      [innerR + maxBar * 0.52, 0.08],
      [innerR + maxBar + 4 * k, 0.12],
    ] as const) {
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.lineWidth = r === innerR - 4 * k ? 1 : 0.65
      g.strokeStyle = `rgba(255,255,255,${alpha})`
      g.stroke()
    }

    // 24 radial capsule bars
    hours.forEach((val, h) => {
      const angle = -Math.PI / 2 + (h / 24) * Math.PI * 2
      const delay = h * 24
      const tRaw = Math.max(0, Math.min(1, (elapsed - delay) / 720))
      const e = 1 - Math.pow(1 - tRaw, 3)
      const isPeak = peaks.has(h)
      const isNight = h < 5
      const len = val === 0 ? 4 * k : Math.max(8 * k, (val / maxV) * maxBar) * e

      const x0 = cx + Math.cos(angle) * innerR
      const y0 = cy + Math.sin(angle) * innerR
      const x1 = cx + Math.cos(angle) * (innerR + len)
      const y1 = cy + Math.sin(angle) * (innerR + len)

      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.lineCap = 'round'
      g.lineWidth = (isPeak ? 6 : val === 0 ? 1.5 : 4.2) * Math.max(0.76, k)
      if (isPeak) {
        g.strokeStyle = isSig ? '#8CF0D5' : '#FFFFFF'
      } else if (isNight && val > 0) {
        g.strokeStyle = 'rgba(236,154,124,0.72)'
      } else if (val === 0) {
        g.strokeStyle = 'rgba(255,255,255,0.14)'
      } else {
        g.strokeStyle = 'rgba(255,255,255,0.34)'
      }
      g.stroke()
    })

    // Cardinal hour marks (00 / 06 / 12 / 18)
    g.save()
    g.font = `500 ${Math.max(8.5, 10 * k).toFixed(1)}px "JetBrains Mono","SF Mono",monospace`
    g.fillStyle = 'rgba(255,255,255,0.48)'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const labelR = innerR + maxBar + 16 * k
    ;[
      [0, '00'],
      [6, '06'],
      [12, '12'],
      [18, '18'],
    ].forEach(([h, txt]) => {
      const a = -Math.PI / 2 + ((h as number) / 24) * Math.PI * 2
      g.fillText(txt as string, cx + Math.cos(a) * labelR, cy + Math.sin(a) * labelR)
    })
    g.restore()

    // Center summary readout
    const primaryPeak = [...peaks][0]
    g.save()
    g.globalAlpha = ease
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = isSig ? '#A5F7DF' : '#FFFFFF'
    g.font = `300 ${Math.max(15, 22 * k).toFixed(1)}px "Avenir Next","Helvetica Neue",sans-serif`
    const peakText = primaryPeak !== undefined ? `${String(primaryPeak).padStart(2, '0')}:00` : '--:--'
    g.fillText(peakText, cx, cy - 6 * k)
    g.fillStyle = 'rgba(159,170,184,0.88)'
    g.font = `400 ${Math.max(9, 10.5 * k).toFixed(1)}px "Hiragino Sans GB","PingFang SC",sans-serif`
    g.fillText(nightDays > 0 ? `${nightDays} 个深夜` : '夜深常静', cx, cy + 15 * k)
    g.restore()

    if (progress < 1) onRaf(requestAnimationFrame(frame))
  }

  onRaf(requestAnimationFrame(frame))
}

/**
 * P05 · Attention Spectrum (3–4 Themes × 12 Months Optical Ribbons)
 */
export function animateSeasonsSpectrum(
  canvas: HTMLCanvasElement,
  series: readonly { name: string; months: readonly number[] }[],
  observed: Capsule['observed'],
  style: CapsuleStyle,
  reduced: boolean,
  onRaf: (id: number) => void,
): void {
  const rowH = 44
  const topPad = 24
  const W = Math.max(240, Math.round(canvas.clientWidth || 338))
  const H = topPad + series.length * rowH + 22
  const g = setupHiDpiCanvas(canvas, W, H)
  const start = performance.now()
  const isSig = style === 'signal'

  const padL = 8
  const padR = 8
  const colW = (W - padL - padR) / 12
  const firstM = observed ? Number(observed.first.slice(5, 7)) : 1
  const lastM = observed ? Number(observed.last.slice(5, 7)) : 12

  const palette = isSig
    ? [
        { fill: 'rgba(140,240,213,0.82)', rim: '#B8FBE8', glow: 'rgba(140,240,213,0.16)' },
        { fill: 'rgba(255,255,255,0.72)', rim: '#FFFFFF', glow: 'rgba(255,255,255,0.12)' },
        { fill: 'rgba(228,142,114,0.78)', rim: '#F7B49E', glow: 'rgba(228,142,114,0.14)' },
        { fill: 'rgba(176,196,228,0.68)', rim: '#D7E5FC', glow: 'rgba(176,196,228,0.12)' },
      ]
    : [
        { fill: 'rgba(255,255,255,0.84)', rim: '#FFFFFF', glow: 'rgba(255,255,255,0.14)' },
        { fill: 'rgba(198,212,232,0.62)', rim: 'rgba(232,240,252,0.88)', glow: 'rgba(200,216,238,0.10)' },
        { fill: 'rgba(228,142,114,0.76)', rim: '#F7B49E', glow: 'rgba(228,142,114,0.14)' },
        { fill: 'rgba(148,162,186,0.52)', rim: 'rgba(200,210,226,0.76)', glow: 'rgba(148,162,186,0.08)' },
      ]

  function frame(now: number): void {
    const elapsed = reduced ? 2000 : now - start
    const progress = Math.min(1, elapsed / 1050)
    const ease = 1 - Math.pow(1 - progress, 3)
    g.clearRect(0, 0, W, H)

    // Subtle vertical month gridlines
    for (let m = 0; m < 12; m++) {
      const mx = padL + m * colW + colW / 2
      const inRange = m + 1 >= firstM && m + 1 <= lastM
      g.beginPath()
      g.moveTo(mx, topPad)
      g.lineTo(mx, H - 20)
      g.lineWidth = m === 2 || m === 5 || m === 8 || m === 11 ? 0.8 : 0.45
      g.strokeStyle = inRange ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.025)'
      g.stroke()
    }

    // Seasonal top labels (冬 春 夏 秋 冬)
    g.save()
    g.font = '400 10px "Hiragino Sans GB","PingFang SC",sans-serif'
    g.fillStyle = 'rgba(159,170,184,0.7)'
    g.textAlign = 'center'
    ;[
      [0.5, '冬'],
      [3, '春'],
      [6, '夏'],
      [9, '秋'],
      [11, '冬'],
    ].forEach(([idx, label]) => {
      const x = padL + ((idx as number) + 0.5) * colW
      g.fillText(label as string, x, 12)
    })
    g.restore()

    // Series tracks
    series.forEach((s, rIdx) => {
      const cy = topPad + rIdx * rowH + 26
      const color = palette[rIdx % palette.length]
      const rowDelay = rIdx * 130
      const rowP = Math.max(0, Math.min(1, (elapsed - rowDelay) / 720))
      const rowEase = 1 - Math.pow(1 - rowP, 3)

      // Track label
      g.save()
      g.globalAlpha = 0.92 * rowEase
      g.font = '400 11.5px "Hiragino Sans GB","PingFang SC",sans-serif'
      g.fillStyle = '#E8EDF5'
      g.textAlign = 'left'
      g.fillText(s.name, padL + 2, cy - 13)
      g.restore()

      // Base hairline track
      g.beginPath()
      g.moveTo(padL + colW * 0.3, cy)
      g.lineTo(W - padR - colW * 0.3, cy)
      g.lineWidth = 1
      g.strokeStyle = 'rgba(255,255,255,0.09)'
      g.stroke()

      // Group contiguous active months into optical capsule spans
      const spans: [number, number][] = []
      for (const m of s.months) {
        const last = spans[spans.length - 1]
        if (last && m === last[1] + 1) last[1] = m
        else spans.push([m, m])
      }

      // Delicate bridge connecting returning spans
      if (spans.length > 1) {
        g.save()
        g.globalAlpha = 0.32 * rowEase
        g.setLineDash([3, 3])
        g.beginPath()
        for (let i = 0; i < spans.length - 1; i++) {
          const xStart = padL + (spans[i][1] - 0.5) * colW
          const xEnd = padL + (spans[i + 1][0] - 0.5) * colW
          g.moveTo(xStart, cy)
          g.lineTo(xEnd, cy)
        }
        g.strokeStyle = color.rim
        g.lineWidth = 1
        g.stroke()
        g.restore()
      }

      // Luminous capsule segments
      const pillH = 10
      spans.forEach(([mStart, mEnd]) => {
        const x0 = padL + (mStart - 1) * colW + 4
        const fullW = (mEnd - mStart + 1) * colW - 8
        const w = Math.max(pillH, fullW * rowEase)
        const y0 = cy - pillH / 2

        g.save()
        g.globalAlpha = rowEase
        g.shadowColor = color.glow
        g.shadowBlur = 10
        g.beginPath()
        g.roundRect(x0, y0, w, pillH, pillH / 2)
        g.fillStyle = color.fill
        g.fill()
        g.lineWidth = 0.8
        g.strokeStyle = color.rim
        g.stroke()
        g.restore()
      })
    })

    // Month numbers along bottom
    g.save()
    g.font = '400 9.5px "JetBrains Mono","SF Mono",monospace'
    g.textAlign = 'center'
    for (let m = 1; m <= 12; m++) {
      const inRange = m >= firstM && m <= lastM
      g.fillStyle = inRange ? 'rgba(159,170,184,0.72)' : 'rgba(159,170,184,0.22)'
      g.fillText(String(m), padL + (m - 0.5) * colW, H - 6)
    }
    g.restore()

    if (progress < 1) onRaf(requestAnimationFrame(frame))
  }

  onRaf(requestAnimationFrame(frame))
}

/**
 * Quiet Ambient Optical Capsule Accents for Narrative Chapters
 * Adds subtle visual distinction across P07–P12 without distracting from warm prose.
 */
export function renderAmbientCapsule(
  canvas: HTMLCanvasElement,
  variant: 'loop' | 'parted' | 'focus' | 'tilt' | 'ajar',
  style: CapsuleStyle,
): void {
  const W = 160
  const H = 64
  const g = setupHiDpiCanvas(canvas, W, H)
  g.clearRect(0, 0, W, H)
  const cx = W / 2
  const cy = H / 2
  const isSig = style === 'signal'
  const accent = isSig ? 'rgba(140,240,213,0.62)' : 'rgba(255,255,255,0.52)'
  const soft = 'rgba(255,255,255,0.16)'

  g.save()
  g.translate(cx, cy)

  if (variant === 'loop') {
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.ellipse(0, 0, 44 - i * 6, 15 - i * 1.6, -0.08 + i * 0.05, 0, Math.PI * 2)
      g.lineWidth = i === 0 ? 1.1 : 0.65
      g.strokeStyle = i === 0 ? accent : soft
      g.stroke()
    }
  } else if (variant === 'parted') {
    // Gently parted two halves representing growth across time
    const r = 13
    const body = 16
    const gap = 11
    g.strokeStyle = soft
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(-gap, -r)
    g.lineTo(-gap - body, -r)
    g.arc(-gap - body, 0, r, -Math.PI / 2, Math.PI / 2, true)
    g.lineTo(-gap, r)
    g.closePath()
    g.stroke()

    g.strokeStyle = accent
    g.lineWidth = 1.15
    g.beginPath()
    g.moveTo(gap, -r)
    g.lineTo(gap + body, -r)
    g.arc(gap + body, 0, r, -Math.PI / 2, Math.PI / 2, false)
    g.lineTo(gap, r)
    g.closePath()
    g.stroke()
  } else if (variant === 'focus') {
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.roundRect(-34 + i * 5, -13 + i * 2, 68 - i * 10, 26 - i * 4, 13)
      g.lineWidth = i === 0 ? 1.1 : 0.6
      g.strokeStyle = i === 0 ? accent : soft
      g.stroke()
    }
  } else if (variant === 'tilt') {
    g.rotate(-0.14)
    g.beginPath()
    g.roundRect(-38, -13, 76, 26, 13)
    g.lineWidth = 1.1
    g.strokeStyle = accent
    g.stroke()
    g.beginPath()
    g.moveTo(0, -13)
    g.lineTo(0, 13)
    g.strokeStyle = soft
    g.stroke()
  } else {
    // Ajar capsule with a whisper of warm dawn light pointing forward to next year
    const r = 12
    const warmRim = isSig ? accent : 'rgba(242,226,204,0.52)'
    g.strokeStyle = warmRim
    g.lineWidth = 1.1
    g.beginPath()
    g.roundRect(-42, -r, 34, r * 2, [r, 3, 3, r])
    g.stroke()
    g.beginPath()
    g.roundRect(10, -r, 34, r * 2, [3, r, r, 3])
    g.stroke()
    const glow = g.createRadialGradient(0, 0, 1, 0, 0, 20)
    glow.addColorStop(0, isSig ? 'rgba(140,240,213,0.45)' : 'rgba(248,226,192,0.42)')
    glow.addColorStop(1, 'rgba(248,226,192,0)')
    g.fillStyle = glow
    g.beginPath()
    g.arc(0, 0, 20, 0, Math.PI * 2)
    g.fill()
  }

  g.restore()
}

export function renderEndCapRings(canvas: HTMLCanvasElement): void {
  const g = setupHiDpiCanvas(canvas, 136, 136)
  g.clearRect(0, 0, 136, 136)
  for (let i = 0; i < 6; i++) {
    g.beginPath()
    g.arc(68, 68, 44 - i * 6.4, 0, Math.PI * 2)
    g.lineWidth = i === 0 ? 1.25 : 0.65
    g.strokeStyle = `rgba(255,238,214,${i === 0 ? 0.42 : 0.15})`
    g.stroke()
  }
}
