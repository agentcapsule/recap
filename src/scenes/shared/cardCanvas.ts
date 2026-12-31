import { clamp, TAU } from '../../core/AsciiEffects'
import type { SceneContext } from '../../core/SceneTypes'

type Card = 'portrait' | 'letter'

/** Shared 390-unit paper, toolbar and action row; card contents use their own sizing rules. */
export function layoutCard(
  scene: SceneContext<'08' | '09'>,
  paper: CanvasRenderingContext2D,
  sky: CanvasRenderingContext2D,
  dotOpacity: number,
  posterHeight?: number,
) {
  const { width: w, height: h, query } = scene
  const ratio = Math.min(w / 390, h / (w / h > 2 / 3 ? 844 : 670))
  const height = posterHeight ?? Math.min(925, h / ratio)
  const comp = posterHeight ? 1 : clamp((844 - height) / 174)
  const isCompact = !posterHeight && height < 760
  const top = posterHeight ? 0 : Math.max(0, (h - height * ratio) / 2)
  query('main').style.cssText = `width:${390 * ratio}px;height:${height * ratio}px;margin-top:${top}px`
  const sheet = query('#sheet')
  sheet.style.cssText = `height:${height}px;transform:scale(${ratio})`
  sheet.classList.toggle('is-compact', isCompact)

  const d = Math.min(clamp(devicePixelRatio * ratio, 2, 2.5), 16000 / height)
  for (const ctx of [paper, sky]) {
    ctx.canvas.width = Math.round(390 * d)
    ctx.canvas.height = Math.round(height * d)
    ctx.canvas.style.height = height + 'px'
    ctx.setTransform(ctx.canvas.width / 390, 0, 0, ctx.canvas.height / height, 0, 0)
  }

  const headY = 48 - 16 * comp
  const headSize = 28 - 2.5 * comp
  const heading = query('#heading')
  heading.style.top = headY + 'px'
  heading.style.fontSize = headSize + 'px'
  query('#replay').style.top = headY - 6 + 'px'
  const btnTop = height - (isCompact ? 50 : 62)
  const actions = scene.root.querySelector<HTMLElement>('#actions')
  if (actions) actions.style.top = btnTop + 'px'

  paper.clearRect(0, 0, 390, height)
  paper.fillStyle = '#fafaf6'
  paper.fillRect(0, 0, 390, height)
  paper.fillStyle = '#414854'
  paper.globalAlpha = dotOpacity
  paper.beginPath()
  for (let y = 10; y < height; y += 12.5) {
    for (let x = 9; x < 390; x += 12.5) {
      paper.moveTo(x + 0.88, y)
      paper.arc(x, y, 0.88, 0, TAU)
    }
  }
  paper.fill()
  paper.globalAlpha = 1
  return { ratio, height, isCompact, headBottom: headY + headSize * 1.24, btnTop }
}

export function createCardExport(card: Card, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fafaf6'
  ctx.fillRect(0, 0, canvas.width, height)
  const { startX, startY, step, radius } =
    card === 'portrait'
      ? { startX: 26, startY: 28, step: 34, radius: 2.4 }
      : { startX: 22, startY: 22, step: 30, radius: 1.9 }
  ctx.fillStyle = card === 'portrait' ? '#414854' : 'rgba(65,72,84,.05)'
  ctx.globalAlpha = card === 'portrait' ? 0.055 : 1
  for (let y = startY; y < height; y += step) {
    for (let x = startX; x < canvas.width; x += step) {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, TAU)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1
  return ctx
}

const CAPSULE_PATH =
  'M-240 -229 A230 209 0 0 0 -240 189 H-48 C157 189 157 12 58 12 H-78 A32 32 0 0 1 -78 -52 H74 C240 -52 240 -229 42 -229Z'

export function drawCardLogo(ctx: CanvasRenderingContext2D, card: Card, x: number, y: number) {
  const scale = card === 'portrait' ? 0.045 : 0.042
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  if (card === 'portrait') ctx.rotate((-41 * Math.PI) / 180)
  else ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = '#181a20'
  ctx.lineWidth = 55
  const path = new Path2D(CAPSULE_PATH)
  ctx.stroke(path)
  if (card === 'letter') ctx.translate(152, -50)
  else ctx.strokeStyle = '#244fff'
  ctx.rotate(Math.PI)
  ctx.stroke(path)
  ctx.restore()
}
