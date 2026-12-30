import { createCanvasText, wrapCanvasLine } from '../shared/canvasText'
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

export const sealScene: SceneDefinition<'10'> = {
  id: '10',
  initialPhase: 'write',
  css,
  html,
  mount(scene) {
    const { story, requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout } = scene
    const yr = story.year
    const nextYr = String(Number(yr) + 1)
    scene.query('main').setAttribute('aria-label', `10 · 封存 ${yr}`)
    const { sin, cos, abs, floor, round, min, max, sqrt, pow, hypot, PI } = Math

    const $ = scene.query
    const bg = $<HTMLCanvasElement>('#bg').getContext('2d')!
    const sky = $<HTMLCanvasElement>('#sky').getContext('2d')!
    const sheet = $('#sheet')
    const replayBtn = $('#replay')
    const capsuleHit = $('#capsule-hit')
    const composer = $('#composer')
    const promptDot = $('#prompt-dot')
    const promptText = $('#prompt-text')
    const noteInput = $<HTMLTextAreaElement>('#note-input')
    const sampleBtn = $('#sample-btn')
    const charCount = $('#char-count')
    const writeActions = $('#write-actions')
    const sealBtn = $('#seal-btn')
    const sealLabel = $('#seal-label')
    const noteSummary = $('#note-summary')
    const peekBtn = $('#peek-btn')
    const notePeek = $('#note-peek')
    const peekQuote = $('#peek-quote')
    const includeNoteCb = $<HTMLInputElement>('#include-note-cb')
    const toastEl = $('#seal-toast')
    const sealedActions = $('#sealed-actions')
    const exportBtn = $('#export-btn')
    const unsealBtn = $('#unseal-btn')
    const readingEl = $('#reading')

    const paperColor = '#fafaf6',
      inkColor = '#181a20',
      mutedColor = '#414854',
      blueColor = '#244fff'

    // Authentic 01/04/07/08 articulated ASCII bird atlas (blue + white gradient)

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

    const wispGlyphs = ['.', ':', "'", '`', '~', '-', '+', '/', 'o', 'x'].map(idxOf).filter((i) => i >= 0)

    // Exact articulated 3D swallow from 04/07/08

    const bird = createFlight(scene, sky, () => height, true)

    const { capBackCv, capFrontCv, renderCapsuleBuffers } = createCapsuleRenderer()
    const drawBackground = createPaperBackground(bg, paperColor, mutedColor)

    // Typography helpers (identical to 01-开场胶囊)
    const { textFont, label, fitLines } = createCanvasText(sky, 0.92)

    function print(
      ctx: CanvasRenderingContext2D,
      obj: ReturnType<typeof label>,
      opacity = 1,
      color = inkColor,
      litColor = blueColor,
    ) {
      if (!obj || opacity <= 0.001) return
      ctx.globalAlpha = min(1, opacity)
      ctx.font = textFont(obj.size, obj.bold)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      for (const g of obj.glyphs) {
        ctx.fillStyle = g.lit ? litColor : color
        ctx.fillText(g.g, g.x, g.y)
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
      if (scene.reducedMotion || tEff >= cfg.start + cfg.span + cfg.charDur + 0.12) {
        print(ctx, obj, 1, baseColor, litColor)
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

    // Inbound ASCII shards & tiny pill wisps (same aesthetic as 01-开场胶囊)
    const WISP_COUNT = 32
    const wisps = Array.from({ length: WISP_COUNT }, (_, i) => {
      const side = i % 4
      const x =
        side === 0 ? 38 + hash(i * 17) * 78 : side === 1 ? 274 + hash(i * 23) * 82 : 42 + hash(i * 31) * 306
      const y =
        side === 2 ? 140 + hash(i * 37) * 88 : side === 3 ? 470 + hash(i * 41) * 88 : 170 + hash(i * 43) * 360
      const gIdx = wispGlyphs[floor(hash(i * 101 + 5) * wispGlyphs.length)] || 0
      const isChip = i % 5 === 0
      return {
        sx: x,
        sy: y,
        rot: (hash(i * 53) - 0.5) * 1.4,
        bobPh: hash(i * 59) * tau,
        bobAmp: 5 + hash(i * 67) * 10,
        delay: (i / WISP_COUNT) * 0.72 + hash(i * 71) * 0.16,
        dur: 0.68 + hash(i * 79) * 0.26,
        gIdx,
        isChip,
        w: 18 + floor(hash(i * 83) * 24),
        id: i,
        sz: 0.85 + hash(i * 113 + 7) * 0.55,
      }
    })

    // Layout metrics
    let height = 844,
      ratio = 1,
      c = 0,
      isCompact = false
    let headY = 48,
      subY = 86,
      skyMidY = 250,
      birdScale = 0.72
    let composerY = 490,
      writeActionsY = 732
    let capX = 195,
      capY = 330,
      capScale = 0.98,
      closingY = 538,
      summaryY = 622,
      sealedActionsY = 732
    let writeHeadObj: ReturnType<typeof label>,
      sealedHeadObj: ReturnType<typeof label>,
      closingObj: ReturnType<typeof label>
    let maxWaveR = 980

    // State machine
    const SEAL_DUR = 3.6
    const WAVE_END = 0.88
    const CAP_APPEAR_END = 1.02
    const INHALE_START = 0.68
    const CLOSE_START = 2.18
    const CLOSE_END = 2.98

    let ready = false,
      raf = 0,
      lastNow = 0
    let phase = 'write' // 'write' | 'sealing' | 'sealed'
    let sealT = 0,
      liveT = 0,
      nudgeT = 0
    let sealedNote = '',
      peekOpen = false,
      isComposing = false,
      toastTimer = 0
    let inhaleTokens: ReturnType<typeof tokenizeNote> = []

    function sanitizeNote(raw: string) {
      return raw
        .replace(/\r?\n+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, 48)
    }

    function tokenizeNote(note: string) {
      const clean = sanitizeNote(note)
      const items = []
      if (clean) {
        // Break user's note into poetic 3-5 char floating phrases so their actual words dive into the cup
        const parts = clean
          .split(/[，。！？；、：,.;:!?]+/)
          .map((s) => s.trim())
          .filter(Boolean)
        for (const part of parts) {
          const chars = [...part]
          if (chars.length <= 5) items.push(part)
          else {
            for (let i = 0; i < chars.length; i += 4) {
              const seg = chars.slice(i, i + 4).join('')
              if (seg) items.push(seg)
              if (items.length >= 8) break
            }
          }
          if (items.length >= 8) break
        }
      }
      // Fill the remaining space with echoes from the report.
      for (const tok of story.fallbackTokens) {
        if (items.length >= 10) break
        items.push(tok)
      }
      const spots = [
        [82, 196],
        [296, 182],
        [68, 314],
        [318, 298],
        [88, 430],
        [306, 418],
        [132, 166],
        [258, 470],
        [74, 506],
        [296, 502],
      ]
      return items.slice(0, 10).map((text, i) => ({
        text,
        sx: spots[i][0],
        sy: spots[i][1],
        bobPh: i * 1.29,
        bobAmp: 5 + (i % 3) * 3,
        delay: 0.04 + i * 0.085,
        dur: 0.82,
        isUser:
          i < min(8, clean ? items.length : 0) && clean.length > 0 && !story.fallbackTokens.includes(text),
      }))
    }

    function drawSealWaveRing(waveR: number, alpha: number) {
      if (waveR < 18 || waveR > maxWaveR * 0.97 || alpha <= 0.01) return
      const n = clamp(round(waveR * 0.34), 24, 96)
      for (let i = 0; i < n; i++) {
        const th = (i / n) * tau + waveR * 0.005
        const x = capX + cos(th) * waveR,
          y = capY + sin(th) * waveR
        if (x < -18 || x > 408 || y < -18 || y > height + 18) continue
        const gIdx = scrambleGlyphs[floor(hash(i * 53 + round(waveR * 0.4)) * scrambleGlyphs.length)] || 6
        mark(gIdx, i % 2 ? 2 : 0, x, y, 9.5, 11.5, alpha * (0.46 + 0.44 * hash(i * 19)))
      }
      sky.globalAlpha = 1
    }

    function getCapPose(tSeal: number, live: number) {
      let sep = 0,
        rx = 0.46,
        ry = -0.22 + sin(live * 0.62) * 0.2,
        rz = 0.56
      if (phase === 'sealing') {
        const appearU = ease(0.26, CAP_APPEAR_END, tSeal)
        const closeU = ease(CLOSE_START, CLOSE_END, tSeal)
        sep = lerp(0.62, 0.0, closeU)
        rx = 0.48 + 0.14 * (1 - closeU) + sin(live * 0.9) * 0.04
        ry = -0.24 + sin(live * 0.65) * 0.22 + (1 - appearU) * 0.5
        rz = 0.58 - 0.14 * (1 - closeU) + sin(live * 0.7) * 0.035
      } else {
        // Gentle living bob + tap nudge when sealed
        const nAmt = nudgeT > 0 ? sin(nudgeT * PI) * 0.14 : 0
        rx = 0.46 + nAmt
        ry = -0.22 + sin(live * 0.62) * 0.2 + nAmt * 0.9
        rz = 0.56 + sin(live * 0.7) * 0.03
      }
      const M_top = makeRotMatrix(rx, ry, rz)
      const M_bot = makeRotMatrix(rx, ry, rz)
      const M_mid = makeRotMatrix(rx, ry, rz)
      return { sep, rx, ry, rz, M_top, M_bot, M_mid, topShiftX: 0, botShiftX: 0 }
    }

    function drawInhaleLayer(
      tSeal: number,
      live: number,
      mouthX: number,
      mouthY: number,
      behindFront: boolean,
    ) {
      if (phase !== 'sealing') return
      // 1. ASCII wisps & tiny dialogue chips curving over rim into lower cup
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i]
        const u = tSeal < INHALE_START ? 0 : clamp((tSeal - (INHALE_START + w.delay * 0.9)) / w.dur)
        if (u <= 0 || u >= 1) continue
        const isInside = u > 0.62
        if (isInside !== behindFront) continue
        const x0 = w.sx + sin(live * 1.1 + w.bobPh) * w.bobAmp * 0.6
        const y0 = w.sy + cos(live * 1.4 + w.bobPh) * w.bobAmp
        const cpx = lerp(x0, mouthX, 0.58)
        const cpy = min(y0, mouthY) - 42 - hash(w.id * 29) * 36
        const eu = easeInOutCubic(u),
          mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 14)
        const a =
          ease(INHALE_START, INHALE_START + 0.25, tSeal) * (1 - ease(0.78, 1, u)) * (w.isChip ? 0.74 : 0.88)
        const sc = lerp(1, 0.5, eu)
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

      // 2. Tokens from the user's note and year echoes diving into the cup
      sky.save()
      sky.font = textFont(13.5, false)
      sky.textBaseline = 'middle'
      sky.textAlign = 'center'
      for (let i = 0; i < inhaleTokens.length; i++) {
        const f = inhaleTokens[i]
        const u = tSeal < INHALE_START ? 0 : clamp((tSeal - (INHALE_START + f.delay)) / f.dur)
        if (u <= 0 || u >= 1) continue
        const isInside = u > 0.64
        if (isInside !== behindFront) continue
        const x0 = f.sx + sin(live * 0.95 + f.bobPh) * 4.5
        const y0 = f.sy + cos(live * 1.15 + f.bobPh) * f.bobAmp
        const cpx = lerp(x0, mouthX, 0.55)
        const cpy = min(y0, mouthY) - 48
        const eu = easeInOutCubic(u),
          mu = 1 - eu
        const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
        const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 16)
        const a = ease(INHALE_START, INHALE_START + 0.26, tSeal) * (1 - ease(0.72, 1, u))
        const sc = lerp(1, 0.42, eu)
        sky.save()
        sky.translate(px, py)
        sky.scale(sc, sc)
        sky.globalAlpha = a
        sky.fillStyle = behindFront ? '#fafaf6' : f.isUser ? blueColor : inkColor
        sky.fillText(f.text, 0, 0)
        sky.restore()
      }
      sky.restore()

      // 3. Orbiting motes once capsule seals
      if (!behindFront && tSeal >= CLOSE_START + 0.3) {
        const idleA = ease(CLOSE_START + 0.3, SEAL_DUR, tSeal)
        drawOrbitMotes(idleA, live)
      }
    }

    function drawOrbitMotes(alpha: number, live: number) {
      for (let i = 0; i < 14; i++) {
        const ang = hash(i * 37 + 5) * tau + live * (0.32 + 0.18 * hash(i * 19))
        const r = (96 + hash(i * 53 + 9) * 42) * capScale
        const px = capX + cos(ang) * r,
          py = capY + sin(ang) * r * 0.95 + sin(live * 1.5 + i) * 4
        const a = alpha * (0.26 + 0.34 * sin(live * 2.4 + i * 1.7))
        mark(i % 3 === 0 ? idxOf('+') : idxOf('.'), i % 2 ? 2 : 0, px, py, 6.5 * capScale, 8 * capScale, a)
      }
    }

    function drawCapsuleAssembly(tSeal: number, live: number) {
      const isSealed = phase === 'sealed'
      const appearU = isSealed ? 1 : ease(0.26, CAP_APPEAR_END - 0.12, tSeal)
      if (appearU <= 0.01) return
      const isStatic = scene.reducedMotion
      const thumpPhase = (live * 0.55) % 1
      const thump =
        isSealed && !isStatic && thumpPhase < 0.16 ? sin((thumpPhase / 0.16) * PI) * 2.4 * capScale : 0
      const lockFlash =
        !isSealed && !isStatic
          ? max(0, 1 - abs(tSeal - CLOSE_END) / 0.28) * (tSeal >= CLOSE_END - 0.08 ? 1 : 0)
          : 0
      const fillLevel = isSealed ? 1 : ease(INHALE_START + 0.12, CLOSE_START + 0.12, tSeal)
      const procEnergy = isSealed ? 1 : ease(CLOSE_END - 0.32, SEAL_DUR - 0.25, tSeal)

      const pose = getCapPose(tSeal, live)
      const wobbleY = (pose.sep > 0 ? 0 : sin(live * 1.8) * 2.8 * capScale) + thump * 0.4
      const cxB = capX + thump * sin(live * 14) * 0.8
      const cyB = capY + wobbleY
      const drawSz = round(282 * capScale * lerp(0.7, 1.0, easeOutCubic(appearU)))
      const halfSz = drawSz * 0.5

      // Ambient halo removed for crisp 1-bit print aesthetic

      const viewSpan = renderCapsuleBuffers(pose, fillLevel, procEnergy, true, appearU, lockFlash)
      const mP = projectPoint(0, pose.sep * 0.52 + 0.12, 0, pose.M_bot)
      const mouthX = cxB + (mP[0] / viewSpan) * halfSz
      const mouthY = cyB + (mP[1] / viewSpan) * halfSz

      // LAYER 1: Concave inner cavity
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capBackCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // LAYER 2: Occluded interior (rising white ASCII + stirring white bird!)
      if (fillLevel > 0.02 || procEnergy > 0.05) {
        const isClosed = isSealed || tSeal >= CLOSE_END - 0.14
        sky.save()
        traceCapsuleInterior(sky, cxB, cyB, drawSz, viewSpan, pose, !isClosed)
        sky.clip()

        const denseCount = round(lerp(12, 42, fillLevel) * (isClosed ? 1.0 : 0.8))
        const fillTop = lerp(cyB + 92 * capScale, cyB - 86 * capScale, fillLevel)
        const tickB = isStatic ? 0 : floor(live * (6.5 + procEnergy * 5.0))
        for (let i = 0; i < denseCount; i++) {
          const gx = cxB + (hash(i * 37 + tickB * 3) - 0.5) * 96 * capScale
          const gy = lerp(fillTop, cyB + 92 * capScale, hash(i * 53 + tickB * 5))
          const p = hash(i * 71 + tickB * 11)
          const gIdx = scrambleGlyphs[floor(p * scrambleGlyphs.length)] || 6
          const band = p > 0.62 ? 2 : p > 0.28 ? 1 : 0
          const a = clamp((0.24 + 0.38 * p) * fillLevel * (1 - pose.sep * 0.85)) * appearU
          markWhite(gIdx, band, gx, gy, (8.0 + p * 3.5) * capScale, (9.8 + p * 4.0) * capScale, a)
        }

        // Living white winged creature flapping inside the sealed capsule (enlarged 1.5x!)
        if (procEnergy > 0.08 && pose.sep < 0.35) {
          const bStir = procEnergy * (1 - pose.sep * 2.5) * appearU
          const bx = cxB + (isStatic ? 0 : sin(live * 1.65) * 8 * capScale)
          const by = cyB + (isStatic ? -2 * capScale : cos(live * 1.25) * 7 * capScale - 2 * capScale)
          const bRot = -0.46 + (isStatic ? 0 : sin(live * 2.1) * 0.22)
          const bScale = 0.66 * capScale * (1 + (isStatic ? 0 : 0.06 * sin(live * 3.2)))
          bird(bx, by, bScale, bRot, isStatic ? 1.2 : live * 1.35, min(1, bStir), {
            lightAtlas: whiteAtlas ?? atlas,
          })
        }
        sky.restore()
      }

      // Fragments diving inside lower cup
      if (!isSealed) drawInhaleLayer(tSeal, live, mouthX, mouthY, true)

      // LAYER 3: Translucent front glass shell & crisp white cut rim
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capFrontCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // Outer ASCII shimmer across closed glass
      if (procEnergy > 0.15 && pose.sep < 0.22 && appearU > 0.1) {
        const tickO = isStatic ? 0 : floor(live * 7.5)
        const shN = round(34 * procEnergy)
        const { M_mid } = pose
        for (let i = 0; i < shN; i++) {
          const th = (hash(i * 41 + (isStatic ? 0 : floor(live * 1.5) * 7)) - 0.5) * 2.4
          const ly = (hash(i * 29 + 13) - 0.5) * (CAP_H * 2 + CAP_R * 1.1)
          const r = abs(ly) > CAP_H ? sqrt(max(0, CAP_R * CAP_R - (abs(ly) - CAP_H) ** 2)) : CAP_R
          const lx = r * 1.02 * sin(th),
            lz = r * 1.02 * cos(th)
          const p = projectPoint(lx, ly, lz, M_mid)
          if (p[2] < 0) continue
          const px = cxB + (p[0] / viewSpan) * halfSz,
            py = cyB + (p[1] / viewSpan) * halfSz
          const gIdx = scrambleGlyphs[floor(hash(i * 67 + tickO * 17) * scrambleGlyphs.length)] || 4
          const pulse = isStatic ? 0.72 : 0.35 + 0.65 * sin(live * 4.5 + i * 1.9)
          markWhite(
            gIdx,
            pulse > 0.6 ? 2 : 1,
            px,
            py,
            6.8 * capScale,
            8.4 * capScale,
            pulse * procEnergy * 0.68 * appearU,
          )
        }
      }

      // Lock-in seam pulse ring when halves latch shut
      if (lockFlash > 0.01) {
        const ringR = (72 + (1 - lockFlash) * 48) * capScale
        for (let i = 0; i < 32; i++) {
          const th = (i / 32) * tau + lockFlash * 0.35
          mark(
            idxOf(i % 3 === 0 ? '+' : '.'),
            2,
            cxB + cos(th) * ringR,
            cyB + sin(th) * ringR,
            7.5 * capScale,
            9.5 * capScale,
            lockFlash * 0.72,
          )
        }
      }

      if (!isSealed) drawInhaleLayer(tSeal, live, mouthX, mouthY, false)
      else drawOrbitMotes(1, isStatic ? 0.4 : live)
      sky.globalAlpha = 1
    }

    // ---------- Responsive Layout (320×568 .. 1440×900) ----------
    function layout() {
      const w = scene.width,
        h = scene.height
      ratio = min(w / 390, h / (w / h > 2 / 3 ? 844 : 670))
      height = min(925, h / ratio)
      c = clamp((844 - height) / 174)
      isCompact = height < 760

      $('main').style.cssText =
        'width:' +
        390 * ratio +
        'px;height:' +
        height * ratio +
        'px;margin-top:' +
        max(0, (h - height * ratio) / 2) +
        'px'
      sheet.style.cssText = 'height:' + height + 'px;transform:scale(' + ratio + ')'
      sheet.classList.toggle('is-compact', isCompact)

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

      // --- Act 1 (paper-white write mode) ---
      const writeBlockH = isCompact ? 46 : 52
      writeActionsY = min(height - writeBlockH - 22, round(height - 96 + 14 * c))
      const compEstH = isCompact ? 82 : 96
      composerY = writeActionsY - compEstH - (isCompact ? 26 : 36)
      const skyTop = subY + 14
      const skyBot = composerY - 20
      skyMidY = round((skyTop + skyBot) / 2)
      birdScale = clamp((skyBot - skyTop) / 290, 0.54, 0.78)

      composer.style.top = composerY + 'px'
      writeActions.style.top = writeActionsY + 'px'
      syncKeyboardLift()

      // --- Act 2 (electric-blue sealed 3D capsule mode) ---
      const sealedBlockH = isCompact ? 76 : 86
      sealedActionsY = min(height - sealedBlockH - 12, round(height - 104 + 14 * c))
      const noteSize = round((17.5 - 1.5 * c) * 10) / 10
      const noteStep = noteSize * 1.74
      const noteH = noteStep * 2
      // Reserve room beneath closing lines for the optional peek toggle + expanded strip with >=14px clearance
      const reservePeek = isCompact ? 112 : 128
      const hasNote = sealedNote.length > 0
      const bottomBlockH = noteH + (hasNote ? reservePeek : 12)
      closingY = sealedActionsY - bottomBlockH - (isCompact ? 18 : 24)
      summaryY = closingY + noteH + (isCompact ? 8 : 12)

      const capAvailTop = subY + 18
      const capAvailBot = closingY - (isCompact ? 14 : 22)
      capX = 195
      capY = round((capAvailTop + capAvailBot) / 2)
      capScale = clamp((capAvailBot - capAvailTop) / 246, 0.66, 1.02)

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
      noteSummary.style.top = round(summaryY) + 'px'
      sealedActions.style.top = sealedActionsY + 'px'
      toastEl.style.top = sealedActionsY - 26 + 'px'

      maxWaveR = hypot(max(capX, 390 - capX), max(capY, height - capY)) * 1.08

      // Typography glyph objects
      writeHeadObj = label([story.writeTitle], headY, headSize, headStep, true, '', 28, 0.025)
      sealedHeadObj = label([story.sealedTitle], headY, headSize, headStep, true, '', 28, 0.025)
      const closeLines = sealedNote.length > 0 ? story.closingWithNote : story.closingPlain
      const closeFit = fitLines(closeLines, noteSize, 13.5, false, 334, 2, 0.045, '', true)
      closingObj = label(closeFit.lines, closingY, closeFit.size, closeFit.size * 1.76, false, '', 28, 0.045)
    }

    function syncKeyboardLift() {
      if (phase !== 'write') {
        composer.classList.remove('is-kb-open')
        return
      }
      const focused = document.activeElement === noteInput
      const vv = window.visualViewport
      const layoutH = window.innerHeight || document.documentElement.clientHeight || 0
      const kbOpen = focused && !!vv && layoutH - vv.height > 100
      composer.classList.toggle('is-kb-open', kbOpen)
      if (!kbOpen || !vv) {
        composer.style.top = composerY + 'px'
        writeActions.style.top = writeActionsY + 'px'
        return
      }
      const sr = sheet.getBoundingClientRect()
      const s = ratio || 1
      const visibleBottomLogical = (vv.offsetTop + vv.height - sr.top) / s - 12
      const btnH = writeActions.offsetHeight || (isCompact ? 46 : 52)
      const compH = composer.offsetHeight || (isCompact ? 86 : 102)
      const minComposerTop = subY + 22
      const targetActionsTop = min(
        writeActionsY,
        max(minComposerTop + compH + 12, round(visibleBottomLogical - btnH)),
      )
      const targetComposerTop = min(composerY, max(minComposerTop, targetActionsTop - compH - 12))
      composer.style.top = targetComposerTop + 'px'
      writeActions.style.top = targetActionsTop + 'px'
    }

    function updateInputUi() {
      const len = [...noteInput.value].length
      charCount.textContent = len + ' / 48'
      const has = sanitizeNote(noteInput.value).length > 0
      sampleBtn.textContent = len > 0 ? '清空' : '填入一句示例 ›'
      sealLabel.textContent = has ? `把这句话封进 ${yr}` : `封存进 ${yr}`
      noteInput.style.height = 'auto'
      noteInput.style.height = max(isCompact ? 28 : 30, noteInput.scrollHeight) + 'px'
      syncKeyboardLift()
    }

    function updatePeekUi() {
      const has = sealedNote.length > 0
      noteSummary.hidden = !(phase === 'sealed' && has)
      peekBtn.setAttribute('aria-expanded', String(peekOpen))
      peekBtn.textContent = peekOpen ? '收起字条 ‹' : `已封入 ${nextYr} 字条 · 查看 ›`
      notePeek.hidden = !peekOpen
      peekQuote.textContent = has ? '「' + sealedNote + '」' : ''
    }

    function syncDom() {
      const isSealedSurface = phase === 'sealed' || (phase === 'sealing' && sealT >= 0.24)
      scene.root.dataset.phase = isSealedSurface ? 'sealed' : 'write'

      composer.hidden = phase === 'sealed' || (phase === 'sealing' && sealT >= 0.38)
      composer.classList.toggle('is-fading', phase === 'sealing')
      writeActions.hidden = phase !== 'write'
      sealedActions.hidden = phase !== 'sealed'
      capsuleHit.hidden = phase !== 'sealed'
      updatePeekUi()
    }

    function showToast(msg: string) {
      toastEl.textContent = msg
      toastEl.classList.add('is-show')
      clearTimeout(toastTimer)
      toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2200)
      $('#live').textContent = msg
    }

    function drawSubline(text: string, isWhite: boolean, alpha = 1) {
      sky.save()
      sky.globalAlpha = alpha
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.font = '500 10.5px "Archivo Expanded",sans-serif'
      sky.fillStyle = isWhite ? '#7c9bff' : blueColor
      sky.fillText(story.range, 29, subY)
      const rw = sky.measureText(story.range).width
      sky.font = '400 12px "Glow Sans SC Extended",sans-serif'
      sky.fillStyle = isWhite ? 'rgba(250,250,246,.62)' : mutedColor
      sky.fillText(' · ' + text, 29 + rw + 4, subY)
      sky.restore()
    }

    function compose() {
      const isStatic = scene.reducedMotion
      sky.clearRect(0, 0, 390, height)

      // --- ACT 1 · Paper-White Writing Canvas ---
      if (phase === 'write') {
        drawBackground(height, { top: composerY - 18, height: 132 })
        print(sky, writeHeadObj, 1, inkColor, inkColor)
        drawSubline(story.metaRight, false, 1)
        // Subtle caret blink next to prompt
        promptDot.style.opacity = isStatic ? '.9' : sin(liveT * 4.2) > -0.15 ? '.9' : '.2'
        // Large articulated electric-blue ASCII swallow hovering calmly in open sky
        const hy = skyMidY + (isStatic ? 0 : sin(liveT * 1.85) * 5.5)
        const hx = 198 + (isStatic ? 0 : sin(liveT * 1.05) * 6.0)
        const rot = -0.16 + (isStatic ? 0 : sin(liveT * 1.6 - 0.4) * 0.06)
        const eu = isStatic ? 1 : ease(0, 0.72, liveT)
        const ex = lerp(-58, hx, eu)
        const ey = lerp(hy + 18, hy, eu) - sin(PI * eu) * 22
        const es = lerp(0.46, birdScale, eu)
        const er = lerp(0.1, rot, eu)
        bird(ex, ey, es, er, isStatic ? 1.45 : liveT * 0.92 + 1.2, 1)
        syncDom()
        return
      }

      // --- TRANSITION · Polarity wave flip → 3D capsule inhale → close & lock ---
      if (phase === 'sealing') {
        const wU = clamp(sealT / WAVE_END)
        const waveR = easeInOutCubic(wU) * maxWaveR
        drawBackground(height)

        // Polarity-flipped header & subline across wave edge!
        if (waveR < maxWaveR) {
          sky.save()
          sky.beginPath()
          sky.rect(0, 0, 390, height)
          if (waveR > 1) sky.arc(capX, capY, waveR, 0, tau, true)
          sky.clip('evenodd')
          print(sky, writeHeadObj, 1, inkColor, inkColor)
          drawSubline(story.metaRight, false, 1)
          sky.restore()
        }
        if (waveR > 1) {
          sky.save()
          sky.beginPath()
          sky.arc(capX, capY, waveR, 0, tau)
          sky.clip()
          print(sky, sealedHeadObj, 1, inkColor, inkColor)
          const spin = ['|', '/', '-', '\\'][floor(liveT * 8) % 4]
          let st = story.metaRight + '已封存'
          if (sealT < INHALE_START + 0.25) st = '空胶囊已展开'
          else if (sealT < CLOSE_START) st = '正在收进胶囊'
          else if (sealT < CLOSE_END) st = '缓缓合拢中'
          else if (sealT < SEAL_DUR) st = '凝聚显影中 ' + spin
          drawSubline(st, false, 1)
          sky.restore()
        }

        // Shockwave ASCII edge on expanding blue circle
        drawSealWaveRing(waveR, clamp(1 - sealT / 0.92))

        // Bird dives from hover perch straight into the open 3D cup mouth
        if (sealT < 2.02) {
          const bu = easeInOutCubic(clamp((sealT - 0.16) / 1.78))
          const x0 = 198,
            y0 = skyMidY
          const cpx = lerp(x0, capX, 0.5) - 48 * (1 - bu)
          const cpy = min(y0, capY) - 56
          const m = 1 - bu
          const bx = m * m * x0 + 2 * m * bu * cpx + bu * bu * capX
          const by = m * m * y0 + 2 * m * bu * cpy + bu * bu * (capY + 18 * capScale)
          const bsc = lerp(birdScale, 0.18 * capScale, pow(bu, 0.85))
          const bAng = lerp(-0.16, 1.05, bu)
          const bAlpha = 1 - ease(0.82, 1, bu)
          const useWhite = false
          bird(bx, by, bsc, bAng, liveT * 1.25 + 1.2, bAlpha, {
            lightAtlas: useWhite ? (whiteAtlas ?? atlas) : undefined,
          })
        }

        drawCapsuleAssembly(sealT, liveT)

        printScrambleReveal(sky, closingObj, sealT, liveT, {
          bedStart: CLOSE_END - 0.02,
          bedEnd: CLOSE_END + 0.22,
          start: CLOSE_END + 0.14,
          span: 0.44,
          charDur: 0.32,
          white: false,
          baseColor: inkColor,
          litColor: blueColor,
        })
        syncDom()
        return
      }

      // --- ACT 2 · Unified Paper-White Sealed 3D Capsule ---
      drawBackground(height)
      print(sky, sealedHeadObj, 1, inkColor, inkColor)
      drawSubline(story.metaRight + '已封存', false, 1)
      drawCapsuleAssembly(SEAL_DUR, isStatic ? 1.2 : liveT)
      print(sky, closingObj, 1, inkColor, blueColor)
      syncDom()
    }

    function tick(now: number) {
      raf = 0
      if (!ready) return
      const dt = lastNow ? clamp((now - lastNow) / 1000, 0, 0.05) : 0.016
      lastNow = now
      liveT += dt
      if (nudgeT > 0) nudgeT = max(0, nudgeT - dt * 2.4)
      if (phase === 'sealing') {
        sealT += dt
        if (sealT >= SEAL_DUR) {
          phase = 'sealed'
          layout()
          syncDom()
          $('#live').textContent =
            sealedNote.length > 0 ? `${yr} 与你留给明年的字条已一并封存` : `${yr} 已封存`
        }
      }
      compose()
      if (!scene.reducedMotion) raf = requestAnimationFrame(tick)
    }
    function ensureLoop() {
      if (scene.reducedMotion) {
        compose()
        return
      }
      if (!raf) {
        lastNow = 0
        raf = requestAnimationFrame(tick)
      }
    }

    function startSeal(rawOverride?: string) {
      if (phase === 'sealing' || phase === 'sealed') return
      const raw = typeof rawOverride === 'string' ? rawOverride : noteInput.value
      sealedNote = sanitizeNote(raw)
      peekOpen = false
      noteInput.blur()
      inhaleTokens = tokenizeNote(sealedNote)
      layout()

      if (scene.reducedMotion) {
        cancelAnimationFrame(raf)
        raf = 0
        phase = 'sealed'
        sealT = SEAL_DUR
        syncDom()
        compose()
        $('#live').textContent = sealedNote.length > 0 ? `${yr} 与你留给明年的字条已一并封存` : `${yr} 已封存`
        return
      }
      phase = 'sealing'
      sealT = 0
      syncDom()
      ensureLoop()
    }

    function unseal() {
      cancelAnimationFrame(raf)
      raf = 0
      phase = 'write'
      sealT = 0
      peekOpen = false
      includeNoteCb.checked = false
      layout()
      updateInputUi()
      syncDom()
      compose()
      ensureLoop()
      showToast('已展开，可以重新改写')
    }

    function replayAll() {
      cancelAnimationFrame(raf)
      raf = 0
      phase = 'write'
      sealT = 0
      peekOpen = false
      sealedNote = ''
      includeNoteCb.checked = false
      layout()
      updateInputUi()
      syncDom()
      compose()
      ensureLoop()
    }

    // High-res 1080×1440 matte dark-capsule 3D keepsake card (mirrors 01-开场胶囊 Scheme A)
    function buildExportCanvas() {
      const W = 1080,
        H = 1440
      const cv = document.createElement('canvas')
      cv.width = W
      cv.height = H
      const ctx = cv.getContext('2d')!

      // Unified paper-white background + subtle ink micro-dots (Scheme A)
      ctx.fillStyle = paperColor
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = 'rgba(65,72,84,.06)'
      ctx.beginPath()
      for (let y = 22; y < H; y += 30) {
        for (let x = 22; x < W; x += 30) {
          ctx.moveTo(x + 1.9, y)
          ctx.arc(x, y, 1.9, 0, tau)
        }
      }
      ctx.fill()

      // Subtle hairline frame
      ctx.strokeStyle = 'rgba(24,26,32,.16)'
      ctx.lineWidth = 2
      ctx.strokeRect(48, 48, W - 96, H - 96)

      // Top bar
      ctx.textBaseline = 'middle'
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.textAlign = 'left'
      ctx.fillText(`AGENT CAPSULE · ${yr}`, 92, 108)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#181a20'
      ctx.fillText('SEALED', W - 92, 108)
      ctx.fillStyle = blueColor
      ctx.fillRect(W - 212, 102, 12, 12)

      // Render authentic 3D Bayer-dithered blue glass capsule on paper white
      const exPose = {
        sep: 0,
        rx: 0.46,
        ry: -0.22,
        rz: 0.56,
        M_top: makeRotMatrix(0.46, -0.22, 0.56),
        M_bot: makeRotMatrix(0.46, -0.22, 0.56),
        M_mid: makeRotMatrix(0.46, -0.22, 0.56),
        topShiftX: 0,
        botShiftX: 0,
      }
      const exViewSpan = renderCapsuleBuffers(exPose, 1, 1, true, 1, 0)
      const cx = W / 2,
        cy = 490,
        drawSz = 640,
        halfSz = drawSz / 2
      ctx.save()
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(capBackCv, cx - halfSz, cy - halfSz, drawSz, drawSz)
      ctx.restore()

      // Clipped interior softer white ASCII + enlarged white bird
      ctx.save()
      traceCapsuleInterior(ctx, cx, cy, drawSz, exViewSpan, exPose, false)
      ctx.clip()
      for (let i = 0; i < 50; i++) {
        const gx = cx + (hash(i * 37 + 11) - 0.5) * 220
        const gy = lerp(cy - 188, cy + 188, hash(i * 53 + 19))
        const p = hash(i * 71 + 23)
        const gIdx = scrambleGlyphs[floor(p * scrambleGlyphs.length)] || 6
        markOn(
          ctx,
          whiteAtlas || atlas,
          gIdx,
          p > 0.62 ? 2 : 1,
          gx,
          gy,
          20 + p * 8,
          24 + p * 9,
          0.26 + 0.34 * p,
        )
      }
      // Render enlarged interior bird on a 390-wide scratch canvas so bird()'s 390px cull bounds never drop pixels at cx=540
      const bCv = document.createElement('canvas')
      bCv.width = 390
      bCv.height = 390
      const bCtx = bCv.getContext('2d')!
      bird(195, 190, 0.66, -0.46, 1.2, 1.0, { lightAtlas: whiteAtlas ?? atlas, target: bCtx })
      const bScale = drawSz / 282
      ctx.drawImage(bCv, cx - 195 * bScale, cy - 195 * bScale, 390 * bScale, 390 * bScale)
      ctx.restore()

      ctx.save()
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(capFrontCv, cx - halfSz, cy - halfSz, drawSz, drawSz)
      ctx.restore()

      // Subtle blue orbiting motes
      for (let i = 0; i < 18; i++) {
        const ang = hash(i * 37 + 5) * tau + 0.5
        const r = 245 + hash(i * 53 + 9) * 95
        const px = cx + cos(ang) * r,
          py = cy + sin(ang) * r * 0.92
        markOn(
          ctx,
          atlas,
          i % 3 === 0 ? idxOf('+') : idxOf('.'),
          i % 2 ? 2 : 0,
          px,
          py,
          16,
          20,
          0.46 + 0.36 * hash(i * 19),
        )
      }
      ctx.globalAlpha = 1

      // SEALED badge + range/days
      const bw = 260,
        bh = 48,
        bx = (W - bw) / 2,
        by = 818
      ctx.fillStyle = 'rgba(36,79,255,.08)'
      ctx.fillRect(bx, by, bw, bh)
      ctx.strokeStyle = '#244fff'
      ctx.lineWidth = 2
      ctx.strokeRect(bx, by, bw, bh)
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#244fff'
      ctx.textAlign = 'center'
      ctx.fillText(`SEALED · ${yr}`, W / 2, by + bh / 2 + 1)

      ctx.font = '500 20px "Archivo Expanded",sans-serif'
      ctx.fillStyle = '#244fff'
      ctx.fillText(
        story.activeDays > 0 ? story.range + '  ·  ' + story.activeDays + ' DAYS' : story.range,
        W / 2,
        908,
      )

      // Archetype title + public quote (auto-shrink and wrap cleanly inside 900px safe width)
      const cardSafeW = 900
      let archSz = 48
      ctx.fillStyle = '#181a20'
      ctx.textAlign = 'center'
      ctx.font = `600 ${archSz}px "Glow Sans SC Extended",sans-serif`
      while (archSz > 36 && ctx.measureText(story.archetype).width > cardSafeW) {
        archSz -= 2
        ctx.font = `600 ${archSz}px "Glow Sans SC Extended",sans-serif`
      }
      const archLines = wrapCanvasLine(ctx, story.archetype, cardSafeW, 0)
      const archLH = round(archSz * 1.32)
      let cyCard = archLines.length > 1 ? 986 : 1018
      for (const ln of archLines) {
        ctx.fillText(ln, W / 2, cyCard)
        cyCard += archLH
      }

      let pqSz = 28
      ctx.fillStyle = '#5a606d'
      ctx.font = `400 ${pqSz}px "Glow Sans SC Extended",sans-serif`
      let pqLines = wrapCanvasLine(ctx, story.posterQuote, 880, 0)
      while (pqLines.length > 2 && pqSz > 22) {
        pqSz -= 2
        ctx.font = `400 ${pqSz}px "Glow Sans SC Extended",sans-serif`
        pqLines = wrapCanvasLine(ctx, story.posterQuote, 880, 0)
      }
      cyCard = max(cyCard + 12, archLines.length > 1 ? 1090 : 1098)
      const pqLH = round(pqSz * 1.48)
      for (const ln of pqLines) {
        ctx.fillText(ln, W / 2, cyCard)
        cyCard += pqLH
      }

      // Opt-in note strip (default OFF for privacy-safe sharing)
      if (includeNoteCb.checked && sealedNote.length > 0) {
        const nw = 820,
          nx = (W - nw) / 2
        ctx.font = '400 21px "Glow Sans SC Extended",sans-serif'
        const noteLines = wrapCanvasLine(ctx, `给 ${nextYr}：「${sealedNote}」`, nw - 56, 0).slice(0, 2)
        const nh = noteLines.length > 1 ? 104 : 84
        const ny = max(1168, cyCard + 12)
        ctx.fillStyle = 'rgba(36,79,255,.06)'
        ctx.fillRect(nx, ny, nw, nh)
        ctx.strokeStyle = 'rgba(36,79,255,.28)'
        ctx.lineWidth = 2
        ctx.strokeRect(nx, ny, nw, nh)
        ctx.fillStyle = '#244fff'
        ctx.fillRect(nx, ny, 6, nh)
        ctx.fillStyle = '#181a20'
        ctx.textAlign = 'left'
        const lh = 32
        const startY = ny + (nh - (noteLines.length - 1) * lh) / 2 + 2
        noteLines.forEach((ln, idx) => {
          ctx.fillText(ln, nx + 28, startY + idx * lh)
        })
      }

      // Footer
      ctx.font = '400 20px "Glow Sans SC Extended",sans-serif'
      ctx.fillStyle = '#5a606d'
      ctx.textAlign = 'left'
      ctx.fillText('FOR ' + story.name, 92, 1346)
      ctx.font = '500 19px "Archivo Expanded",sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText('PAGE 10 / 10', W - 92, 1346)
      return cv
    }

    function exportSealPng() {
      const c = buildExportCanvas()
      scene.savePng(c.toDataURL('image/png'), `agent-capsule-${yr}-sealed-${story.id}.png`)
      $('#live').textContent = '已保存封存卡'
    }

    scene.on(noteInput, 'compositionstart', () => {
      isComposing = true
    })
    scene.on(noteInput, 'compositionend', () => {
      isComposing = false
      updateInputUi()
    })
    scene.on(noteInput, 'input', updateInputUi)
    scene.on(noteInput, 'focus', () => {
      setTimeout(() => {
        try { window.scrollTo(0, 0) } catch { /* ignore */ }
        syncKeyboardLift()
      }, 60)
    })
    scene.on(noteInput, 'blur', () => {
      setTimeout(() => {
        try { window.scrollTo(0, 0) } catch { /* ignore */ }
        syncKeyboardLift()
      }, 60)
    })
    if (window.visualViewport) {
      scene.on(window.visualViewport, 'resize', syncKeyboardLift)
      scene.on(window.visualViewport, 'scroll', syncKeyboardLift)
    }
    scene.on(noteInput, 'keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !isComposing) {
        e.preventDefault()
        startSeal()
      }
    })
    scene.on(sampleBtn, 'click', () => {
      noteInput.value = [...noteInput.value].length > 0 ? '' : story.sampleNote
      updateInputUi()
      noteInput.focus()
    })
    scene.on(sealBtn, 'click', () => startSeal())
    scene.on(capsuleHit, 'click', () => {
      if (phase === 'sealed') {
        nudgeT = 1
        ensureLoop()
      }
    })
    scene.on(peekBtn, 'click', () => {
      peekOpen = !peekOpen
      updatePeekUi()
    })
    scene.on(exportBtn, 'click', exportSealPng)
    scene.on(unsealBtn, 'click', unseal)
    scene.on(replayBtn, 'click', replayAll)

    scene.on(window, 'keydown', (e) => {
      if (e.target === noteInput) return
      if (e.key === 'r' || e.key === 'R') replayAll()
      else if (e.key === 'Escape' && peekOpen) {
        peekOpen = false
        updatePeekUi()
      }
    })
    scene.on(window, 'hashchange', () => {
      noteInput.value = ''
      sealedNote = ''
      peekOpen = false
      promptText.textContent = story.promptLabel
      noteInput.placeholder = story.placeholder
      layout()
      updateInputUi()
      syncDom()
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
      replayBtn.hidden = scene.reducedMotion
      if (phase === 'sealing') {
        phase = 'sealed'
        sealT = SEAL_DUR
        layout()
        syncDom()
      }
      compose()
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
      promptText.textContent = story.promptLabel
      noteInput.placeholder = story.placeholder
      readingEl.textContent = story.writeTitle + '。' + story.promptLabel + '。'
      updateInputUi()
      layout()
      ready = true
      replayBtn.hidden = scene.reducedMotion
      syncDom()
      compose()
      ensureLoop()
    })

    return {
      onMotionChange,
      redraw: () => {
        if (typeof compose === 'function') compose()
      },
      autoplayStep: () => {
        if (phase === 'write' && typeof startSeal === 'function') startSeal(story.sampleNote)
      },
      getState: () => ({ ready, phase, sealT, capX, capY, skyMidY }),
    }
  },
}
