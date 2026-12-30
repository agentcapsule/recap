import {
  clamp,
  ease,
  easeIO as easeInOutCubic,
  easeOutCubic,
  hash,
  idxOf,
  lerp,
  TAU,
} from '../../core/AsciiEffects'
import { DEFAULT_CAPSULE_GEOM, projectPoint, type CapsuleGeom } from './capsule'
import { markOn } from './flight'

const { abs, cos, floor, hypot, max, min, PI, pow, round, sin } = Math

export interface ArchivalSpecimenInput {
  text: string
  accent?: boolean
}

export interface ArchivalSpecimen {
  text: string
  isStamp: boolean
  accent: boolean
  sx: number
  sy: number
  w: number
  h: number
  bobPh: number
  bobAmp: number
  delay: number
  dur: number
  curveBias: number
  id: number
}

export interface SpecimenLayoutOpts {
  capX: number
  capY: number
  capScale: number
  topY: number
  bottomY: number
  leftX?: number
  rightX?: number
  fontScale?: number
  staggerSpan?: number
  flightDur?: number
}

export interface InhalePose {
  sep: number
  M_bot: number[]
  M_mid: number[]
  geom?: CapsuleGeom
}

const STAMP_RE = /^[\d.:/—\-·\s]+$/

// Delicate low-ink ASCII ramp for airstream trails (no chunky o / x / # noise)
const TRAIL_HEAD_GLYPHS = ['~', '-', ':', '/'].map(idxOf)
const TRAIL_MID_GLYPHS = [':', '-', '~', '.'].map(idxOf)
const TRAIL_TAIL_GLYPHS = ['.', ':', "'", '`'].map(idxOf)

const RIPPLE_PRIMARY_PLUS = idxOf('+')
const RIPPLE_PRIMARY_COLON = idxOf(':')
const RIPPLE_PRIMARY_DOT = idxOf('.')
const RIPPLE_PRIMARY_TILDE = idxOf('~')

// Curated asymmetric constellation around the tilted 32° capsule silhouette
const SLOT_TEMPLATES: ReadonlyArray<[number, number]> = [
  [-0.76, -0.78], // upper-left
  [-0.12, -0.9], // upper-center-left
  [0.7, -0.76], // upper-right
  [-0.86, -0.22], // mid-left upper
  [0.86, -0.14], // mid-right
  [-0.86, 0.34], // mid-left lower
  [0.8, 0.36], // lower-right-mid
  [-0.7, 0.84], // bottom-left
  [0.12, 0.9], // bottom-center-right
  [0.76, 0.82], // bottom-right
]

// 4 peripheral airstream entry anchors (normalized relative to safe box around capsule)
const AMBIENT_STREAMS: ReadonlyArray<{
  nx: number
  ny: number
  delay: number
  dur: number
  bias: number
}> = [
  { nx: -0.9, ny: -0.52, delay: 0.06, dur: 1.05, bias: 0.7 },
  { nx: 0.92, ny: -0.44, delay: 0.24, dur: 1.02, bias: 0.35 },
  { nx: -0.88, ny: 0.62, delay: 0.42, dur: 1.08, bias: 0.6 },
  { nx: 0.9, ny: 0.58, delay: 0.58, dur: 1.04, bias: 0.45 },
]

function specimenFont(isStamp: boolean, fontScale: number): string {
  if (isStamp) {
    return '500 10.5px "Archivo Expanded",ui-monospace,"SF Mono",Menlo,monospace'
  }
  return `400 ${(13 * fontScale).toFixed(1)}px "Glow Sans SC Extended","PingFang SC",sans-serif`
}

/** Distance & outward unit vector from a point to the tilted open capsule spine segment. */
function capsuleSpineDelta(px: number, py: number, capX: number, capY: number, capScale: number) {
  // Capsule tilts ~28-32° clockwise: upper cap is up-right, lower cup is down-left
  const sx = 34 * capScale
  const sy = -62 * capScale
  const ax = capX + sx
  const ay = capY + sy
  const bx = capX - sx
  const by = capY - sy
  const abx = bx - ax
  const aby = by - ay
  const abLen2 = abx * abx + aby * aby || 1
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / abLen2, 0, 1)
  const cx = ax + abx * t
  const cy = ay + aby * t
  const dx = px - cx
  const dy = py - cy
  const dist = hypot(dx, dy)
  return { dx, dy, dist, nx: dist > 1e-4 ? dx / dist : 1, ny: dist > 1e-4 ? dy / dist : 0 }
}

