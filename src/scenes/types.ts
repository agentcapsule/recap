import type { Scheduler } from '../engine/scheduler'
import type { PointerChoreographer } from '../engine/pointer'
import type { TransitionManager } from '../engine/transitions'
import type { Capsule, ChapterType } from '../model'

export type SceneKind = 'opening' | ChapterType | 'letter' | 'seal'

export interface SceneContext {
  stage: HTMLElement
  sched: Scheduler
  pointer: PointerChoreographer
  transitions: TransitionManager
  capsule: Capsule
  isAutoDemo: () => boolean
  onBeatChange: (beat: number) => void
  onRequestScene: (idx: number, opts?: { keepChatBackdrop?: boolean }) => void
  onOpenDirectory: () => void
  onOpenPoster: (slideIndex: number) => void
}

export interface SceneController {
  readonly id: string
  readonly kind: SceneKind
  readonly navName: string
  readonly tag: string
  readonly dur: number
  readonly note: string
  readonly el: HTMLElement
  play(startBeat?: number): void
  refreshTheme?(): void
}
