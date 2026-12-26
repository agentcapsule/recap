import type { Scheduler } from './scheduler'

export class PointerChoreographer {
  private pos = { x: 290, y: 540 }

  constructor(
    private readonly stage: HTMLElement,
    private readonly pointerEl: HTMLElement,
    private readonly rippleEl: HTMLElement,
    private readonly sched: Scheduler,
  ) {}

  coordsOf(el: Element, rx = 0.5, ry = 0.5): { x: number; y: number } {
    const sr = this.stage.getBoundingClientRect()
    const er = el.getBoundingClientRect()
    return {
      x: er.left - sr.left + er.width * rx,
      y: er.top - sr.top + er.height * ry,
    }
  }

  place(x: number, y: number, visible = false): void {
    this.pos = { x, y }
    this.pointerEl.style.transform = `translate(${x}px, ${y}px)`
    this.pointerEl.classList.toggle('visible', visible)
    this.pointerEl.classList.remove('dimmed', 'pressing')
  }

  hide(): void {
    this.pointerEl.classList.remove('visible', 'dimmed', 'pressing')
  }

  dim(): void {
    this.pointerEl.classList.add('dimmed')
  }

  moveTo(tx: number, ty: number, duration = 640, onDone?: () => void): void {
    const tk = this.sched.currentToken
    const sx = this.pos.x
    const sy = this.pos.y
    const cx = (sx + tx) / 2 + (ty > sy ? 28 : -24)
    const cy = (sy + ty) / 2 - 20
    const start = performance.now()

    this.pointerEl.classList.add('visible')
    this.pointerEl.classList.remove('dimmed')

    const step = (now: number) => {
      if (!this.sched.isAlive(tk)) return
      const t = this.sched.reduced ? 1 : Math.min(1, (now - start) / duration)
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      const inv = 1 - e
      const x = inv * inv * sx + 2 * inv * e * cx + e * e * tx
      const y = inv * inv * sy + 2 * inv * e * cy + e * e * ty
      this.pos = { x, y }
      this.pointerEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      if (t < 1) {
        this.sched.trackRaf(requestAnimationFrame(step))
      } else if (onDone) {
        onDone()
      }
    }
    this.sched.trackRaf(requestAnimationFrame(step))
  }

  click(darkRipple = false, onClick?: () => void): void {
    this.pointerEl.classList.add('pressing')
    this.rippleEl.className = 'click-ripple' + (darkRipple ? ' dark' : '')
    this.rippleEl.style.left = `${this.pos.x + 3}px`
    this.rippleEl.style.top = `${this.pos.y + 3}px`
    void this.rippleEl.offsetWidth
    this.rippleEl.classList.add('pop')
    if (onClick) onClick()
    this.sched.later(() => this.pointerEl.classList.remove('pressing'), 155)
  }
}
