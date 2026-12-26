export class Scheduler {
  private token = 0
  private timers: number[] = []
  private rafs: number[] = []
  readonly reduced: boolean

  constructor() {
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  get currentToken(): number {
    return this.token
  }

  clear(): void {
    this.token++
    this.timers.forEach((id) => window.clearTimeout(id))
    this.timers = []
    this.rafs.forEach((id) => window.cancelAnimationFrame(id))
    this.rafs = []
  }

  later(fn: () => void, ms: number): number {
    const tk = this.token
    const id = window.setTimeout(() => {
      if (tk === this.token) fn()
    }, this.reduced ? 0 : ms)
    this.timers.push(id)
    return id
  }

  trackRaf(id: number): void {
    this.rafs.push(id)
  }

  isAlive(tk: number): boolean {
    return tk === this.token
  }
}
