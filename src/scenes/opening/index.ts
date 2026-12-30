import { createCanvasText } from '../shared/canvasText'
import {
  clamp,
  ease,
  easeIO as easeInOutCubic,
  easeOutCubic,
  hash,
  lerp,
  LETTERS as letters,
  TAU as tau,
} from '../../core/AsciiEffects'
import { markOn, buildWhiteAtlas, createFlight } from '../shared/flight'
import type { SceneDefinition } from '../../core/SceneTypes'
import {
  CAP_H,
  CAP_R,
  createCapsuleRenderer,
  createPaperBackground,
  makeRotMatrix,
  projectPoint,
  traceCapsuleInterior,
} from '../shared/capsule'
import html from './template.html?raw'
import css from './style.css?raw'

export const openingScene: SceneDefinition<'01'> = {
  id: '01',
  initialPhase: 'sealed',
  css,
  html,
  mount(scene) {
    const { story, requestAnimationFrame, cancelAnimationFrame } = scene
    const { sin, cos, abs, floor, round, min, max, sqrt, exp, hypot, PI } = Math

    const $ = scene.query
    const bg = $<HTMLCanvasElement>('#bg').getContext('2d')!
    const sky = $<HTMLCanvasElement>('#sky').getContext('2d')!
    const replayBtn = $('#replay')
    const capsuleHit = $('#capsule-hit')
    const openHint = $('#open-hint')
    const openedActions = $('#opened-actions')
    const enterBtn = $('#enter-btn')
    const resealBtn = $('#reseal-btn')
    const readingEl = $('#reading')
    $('main').setAttribute('aria-label', `01 · ${story.year} 年度胶囊`)
    capsuleHit.setAttribute('aria-label', `打开 ${story.year} 年度胶囊`)
    $('#enter-label').textContent = `进入 ${story.year} · ${story.activeDays} 天`

    const paperColor = '#fafaf6',
      inkColor = '#181a20',
      mutedColor = '#414854',
      blueColor = '#244fff'
    const params = new URLSearchParams(location.search)
    const forceStatic = params.get('static') === '1'
    const forceOpened = params.get('state') === 'opened' || params.get('open') === '1'
    const handoffStay = params.get('handoff') === 'stay'

    // Authentic 04/07/08 articulated ASCII bird atlas

    const atlas = scene.atlas
    let whiteAtlas: HTMLCanvasElement | null = null

    function mark(index: number, band: number, x: number, y: number, w: number, h: number, a: number) {
      markOn(sky, atlas, index, band, x, y, w, h, a)
    }
    function markWhite(index: number, band: number, x: number, y: number, w: number, h: number, a: number) {
      markOn(sky, whiteAtlas || atlas, index, band, x, y, w, h, a)
    }

    const idxOf = (ch: string) => letters.indexOf(ch)
    const scrambleGlyphs = ['~', ':', '/', '+', '=', 'x', 'o', '0', 'f', 'H', 'L', 'X', '#', '?', 's', 'k']
      .map(idxOf)
      .filter((i) => i >= 0)
    const softGlyphs = ['.', ':', '~', '-', "'", '`', '^', '/'].map(idxOf).filter((i) => i >= 0)
    const divIdleGlyphs = ['~', ':', '-', '=', '+', '/', '|', '^', '.'].map(idxOf).filter((i) => i >= 0)
    const divResGlyphs = ['#', '@', '&', '%', 'H', 'X', '=', '+', '0', '1', '5', '8']
      .map(idxOf)
      .filter((i) => i >= 0)

    const wispGlyphs = ['.', ':', "'", '`', '~', '-', '+', '/', 'o', 'x'].map(idxOf).filter((i) => i >= 0)

    // Exact articulated 3D swallow from 04/07/08

    const bird = createFlight(scene, sky, () => height, true)

    const { capBackCv, capFrontCv, renderCapsuleBuffers } = createCapsuleRenderer()
    const drawBackground = createPaperBackground(bg, paperColor, mutedColor)

    // Compute camera-to-sheet transform & mouth projection for Layer 2 interior world
    function getCapPose(tSealed: number, live: number, openSep: number, openT: number, dragLift: number) {
      let sep = 0,
        rx = 0.46,
        ry = -0.22 + sin(live * 0.62) * 0.2,
        rz = 0.56
      let topRx = 0,
        topRy = 0,
        topRz = 0,
        botRx = 0,
        botRy = 0,
        botRz = 0
      let topShiftX = 0,
        botShiftX = 0
      if (phase === 'sealed') {
        const appearU = ease(CHAOS_END, APPEAR_END, tSealed)
        const closeU = ease(PACK_END, CLOSE_END, tSealed)
        // Start wide open (0.60) so empty hollow mouths are unmistakably readable!
        sep = lerp(0.6, 0.0, closeU)
        // Slight expressive pitch open while catching fragments
        rx = 0.48 + 0.14 * (1 - closeU) + sin(live * 0.9) * 0.04
        ry = -0.24 + sin(live * 0.65) * 0.22 + (1 - appearU) * 0.5
        rz = 0.58 - 0.14 * (1 - closeU) + sin(live * 0.7) * 0.035
        if (dragLift > 0) {
          sep += clamp(dragLift / 165, 0, 0.34)
        }
      } else if (phase === 'opening') {
        const bU = clamp((openT - 0.18) / 0.84)
        sep = easeOutCubic(bU) * 1.75
        const tumble = easeInOutCubic(bU)
        rx = 0.46
        ry = -0.22
        rz = 0.56
        topRx = -tumble * 0.72
        topRy = tumble * 0.85
        topRz = -tumble * 0.62
        botRx = tumble * 0.64
        botRy = -tumble * 0.74
        botRz = tumble * 0.58
        topShiftX = tumble * 0.32
        botShiftX = -tumble * 0.28
      }
      const M_top = makeRotMatrix(rx + topRx, ry + topRy, rz + topRz)
      const M_bot = makeRotMatrix(rx + botRx, ry + botRy, rz + botRz)
      const M_mid = makeRotMatrix(rx, ry, rz)
      return { sep, rx, ry, rz, M_top, M_bot, M_mid, topShiftX, botShiftX }
    }

    // Inbound chaotic memory chips & fragments (reused across chaos -> open -> inhale)
    const CHAOS_COUNT = 38
    const wisps = Array.from({ length: CHAOS_COUNT }, (_, i) => {
      const side = i % 4
      const x =
        side === 0 ? 38 + hash(i * 17) * 78 : side === 1 ? 274 + hash(i * 23) * 82 : 42 + hash(i * 31) * 306
      const y =
        side === 2 ? 138 + hash(i * 37) * 88 : side === 3 ? 480 + hash(i * 41) * 92 : 165 + hash(i * 43) * 380
      const gIdx = wispGlyphs[floor(hash(i * 101 + 5) * wispGlyphs.length)] || 0
      const isChip = i % 5 === 0
      return {
        sx: x,
        sy: y,
        rot: (hash(i * 53) - 0.5) * 1.4,
        bobPh: hash(i * 59) * tau,
        bobAmp: 5 + hash(i * 67) * 11,
        delay: (i / CHAOS_COUNT) * 0.82 + hash(i * 71) * 0.18,
        dur: 0.66 + hash(i * 79) * 0.28,
        gIdx,
        isChip,
        w: 18 + floor(hash(i * 83) * 26),
        id: i,
        sz: 0.85 + hash(i * 113 + 7) * 0.55,
      }
    })

    // Readable memory words floating chaotically then diving into the hollow capsule mouth
    const fragItems = Array.from({ length: 10 }, (_, i) => {
      const spots = [
        [78, 195],
        [298, 176],
        [64, 312],
        [322, 292],
        [88, 432],
        [308, 412],
        [132, 162],
        [258, 472],
        [72, 508],
        [296, 512],
      ]
      return {
        sx: spots[i][0],
        sy: spots[i][1],
        bobPh: i * 1.37,
        bobAmp: 6 + (i % 3) * 3,
        delay: 0.1 + i * 0.095,
        dur: 0.78,
        id: i,
      }
    })

    // Outgoing spark particles when capsule bursts open
    const burstPts = Array.from({ length: 48 }, (_, i) => {
      const ang = hash(i * 61 + 17) * tau
      const spd = 75 + hash(i * 47 + 29) * 165
      const gIdx = wispGlyphs[floor(hash(i * 73 + 11) * wispGlyphs.length)] || 0
      return { ang, spd, gIdx, id: i, sz: 0.82 + hash(i * 97 + 3) * 0.68 }
    })

    function drawCapsuleAssembly(
      cx: number,
      cy: number,
      sc: number,
      tSealed: number,
      live: number,
      openSep: number,
      openT: number,
      openAlpha: number,
      dragLift: number,
      lockFlash: number,
      usePaper: boolean,
    ) {
      if (openAlpha <= 0.005) return
      // Subtle alive nudge/thump every ~1.9s when closed & ready!
      const isReady = phase === 'sealed' && tSealed >= PROC_END
      const thumpPhase = (live * 0.55) % 1
      const thump =
        isReady && !(scene.reducedMotion || forceStatic) && thumpPhase < 0.16
          ? sin((thumpPhase / 0.16) * PI) * 2.4 * sc
          : 0
      const wobbleY = (openSep > 0 ? 0 : sin(live * 1.8) * 3.0 * sc) + thump * 0.4
      const cyB = cy + wobbleY
      const cxB = cx + thump * sin(live * 14) * 0.8

      const appearU = phase === 'sealed' ? ease(CHAOS_END - 0.12, APPEAR_END - 0.15, tSealed) : 1
      const capA = openAlpha * appearU
      const fillLevel = phase === 'sealed' ? ease(CHAOS_END + 0.88, PACK_END + 0.15, tSealed) : 1
      const procEnergy = phase === 'sealed' ? ease(CLOSE_END - 0.3, PROC_END, tSealed) : 1
      const pose = getCapPose(tSealed, live, openSep, openT, dragLift)
      const drawSz = round(282 * sc * lerp(0.72, 1.0, easeOutCubic(appearU)))

      // Ambient halo removed for crisp 1-bit print aesthetic

      const viewSpan = renderCapsuleBuffers(pose, fillLevel, procEnergy, usePaper, capA, lockFlash)
      const halfSz = drawSz * 0.5
      // Projected open mouth center of lower cup (target where falling fragments dive!)
      const mP = projectPoint(0, pose.sep * 0.52 + 0.12, 0, pose.M_bot)
      const mouthX = cxB + (mP[0] / viewSpan) * halfSz
      const mouthY = cyB + (mP[1] / viewSpan) * halfSz

      // --- LAYER 1: Inner concave cavity & far shell walls ---
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capBackCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // --- LAYER 2: TRUE OCCLUDED INTERIOR (falling items + rising ASCII scramble + stirring bird!) ---
      if (capA > 0.15 && (fillLevel > 0.02 || procEnergy > 0.05)) {
        const isClosed = phase === 'opening' || (phase === 'sealed' && tSealed >= CLOSE_END - 0.12)
        // Render interior onto offscreen clipped layer so it sits strictly BETWEEN back wall and front glass
        sky.save()
        traceCapsuleInterior(sky, cxB, cyB, drawSz, viewSpan, pose, !isClosed)
        sky.clip()

        // 2a. Rising boiling ASCII scramble filling the hollow capsule (softer so bird stands out)
        const denseCount = round(lerp(12, 42, fillLevel) * (isClosed ? 1.0 : 0.8))
        const fillTop = lerp(cyB + 92 * sc, cyB - 86 * sc, fillLevel)
        const tickB = floor(live * (6.5 + procEnergy * 5.0))
        for (let i = 0; i < denseCount; i++) {
          const gx = cxB + (hash(i * 37 + tickB * 3) - 0.5) * 96 * sc
          const gy = lerp(fillTop, cyB + 92 * sc, hash(i * 53 + tickB * 5))
          const p = hash(i * 71 + tickB * 11)
          const gIdx = scrambleGlyphs[floor(p * scrambleGlyphs.length)] || 6
          const band = p > 0.62 ? 2 : p > 0.28 ? 1 : 0
          const a = clamp((0.24 + 0.38 * p) * fillLevel * (1 - openSep * 0.85)) * capA
          markWhite(gIdx, band, gx, gy, (8.0 + p * 3.5) * sc, (9.8 + p * 4.0) * sc, a)
        }

        // 2b. Living winged creature stirring & flapping INSIDE the charged capsule (enlarged 1.5x!)
        if (procEnergy > 0.08 && openSep < 0.35) {
          const bStir = procEnergy * (1 - openSep * 2.5) * capA
          const bx = cxB + sin(live * 1.65) * 8 * sc
          const by = cyB + cos(live * 1.25) * 7 * sc - 2 * sc
          const bRot = -0.46 + sin(live * 2.1) * 0.22
          const bScale = 0.66 * sc * (1 + 0.06 * sin(live * 3.2))
          bird(bx, by, bScale, bRot, live * 1.35, min(1, bStir * 1.0), { lightAtlas: whiteAtlas ?? atlas })
        }
        sky.restore()
      }

      // 2c. Fragments that have ALREADY crossed the rim and are falling inside Layer 2
      if (phase === 'sealed') {
        drawFragmentsLayer(tSealed, live, mouthX, mouthY, true)
      }

      // --- LAYER 3: Translucent front glass shell, specular highlights & crisp cut rim ---
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capFrontCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // 3b. Charged outer ASCII shimmer wrapping across the closed full capsule (visually distinct from empty!)
      if (procEnergy > 0.15 && openSep < 0.22 && capA > 0.1) {
        const tickO = floor(live * 7.5)
        const shN = round(34 * procEnergy)
        const { M_mid } = pose
        for (let i = 0; i < shN; i++) {
          const th = (hash(i * 41 + floor(live * 1.5) * 7) - 0.5) * 2.4
          const ly = (hash(i * 29 + 13) - 0.5) * (CAP_H * 2 + CAP_R * 1.1)
          const r = abs(ly) > CAP_H ? sqrt(max(0, CAP_R * CAP_R - (abs(ly) - CAP_H) ** 2)) : CAP_R
          const lx = r * 1.02 * sin(th),
            lz = r * 1.02 * cos(th)
          const p = projectPoint(lx, ly, lz, M_mid)
          if (p[2] < 0) continue
          const px = cxB + (p[0] / viewSpan) * halfSz,
            py = cyB + (p[1] / viewSpan) * halfSz
          const gIdx = scrambleGlyphs[floor(hash(i * 67 + tickO * 17) * scrambleGlyphs.length)] || 4
          const pulse = 0.35 + 0.65 * sin(live * 4.5 + i * 1.9)
          markWhite(gIdx, pulse > 0.6 ? 2 : 1, px, py, 6.8 * sc, 8.4 * sc, pulse * procEnergy * 0.68 * capA)
        }
      }

      // 3c. Lock-in seam pulse ring when halves latch shut
      if (lockFlash > 0.01) {
        const ringR = (72 + (1 - lockFlash) * 48) * sc
        const n = 32
        for (let i = 0; i < n; i++) {
          const th = (i / n) * tau + lockFlash * 0.35
          mark(
            idxOf(i % 3 === 0 ? '+' : '.'),
            2,
            cxB + cos(th) * ringR,
            cyB + sin(th) * ringR,
            7.5 * sc,
            9.5 * sc,
            lockFlash * 0.72,
          )
        }
      }

      // 3d. Fragments still OUTSIDE approaching the mouth (drawn IN FRONT of the cup!)
      if (phase === 'sealed') {
        drawFragmentsLayer(tSealed, live, mouthX, mouthY, false)
      }
      sky.globalAlpha = 1
    }

    // ---------- Typography & Scramble Reveal (07/08 Shared Language) ----------
    const { textFont, label, fitLines } = createCanvasText(sky, 0.92)

    function print(
      ctx: CanvasRenderingContext2D,
      obj: ReturnType<typeof label>,
      opacity = 1,
      color = inkColor,
      offsetX = 0,
      offsetY = 0,
      litColor = blueColor,
    ) {
      if (!obj || opacity <= 0.001) return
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
    interface RevealOptions {
      start: number
      span: number
      charDur: number
      bedStart: number
      bedEnd: number
      baseColor?: string
      litColor?: string
      white?: boolean
    }
    function printScrambleReveal(
      ctx: CanvasRenderingContext2D,
      obj: ReturnType<typeof label>,
      tEff: number,
      live: number,
      cfg: RevealOptions,
    ) {
      if (!obj) return
      const baseColor = cfg.baseColor || inkColor
      const litColor = cfg.litColor || blueColor
      const useWhite = !!cfg.white
      if (scene.reducedMotion || forceStatic) {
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
        const startT = cfg.start + (i / n) * cfg.span + (hash(i * 37 + 11) - 0.5) * 0.08
        const p = clamp((tEff - startT) / cfg.charDur)
        const cx = g.x + g.w * 0.5
        if (p < 0.92) {
          const sA = bedA * (1 - ease(0.35, 0.92, p)) * (isPunct ? 0.38 : 0.88)
          const h1 = hash(i * 89 + tickBase * 31)
          const gIdx = scrambleGlyphs[floor(h1 * scrambleGlyphs.length)] || 0
          const jx = (hash(i * 43 + tickBase * 17) - 0.5) * (isPunct ? 1.4 : 2.8)
          const jy = (hash(i * 71 + tickBase * 23) - 0.5) * (isPunct ? 1.4 : 2.6)
          markOn(
            ctx,
            useWhite ? whiteAtlas || atlas : atlas,
            gIdx,
            2,
            cx + jx,
            g.y + jy,
            obj.size * 0.64,
            obj.size * 0.78,
            sA,
          )
          if (!isPunct && p < 0.55) {
            const h2 = hash(i * 131 + tickBase * 47)
            const gIdx2 = softGlyphs[floor(h2 * softGlyphs.length)] || 0
            markOn(
              ctx,
              useWhite ? whiteAtlas || atlas : atlas,
              gIdx2,
              0,
              cx - jx * 1.2,
              g.y - jy * 1.1,
              obj.size * 0.48,
              obj.size * 0.58,
              sA * 0.52,
            )
          }
        }
        const cA = ease(0.28, 0.95, p)
        if (cA > 0.01) {
          ctx.globalAlpha = cA
          ctx.fillStyle = p < 0.7 ? (useWhite ? '#7c9bff' : blueColor) : g.lit ? litColor : baseColor
          ctx.fillText(g.g, g.x, g.y)
        }
      }
      ctx.globalAlpha = 1
    }

    // ---------- Living Single-Line ASCII Divider (05/08 Shared Language) ----------
    function drawDivider(y: number, progress: number, live: number, alpha = 1) {
      if (progress <= 0.01 || alpha <= 0.01) return
      const cols = 46,
        x0 = 28,
        x1 = 362,
        dx = (x1 - x0) / (cols - 1)
      const tick = floor(live * 5.4)
      const resLen = 11
      const isStatic = scene.reducedMotion || forceStatic
      for (let i = 0; i < cols; i++) {
        const u = i / (cols - 1)
        if (u > progress) break
        const edgeFade = isStatic ? 1 : clamp((progress - u) * 9)
        const inRes = i >= 0 && i < resLen
        const tKey = isStatic ? i * 19 + 7 : i * 31 + tick * 13
        const h = hash(tKey)
        const gIdx = inRes
          ? divResGlyphs[floor(h * divResGlyphs.length)] || 20
          : divIdleGlyphs[floor(h * divIdleGlyphs.length)] || 4
        const band = inRes ? 2 : h > 0.62 ? 1 : 0
        const w = inRes ? 7.4 : 6.2
        const gh = inRes ? 9.6 : 7.8
        const a = (inRes ? 0.94 : 0.44 + 0.26 * h) * edgeFade * alpha
        mark(gIdx, band, x0 + i * dx, y, w, gh, a)
      }
      sky.globalAlpha = 1
    }

    // ---------- Background Dotted Canvas + Blue-to-Paper Expansion Wave ----------
    let height = 844,
      ratio = 1,
      c = 0
    let headY = 49,
      subY = 96,
      capX = 195,
      capY = 348,
      capScale = 1,
      gatherNoteY = 590
    let skyMidY = 215,
      birdScale = 0.76,
      dateY = 322,
      dividerY = 348,
      quoteY = 374,
      echoY = 474,
      actionsY = 578
    let sealedHeadObj: ReturnType<typeof label>,
      openedHeadObj: ReturnType<typeof label>,
      gatherNoteObj: ReturnType<typeof label>,
      quoteObj: ReturnType<typeof label>,
      echoObj: ReturnType<typeof label>,
      fragObjs: ReturnType<typeof label>[] = []
    // ---------- Responsive Layout Across All 8 Viewports (320×568 .. 1440×900) ----------
    function layout() {
      const w = scene.width,
        h = scene.height
      ratio = min(w / 390, h / (w / h > 2 / 3 ? 844 : 670))
      height = min(925, h / ratio)
      c = clamp((844 - height) / 174)
      $('main').style.cssText =
        'width:' +
        390 * ratio +
        'px;height:' +
        height * ratio +
        'px;margin-top:' +
        max(0, (h - height * ratio) / 2) +
        'px'
      $('#sheet').style.cssText = 'height:' + height + 'px;transform:scale(' + ratio + ')'
      for (const ctx of [bg, sky]) {
        const d = max(2, min(4, min(devicePixelRatio || 1, 2.5) * ratio))
        ctx.canvas.width = round(390 * d)
        ctx.canvas.height = round(height * d)
        ctx.canvas.style.height = height + 'px'
        ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
      }

      const headSize = round((28 - 2 * c) * 10) / 10
      const headStep = headSize * 1.24
      headY = round(46 - 12 * c)
      subY = headY + headStep + 16
      replayBtn.style.top = round(headY - 6) + 'px'

      // --- Sealed layout ---
      capScale = clamp((height - 290) / 460, 0.78, 1.06)
      const noteFit = fitLines(story.gatherNote, round((18 - 1.4 * c) * 10) / 10, 13.5, false, 334, 2, 0.045, '', true)
      const noteSize = noteFit.size
      const noteStep = noteSize * 1.76
      const noteH = noteStep * noteFit.lines.length
      gatherNoteY = height - noteH - (44 - 12 * c)
      // Reserve room beneath capsule for "里面好像有东西在动" and optional tools rows.
      const reserveTools = story.tools.length > 4 ? 42 : story.tools.length ? 26 : 0
      const reserveHint = 38
      const capAvailTop = subY + 26
      const capAvailBottom = gatherNoteY - reserveTools - reserveHint - 12
      capX = 195
      capY = round((capAvailTop + capAvailBottom) / 2)
      const maxCapBySpace = (capAvailBottom - capAvailTop) / 242
      capScale = min(capScale, max(0.72, maxCapBySpace))

      // Capsule hit target centered tightly around capsule
      const hitW = round(194 * capScale),
        hitH = round(220 * capScale)
      capsuleHit.style.cssText =
        'left:' +
        round(capX - hitW / 2) +
        'px;top:' +
        round(capY - hitH / 2) +
        'px;width:' +
        hitW +
        'px;height:' +
        hitH +
        'px'
      openHint.style.top = round(capY + 114 * capScale) + 'px'

      // --- Opened layout ---
      // Fit quote & echo cleanly inside 334px safe width (28..362) with automatic wrapping
      const quoteFit = fitLines(
        story.quoteLines,
        round((22 - 1.8 * c) * 10) / 10,
        15,
        true,
        334,
        3,
        0.025,
        story.highlight,
        true,
      )
      const qSize = quoteFit.size
      const qStep = qSize * 1.58
      const qH = qStep * quoteFit.lines.length
      const echoFit = fitLines(
        story.echoLines,
        round((18 - 1.4 * c) * 10) / 10,
        13.5,
        false,
        334,
        3,
        0.045,
        '',
        true,
      )
      const eSize = echoFit.size
      const eStep = eSize * 1.82
      const eH = eStep * echoFit.lines.length
      const topPad = headY + headStep + 16
      // Place opened block gracefully with generous upper bird sky
      const actionsBlockH = 86
      actionsY = min(height - actionsBlockH - 18, round(height - 134 + 24 * c))
      echoY = actionsY - eH - (34 - 10 * c)
      quoteY = echoY - qH - (24 - 6 * c)
      dividerY = quoteY - (26 - 6 * c)
      dateY = dividerY - (24 - 4 * c)
      // Ensure bird sky has ample room even on short viewports
      const minSkyH = 140
      if (dateY - 20 - topPad < minSkyH) {
        const shift = minSkyH - (dateY - 20 - topPad)
        dateY += shift * 0.55
        dividerY += shift * 0.55
        quoteY += shift * 0.55
        echoY += shift * 0.55
        actionsY = min(height - actionsBlockH - 10, echoY + eH + 16)
      }
      const skyTop = topPad + 6
      const skyBot = dateY - 28
      skyMidY = round((skyTop + skyBot) / 2)
      birdScale = clamp((skyBot - skyTop) / 278, 0.58, 0.82)

      openedActions.style.top = round(actionsY) + 'px'

      // Build typography glyph objects
      sealedHeadObj = label([story.sealedTitle], headY, headSize, headStep, true, '', 28, 0.025)
      openedHeadObj = label([story.openedTitle], headY, headSize, headStep, true, '', 28, 0.025)
      gatherNoteObj = label(noteFit.lines, gatherNoteY, noteSize, noteStep, false, '', 28, 0.045)
      quoteObj = label(quoteFit.lines, quoteY, qSize, qStep, true, story.highlight, 28, 0.025)
      echoObj = label(echoFit.lines, echoY, eSize, eStep, false, '', 28, 0.045)

      // Keep reading mirror synced
      syncAria()
    }

    function syncAria() {
      if (phase === 'sealed') {
        readingEl.textContent =
          story.sealedTitle + '。' + story.range + '。' + story.gatherNote.join('') + '。点按打开胶囊。'
      } else if (phase === 'opened') {
        readingEl.textContent =
          story.openedTitle +
          '。' +
          story.firstDate +
          ' ' +
          story.firstMeta +
          '。' +
          story.quoteLines.join('') +
          ' ' +
          story.echoLines.join('')
      }
    }

    // ---------- 5-Beat State Machine ----------
    const CHAOS_END = 1.15
    const APPEAR_END = 2.05
    const PACK_END = 3.55
    const CLOSE_END = 4.35
    const PROC_END = 5.45
    const GATHER_DUR = PROC_END
    const OPEN_DUR = 2.85
    const EXIT_DUR = 0.85
    let phase = forceOpened ? 'opened' : 'sealed' // 'sealed' | 'opening' | 'opened' | 'exiting'
    let ready = false,
      raf = 0,
      lastNow = 0
    let gatherT = 0,
      openT = 0,
      exitT = 0,
      liveT = 0
    let dragStartY: number | null = null,
      dragLift = 0,
      dragOpened = false
    let maxWaveR = 980

    function updateBodyPhase() {
      const p = phase === 'opening' && openT >= 0.42 ? 'opened' : phase
      scene.root.dataset.phase = p
      const isStatic = scene.reducedMotion || forceStatic
      const showSealedCtrls = phase === 'sealed' && (isStatic || gatherT >= PROC_END - 0.35)
      capsuleHit.hidden = phase !== 'sealed'
      openHint.hidden = !showSealedCtrls
      if (showSealedCtrls) {
        const a = isStatic ? 1 : clamp((gatherT - (PROC_END - 0.35)) / 0.35)
        openHint.style.opacity = (a * 0.84).toFixed(3)
      }
      const showOpenedCtrls = phase === 'opened' && (isStatic || openT >= 2.45)
      openedActions.hidden = !showOpenedCtrls
      if (showOpenedCtrls) {
        const a = isStatic ? 1 : clamp((openT - 2.45) / 0.35)
        openedActions.style.opacity = a.toFixed(3)
      }
      if (phase === 'exiting') {
        openedActions.style.opacity = clamp(1 - exitT / 0.3).toFixed(3)
      }
    }

    function drawFragmentsLayer(
      t: number,
      live: number,
      mouthX: number,
      mouthY: number,
      behindFront: boolean,
    ) {
      // Draw multi-tool source labels on the front pass (wraps cleanly across rows for 1..12 tools).
      if (!behindFront && story.tools.length && phase === 'sealed') {
        const toolsA = ease(0.12, 0.6, t) * (t >= PACK_END ? clamp(1 - (t - PACK_END) / 0.4) : 1)
        if (toolsA > 0.01) {
          sky.save()
          sky.font = '400 10.5px "SF Mono",Menlo,monospace'
          sky.textBaseline = 'middle'
          sky.textAlign = 'left'
          const gap = 16
          const dotW = 10
          const maxRowW = 330
          const rows: Array<Array<{ label: string; w: number }>> = []
          let curRow: Array<{ label: string; w: number }> = []
          let curW = 0
          for (const tool of story.tools) {
            const w = dotW + sky.measureText(tool).width
            if (curRow.length > 0 && curW + gap + w > maxRowW) {
              rows.push(curRow)
              curRow = [{ label: tool, w }]
              curW = w
            } else {
              curW += (curRow.length > 0 ? gap : 0) + w
              curRow.push({ label: tool, w })
            }
          }
          if (curRow.length) rows.push(curRow)
          const rowStep = 16
          const baseRowY = gatherNoteY - 18 - (rows.length - 1) * rowStep
          rows.forEach((row, ri) => {
            const rowW = row.reduce((s, it) => s + it.w, 0) + gap * (row.length - 1)
            let ux = 195 - rowW / 2
            const yTools = baseRowY + ri * rowStep
            for (const it of row) {
              sky.globalAlpha = toolsA * 0.85
              sky.fillStyle = '#5c82ff'
              sky.beginPath()
              sky.arc(ux + 2.2, yTools, 2.2, 0, tau)
              sky.fill()
              sky.globalAlpha = toolsA * 0.74
              sky.fillText(it.label, ux + dotW, yTools)
              ux += it.w + gap
            }
          })
          sky.restore()
        }
      }

      // 1. Scattered ASCII shards & tiny rounded dialogue chips -> dive into mouthX, mouthY
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i]
        const u = t < APPEAR_END ? 0 : clamp((t - (APPEAR_END + w.delay * 0.95)) / w.dur)
        if (u >= 1) continue
        const isInside = u > 0.62
        if (isInside !== behindFront) continue
        const bobX = sin(live * 1.1 + w.bobPh) * w.bobAmp * 0.6
        const bobY = cos(live * 1.4 + w.bobPh) * w.bobAmp
        const x0 = w.sx + bobX,
          y0 = w.sy + bobY
        // Control point arcs cleanly ABOVE the open mouth so it visibly drops down inside!
        const cpx = lerp(x0, mouthX, 0.58)
        const cpy = min(y0, mouthY) - 42 - hash(w.id * 29) * 38
        const eu = easeInOutCubic(u)
        const mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 14)
        const a = ease(0.05, 0.35, t) * (1 - ease(0.78, 1, u)) * (w.isChip ? 0.72 : 0.86)
        const sc = lerp(1, 0.52, eu)
        if (w.isChip) {
          sky.save()
          sky.translate(px, py)
          sky.rotate(w.rot * (1 - eu))
          sky.globalAlpha = a
          sky.strokeStyle = behindFront ? 'rgba(250,250,246,.78)' : 'rgba(36,79,255,.62)'
          sky.lineWidth = 1
          sky.fillStyle = behindFront ? 'rgba(250,250,246,.22)' : 'rgba(36,79,255,.10)'
          const rw = w.w * sc,
            rh = 7 * sc
          sky.beginPath()
          sky.roundRect(-rw / 2, -rh / 2, rw, rh, 3.5 * sc)
          sky.fill()
          sky.stroke()
          sky.restore()
        } else {
          if (behindFront)
            markWhite(w.gIdx, u > 0.45 ? 2 : 1, px, py, (7 + w.sz * 4) * sc, (9 + w.sz * 4.5) * sc, a)
          else mark(w.gIdx, u > 0.45 ? 2 : 0, px, py, (7 + w.sz * 4) * sc, (9 + w.sz * 4.5) * sc, a)
        }
      }

      // 2. Readable memory words drifting in chaos, then plunging into the open capsule mouth!
      const frags = story.fragments
      sky.save()
      sky.font = textFont(13.5, false)
      sky.textBaseline = 'middle'
      sky.textAlign = 'center'
      for (let i = 0; i < fragItems.length; i++) {
        const f = fragItems[i]
        const u = t < APPEAR_END ? 0 : clamp((t - (APPEAR_END + f.delay)) / f.dur)
        if (u >= 1) continue
        const isInside = u > 0.64
        if (isInside !== behindFront) continue
        const x0 = f.sx + sin(live * 0.95 + f.bobPh) * 4.5
        const y0 = f.sy + cos(live * 1.15 + f.bobPh) * f.bobAmp
        const cpx = lerp(x0, mouthX, 0.55)
        const cpy = min(y0, mouthY) - 48
        const eu = easeInOutCubic(u)
        const mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 16)
        const a = ease(0.04, 0.32, t) * (1 - ease(0.72, 1, u))
        const sc = lerp(1, 0.42, eu)
        sky.save()
        sky.translate(px, py)
        sky.scale(sc, sc)
        sky.globalAlpha = a
        sky.fillStyle = behindFront ? '#fafaf6' : u > 0.4 ? blueColor : inkColor
        sky.fillText(frags[i % frags.length], 0, 0)
        sky.restore()
      }
      sky.restore()

      // 3. Subtle orbiting motes around the charged closed capsule (only on front pass)
      if (!behindFront && t >= CLOSE_END) {
        const idleA = ease(CLOSE_END, PROC_END, t)
        for (let i = 0; i < 14; i++) {
          const ang = hash(i * 37 + 5) * tau + live * (0.32 + 0.18 * hash(i * 19))
          const r = (96 + hash(i * 53 + 9) * 42) * capScale
          const px = capX + cos(ang) * r,
            py = capY + sin(ang) * r * 0.95 + sin(live * 1.5 + i) * 4
          const a = idleA * (0.26 + 0.34 * sin(live * 2.4 + i * 1.7))
          mark(i % 3 === 0 ? idxOf('+') : idxOf('.'), i % 2 ? 2 : 0, px, py, 6.5 * capScale, 8 * capScale, a)
        }
      }
    }

    // Single C∞ smooth emergence curve from capsule mouth to hover perch
    function birdPose(tOpen: number, live: number, tExit = 0) {
      const hx = 198,
        hy = skyMidY
      if (phase === 'exiting') {
        const u = clamp(tExit / EXIT_DUR)
        const e = u * u * (1.4 - 0.4 * u)
        const x = lerp(hx, 475, e)
        const y = lerp(hy, 460, e) - sin(u * PI) * 64
        const angle = -0.16 + 0.42 * sin(u * PI * 1.1) + 0.18 * u
        const sc = lerp(birdScale, 0.92, e)
        return { x, y, sc, angle, a: 1 - ease(0.72, 0.99, u) }
      }
      if (phase === 'opened' && (scene.reducedMotion || forceStatic)) {
        return { x: hx, y: hy, sc: birdScale, angle: -0.18, a: 1 }
      }
      // Emergence from (capX, capY) over tOpen in [0.34, 1.80]
      const u = clamp((tOpen - 0.34) / 1.46)
      const s = 1 - exp(-4.4 * u) * (1 + 4.4 * u) // Smooth damped critically-settled approach (C∞ feel, no hard brake)
      const norm = s / (1 - exp(-4.4) * (1 + 4.4))
      const x0 = capX,
        y0 = capY - 12 * capScale
      // Sweeping left-up then right-perch S-arc
      const x = lerp(x0, hx, norm) - sin(u * PI) * 72 * (1 - u * 0.3) + sin(live * 1.1) * 6 * ease(0.75, 1, u)
      const y =
        lerp(y0, hy, norm) - sin(u * PI) * 58 * (1 - u * 0.35) + sin(live * 1.9) * 5.2 * ease(0.7, 1, u)
      const sc = lerp(0.24, birdScale, easeOutCubic(clamp(u * 1.12)))
      // Tangent angle blends from crisp upward launch (-1.05 rad) to poised hover (-0.18 rad)
      const angle = lerp(-1.02, -0.18, easeInOutCubic(u)) + 0.06 * sin(live * 1.9 - 0.6) * ease(0.7, 1, u)
      const a = ease(0, 0.12, u)
      return { x, y, sc, angle, a }
    }

    function drawDateLine(tEff: number, live: number, a: number) {
      if (a <= 0.01) return
      sky.save()
      const isStatic = scene.reducedMotion || forceStatic
      const p = isStatic ? 1 : ease(1.12, 1.62, tEff)
      if (p <= 0.01) {
        sky.restore()
        return
      }
      sky.globalAlpha = p * a
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.font = '500 12.5px "Archivo Expanded",sans-serif'
      sky.fillStyle = blueColor
      sky.fillText(story.firstDate, 28, dateY)
      const dw = sky.measureText(story.firstDate).width
      sky.font = '400 13.5px "Glow Sans SC Extended",sans-serif'
      sky.fillStyle = mutedColor
      sky.fillText(' · ' + story.firstMeta, 28 + dw + 2, dateY)
      sky.restore()
    }

    function drawOpeningWaveRing(waveR: number, alpha: number) {
      if (waveR < 16 || waveR > maxWaveR * 0.96 || alpha <= 0.01) return
      const n = clamp(round(waveR * 0.34), 24, 96)
      for (let i = 0; i < n; i++) {
        const th = (i / n) * tau + waveR * 0.005
        const x = capX + cos(th) * waveR,
          y = capY + sin(th) * waveR
        if (x < -18 || x > 408 || y < -18 || y > height + 18) continue
        const gIdx = scrambleGlyphs[floor(hash(i * 53 + round(waveR * 0.4)) * scrambleGlyphs.length)] || 6
        mark(gIdx, i % 2 ? 2 : 1, x, y, 9.5, 11.5, alpha * (0.42 + 0.45 * hash(i * 19)))
      }
      sky.globalAlpha = 1
    }

    function drawOpeningSparks(openT: number) {
      const u = clamp((openT - 0.22) / 0.95)
      if (u <= 0 || u >= 1) return
      for (let i = 0; i < burstPts.length; i++) {
        const sp = burstPts[i]
        const r = sp.spd * easeOutCubic(u) * capScale + 18 * capScale
        const x = capX + cos(sp.ang) * r,
          y = capY + sin(sp.ang) * r
        const a = (1 - u) * 0.82
        mark(sp.gIdx, u < 0.4 ? 2 : 1, x, y, 8.5 * sp.sz, 10.5 * sp.sz, a)
      }
      sky.globalAlpha = 1
    }

    function compose() {
      maxWaveR = hypot(max(capX, 390 - capX), max(capY, height - capY)) * 1.08
      const isStatic = scene.reducedMotion || forceStatic
      sky.clearRect(0, 0, 390, height)

      // Compute background polarity wave
      let waveR = 0,
        inPaper = false
      if (phase === 'opening') {
        const wU = clamp((openT - 0.18) / 0.76)
        waveR = easeInOutCubic(wU) * maxWaveR
        inPaper = wU >= 1
      } else if (phase === 'opened' || phase === 'exiting') {
        inPaper = true
        waveR = maxWaveR
      }
      drawBackground(height, inPaper ? { top: dateY - 18, height: echoY - dateY + 96 } : undefined)

      // --- SEALED (5-beat lifecycle: chaos -> open-empty -> inhale -> close -> processing/alive!) ---
      if (phase === 'sealed') {
        const gT = isStatic ? PROC_END + 0.2 : gatherT
        const lockFlash = isStatic
          ? 0
          : max(0, 1 - abs(gT - CLOSE_END) / 0.28) * (gT >= CLOSE_END - 0.08 ? 1 : 0)
        // Header + live phase status immediately visible at t = 0
        print(sky, sealedHeadObj, 1, inkColor, 0, 0, inkColor)
        const spinChars = ['|', '/', '-', '\\']
        const spin = spinChars[floor(liveT * 8) % 4]
        let statusText = story.metaRight + '已封存'
        if (!isStatic) {
          if (gT < CHAOS_END) statusText = '散落的这一年'
          else if (gT < APPEAR_END) statusText = '空胶囊已展开'
          else if (gT < PACK_END) statusText = '正在收进胶囊'
          else if (gT < CLOSE_END) statusText = '缓缓合拢中'
          else if (gT < PROC_END) statusText = '凝聚显影中 ' + spin
          else statusText = story.metaRight + '已封存'
        }
        sky.save()
        sky.font = '500 10.5px "Archivo Expanded",sans-serif'
        sky.textBaseline = 'middle'
        sky.textAlign = 'left'
        sky.fillStyle = blueColor
        sky.fillText(story.range, 29, subY)
        const rangeW = sky.measureText(story.range).width
        sky.fillStyle = gT >= CLOSE_END && gT < PROC_END ? inkColor : mutedColor
        sky.font = '400 12px "Glow Sans SC Extended",sans-serif'
        sky.fillText(' · ' + statusText, 29 + rangeW + 4, subY)
        sky.restore()

        drawCapsuleAssembly(
          capX,
          capY,
          capScale,
          gT,
          isStatic ? 1.2 : liveT,
          0,
          0,
          1,
          dragLift,
          lockFlash,
          true,
        )

        printScrambleReveal(sky, gatherNoteObj, gT, isStatic ? 0 : liveT, {
          bedStart: CLOSE_END + 0.12,
          bedEnd: CLOSE_END + 0.42,
          start: CLOSE_END + 0.36,
          span: 0.58,
          charDur: 0.4,
          white: false,
          baseColor: inkColor,
          litColor: blueColor,
        })
        updateBodyPhase()
        return
      }

      // --- OPENING (3D explosion burst + wave-edge polarity flip + bird emergence!) ---
      if (phase === 'opening') {
        if (waveR < maxWaveR) {
          sky.save()
          sky.beginPath()
          sky.rect(0, 0, 390, height)
          if (waveR > 1) sky.arc(capX, capY, waveR, 0, tau, true)
          sky.clip('evenodd')
          print(sky, sealedHeadObj, 1, inkColor, 0, 0, inkColor)
          sky.restore()
        }
        if (waveR > 1) {
          sky.save()
          sky.beginPath()
          sky.arc(capX, capY, waveR, 0, tau)
          sky.clip()
          print(sky, openedHeadObj, 1, inkColor, 0, 0, inkColor)
          sky.restore()
        }

        // Anticipation tremor (0..0.20s), then 3D tumbling explosion (0.18..1.05s)
        const tremor = openT < 0.2 ? sin(openT * 95) * 2.8 * clamp(openT / 0.2) : 0
        const openSep = ease(0.18, 1.02, openT)
        const capFade = clamp(1 - ease(0.54, 1.02, openT))
        const flare = openT < 0.24 ? ease(0, 0.2, openT) : clamp(1 - (openT - 0.2) / 0.3)
        if (waveR < 12) {
          drawCapsuleAssembly(
            capX + tremor,
            capY,
            capScale,
            PROC_END + 0.2,
            liveT,
            openSep,
            openT,
            capFade,
            0,
            flare,
            true,
          )
        } else {
          sky.save()
          sky.beginPath()
          sky.arc(capX, capY, waveR, 0, tau)
          sky.clip()
          drawCapsuleAssembly(
            capX + tremor,
            capY,
            capScale,
            PROC_END + 0.2,
            liveT,
            openSep,
            openT,
            capFade,
            0,
            flare,
            true,
          )
          sky.restore()
        }

        // Expanding paper shockwave ring + ASCII sparks
        drawOpeningWaveRing(waveR, clamp(1 - openT / 0.96))
        drawOpeningSparks(openT)

        // Articulated 3D electric-blue ASCII swallow breaks free
        if (openT >= 0.34) {
          const bp = birdPose(openT, liveT)
          bird(bp.x, bp.y, bp.sc, bp.angle, liveT * 0.92 + 1.2, bp.a)
        }

        // Reveal date, living divider, first quote & echo
        drawDateLine(openT, liveT, 1)
        drawDivider(dividerY, ease(1.02, 1.52, openT), liveT, 1)
        printScrambleReveal(sky, quoteObj, openT, liveT, {
          bedStart: 1.08,
          bedEnd: 1.28,
          start: 1.24,
          span: 0.64,
          charDur: 0.4,
          baseColor: inkColor,
          litColor: blueColor,
        })
        printScrambleReveal(sky, echoObj, openT, liveT, {
          bedStart: 1.72,
          bedEnd: 1.92,
          start: 1.86,
          span: 0.58,
          charDur: 0.38,
          baseColor: inkColor,
          litColor: blueColor,
        })
        updateBodyPhase()
        return
      }

      // --- OPENED & EXITING ---
      const exitFade = phase === 'exiting' ? clamp(1 - exitT / 0.45) : 1
      print(sky, openedHeadObj, exitFade, inkColor, 0, 0, inkColor)
      const bp = birdPose(OPEN_DUR, isStatic ? 0 : liveT, exitT)
      // Subtle ASCII slipstream trail during handoff to P02
      if (phase === 'exiting') {
        for (let i = 0; i < 18; i++) {
          const lag = 0.04 + i * 0.03
          const bp2 = birdPose(OPEN_DUR, liveT, max(0, exitT - lag))
          const jx = (hash(i * 37 + floor(exitT * 30)) - 0.5) * 22
          const jy = (hash(i * 53 + floor(exitT * 30)) - 0.5) * 22
          mark(
            scrambleGlyphs[i % scrambleGlyphs.length],
            i % 2 ? 2 : 1,
            bp2.x + jx,
            bp2.y + jy,
            7.5,
            9.5,
            (1 - i / 18) * 0.62 * bp.a,
          )
        }
      }
      bird(bp.x, bp.y, bp.sc, bp.angle, isStatic ? 1.45 : liveT * 0.92 + 1.2, bp.a)
      drawDateLine(OPEN_DUR, isStatic ? 0 : liveT, exitFade)
      drawDivider(dividerY, 1, isStatic ? 0 : liveT, exitFade)
      print(sky, quoteObj, exitFade, inkColor, 0, 0, blueColor)
      print(sky, echoObj, exitFade, inkColor, 0, 0, blueColor)
      updateBodyPhase()
    }

    // ---------- Animation Loop ----------
    function tick(now: number) {
      raf = 0
      if (!ready) return
      const dt = lastNow ? clamp((now - lastNow) / 1000, 0, 0.05) : 0.016
      lastNow = now
      liveT += dt
      if (phase === 'sealed') {
        gatherT += dt
      } else if (phase === 'opening') {
        openT += dt
        if (openT >= OPEN_DUR) {
          phase = 'opened'
          syncAria()
        }
      } else if (phase === 'exiting') {
        exitT += dt
        if (exitT >= EXIT_DUR) {
          if (!handoffStay) {
            scene.navigate(1)
            return
          }
          compose()
          return
        }
      }
      compose()
      if (!scene.reducedMotion && !forceStatic) {
        raf = requestAnimationFrame(tick)
      }
    }
    function ensureLoop() {
      if (scene.reducedMotion || forceStatic) {
        compose()
        return
      }
      if (!raf) {
        lastNow = 0
        raf = requestAnimationFrame(tick)
      }
    }

    // ---------- Actions ----------
    function triggerOpen() {
      if (phase !== 'sealed') return
      dragLift = 0
      if (scene.reducedMotion || forceStatic) {
        phase = 'opened'
        openT = OPEN_DUR
        syncAria()
        compose()
        return
      }
      phase = 'opening'
      openT = 0
      syncAria()
      ensureLoop()
    }
    function triggerReseal() {
      if (phase !== 'opened' && phase !== 'exiting') return
      phase = 'sealed'
      gatherT = GATHER_DUR
      openT = 0
      exitT = 0
      dragLift = 0
      syncAria()
      compose()
      ensureLoop()
    }
    function triggerReplay() {
      if (scene.reducedMotion || forceStatic) {
        phase = 'sealed'
        gatherT = GATHER_DUR
        openT = 0
        exitT = 0
        dragLift = 0
        syncAria()
        compose()
        return
      }
      phase = 'sealed'
      gatherT = 0
      openT = 0
      exitT = 0
      dragLift = 0
      syncAria()
      compose()
      ensureLoop()
    }
    function triggerEnter() {
      if (phase !== 'opened') return
      scene.navigate(1)
    }

    // Events: click, swipe-up on capsule, keyboard
    scene.on(resealBtn, 'click', triggerReseal)
    scene.on(replayBtn, 'click', triggerReplay)
    scene.on(enterBtn, 'click', triggerEnter)

    scene.on(capsuleHit, 'pointerdown', (e) => {
      if (phase !== 'sealed') return
      dragStartY = e.clientY
      dragLift = 0
      dragOpened = false
      capsuleHit.setPointerCapture?.(e.pointerId)
    })
    scene.on(capsuleHit, 'pointermove', (e) => {
      if (dragStartY === null || phase !== 'sealed' || dragOpened) return
      const dy = dragStartY - e.clientY
      dragLift = clamp(dy, 0, 58)
      if (dy >= 30) {
        dragOpened = true
        dragStartY = null
        triggerOpen()
      } else if (scene.reducedMotion || forceStatic) {
        compose()
      }
    })
    scene.on(capsuleHit, 'pointerup', (e) => {
      if (dragStartY === null) return
      const dy = dragStartY - e.clientY
      dragStartY = null
      if (!dragOpened && phase === 'sealed') {
        if (abs(dy) < 14 || dy >= 22) triggerOpen()
        else {
          dragLift = 0
          compose()
        }
      }
    })
    scene.on(capsuleHit, 'pointercancel', () => {
      dragStartY = null
      dragLift = 0
      compose()
    })
    scene.on(capsuleHit, 'click', (e) => {
      // Keyboard activation (detail === 0)
      if (e.detail === 0) triggerOpen()
    })

    scene.on(window, 'keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if (phase === 'sealed' && document.activeElement !== replayBtn) {
          e.preventDefault()
          triggerOpen()
        }
      } else if (e.key === 'ArrowRight') {
        if (phase === 'opened') {
          e.preventDefault()
          triggerEnter()
        }
      } else if (e.key === 'Escape') {
        if (phase === 'opened') {
          e.preventDefault()
          triggerReseal()
        }
      }
    })

    scene.on(window, 'hashchange', () => {
      layout()
      if (phase === 'opened') {
        openT = OPEN_DUR
      } else {
        gatherT = scene.reducedMotion || forceStatic ? GATHER_DUR : 0
      }
      syncAria()
      compose()
      ensureLoop()
    })
    scene.on(window, 'resize', () => {
      if (ready) {
        layout()
        compose()
      }
    })
    function onMotionChange() {
      if (!ready) return
      replayBtn.hidden = scene.reducedMotion || forceStatic
      if (scene.reducedMotion) {
        if (phase === 'opening') {
          phase = 'opened'
          openT = OPEN_DUR
        }
        if (phase === 'sealed') {
          gatherT = GATHER_DUR
        }
        compose()
      } else ensureLoop()
    }

    // Bootstrap
    /* shared atlas preloaded */
    Promise.all([
      Promise.resolve(),
      ...[400, 700].map((w) => document.fonts.load(w + ' 28px "Glow Sans SC Extended"')),
      document.fonts.load('400 14px "Archivo Expanded"').catch(() => {}),
    ]).then(() => {
      if (scene.disposed) return
      whiteAtlas = buildWhiteAtlas(atlas)
      layout()
      ready = true
      replayBtn.hidden = scene.reducedMotion || forceStatic
      if (scene.reducedMotion || forceStatic) {
        if (forceOpened) {
          phase = 'opened'
          openT = OPEN_DUR
        } else {
          phase = 'sealed'
          gatherT = GATHER_DUR
        }
        compose()
      } else {
        if (forceOpened) {
          phase = 'opened'
          openT = OPEN_DUR
        }
        compose()
        ensureLoop()
      }
    })

    return {
      onMotionChange,
      redraw: () => {
        if (typeof compose === 'function') compose()
      },
      autoplayStep: () => {
        if (phase === 'sealed' && typeof triggerOpen === 'function') triggerOpen()
      },
      step: (dir) => {
        if (dir === 1) {
          if (phase === 'sealed') {
            triggerOpen()
            return true
          }
          if (phase === 'opening') return true
          return false
        }
        if (phase === 'opened') {
          triggerReseal()
          return true
        }
        if (phase === 'opening') return true
        return false
      },
      getState: () => ({ phase, gatherT, openT, capX, capY, skyMidY, ready }),
    }
  },
}
