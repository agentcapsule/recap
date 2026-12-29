import type { BirdActor, BirdAnchor } from './BirdActor';
import type { StageMetrics } from './Viewport';
import type { RecapReportV3 } from '../data/schema';

export type SurfaceMode = 'paper' | 'dark';

export interface SceneContext {
  report: RecapReportV3;
  bird: BirdActor;
  reducedMotion: boolean;
  /** Notify Director to flip shell/dock/meta-theme-color surface polarity. */
  setSurface(mode: SurfaceMode): void;
  /** Request navigation relative (+1 / -1) or to a specific scene ID. */
  navigate(dir: 1 | -1): void;
  /** Show ephemeral toast message. */
  toast(msg: string): void;
  /** Open platform-aware PNG share/save flow. */
  savePng(dataUrl: string, filename: string, title?: string): Promise<void>;
  /** Announce to screen readers. */
  announce(text: string): void;
  /** Stop global autoplay immediately when user interacts. */
  stopAutoplay(): void;
}

export interface Scene {
  readonly id: string;
  readonly title: string;
  readonly defaultSurface: SurfaceMode;
  mount(root: HTMLElement, ctx: SceneContext): void;
  layout(metrics: StageMetrics): void;
  /** Exact anchor the singleton bird flies to when entering this scene. */
  getEntryAnchor(metrics: StageMetrics): BirdAnchor;
  /** Optional hint anchor for special transition FX (e.g., waterY, browserRect, noteRect). */
  getTransitionMeta?(): Record<string, unknown>;
  /** Invoked once the singleton bird lands cleanly at getEntryAnchor(). */
  onBirdArrived(bird: BirdActor): void;
  /** Called every frame on the single unified RAF loop. */
  update(dt: number, sceneTime: number, bird: BirdActor, isTransitioning: boolean): void;
  /** Optional keyboard handler; return true if consumed. */
  onKey?(key: string): boolean;
  /** Optional autoplay sub-step trigger (e.g. 01 open, 06 advance, 07 swap, 10 seal). */
  getAutoplayDurationMs?(): number;
  triggerAutoplayAction?(): void;
  /** Expose state for automated QA verification. */
  getQAState?(): Record<string, unknown>;
  unmount(): void;
}
