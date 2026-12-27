import type { SceneKind } from '../scenes/types'

type Point = { x: number; y: number }
type Palette = readonly [string, string]

const coverPalette: Palette = ['#78f8da', '#689eff']
export const letterPalette: Palette = ['#f2c398', '#ba7867']
export const letterIntensity = .14
const portraitBase: Palette = ['#ffcd93', '#e883b4']
const personalityColors = {
  NT: ['#d7b3ff', '#9856ff'],
  NF: ['#92f3bc', '#28bb83'],
  SJ: ['#9dd8ff', '#4588f7'],
  SP: ['#ffe187', '#f9a736'],
} as const

export function portraitPalette(guess?: string): Palette {
  if (!guess || !/^[EI][NS][TF][JP]$/.test(guess)) return portraitBase
  if (guess[1] === 'N') return guess[2] === 'T' ? personalityColors.NT : personalityColors.NF
  return guess[3] === 'J' ? personalityColors.SJ : personalityColors.SP
}

const palettes: Record<SceneKind, Palette> = {
  opening: coverPalette,
  rhythm: ['#93ecc1', '#23cddd'],
  clock: ['#96baff', '#9277ff'],
  seasons: ['#eed184', '#e99a52'],
  phrases: ['#7ad6ff', '#82aaff'],
  deepest: ['#ffac87', '#fc737f'],
  change: ['#b9b7fd', '#71c4ef'],
  portrait: portraitBase,
  pushback: ['#ffab96', '#ec8266'],
  letter: letterPalette,
  seal: ['#aef6ea', '#759dcc'],
  topics: ['#9ae3e0', '#6fb3fa'],
  moments: ['#ffe3af', '#ffc46a'],
  trait: portraitBase,
  wish: ['#ffe6c4', '#eaa879'],
  unfinished: ['#c4cdfc', '#8f9cdf'],
}

type Field = {
  palette: Palette
  center: Point
  cover: number
  phase: number
  intensity: number
  pointer: Point
  pull: number
}

const { sin, cos } = Math

