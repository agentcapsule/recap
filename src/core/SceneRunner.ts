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

    // Watch data-phase on 01 & 10 to sync dark obsidian vs paper white dock/stage surface!
    if (def.id === '01' || def.id === '10') {
      const syncPhase = () => {
        if (this.disposed) return;
        const p = host.getAttribute('data-phase') || '';
        hooks.onSurfaceChange(p === 'sealed' ? 'dark' : 'paper');
        hooks.onPhaseChange?.(p);
      };
      syncPhase();
      this.phaseObserver = new MutationObserver(syncPhase);
      this.phaseObserver.observe(host, { attributes: true, attributeFilter: ['data-phase'] });
    } else {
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
      set href(_v: string) { hooks.onRequestNav(1); },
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
            self.docListeners.push({ type, fn, opts });
            target.addEventListener(type, fn, opts);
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
              if (self.disposed) return;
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
      requestNav: (dir: 1 | -1) => hooks.onRequestNav(dir),
      registerActions: (acts: typeof self.actions) => {
        self.actions = acts;
      },
      reportBird: (cx: number, cy: number, scale: number, angle: number, adjT: number, alpha: number, useWhite: boolean) => {
        if (self.disposed) return;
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

  /** Suppress internal bird drawing and force 1 synchronous redraw so snapshot has ZERO bird ghosting! */
  suppressBirdAndRedraw(): void {
    this.suppressBird = true;
    try {
      this.actions.redraw?.();
    } catch { /* ignore */ }
  }

  /** Composite all visible <canvas> elements of this scene into a stage-sized offscreen bitmap for Block Slide-Fade! */
  captureCanvasSnapshot(dpr: number): HTMLCanvasElement | null {
    const stackRect = this.hooks.stackEl.getBoundingClientRect();
    if (stackRect.width < 10 || stackRect.height < 10) return null;
    const snap = document.createElement('canvas');
    snap.width = Math.max(1, Math.round(stackRect.width * dpr));
    snap.height = Math.max(1, Math.round(stackRect.height * dpr));
    const ctx = snap.getContext('2d');
    if (!ctx) return null;

    const canvases = Array.from(this.hostEl.querySelectorAll('canvas'));
    for (const cv of canvases) {
      if (cv.width === 0 || cv.height === 0) continue;
      const r = cv.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const dx = (r.left - stackRect.left) * dpr;
      const dy = (r.top - stackRect.top) * dpr;
      const dw = r.width * dpr;
      const dh = r.height * dpr;
      ctx.drawImage(cv, dx, dy, dw, dh);
      // Hide live canvas once captured so block-wipe cleanly replaces it!
      cv.style.opacity = '0';
    }
    return snap;
  }

  /** Stagger all top-level visible semantic DOM blocks to slide & fade out block-by-block! */
  staggerDomBlocksOut(dir: 1 | -1): void {
    const candidates = Array.from(
      this.hostEl.querySelectorAll<HTMLElement>(
        'h1, header, #browser-wrap, #note-wrap, #intro-stage, #project-bar, #deck, #axes, #chart, #clock-hint, #readout, #memory-box, #progress-wrap, #story-zone, #action-bar, #composer, #write-actions, #sealed-actions, #note-summary, #reading, #opened-actions, #open-btn, #open-hint, section, article, .unit, #actions, #toggle-view, #replay-unified, #replay'
      )
    );
    // Filter to distinct visible leaf-ish semantic blocks (don't double-animate parent AND child if parent is in list)
    const set = new Set(candidates);
    const filtered = candidates.filter(el => {
      if (el.hidden || getComputedStyle(el).display === 'none') return false;
      let p = el.parentElement;
      while (p && p !== this.hostEl) {
        if (set.has(p)) return false;
        p = p.parentElement;
      }
      return true;
    });

    // Sort top-to-bottom so blocks peel away sequentially from top to bottom
    filtered.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

    const slidePx = dir * 28;
    filtered.forEach((el, idx) => {
      const delayMs = Math.min(200, idx * 34);
      el.style.transition = `transform 250ms cubic-bezier(0.32, 0, 0.67, 0) ${delayMs}ms, opacity 240ms ease-out ${delayMs}ms`;
      el.style.transform = `translateX(${slidePx}px)`;
      el.style.opacity = '0';
    });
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
