import type { CapsuleStyle } from '../config/theme'

export interface HeroCapsuleOptions {
  cx: number
  cy: number
  scale?: number
  angleDeg?: number
  gap?: number
  showYear?: boolean
  yearText?: string
  withShadow?: boolean
  shadowAlpha?: number
  lightSurface?: boolean
  /** 1 = full optical capsule details (coils, lathe lines, seam, 2026), 0 = pure translucent empty shell */
  interiorAlpha?: number
  /** 0..1 luminous breath released from the center seam while unsealing */
  seamGlow?: number
  /** 0..1 overall opacity multiplier for smooth cross-fade handoff */
  globalAlpha?: number
  /** Optional custom width/height/radius in local unscaled pixels for smooth bubble compression morph */
  morphW?: number
  morphH?: number
  morphR?: number
  /** 0 = optical capsule rim, 1 = ChatGPT dark-tonal bubble fill & subtle rim */
  bubbleBlend?: number
  style?: CapsuleStyle
  phase?: number
  hoverBoost?: number
}

export function setupHiDpiCanvas(canvas: HTMLCanvasElement, w: number, h: number, maxDpr = 3): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 2, maxDpr)
  const targetW = Math.round(w * dpr)
  const targetH = Math.round(h * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

function traceHalfCapsule(g: CanvasRenderingContext2D, dir: -1 | 1, body: number, r: number, inset = 0): void {
  const rr = Math.max(2, r - inset)
  const bb = Math.max(0, body - inset * 0.12)
  g.beginPath()
  g.moveTo(dir * inset * 0.35, -rr)
  g.lineTo(dir * bb, -rr)
  g.arc(dir * bb, 0, rr, -Math.PI / 2, Math.PI / 2, dir < 0)
  g.lineTo(dir * inset * 0.35, rr)
  g.closePath()
}

function drawTrackedText(
  g: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  tracking: number,
): void {
  const chars = [...text]
  const widths = chars.map((ch) => g.measureText(ch).width)
  const totalW = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1)
  let x = cx - totalW / 2
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  chars.forEach((ch, idx) => {
    g.fillText(ch, x, cy)
    x += widths[idx] + tracking
  })
}

/**
 * Upgraded Luxury Optical-Wireframe Capsule Renderer with Continuous Morph Support
 * Supports both full Hero Optical Sculpture AND smooth sequential morph into an
 * empty frosted shell -> compressed ChatGPT dark-tonal message bubble!
 */
