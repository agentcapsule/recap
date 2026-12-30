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
  OPENING_CAPSULE_GEOM,
  createCapsuleRenderer,
  createPaperBackground,
  makeRotMatrix,
  projectPoint,
  traceCapsuleInterior,
} from '../shared/capsule'
import html from './template.html?raw'
import css from './style.css?raw'
import { mountHome } from './home'

type OpeningPhase = 'cover' | 'gathering' | 'sealed' | 'opening' | 'opened' | 'exiting'

interface FragItem {
  sx: number
  sy: number
  ox: number
  oy: number
  bobPh: number
  bobAmp: number
  enterDelay: number
  delay: number
  dur: number
  id: number
}

interface WispItem {
  sx: number
  sy: number
  ox: number
  oy: number
  rot: number
  bobPh: number
  bobAmp: number
  enterDelay: number
  delay: number
  dur: number
  gIdx: number
  isChip: boolean
  w: number
  id: number
  sz: number
}

export const openingScene: SceneDefinition<'01'> = {
  id: '01',
  initialPhase: 'cover',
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
    const openBtn = $('#open-btn')
    const openBtnLabel = $('#open-btn-label')
    const openHint = $('#open-hint')
    const skipBtn = $('#skip-btn')
    const openedActions = $('#opened-actions')
    const enterBtn = $('#enter-btn')
    const resealBtn = $('#reseal-btn')
    const readingEl = $('#reading')
    const home = !scene.staticCapture && !!scene.root.closest('[data-scene="home"]')
    if (home) mountHome(scene)
    $('main').setAttribute('aria-label', home ? '年度胶囊首页' : `01 · ${story.year} 年度胶囊`)
    $('#enter-label').textContent = `进入 ${story.year} · ${story.activeDays} 天`

    const paperColor = '#fafaf6',
      inkColor = '#181a20',
      mutedColor = '#414854',
      blueColor = '#244fff'
    const params = new URLSearchParams(location.search)
    const forceStatic = scene.staticCapture || params.get('static') === '1'
    const forceOpened = scene.staticCapture || params.get('state') === 'opened' || params.get('open') === '1'
    const handoffStay = params.get('handoff') === 'stay'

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

    const bird = createFlight(scene, sky, () => height, true)
    const GEOM = OPENING_CAPSULE_GEOM
    const { capBackCv, capFrontCv, renderCapsuleBuffers } = createCapsuleRenderer(GEOM)
    const drawBackground = createPaperBackground(bg, paperColor, mutedColor)

    const COVER_SEP = 0.92
    const INHALE_END = 1.15
    const CLOSE_END = 1.75
    const SEAL_SETTLE_T = 2.15
    const CHARGE_END = 2.35
    const OPEN_DUR = 2.65
    const EXIT_DUR = 0.85

    let phase: OpeningPhase = forceOpened ? 'opened' : 'cover'
    let ready = false,
      raf = 0,
      lastNow = 0
    let coverT = 0,
      sealedT = 0,
      gatherT = 0,
      openT = 0,
      exitT = 0,
      liveT = 0
    let dragStartY: number | null = null,
      dragLift = 0,
      dragOpened = false
    let maxWaveR = 980

    function getCapPose(tGather: number, live: number, _openSep: number, openTVal: number, lift: number) {
      const isStatic = scene.reducedMotion || forceStatic
      let sep = 0,
        rx = 0.32,
        ry = -0.18 + sin(live * 0.62) * 0.16,
        rz = 0.54
      let topRx = 0,
        topRy = 0,
        topRz = 0,
        botRx = 0,
        botRy = 0,
        botRz = 0
      let topShiftX = 0,
        botShiftX = 0

      if (phase === 'cover') {
        const capIn = isStatic ? 1 : easeOutCubic(clamp((coverT - 0.72) / 0.76))
        sep = lerp(1.38, COVER_SEP, capIn) + (lift > 0 ? clamp(lift / 175, 0, 0.28) : 0)
        rx = 0.34 + sin(live * 0.85) * 0.022
        ry = -0.18 + sin(live * 0.6) * 0.14
        rz = 0.52 + sin(live * 0.65) * 0.02
      } else if (phase === 'sealed') {
        sep = lift > 0 ? clamp(lift / 175, 0, 0.28) : 0
        rx = 0.32 + sin(live * 0.8) * 0.02
        ry = -0.18 + sin(live * 0.65) * 0.14
        rz = 0.54 + sin(live * 0.7) * 0.02
      } else if (phase === 'gathering') {
        const closeU = ease(INHALE_END, CLOSE_END, tGather)
        sep = lerp(COVER_SEP, 0.0, closeU)
        rx = lerp(0.34, 0.32, closeU) + sin(live * 0.9) * 0.02 * (1 - closeU)
        ry = -0.18 + sin(live * 0.65) * 0.16 * (1 - closeU * 0.5)
        rz = lerp(0.52, 0.54, closeU) + sin(live * 0.7) * 0.02
      } else if (phase === 'opening') {
        const bU = clamp((openTVal - 0.16) / 0.8)
        sep = easeOutCubic(bU) * 1.75
        const tumble = easeInOutCubic(bU)
        rx = 0.32
        ry = -0.18
        rz = 0.54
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

    const CHAOS_COUNT = 24
    let wisps: WispItem[] = []
    let fragItems: FragItem[] = []
    const isTimeToken = (s: string) => /^\d{2}[.:]\d{2}$/.test(String(s || ''))

    const fragments = home
      ? ['01.01', '夏天', '灵感', '后来呢', '08.27', '再试试', '03:41', '冬天', '谢谢', '12.31']
      : story.fragments

    function layoutFragments(cx: number, cy: number, sc: number, availTop: number, availBottom: number) {
      const spanH = max(120, availBottom - availTop)
      const minY = availTop + 22,
        maxY = availBottom - 22
      const slots: Array<[number, number, number, number]> = [
        [-42, -4, -14, -8],
        [42, 6, 14, 8],
        [-2, -40, 4, -14],
        [2, 38, -4, 14],
        [-102, -32, -22, -10],
        [100, 28, 22, 10],
        [-88, 34, -20, 12],
        [92, -38, 20, -12],
        [-124, -74, -26, -16],
        [122, 72, 26, 16],
      ]
      const spread = clamp(sc, 0.84, 1.02)
      const count = min(slots.length, fragments.length || 10)
      fragItems = Array.from({ length: count }, (_, i) => {
        const [dx, dy, ox, oy] = slots[i]
        return {
          sx: clamp(cx + dx * spread, 46, 344),
          sy: clamp(cy + dy * spread * (spanH > 260 ? 1 : 0.84), minY, maxY),
          ox,
          oy,
          bobPh: i * 1.37,
          bobAmp: 2.2 + (i % 3) * 0.75,
          enterDelay: 0.04 + (i / max(1, count)) * 0.48,
          delay: (i / max(1, count)) * 0.34,
          dur: 0.62,
          id: i,
        }
      })

      const rx = min(134, 110 * sc + 20)
      const ry = min(spanH * 0.42, 130 * sc)
      const wMinY = availTop + 12,
        wMaxY = availBottom - 12
      wisps = Array.from({ length: CHAOS_COUNT }, (_, i) => {
        const th = hash(i * 53 + 7) * tau
        const ringR = 0.24 + hash(i * 61 + 13) * 0.68
        const wx = clamp(cx + cos(th) * rx * ringR, 28, 362)
        const wy = clamp(cy + sin(th) * ry * ringR, wMinY, wMaxY)
        const gIdx = wispGlyphs[floor(hash(i * 101 + 5) * wispGlyphs.length)] || 0
        const isChip = i % 6 === 0
        return {
          sx: wx,
          sy: wy,
          ox: cos(th) * 16,
          oy: sin(th) * 12,
          rot: (hash(i * 53) - 0.5) * 1.2,
          bobPh: hash(i * 59) * tau,
          bobAmp: 2.6 + hash(i * 67) * 5,
          enterDelay: 0.02 + (i / CHAOS_COUNT) * 0.56 + hash(i * 71) * 0.06,
          delay: (i / CHAOS_COUNT) * 0.38 + hash(i * 71) * 0.14,
          dur: 0.54 + hash(i * 79) * 0.22,
          gIdx,
          isChip,
          w: 15 + floor(hash(i * 83) * 18),
          id: i,
          sz: 0.72 + hash(i * 113 + 7) * 0.42,
        }
      })
    }

    const burstPts = Array.from({ length: 48 }, (_, i) => {
      const ang = hash(i * 61 + 17) * tau
      const spd = 75 + hash(i * 47 + 29) * 165
      const gIdx = wispGlyphs[floor(hash(i * 73 + 11) * wispGlyphs.length)] || 0
      return { ang, spd, gIdx, id: i, sz: 0.82 + hash(i * 97 + 3) * 0.68 }
    })

    function drawFragmentsLayer(
      tGather: number,
      live: number,
      mouthX: number,
      mouthY: number,
      behindFront: boolean,
    ) {
      const inCover = phase === 'cover'
      const inSealed = phase === 'sealed'
      const isStatic = scene.reducedMotion || forceStatic
      const isInhaling = phase === 'gathering'

      if (!inSealed) {
        for (let i = 0; i < wisps.length; i++) {
          const w = wisps[i]
          const enterU = inCover && !isStatic ? ease(w.enterDelay, w.enterDelay + 0.42, coverT) : 1
          if (enterU <= 0.01) continue
          const u = isInhaling ? clamp((tGather - w.delay) / w.dur) : 0
          if (u >= 1) continue
          const isInside = u > 0.62
          if (isInside !== behindFront) continue
          const bobX = isStatic ? 0 : sin(live * 0.85 + w.bobPh) * w.bobAmp * 0.45
          const bobY = isStatic ? 0 : cos(live * 1.05 + w.bobPh) * w.bobAmp * 0.55
          const drift = 1 - easeOutCubic(enterU)
          const x0 = w.sx + bobX + w.ox * drift
          const y0 = w.sy + bobY + w.oy * drift
          const cpx = lerp(x0, mouthX, 0.58)
          const cpy = min(y0, mouthY) - 38 - hash(w.id * 29) * 30
          const eu = easeInOutCubic(u)
          const mu = 1 - eu
          const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
          const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 14)
          const baseA = (!isInhaling ? 0.38 : (1 - ease(0.78, 1, u)) * (w.isChip ? 0.68 : 0.8)) * enterU
          const sc = lerp(1, 0.46, eu) * lerp(0.84, 1, enterU)
          if (w.isChip) {
            sky.save()
            sky.translate(px, py)
            sky.rotate(w.rot * (1 - eu))
            sky.globalAlpha = baseA
            sky.strokeStyle = behindFront ? 'rgba(250,250,246,.78)' : 'rgba(36,79,255,.46)'
            sky.lineWidth = 1
            sky.fillStyle = behindFront ? 'rgba(250,250,246,.22)' : 'rgba(36,79,255,.07)'
            const rw = w.w * sc,
              rh = 6.5 * sc
            sky.beginPath()
            sky.roundRect(-rw / 2, -rh / 2, rw, rh, 3.25 * sc)
            sky.fill()
            sky.stroke()
            sky.restore()
          } else {
            if (behindFront)
              markWhite(w.gIdx, u > 0.45 ? 2 : 1, px, py, (6.5 + w.sz * 3.5) * sc, (8.2 + w.sz * 4) * sc, baseA)
            else mark(w.gIdx, u > 0.45 ? 2 : 0, px, py, (6.5 + w.sz * 3.5) * sc, (8.2 + w.sz * 4) * sc, baseA)
          }
        }

        for (let i = 0; i < fragItems.length; i++) {
          const f = fragItems[i]
          const labelText = String(fragments[i % fragments.length] ?? '')
          if (!labelText) continue
          const enterU = inCover && !isStatic ? ease(f.enterDelay, f.enterDelay + 0.46, coverT) : 1
          if (enterU <= 0.01) continue
          const u = isInhaling ? clamp((tGather - f.delay) / f.dur) : 0
          if (u >= 1) continue
          const isInside = u > 0.62
          if (isInside !== behindFront) continue
          const bobX = isStatic ? 0 : sin(live * 0.75 + f.bobPh) * 1.8
          const bobY = isStatic ? 0 : cos(live * 0.95 + f.bobPh) * f.bobAmp
          const drift = 1 - easeOutCubic(enterU)
          const x0 = f.sx + bobX + f.ox * drift
          const y0 = f.sy + bobY + f.oy * drift
          const cpx = lerp(x0, mouthX, 0.55)
          const cpy = min(y0, mouthY) - 44
          const eu = easeInOutCubic(u)
          const mu = 1 - eu
          const px = mu * mu * x0 + 2 * mu * eu * cpx + eu * eu * mouthX
          const py = mu * mu * y0 + 2 * mu * eu * cpy + eu * eu * (mouthY + eu * 16)
          const a = (!isInhaling ? 1 : 1 - ease(0.72, 1, u)) * enterU
          const sc = lerp(1, 0.42, eu) * lerp(0.82, 1, easeOutCubic(enterU))
          const isDate = isTimeToken(labelText)

          sky.save()
          sky.font = isDate
            ? '500 10.5px "Archivo Expanded",sans-serif'
            : '400 12px "Glow Sans SC Extended",sans-serif'
          const tw = sky.measureText(labelText).width
          const pillH = 23,
            dotR = 2,
            dotGap = 5,
            padX = 8
          const pillW = padX * 2 + dotR * 2 + dotGap + tw
          const drawX = !isInhaling ? clamp(px, 16 + pillW * 0.5, 374 - pillW * 0.5) : px
          sky.translate(drawX, py)
          sky.scale(sc, sc)
          sky.globalAlpha = a

          if (!behindFront) {
            sky.fillStyle = 'rgba(250,250,246,0.94)'
            sky.strokeStyle = isDate ? 'rgba(36,79,255,0.40)' : 'rgba(24,26,32,0.16)'
            sky.lineWidth = 1
            sky.beginPath()
            sky.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2)
            sky.fill()
            sky.stroke()

            sky.fillStyle = isDate ? blueColor : 'rgba(24,26,32,0.34)'
            sky.beginPath()
            sky.arc(-pillW / 2 + padX + dotR, 0, dotR, 0, tau)
            sky.fill()

            sky.fillStyle = u > 0.35 ? blueColor : isDate ? blueColor : inkColor
          } else {
            sky.fillStyle = '#fafaf6'
          }
          sky.textBaseline = 'middle'
          sky.textAlign = 'left'
          sky.fillText(labelText, -pillW / 2 + padX + dotR * 2 + dotGap, 0.5)
          sky.restore()
        }
      }

      if (!behindFront && (inSealed || (phase === 'gathering' && tGather >= CLOSE_END))) {
        const idleA = inSealed ? (isStatic ? 1 : ease(0, 0.35, sealedT)) : ease(CLOSE_END, SEAL_SETTLE_T, tGather)
        for (let i = 0; i < 14; i++) {
          const ang = hash(i * 37 + 5) * tau + live * (0.42 + 0.2 * hash(i * 19))
          const r = (94 + hash(i * 53 + 9) * 40) * capScale
          const px = capX + cos(ang) * r
          const py = capY + sin(ang) * r * 0.95 + sin(live * 1.5 + i) * 4
          const a = idleA * (0.26 + 0.36 * sin(live * 2.8 + i * 1.7))
          mark(i % 3 === 0 ? idxOf('+') : idxOf('.'), i % 2 ? 2 : 0, px, py, 6.5 * capScale, 8 * capScale, a)
        }
      }
    }

    function drawCapsuleAssembly(
      cx: number,
      cy: number,
      sc: number,
      tGather: number,
      live: number,
      openSep: number,
      openTVal: number,
      openAlpha: number,
      lift: number,
      lockFlash: number,
      usePaper: boolean,
    ) {
      if (openAlpha <= 0.005) {
        if (phase === 'cover') drawFragmentsLayer(tGather, live, cx, cy, false)
        return
      }
      const isReady = phase === 'sealed' || (phase === 'gathering' && tGather >= CLOSE_END)
      const thumpPhase = (live * 0.85) % 1
      const thump =
        isReady && !(scene.reducedMotion || forceStatic) && thumpPhase < 0.18
          ? sin((thumpPhase / 0.18) * PI) * 2.2 * sc
          : 0
      const wobbleY = (openSep > 0 ? 0 : sin(live * 1.8) * 2.6 * sc) + thump * 0.45
      const cyB = cy + wobbleY
      const cxB = cx + thump * sin(live * 14) * 0.8

      const capA = openAlpha
      const fillLevel =
        phase === 'cover' ? 0 : phase === 'gathering' ? ease(0.18, INHALE_END + 0.15, tGather) : 1
      const procEnergy =
        phase === 'cover' ? 0 : phase === 'gathering' ? ease(CLOSE_END - 0.25, SEAL_SETTLE_T, tGather) : 1
      const pose = getCapPose(tGather, live, openSep, openTVal, lift)
      const spanGuess = GEOM.viewSpanBase + min(pose.sep * GEOM.viewSpanSepMul, GEOM.viewSpanSepMax)
      const drawSz = round(316 * sc * clamp(spanGuess / 1.18, 1.0, 1.32))

      const viewSpan = renderCapsuleBuffers(pose, fillLevel, procEnergy, usePaper, capA, lockFlash)
      const halfSz = drawSz * 0.5
      const mP = projectPoint(0, pose.sep * 0.52 + 0.12, 0, pose.M_bot, GEOM.camDist)
      const mouthX = cxB + (mP[0] / viewSpan) * halfSz
      const mouthY = cyB + (mP[1] / viewSpan) * halfSz

      // Layer 1: Inner concave cavity
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capBackCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // Layer 2: Occluded interior
      if (capA > 0.15 && (fillLevel > 0.02 || procEnergy > 0.05)) {
        const isClosed =
          phase === 'sealed' || phase === 'opening' || (phase === 'gathering' && tGather >= CLOSE_END - 0.1)
        sky.save()
        traceCapsuleInterior(sky, cxB, cyB, drawSz, viewSpan, pose, !isClosed, GEOM)
        sky.clip()

        const denseCount = round(lerp(12, 42, fillLevel) * (isClosed ? 1.0 : 0.8))
        const fillTop = lerp(cyB + 98 * sc, cyB - 94 * sc, fillLevel)
        const tickB = floor(live * (6.5 + procEnergy * 5.0))
        for (let i = 0; i < denseCount; i++) {
          const gx = cxB + (hash(i * 37 + tickB * 3) - 0.5) * 78 * sc
          const gy = lerp(fillTop, cyB + 98 * sc, hash(i * 53 + tickB * 5))
          const p = hash(i * 71 + tickB * 11)
          const gIdx = scrambleGlyphs[floor(p * scrambleGlyphs.length)] || 6
          const band = p > 0.62 ? 2 : p > 0.28 ? 1 : 0
          const a = clamp((0.24 + 0.38 * p) * fillLevel * (1 - openSep * 0.85)) * capA
          markWhite(gIdx, band, gx, gy, (8.0 + p * 3.5) * sc, (9.8 + p * 4.0) * sc, a)
        }

        if (procEnergy > 0.08 && openSep < 0.35) {
          const bStir = procEnergy * (1 - openSep * 2.5) * capA
          const bx = cxB + sin(live * 1.65) * 8 * sc
          const by = cyB + cos(live * 1.25) * 7 * sc - 2 * sc
          const bRot = -0.46 + sin(live * 2.1) * 0.22
          const bScale = 0.58 * sc * (1 + 0.06 * sin(live * 3.2))
          bird(bx, by, bScale, bRot, live * 1.35, min(1, bStir), { lightAtlas: whiteAtlas ?? atlas })
        }
        sky.restore()
      }

      if (phase === 'cover' || phase === 'gathering') {
        drawFragmentsLayer(tGather, live, mouthX, mouthY, true)
      }

      // Layer 3: Translucent front glass shell
      sky.save()
      sky.imageSmoothingEnabled = true
      sky.drawImage(capFrontCv, cxB - halfSz, cyB - halfSz, drawSz, drawSz)
      sky.restore()

      // Outer ASCII shimmer across closed full capsule
      if (procEnergy > 0.15 && openSep < 0.22 && capA > 0.1) {
        const tickO = floor(live * 7.5)
        const shN = round(34 * procEnergy)
        const { M_mid } = pose
        for (let i = 0; i < shN; i++) {
          const th = (hash(i * 41 + floor(live * 1.5) * 7) - 0.5) * 2.4
          const ly = (hash(i * 29 + 13) - 0.5) * (GEOM.h * 2 + GEOM.r * 1.1)
          const r = abs(ly) > GEOM.h ? sqrt(max(0, GEOM.r * GEOM.r - (abs(ly) - GEOM.h) ** 2)) : GEOM.r
          const lx = r * 1.02 * sin(th),
            lz = r * 1.02 * cos(th)
          const p = projectPoint(lx, ly, lz, M_mid, GEOM.camDist)
          if (p[2] < 0) continue
          const px = cxB + (p[0] / viewSpan) * halfSz
          const py = cyB + (p[1] / viewSpan) * halfSz
          const gIdx = scrambleGlyphs[floor(hash(i * 67 + tickO * 17) * scrambleGlyphs.length)] || 4
          const pulse = 0.35 + 0.65 * sin(live * 4.5 + i * 1.9)
          markWhite(gIdx, pulse > 0.6 ? 2 : 1, px, py, 6.8 * sc, 8.4 * sc, pulse * procEnergy * 0.68 * capA)
        }
      }

      if (lockFlash > 0.01) {
        const ringR = (72 + (1 - lockFlash) * 48) * sc
        for (let i = 0; i < 32; i++) {
          const th = (i / 32) * tau + lockFlash * 0.35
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

      if (phase === 'cover' || phase === 'sealed' || phase === 'gathering') {
        drawFragmentsLayer(tGather, live, mouthX, mouthY, false)
      }
      sky.globalAlpha = 1
    }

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

    function drawCoverHeader(alpha: number, statusText: string, statusColor: string, yShift = 0) {
      if (alpha <= 0.01) return
      sky.save()
      sky.translate(0, yShift)
      sky.globalAlpha = alpha
      sky.fillStyle = blueColor
      sky.beginPath()
      sky.arc(30.6, eyebrowY, 2.5, 0, tau)
      sky.fill()
      sky.font = '500 10px "Archivo Expanded",sans-serif'
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.fillText('AGENT CAPSULE · ' + story.year, 39, eyebrowY)
      print(sky, sealedHeadObj, alpha, inkColor, 0, 0, inkColor)
      sky.font = '500 10.5px "Archivo Expanded",sans-serif'
      sky.fillStyle = blueColor
      sky.fillText(story.range, 29, subY)
      const rangeW = sky.measureText(story.range).width
      sky.font = '400 11.5px "Glow Sans SC Extended",sans-serif'
      sky.fillStyle = statusColor
      sky.fillText(' · ' + statusText, 29 + rangeW + 2, subY)
      sky.restore()
    }

    function drawSourceMicroTag(alpha: number, customText?: string) {
      if (alpha <= 0.01) return
      sky.save()
      sky.globalAlpha = alpha
      sky.textBaseline = 'middle'
      sky.textAlign = 'left'
      sky.fillStyle = blueColor
      sky.beginPath()
      sky.arc(31.2, sourceTagY, 2.2, 0, tau)
      sky.fill()
      let x = 39
      const maxX = 362
      if (story.tools && story.tools.length >= 2) {
        sky.font = '400 11.5px "Glow Sans SC Extended",sans-serif'
        sky.fillStyle = mutedColor
        const prefix = '来自 '
        sky.fillText(prefix, x, sourceTagY)
        x += sky.measureText(prefix).width
        const sep = ' · '
        sky.font = '400 11px "Glow Sans SC Extended",sans-serif'
        const sepW = sky.measureText(sep).width
        for (let i = 0; i < story.tools.length; i++) {
          const name = story.tools[i]
          sky.font = '500 10px "Archivo Expanded",sans-serif'
          const nameW = sky.measureText(name).width
          const hasMore = i < story.tools.length - 1
          const suffix = ` 等 ${story.tools.length} 个窗口`
          sky.font = '400 11px "Glow Sans SC Extended",sans-serif'
          const suffixW = sky.measureText(suffix).width
          const reserve = hasMore ? sepW + (i < story.tools.length - 2 ? suffixW : 0) : 0
          if (i > 0 && x + nameW + reserve > maxX) {
            sky.fillStyle = mutedColor
            sky.fillText(suffix, x, sourceTagY)
            break
          }
          sky.font = '500 10px "Archivo Expanded",sans-serif'
          sky.fillStyle = blueColor
          sky.fillText(name, x, sourceTagY)
          x += nameW
          if (hasMore) {
            const nextName = story.tools[i + 1]
            const nextW = sky.measureText(nextName).width
            if (x + sepW + nextW > maxX) {
              sky.font = '400 11px "Glow Sans SC Extended",sans-serif'
              sky.fillStyle = mutedColor
              sky.fillText(suffix, x, sourceTagY)
              break
            }
            sky.font = '400 11px "Glow Sans SC Extended",sans-serif'
            sky.fillStyle = mutedColor
            sky.fillText(sep, x, sourceTagY)
            x += sepW
          }
        }
      } else {
        sky.font = '400 11.5px "Glow Sans SC Extended",sans-serif'
        sky.fillStyle = mutedColor
        sky.fillText(customText || '以上是你今年散落的对话碎片', x, sourceTagY)
      }
      sky.restore()
    }

    let height = 844,
      ratio = 1,
      c = 0
    let eyebrowY = 38,
      headY = 54,
      openedHeadY = 46,
      subY = 94,
      sourceTagY = 536,
      capX = 195,
      capY = 330,
      capScale = 1,
      gatherNoteY = 560,
      openBtnY = 658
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
      sealedNoteObj: ReturnType<typeof label>,
      quoteObj: ReturnType<typeof label>,
      echoObj: ReturnType<typeof label>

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

      if (home) {
        capY = round(height * 0.36)
        capScale = min(1.22, height / 650)
        $('#home-actions').style.top = round(height * 0.59) + 'px'
        layoutFragments(capX, capY, capScale, 52, height * 0.57)
        capsuleHit.hidden = true
        return
      }

      const headSize = round((28 - 2.2 * c) * 10) / 10
      const headStep = headSize * 1.24
      eyebrowY = round(38 - 10 * c)
      headY = eyebrowY + round(18 - 2 * c)
      openedHeadY = round(46 - 12 * c)
      subY = headY + headStep + 6
      replayBtn.style.top = round(openedHeadY - 6) + 'px'

      // Cover & Gathering layout
      const btnH = 48
      openBtnY = min(height - 92, height - 96 + 14 * c)
      const noteFit = fitLines(
        story.gatherNote,
        round((16.5 - 1.2 * c) * 10) / 10,
        13.5,
        false,
        334,
        2,
        0.035,
        '',
        true,
      )
      const noteSize = noteFit.size
      const noteStep = noteSize * 1.72
      const noteH = noteStep * noteFit.lines.length
      gatherNoteY = openBtnY - noteH - (22 - 6 * c)
      sourceTagY = gatherNoteY - 22

      const capAvailTop = subY + 24
      const capAvailBottom = sourceTagY - 18
      capX = 195
      capY = round((capAvailTop + capAvailBottom) / 2)
      capScale = min(clamp((height - 320) / 460, 0.72, 1.0), max(0.66, (capAvailBottom - capAvailTop) / 252))
      layoutFragments(capX, capY, capScale, capAvailTop, capAvailBottom)

      const hitW = round(204 * capScale),
        hitH = round(236 * capScale)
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
      openBtn.style.top = round(openBtnY) + 'px'
      openHint.style.top = round(openBtnY + btnH + 6) + 'px'
      skipBtn.style.top = round(openBtnY) + 'px'

      // Opened layout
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
      const topPad = openedHeadY + headStep + 16
      const actionsBlockH = 86
      actionsY = min(height - actionsBlockH - 18, round(height - 134 + 24 * c))
      echoY = actionsY - eH - (34 - 10 * c)
      quoteY = echoY - qH - (24 - 6 * c)
      dividerY = quoteY - (26 - 6 * c)
      dateY = dividerY - (24 - 4 * c)
      const minSkyH = 156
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

      sealedHeadObj = label([story.sealedTitle], headY, headSize, headStep, true, '', 28, 0.025)
      openedHeadObj = label([story.openedTitle], openedHeadY, headSize, headStep, true, '', 28, 0.025)
      const sealedFit = fitLines(
        ['这一年的对话碎片，', '都已经安安静静收进这里了。'],
        noteSize,
        13.5,
        false,
        334,
        2,
        0.035,
        '',
        true,
      )
      gatherNoteObj = label(noteFit.lines, gatherNoteY, noteSize, noteStep, false, '', 28, 0.035)
      sealedNoteObj = label(sealedFit.lines, gatherNoteY, sealedFit.size, sealedFit.size * 1.72, false, '', 28, 0.035)
      quoteObj = label(quoteFit.lines, quoteY, qSize, qStep, true, story.highlight, 28, 0.025)
      echoObj = label(echoFit.lines, echoY, eSize, eStep, false, '', 28, 0.045)

      syncAria()
    }

    function syncAria() {
      if (home) return
      if (phase === 'cover') {
        readingEl.textContent =
          `AGENT CAPSULE ${story.year}。${story.sealedTitle}。${story.range}。${story.gatherNote.join('')}。点按收集进 ${story.year} 胶囊。`
      } else if (phase === 'gathering') {
        readingEl.textContent = '正在把这一年的对话碎片收进胶囊。'
      } else if (phase === 'sealed') {
        readingEl.textContent =
          `AGENT CAPSULE ${story.year}。已为你收拢今年的对话碎片。点按开启 ${story.year} 年度胶囊。`
      } else if (phase === 'opened') {
        readingEl.textContent =
          `${story.openedTitle}。${story.firstDate} ${story.firstMeta}。${story.quoteLines.join('')} ${story.echoLines.join('')}`
      }
    }

    function updateBodyPhase() {
      const p = phase === 'opening' && openT >= 0.42 ? 'opened' : phase
      scene.root.dataset.phase = p
      const isStatic = scene.reducedMotion || forceStatic
      replayBtn.hidden = isStatic || phase !== 'opened'
      const showCoverCtrls = phase === 'cover'
      const showSealedCtrls = phase === 'sealed'
      const showCta = showCoverCtrls || showSealedCtrls
      capsuleHit.hidden = !showCta
      openBtn.hidden = !showCta
      openHint.hidden = !showCta
      if (showCoverCtrls) {
        const btnTxt = `收集进 ${story.year} 胶囊`
        if (openBtnLabel.textContent !== btnTxt) openBtnLabel.textContent = btnTxt
        capsuleHit.setAttribute('aria-label', btnTxt)
        const hintTxt = '点按按钮或胶囊，把这一年收进去'
        if (openHint.textContent !== hintTxt) openHint.textContent = hintTxt
        const a = isStatic ? 1 : ease(1.88, 2.3, coverT)
        openBtn.style.opacity = a.toFixed(3)
        openHint.style.opacity = (a * 0.88).toFixed(3)
      } else if (showSealedCtrls) {
        const btnTxt = `开启 ${story.year} 年度胶囊`
        if (openBtnLabel.textContent !== btnTxt) openBtnLabel.textContent = btnTxt
        capsuleHit.setAttribute('aria-label', btnTxt)
        const hintTxt = '点按或上滑胶囊，启封这一年'
        if (openHint.textContent !== hintTxt) openHint.textContent = hintTxt
        const a = isStatic ? 1 : ease(0.14, 0.5, sealedT)
        openBtn.style.opacity = a.toFixed(3)
        openHint.style.opacity = (a * 0.88).toFixed(3)
      }
      const showSkip = !isStatic && (phase === 'gathering' || (phase === 'opening' && openT < 1.25))
      skipBtn.hidden = !showSkip
      skipBtn.textContent = phase === 'gathering' ? '跳过收纳 ›' : '跳过动画 ›'
      const showOpenedCtrls = phase === 'opened' && (isStatic || openT >= 2.35)
      openedActions.hidden = !showOpenedCtrls
      if (showOpenedCtrls) {
        const a = isStatic ? 1 : clamp((openT - 2.35) / 0.32)
        openedActions.style.opacity = a.toFixed(3)
      }
      if (phase === 'exiting') {
        openedActions.style.opacity = clamp(1 - exitT / 0.3).toFixed(3)
      }
    }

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
      const u = clamp((tOpen - 0.34) / 1.46)
      const s = 1 - exp(-4.4 * u) * (1 + 4.4 * u)
      const norm = s / (1 - exp(-4.4) * (1 + 4.4))
      const x0 = capX,
        y0 = capY - 12 * capScale
      const x = lerp(x0, hx, norm) - sin(u * PI) * 72 * (1 - u * 0.3) + sin(live * 1.1) * 6 * ease(0.75, 1, u)
      const y =
        lerp(y0, hy, norm) - sin(u * PI) * 58 * (1 - u * 0.35) + sin(live * 1.9) * 5.2 * ease(0.7, 1, u)
      const sc = lerp(0.24, birdScale, easeOutCubic(clamp(u * 1.12)))
      const angle = lerp(-1.02, -0.18, easeInOutCubic(u)) + 0.06 * sin(live * 1.9 - 0.6) * ease(0.7, 1, u)
      const a = ease(0, 0.12, u)
      return { x, y, sc, angle, a }
    }

    function drawDateLine(tEff: number, _live: number, a: number) {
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

    function drawOpeningSparks(openTVal: number) {
      const u = clamp((openTVal - 0.22) / 0.95)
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

      let waveR = 0,
        inPaper = false
      if (phase === 'opening') {
        const wU = clamp((openT - 0.16) / 0.72)
        waveR = easeInOutCubic(wU) * maxWaveR
        inPaper = wU >= 1
      } else if (phase === 'opened' || phase === 'exiting') {
        inPaper = true
        waveR = maxWaveR
      }
      drawBackground(height, inPaper ? { top: dateY - 18, height: echoY - dateY + 96 } : undefined)

      if (home) {
        // The homepage plays the collection animation without exposing report controls.
        if (isStatic) phase = 'sealed'
        replayBtn.hidden = isStatic
        const alpha = phase === 'cover' ? ease(0.72, 1.3, coverT) : 1
        drawCapsuleAssembly(capX, capY, capScale, gatherT, isStatic ? 1.2 : liveT, 0, 0, alpha, 0, 0, true)
        return
      }

      if (phase === 'cover') {
        const statusText =
          story.tools && story.tools.length >= 2
            ? `跨 ${story.tools.length} 个窗口 · ${story.activeDays} 天对话`
            : story.activeDays > 0
              ? `你的 ${story.activeDays} 天 AI 对话记录`
              : '你的年度 AI 对话记录'
        const capAlpha = isStatic ? 1 : ease(0.72, 1.3, coverT)
        const headA = isStatic ? 1 : ease(1.42, 1.92, coverT)
        const noteA = isStatic ? 1 : ease(1.66, 2.14, coverT)
        drawCoverHeader(headA, statusText, mutedColor, (1 - headA) * 6)
        drawCapsuleAssembly(capX, capY, capScale, 0, isStatic ? 1.2 : liveT, 0, 0, capAlpha, dragLift, 0, true)
        drawSourceMicroTag(noteA, '以上是你今年散落的对话碎片')
        print(sky, gatherNoteObj, noteA, inkColor, 0, (1 - noteA) * 6, inkColor)
        updateBodyPhase()
        return
      }

      if (phase === 'sealed') {
        const statusText =
          story.tools && story.tools.length >= 2
            ? `跨 ${story.tools.length} 个窗口 · 已封存`
            : story.activeDays > 0
              ? `你的 ${story.activeDays} 天已收进胶囊`
              : '已为你收拢今年'
        const noteA = isStatic ? 1 : ease(0.0, 0.42, sealedT)
        drawCoverHeader(1, statusText, blueColor, 0)
        drawCapsuleAssembly(
          capX,
          capY,
          capScale,
          SEAL_SETTLE_T,
          isStatic ? 1.2 : liveT,
          0,
          0,
          1,
          dragLift,
          0,
          true,
        )
        drawSourceMicroTag(noteA, '已为你收拢今年的对话碎片')
        print(sky, sealedNoteObj, noteA, inkColor, 0, (1 - noteA) * 5, inkColor)
        updateBodyPhase()
        return
      }

      if (phase === 'gathering') {
        const spinChars = ['|', '/', '-', '\\']
        const spin = spinChars[floor(liveT * 8) % 4]
        let statusText = '正在收拢对话碎片…'
        if (gatherT >= CLOSE_END) statusText = '正在封存 ' + spin
        else if (gatherT >= INHALE_END) statusText = '已装入同一枚胶囊'
        drawCoverHeader(1, statusText, blueColor)

        const lockFlash = max(0, 1 - abs(gatherT - CLOSE_END) / 0.24) * (gatherT >= CLOSE_END - 0.06 ? 1 : 0)
        drawCapsuleAssembly(capX, capY, capScale, gatherT, liveT, 0, 0, 1, 0, lockFlash, true)

        const copyFade = clamp(1 - ease(CLOSE_END - 0.15, SEAL_SETTLE_T, gatherT))
        drawSourceMicroTag(clamp(1 - ease(0.1, 0.55, gatherT)), '以上是你今年散落的对话碎片')
        print(sky, gatherNoteObj, 0.78 * copyFade, inkColor, 0, 0, inkColor)
        updateBodyPhase()
        return
      }

      if (phase === 'opening') {
        if (waveR < maxWaveR) {
          sky.save()
          sky.beginPath()
          sky.rect(0, 0, 390, height)
          if (waveR > 1) sky.arc(capX, capY, waveR, 0, tau, true)
          sky.clip('evenodd')
          print(sky, sealedHeadObj, clamp(1 - openT / 0.45), inkColor, 0, 0, inkColor)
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

        const tremor = openT < 0.18 ? sin(openT * 95) * 2.8 * clamp(openT / 0.18) : 0
        const openSep = ease(0.16, 0.96, openT)
        const capFade = clamp(1 - ease(0.5, 0.96, openT))
        const flare = openT < 0.22 ? ease(0, 0.18, openT) : clamp(1 - (openT - 0.18) / 0.28)
        if (waveR < 12) {
          drawCapsuleAssembly(capX + tremor, capY, capScale, CHARGE_END, liveT, openSep, openT, capFade, 0, flare, true)
        } else {
          sky.save()
          sky.beginPath()
          sky.arc(capX, capY, waveR, 0, tau)
          sky.clip()
          drawCapsuleAssembly(capX + tremor, capY, capScale, CHARGE_END, liveT, openSep, openT, capFade, 0, flare, true)
          sky.restore()
        }

        drawOpeningWaveRing(waveR, clamp(1 - openT / 0.92))
        drawOpeningSparks(openT)

        if (openT >= 0.32) {
          const bp = birdPose(openT, liveT)
          bird(bp.x, bp.y, bp.sc, bp.angle, liveT * 0.92 + 1.2, bp.a)
        }

        drawDateLine(openT, liveT, 1)
        drawDivider(dividerY, ease(0.95, 1.42, openT), liveT, 1)
        printScrambleReveal(sky, quoteObj, openT, liveT, {
          bedStart: 1.0,
          bedEnd: 1.22,
          start: 1.16,
          span: 0.62,
          charDur: 0.38,
          baseColor: inkColor,
          litColor: blueColor,
        })
        printScrambleReveal(sky, echoObj, openT, liveT, {
          bedStart: 1.62,
          bedEnd: 1.82,
          start: 1.76,
          span: 0.56,
          charDur: 0.36,
          baseColor: inkColor,
          litColor: blueColor,
        })
        updateBodyPhase()
        return
      }

      const exitFade = phase === 'exiting' ? clamp(1 - exitT / 0.45) : 1
      print(sky, openedHeadObj, exitFade, inkColor, 0, 0, inkColor)
      const bp = birdPose(OPEN_DUR, isStatic ? 0 : liveT, exitT)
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

    function tick(now: number) {
      raf = 0
      if (!ready) return
      const dt = lastNow ? clamp((now - lastNow) / 1000, 0, 0.05) : 0.016
      lastNow = now
      liveT += dt
      if (phase === 'cover') {
        coverT += dt
        if (home && coverT >= 2.4) phase = 'gathering'
      } else if (phase === 'sealed') {
        sealedT += dt
      } else if (phase === 'gathering') {
        gatherT += dt
        if (gatherT >= SEAL_SETTLE_T) {
          phase = 'sealed'
          sealedT = 0
          syncAria()
        }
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

    function triggerGather() {
      if (phase !== 'cover') return
      dragLift = 0
      if (scene.reducedMotion || forceStatic) {
        phase = 'sealed'
        sealedT = 1
        gatherT = SEAL_SETTLE_T
        syncAria()
        compose()
        return
      }
      phase = 'gathering'
      gatherT = 0
      openT = 0
      syncAria()
      compose()
      ensureLoop()
    }

    function triggerOpen() {
      if (home || phase !== 'sealed') return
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
      compose()
      ensureLoop()
    }

    function triggerStepCta() {
      if (phase === 'cover') triggerGather()
      else if (phase === 'sealed') triggerOpen()
    }

    function triggerBackToCover() {
      phase = 'cover'
      coverT = 2.4
      sealedT = 0
      gatherT = 0
      openT = 0
      exitT = 0
      dragLift = 0
      syncAria()
      compose()
      ensureLoop()
    }

    function triggerReplay() {
      phase = 'cover'
      coverT = scene.reducedMotion || forceStatic ? 2.4 : 0
      sealedT = 0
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

    scene.on(openBtn, 'click', triggerStepCta)
    scene.on(skipBtn, 'click', () => {
      if (phase === 'gathering') {
        phase = 'sealed'
        sealedT = 1
        gatherT = SEAL_SETTLE_T
        syncAria()
        compose()
        ensureLoop()
      } else if (phase === 'opening') {
        phase = 'opened'
        openT = OPEN_DUR
        syncAria()
        compose()
        ensureLoop()
      }
    })
    scene.on(resealBtn, 'click', triggerBackToCover)
    scene.on(replayBtn, 'click', triggerReplay)
    scene.on(enterBtn, 'click', triggerEnter)

    scene.on(capsuleHit, 'pointerdown', (e) => {
      if (phase !== 'cover' && phase !== 'sealed') return
      dragStartY = e.clientY
      dragLift = 0
      dragOpened = false
      capsuleHit.setPointerCapture?.(e.pointerId)
    })
    scene.on(capsuleHit, 'pointermove', (e) => {
      if (dragStartY === null || (phase !== 'cover' && phase !== 'sealed') || dragOpened) return
      const dy = dragStartY - e.clientY
      dragLift = clamp(dy, 0, 58)
      if (dy >= 24) {
        dragOpened = true
        dragStartY = null
        triggerStepCta()
      } else if (scene.reducedMotion || forceStatic) {
        compose()
      }
    })
    scene.on(capsuleHit, 'pointerup', (e) => {
      if (dragStartY === null) return
      const dy = dragStartY - e.clientY
      dragStartY = null
      if (!dragOpened && (phase === 'cover' || phase === 'sealed')) {
        if (abs(dy) < 14 || dy >= 20) triggerStepCta()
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
      if (e.detail === 0) triggerStepCta()
    })

    scene.on(window, 'keydown', (e) => {
      if (home) return
      if (e.key === 'Enter' || e.key === ' ') {
        if ((phase === 'cover' || phase === 'sealed') && document.activeElement !== replayBtn) {
          e.preventDefault()
          triggerStepCta()
        }
      } else if (e.key === 'ArrowRight') {
        if (phase === 'opened') {
          e.preventDefault()
          triggerEnter()
        }
      } else if (e.key === 'Escape') {
        if (phase === 'opened') {
          e.preventDefault()
          triggerBackToCover()
        }
      }
    })

    scene.on(window, 'hashchange', () => {
      if (home) return
      layout()
      if (phase === 'opened') openT = OPEN_DUR
      else {
        coverT = 0
        gatherT = 0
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
      replayBtn.hidden = scene.reducedMotion || forceStatic || phase !== 'opened'
      if (scene.reducedMotion) {
        if (phase === 'gathering' || phase === 'opening') {
          phase = 'opened'
          openT = OPEN_DUR
        }
        compose()
      } else ensureLoop()
    }

    Promise.all([
      Promise.resolve(),
      ...[400, 700].map((w) => document.fonts.load(w + ' 28px "Glow Sans SC Extended"')),
      document.fonts.load('400 14px "Archivo Expanded"').catch(() => {}),
    ]).then(() => {
      if (scene.disposed) return
      whiteAtlas = buildWhiteAtlas(atlas)
      layout()
      ready = true
      if (scene.reducedMotion || forceStatic) {
        if (forceOpened) {
          phase = 'opened'
          openT = OPEN_DUR
        } else {
          phase = 'cover'
          coverT = 2.4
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
        if (phase === 'cover') triggerGather()
        else if (phase === 'sealed') triggerOpen()
      },
      step: (dir) => {
        if (dir === 1) {
          if (phase === 'cover') {
            triggerGather()
            return true
          }
          if (phase === 'gathering' || phase === 'opening') return true
          if (phase === 'sealed') {
            triggerOpen()
            return true
          }
          return false
        }
        if (phase === 'opened' || phase === 'sealed') {
          triggerBackToCover()
          return true
        }
        if (phase === 'gathering' || phase === 'opening') return true
        return false
      },
      getState: () => ({ phase, coverT, sealedT, gatherT, openT, capX, capY, skyMidY, ready }),
    }
  },
}