/**
 * Compute collision-free, capsule-relative archival specimen positions across any viewport.
 * Guarantees every specimen stays inside `[leftX, rightX] × [topY, bottomY]` and clears
 * both the tilted 3D capsule silhouette and every neighboring specimen.
 */
export function layoutArchivalSpecimens(
  ctx: CanvasRenderingContext2D,
  inputs: readonly ArchivalSpecimenInput[],
  opts: SpecimenLayoutOpts,
): ArchivalSpecimen[] {
  const { capX, capY, capScale, topY, bottomY } = opts
  const leftX = opts.leftX ?? 28
  const rightX = opts.rightX ?? 362
  const fontScale = opts.fontScale ?? 0.92
  const staggerSpan = opts.staggerSpan ?? 0.82
  const flightDur = opts.flightDur ?? 0.82
  const clean = inputs.slice(0, SLOT_TEMPLATES.length).filter((it) => it.text.trim().length > 0)
  if (!clean.length) return []

  const halfSpanX = (rightX - leftX) * 0.5 - 6
  const topSpan = max(36, capY - topY)
  const botSpan = max(36, bottomY - capY)

  ctx.save()
  const placed = clean.map((item, i) => {
    const text = item.text.trim()
    const isStamp = STAMP_RE.test(text)
    ctx.font = specimenFont(isStamp, fontScale)
    const tw = ctx.measureText(text).width
    const w = isStamp ? tw + 16 : tw + 14
    const h = isStamp ? 18 : 22
    const [tx, ty] = SLOT_TEMPLATES[i % SLOT_TEMPLATES.length]
    const rawX = capX + tx * halfSpanX
    const rawY = capY + (ty < 0 ? ty * topSpan : ty * botSpan)
    return {
      text,
      isStamp,
      accent: !!item.accent,
      sx: clamp(rawX, leftX + w * 0.5, rightX - w * 0.5),
      sy: clamp(rawY, topY + h * 0.5, bottomY - h * 0.5),
      w,
      h,
      bobPh: i * 1.43 + hash(i * 29 + 7) * 1.2,
      bobAmp: 2.4 + (i % 3) * 0.9,
      delay: (i / max(1, clean.length)) * staggerSpan,
      dur: flightDur + (i % 3) * 0.04,
      curveBias: hash(i * 41 + 13),
      id: i,
    }
  })
  ctx.restore()

  const capsuleClearR = 58 * capScale
  const padX = 12
  const padY = 10

  // Deterministic relaxation: push away from tilted capsule spine & resolve any pairwise AABB overlap
  for (let iter = 0; iter < 14; iter++) {
    for (const s of placed) {
      const req = capsuleClearR + hypot(s.w * 0.42, s.h * 0.44)
      const sp = capsuleSpineDelta(s.sx, s.sy, capX, capY, capScale)
      if (sp.dist < req) {
        const push = (req - sp.dist) * 0.85
        s.sx += sp.nx * push
        s.sy += sp.ny * push
      }
      s.sx = clamp(s.sx, leftX + s.w * 0.5, rightX - s.w * 0.5)
      s.sy = clamp(s.sy, topY + s.h * 0.5, bottomY - s.h * 0.5)
    }
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]
        const b = placed[j]
        const dx = b.sx - a.sx
        const dy = b.sy - a.sy
        const ox = (a.w + b.w) * 0.5 + padX - abs(dx)
        const oy = (a.h + b.h) * 0.5 + padY - abs(dy)
        if (ox > 0 && oy > 0) {
          if (ox < oy) {
            const dir = dx >= 0 ? 1 : -1
            a.sx -= dir * ox * 0.52
            b.sx += dir * ox * 0.52
          } else {
            const dir = dy >= 0 ? 1 : -1
            a.sy -= dir * oy * 0.52
            b.sy += dir * oy * 0.52
          }
        }
      }
    }
    for (const s of placed) {
      s.sx = clamp(s.sx, leftX + s.w * 0.5, rightX - s.w * 0.5)
      s.sy = clamp(s.sy, topY + s.h * 0.5, bottomY - s.h * 0.5)
    }
  }

  // On very short viewports (e.g. 320×568), drop any specimen that still intrudes deep into the capsule
  const kept = placed.filter((s) => {
    const req = capsuleClearR * 0.82 + hypot(s.w * 0.36, s.h * 0.36)
    return capsuleSpineDelta(s.sx, s.sy, capX, capY, capScale).dist >= req
  })
  const finalList = kept.length >= 4 ? kept : placed
  const count = max(1, finalList.length)
  finalList.forEach((s, idx) => {
    s.delay = (idx / count) * staggerSpan
  })
  return finalList
}

