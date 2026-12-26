import type { Scheduler } from './scheduler'

export type AtmosphereMode = 'obs' | 'night' | 'intimate' | 'ember' | 'warm' | 'dawn' | 'letter'

const GRID_BY_ATMO: Record<AtmosphereMode, 'full' | 'soft' | 'none'> = {
  obs: 'full',
  night: 'full',
  intimate: 'soft',
  ember: 'none',
  warm: 'none',
  dawn: 'none',
  letter: 'none',
}

/**
 * Directional Scene-to-Scene Transition Manager & Continuous 4-Act Atmosphere Controller
 * Cross-fades the shared darkroom light temperature & micro-dotgrid across scenes
 * while orchestrating directional depth motion and the Opening -> Scene 2 frosted veil.
 */
export class TransitionManager {
  private scenes: HTMLElement[]
  private currentIdx = -1
  private readonly atmoLayers: HTMLElement[]

  constructor(
    scenes: HTMLElement[],
    private readonly frostedVeil: HTMLElement,
    private readonly atmosphereEl: HTMLElement,
    private readonly dotgridEl: HTMLElement,
    private readonly sched: Scheduler,
  ) {
    this.scenes = scenes
    this.atmoLayers = [...atmosphereEl.querySelectorAll('.atmo-layer')] as HTMLElement[]
  }

  setScenes(scenes: HTMLElement[]): void {
    this.clearVeil()
    this.scenes = scenes
    this.currentIdx = -1
  }

  private syncAtmosphere(sceneEl: HTMLElement | undefined): void {
    const mode = ((sceneEl?.dataset.atmo as AtmosphereMode) || 'obs') as AtmosphereMode
    this.atmoLayers.forEach((layer) => {
      layer.classList.toggle('active', layer.classList.contains(`atmo-${mode}`))
    })
    this.dotgridEl.dataset.grid = GRID_BY_ATMO[mode] ?? 'full'
    this.atmosphereEl.dataset.mode = mode
  }

  clearVeil(): void {
    this.frostedVeil.classList.remove('active')
    this.scenes[0]?.classList.remove('as-backdrop')
    this.scenes[1]?.classList.remove('surface-frosted-sheet')
  }

  private clearMotionClasses(el: HTMLElement): void {
    el.classList.remove('leaving-up', 'leaving-down', 'from-top', 'from-bottom')
  }

  activateScene(index: number, keepChatBackdrop = false): void {
    const prevIdx = this.currentIdx
    const isBackward = prevIdx >= 0 && index < prevIdx
    this.currentIdx = index

    const target = this.scenes[index]
    this.syncAtmosphere(target)

    if (keepChatBackdrop && index === 1 && this.scenes.length > 1) {
      const first = this.scenes[0]
      const second = this.scenes[1]
      this.clearMotionClasses(first)
      this.clearMotionClasses(second)
      first.classList.remove('active')
      first.classList.add('as-backdrop')
      this.frostedVeil.classList.add('active')
      second.classList.add('surface-frosted-sheet')
      this.scenes.forEach((el, i) => {
        if (i === 0) return
        el.classList.toggle('active', i === index)
      })
      return
    }

    this.clearVeil()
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
