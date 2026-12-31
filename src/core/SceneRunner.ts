import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';
import { mapReportToSceneStory } from './StoryMapper';
import type { SceneActions, SceneContext, SceneDefinition, SurfaceMode } from './SceneTypes';

export interface LiveBirdSnapshot {
  stageX: number;
  stageY: number;
  stageScale: number;
  angle: number;
  wingPhase: number;
  alpha: number;
  useWhite: boolean;
  timestamp: number;
}

export interface SceneRunnerHooks {
  report: RecapReportV3;
  reducedMotion: boolean;
  sharedBirdAtlas: HTMLImageElement | HTMLCanvasElement;
  stackEl: HTMLElement;
  wingOffset: number;
  onSurfaceChange: (mode: SurfaceMode) => void;
  onPhaseChange?: (phase: string) => void;
  onRequestNav: (dir: 1 | -1) => void;
  replayNote?: SceneContext<SceneId>['replayNote'];
  onRestart?: (text: string, sealed: boolean) => void;
  onSavePng: (dataUrl: string, filename: string) => void;
  staticCapture?: boolean;
  onUserNoteChange?: (note: string, confirmed: boolean) => void;
  onOpenShareStudio?: (opts?: { note?: string; preferredScene?: SceneId }) => void;
}

function ensureSceneStyle(def: SceneDefinition<SceneId>): void {
  const id = `scene-css-${def.id}`;
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = def.css;
  document.head.appendChild(style);
}

export class SceneRunner<Id extends SceneId = SceneId> {
  readonly id: Id;
  readonly hostEl: HTMLElement;
  private readonly events = new AbortController();
  private readonly rafIds = new Set<number>();
  private readonly timeoutIds = new Set<number>();
  private phaseObserver: MutationObserver | null = null;
  private disposed = false;
  private reducedMotion: boolean;
  private suppressBird = false;
  private lastBird: LiveBirdSnapshot | null = null;
  private readonly actions: SceneActions;

  constructor(def: SceneDefinition<Id>, parentEl: HTMLElement, hooks: SceneRunnerHooks) {
    this.id = def.id;
    this.reducedMotion = hooks.staticCapture ? true : hooks.reducedMotion;
    const story = mapReportToSceneStory(def.id, hooks.report);
    if (!story) throw new Error(`Missing data for scene ${def.id}`);
    ensureSceneStyle(def);

    const host = document.createElement('div');
    host.className = hooks.staticCapture ? 'scene-host is-share-capture' : 'scene-host';
    host.dataset.sid = def.id;
    if (def.initialPhase) {
      host.setAttribute('data-phase', def.initialPhase);
    }
    host.innerHTML = def.html;
    parentEl.appendChild(host);
    this.hostEl = host;

    hooks.onSurfaceChange('paper');
    hooks.onPhaseChange?.(def.initialPhase);
    if (def.id === '01' || def.id === '10') {
      this.phaseObserver = new MutationObserver(() => {
        if (this.events.signal.aborted) return;
        hooks.onSurfaceChange('paper');
        hooks.onPhaseChange?.(host.dataset.phase ?? '');
      });
      this.phaseObserver.observe(host, { attributes: true, attributeFilter: ['data-phase'] });
    }

    try {
      this.actions = def.mount(this.context(hooks, story));
    } catch (error) {
      this.unmount();
      throw error;
    }
  }