interface MouthFrame {
  mouthX: number
  mouthY: number
  normX: number
  normY: number
  entryX: number
  entryY: number
  targetX: number
  targetY: number
}

function computeMouthFrame(
  cx: number,
  cy: number,
  drawSz: number,
  viewSpan: number,
  capScale: number,
  pose: InhalePose,
): MouthFrame {
  const halfSz = drawSz * 0.5
  const { camDist } = pose.geom ?? DEFAULT_CAPSULE_GEOM
  const mBase = projectPoint(0, pose.sep * 0.52 + 0.12, 0, pose.M_bot, camDist)
  const mTip = projectPoint(0, pose.sep * 0.52 - 0.54, 0, pose.M_bot, camDist)
  const mouthX = cx + (mBase[0] / viewSpan) * halfSz
  const mouthY = cy + (mBase[1] / viewSpan) * halfSz
  const rawNx = ((mTip[0] - mBase[0]) / viewSpan) * halfSz
  const rawNy = ((mTip[1] - mBase[1]) / viewSpan) * halfSz
  const nLen = hypot(rawNx, rawNy) || 1
  const normX = rawNx / nLen
  const normY = rawNy / nLen
  return {
    mouthX,
    mouthY,
    normX,
    normY,
    // Funnel sits right inside the open mid-gap between halves (clears upper cap cleanly)
    entryX: mouthX + normX * 24 * capScale,
    entryY: mouthY + normY * 24 * capScale,
    targetX: mouthX - normX * 14 * capScale,
    targetY: mouthY - normY * 14 * capScale,
  }
}

function sampleCubicCurve(
  x0: number,
  y0: number,
  capX: number,
  capScale: number,
  bias: number,
  mouth: MouthFrame,
  eu: number,
): [number, number] {
  const isBelow = y0 > mouth.mouthY + 10 * capScale
  const side = x0 >= capX ? 1 : -1
  // Guide trajectories around the open flanks into the gap so specimens never clip across the upper cap
  const flankPush = (isBelow ? 28 + bias * 16 : 16 + bias * 12) * capScale
  const p1x = isBelow
    ? x0 + side * flankPush
    : lerp(x0, mouth.entryX, 0.36) + side * flankPush * 0.45
  const p1y = isBelow
    ? lerp(y0, mouth.entryY, 0.56)
    : lerp(y0, mouth.entryY, 0.32) - (8 + bias * 10) * capScale
  const p2x = mouth.entryX + side * 14 * capScale
  const p2y = mouth.entryY + (isBelow ? 4 : -4) * capScale
  const m = 1 - eu
  const m2 = m * m
  const e2 = eu * eu
  const px = m2 * m * x0 + 3 * m2 * eu * p1x + 3 * m * e2 * p2x + e2 * eu * mouth.targetX
  const py = m2 * m * y0 + 3 * m2 * eu * p1y + 3 * m * e2 * p2y + e2 * eu * mouth.targetY
  return [px, py]
}

export interface DrawArchivalFieldOpts {
  ctx: CanvasRenderingContext2D
  atlas: CanvasImageSource
  whiteAtlas: CanvasImageSource | null
  specimens: readonly ArchivalSpecimen[]
  t: number
  live: number
  appearStart: number
  appearEnd: number
  inhaleStart: number
  packEnd: number
  cx: number
  cy: number
  drawSz: number
  viewSpan: number
  capScale: number
  pose: InhalePose
  behindFront: boolean
  fontScale?: number
  inkColor?: string
  blueColor?: string
  paperColor?: string
  topY: number
  bottomY: number
}