export function drawHeroCapsule(g: CanvasRenderingContext2D, opts: HeroCapsuleOptions): void {
  const {
    cx,
    cy,
    scale = 0.88,
    angleDeg = -24,
    gap = 0,
    showYear = true,
    yearText = '2026',
    withShadow = true,
    shadowAlpha = 1,
    interiorAlpha = 1,
    seamGlow = 0,
    globalAlpha = 1,
    morphW,
    morphH,
    morphR,
    bubbleBlend = 0,
    style = 'wireframe',
    phase = 0,
    hoverBoost = 0,
  } = opts

  if (globalAlpha <= 0.005) return

  const isSmoked = style === 'smoked'
  const isSignal = style === 'signal'
  const r = 64
  const body = 72
  const bob = Math.sin(phase) * 3.2 * shadowAlpha

  g.save()
  g.globalAlpha = globalAlpha

  /* 1. Multi-layer atmospheric grounding shadow & refracted glass caustic */
  if (withShadow && shadowAlpha > 0.01) {
    const shScale = 1 - bob * 0.015 + hoverBoost * 0.05
    g.save()
    g.globalAlpha = shadowAlpha

    g.save()
    g.translate(cx - 4 * scale, cy + 94 * scale)
    g.scale(1.42 * shScale, 0.22 * shScale)
    const ao = g.createRadialGradient(0, 0, 6, 0, 0, 118 * scale)
    ao.addColorStop(0, 'rgba(0,0,0,0.72)')
    ao.addColorStop(0.55, 'rgba(0,0,0,0.34)')
    ao.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = ao
    g.beginPath()
    g.arc(0, 0, 118 * scale, 0, Math.PI * 2)
    g.fill()
    g.restore()

    g.save()
    g.translate(cx + 34 * scale, cy + 88 * scale)
    g.scale(1.18 * shScale, 0.2 * shScale)
    const ca = g.createRadialGradient(0, 0, 4, 0, 0, 96 * scale)
    const caAlpha = 0.14 + hoverBoost * 0.09 + Math.sin(phase) * 0.02
    if (isSignal) {
      ca.addColorStop(0, `rgba(140,240,213,${caAlpha * 1.45})`)
      ca.addColorStop(0.5, `rgba(140,240,213,${caAlpha * 0.45})`)
    } else {
      ca.addColorStop(0, `rgba(255,255,255,${caAlpha})`)
      ca.addColorStop(0.5, `rgba(210,224,245,${caAlpha * 0.35})`)
    }
    ca.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = ca
    g.beginPath()
    g.arc(0, 0, 96 * scale, 0, Math.PI * 2)
    g.fill()
    g.restore()

    g.restore()
  }

  /* If morphing into compressed chat bubble (custom dimensions), draw pure unified shell */
  if (morphW !== undefined && morphH !== undefined && morphR !== undefined) {
    g.save()
    g.translate(cx, cy)
    g.rotate((angleDeg * Math.PI) / 180)
    const x0 = -morphW / 2
    const y0 = -morphH / 2
    const rad = Math.min(morphR, morphH / 2, morphW / 2)

    /* Subtle dark tonal fill smoothly blending from frosted glass -> ChatGPT dark surface #191C22 */
    g.beginPath()
    g.roundRect(x0, y0, morphW, morphH, rad)
    const bgGr = g.createLinearGradient(0, y0, 0, y0 + morphH)
    const topA = 0.14 * (1 - bubbleBlend) + 0.96 * bubbleBlend
    if (bubbleBlend > 0.02) {
      bgGr.addColorStop(0, `rgba(27,30,37,${0.55 + 0.42 * bubbleBlend})`)
      bgGr.addColorStop(1, `rgba(22,25,31,${0.55 + 0.43 * bubbleBlend})`)
    } else {
      bgGr.addColorStop(0, `rgba(255,255,255,${topA})`)
      bgGr.addColorStop(0.45, 'rgba(18,21,28,0.68)')
      bgGr.addColorStop(1, 'rgba(255,255,255,0.08)')
    }
    g.fillStyle = bgGr
    g.fill()

    /* Delicate top inner specular edge fading gracefully as it settles into chat surface */
    g.save()
    g.clip()
    if (1 - bubbleBlend > 0.05) {
      g.beginPath()
      g.ellipse(0, y0 + morphH * 0.16, morphW * 0.36, Math.max(2, morphH * 0.08), 0, 0, Math.PI * 2)
      g.fillStyle = `rgba(255,255,255,${0.12 * (1 - bubbleBlend)})`
      g.fill()
    }
    g.restore()

    /* Outer Fresnel rim transitioning cleanly to refined 1px ChatGPT tonal hairline */
    g.beginPath()
    g.roundRect(x0, y0, morphW, morphH, rad)
    const rimAlphaHi = 0.88 * (1 - bubbleBlend) + 0.12 * bubbleBlend
    const rimAlphaLo = 0.24 * (1 - bubbleBlend) + 0.06 * bubbleBlend
    const rimGr = g.createLinearGradient(x0, y0, x0 + morphW, y0 + morphH)
    rimGr.addColorStop(0, `rgba(255,255,255,${rimAlphaHi})`)
    rimGr.addColorStop(0.5, `rgba(255,255,255,${(rimAlphaHi + rimAlphaLo) * 0.5})`)
    rimGr.addColorStop(1, `rgba(255,255,255,${rimAlphaLo})`)
    g.lineWidth = 1.35 * (1 - bubbleBlend) + 1.0 * bubbleBlend
    g.strokeStyle = rimGr
    g.stroke()

    g.restore()
    g.restore()
    return
  }

  /* 2. Full Optical Capsule Body Transform */
  g.save()
  g.translate(cx, cy + bob)
  g.scale(scale, scale)
  g.rotate((angleDeg * Math.PI) / 180)

  /* Optical light exhaling from the parting seam when unsealing */
  if (seamGlow > 0.01) {
    g.save()
    const bloomR = Math.max(54, 82 + gap * 1.6)
    g.save()
    g.scale(0.72, 1)
    const bloom = g.createRadialGradient(0, 0, 2, 0, 0, bloomR)
    if (isSignal) {
      bloom.addColorStop(0, `rgba(195,255,238,${0.54 * seamGlow})`)
      bloom.addColorStop(0.32, `rgba(140,240,213,${0.22 * seamGlow})`)
      bloom.addColorStop(0.72, `rgba(140,240,213,${0.04 * seamGlow})`)
      bloom.addColorStop(1, 'rgba(140,240,213,0)')
    } else {
      bloom.addColorStop(0, `rgba(255,255,255,${0.52 * seamGlow})`)
      bloom.addColorStop(0.34, `rgba(218,230,250,${0.19 * seamGlow})`)
      bloom.addColorStop(0.72, `rgba(218,230,250,${0.035 * seamGlow})`)
      bloom.addColorStop(1, 'rgba(255,255,255,0)')
    }
    g.fillStyle = bloom
    g.beginPath()
    g.arc(0, 0, bloomR, 0, Math.PI * 2)
    g.fill()
    g.restore()

    // Crisp luminous vertical optical filament inside the open seam
    const beamH = r * 1.65
    const beam = g.createLinearGradient(0, -beamH / 2, 0, beamH / 2)
    beam.addColorStop(0, 'rgba(255,255,255,0)')
    beam.addColorStop(
      0.5,
      isSignal ? `rgba(180,255,234,${0.72 * seamGlow})` : `rgba(255,255,255,${0.7 * seamGlow})`,
    )
    beam.addColorStop(1, 'rgba(255,255,255,0)')
    g.strokeStyle = beam
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(0, -beamH / 2)
    g.lineTo(0, beamH / 2)
    g.stroke()
    g.restore()
  }

  /* ================= LEFT SHELL: ANODIZED OBSIDIAN ================= */
  g.save()
  g.translate(-gap, 0)
  traceHalfCapsule(g, -1, body, r)
  // Back the translucent shell on pale paper so its highlights remain visible.
  if (opts.lightSurface) {
    g.fillStyle = '#102d3aa8'
    g.fill()
  }

  const leftGrad = g.createLinearGradient(0, -r, 0, r)
  const ia = interiorAlpha
  if (isSmoked) {
    leftGrad.addColorStop(0, `rgba(255,255,255,${0.12 + 0.12 * ia})`)
    leftGrad.addColorStop(0.28, `rgba(255,255,255,${0.04 + 0.05 * ia})`)
    leftGrad.addColorStop(0.6, `rgba(16,19,26,${0.68 + 0.18 * ia})`)
    leftGrad.addColorStop(1, `rgba(255,255,255,${0.08 + 0.04 * ia})`)
  } else {
    leftGrad.addColorStop(0, `rgba(255,255,255,${0.12 + 0.03 * ia})`)
    leftGrad.addColorStop(0.28, `rgba(255,255,255,${0.04 + 0.005 * ia})`)
    leftGrad.addColorStop(0.6, `rgba(16,19,26,${0.68 + 0.18 * ia})`)
    leftGrad.addColorStop(1, 'rgba(255,255,255,0.08)')
  }
  g.fillStyle = leftGrad
  g.fill()

  g.save()
  g.clip()

  if (interiorAlpha > 0.01) {
    g.save()
    g.globalAlpha = interiorAlpha

    for (let k = 0; k < 13; k++) {
      g.beginPath()
      g.ellipse(-6, 0, 128 - k * 8.4, 62 - k * 3.7, 0, 0, Math.PI * 2)
      g.lineWidth = k % 4 === 0 ? 0.65 : 0.42
      g.strokeStyle = k % 4 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.065)'
      g.stroke()
    }

    traceHalfCapsule(g, -1, body, r, 4)
    g.lineWidth = 0.65
    g.strokeStyle = 'rgba(255,255,255,0.13)'
    g.stroke()

    if (showYear) {
      g.save()
      g.font = '300 28.5px "JetBrains Mono","SF Mono","Avenir Next",monospace'
      g.fillStyle = 'rgba(0,0,0,0.72)'
      drawTrackedText(g, yearText, -67, 3.2, 3.6)

      const txtGr = g.createLinearGradient(-67, -14, -67, 16)
      txtGr.addColorStop(0, '#FFFFFF')
      txtGr.addColorStop(0.55, '#E4E9F2')
      txtGr.addColorStop(1, '#9BA5B6')
      g.fillStyle = txtGr
      drawTrackedText(g, yearText, -67, 1.8, 3.6)

      g.fillStyle = isSignal ? 'rgba(140,240,213,0.75)' : 'rgba(255,255,255,0.34)'
      g.beginPath()
      g.arc(-67, -23, 1.35, 0, Math.PI * 2)
      g.arc(-67, 25, 1.35, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    g.restore()
  }

  /* Soft top cylindrical satin highlight (fades cleanly with interiorAlpha) */
  if (ia > 0.01) {
    g.beginPath()
    g.ellipse(-64, -44, 58, 7.5, 0, 0, Math.PI * 2)
    g.fillStyle = `rgba(255,255,255,${(isSmoked ? 0.2 : 0.11 + hoverBoost * 0.06) * ia})`
    g.fill()
  }
  g.restore()

  /* Directional Fresnel Outer Rim (Left Half — only outer curve when interior dissolves!) */
  g.beginPath()
  g.moveTo(0, -r)
  g.lineTo(-body, -r)
  g.arc(-body, 0, r, -Math.PI / 2, Math.PI / 2, true)
  g.lineTo(0, r)
  if (gap > 1) g.closePath()
  const rimL = g.createLinearGradient(-body - r, -r, 0, r)
  rimL.addColorStop(0, `rgba(255,255,255,${0.94 + hoverBoost * 0.05})`)
  rimL.addColorStop(0.45, 'rgba(255,255,255,0.48)')
  rimL.addColorStop(0.78, 'rgba(255,255,255,0.20)')
  rimL.addColorStop(1, 'rgba(255,255,255,0.46)')
  g.lineWidth = 1.45
  g.strokeStyle = rimL
  g.stroke()
  g.restore()

  /* ================= RIGHT SHELL: BLOWN OPTICAL GLASS ================= */
  g.save()
  g.translate(gap, 0)
  traceHalfCapsule(g, 1, body, r)
  if (opts.lightSurface) {
    g.fillStyle = '#102d3a90'
    g.fill()
  }

  const rightGrad = g.createLinearGradient(0, -r, 0, r)
  if (isSmoked) {
    rightGrad.addColorStop(0, `rgba(255,255,255,${0.12 + 0.36 * ia})`)
    rightGrad.addColorStop(0.28, `rgba(220,232,248,${0.04 + 0.14 * ia})`)
    rightGrad.addColorStop(0.6, `rgba(16,19,26,${0.68 - 0.1 * ia})`)
    rightGrad.addColorStop(1, `rgba(255,255,255,${0.08 + 0.24 * ia})`)
  } else {
    rightGrad.addColorStop(0, `rgba(255,255,255,${0.12 + 0.06 * ia})`)
    rightGrad.addColorStop(0.28, 'rgba(255,255,255,0.04)')
    rightGrad.addColorStop(0.6, `rgba(16,19,26,${0.68 + 0.08 * ia})`)
    rightGrad.addColorStop(1, `rgba(255,255,255,${0.08 + 0.04 * ia})`)
  }
  g.fillStyle = rightGrad
  g.fill()

  g.save()
  g.clip()

  if (interiorAlpha > 0.01) {
    g.save()
    g.globalAlpha = interiorAlpha

    const coilCount = 15
    for (let k = 0; k < coilCount; k++) {
      const rx = 11 + k * 8.1 + Math.sin(phase * 0.7 + k * 0.25) * 0.7
      const ry = Math.max(10, 61 - 0.0042 * Math.pow(rx - 34, 2))
      g.beginPath()
      g.ellipse(rx, 0, 14.5, ry, -0.1, -Math.PI / 2, Math.PI / 2)
      g.lineWidth = 0.52
      g.strokeStyle = isSignal && k % 4 === 0 ? 'rgba(140,240,213,0.22)' : 'rgba(255,255,255,0.13)'
      g.stroke()
    }

    const coreGlow = g.createRadialGradient(74, -10, 4, 74, 0, 74)
    coreGlow.addColorStop(0, isSignal ? 'rgba(140,240,213,0.13)' : 'rgba(255,255,255,0.09)')
    coreGlow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = coreGlow
    g.fillRect(0, -r, body + r, r * 2)

    for (let k = 0; k < coilCount; k++) {
      const rx = 11 + k * 8.1 + Math.sin(phase * 0.7 + k * 0.25) * 0.7
      const ry = Math.max(10, 61 - 0.0042 * Math.pow(rx - 34, 2))
      const keyRing = k % 4 === 0
      g.beginPath()
      g.ellipse(rx, 0, 14.5, ry, -0.1, Math.PI / 2, (Math.PI * 3) / 2)
      g.lineWidth = keyRing ? 1.12 : 0.62
      if (isSignal && keyRing) {
        g.strokeStyle = 'rgba(140,240,213,0.82)'
      } else {
        g.strokeStyle = keyRing ? `rgba(255,255,255,${0.72 + hoverBoost * 0.16})` : 'rgba(255,255,255,0.28)'
      }
      g.stroke()
    }

    traceHalfCapsule(g, 1, body, r, 4.2)
    g.lineWidth = 0.72
    g.strokeStyle = 'rgba(255,255,255,0.22)'
    g.stroke()

    g.beginPath()
    g.ellipse(64, -46.5, 44, 1.35, 0, 0, Math.PI * 2)
    g.fillStyle = 'rgba(255,255,255,0.74)'
    g.fill()

    g.beginPath()
    g.ellipse(66, 48, 46, 3.8, 0, 0, Math.PI * 2)
    g.fillStyle = isSignal ? 'rgba(140,240,213,0.16)' : 'rgba(255,255,255,0.12)'
    g.fill()
    g.restore()
  }

  if (ia > 0.01) {
    g.beginPath()
    g.ellipse(58, -42, 54, 6.2, 0, 0, Math.PI * 2)
    g.fillStyle = `rgba(255,255,255,${(isSmoked ? 0.26 : 0.15 + hoverBoost * 0.08) * ia})`
    g.fill()
  }
  g.restore()

  /* Directional Fresnel Outer Rim (Right Half) */
  g.beginPath()
  g.moveTo(0, -r)
  g.lineTo(body, -r)
  g.arc(body, 0, r, -Math.PI / 2, Math.PI / 2, false)
  g.lineTo(0, r)
  if (gap > 1) g.closePath()
  const rimR = g.createLinearGradient(0, -r, body + r, r)
  if (isSignal) {
    rimR.addColorStop(0, 'rgba(255,255,255,0.92)')
    rimR.addColorStop(0.45, 'rgba(140,240,213,0.82)')
    rimR.addColorStop(0.8, 'rgba(140,240,213,0.34)')
    rimR.addColorStop(1, 'rgba(255,255,255,0.72)')
  } else {
    rimR.addColorStop(0, 'rgba(255,255,255,0.95)')
    rimR.addColorStop(0.42, 'rgba(255,255,255,0.56)')
    rimR.addColorStop(0.76, 'rgba(255,255,255,0.24)')
    rimR.addColorStop(1, 'rgba(255,255,255,0.68)')
  }
  g.lineWidth = 1.45
  g.strokeStyle = rimR
  g.stroke()
  g.restore()

  /* ================= MACHINED CENTER COLLAR & CALIBRATION TICKS ================= */
  if (gap <= 2 && interiorAlpha > 0.01) {
    g.save()
    g.globalAlpha = interiorAlpha

    g.fillStyle = 'rgba(4,6,10,0.85)'
    g.fillRect(-1.3, -r + 0.5, 1.3, r * 2 - 1)
    g.fillStyle = isSignal ? 'rgba(140,240,213,0.88)' : 'rgba(255,255,255,0.76)'
    g.fillRect(0.2, -r + 1, 1.1, r * 2 - 2)

    const star = g.createRadialGradient(0.5, -r + 2, 0.5, 0.5, -r + 2, 11)
    star.addColorStop(0, 'rgba(255,255,255,0.92)')
    star.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = star
    g.beginPath()
    g.arc(0.5, -r + 2, 11, 0, Math.PI * 2)
    g.fill()

    g.beginPath()
    g.moveTo(0, -r - 8)
    g.lineTo(0, -r - 3)
    g.moveTo(0, r + 3)
    g.lineTo(0, r + 8)
    g.lineWidth = 1.05
    g.strokeStyle = isSignal ? 'rgba(140,240,213,0.78)' : 'rgba(255,255,255,0.48)'
    g.stroke()

    g.restore()
  }

  g.restore()
  g.restore()
}
