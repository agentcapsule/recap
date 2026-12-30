import { clamp, lerp, TAU } from '../../core/AsciiEffects'

const { abs, cos, hypot, max, min, PI, pow, round, sin, sqrt } = Math

interface CapsulePose {
  sep: number
  M_top: number[]
  M_bot: number[]
  M_mid: number[]
  topShiftX: number
  botShiftX: number
}

export interface CapsuleGeom {
  n: number
  r: number
  rIn: number
  h: number
  camDist: number
  viewSpanBase: number
  viewSpanSepMul: number
  viewSpanSepMax: number
}

export const DEFAULT_CAPSULE_GEOM: CapsuleGeom = {
  n: 136,
  r: 0.41,
  rIn: 0.335,
  h: 0.37,
  camDist: 3.45,
  viewSpanBase: 1.18,
  viewSpanSepMul: 0.48,
  viewSpanSepMax: 0.55,
}

export const OPENING_CAPSULE_GEOM: CapsuleGeom = {
  n: 176,
  r: 0.34,
  rIn: 0.285,
  h: 0.48,
  camDist: 4.2,
  viewSpanBase: 1.08,
  viewSpanSepMul: 0.44,
  viewSpanSepMax: 0.68,
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export const CAP_R = DEFAULT_CAPSULE_GEOM.r
export const CAP_H = DEFAULT_CAPSULE_GEOM.h
const CAP_L = -0.42,
  CAP_LY = -0.62,
  CAP_LZ = 0.66
const CAP_LL = hypot(CAP_L, CAP_LY, CAP_LZ)
const L_X = CAP_L / CAP_LL,
  L_Y = CAP_LY / CAP_LL,
  L_Z = CAP_LZ / CAP_LL
const HX_raw = L_X,
  HY_raw = L_Y,
  HZ_raw = L_Z + 1,
  HL = hypot(HX_raw, HY_raw, HZ_raw)
const H_X = HX_raw / HL,
  H_Y = HY_raw / HL,
  H_Z = HZ_raw / HL

export function makeRotMatrix(rx: number, ry: number, rz: number) {
  const cx = cos(rx),
    sx = sin(rx),
    cy = cos(ry),
    sy = sin(ry),
    cz = cos(rz),
    sz = sin(rz)
  // M = Rz * Ry * Rx (maps local -> camera)
  return [
    cy * cz,
    sx * sy * cz - cx * sz,
    cx * sy * cz + sx * sz,
    cy * sz,
    sx * sy * sz + cx * cz,
    cx * sy * sz - sx * cz,
    -sy,
    sx * cy,
    cx * cy,
  ]
}

// Analytical closed-form intersection with canonical hollow cup:
// y = 0 is open mouth, cylinder extends down to y = +CAP_H, hemisphere cap to +(CAP_H+CAP_R)
// Returns [fT,fNx,fNy,fNz,fKind (1=outer,2=rim), bT,bNx,bNy,bNz] in preallocated out[]
function intersectCup(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  out: Float64Array,
  geom: CapsuleGeom,
) {
  let fT = 1e9,
    fNx = 0,
    fNy = 0,
    fNz = 0,
    fK = 0
  let bT = -1,
    bNx = 0,
    bNy = 0,
    bNz = 0
  const R = geom.r,
    R2 = R * R,
    Rin2 = geom.rIn * geom.rIn,
    H = geom.h

  // 1. Outer cylinder: x^2 + z^2 = R^2, 0 <= y <= H
  const aC = dx * dx + dz * dz
  if (aC > 1e-7) {
    const bC = 2 * (ox * dx + oz * dz)
    const cC = ox * ox + oz * oz - R2
    const discC = bC * bC - 4 * aC * cC
    if (discC >= 0) {
      const s = sqrt(discC),
        inv = 1 / (2 * aC)
      const t1 = (-bC - s) * inv,
        t2 = (-bC + s) * inv
      if (t1 > 0) {
        const y = oy + t1 * dy
        if (y >= 0 && y <= H && t1 < fT) {
          fT = t1
          fNx = (ox + t1 * dx) / R
          fNy = 0
          fNz = (oz + t1 * dz) / R
          fK = 1
        }
      }
      if (t2 > 0) {
        const y = oy + t2 * dy
        if (y >= 0 && y <= H && t2 > bT) {
          bT = t2
          bNx = (ox + t2 * dx) / R
          bNy = 0
          bNz = (oz + t2 * dz) / R
        }
      }
    }
  }
  // 2. Outer hemisphere: x^2 + (y-H)^2 + z^2 = R^2, y >= H
  const oyH = oy - H
  const bS = 2 * (ox * dx + oyH * dy + oz * dz)
  const cS = ox * ox + oyH * oyH + oz * oz - R2
  const discS = bS * bS - 4 * cS
  if (discS >= 0) {
    const s = sqrt(discS)
    const t1 = (-bS - s) * 0.5,
      t2 = (-bS + s) * 0.5
    if (t1 > 0) {
      const y = oy + t1 * dy
      if (y >= H && t1 < fT) {
        fT = t1
        fNx = (ox + t1 * dx) / R
        fNy = (y - H) / R
        fNz = (oz + t1 * dz) / R
        fK = 1
      }
    }
    if (t2 > 0) {
      const y = oy + t2 * dy
      if (y >= H && t2 > bT) {
        bT = t2
        bNx = (ox + t2 * dx) / R
        bNy = (y - H) / R
        bNz = (oz + t2 * dz) / R
      }
    }
  }
  // 3. Annular open mouth rim: y = 0, Rin^2 <= x^2 + z^2 <= R^2
  if (abs(dy) > 1e-6) {
    const tR = -oy / dy
    if (tR > 0 && tR < fT) {
      const x = ox + tR * dx,
        z = oz + tR * dz,
        rr = x * x + z * z
      if (rr >= Rin2 && rr <= R2) {
        fT = tR
        fNx = 0
        fNy = -1
        fNz = 0
        fK = 2
      }
    }
  }
  out[0] = fT
  out[1] = fNx
  out[2] = fNy
  out[3] = fNz
  out[4] = fK
  out[5] = bT
  out[6] = bNx
  out[7] = bNy
  out[8] = bNz
}

export function projectPoint(lx: number, ly: number, lz: number, M: number[], camDist = 3.45) {
  // local -> camera
  const cx = M[0] * lx + M[1] * ly + M[2] * lz
  const cy = M[3] * lx + M[4] * ly + M[5] * lz
  const cz = M[6] * lx + M[7] * ly + M[8] * lz
  // Invert perspective mapping used by rays: Oc=(u*.18,v*.18,camDist), Dc=norm(u*.92,v*.92,-camDist)
  // Exact forward perspective projection matching ray parameter:
  const d = max(0.4, camDist - cz)
  const u = cx * (camDist / (d * 1.08))
  const v = cy * (camDist / (d * 1.08))
  return [u, v, cz]
}

// Opening, sealing, and the export pass all use the same shell geometry.
// Keep writable pixels and ray scratch space local to each mounted scene.
export function createCapsuleRenderer(geom: CapsuleGeom = DEFAULT_CAPSULE_GEOM) {
  const N = geom.n
  const capBackCv = document.createElement('canvas')
  capBackCv.width = capBackCv.height = N
  const capBackCtx = capBackCv.getContext('2d')!
  const capBackImg = capBackCtx.createImageData(N, N)
  const capFrontCv = document.createElement('canvas')
  capFrontCv.width = capFrontCv.height = N
  const capFrontCtx = capFrontCv.getContext('2d')!
  const capFrontImg = capFrontCtx.createImageData(N, N)
  const hitB = new Float64Array(9)

  function renderCapsuleBuffers(
    pose: CapsulePose,
    fillLevel: number,
    energy: number,
    usePaper: boolean,
    alphaMul: number,
    lockFlash: number,
  ) {
    const bd = capBackImg.data,
      fd = capFrontImg.data
    bd.fill(0)
    fd.fill(0)
    const { sep, M_top, M_bot, topShiftX, botShiftX } = pose
    const halfSep = sep * 0.52
    const camDist = geom.camDist
    const viewSpan = geom.viewSpanBase + min(sep * geom.viewSpanSepMul, geom.viewSpanSepMax)
    const invN = 2 / N
    const aScale = clamp(alphaMul)

    // Centers in camera space: lower cup at +halfSep along local Y, upper cap at -halfSep along local Y
    const tCx = M_top[1] * -halfSep + topShiftX,
      tCy = M_top[4] * -halfSep,
      tCz = M_top[7] * -halfSep
    const bCx = M_bot[1] * +halfSep + botShiftX,
      bCy = M_bot[4] * +halfSep,
      bCz = M_bot[7] * +halfSep
    const maxRad2 = (geom.h + geom.r + 0.08) ** 2

    let k = 0
    for (let j = 0; j < N; j++) {
      const v = ((j + 0.5) * invN - 1) * viewSpan
      const by = (j & 3) * 4
      for (let i = 0; i < N; i++, k += 4) {
        const u = ((i + 0.5) * invN - 1) * viewSpan
        const bayer = BAYER4[by + (i & 3)] / 16 - 0.5
        // Perspective ray in camera space
        const ocx = u * 0.18,
          ocy = v * 0.18,
          ocz = camDist
        let dcx = u * 0.92,
          dcy = v * 0.92,
          dcz = -camDist
        const dl = 1 / hypot(dcx, dcy, dcz)
        dcx *= dl
        dcy *= dl
        dcz *= dl

        let bestFT = 1e9,
          fNx = 0,
          fNy = 0,
          fNz = 0,
          fK = 0,
          fIsTop = false,
          fLocalY = 0
        let bestBT = 1e9,
          bNx = 0,
          bNy = 0,
          bNz = 0,
          bIsTop = false,
          bLocalY = 0

        // --- Test lower cup (half = +1, M_bot) ---
        {
          const px = ocx - bCx,
            py = ocy - bCy,
            pz = ocz - bCz
          // Transform into local space (transpose of M_bot)
          const ox = M_bot[0] * px + M_bot[3] * py + M_bot[6] * pz
          const oy = M_bot[1] * px + M_bot[4] * py + M_bot[7] * pz
          const oz = M_bot[2] * px + M_bot[5] * py + M_bot[8] * pz
          const dx = M_bot[0] * dcx + M_bot[3] * dcy + M_bot[6] * dcz
          const dy = M_bot[1] * dcx + M_bot[4] * dcy + M_bot[7] * dcz
          const dz = M_bot[2] * dcx + M_bot[5] * dcy + M_bot[8] * dcz
          // Bounding sphere quick reject (sphere centered at (0, H*0.5, 0))
          const qy = oy - geom.h * 0.5
          const bb = ox * dx + qy * dy + oz * dz
          if (ox * ox + qy * qy + oz * oz - bb * bb < maxRad2) {
            intersectCup(ox, oy, oz, dx, dy, dz, hitB, geom)
            if (hitB[4] > 0 && hitB[0] < bestFT) {
              bestFT = hitB[0]
              fIsTop = false
              fK = hitB[4]
              const lnx = hitB[1],
                lny = hitB[2],
                lnz = hitB[3]
              fNx = M_bot[0] * lnx + M_bot[1] * lny + M_bot[2] * lnz
              fNy = M_bot[3] * lnx + M_bot[4] * lny + M_bot[5] * lnz
              fNz = M_bot[6] * lnx + M_bot[7] * lny + M_bot[8] * lnz
              fLocalY = oy + bestFT * dy
            }
            if (hitB[5] > 0 && hitB[5] < bestBT) {
              bestBT = hitB[5]
              bIsTop = false
              const lnx = hitB[6],
                lny = hitB[7],
                lnz = hitB[8]
              bNx = M_bot[0] * lnx + M_bot[1] * lny + M_bot[2] * lnz
              bNy = M_bot[3] * lnx + M_bot[4] * lny + M_bot[5] * lnz
              bNz = M_bot[6] * lnx + M_bot[7] * lny + M_bot[8] * lnz
              bLocalY = oy + bestBT * dy
            }
          }
        }

        // --- Test upper cap (half = -1, M_top, reuse intersectCup with negated y) ---
        {
          const px = ocx - tCx,
            py = ocy - tCy,
            pz = ocz - tCz
          const ox = M_top[0] * px + M_top[3] * py + M_top[6] * pz
          const oy = -(M_top[1] * px + M_top[4] * py + M_top[7] * pz)
          const oz = M_top[2] * px + M_top[5] * py + M_top[8] * pz
          const dx = M_top[0] * dcx + M_top[3] * dcy + M_top[6] * dcz
          const dy = -(M_top[1] * dcx + M_top[4] * dcy + M_top[7] * dcz)
          const dz = M_top[2] * dcx + M_top[5] * dcy + M_top[8] * dcz
          const qy = oy - geom.h * 0.5
          const bb = ox * dx + qy * dy + oz * dz
          if (ox * ox + qy * qy + oz * oz - bb * bb < maxRad2) {
            intersectCup(ox, oy, oz, dx, dy, dz, hitB, geom)
            if (hitB[4] > 0 && hitB[0] < bestFT) {
              bestFT = hitB[0]
              fIsTop = true
              fK = hitB[4]
              const lnx = hitB[1],
                lny = -hitB[2],
                lnz = hitB[3]
              fNx = M_top[0] * lnx + M_top[1] * lny + M_top[2] * lnz
              fNy = M_top[3] * lnx + M_top[4] * lny + M_top[5] * lnz
              fNz = M_top[6] * lnx + M_top[7] * lny + M_top[8] * lnz
              fLocalY = oy + bestFT * dy
            }
            if (hitB[5] > 0 && hitB[5] < bestBT) {
              bestBT = hitB[5]
              bIsTop = true
              const lnx = hitB[6],
                lny = -hitB[7],
                lnz = hitB[8]
              bNx = M_top[0] * lnx + M_top[1] * lny + M_top[2] * lnz
              bNy = M_top[3] * lnx + M_top[4] * lny + M_top[5] * lnz
              bNz = M_top[6] * lnx + M_top[7] * lny + M_top[8] * lnz
              bLocalY = oy + bestBT * dy
            }
          }
        }

        // Shade concave inner cavity (BACK layer — sits BEHIND falling fragments & living bird!)
        if (bestBT < 1e8) {
          // Flip normal inward for concave shading
          const inx = -bNx,
            iny = -bNy,
            inz = -bNz
          const ndl = max(0, inx * L_X + iny * L_Y + inz * L_Z)
          const depthShade = clamp(1 - (bLocalY / (geom.h + geom.r)) * 0.72)
          const cavityLit = clamp(
            0.12 + 0.48 * ndl * depthShade + (bIsTop ? 0.06 : fillLevel * 0.26 * (1 - depthShade * 0.4)),
          )
          const dithered = clamp(cavityLit + bayer * 0.2)
          if (usePaper) {
            // Deep cobalt-blue cavity so white bird & glyphs inside pop with crisp contrast
            const r = round(lerp(16, 66, dithered))
            const g = round(lerp(34, 108, dithered))
            const b = round(lerp(146, 248, dithered))
            bd[k] = r
            bd[k + 1] = g
            bd[k + 2] = b
            bd[k + 3] = round((bIsTop ? 226 : 214) * aScale)
          } else {
            const r = round(lerp(8, 30, dithered))
            const g = round(lerp(14, 58, dithered))
            const b = round(lerp(38, 178, dithered))
            const innerRimGlow = bLocalY < 0.09 ? 0.28 : 0
            bd[k] = min(255, round(r + innerRimGlow * 36))
            bd[k + 1] = min(255, round(g + innerRimGlow * 68))
            bd[k + 2] = min(255, round(b + innerRimGlow * 145))
            bd[k + 3] = round((bIsTop ? 232 : 220) * aScale)
          }
        }

        // Shade front translucent glass shell + crisp annular open-mouth rim (FRONT layer!)
        if (bestFT < 1e8) {
          const ndv = max(0, fNz)
          const ndl = max(0, fNx * L_X + fNy * L_Y + fNz * L_Z)
          const spec = pow(max(0, fNx * H_X + fNy * H_Y + fNz * H_Z), 15)
          const fresnel = pow(clamp(1 - ndv), 2.2)
          const isRim = fK === 2
          const isOutline = ndv < 0.26

          if (usePaper) {
            if (isRim) {
              fd[k] = 24
              fd[k + 1] = 26
              fd[k + 2] = 32
              fd[k + 3] = round(240 * aScale)
            } else if (isOutline) {
              fd[k] = 24
              fd[k + 1] = 44
              fd[k + 2] = 160
              fd[k + 3] = round(220 * aScale)
            } else {
              const shade = clamp(0.22 + 0.55 * ndl + 0.65 * spec + 0.25 * fresnel + bayer * 0.16)
              fd[k] = round(lerp(36, 195, shade))
              fd[k + 1] = round(lerp(79, 212, shade))
              fd[k + 2] = 255
              const baseA = fIsTop ? 74 + 78 * shade : 32 + 114 * fresnel + 96 * spec
              fd[k + 3] = round(clamp(baseA, 24, 192) * aScale)
            }
          } else {
            if (isRim) {
              const rimLit = clamp(0.78 + 0.22 * ndl + lockFlash * 0.22)
              fd[k] = round(lerp(212, 250, rimLit))
              fd[k + 1] = round(lerp(216, 250, rimLit))
              fd[k + 2] = round(lerp(224, 246, rimLit))
              fd[k + 3] = round(250 * aScale)
            } else if (isOutline) {
              const edgeLit = ndl > 0.32 || fresnel > 0.72
              if (edgeLit) {
                fd[k] = 244
                fd[k + 1] = 246
                fd[k + 2] = 252
                fd[k + 3] = round(240 * aScale)
              } else {
                fd[k] = 40
                fd[k + 1] = 70
                fd[k + 2] = 190
                fd[k + 3] = round(230 * aScale)
              }
            } else if (fIsTop) {
              const tone = clamp(
                0.32 + 0.46 * ndl + 0.78 * spec + 0.34 * fresnel + energy * 0.08 + lockFlash * 0.18,
              )
              const d = clamp(tone + bayer * 0.16)
              const crisp = d > 0.64
              fd[k] = crisp ? 248 : round(lerp(96, 204, d))
              fd[k + 1] = crisp ? 248 : round(lerp(112, 214, d))
              fd[k + 2] = crisp ? 246 : round(lerp(146, 242, d))
              const a = lerp(56, 222, clamp(fresnel * 0.85 + spec * 1.2 + ndl * 0.22 + (d > 0.76 ? 0.32 : 0)))
              fd[k + 3] = round(clamp(a, 56, 226) * aScale)
            } else {
              const tone = clamp(
                0.16 + 0.4 * ndl + 0.88 * spec + 0.48 * fresnel + fillLevel * 0.12 + lockFlash * 0.16,
              )
              const d = clamp(tone + bayer * 0.14)
              const hl = spec > 0.24 || fresnel > 0.68
              fd[k] = hl ? 248 : round(lerp(110, 212, d))
              fd[k + 1] = hl ? 248 : round(lerp(134, 224, d))
              fd[k + 2] = hl ? 246 : round(lerp(190, 255, d))
              const a = 26 + 186 * fresnel + 205 * spec + energy * 20 * d
              fd[k + 3] = round(clamp(a, 26, 230) * aScale)
            }
          }
        }
      }
    }
    capBackCtx.putImageData(capBackImg, 0, 0)
    capFrontCtx.putImageData(capFrontImg, 0, 0)
    return viewSpan
  }
  return { capBackCv, capFrontCv, renderCapsuleBuffers }
}

export function traceCapsuleInterior(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  drawSz: number,
  viewSpan: number,
  pose: CapsulePose,
  isOpen: boolean,
  geom: CapsuleGeom = DEFAULT_CAPSULE_GEOM,
) {
  const { M_mid, M_bot, sep } = pose
  const toScr = (lx: number, ly: number, lz: number, M: number[]) => {
    const p = projectPoint(lx, ly, lz, M, geom.camDist)
    return [cx + (p[0] / viewSpan) * (drawSz * 0.5), cy + (p[1] / viewSpan) * (drawSz * 0.5)]
  }
  ctx.beginPath()
  if (isOpen) {
    // Clip to lower hollow cup interior so rising ASCII fills ONLY the lower cup while falling in!
    const pts = []
    for (let i = 0; i <= 12; i++) {
      const th = (i / 12) * PI // bottom arc
      pts.push(toScr(geom.rIn * cos(th), geom.h + geom.rIn * sin(th) * 0.82, 0, M_bot))
    }
    for (let i = 12; i >= 0; i--) {
      const th = PI + (i / 12) * PI // mouth back rim ellipse
      pts.push(toScr(geom.rIn * cos(th), sep * 0.52 - 0.02, geom.rIn * sin(th) * 0.45, M_bot))
    }
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
    ctx.closePath()
  } else {
    // Closed capsule interior: sample silhouette around vertical capsule outline
    const steps = 28
    const halfH = geom.h,
      r = geom.rIn * 1.02
    for (let i = 0; i <= steps; i++) {
      const a = i / steps
      let lx, ly
      if (a < 0.25) {
        const th = PI * (a / 0.25)
        lx = r * cos(th)
        ly = halfH + r * sin(th)
      } else if (a < 0.5) {
        const u = (a - 0.25) / 0.25
        lx = -r
        ly = lerp(halfH, -halfH, u)
      } else if (a < 0.75) {
        const th = PI + PI * ((a - 0.5) / 0.25)
        lx = r * cos(th)
        ly = -halfH + r * sin(th)
      } else {
        const u = (a - 0.75) / 0.25
        lx = r
        ly = lerp(-halfH, halfH, u)
      }
      const p = toScr(lx, ly, 0, M_mid)
      if (i === 0) ctx.moveTo(p[0], p[1])
      else ctx.lineTo(p[0], p[1])
    }
    ctx.closePath()
  }
}

export function createPaperBackground(bg: CanvasRenderingContext2D, paperColor: string, dotColor: string) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 25
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = dotColor
  ctx.globalAlpha = 0.26
  for (const y of [6.25, 18.75]) {
    for (const x of [6.25, 18.75]) {
      ctx.beginPath()
      ctx.arc(x, y, 0.88, 0, TAU)
      ctx.fill()
    }
  }
  const dots = bg.createPattern(tile, 'repeat')
  return (height: number, panel?: { top: number; height: number }) => {
    bg.save()
    bg.fillStyle = paperColor
    bg.fillRect(0, 0, 390, height)
    if (dots) {
      bg.fillStyle = dots
      bg.fillRect(0, 0, 390, height)
    }
    if (panel) {
      bg.globalAlpha = 0.68
      bg.fillStyle = paperColor
      bg.fillRect(18, panel.top, 354, panel.height)
    }
    bg.restore()
  }
}
