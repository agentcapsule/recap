import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';
import { mapReportToSceneStory } from './StoryMapper';
import type { SurfaceMode } from './SceneTypes';

export interface CompiledSceneDef {
  id: string;
  initialPhase: string;
  css: string;
  html: string;
  run: (
    __win: unknown,
    document: unknown,
    __ctrl: unknown,
    requestAnimationFrame: typeof window.requestAnimationFrame,
    cancelAnimationFrame: typeof window.cancelAnimationFrame,
    setTimeout: typeof window.setTimeout,
    clearTimeout: typeof window.clearTimeout,
    setInterval: typeof window.setInterval,
    clearInterval: typeof window.clearInterval
  ) => void;
}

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
  sharedBirdAtlas: HTMLImageElement | HTMLCanvasElement;
  stackEl: HTMLElement;
  wingOffset: number;
  onSurfaceChange: (mode: SurfaceMode) => void;
  onPhaseChange?: (phase: string) => void;
  onRequestNav: (dir: 1 | -1) => void;
  onSavePng: (dataUrl: string, filename: string) => void;
  onUserInteract: () => void;
}

const injectedStyles = new Set<string>();

function ensureSceneStyle(def: CompiledSceneDef): void {
  if (injectedStyles.has(def.id)) return;
  injectedStyles.add(def.id);
  const st = document.createElement('style');
  st.id = `compiled-scene-css-${def.id}`;
  st.textContent = def.css;
  document.head.appendChild(st);
}

export class SceneRunner {
  readonly id: SceneId;
  readonly hostEl: HTMLElement;
  private hooks: SceneRunnerHooks;
  private disposed = false;
  private exiting = false;

  private rafIds = new Set<number>();
  private timeoutIds = new Set<number>();
  private intervalIds = new Set<number>();
  private winListeners: Array<{ type: string; fn: EventListenerOrEventListenerObject; opts?: boolean | AddEventListenerOptions }> = [];
  private docListeners: Array<{ type: string; fn: EventListenerOrEventListenerObject; opts?: boolean | AddEventListenerOptions }> = [];
  private phaseObserver: MutationObserver | null = null;

  private suppressBird = false;
  private lastBird: LiveBirdSnapshot | null = null;
  private actions: {
    redraw?: () => void;
    autoplayStep?: () => void;
    getState?: () => Record<string, unknown>;
  } = {};

  constructor(def: CompiledSceneDef, parentEl: HTMLElement, hooks: SceneRunnerHooks) {
    this.id = def.id as SceneId;
    this.hooks = hooks;
    ensureSceneStyle(def);

    const host = document.createElement('div');
    host.className = 'scene-host';
    host.dataset.sid = def.id;
    if (def.initialPhase) {
      host.setAttribute('data-phase', def.initialPhase);
    }
    host.innerHTML = def.html;
    parentEl.appendChild(host);
    this.hostEl = host;

    // Keep paper-white surface unified across all 10 screens while still reporting data-phase
    if (def.id === '01' || def.id === '10') {
      const syncPhase = () => {
        if (this.disposed || this.exiting) return;
        const p = host.getAttribute('data-phase') || '';
        hooks.onSurfaceChange('paper');
        hooks.onPhaseChange?.(p);
      };
      syncPhase();
      this.phaseObserver = new MutationObserver(syncPhase);
      this.phaseObserver.observe(host, { attributes: true, attributeFilter: ['data-phase'] });
    } else if (!this.exiting) {
      hooks.onSurfaceChange('paper');
      hooks.onPhaseChange?.('');
    }

    this.bootScript(def);
  }

