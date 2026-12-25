import * as T from 'three'
import { gsap } from 'gsap'
import glass from './glass.frag?raw'
import floor from './floor.frag?raw'
import type { Capsule } from './model'

type Pose = {
  x: number
  y: number
  width: number
  tilt: number
  gap: number
  spin: number
  progress: number
}
const glVert = `
varying vec3 vLocal;
varying vec3 vNorm;
varying vec3 vSurface;
void main(){
  vLocal=position;
  vSurface=normal;
  vNorm=normalMatrix*normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const flatVert = 'void main(){gl_Position=vec4(position.xy,.999,1.);}'
const still = matchMedia('(prefers-reduced-motion: reduce)')
const poses: Record<string, number[]> = {
  cover: [0.48, 0, 0.02],
  overview: [0.11, 0, 0.29],
  timeline: [0.23, 0, 0.07],
  comparison: [0.02, 0.29, 0.14],
  quote: [0.38, 0, 0.12],
  conversation: [-0.21, 0, 0.3],
  narrative: [0.25, 0, -0.06],
  letter: [0.43, 0, 0],
  finale: [0.44, 0, 0],
}

function half(side: number) {
  const rings = [
    new T.Vector2(0, 0.014),
    new T.Vector2(0.523, 0.014),
    new T.Vector2(0.553, 0.019),
    new T.Vector2(0.562, 0.032),
    new T.Vector2(0.564, 0.047),
    new T.Vector2(0.558, 0.068),
    new T.Vector2(0.56, 0.091),
  ]
  for (let i = 0; i <= 48; i++) {
    const a = (i * Math.PI) / 96
    rings.push(new T.Vector2(0.56 * Math.cos(a), 0.93 + 0.56 * Math.sin(a)))
  }
  return new T.LatheGeometry(rings, 96).rotateZ((-side * Math.PI) / 2)
}
function label() {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold 108px Helvetica, Arial'
  g.fillText('CAPSULE', 384, 132)
  return new T.CanvasTexture(c)
}
export class Studio {
  private r = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 9000)
  private group = new T.Group()
  private pose: Pose = { x: 0, y: 0, width: 0, tilt: 0.48, gap: 0, spin: 0, progress: 0 }
  private env = {
    res: { value: new T.Vector2() },
    origin: { value: new T.Vector2() },
    span: { value: 1 },
    shadow: { value: 1 },
  }
  private common = {
    markings: { value: label() },
    time: { value: 0 },
    seed: { value: 0 },
    progress: { value: 0 },
    tint: { value: new T.Vector3(0.05, 0.33, 1) },
  }
  private last = 0
  private t = 0
  private w = 1
  private h = 1
  private angle = 0
  private target = 0
  private moving = false
  private cachedId = 0

  constructor(el: HTMLElement) {
    el.append(this.r.domElement)
    this.camera.position.z = 3100
    const base = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        vertexShader: flatVert,
        fragmentShader: floor,
        uniforms: this.env,
        depthWrite: false,
        depthTest: false,
      }),
    )
    base.renderOrder = -1
    base.frustumCulled = false
    this.scene.add(base, this.group)
    for (const sign of [-1, 1]) {
      const mat = new T.ShaderMaterial({
        fragmentShader: glass,
        vertexShader: glVert,
        uniforms: { ...this.common, side: { value: sign } },
      })
      this.group.add(new T.Mesh(half(sign), mat))
    }
    this.r.domElement.addEventListener('webglcontextrestored', () => this.schedule())
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.schedule()
    })
    still.addEventListener('change', () => this.schedule())
  }
  configure(data: Capsule) {
    this.common.seed.value = ((data.appearance?.seed ?? data.year) % 1707) * 0.031
    const v = this.common.tint.value
    switch (data.appearance?.accent) {
      case 'jade':
        v.set(0.01, 0.66, 0.53)
        break
      case 'amber':
        v.set(0.99, 0.47, 0.11)
        break
      default:
        v.set(0.02, 0.27, 1)
    }
  }
  private resize(w: number, h: number, ratio: number) {
    this.w = w
    this.h = h
    this.r.setPixelRatio(ratio)
    this.r.setSize(w, h, false)
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    this.camera.updateProjectionMatrix()
    this.r.getDrawingBufferSize(this.env.res.value)
  }
  position(slot: HTMLElement, kind: string, fraction: number, immediate: boolean) {
    const rect = slot.getBoundingClientRect()
    const parent = this.r.domElement.parentElement!
    const w = parent.clientWidth,
      h = parent.clientHeight
    if (w !== this.w || h !== this.h)
      this.resize(w, h, Math.min(devicePixelRatio, 1.65, 1600 / Math.max(w, h)))
    const [tilt, gap, spin] = poses[kind] ?? poses.cover
    const width = Math.max(
      1,
      Math.min(
        rect.width / (0.64 * Math.cos(tilt) + 0.39 + gap * 0.67),
        rect.height / (0.43 + (0.63 + gap * 0.67) * Math.abs(Math.sin(tilt))),
      ),
    )
    const next = {
      x: rect.left + rect.width / 2 - w / 2,
      y: h / 2 - rect.top - rect.height / 2,
      width,
      tilt,
      gap,
      spin,
      progress: fraction,
    }
    this.target = 0
    gsap.killTweensOf(this.pose)
    this.moving = kind !== 'letter'
    if (immediate || still.matches || !this.pose.width) Object.assign(this.pose, next)
    else
      gsap.to(this.pose, {
        ...next,
        duration: 0.78,
        ease: 'power3.inOut',
        onUpdate: () => this.schedule(),
      })
    if (kind === 'conversation' && !immediate && !still.matches)
      gsap.fromTo(
        this,
        { wobble: 0 },
        { wobble: 1, duration: 0.93, onUpdate: () => this.schedule() },
      )
    this.schedule()
  }
  wobble = 0
  rotate(dx: number) {
    this.target += dx * 0.014
    this.schedule()
  }
  private schedule = () => {
    if (!this.cachedId && !document.hidden) this.cachedId = requestAnimationFrame(this.frame)
  }
  private frame = (tick: number) => {
    this.cachedId = 0
    const live = !still.matches && this.moving
    if (tick - this.last > 31 || !live) {
      if (live) this.t += Math.min(0.05, (tick - this.last) * 0.001)
      this.last = tick
      this.angle += (this.target - this.angle) * (still.matches ? 1 : 0.21)
      this.draw(this.pose)
    }
    if (live || Math.abs(this.target - this.angle) > 0.001) this.schedule()
  }
  private draw(p: Pose, poster = false) {
    const ratio = this.r.getPixelRatio()
    const t = poster || still.matches ? 0 : this.t
    const offset = Math.sin(t * 1.2) * p.width * 0.012
    this.group.position.set(p.x, p.y + offset, 0)
    this.group.scale.setScalar(p.width / 2.98)
    const jiggle = poster ? 0 : Math.sin(this.wobble * Math.PI * 3) * (1 - this.wobble) * 0.28
    this.group.rotation.set(
      p.spin + Math.sin(t * 0.57) * 0.117,
      0.065 + Math.sin(t * 0.61) * 0.085 + (poster ? 0 : this.angle),
      p.tilt + jiggle + 0.028 * Math.sin(t * 0.87),
      'ZXY',
    )
    this.group.children[0].position.x = -p.gap
    this.group.children[1].position.x = p.gap
    this.common.time.value = t
    this.common.progress.value = p.progress
    this.env.origin.value.set(
      (p.x + this.w * 0.5) * ratio,
      (p.y + this.h * 0.5 - p.width * (0.25 + Math.abs(p.tilt) * 0.23)) * ratio,
    )
    this.env.span.value = Math.max(1, p.width * ratio)
    this.env.shadow.value = 0.78 - 0.15 * Math.sin(t * 1.2)
    this.r.render(this.scene, this.camera)
  }
  renderPoster(ctx: CanvasRenderingContext2D, w: number, h: number, quote: boolean) {
    const old = [this.w, this.h, this.r.getPixelRatio()] as const
    try {
      this.resize(w, h, 1)
      this.draw(
        {
          x: 0,
          y: quote ? 265 : 55,
          width: quote ? 508 : 887,
          tilt: 0.44,
          gap: 0,
          progress: 1,
          spin: 0,
        },
        true,
      )
      ctx.drawImage(this.r.domElement, 0, 0, w, h)
    } finally {
      this.resize(...old)
      this.draw(this.pose)
    }
  }
}
