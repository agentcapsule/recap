import { AH, AW, LETTERS as letters, TAU as tau, ease, hash, lerp } from '../../core/AsciiEffects'
import { paintBirdMask } from '../../core/BirdShape'
import type { SceneContext } from '../../core/SceneTypes'
import type { SceneId } from '../../data/adapter'

type FlightContext = Pick<SceneContext<SceneId>, 'atlas' | 'wingOffset' | 'reportBird' | 'suppressBird'>
type Cell = { x: number; y: number; key: number; band: number }
type Mark = (index: number, band: number, x: number, y: number, w: number, h: number, alpha: number) => void
const { sin, cos, min, max, floor } = Math
export const FLIGHT_PERIOD = 16

export function periodicBeat(time: number, beats: number) {
  const q = (time * tau) / FLIGHT_PERIOD
  return beats * q + 0.72 * sin(q * 3) + 0.35 * sin(5 * q)
}

function createMask() {
  return document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  index: number,
  band: number,
  x: number,
  y: number,
  w: number,
  h: number,
  a: number,
) {
  ctx.globalAlpha = min(1, a)
  ctx.drawImage(img, index * AW, band * AH, AW, AH, x - w * 0.5, y - h * 0.5, w, h)
}

export function createMark(sky: CanvasRenderingContext2D, atlas: CanvasImageSource): Mark {
  return (index, band, x, y, w, h, a) => drawGlyph(sky, atlas, index, band, x, y, w, h, a)
}

export function buildWhiteAtlas(atlas: HTMLImageElement | HTMLCanvasElement) {
  const cv = document.createElement('canvas')
  cv.width = atlas instanceof HTMLImageElement ? atlas.naturalWidth : atlas.width
  cv.height = atlas instanceof HTMLImageElement ? atlas.naturalHeight : atlas.height
  const cx = cv.getContext('2d')!
  cx.drawImage(atlas, 0, 0)
  cx.globalCompositeOperation = 'source-in'
  const g = cx.createLinearGradient(0, 0, 0, AH * 3)
  g.addColorStop(0, '#244fff')
  g.addColorStop(0.332, '#244fff')
  g.addColorStop(0.334, '#5c82ff')
  g.addColorStop(0.665, '#5c82ff')
  g.addColorStop(0.667, '#dce7ff')
  g.addColorStop(1, '#dce7ff')
  cx.fillStyle = g
  cx.fillRect(0, 0, cv.width, cv.height)
  cx.globalCompositeOperation = 'source-over'
  return cv
}

export function markOn(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  index: number,
  band: number,
  x: number,
  y: number,
  w: number,
  h: number,
  a: number,
) {
  if (a <= 0.004 || !img || index < 0) return
  drawGlyph(ctx, img, index, band, x, y, w, h, a)
}