  private bootScript(def: CompiledSceneDef): void {
    const host = this.hostEl;
    const hooks = this.hooks;
    const self = this;

    const trackedRaf = ((cb: FrameRequestCallback): number => {
      if (self.disposed) return 0;
      const id = window.requestAnimationFrame(now => {
        self.rafIds.delete(id);
        if (!self.disposed) cb(now);
      });
      self.rafIds.add(id);
      return id;
    }) as typeof window.requestAnimationFrame;

    const trackedCancelRaf = ((id: number): void => {
      self.rafIds.delete(id);
      window.cancelAnimationFrame(id);
    }) as typeof window.cancelAnimationFrame;

    const trackedSetTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]): number => {
      if (self.disposed) return 0;
      const id = window.setTimeout(() => {
        self.timeoutIds.delete(id);
        if (!self.disposed && typeof fn === 'function') fn(...args);
      }, ms);
      self.timeoutIds.add(id);
      return id;
    }) as typeof window.setTimeout;

    const trackedClearTimeout = ((id?: number): void => {
      if (id !== undefined) {
        self.timeoutIds.delete(id);
        window.clearTimeout(id);
      }
    }) as typeof window.clearTimeout;

    const trackedSetInterval = ((fn: TimerHandler, ms?: number, ...args: unknown[]): number => {
      if (self.disposed) return 0;
      const id = window.setInterval(() => {
        if (!self.disposed && typeof fn === 'function') fn(...args);
      }, ms);
      self.intervalIds.add(id);
      return id;
    }) as typeof window.setInterval;

    const trackedClearInterval = ((id?: number): void => {
      if (id !== undefined) {
        self.intervalIds.delete(id);
        window.clearInterval(id);
      }
    }) as typeof window.clearInterval;

    // Virtual location reflecting persona so any internal hash check stays consistent
    const virtualHash = hooks.report.id === 'azhou' ? '#azhou' : '';
    const virtualLocation = {
      get search() { return window.location.search; },
      get hash() { return virtualHash; },
      get href() { return window.location.href; },
      set href(_v: string) {
        if (!self.disposed && !self.exiting) hooks.onRequestNav(1);
      },
    };

    // Scoped document proxy: queries stay strictly inside host; createElement('a') intercepts PNG downloads!
    const docProxy = new Proxy(document, {
      get(target, prop) {
        if (prop === 'body' || prop === 'documentElement') return host;
        if (prop === 'querySelector') {
          return (sel: string) => {
            if (sel === 'body' || sel === 'html') return host;
            if (sel === '#meta-theme' || sel === 'meta[name="theme-color"]') {
              return document.querySelector('meta[name="theme-color"]') || document.createElement('meta');
            }
            return host.querySelector(sel);
          };
        }
        if (prop === 'querySelectorAll') {
          return (sel: string) => host.querySelectorAll(sel);
        }
        if (prop === 'getElementById') {
          return (id: string) => host.querySelector(`#${CSS.escape(id)}`);
        }
        if (prop === 'createElement') {
          return (tag: string, options?: ElementCreationOptions) => {
            const el = target.createElement(tag, options);
            if (tag.toLowerCase() === 'a') {
              const anchor = el as HTMLAnchorElement;
              const origClick = anchor.click.bind(anchor);
              anchor.click = () => {
                if (anchor.download && anchor.href.startsWith('data:image/png')) {
                  hooks.onSavePng(anchor.href, anchor.download);
                  return;
                }
                origClick();
              };
            }
            return el;
          };
        }
        if (prop === 'addEventListener') {
          return (type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
            const wrapped: EventListener = evt => {
              if (self.disposed || self.exiting) return;
              if (typeof fn === 'function') fn(evt);
              else fn.handleEvent(evt);
            };
            self.docListeners.push({ type, fn: wrapped, opts });
            target.addEventListener(type, wrapped, opts);
          };
        }
        if (prop === 'removeEventListener') {
          return (type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | EventListenerOptions) => {
            target.removeEventListener(type, fn, opts);
          };
        }
        const val = Reflect.get(target, prop);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    // Scoped window proxy: innerWidth / innerHeight reflect the safe-area-padded #viewport-stack!
    const localWinBag: Record<string | symbol, unknown> = {
      __SHARED_BIRD_ATLAS__: hooks.sharedBirdAtlas,
    };

    const winProxy = new Proxy(window, {
      get(target, prop) {
        if (prop in localWinBag) return localWinBag[prop];
        if (prop === 'innerWidth') return host.clientWidth || hooks.stackEl.clientWidth || 390;
        if (prop === 'innerHeight') return host.clientHeight || hooks.stackEl.clientHeight || 844;
        if (prop === 'location') return virtualLocation;
        if (prop === 'document') return docProxy;
        if (prop === 'requestAnimationFrame') return trackedRaf;
        if (prop === 'cancelAnimationFrame') return trackedCancelRaf;
        if (prop === 'setTimeout') return trackedSetTimeout;
        if (prop === 'clearTimeout') return trackedClearTimeout;
        if (prop === 'setInterval') return trackedSetInterval;
        if (prop === 'clearInterval') return trackedClearInterval;
        if (prop === 'addEventListener') {
          return (type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
            // Do NOT attach scene global keydown directly onto window if Director routes keys, OR guard when disposed
            const wrapped: EventListener = evt => {
              if (self.disposed || self.exiting) return;
              if (typeof fn === 'function') fn(evt);
              else fn.handleEvent(evt);
            };
            self.winListeners.push({ type, fn: wrapped, opts });
            target.addEventListener(type, wrapped, opts);
          };
        }
        if (prop === 'removeEventListener') {
          return (type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | EventListenerOptions) => {
            target.removeEventListener(type, fn, opts);
          };
        }
        const val = Reflect.get(target, prop);
        return typeof val === 'function' ? val.bind(target) : val;
      },
      set(_target, prop, value) {
        localWinBag[prop] = value;
        return true;
      },
      defineProperty(_target, prop, descriptor) {
        Object.defineProperty(localWinBag, prop, { ...descriptor, configurable: true });
        return true;
      },
      has(target, prop) {
        return prop in localWinBag || prop in target;
      },
    });

    const ctrl = {
      get wingOffset() {
        return hooks.wingOffset;
      },
      get suppressBird() {
        return self.suppressBird;
      },
      getStory: (sid: SceneId) => mapReportToSceneStory(sid, hooks.report),
      requestNav: (dir: 1 | -1) => {
        if (!self.disposed && !self.exiting) hooks.onRequestNav(dir);
      },
      registerActions: (acts: typeof self.actions) => {
        self.actions = acts;
      },
      reportBird: (cx: number, cy: number, scale: number, angle: number, adjT: number, alpha: number, useWhite: boolean) => {
        if (self.disposed || self.exiting) return;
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

    def.run(
      winProxy,
      docProxy,
      ctrl,
      trackedRaf,
      trackedCancelRaf,
      trackedSetTimeout,
      trackedClearTimeout,
      trackedSetInterval,
      trackedClearInterval
    );
  }

  /** Return live on-screen bird if it was actively drawn within the last 220ms and sits inside the frame. */
  getVisibleLiveBird(): LiveBirdSnapshot | null {
    const b = this.lastBird;
    if (!b) return null;
    const age = performance.now() - b.timestamp;
    const isReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isReduced && age > 220) return null;
    if (b.alpha <= 0.06) return null;
    // Ignore bird if it already naturally exited off-screen right/left (e.g., 03/04/05/06/07 settled!)
    if (b.stageX < -24 || b.stageX > 410) return null;
    // Ignore white bird locked inside the closed dark sealed 3D capsule on 01 / 10
    const phase = this.hostEl.getAttribute('data-phase') || '';
    if ((this.id === '01' || this.id === '10') && phase === 'sealed' && b.useWhite) {
      return null;
    }
    return b;
  }

  /** Mark this scene as exiting so listeners and callbacks cannot interfere during cross-dissolve. */
  beginExit(): void {
    this.exiting = true;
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

  getQAState(): Record<string, unknown> {
    return {
      ...(this.actions.getState?.() ?? {}),
      phaseAttr: this.hostEl.getAttribute('data-phase') || '',
      lastBird: this.lastBird,
    };
  }

  unmount(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.phaseObserver?.disconnect();
    this.phaseObserver = null;
    for (const id of this.rafIds) window.cancelAnimationFrame(id);
    this.rafIds.clear();
    for (const id of this.timeoutIds) window.clearTimeout(id);
    this.timeoutIds.clear();
    for (const id of this.intervalIds) window.clearInterval(id);
    this.intervalIds.clear();
    for (const l of this.winListeners) window.removeEventListener(l.type, l.fn, l.opts);
    this.winListeners = [];
    for (const l of this.docListeners) document.removeEventListener(l.type, l.fn, l.opts);
    this.docListeners = [];
    this.hostEl.remove();
  }
}