// Bend the existing filaments only. There is no separate cursor or click overlay.
export function drawSignalField(
  g: CanvasRenderingContext2D, w: number, h: number, time: number, field: Field,
) {
  const { palette, center, cover, phase, intensity, pointer, pull } = field
  const reach = Math.min(165, w * .44)
  const drift = time * .26 + phase + pull * (.55 * pointer.x / w + .3 * pointer.y / h)
  const height = Math.min(h, w * 2.4)
  const strength = cover + (1 - cover) * intensity
  g.clearRect(0, 0, w, h)
  g.save()
  g.globalCompositeOperation = 'lighter'

  // Two sheets of refracted light. Separate their folds as the reader opens.
  for (const top of [true, false]) {
    const tint = top ? palette[0] : palette[1]
    const tilt = top ? -1 : 1
    const base = top
      ? h * (.085 + .035 * sin(phase)) * (1 - cover) + center.y * cover
      : h * (.91 + .04 * cos(phase))
    const y0 = base + pull * (pointer.y / h - .5) * 42 * tilt
    const ink = g.createLinearGradient(0, 0, w, 0)
    ink.addColorStop(0, tint)
    ink.addColorStop(.22, palette[1])
    ink.addColorStop(.48, '#cbeaff')
    ink.addColorStop(.8, palette[0])
    ink.addColorStop(1, tint)
    g.strokeStyle = ink
    const lanes = top ? 58 : 38
    for (let j = 0; j <= lanes; j++) {
      const v = j / lanes
      const a = v - .5
      const edge = j === 0 || j === lanes
      g.beginPath()
      for (let i = 0; i <= 88; i++) {
        const u = i / 88
        const x = u * w
        const bend = u * 5.1 + .55 * sin(drift) + (top ? .3 : 3.4)
        const sweep = tilt * (u - .5) * (top ? .51 : .25)
        const fold = (.6 + a) * sin(bend + v * 1.7 + .45 * cos(drift * 1.3))
        let y = y0 + height * (sweep + .15 * a + .122 * fold + .026 * cos(bend * 2 + drift))
        const dx = (pointer.x - x) / reach
        const dy = (pointer.y - y) / reach
        const weight = Math.max(0, 1 - dx * dx - dy * dy)
        y += pull * reach * weight * weight * (.31 + .22 * a + .38 * dy)
        if (i === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }

      const shine = Math.pow(.5 + .5 * cos(v * 14 - drift * 1.5), 4)
      g.globalAlpha = strength * (top ? 1 : .62) * (edge ? .48 : .075 + .23 * shine)
      g.lineWidth = edge ? .95 : .52
      g.stroke()
      if (j % 3 === 0) {
        g.globalAlpha *= .15
        g.lineWidth = 11
        g.stroke()
      }
    }
  }

  // Keep luminous folds away from the engraving and long passages of text.
  g.globalCompositeOperation = 'destination-out'
  g.globalAlpha = 1
  const veil = g.createLinearGradient(0, 0, 0, h)
  veil.addColorStop(0, 'rgba(0,0,0,.2)')
  veil.addColorStop(.28, 'rgba(0,0,0,.72)')
  veil.addColorStop(.73, 'rgba(0,0,0,.82)')
  veil.addColorStop(1, 'rgba(0,0,0,.16)')
  g.fillStyle = veil
  g.globalAlpha = 1 - cover
  g.fillRect(0, 0, w, h)
  if (cover > .001) {
    g.translate(center.x, center.y)
    g.rotate(-24 * Math.PI / 180)
    const glass = g.createLinearGradient(-w * .39, 0, w * .39, 0)
    glass.addColorStop(0, 'transparent')
    glass.addColorStop(.26, '#000')
    glass.addColorStop(.74, '#000')
    glass.addColorStop(1, 'transparent')
    g.fillStyle = glass
    g.globalAlpha = .9 * cover
    g.fillRect(-w * .39, -h, w * .78, 2 * h)
  }
  g.restore()
}

export function createSignalField(canvas: HTMLCanvasElement, stage: HTMLElement, shell: HTMLElement) {
  const g = canvas.getContext('2d')!
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const field: Field = {
    palette: coverPalette, center: { x: 0, y: 0 }, phase: 0, cover: 1, intensity: .35,
    pointer: { x: 0, y: 0 }, pull: 0,
  }
  let w = 0, h = 0, frame = 0, last = 0, time = 0
  let phase = 0, cover = 1, active = false
  let point: Point | null = null

  function paint(now: number) {
    if (!active || document.hidden) return
    const dt = Math.min(.07, (now - last) / 1000)
    if (!motion.matches) frame = requestAnimationFrame(paint)
    if (dt < 1 / 32 && !motion.matches) return
    last = now
    const blend = motion.matches ? 1 : 1 - Math.exp(-dt * 5)
    field.cover += (cover - field.cover) * blend
    field.phase += (phase - field.phase) * blend
    field.pull += (Number(!!point) - field.pull) * blend
    if (point) {
      field.pointer.x += (point.x - field.pointer.x) * .4
      field.pointer.y += (point.y - field.pointer.y) * .4
    }
    time += motion.matches ? 0 : dt
    drawSignalField(g, w, h, time, field)
  }

  function refresh() {
    active = stage.classList.contains('cap-signal')
    cancelAnimationFrame(frame)
    if (!active || document.hidden || motion.matches) {
      point = null
      field.pull = 0
    }
    if (!active || document.hidden) return
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(devicePixelRatio, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
    const anchor = stage.querySelector<HTMLElement>('#heroCapAnchor')
    field.center.x = w / 2
    field.center.y = anchor ? anchor.offsetTop + anchor.offsetHeight / 2 : h * .4
    frame = requestAnimationFrame(paint)
  }

  function follow(e: PointerEvent) {
    if (!active || motion.matches || !e.isPrimary) return
    const rect = canvas.getBoundingClientRect()
    const x = (e.clientX - rect.left) * w / rect.width
    const y = (e.clientY - rect.top) * h / rect.height
    if (x < 0 || y < 0 || x > w || y > h) {
      point = null
      return
    }
    if (!point) field.pointer = { x, y }
    point = { x, y }
  }
  const release = () => { point = null }
  stage.addEventListener('pointermove', follow, { passive: true })
  stage.addEventListener('pointerdown', follow, { passive: true })
  stage.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') release() })
  stage.addEventListener('pointercancel', release)
  stage.addEventListener('pointerleave', release)
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', refresh)
  motion.addEventListener('change', refresh)
  new ResizeObserver(refresh).observe(stage)
  document.fonts.ready.then(refresh)

  return {
    refresh,
    setScene(kind: SceneKind, isCover: boolean, guess?: string) {
      const palette = kind === 'portrait' ? portraitPalette(guess) : palettes[kind]
      field.palette = palette
      shell.style.setProperty('--prism', palette[0])
      shell.style.setProperty('--glint', palette[1])
      phase = Object.keys(palettes).indexOf(kind) * .87
      cover = Number(isCover)
      if (!time) {
        field.phase = phase
        field.cover = cover
      }
      field.intensity = kind === 'letter' ? letterIntensity : .42
      refresh()
    },
  }
}