// Reflection and the light capsule layer are drawn locally, but only the main flight drives the transition.
export function createFlight(
  scene: FlightContext,
  sky: CanvasRenderingContext2D,
  getHeight: () => number,
  capsule = false,
) {
  const pen = createMask()
  return function bird(
    cx: number,
    cy: number,
    scale: number,
    angle: number,
    time: number,
    alphaMul = 1,
    options: { reflection?: boolean; lightAtlas?: CanvasImageSource; target?: CanvasRenderingContext2D } = {},
  ) {
    const { reflection: flipY = false, lightAtlas, target = sky } = options
    const atlas = lightAtlas ?? scene.atlas
    const t = time + scene.wingOffset
    if (!flipY && alphaMul > 0.02) scene.reportBird(cx, cy, scale, angle, t, alphaMul, !!lightAtlas)
    if (scene.suppressBird && !flipY && !lightAtlas) return
    if (capsule && alphaMul <= 0.005) return
    const sample = pen.canvas
    const height = getHeight()
    const side = cos(angle),
      turn = sin(angle)
    const beat = 5.9 * t + 0.62 * sin(2.1 * t) + 0.18 * sin(4 * t)
    const flex = 0.055 + (0.59 - 0.28 * turn ** 2) * cos(beat)
    const tipFlex = 0.075 + (0.72 - 0.28 * turn ** 2) * cos(beat - 0.64)
    const bank = 0.61 * side + 0.27 * turn + 0.07 * cos(beat - 0.5)
    const sz = 0.94 + 2.1 * scale,
      sy = sz * 1.16
    const gw = Math.ceil((196 * scale) / sz),
      size = gw * 2
    if (sample.width !== size) {
      sample.width = sample.height = size
    } else {
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, size, size)
    }
    pen.setTransform(scale / sz, 0, 0, scale / sy, gw, gw)
    pen.rotate(angle)
    pen.scale(1 - 0.36 * turn ** 2, 1)
    paintBirdMask(pen, flex, tipFlex, bank, 6 * sin(beat - 0.5), 7 * cos(t * 1.4))
    const pixels = pen.getImageData(0, 0, size, size).data
    const margin = capsule ? sy : 0
    const dir = flipY ? -1 : 1
    for (let j = -gw; j < gw; j++) {
      const y = cy + dir * (j + 0.5) * sy * (flipY ? 0.56 : 1)
      if (y < -margin || y > height + margin) continue
      for (let i = -gw; i < gw; i++) {
        const offset = ((j + gw) * size + i + gw) * 4
        const a = pixels[offset + 3] / 255,
          shade = pixels[offset] / 255
        if (a < 0.055 || shade < 0.1) continue
        const x = cx + (i + 0.5) * sz
        if (x < -sz || x > 390 + sz) continue
        const seed = hash(i * 431 + j * 18911),
          inkVal = shade * (0.82 + 0.18 * seed) + 0.09 * cos(0.31 * i + 0.08 * j - 2 * t)
        const key = min(letters.length - 1, max(0, floor((inkVal * 0.73 + 0.32 * seed) * letters.length)))
        const band = inkVal > 0.73 ? 2 : inkVal < 0.45 ? 1 : 0
        const alpha = a * min(1, 0.1 + inkVal * 1.32) * alphaMul
        if (capsule && alpha <= 0.004) continue
        drawGlyph(target, atlas, key, band, x, y, sz * 1.25, sy * 1.34 * (flipY ? 0.7 : 1), alpha)
      }
    }
    target.globalAlpha = 1
  }
}

// Sampling for particle placement uses the local clock and never reports a live transition.
export function createSampledFlight(
  scene: FlightContext,
  sky: CanvasRenderingContext2D,
  getHeight: () => number,
  mark: Mark,
) {
  const pen = createMask()
  return function bird(
    cx: number,
    cy: number,
    scale: number,
    angle: number,
    time: number,
    opacity = 1,
    samples: Cell[] | null = null,
  ) {
    if (!samples) {
      time += scene.wingOffset
      if (opacity > 0.02) scene.reportBird(cx, cy, scale, angle, time, opacity, false)
      if (scene.suppressBird) return
    }
    const sample = pen.canvas
    const height = getHeight()
    const phase = (tau * time) / FLIGHT_PERIOD
    const beat = periodicBeat(time, 11)
    const flap = cos(beat),
      flex = 0.08 + (0.61 + 0.22 * cos(phase * 3)) * flap
    const tipFlex = 0.08 + (0.69 + 0.19 * cos(phase * 3)) * cos(beat - 0.63)
    const bank = 0.54 + 0.25 * sin(phase * 2) + 0.07 * cos(beat - 0.5) + 0.28 * sin(angle * angle * 0.85)
    const sz = lerp(2.05, 3.45, ease(0.22, 0.95, scale)),
      sy = sz * 1.16
    const gw = Math.ceil((196 * scale) / sz),
      gh = Math.ceil((164 * scale) / sy)
    const w2 = 2 * gw,
      h2 = 2 * gh
    if (sample.width !== w2 || sample.height !== h2) {
      sample.width = w2
      sample.height = h2
    } else {
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, w2, h2)
    }
    pen.setTransform(scale / sz, 0, 0, scale / sy, gw, gh)
    pen.rotate(angle)
    paintBirdMask(pen, flex, tipFlex, bank, 6 * sin(beat - 0.5), 7 * cos(phase * 4))
    const pixels = pen.getImageData(0, 0, w2, h2).data
    const timeStep = floor(time * 6)
    let offset = 0
    for (let j = -gh; j < gh; j++) {
      const y = cy + (j + 0.5) * sy
      if (!samples && (y < -sy || y > height + sy)) {
        offset += w2 * 4
        continue
      }
      for (let i = -gw; i < gw; i++, offset += 4) {
        const a = pixels[offset + 3]
        if (a < 18) continue
        const shade = pixels[offset] / 255
        if (shade < 0.1) continue
        const x = cx + (i + 0.5) * sz
        if (samples && (x < -60 || x > 450 || y < -40 || y > height + 40)) continue
        if (!samples && (x < -sz || x > 390 + sz)) continue
        const rand = hash(431 * i + j * 18911)
        const ink = shade * (0.78 + 0.22 * rand) + 0.09 * cos(0.26 * i + 0.08 * j - 2.5 * phase)
        const flicker = hash(53 * i + 926 * j + timeStep)
        const key = min(letters.length - 1, max(0, floor((ink * 0.78 + 0.24 * flicker) * letters.length)))
        const band = ink > 0.73 ? 2 : ink < 0.45 ? 1 : 0
        const alpha = (a / 255) * opacity * min(1, 0.06 + ink * 1.3)
        if (samples) {
          if (alpha > 0.4) samples.push({ x, y, key, band })
        } else if (alpha > 0.018) mark(key, band, x, y, sz * 1.25, sy * 1.32, alpha)
      }
    }
    sky.globalAlpha = 1
  }
}

