import type { Scheduler } from './scheduler'

/**
 * Scene-to-Scene Transition Manager
 * Orchestrates smooth cross-fades and the Frosted Translucent Glass Veil
 * that shrouds the live Opening chat softly behind Scene 2.
 */
export class TransitionManager {
  private scenes: HTMLElement[]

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

  activateScene(index: number, keepChatBackdrop = false): void {
    if (keepChatBackdrop && index === 1 && this.scenes.length > 1) {
      const first = this.scenes[0]
      const second = this.scenes[1]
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
    this.scenes.forEach((el, i) => {
      el.classList.toggle('active', i === index)
    })
  }

  shroudChatIntoScene2(onEnterScene2: () => void): void {
    if (this.scenes.length < 2) return
    this.scenes[0].classList.add('as-backdrop')
    this.frostedVeil.classList.add('active')
    this.sched.later(() => {
      onEnterScene2()
    }, 1050)
  }
}