/**
 * Draw Scheme A archival print specimens and their delicate tapered ASCII airstream trails.
 * Called twice per frame: once with `behindFront = true` (between back cavity and front glass)
 * and once with `behindFront = false` (in front of the capsule shell).
 */
export function drawArchivalField(opts: DrawArchivalFieldOpts): void {
  const {
    ctx,
    atlas,
    whiteAtlas,
    specimens,
    t,
    live,
    appearStart,
    appearEnd,
    inhaleStart,
    packEnd,
    cx,
    cy,
    drawSz,
    viewSpan,
    capScale,
    pose,
    behindFront,
    topY,
    bottomY,
  } = opts
  const fontScale = opts.fontScale ?? 0.92
  const inkColor = opts.inkColor ?? '#181a20'
  const blueColor = opts.blueColor ?? '#244fff'
  const paperColor = opts.paperColor ?? '#fafaf6'
  const mouth = computeMouthFrame(cx, cy, drawSz, viewSpan, capScale, pose)
  const tick = floor(live * 9.5)
  // While the hollow lower cup is wide open its interior reflects bright paper-blue light,
  // so keep interior glyphs crisp cobalt; switch to paper-white only once halves close dark.
  const useLightInside = behindFront && pose.sep < 0.22
  const activeAtlas = useLightInside ? (whiteAtlas || atlas) : atlas

  // 1. Ambient gossamer airstream currents (only during inhale window — zero static clutter!)
  if (t >= inhaleStart && t <= packEnd + 0.16) {
    const halfSpanX = 160
    const topSpan = max(36, cy - topY)
    const botSpan = max(36, bottomY - cy)
    for (let si = 0; si < AMBIENT_STREAMS.length; si++) {
      const st = AMBIENT_STREAMS[si]
      const su = clamp((t - (inhaleStart + st.delay)) / st.dur)
      if (su <= 0.01 || su >= 0.99) continue
      const x0 = cx + st.nx * halfSpanX
      const y0 = cy + (st.ny < 0 ? st.ny * topSpan : st.ny * botSpan)
      const headEu = lerp(easeInOutCubic(su), su * su, 0.2)
      const beads = 15
      const streamEnv = sin(su * PI) * 0.56
      for (let k = 0; k < beads; k++) {
        const bu = headEu - k * 0.023
        if (bu <= 0.01 || bu >= 0.99) continue
        const isInside = bu > 0.72
        if (isInside !== behindFront) continue
        const [bx, by] = sampleCubicCurve(x0, y0, cx, capScale, st.bias, mouth, bu)
        const taper = 1 - k / beads
        const pool = k < 4 ? TRAIL_HEAD_GLYPHS : k < 9 ? TRAIL_MID_GLYPHS : TRAIL_TAIL_GLYPHS
        const gIdx = pool[floor(hash(si * 73 + k * 19 + tick * 7) * pool.length)] || 0
        const band = k < 4 ? 2 : k < 9 ? 1 : 0
        const gw = lerp(4.0, 6.4, taper) * capScale
        const gh = lerp(5.0, 7.8, taper) * capScale
        const a = pow(taper, 1.25) * streamEnv * (1 - ease(0.84, 1, bu))
        markOn(ctx, activeAtlas, gIdx, band, bx, by, gw, gh, a)
      }
    }
  }

  // 2. Archival print specimens + each specimen's tapered ASCII slipstream trail
  for (let i = 0; i < specimens.length; i++) {
    const s = specimens[i]
    const u = t < inhaleStart ? 0 : clamp((t - (inhaleStart + s.delay)) / s.dur)
    if (u >= 1) continue

    const appearA = ease(appearStart + i * 0.018, appearEnd + i * 0.018, t)
    if (appearA <= 0.01) continue

    const bobCalm = 1 - ease(0, 0.25, u)
    const x0 = s.sx + sin(live * 0.85 + s.bobPh) * 2.2 * bobCalm
    const y0 = s.sy + cos(live * 1.05 + s.bobPh) * s.bobAmp * bobCalm
    const eu = u > 0 ? lerp(easeInOutCubic(u), u * u, 0.22) : 0

    // 2a. Delicate tapered ASCII trail behind moving specimen
    if (u > 0.015) {
      const trailSteps = 13
      const trailEnv = ease(0.015, 0.14, u) * (1 - ease(0.82, 1, u))
      for (let k = 1; k <= trailSteps; k++) {
        const uk = u - k * 0.025
        if (uk <= 0) continue
        const euk = lerp(easeInOutCubic(uk), uk * uk, 0.22)
        const beadInside = euk > 0.72
        if (beadInside !== behindFront) continue
        const [tx, ty] = sampleCubicCurve(x0, y0, cx, capScale, s.curveBias, mouth, euk)
        const taper = 1 - k / (trailSteps + 1)
        const pool = k <= 3 ? TRAIL_HEAD_GLYPHS : k <= 8 ? TRAIL_MID_GLYPHS : TRAIL_TAIL_GLYPHS
        const gIdx = pool[floor(hash(s.id * 97 + k * 23 + tick * 11) * pool.length)] || 0
        const band = k <= 3 ? 2 : k <= 8 ? 1 : 0
        const gw = lerp(4.0, 6.8, taper) * capScale
        const gh = lerp(5.0, 8.4, taper) * capScale
        const a = pow(taper, 1.32) * trailEnv * 0.86 * appearA
        markOn(ctx, activeAtlas, gIdx, band, tx, ty, gw, gh, a)
      }
    }

    // 2b. Specimen itself
    const isInside = eu > 0.72
    if (isInside !== behindFront) continue

    const [px, py] = u > 0 ? sampleCubicCurve(x0, y0, cx, capScale, s.curveBias, mouth, eu) : [x0, y0]
    const fadeOut = 1 - ease(0.78, 1, u)
    const alpha = appearA * fadeOut
    if (alpha <= 0.015) continue

    const sc = lerp(1, 0.46, eu)
    // Backing & micro registration marks fade out softly as the specimen lifts off toward the capsule
    const chromeFade = behindFront ? 0 : (1 - ease(0.08, 0.34, eu)) * alpha

    ctx.save()
    ctx.translate(px, py)
    ctx.scale(sc, sc)

    // Paper matte backing (invisible against paper — cleanly quiets background dots behind glyphs)
    if (chromeFade > 0.02) {
      ctx.globalAlpha = chromeFade * 0.88
      ctx.fillStyle = paperColor
      ctx.fillRect(-s.w * 0.5, -s.h * 0.5, s.w, s.h)
    }

    if (s.isStamp) {
      // Timestamp archival index: crisp 2.5px cobalt square pip + Archivo Expanded date/time
      ctx.font = specimenFont(true, fontScale)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      const textW = ctx.measureText(s.text).width
      const pipSz = 2.6
      const gap = 4.5
      const totalW = pipSz + gap + textW
      const xLeft = -totalW * 0.5

      ctx.globalAlpha = alpha * (behindFront ? 0.9 : 0.94)
      ctx.fillStyle = useLightInside ? paperColor : blueColor
      ctx.fillRect(xLeft, -pipSz * 0.5, pipSz, pipSz)
      ctx.fillText(s.text, xLeft + pipSz + gap, 0.5)
    } else {
      // Memory word specimen: horizontal ink typography + ultra-delicate registration corner ticks ┌ ┘
      if (chromeFade > 0.02) {
        const hw = s.w * 0.5
        const hh = s.h * 0.5
        const arm = 3.5
        ctx.globalAlpha = chromeFade * (s.accent ? 0.62 : 0.38)
        ctx.strokeStyle = blueColor
        ctx.lineWidth = 0.85
        ctx.beginPath()
        // Top-left registration tick ┌
        ctx.moveTo(-hw, -hh + arm)
        ctx.lineTo(-hw, -hh)
        ctx.lineTo(-hw + arm, -hh)
        // Bottom-right registration tick ┘
        ctx.moveTo(hw - arm, hh)
        ctx.lineTo(hw, hh)
        ctx.lineTo(hw, hh - arm)
        ctx.stroke()
      }

      ctx.font = specimenFont(false, fontScale)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.globalAlpha = alpha
      ctx.fillStyle = useLightInside ? paperColor : behindFront || s.accent || u > 0.34 ? blueColor : inkColor
      ctx.fillText(s.text, 0, 0.5)
    }

    ctx.restore()
  }
  ctx.globalAlpha = 1
}

