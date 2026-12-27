import type { SceneKind } from '../scenes/types'

type Point = { x: number; y: number }
type Palette = readonly [string, string]

const coverPalette: Palette = ['#78f8da', '#689eff']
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
  letter: ['#f2c398', '#ba7867'],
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
  scale: number
  cover: number
  phase: number
  intensity: number
  pointer: Point
  pull: number
}

const { sin, cos } = Math

// Follow the physical outline of the cover capsule with offset glass edges.
function drawReflections(g: CanvasRenderingContext2D, w: number, time: number, field: Field) {
  const { center, scale, palette, pull, pointer, cover } = field
  g.save()
  g.translate(center.x, center.y)
  g.rotate(-24 * Math.PI / 180)
  g.scale(scale, scale)
  g.globalCompositeOperation = 'lighter'
  const parallax = pull * (pointer.x / w - .5)
  const shift = 50 * sin(time * .68) + 84 * parallax
  const edge = g.createLinearGradient(-150 + shift, -30, 150 + shift, 30)
  edge.addColorStop(0, palette[1] + '24')
  edge.addColorStop(.26, palette[1])
  edge.addColorStop(.41, '#f5ffff')
  edge.addColorStop(.58, palette[0] + '12')
  edge.addColorStop(.84, palette[0])
  edge.addColorStop(1, palette[0] + '20')
  g.strokeStyle = edge
  for (let i = 0; i < 8; i++) {
    const r = 64 + i * (3.7 + .85 * sin(time * .46 + i * .15))
    const len = 63 + r
    g.beginPath()
    g.roundRect(-len, -r, len * 2, r * 2, r)
    g.lineWidth = i === 0 ? 1.15 : .65
    g.globalAlpha = cover * (.46 - .05 * i)
    g.stroke()
    if (i === 1 || i === 6) {
      g.save()
      g.setLineDash([1, 5, 1, 5, 12, 52])
      g.lineDashOffset = (i === 1 ? -1 : 1) * (time * 15 + 28 * parallax)
      g.globalAlpha = cover * .95
      g.lineWidth = 1.45
      g.stroke()
      g.restore()
    }
  }
  g.restore()
}

// Bend the existing filaments only. There is no separate cursor or click overlay.
export function drawSignalField(
  g: CanvasRenderingContext2D, w: number, h: number, time: number, field: Field,
) {
  const { palette, center, cover, phase, intensity, pointer, pull } = field
  const reach = Math.min(165, w * .44)
  const drift = time * .26 + phase + pull * (.55 * pointer.x / w + .3 * pointer.y / h)
  const height = Math.min(h, w * 2.4)
  const strength = (cover + (1 - cover) * intensity) * (1 + pull * .16)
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
    ink.addColorStop(.48, '#ecfaff')
    ink.addColorStop(.8, palette[0])
    ink.addColorStop(1, tint)
    g.strokeStyle = ink
    const lanes = top ? 58 : 38
    const shimmer = g.createLinearGradient(0, 0, w, 0)
    shimmer.addColorStop(0, palette[1])
    shimmer.addColorStop(.36, '#f0fcff')
    shimmer.addColorStop(.7, palette[0])
    shimmer.addColorStop(1, '#ffffff')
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
        let y = y0 + height * (sweep + .19 * a + .137 * fold + .026 * cos(bend * 2 + drift))
        const dx = (pointer.x - x) / reach
        const dy = (pointer.y - y) / reach
        const weight = Math.max(0, 1 - dx * dx - dy * dy)
        y += pull * reach * weight * weight * (.36 + .35 * a + .38 * dy)
        if (i === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }

      const shine = Math.pow(.5 + .5 * cos(v * 14 - drift * 1.5), 4)
      const energy = strength * (top ? 1 : .78)
      g.globalAlpha = energy * (edge ? .62 : .085 + .29 * shine)
      g.lineWidth = edge ? .95 : .52
      g.stroke()
      if (j % 4 === 0) {
        g.globalAlpha *= .14
        g.lineWidth = 16
        g.stroke()
      }
      // Fine dashes move with the wave, at different depths and speeds.
      if (j % 3 === 0) {
        g.save()
        g.strokeStyle = shimmer
        g.lineCap = 'round'
        g.setLineDash([.5, 7, 1, 38 + j, 3 + 10 * shine, 73 + j])
        g.lineDashOffset = tilt * (time * (14 + 28 * v) + 211 * v + pull * 47)
        g.globalAlpha = energy * (.38 + .42 * shine)
        g.lineWidth = 1.1
        g.stroke()
        g.restore()
      }
    }
    // Wide diffusion confined to the curved folds rather than the whole page.
    g.save()
    g.globalAlpha = strength * .19
    g.strokeStyle = tint
    g.lineCap = 'round'
    for (const width of [12, 28, 58, 90]) {
      g.lineWidth = width
      g.globalAlpha *= .56
      g.stroke()
    }
    g.restore()
  }

  // Keep luminous folds away from the engraving and long passages of text.
  g.globalCompositeOperation = 'destination-out'
  g.globalAlpha = 1
  const veil = g.createLinearGradient(0, 0, 0, h)
  veil.addColorStop(0, 'rgba(0,0,0,.06)')
  veil.addColorStop(.28, 'rgba(0,0,0,.66)')
  veil.addColorStop(.73, 'rgba(0,0,0,.76)')
  veil.addColorStop(1, 'rgba(0,0,0,.16)')
  g.fillStyle = veil
  g.globalAlpha = 1 - cover
  g.fillRect(0, 0, w, h)
  if (cover > .001) {
    g.translate(center.x, center.y)
    g.rotate(-24 * Math.PI / 180)
    g.scale(field.scale, field.scale)
    g.fillStyle = '#000'
    g.globalAlpha = .96 * cover
    g.beginPath()
    g.roundRect(-121, -58, 242, 116, 58)
    g.fill()
  }
  g.restore()
  if (cover > .001) drawReflections(g, w, time, field)
}

export function createSignalField(canvas: HTMLCanvasElement, stage: HTMLElement, shell: HTMLElement) {
  const g = canvas.getContext('2d')!
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const field: Field = {
    palette: coverPalette, center: { x: 0, y: 0 }, scale: 1, phase: 0, cover: 1, intensity: .35,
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
    field.scale = (anchor?.offsetWidth || 320) / 320 * (window.innerWidth <= 350 ? .88 : 1)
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
      field.intensity = kind === 'letter' ? .18 : kind === 'portrait' ? .68 : .54
      refresh()
    },
  }
}
