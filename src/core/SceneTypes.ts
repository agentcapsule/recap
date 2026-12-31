import type { SceneId } from '../data/adapter';
import type { SceneStories } from './StoryMapper';

export type SurfaceMode = 'paper' | 'dark';

export interface SceneActions {
  onMotionChange?(): void;
  redraw?(): void;
  autoplayStep?(): void;
  /** Handle an internal forward (+1) or backward (-1) step; return true if consumed. */
  step?(dir: 1 | -1): boolean;
  openWriteForNote?(): void;
  getState?(): Record<string, unknown>;
}

export interface SceneDefinition<Id extends SceneId> {
  readonly id: Id;
  readonly initialPhase: string;
  readonly css: string;
  readonly html: string;
  mount(ctx: SceneContext<Id>): SceneActions;
}

export type SceneRegistry = { [Id in SceneId]: SceneDefinition<Id> };

type SceneEventMap = WindowEventMap & DocumentEventMap & HTMLElementEventMap;
export interface SceneContext<Id extends SceneId> {
  readonly story: NonNullable<SceneStories[Id]>;
  readonly root: HTMLElement;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  readonly signal: AbortSignal;
  readonly disposed: boolean;
  readonly atlas: HTMLImageElement | HTMLCanvasElement;
  readonly wingOffset: number;
  readonly suppressBird: boolean;
  readonly staticCapture: boolean;
  /** Look up a required element inside this instance, never the outgoing scene. */
  query<T extends Element = HTMLElement>(selector: string): T;
  on<K extends keyof SceneEventMap>(
    target: EventTarget,
    type: K,
    listener: (event: SceneEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions
  ): void;
  requestAnimationFrame(callback: FrameRequestCallback): number;
  cancelAnimationFrame(id: number): void;
  setTimeout(callback: () => void, delay?: number): number;
  clearTimeout(id: number): void;
  navigate(dir: 1 | -1): void;
  readonly replayNote?: { text: string; sealed: boolean };
  restartReport(text: string, sealed: boolean): void;
  savePng(dataUrl: string, filename: string): void;
  setUserNote(note: string, confirmed?: boolean): void;
  openShareStudio(opts?: { note?: string; preferredScene?: SceneId }): void;
  reportBird(cx: number, cy: number, scale: number, angle: number, phase: number, alpha: number, white: boolean): void;
}