/**
 * Scheme C true 3D perspective equatorial seam ripple.
 * Projects concentric ASCII glyph rings on the capsule's local seam plane (y = 0) through `pose.M_mid`,
 * split cleanly into back (`cz < 0`, drawn before Layer 1) and front (`cz >= 0`, drawn after Layer 3) passes.
 */
export function drawSeamRipple3D(
  ctx: CanvasRenderingContext2D,
  atlas: CanvasImageSource,
  cx: number,
  cy: number,
  drawSz: number,
  viewSpan: number,
  pose: Pick<InhalePose, 'M_mid' | 'geom'>,
  waveU: number,
  behindCapsule: boolean,
  alphaMul = 1,
): void {
  if (waveU <= 0.004 || waveU >= 0.996 || alphaMul <= 0.01) return
  const halfSz = drawSz * 0.5
  const scaleRef = drawSz / 282
  const { r, camDist } = pose.geom ?? DEFAULT_CAPSULE_GEOM

  // Primary expanding seam ring (local y = 0 equatorial plane)
  const env1 = ease(0, 0.08, waveU) * pow(1 - ease(0.16, 1, waveU), 1.35) * alphaMul
  if (env1 > 0.015) {
    const r1 = lerp(r * 1.04, r * 2.28, easeOutCubic(waveU))
    const n1 = 44
    for (let i = 0; i < n1; i++) {
      const th = (i / n1) * TAU + waveU * 0.22
      const p = projectPoint(r1 * cos(th), 0, r1 * sin(th), pose.M_mid, camDist)
      const isBack = p[2] < 0
      if (isBack !== behindCapsule) continue
      const px = cx + (p[0] / viewSpan) * halfSz
      const py = cy + (p[1] / viewSpan) * halfSz
      const depth = clamp((p[2] + 0.95) / 1.9)
      const depthSc = lerp(0.76, 1.12, depth) * scaleRef
      const gIdx =
        i % 4 === 0
          ? RIPPLE_PRIMARY_PLUS
          : i % 4 === 2
            ? RIPPLE_PRIMARY_COLON
            : i % 8 === 1
              ? RIPPLE_PRIMARY_TILDE
              : RIPPLE_PRIMARY_DOT
      const band = behindCapsule ? 0 : i % 4 === 0 ? 2 : 1
      const a = env1 * (behindCapsule ? 0.44 : lerp(0.68, 0.94, depth))
      markOn(ctx, atlas, gIdx, band, px, py, 6.8 * depthSc, 8.4 * depthSc, a)
    }
  }

  // Secondary delicate trailing echo ring
  const u2 = clamp((waveU - 0.12) / 0.82)
  if (u2 > 0.004 && u2 < 0.996) {
    const env2 = ease(0, 0.1, u2) * pow(1 - ease(0.18, 1, u2), 1.45) * alphaMul
    if (env2 > 0.015) {
      const r2 = lerp(r * 1.02, r * 1.72, easeOutCubic(u2))
      const n2 = 30
      for (let i = 0; i < n2; i++) {
        const th = (i / n2) * TAU - u2 * 0.18
        const p = projectPoint(r2 * cos(th), 0, r2 * sin(th), pose.M_mid, camDist)
        const isBack = p[2] < 0
        if (isBack !== behindCapsule) continue
        const px = cx + (p[0] / viewSpan) * halfSz
        const py = cy + (p[1] / viewSpan) * halfSz
        const depth = clamp((p[2] + 0.95) / 1.9)
        const depthSc = lerp(0.72, 1.02, depth) * scaleRef
        const gIdx = i % 3 === 0 ? RIPPLE_PRIMARY_COLON : RIPPLE_PRIMARY_DOT
        const band = behindCapsule ? 0 : 1
        const a = env2 * (behindCapsule ? 0.3 : 0.56)
        markOn(ctx, atlas, gIdx, band, px, py, 5.6 * depthSc, 7.0 * depthSc, a)
      }
    }
  }

  ctx.globalAlpha = 1
}
