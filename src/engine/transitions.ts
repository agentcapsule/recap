import type { Scheduler } from './scheduler'

/**
 * Directional Scene-to-Scene Transition Manager
 * Tracks forward/backward motion for tactile depth choreography and orchestrates
 * the live Frosted Translucent Obsidian Veil between Opening and Scene 2.
 */
export class TransitionManager {
  private scenes: HTMLElement[]
  private currentIdx = -1

  constructor(
    scenes: HTMLElement[],
    private readonly frostedVeil: HTMLElement,
    private readonly sched: Scheduler,
  ) {
    this.scenes = scenes
  }

  setScenes(scenes: HTMLElement[]): void {
    this.clearVeil()
    this.scenes = scenes
    this.currentIdx = -1
  }

  clearVeil(): void {
    this.frostedVeil.classList.remove('active')
    this.scenes[0]?.classList.remove('as-backdrop')
    const second = this.scenes[1]
    if (second) {
      second.classList.remove('surface-frosted-sheet')
      const baseSurface = second.dataset.surface || 'surface-obs'
      second.classList.add(baseSurface)
    }
  }

  private clearMotionClasses(el: HTMLElement): void {
    el.classList.remove('leaving-up', 'leaving-down', 'from-top', 'from-bottom')
  }

  activateScene(index: number, keepChatBackdrop = false): void {
    const prevIdx = this.currentIdx
    const isBackward = prevIdx >= 0 && index < prevIdx
    this.currentIdx = index

    if (keepChatBackdrop && index === 1 && this.scenes.length > 1) {
      const first = this.scenes[0]
      const second = this.scenes[1]
      this.clearMotionClasses(first)
      this.clearMotionClasses(second)
      first.classList.remove('active')
      first.classList.add('as-backdrop')
      this.frostedVeil.classList.add('active')
      const baseSurface = second.dataset.surface || 'surface-obs'
      second.classList.remove(baseSurface)
      second.classList.add('surface-frosted-sheet')
      this.scenes.forEach((el, i) => {
        if (i === 0) return
        el.classList.toggle('active', i === index)
      })
      return
    }

    this.clearVeil()
    const target = this.scenes[index]
    const prev = prevIdx >= 0 && prevIdx !== index ? this.scenes[prevIdx] : null

    this.scenes.forEach((el, i) => {
      if (i !== index && el !== prev) {
        el.classList.remove('active')
        this.clearMotionClasses(el)
      }
    })

    if (prev) {
      this.clearMotionClasses(prev)
      prev.classList.remove('active')
      if (!this.sched.reduced) {
        prev.classList.add(isBackward ? 'leaving-down' : 'leaving-up')
      }
    }

    if (target) {
      this.clearMotionClasses(target)
      if (!this.sched.reduced && prev) {
        target.classList.add(isBackward ? 'from-top' : 'from-bottom')
        void target.offsetWidth
      }
      target.classList.add('active')
      target.classList.remove('from-top', 'from-bottom')
    }
  }

  shroudChatIntoScene2(onEnterScene2: () => void): void {
    if (this.scenes.length < 2) return
    this.scenes[0].classList.add('as-backdrop')
    this.frostedVeil.classList.add('active')
    this.sched.later(() => {
      onEnterScene2()
    }, 880)
  }
}