// Grid-aligned sampling keeps the dots stationary while the silhouette moves over them.
export function createGridFlight(
  scene: FlightContext,
  getHeight: () => number,
  mark: Mark,
  { beats, cellSize, clipX }: { beats: number; cellSize: (scale: number) => number; clipX: boolean },
) {
  const pen = createMask()
  return function bird(
    cx: number,
    cy: number,
    scale: number,
    angle: number,
    time: number,
    id: number,
    opacity = 1,
    samples: Cell[] | null = null,
  ) {
    if (!samples) {
      time += scene.wingOffset
      if (opacity > 0.02) scene.reportBird(cx, cy, scale, angle, time, opacity, false)
      if (scene.suppressBird) return
    }
    const sample = pen.canvas
    const height = getHeight()
    const phase = (tau * time) / FLIGHT_PERIOD
    const beat = periodicBeat(time, beats)
    const flap = cos(beat),
      flex = 0.08 + (0.61 + 0.22 * cos(phase * 3)) * flap
    const tipFlex = 0.08 + (0.69 + 0.19 * cos(phase * 3)) * cos(beat - 0.63)
    const bank = 0.54 + 0.25 * sin(phase * 2) + 0.07 * cos(beat - 0.5) + 0.3 * sin(angle * angle * 0.85)
    const sz = cellSize(scale),
      sy = sz * 1.17
    const gw = Math.ceil((224 * scale) / sz),
      gh = Math.ceil((188 * scale) / sy)
    const gx = floor(cx / sz),
      gy = floor(cy / sy)
    if (sample.width !== 2 * gw || sample.height !== 2 * gh) {
      sample.width = 2 * gw
      sample.height = 2 * gh
    } else {
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, gw * 2, gh * 2)
    }
    pen.setTransform(scale / sz, 0, 0, scale / sy, gw + cx / sz - gx, gh + cy / sy - gy)
    pen.rotate(angle)
    paintBirdMask(pen, flex, tipFlex, bank, 6 * sin(beat - 0.5), 7 * cos(phase * 4 + id))
    const pixels = pen.getImageData(0, 0, 2 * gw, 2 * gh).data
    let offset = 0
    const margin = id === 0 ? 12 : 7
    const top = 1,
      bot = height - 1

    for (let j = -gh; j < gh; j++) {
      for (let i = -gw; i < gw; i++, offset += 4) {
        const a = pixels[offset + 3] / 255,
          shade = pixels[offset] / 255
        if (a < 0.07 || shade < 0.1) continue
        const x = (gx + i + 0.5) * sz,
          y = (gy + j + 0.5) * sy
        if (clipX && (x < -sz || x > 390 + sz)) continue
        const rand = hash(401 * (gx + i) + (gy + j) * 19087 + id * 97)
        const ink = shade * (0.76 + 0.23 * rand) + 0.1 * cos(0.09 * x + 0.04 * y - 3 * phase)
        const flicker = hash(53 * (gx + i) + 926 * (gy + j) + floor((time * 3 + rand) % (FLIGHT_PERIOD * 3)))
        const key = min(letters.length - 1, max(0, floor((ink * 0.78 + 0.27 * flicker) * letters.length)))
        const band = ink > 0.73 ? 2 : ink < 0.45 ? 1 : 0
        const alpha =
          a * opacity * min(1, 0.02 + ink * 1.32) * ease(top, top + margin, y) * ease(bot, bot - margin, y)
        if (samples) {
          if (alpha > 0.42) samples.push({ x, y, key, band })
        } else if (alpha > 0.015) mark(key, band, x, y, sz * 1.24, sy * 1.31, alpha)
      }
    }
  }
}
