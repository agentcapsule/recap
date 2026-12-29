import type { CapsuleStyle } from '../config/theme'
import { getPeakHours, getPeakMonths, type Capsule } from '../model'
import { setupHiDpiCanvas } from './capsule-hero'

// Read the same six-digit colors as the animated scene, once per chart render.
function chartColors(canvas: HTMLCanvasElement, style: CapsuleStyle): [string, string] {
  if (style !== 'signal') return ['#f2f6ff', '#9bacbd']
  const colors = getComputedStyle(canvas)
  return [
    colors.getPropertyValue('--prism').trim() || '#f2f6ff',
    colors.getPropertyValue('--glint').trim() || '#9bacbd',
  ]
}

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
  const [primary, secondary] = chartColors(canvas, style)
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
      halo.addColorStop(0, isSig ? primary + '2e' : 'rgba(255,255,255,0.13)')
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
            ? primary + '3d'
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
          gr.addColorStop(0, primary)
          gr.addColorStop(1, secondary + 'a8')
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
      g.strokeStyle = isPeak ? (isSig ? primary : '#FFFFFF') : 'rgba(255,255,255,0.34)'
      g.stroke()

      // Peak day count label
      if (isPeak && ease > 0.7) {
        g.save()
        g.globalAlpha = (ease - 0.7) / 0.3
        g.fillStyle = isSig ? primary : '#FFFFFF'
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

const turn = 2 * Math.PI
const hourAngle = turn / 24

export function clockHourAt(x: number, y: number): number | null {
  const distance = Math.hypot(x, y)
  if (distance < .35 || distance > 1.04) return null
  return (Math.round(Math.atan2(x, -y) / hourAngle) + 24) % 24
}

/** The face uses 300 design units regardless of the device pixel ratio. */
export function drawClockFace(
  g: CanvasRenderingContext2D, size: number, hours: readonly number[], nightDays: number,
  colors: readonly [string, string], selected: number, progress: number,
  lightSurface = false,
) {
  const [ice, violet] = colors
  const textColor = lightSurface ? '#12232b' : '#f4f7ff'
  const max = Math.max(1, ...hours)
  const ease = 1 - Math.pow(1 - progress, 3)
  g.save()
  g.translate(size / 2, size / 2)
  g.scale(size / 300, size / 300)

  function arc(radius: number, color: string | CanvasGradient, width: number, from = 0, to = turn) {
    g.beginPath()
    g.arc(0, 0, radius, from, to)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }

  const rim = g.createLinearGradient(-110, -110, 110, 110)
  rim.addColorStop(0, ice + 'bb')
  rim.addColorStop(.36, violet + '38')
  rim.addColorStop(.72, ice + '33')
  rim.addColorStop(1, violet + 'dd')
  const lens = g.createRadialGradient(0, 0, 34, 0, 0, 132)
  lens.addColorStop(0, lightSurface ? '#f1f8f7' : '#090c16')
  lens.addColorStop(.32, violet + '23')
  lens.addColorStop(.78, ice + '07')
  lens.addColorStop(1, '#080d1700')
  g.fillStyle = lens
  g.fillRect(-132, -132, 264, 264)
  arc(128, rim, 1)
  arc(94, ice + '1e', .85)
  arc(61, rim, 1.5)
  arc(55, ice + '33', .8)

  // Quarter-hour graduations and the independently marked midnight sector.
  for (let i = 0; i < 96; i++) {
    g.save()
    g.rotate(i * turn / 96)
    g.fillStyle = ice + (i % 4 === 0 ? 'b0' : '45')
    g.fillRect(-.65, -124, 1.3, i % 4 === 0 ? 6 : 2.5)
    g.restore()
  }
  g.lineCap = 'round'
  if (nightDays) {
    const start = -Math.PI / 2 - hourAngle / 2
    arc(115, violet + '42', 6, start, start + hourAngle * 5 * ease)
    arc(115, violet, 1.65, start, start + hourAngle * 5 * ease)
  }

  hours.forEach((value, hour) => {
    const peak = value === max
    const active = selected === hour
    const amount = value / max
    const t = Math.min(1, Math.max(0, (progress * 1.65 - hour * .028) / .98))
    const length = (value ? 9 + 36 * amount : 3) * (1 - (1 - t) ** 3)
    g.save()
    g.rotate(hour * hourAngle)
    const ink = g.createLinearGradient(0, -68, 0, -68 - length)
    ink.addColorStop(0, violet)
    ink.addColorStop(.82, ice)
    ink.addColorStop(1, active || peak ? (lightSurface ? '#06332f' : '#ffffff') : ice)
    g.beginPath()
    g.moveTo(0, -68)
    g.lineTo(0, -68 - length)
    g.globalAlpha = active || peak ? 1 : value ? .45 + amount * .48 : .2
    g.lineWidth = active ? 9 : peak ? 8 : value ? 5.5 : 2.5
    g.strokeStyle = value || active ? ink : ice
    if (active || peak) {
      g.shadowBlur = size * .045
      g.shadowColor = ice
    }
    if (t > 0) g.stroke()
    g.restore()
  })

  // A single scan on entry; the active sector stays still while reading.
  if (progress > 0 && progress < 1) {
    const sweep = -Math.PI / 2 + turn * progress
    g.globalAlpha = Math.sin(progress * Math.PI)
    arc(128, ice, 2.3, sweep - .72, sweep)
    for (let i = 0; i < 16; i++) {
      arc(90, ice + '0a', 47, sweep - .046 * i, sweep)
    }
  }
  g.globalAlpha = ease
  const a = -Math.PI / 2 + selected * hourAngle
  arc(128, ice, 3, a - .085, a + .085)
  arc(61, ice, 2.5, a - .13, a + .13)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '500 12px "Space Grotesk",monospace'
  for (let i = 0; i < 24; i += 3) {
    g.fillStyle = i % 6 === 0 ? textColor : ice + 'c0'
    g.fillText(String(i).padStart(2, '0'), Math.sin(i * hourAngle) * 140, -Math.cos(i * hourAngle) * 140)
  }
  g.fillStyle = textColor
  g.font = '600 27px "Space Grotesk",monospace'
  g.fillText(String(selected).padStart(2, '0') + ':00', 0, -8, 92)
  g.font = '500 13px "PingFang SC","Noto Sans SC",sans-serif'
  g.fillStyle = ice
  g.fillText(hours[selected].toLocaleString('zh-CN') + ' 条消息', 0, 16, 84)
  g.restore()
}

export function createClockDial(
  canvas: HTMLCanvasElement, hours: readonly number[], nightDays: number, onRaf: (id: number) => void,
) {
  const peak = getPeakHours(hours)[0] ?? 0
  let selected = peak
  let redraw: (() => void) | undefined
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'slider')
  canvas.setAttribute('aria-label', '每小时消息数')
  canvas.setAttribute('aria-valuemin', '0')
  canvas.setAttribute('aria-valuemax', '23')

  function select(hour: number) {
    selected = hour
    canvas.setAttribute('aria-valuenow', String(hour))
    canvas.setAttribute('aria-valuetext', hour + ' 点至 ' + (hour + 1) + ' 点，' + hours[hour] + ' 条消息')
    redraw?.()
  }
  function pick(event: MouseEvent) {
    const r = canvas.getBoundingClientRect()
    const hour = clockHourAt(2 * (event.clientX - r.left) / r.width - 1, 2 * (event.clientY - r.top) / r.height - 1)
    if (hour !== null && hour !== selected) select(hour)
  }
  canvas.onpointermove = e => { if (e.pointerType === 'mouse') pick(e) }
  canvas.onclick = pick
  canvas.onpointerleave = e => { if (e.pointerType === 'mouse') select(peak) }
  canvas.onblur = () => select(peak)
  canvas.onkeydown = e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') select(Math.max(0, selected - 1))
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') select(Math.min(23, selected + 1))
    else if (e.key === 'Home') select(0)
    else if (e.key === 'End') select(23)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (style: CapsuleStyle, reduced: boolean) => {
    const size = Math.max(148, Math.round(canvas.clientWidth || 244))
    const g = setupHiDpiCanvas(canvas, size, size)
    const colors = chartColors(canvas, style)
    const start = performance.now()
    let progress = reduced ? 1 : 0
    const draw = () => {
      g.clearRect(0, 0, size, size)
      drawClockFace(g, size, hours, nightDays, colors, selected, progress)
    }
    redraw = draw
    select(peak)
    function next(now: number) {
      if (redraw !== draw) return
      progress = Math.min(1, Math.max(0, (now - start) / 1350))
      draw()
      if (progress < 1) onRaf(requestAnimationFrame(next))
    }
    if (!reduced) onRaf(requestAnimationFrame(next))
  }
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
  const padL = 8
  const padR = 8
  const colW = (W - padL - padR) / 12
  const firstM = observed ? Number(observed.first.slice(5, 7)) : 1
  const lastM = observed ? Number(observed.last.slice(5, 7)) : 12

  const [primary, secondary] = chartColors(canvas, style)
  const palette = [
    { fill: primary + 'd4', rim: primary, glow: primary + '2a' },
    { fill: secondary + 'cc', rim: secondary, glow: secondary + '22' },
    { fill: primary + '7a', rim: primary, glow: primary + '14' },
    { fill: secondary + '76', rim: secondary, glow: secondary + '12' },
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
  const [primary] = chartColors(canvas, style)
  const accent = isSig ? primary + '9e' : 'rgba(255,255,255,0.52)'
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
    glow.addColorStop(0, isSig ? primary + '73' : 'rgba(248,226,192,0.42)')
    glow.addColorStop(1, 'rgba(248,226,192,0)')
    g.fillStyle = glow
    g.beginPath()
    g.arc(0, 0, 20, 0, Math.PI * 2)
    g.fill()
  }

  g.restore()
}

export function renderEndCapRings(canvas: HTMLCanvasElement, style: CapsuleStyle): void {
  const g = setupHiDpiCanvas(canvas, 136, 136)
  const rim = style === 'signal' ? chartColors(canvas, style)[0] : '#ffeed6'
  g.clearRect(0, 0, 136, 136)
  for (let i = 0; i < 6; i++) {
    g.beginPath()
    g.arc(68, 68, 44 - i * 6.4, 0, Math.PI * 2)
    g.lineWidth = i === 0 ? 1.25 : 0.65
    g.strokeStyle = rim + (i === 0 ? '6b' : '26')
    g.stroke()
  }
}
