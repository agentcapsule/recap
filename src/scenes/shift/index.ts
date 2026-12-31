import { createCanvasText } from '../shared/canvasText'
import { clamp, ease, hash, lerp, LETTERS as letters, TAU as tau } from '../../core/AsciiEffects'
import { createMark, createFlight } from '../shared/flight'
import type { SceneDefinition } from '../../core/SceneTypes'
import html from './template.html?raw'
import css from './style.css?raw'

interface RevealConfig {
  bedStart: number
  bedEnd: number
  start: number
  span: number
  charDur: number
  baseColor?: string
  litColor?: string
}

export const shiftScene: SceneDefinition<'07'> = {
  id: '07',
  initialPhase: '',
  css,
  html,
  mount(scene) {
    const { story, requestAnimationFrame, cancelAnimationFrame } = scene
    const headingLines = ['年初的你，', '和现在不一样了']
    const { sin, cos, abs, floor, round, min, max, exp, pow, PI } = Math

    const $ = scene.query,
      sky = $<HTMLCanvasElement>('#sky').getContext('2d')!
    let height = 844
    // Authentic 04 bird atlas & articulated ASCII rasteriser

    const atlas = scene.atlas

    const mark = createMark(sky, atlas)

    const bird = createFlight(scene, sky, () => height)

    const ink = '#181a20',
      muted = '#414854',
      blue = '#244fff'
    const params = new URLSearchParams(location.search)
    const forceStatic = params.get('static') === '1'
    const forcePop = params.get('pop') === '1'
    const forceDecrypt = params.has('decrypt') ? clamp(parseFloat(params.get('decrypt')!) || 0, 0, 1) : -1
    const forceBird = params.has('bird') ? clamp(parseFloat(params.get('bird')!) || 0, 0, 1) : -1
    const recordMode = params.get('record') === '1'

    const paper = $<HTMLCanvasElement>('#paper').getContext('2d')!
    const replay = $('#replay'),
      bubbleHit = $('#bubble-hit')
    const duration = 4.2

    let ratio = 1,
      c = 0,
      headY = 44,
      surfaceY = 134,
      waterY = 293,
      waterBottom = 551,
      bubbleX = 195,
      bubbleY = 453,
      bubbleR = 62
    let headlineY = 598,
      reflY = 670,
      btnTop = 770,
      quoteTop = 161
    let ready = false,
      start = 0,
      lastNow = 0,
      raf = 0,
      time = 0
    type Stage = 'empty' | 'early' | 'later'
    type Period = 'early' | 'later'
    let stage: Stage = 'empty'
    let swapAnim: {
      active: boolean
      t: number
      dur: number
      dir: 1 | -1
      from: Stage
      to: Stage
      popped: boolean
    } = {
      active: false,
      t: 0,
      dur: 1.05,
      dir: 1,
      from: 'empty',
      to: 'empty',
      popped: true,
    }
    let introBirdSplash = false
    let waveBoost = 0,
      ambientTimer = 0,
      trailTimer = 0
    interface Particle {
      x: number
      y: number
      vx: number
      vy: number
      sz: number
      key: number
      band: number
      life: number
    }
    let bubbles: Array<Particle & { phase: number }> = [],
      splashes: Array<{ x: number; age: number; power: number }> = [],
      popSparks: Particle[] = []
    const idxOf = (ch: string) => letters.indexOf(ch)
    const bubbleGlyphs = ['.', ':', '`', '+', '*', '0', 'o'].map(idxOf).filter((i) => i >= 0)
    const litGlyphs = ['0', 'o', '+', '=', '*', 'x'].map(idxOf).filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/'].map(idxOf).filter((i) => i >= 0)
    const sparkGlyphs = ['o', '*', '+', '~', ':', '.', '^', '0'].map(idxOf).filter((i) => i >= 0)
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map(idxOf)
      .filter((i) => i >= 0)
    const row0Glyphs = ['.', "'", '`', '-', '~'].map(idxOf).filter((i) => i >= 0)
    const row1Glyphs = ['~', '=', '-', ':', '~', '='].map(idxOf).filter((i) => i >= 0)
    const row2Glyphs = ['-', '~', '=', ':', '.'].map(idxOf).filter((i) => i >= 0)
    const row3Glyphs = [':', '.', '~', "'"].map(idxOf).filter((i) => i >= 0)

    const { textFont, label, wrapLines, fitLines } = createCanvasText(sky, 0.91)
    type Label = ReturnType<typeof label>

    function print(
      ctx: CanvasRenderingContext2D,
      obj: Label,
      opacity = 1,
      color = ink,
      offsetX = 0,
      offsetY = 0,
      litColor = blue,
    ) {
      if (opacity <= 0.001) return
      ctx.globalAlpha = min(1, opacity)
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      for (const g of obj.glyphs) {
        ctx.fillStyle = g.lit ? litColor : color
        ctx.fillText(g.g, g.x + offsetX, g.y + offsetY)
      }
      ctx.globalAlpha = 1
    }
    function printBuoyant(
      ctx: CanvasRenderingContext2D,
      obj: Label,
      u: number,
      fromY: number,
      live: number,
      color = ink,
      litColor = blue,
    ) {
      // Each line floats straight upward out of the waterline burst AND crystallizes from ASCII into Glow Sans SC Extended
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      const tickBase = floor(live * 10.5)
      for (let i = 0; i < obj.glyphs.length; i++) {
        const g = obj.glyphs[i]
        const delay = g.row * 0.07
        const p = clamp((u - delay) / 0.78)
        if (p <= 0.001) continue
        const e = 1 - pow(1 - p, 3)
        const dy = (fromY - g.y) * (1 - e)
        const cy = g.y + dy
        const cx = g.x + g.w * 0.5
        const isPunct = /[，。、「」『』？！,.\s·—]/.test(g.g)
        if (p < 0.68) {
          const sA = (1 - ease(0.28, 0.68, p)) * (isPunct ? 0.36 : 0.82)
          const h1 = hash(i * 83 + tickBase * 29)
          const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
          const jx = (hash(i * 41 + tickBase * 19) - 0.5) * (isPunct ? 1.4 : 2.8)
          mark(gIdx, 2, cx + jx, cy, obj.size * 0.64, obj.size * 0.78, sA)
        }
        const cA = ease(0.2, 0.8, p)
        if (cA > 0.01) {
          ctx.globalAlpha = cA
          ctx.fillStyle = p < 0.58 ? blue : g.lit ? litColor : color
          ctx.fillText(g.g, g.x, cy)
        }
      }
      ctx.globalAlpha = 1
    }
    function printScrambleReveal(
      ctx: CanvasRenderingContext2D,
      obj: Label,
      tEff: number,
      live: number,
      cfg: RevealConfig,
    ) {
      // Generalised living electric-blue ASCII scramble -> crisp Glow Sans SC Extended crystallization
      const baseColor = cfg.baseColor || ink
      const litColor = cfg.litColor || blue
      if (forceBird >= 0) return
      if ((scene.reducedMotion || forceStatic) && forceDecrypt < 0) {
        print(ctx, obj, 1, baseColor, 0, 0, litColor)
        return
      }
      if (tEff >= cfg.start + cfg.span + cfg.charDur + 0.12) {
        print(ctx, obj, 1, baseColor, 0, 0, litColor)
        return
      }
      const bedA = ease(cfg.bedStart, cfg.bedEnd, tEff)
      if (bedA <= 0.01) return
      const n = max(1, obj.glyphs.length - 1)
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      const tickBase = floor(live * 10.5)
      for (let i = 0; i < obj.glyphs.length; i++) {
        const g = obj.glyphs[i]
        const isPunct = /[，。、「」『』？！,.\s·—]/.test(g.g)
        const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * 0.1
        const p = clamp((tEff - startT) / cfg.charDur)
        const cx = g.x + g.w * 0.5
        if (p < 0.92) {
          const sA = bedA * (1 - ease(0.35, 0.92, p)) * (isPunct ? 0.38 : 0.85)
          const h1 = hash(i * 89 + tickBase * 31)
          const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
          const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (isPunct ? 1.6 : 3.0)
          const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (isPunct ? 1.5 : 2.8)
          mark(gIdx, 2, cx + jx, g.y + jy, obj.size * 0.64, obj.size * 0.78, sA)
          if (!isPunct && p < 0.55) {
            const h2 = hash(i * 131 + tickBase * 47)
            const gIdx2 = softGlyphs[floor(h2 * softGlyphs.length)] || 0
            mark(gIdx2, 0, cx - jx * 1.3, g.y - jy * 1.1, obj.size * 0.48, obj.size * 0.58, sA * 0.52)
          }
        }
        const cA = ease(0.28, 0.95, p)
        if (cA > 0.01) {
          ctx.globalAlpha = cA
          ctx.fillStyle = p < 0.7 ? blue : g.lit ? litColor : baseColor
          ctx.fillText(g.g, g.x, g.y)
        }
      }
      ctx.globalAlpha = 1
    }

    // Offscreen rasteriser for inverted scanline reflection right beneath waterY
    const reflCanvas = document.createElement('canvas')
    reflCanvas.width = 340
    reflCanvas.height = 72
    const reflCtx = reflCanvas.getContext('2d')!
    let lastReflKey = ''
    function drawScanlineReflection(text: string, live: number, color: string, alpha: number) {
      if (alpha <= 0.01) return
      const key = text + '|' + color
      if (key !== lastReflKey) {
        lastReflKey = key
        reflCtx.clearRect(0, 0, 340, 72)
        reflCtx.fillStyle = color
        reflCtx.textAlign = 'center'
        reflCtx.textBaseline = 'middle'
        reflCtx.font = '600 20px "Glow Sans SC Extended","PingFang SC",sans-serif'
        reflCtx.fillText(text, 170, 36)
      }
      // Inverted scanline reflection text beneath 4-row waterline
      const reflStart = waterY + 26
      const maxH = min(52, max(22, bubbleY - bubbleR - reflStart - 14))
      const sliceH = 2
      for (let sy = 0; sy < maxH; sy += sliceH) {
        const disp = sin(sy * 0.28 - live * 3.8) * (2.0 + waveBoost * 6.2) * (0.28 + sy / 44)
        const fade = 1 - sy / maxH
        sky.globalAlpha = alpha * fade * (0.55 + 0.45 * fade)
        sky.drawImage(
          reflCanvas,
          0,
          50 - sy,
          340,
          sliceH,
          25 + disp,
          reflStart + sy * 0.74,
          340,
          sliceH * 0.74,
        )
      }
      sky.globalAlpha = 1
    }

    let heading: Label,
      earlyTag: Label,
      laterTag: Label,
      earlyQuote: Label,
      laterQuote: Label,
      headlineObj: Label,
      reflObj: Label
    let earlyTagB: Label, laterTagB: Label

    function layout() {
      const w = scene.width,
        h = scene.height
      const isTall = w / h <= 2 / 3
      ratio = min(w / 390, h / (isTall ? 670 : 844))
      height = isTall ? max(670, Math.ceil(h / ratio)) : min(925, h / ratio)
      c = clamp((844 - height) / 174)
      $('main').style.cssText =
        'width:' +
        390 * ratio +
        'px;height:' +
        height * ratio +
        'px;margin-top:' +
        (isTall ? 0 : max(0, (h - height * ratio) / 2)) +
        'px'
      $('#sheet').style.cssText = 'height:' + height + 'px;transform:scale(' + ratio + ')'
      for (const ctx of [sky, paper]) {
        const d = max(2, min(4, devicePixelRatio * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }

      headY = 44 - 14 * c
      const headSize = 28 - 2 * c,
        headStep = 34 - 4 * c
      const headingEnd = headY + headStep * headingLines.length
      const bBase = scene.staticCapture ? 18 : 18 - 1.5 * c
      const quoteRows = scene.staticCapture ? 4 : 3
      // Reflow very long quotes to fit both periods on a single poster.
      const quoteLines = (lines: string[]) =>
        scene.staticCapture && lines.length > quoteRows ? [lines.join('')] : lines
      const beforeLines = quoteLines(story.before.lines)
      const afterLines = quoteLines(story.after.lines)
      const highlight = story.after.highlight || ''
      const beforeFit = fitLines(beforeLines, bBase, 13.5, false, 332, quoteRows)
      const afterFit = fitLines(afterLines, bBase, 13.5, false, 332, quoteRows, 0.045, highlight)
      const bSize = min(beforeFit.size, afterFit.size)
      const beforeWrapped = wrapLines(beforeLines, bSize, false, 332)
      const afterWrapped = wrapLines(afterLines, bSize, false, 332, 0.045, highlight)
      const bStep = min(scene.staticCapture ? 28 : 30 - 5 * c, round(bSize * 1.66))
      const tagSize = 14 - c,
        tagStep = 21 - 2 * c
      const quoteInset = tagStep + 6 - 2 * c

      const headFit = fitLines(story.headline, 21.5 - 2.5 * c, 15, true, 334, 2, 0.025, '', true)
      const actualHSize = headFit.size
      const hStep = min(30 - 4.5 * c, round(actualHSize * 1.44))
      const reflFit = fitLines(story.reflection, 16.5 - 1.3 * c, 13, false, 332, 3, 0.045, '', true)
      const rSize = reflFit.size
      const rStep = min(28.5 - 4.8 * c, round(rSize * 1.72))
      const reflectionOffset = hStep * headFit.lines.length + 12 - 4 * c

      let laterOffset = 0
      if (scene.staticCapture) {
        const quotesHeight = 2 * quoteInset + bStep * (beforeWrapped.length + afterWrapped.length)
        const insightHeight = reflectionOffset + rStep * reflFit.lines.length
        const clearance = height - headingEnd - quotesHeight - insightHeight
        // Reserve space for the crest, reflection and bottom margin before distributing the gaps.
        const crest = 16
        const gap = clamp(round((clearance - crest - 84 - 42) / 3), 15, 46)
        surfaceY = headingEnd + gap
        quoteTop = surfaceY + quoteInset
        laterOffset = quoteInset + bStep * beforeWrapped.length + gap
        waterY = surfaceY + quotesHeight + gap * 2 + crest
        headlineY = waterY + round((height - waterY - insightHeight) * 0.66)
        reflY = headlineY + reflectionOffset
        waterBottom = headlineY
        bubbleY = headlineY
        bubbleR = 0
      } else {
        const maxQuoteRows = max(2, beforeWrapped.length, afterWrapped.length)
        surfaceY = headingEnd + 22 - 8 * c
        quoteTop = surfaceY + quoteInset

        waterY = max(quoteTop + bStep * maxQuoteRows + 24, quoteTop + bStep * 3 + 64 - 16 * c)
        bubbleR = 60 - 9 * c
        bubbleX = 195
        bubbleY = waterY + 148 - 32 * c
        waterBottom = bubbleY + bubbleR + 34 - 8 * c

        const hostParent = scene.root.parentElement
        const safeBottomPx = hostParent
          ? parseFloat(getComputedStyle(hostParent).getPropertyValue('--safe-bottom-pad')) || 36
          : 36
        const cueReserve = round(safeBottomPx / (ratio || 1)) + 16
        btnTop = height - cueReserve
        headlineY = max(waterBottom + 24 - 6 * c, btnTop - 196 + 24 * c)
        reflY = headlineY + reflectionOffset

        // Guarantee reflection never crowds bottom edge & headline never collides with bubble
        const maxBottom = btnTop - 10
        const estBottom = reflY + rStep * reflFit.lines.length
        if (estBottom > maxBottom) {
          const shift = estBottom - maxBottom
          headlineY -= shift
          reflY -= shift
          if (headlineY < bubbleY + bubbleR + 18) {
            const minWaterY = quoteTop + bStep * maxQuoteRows + 16
            const availWater = max(116, headlineY - 16 - minWaterY)
            bubbleR = min(bubbleR, max(40, round(availWater * 0.34)))
            waterY = max(minWaterY, headlineY - 18 - bubbleR * 2 - 42)
            bubbleY = round(waterY + (headlineY - 16 - waterY) * 0.56)
            waterBottom = bubbleY + bubbleR + 16
          }
        }
      }

      replay.style.top = headY - 6 + 'px'
      const hitSize = (bubbleR + 12) * 2
      bubbleHit.style.cssText =
        'left:' +
        (bubbleX - hitSize / 2) +
        'px;top:' +
        (bubbleY - hitSize / 2) +
        'px;width:' +
        hitSize +
        'px;height:' +
        hitSize +
        'px;'

      // Static paper dot-grid: dry gray above waterline, blue dots deepening below waterline (softened behind bottom prose)
      paper.clearRect(0, 0, 390, height)
      for (let y = 10; y < height; y += 12.5) {
        if (y >= waterY) {
          const d = clamp((y - waterY) / max(1, height - waterY))
          const behindProse = y >= headlineY - 12 && y <= reflY + 64
          paper.globalAlpha = behindProse ? 0.07 : lerp(0.12, 0.19, d)
          paper.fillStyle = blue
        } else {
          paper.globalAlpha = 0.048
          paper.fillStyle = '#414854'
        }
        paper.beginPath()
        for (let x = 9; x < 390; x += 12.5) {
          paper.moveTo(x + 0.88, y)
          paper.arc(x, y, 0.88, 0, tau)
        }
        paper.fill()
      }

      heading = label(headingLines, headY, headSize, headStep, true, '', 28, 0.025)
      earlyTag = label(
        [story.before.period],
        surfaceY,
        tagSize,
        tagStep,
        false,
        '',
        29,
        0.05,
      )
      laterTag = label(
        [story.after.period],
        surfaceY + laterOffset,
        tagSize,
        tagStep,
        false,
        '',
        29,
        0.05,
      )
      earlyQuote = label(beforeWrapped, quoteTop, bSize, bStep, false, '', 29, 0.045)
      laterQuote = label(
        afterWrapped,
        quoteTop + laterOffset,
        bSize,
        bStep,
        false,
        story.after.highlight || '',
        29,
        0.045,
      )
      headlineObj = label(headFit.lines, headlineY, actualHSize, hStep, true, '', 28, 0.025)
      reflObj = label(reflFit.lines, reflY, rSize, rStep, false, '', 29, 0.045)

      // Excerpt labels for inside compact bubble
      earlyTagB = label([story.before.period], 0, 18 - 1.5 * c, 24, true, '', 0, 0.04)
      laterTagB = label([story.after.period], 0, 18 - 1.5 * c, 24, true, '', 0, 0.04)
      lastReflKey = ''
    }

    function splashAt(x: number, live: number, power: number) {
      let total = 0
      for (const sp of splashes) {
        const dist = abs(x - sp.x)
        const ringDist = abs(dist - sp.age * 165)
        total -= exp(-(ringDist * ringDist) / 540) * (1 - sp.age) * sp.power * power * sin(ringDist * 0.15)
      }
      return total
    }

    function drawWaterline(live: number) {
      // Full-height underwater blue gradient: 上浅下微深 (sunlit surface -> calm deeper blue at bottom)
      const grad = sky.createLinearGradient(0, waterY, 0, height)
      grad.addColorStop(0, 'rgba(36,79,255,.085)')
      grad.addColorStop(0.35, 'rgba(36,79,255,.135)')
      grad.addColorStop(0.72, 'rgba(36,79,255,.175)')
      grad.addColorStop(1, 'rgba(36,79,255,.215)')
      sky.fillStyle = grad
      sky.fillRect(0, waterY, 390, max(0, height - waterY))

      // 4 dense staggered surface wave rows
      const rows = [
        {
          dy: -5,
          cols: 28,
          glyphs: row0Glyphs,
          band: 0,
          sp: 0.3,
          amp: 1.3,
          spd: 2.0,
          phase: 0.4,
          w: 9.6,
          h: 12.5,
          aBase: 0.3,
          aVar: 0.26,
          rate: 4.2,
        },
        {
          dy: 4,
          cols: 48,
          glyphs: row1Glyphs,
          band: 2,
          sp: 1.0,
          amp: 2.2,
          spd: 2.8,
          phase: 0.0,
          w: 12.4,
          h: 15.5,
          aBase: 0.72,
          aVar: 0.26,
          rate: 6.4,
        },
        {
          dy: 15,
          cols: 44,
          glyphs: row2Glyphs,
          band: 0,
          sp: 0.78,
          amp: 1.8,
          spd: 2.2,
          phase: 1.8,
          w: 11.0,
          h: 14.0,
          aBase: 0.48,
          aVar: 0.3,
          rate: 5.2,
        },
        {
          dy: 27,
          cols: 34,
          glyphs: row3Glyphs,
          band: 0,
          sp: 0.48,
          amp: 1.2,
          spd: 1.6,
          phase: 3.1,
          w: 9.6,
          h: 12.0,
          aBase: 0.28,
          aVar: 0.22,
          rate: 3.8,
        },
      ]

      for (let r = 0; r < rows.length; r++) {
        const row = rows[r]
        const tick = floor(live * row.rate)
        for (let i = 0; i < row.cols; i++) {
          const x = lerp(14, 376, i / (row.cols - 1))
          const wave =
            (r % 2 === 0 ? sin : cos)(i * 0.38 - live * row.spd + row.phase) *
            (row.amp + waveBoost * 3.6 * row.sp)
          const bump = wave + splashAt(x, live, row.sp)
          const h = hash(i * 41 + r * 197 + tick * 13)
          const gIdx = row.glyphs[floor(h * row.glyphs.length)] || 0
          const shimmer = row.aBase + row.aVar * abs(sin(i * 0.29 + live * (1.5 + r * 0.25) + row.phase))
          mark(gIdx, row.band, x, waterY + row.dy + bump, row.w, row.h, shimmer)
        }
      }

      // 2 deep submerged caustic ripple bands wrapping the bubble inside blue water (strictly above bottom prose)
      const depth = waterBottom - waterY
      const causticRows = [
        waterY + min(98, depth * 0.44),
        waterY + min(162, depth * 0.72),
        waterY + depth - 24,
      ].filter((y) => y < headlineY - 26)
      for (let r = 0; r < causticRows.length; r++) {
        const cy = causticRows[r]
        const count = 16
        const tick = floor(live * (2.1 + r * 0.3))
        for (let i = 0; i < count; i++) {
          const x = lerp(22, 368, i / (count - 1)) + sin(live * 1.1 + i * 1.7 + r) * 8
          const dist = Math.hypot(x - bubbleX, cy - bubbleY)
          if (dist < bubbleR + 22) continue
          const h = hash(i * 67 + r * 313 + tick * 17)
          if (h < 0.42) continue
          const gIdx = row3Glyphs[floor(h * row3Glyphs.length)] || 0
          const a = (0.16 + 0.18 * (1 - r * 0.22)) * ease(waterBottom, waterBottom - 32, cy)
          mark(gIdx, 2, x, cy + sin(i * 0.8 + live * 1.4) * 2.5, 9.5, 11.5, a)
        }
      }
      sky.globalAlpha = 1
    }

    function drawAsciiBubble(
      cx: number,
      cy: number,
      r: number,
      sx: number,
      sy: number,
      isBlue: boolean,
      live: number,
      alpha: number,
      labelObj: Label,
      showText = true,
    ) {
      if (alpha <= 0.02 || r < 14) return
      sky.save()
      sky.globalAlpha = alpha

      // Clean paper clearing inside bubble so text never clashes with ASCII membrane
      sky.fillStyle = 'rgba(250,250,246,.94)'
      sky.beginPath()
      sky.ellipse(cx, cy, r * 0.94 * sx, r * 0.94 * sy, 0, 0, tau)
      sky.fill()

      // Living airy ASCII membrane (light-angle glyph contrast keeps it lively, not noisy)
      const wobbleAmp = 2.0 + abs(sy - 1) * 18
      const count = 34
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * tau
        const w = wobbleAmp * (0.58 * sin(ang * 2 + live * 2.0) + 0.42 * cos(ang * 3 - live * 1.5))
        const rr = r + w
        const px = cx + cos(ang) * rr * sx
        const py = cy + sin(ang) * rr * sy

        const dLight = abs(((ang + 2.35 + PI * 3) % tau) - PI)
        const lit = dLight < 0.78
        const rate = 3.2 + 2.6 * hash(i * 29 + 11)
        const tick = floor(live * rate + i * 1.7)
        const h = hash(i * 97 + tick * 7919)

        if (lit) {
          const gIdx = litGlyphs[floor(h * litGlyphs.length)] || 0
          const a = isBlue ? lerp(0.74, 0.96, h) : lerp(0.68, 0.9, h)
          mark(gIdx, 2, px, py, 11.5, 14.2, a * alpha)
        } else {
          const gIdx = softGlyphs[floor(h * softGlyphs.length)] || 0
          const a = isBlue ? lerp(0.34, 0.66, h) : lerp(0.26, 0.54, h)
          mark(gIdx, isBlue ? 0 : 1, px, py, 9.5, 12.0, a * alpha)
        }
      }

      // Inner upper-left specular glint crescent made of delicate ASCII marks
      for (let i = 0; i < 6; i++) {
        const ang = lerp(-2.72, -1.92, i / 5)
        const gr = r * 0.79
        const tick = floor(live * 3.8 + i)
        const gIdx = bubbleGlyphs[floor(hash(i * 53 + tick * 17) * bubbleGlyphs.length)] || 0
        mark(
          gIdx,
          2,
          cx + cos(ang) * gr * sx,
          cy + sin(ang) * gr * sy,
          8.6,
          10.8,
          (i === 2 || i === 3 ? 0.84 : 0.6) * alpha,
        )
      }

      // Sparse outer drifting ASCII mist (gives buoyant floating vitality)
      for (let i = 0; i < 8; i++) {
        const baseAng = (i / 8) * tau + 0.35
        const driftAng = baseAng + sin(live * 0.9 + i * 2.1) * 0.08
        const dr = r + 9 + 5 * sin(live * 1.5 + i * 1.7)
        const gx = cx + cos(driftAng) * dr * sx
        const gy = cy + sin(driftAng) * dr * sy
        const gIdx = softGlyphs[i % 2 === 0 ? 0 : 1] || 0
        mark(gIdx, isBlue ? 2 : 1, gx, gy, 7.5, 9.5, (0.2 + 0.18 * abs(sin(live * 1.8 + i))) * alpha)
      }

      if (showText) {
        const _ringR = r + (4.5 + 2.5 * sin(live * 2.4))
        sky.save()
        sky.globalAlpha = alpha * (0.22 + 0.16 * sin(live * 2.4))
        sky.strokeStyle = isBlue ? blue : '#5a606d'
        sky.lineWidth = 1.1
        sky.setLineDash([3, 4])
        sky.beginPath()
        sky.ellipse(cx, cy, _ringR * sx, _ringR * sy, 0, 0, tau)
        sky.stroke()
        sky.restore()
        sky.globalAlpha = alpha
        sky.textBaseline = 'middle'

        if (labelObj) {
          sky.font = textFont(labelObj.size, true)
          sky.textAlign = 'left'
          sky.fillStyle = isBlue ? blue : ink
          let u = cx - labelObj.width / 2
          for (const g of labelObj.glyphs) {
            sky.fillText(g.g, u, cy)
            u += sky.measureText(g.g).width + labelObj.size * 0.04
          }
        }
      }
      sky.restore()
    }

    function spawnPopSparks(x: number, y: number, isBlue = true) {
      if (scene.reducedMotion || (forceStatic && !forcePop)) return
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * tau + (hash(i * 19) - 0.5) * 0.16
        const spd = 90 + hash(i * 31 + 7) * 120
        popSparks.push({
          x: x + cos(ang) * 16,
          y: y + sin(ang) * 10,
          vx: cos(ang) * spd,
          vy: sin(ang) * spd * 0.68 - 54, // biased upward burst!
          sz: 9.5 + hash(i * 13 + 3) * 6.5,
          key: sparkGlyphs[i % sparkGlyphs.length] || 0,
          band: isBlue ? 2 : i % 3 === 0 ? 0 : 2,
          life: 1,
        })
      }
    }

    function spawnBubbles(x: number, y: number, count: number, spread = 48, power = 1, isBlue = true) {
      if (scene.reducedMotion || forceStatic) return
      for (let i = 0; i < count; i++) {
        const ang = hash(floor(performance.now()) + i * 31) * tau
        const dist = hash(i * 19 + floor(performance.now() * 0.1)) * spread
        bubbles.push({
          x: x + cos(ang) * dist,
          y: y + sin(ang) * dist * 0.5,
          vx: (hash(i * 7 + 3) - 0.5) * 42 * power,
          vy: -(55 + hash(i * 13 + 5) * 82) * power,
          sz: 8 + hash(i * 23 + 11) * 6,
          key: bubbleGlyphs[i % bubbleGlyphs.length] || 0,
          band: isBlue ? (i % 4 === 0 ? 1 : 2) : 0,
          phase: hash(i * 17) * tau,
          life: 1,
        })
      }
    }
    function addSplash(x: number, power = 10) {
      if (scene.reducedMotion || forceStatic) return
      splashes.push({ x, age: 0, power })
      waveBoost = min(1.15, waveBoost + 0.45)
    }

    const waitingBubbleFor = (st: Stage): Period | null =>
      st === 'empty' ? 'early' : st === 'early' ? 'later' : null

    function triggerStage(target: Stage, instant = false) {
      if (instant || scene.reducedMotion || forceStatic) {
        stage = target
        swapAnim = { active: false, t: 0, dur: 1.05, dir: 1, from: stage, to: stage, popped: true }
        bubbles = []
        splashes = []
        popSparks = []
        waveBoost = 0
        caption()
        compose(max(time, duration), 0)
        return
      }
      const curStage = swapAnim.active ? swapAnim.to : stage
      if (target === curStage) return
      const order: Stage[] = ['empty', 'early', 'later']
      const dir: 1 | -1 = order.indexOf(target) > order.indexOf(curStage) ? 1 : -1
      if (dir === -1) {
        stage = target
        swapAnim = { active: true, t: 0, dur: 0.42, dir: -1, from: curStage, to: target, popped: true }
        caption()
        addSplash(bubbleX, 8)
        compose(max(time, duration), 0)
        return
      }
      stage = curStage
      swapAnim = { active: true, t: 0, dur: 1.05, dir: 1, from: curStage, to: target, popped: false }
      trailTimer = 0
      spawnBubbles(bubbleX, bubbleY, 10, 40, 0.95, target === 'later')
    }

    function compose(seconds: number, dt = 0) {
      time = seconds
      const intro = min(seconds, duration)
      const live = scene.reducedMotion || forceStatic ? duration : seconds

      // Clean intro: bird flies across dry air first, then underwater early bubble rises calmly
      if (!forceStatic && !scene.reducedMotion && intro < duration) {
        if (!introBirdSplash && intro >= 0.85) {
          introBirdSplash = true
          addSplash(195, 8)
        }
      }

      // Advance upward buoyancy progression: empty -> early -> later
      if (dt > 0 && !scene.reducedMotion && !forceStatic) {
        if (swapAnim.active) {
          swapAnim.t += dt
          const u = clamp(swapAnim.t / swapAnim.dur)
          if (swapAnim.dir === 1) {
            if (u < 0.4) {
              trailTimer += dt
              if (trailTimer > 0.075) {
                trailTimer = 0
                const riseP = u / 0.4
                const curY = lerp(bubbleY, waterY + 6, riseP * riseP)
                spawnBubbles(
                  bubbleX + (Math.random() - 0.5) * 22,
                  curY + bubbleR * 0.5,
                  2,
                  18,
                  0.6,
                  swapAnim.to === 'later',
                )
              }
            }
            if (!swapAnim.popped && u >= 0.4) {
              swapAnim.popped = true
              stage = swapAnim.to
              caption()
              addSplash(bubbleX, 16)
              spawnPopSparks(bubbleX, waterY, swapAnim.to === 'later')
              spawnBubbles(bubbleX, waterY + 26, 14, 48, 1.15, swapAnim.to === 'later')
            }
          }
          if (u >= 1) {
            swapAnim.active = false
            stage = swapAnim.to
            caption()
          }
        }

        waveBoost = max(0, waveBoost - dt * 0.62)
        for (let i = splashes.length - 1; i >= 0; i--) {
          splashes[i].age += dt * 1.05
          if (splashes[i].age >= 1) splashes.splice(i, 1)
        }
        for (let i = popSparks.length - 1; i >= 0; i--) {
          const sp = popSparks[i]
          sp.x += sp.vx * dt
          sp.y += sp.vy * dt
          sp.vy += 210 * dt
          sp.vx *= 0.95
          sp.life -= dt * 1.75
          if (sp.life <= 0) popSparks.splice(i, 1)
        }

        // Ambient gentle underwater micro-bubbles
        ambientTimer += dt
        if (ambientTimer > 0.85) {
          ambientTimer = 0
          bubbles.push({
            x: bubbleX + (Math.random() - 0.5) * 108,
            y: bubbleY + bubbleR * 0.4 + Math.random() * 28,
            vx: (Math.random() - 0.5) * 12,
            vy: -(32 + Math.random() * 22),
            sz: 7.5 + Math.random() * 4.5,
            key: bubbleGlyphs[floor(Math.random() * bubbleGlyphs.length)] || 0,
            band: Math.random() > 0.35 ? 2 : 1,
            phase: Math.random() * tau,
            life: 1,
          })
        }
      }

      sky.globalAlpha = 1
      sky.clearRect(0, 0, 390, height)

      // 1) Rich 4-row ASCII waterline + scanline mirror echo (only when a quote is visible above water)
      drawWaterline(live)
      if (scene.staticCapture) {
        drawScanlineReflection(story.after.echo, live, blue, 0.24)
        print(sky, heading)
        print(sky, earlyTag, 1, muted)
        print(sky, earlyQuote)
        print(sky, laterTag, 1, blue)
        print(sky, laterQuote)
        print(sky, headlineObj)
        print(sky, reflObj)
        return
      }
      if (stage !== 'empty') {
        const activeObj = stage === 'later' ? story.after : story.before
        let reflFade = 1
        if (swapAnim.active) {
          const u = clamp(swapAnim.t / swapAnim.dur)
          if (swapAnim.dir === 1) {
            reflFade = swapAnim.popped ? ease(0.46, 0.82, u) : 1 - ease(0.0, 0.36, u)
          } else {
            reflFade = ease(0.15, 0.85, u)
          }
        }
        drawScanlineReflection(
          activeObj.echo,
          live,
          stage === 'later' ? blue : ink,
          (stage === 'later' ? 0.24 : 0.19) * reflFade,
        )
      }

      // Subtle static micro-bubbles for reduced-motion / static snapshot previews
      if ((scene.reducedMotion || forceStatic) && forceBird < 0) {
        const snapBubbles = [
          [bubbleX - bubbleR - 14, bubbleY - 28, 11, 2, 0.55],
          [bubbleX + bubbleR + 16, bubbleY - 52, 9.5, 2, 0.45],
          [bubbleX - 30, bubbleY - bubbleR - 22, 10.5, 1, 0.48],
          [bubbleX + 38, bubbleY - bubbleR - 34, 8.5, 2, 0.4],
          [bubbleX - 8, bubbleY - bubbleR - 48, 9, 2, 0.34],
        ]
        for (const [bx, by, bsz, bband, ba] of snapBubbles) {
          mark(bubbleGlyphs[floor(bsz) % bubbleGlyphs.length] || 0, bband, bx, by, bsz, bsz * 1.1, ba)
        }
        sky.globalAlpha = 1
      }

      // 2) Fixed title anchor (always visible from t=0)
      print(sky, heading, 1, ink)

      // 3) Surface quote (none on 'empty', early on 'early', later on 'later') & underwater bubble
      const floatY = scene.reducedMotion || forceStatic ? 0 : sin(live * 1.85) * 3.2

      const drawSurfaceState = (which: Stage, alpha: number, yOff: number) => {
        if (which === 'empty' || alpha <= 0.01) return
        if (which === 'later') {
          print(sky, laterTag, alpha, blue, 0, yOff)
          print(sky, laterQuote, alpha, ink, 0, yOff, blue)
        } else {
          print(sky, earlyTag, alpha, muted, 0, yOff)
          print(sky, earlyQuote, alpha, ink, 0, yOff)
        }
      }

      const drawSubState = (
        which: Period | null,
        cx: number,
        cy: number,
        r: number,
        sx: number,
        sy: number,
        alpha: number,
        showText = true,
      ) => {
        if (!which || alpha <= 0.01) return
        if (which === 'later') {
          drawAsciiBubble(cx, cy, r, sx, sy, true, live, alpha, laterTagB, showText)
        } else {
          drawAsciiBubble(cx, cy, r, sx, sy, false, live, alpha, earlyTagB, showText)
        }
      }

      if (!swapAnim.active) {
        drawSurfaceState(stage, 1, 0)
        const waitBubble = waitingBubbleFor(stage)
        if (waitBubble) {
          const bIntroA =
            stage === 'empty'
              ? scene.reducedMotion || forceStatic
                ? forceBird >= 0
                  ? 0
                  : 1
                : ease(1.35, 2.05, intro)
              : 1
          drawSubState(
            waitBubble,
            bubbleX,
            bubbleY + floatY + (1 - bIntroA) * 22,
            bubbleR,
            1,
            1,
            bIntroA,
            bIntroA > 0.45,
          )
        }
      } else if (swapAnim.dir === -1) {
        const u = clamp(swapAnim.t / swapAnim.dur)
        const fadeOut = 1 - ease(0, 0.45, u)
        const fadeIn = ease(0.3, 1.0, u)
        drawSurfaceState(swapAnim.from, fadeOut, (1 - fadeOut) * 10)
        drawSurfaceState(swapAnim.to, fadeIn, (1 - fadeIn) * -10)
        const waitBubble = waitingBubbleFor(swapAnim.to)
        if (waitBubble) {
          const emergEase = 1 - pow(1 - fadeIn, 3)
          drawSubState(
            waitBubble,
            bubbleX,
            lerp(bubbleY + 42, bubbleY, emergEase),
            lerp(bubbleR * 0.55, bubbleR, emergEase),
            1,
            1,
            fadeIn,
            fadeIn > 0.45,
          )
        }
      } else {
        const u = clamp(swapAnim.t / swapAnim.dur)
        if (u < 0.4) {
          // Phase 1: old surface quote (if any) drifts UP & fades; rising bubble accelerates UP & swells
          const pRise = u / 0.4
          const accel = pRise * pRise
          const liftOut = ease(0, 0.38, u)
          drawSurfaceState(swapAnim.from, 1 - liftOut, -liftOut * 18)

          const bY = lerp(bubbleY, waterY + 4, accel)
          const bX = bubbleX + sin(pRise * PI * 2.5) * 2.2
          const bR = lerp(bubbleR, bubbleR * 1.16, accel)
          const sx = lerp(1, 0.93, accel)
          const sy = lerp(1, 1.1, accel)
          drawSubState(
            swapAnim.to === 'later' ? 'later' : 'early',
            bX,
            bY,
            bR,
            sx,
            sy,
            1,
            pRise < 0.72,
          )
        } else {
          // Phase 2: new surface quote floats UP out of the popped waterline; next bubble rises only if moving to 'early'
          const pReveal = clamp((u - 0.4) / 0.5)
          const tagAlpha = ease(0.42, 0.7, u)
          const tagDy = (1 - ease(0.42, 0.74, u)) * 32
          if (swapAnim.to === 'later') {
            print(sky, laterTag, tagAlpha, blue, 0, tagDy)
            printBuoyant(sky, laterQuote, pReveal, waterY - 16, live, ink, blue)
          } else if (swapAnim.to === 'early') {
            print(sky, earlyTag, tagAlpha, muted, 0, tagDy)
            printBuoyant(sky, earlyQuote, pReveal, waterY - 16, live, ink)
          }

          const nextBubble = waitingBubbleFor(swapAnim.to)
          if (nextBubble) {
            const pEmerg = ease(0.56, 1.0, u)
            const emergEase = 1 - pow(1 - pEmerg, 3)
            const bY = lerp(bubbleY + 54, bubbleY, emergEase)
            const bR = lerp(bubbleR * 0.42, bubbleR, emergEase)
            drawSubState(nextBubble, bubbleX, bY, bR, 1, 1, clamp(pEmerg * 1.4), pEmerg > 0.52)
          }
        }
      }

      // 4) Rising micro-bubbles (pop tiny ripples when hitting waterline)
      if (!scene.reducedMotion && !forceStatic) {
        for (let i = bubbles.length - 1; i >= 0; i--) {
          const b = bubbles[i]
          if (dt > 0) {
            b.x += (b.vx + sin(live * 4.5 + b.phase) * 18) * dt
            b.y += b.vy * dt
            b.vx *= 0.96
            b.life -= dt * 0.34
          }
          if (b.y <= waterY + 2) {
            if (b.sz > 9.8 && dt > 0) addSplash(b.x, 4.5)
            bubbles.splice(i, 1)
            continue
          }
          if (b.life <= 0) {
            bubbles.splice(i, 1)
            continue
          }
          mark(b.key, b.band, b.x, b.y, b.sz, b.sz * 1.15, clamp(b.life) * 0.78)
        }
      }

      // 5) Radial ASCII pop droplets bursting at waterline
      for (const sp of popSparks) {
        mark(sp.key, sp.band, sp.x, sp.y, sp.sz, sp.sz * 1.15, clamp(sp.life) * 0.92)
      }
      sky.globalAlpha = 1

      // 6) Authentic 04 ASCII Bird flies cleanly in the open sky corridor above the waterline
      if ((!forceStatic && !scene.reducedMotion && intro > 0.05 && intro < 1.8) || forceBird >= 0) {
        const bu = forceBird >= 0 ? forceBird : ease(0.05, 1.75, intro)
        const bx = lerp(-44, 436, bu)
        const by = waterY - 90 + 20 * c + sin(bu * PI * 3.0) * 5
        const sc = (0.34 + 0.1 * sin(bu * PI)) * (1 - 0.16 * c)
        const ang = sin(bu * PI * 3.0) * 0.045
        const bAlpha = forceBird >= 0 ? 1 : ease(0.05, 0.25, intro) * ease(1.8, 1.5, intro)
        bird(bx, by, sc, ang, forceBird >= 0 ? 1.0 : live, bAlpha)
        bird(bx, waterY + 62 - 12 * c, sc * 0.9, -ang, forceBird >= 0 ? 1.0 : live, 0.18 * bAlpha, {
          reflection: true,
        })
      }

      // 7) Bottom insight headline + 老友补白 (BOTH crystallize from electric-blue ASCII!)
      printScrambleReveal(sky, headlineObj, forceDecrypt >= 0 ? lerp(2.0, 3.35, forceDecrypt) : intro, live, {
        bedStart: 1.9,
        bedEnd: 2.25,
        start: 2.15,
        span: 0.72,
        charDur: 0.36,
        baseColor: ink,
      })
      if (forceDecrypt < 0 && forceBird < 0) {
        printScrambleReveal(sky, reflObj, intro, live, {
          bedStart: 2.85,
          bedEnd: 3.2,
          start: 3.1,
          span: 0.72,
          charDur: 0.36,
          baseColor: ink,
        })
      }
      sky.globalAlpha = 1

      // Bubble hit target visible whenever a waiting bubble exists ('empty' or 'early')
      const curTargetStage = swapAnim.active ? swapAnim.to : stage
      const bubbleReady = scene.reducedMotion || forceStatic || intro >= 1.85
      bubbleHit.hidden = !bubbleReady || waitingBubbleFor(curTargetStage) === null
    }

    function caption() {
      const cur = stage === 'later' ? story.after : stage === 'early' ? story.before : null
      $('#reading').textContent = [
        ...headingLines,
        ...(cur ? [cur.period, ...cur.lines] : []),
        ...story.headline,
        ...story.reflection,
      ].join('')
      const waitBubble = waitingBubbleFor(stage)
      if (waitBubble === 'early') {
        bubbleHit.setAttribute('aria-label', '点按或上滑，浮起' + story.before.period)
      } else if (waitBubble === 'later') {
        bubbleHit.setAttribute('aria-label', '点按或上滑，浮起' + story.after.period)
      }
    }

    function tickLoop() {
      cancelAnimationFrame(raf)
      lastNow = performance.now()
      function frame(now: number) {
        const dt = clamp((now - lastNow) / 1000, 0.001, 0.05)
        lastNow = now
        compose(max(0, (now - start) / 1000), dt)
        raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }

    function finish() {
      introBirdSplash = true
      caption()
      swapAnim = { active: false, t: 0, dur: 1.05, dir: 1, from: stage, to: stage, popped: true }
      if (scene.reducedMotion || forceStatic) {
        cancelAnimationFrame(raf)
        bubbles = []
        splashes = []
        popSparks = []
        waveBoost = 0
        compose(duration, 0)
      } else {
        start = performance.now() - duration * 1000
        compose(duration, 0)
        tickLoop()
      }
    }

    function play() {
      cancelAnimationFrame(raf)
      bubbles = []
      splashes = []
      popSparks = []
      waveBoost = 0.25
      introBirdSplash = false
      if (scene.reducedMotion || forceStatic) {
        const reqState = params.get('state')
        const target: Stage = reqState === 'later' ? 'later' : reqState === 'early' ? 'early' : 'empty'
        stage = target
        swapAnim = { active: false, t: 0, dur: 1.05, dir: 1, from: target, to: target, popped: true }
        if (forcePop) {
          swapAnim = { active: true, t: 0.5, dur: 1.05, dir: 1, from: 'early', to: 'later', popped: true }
          stage = 'later'
          spawnPopSparks(bubbleX, waterY, true)
        }
        caption()
        compose(duration, 0)
        return
      }
      stage = 'empty'
      swapAnim = { active: false, t: 0, dur: 1.05, dir: 1, from: 'empty', to: 'empty', popped: true }
      caption()
      if (recordMode) {
        compose(0, 0)
        return
      }
      start = performance.now()
      compose(0, 0)
      tickLoop()
    }

    function stepStage(dir: 1 | -1): boolean {
      if (swapAnim.active) return true
      if (dir === 1) {
        if (stage === 'empty') {
          if (time < duration) finish()
          triggerStage('early')
          return true
        }
        if (stage === 'early') {
          if (time < duration) finish()
          triggerStage('later')
          return true
        }
        return false
      }
      if (stage === 'later') {
        triggerStage('early')
        return true
      }
      if (stage === 'early') {
        triggerStage('empty')
        return true
      }
      return false
    }

    scene.on(replay, 'click', play)
    scene.on(bubbleHit, 'click', () => {
      stepStage(1)
    })
    scene.on(window, 'keydown', (e) => {
      if (!ready) return
      if (e.key === 'ArrowLeft') {
        stepStage(-1)
      } else if (e.key === 'ArrowRight') {
        stepStage(1)
      } else if (e.key === 'Escape') {
        triggerStage('empty')
      }
    })
    scene.on(window, 'hashchange', () => {
      if (!ready) return
      layout()
      play()
    })
    scene.on(window, 'resize', () => {
      if (ready) {
        layout()
        compose(time, 0)
      }
    })
    function onMotionChange() {
      if (ready) {
        replay.hidden = scene.reducedMotion
        finish()
      }
    }

    Promise.all([...[400, 600].map((w) => document.fonts.load(w + ' 26px "Glow Sans SC Extended"'))]).then(
      () => {
        if (scene.disposed) return
        layout()
        ready = true
        replay.hidden = scene.reducedMotion || forceStatic
        play()
      },
    )

    return {
      onMotionChange,
      redraw: () => {
        if (ready) compose(time, 0)
      },
      autoplayStep: () => {
        stepStage(1)
      },
      step: stepStage,
      getState: () => ({ ready, time, stage, active: stage, waterY, bubbleY }),
    }
  },
}