  private context(hooks: SceneRunnerHooks, story: SceneContext<Id>['story']): SceneContext<Id> {
    const self = this;
    const host = this.hostEl;
    const { signal } = this.events;
    return {
      story,
      root: host,
      signal,
      get reducedMotion() { return self.reducedMotion; },
      atlas: hooks.sharedBirdAtlas,
      wingOffset: hooks.wingOffset,
      get disposed() { return self.disposed; },
      get suppressBird() { return self.suppressBird; },
      staticCapture: !!hooks.staticCapture,
      get width() { return host.clientWidth || hooks.stackEl.clientWidth || 390; },
      get height() { return host.clientHeight || hooks.stackEl.clientHeight || 844; },
      query<T extends Element>(selector: string) {
        const element = host.querySelector<T>(selector);
        if (!element) throw new Error(`Scene ${self.id}: missing element ${selector}`);
        return element;
      },
      on(target, type, listener, options) {
        if (hooks.staticCapture && (target === window || target === document)) return;
        const opts = typeof options === 'boolean' ? { capture: options } : options;
        target.addEventListener(type, listener as EventListener, { ...opts, signal });
      },
      requestAnimationFrame(cb) {
        if (self.disposed) return 0;
        const id = window.requestAnimationFrame(now => {
          self.rafIds.delete(id);
          if (!self.disposed) cb(now);
        });
        self.rafIds.add(id);
        return id;
      },
      cancelAnimationFrame(id) {
        if (self.rafIds.delete(id)) window.cancelAnimationFrame(id);
      },
      setTimeout(cb, delay) {
        if (self.disposed) return 0;
        const id = window.setTimeout(() => {
          self.timeoutIds.delete(id);
          if (!self.disposed) cb();
        }, delay);
        self.timeoutIds.add(id);
        return id;
      },
      clearTimeout(id) {
        if (self.timeoutIds.delete(id)) window.clearTimeout(id);
      },
      navigate(dir) {
        if (!signal.aborted && !hooks.staticCapture) hooks.onRequestNav(dir);
      },
      replayNote: hooks.replayNote,
      restartReport(text, sealed) {
        if (!signal.aborted && !hooks.staticCapture) hooks.onRestart?.(text, sealed);
      },
      savePng(dataUrl, filename) {
        if (!signal.aborted && !hooks.staticCapture) hooks.onSavePng(dataUrl, filename);
      },
      setUserNote(note, confirmed = false) {
        if (!signal.aborted && !hooks.staticCapture) hooks.onUserNoteChange?.(note, confirmed);
      },
      openShareStudio(opts) {
        if (!signal.aborted && !hooks.staticCapture) hooks.onOpenShareStudio?.(opts);
      },
      reportBird(cx, cy, scale, angle, adjT, alpha, useWhite) {
        if (signal.aborted) return;
        const skyEl = host.querySelector<HTMLCanvasElement>('#sky');
        const stackRect = hooks.stackEl.getBoundingClientRect();
        if (!skyEl || stackRect.width < 10) return;
        const skyRect = skyEl.getBoundingClientRect();
        if (skyRect.width < 10) return;

        const pxPerUnitScene = skyRect.width / 390;
        const pxPerUnitStage = stackRect.width / 390;
        const cssX = skyRect.left - stackRect.left + cx * pxPerUnitScene;
        const cssY = skyRect.top - stackRect.top + cy * pxPerUnitScene;

        self.lastBird = {
          stageX: cssX / pxPerUnitStage,
          stageY: cssY / pxPerUnitStage,
          stageScale: scale * (pxPerUnitScene / pxPerUnitStage),
          angle,
          wingPhase: adjT,
          alpha,
          useWhite,
          timestamp: performance.now(),
        };
      },
    };
  }

  /** Return live on-screen bird if it was actively drawn within the last 220ms and sits inside the frame. */
  getVisibleLiveBird(): LiveBirdSnapshot | null {
    const b = this.lastBird;
    if (!b) return null;
    const age = performance.now() - b.timestamp;
    if (!this.reducedMotion && age > 220) return null;
    if (b.alpha <= 0.06) return null;
    // Ignore bird if it already naturally exited off-screen right/left (e.g., 03/04/05/06/07 settled!)
    if (b.stageX < -24 || b.stageX > 410) return null;
    // Ignore white bird locked inside the closed 3D capsule on 01 / 10
    const phase = this.hostEl.getAttribute('data-phase') || '';
    if ((this.id === '01' || this.id === '10') && phase !== 'opened' && b.useWhite) {
      return null;
    }
    return b;
  }

  setReducedMotion(reduced: boolean): void {
    if (this.events.signal.aborted) return;
    this.reducedMotion = reduced;
    this.actions.onMotionChange?.();
  }

  /** Mark this scene as exiting so listeners and callbacks cannot interfere during cross-dissolve. */
  beginExit(): void {
    this.events.abort();
    this.hostEl.style.pointerEvents = 'none';
  }

  /** Suppress internal bird drawing and force 1 synchronous redraw so exit overlay has ZERO bird ghosting! */
  suppressBirdAndRedraw(): void {
    this.suppressBird = true;
    try {
      this.actions.redraw?.();
    } catch { /* ignore */ }
  }

  triggerAutoplayStep(): void {
    this.actions.autoplayStep?.();
  }

  step(dir: 1 | -1): boolean {
    if (this.events.signal.aborted || this.disposed) return false;
    return this.actions.step?.(dir) === true;
  }

  openWriteForNote(): void {
    this.actions.openWriteForNote?.();
  }

  getQAState(): Record<string, unknown> {
    return {
      ...(this.actions.getState?.() ?? {}),
      reducedMotion: this.reducedMotion,
      phaseAttr: this.hostEl.getAttribute('data-phase') || '',
      lastBird: this.lastBird,
    };
  }

  unmount(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.events.abort();
    this.phaseObserver?.disconnect();
    this.phaseObserver = null;
    for (const id of this.rafIds) window.cancelAnimationFrame(id);
    this.rafIds.clear();
    for (const id of this.timeoutIds) window.clearTimeout(id);
    this.timeoutIds.clear();
    this.hostEl.remove();
  }
}
