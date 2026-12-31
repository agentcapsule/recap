import birdAtlasUrl from '../assets/bird-atlas.png';
import type { Track } from '../analytics';
import { BirdActor } from './BirdActor';
import { clamp, ease, easeIO, easeOutCubic } from './AsciiEffects';
import { SceneRunner, type LiveBirdSnapshot } from './SceneRunner';
import type { SceneRegistry, SurfaceMode } from './SceneTypes';
import { computeMetrics, DESKTOP_MIN_H, type StageMetrics } from './Viewport';
import { exportPngDataUrl } from './ShareExporter';
import { ShareStudio } from './ShareStudio';
import type { RecapReportV3 } from '../data/schema';
import { encodeV3ShareUrl, getSceneLabel, parseImportedJson, type SceneId } from '../data/adapter';

export interface DirectorOptions {
  report: RecapReportV3;
  track: Track;
  home: boolean;
  sample: boolean;
  sceneIds: SceneId[];
  scenes: SceneRegistry;
  onSwitchPersona: () => void;
  onImportReport: (report: RecapReportV3) => void;
}

interface SceneTransition {
  targetIdx: number;
  fromId: SceneId;
  toId: SceneId;
  dir: 1 | -1;
  outgoingRunner: SceneRunner | null;
  incomingRunner: SceneRunner | null;
  incomingReadyFrames: number;
  incomingFadeStart: number | null;
  exitingBird: LiveBirdSnapshot | null;
  elapsed: number;
  fadeOutDur: number;
  mountAt: number;
  fadeInDur: number;
  birdDur: number;
  keepAutoplay: boolean;
}

export class Director {
  private stageEl: HTMLElement;
  private stackEl: HTMLElement;
  private sceneLayer: HTMLElement;
  private fxCanvas: HTMLCanvasElement;
  private birdCanvas: HTMLCanvasElement;
  private fxCtx: CanvasRenderingContext2D;
  private birdCtx: CanvasRenderingContext2D;
  private swipeCueBtn: HTMLButtonElement;
  private shareEntryBtn: HTMLButtonElement;
  private creditsEntryBtn: HTMLButtonElement;
  private creditsDialog: HTMLDialogElement;
  private drawerEl: HTMLElement;
  private drawerTitleEl: HTMLElement;
  private chapterListEl: HTMLElement;
  private toastEl: HTMLElement;
  private liveEl: HTMLElement;
  private shareStudio: ShareStudio;
  private metaTheme: HTMLMetaElement | null;

  readonly bird = new BirdActor();
  private readonly home: boolean;
  private readonly track: Track;
  private report: RecapReportV3;
  private sceneIds: SceneId[];
  private scenes: SceneRegistry;
  private onSwitchPersona: () => void;
  private onImportReport: (r: RecapReportV3) => void;

  private metrics: StageMetrics | null = null;
  private currentIdx = 0;
  private activeRunner: SceneRunner | null = null;
  private activeTransition: SceneTransition | null = null;
  private visited = new Set<number>();
  private currentSurface: SurfaceMode = 'paper';
  private currentScenePhase = '';
  private drawerOpen = false;
  private userNote = '';
  private replayNote?: { text: string; sealed: boolean };
  private autoplayOn = false;
  private autoplayTimers: number[] = [];
  private toastTimer = 0;
  private wheelCooldown = 0;
  private swipeStart: { x: number; y: number; blocked: boolean } | null = null;
  private suppressClickUntil = 0;
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private reducedMotion = this.motion.matches;
  private globalWingClock = 0;
  private transitionCount = 0;

  private chapterBtns: HTMLButtonElement[] = [];
  private hostAbort = new AbortController();
  private raf = 0;
  private lastNow = 0;
  private running = false;

  constructor(opts: DirectorOptions) {
    this.home = opts.home;
    this.track = opts.track;
    this.report = opts.report;
    this.sceneIds = opts.sceneIds;
    this.scenes = opts.scenes;
    this.onSwitchPersona = opts.onSwitchPersona;
    this.onImportReport = opts.onImportReport;

    const get = <T extends Element>(s: string) => {
      const el = document.querySelector<T>(s);
      if (!el) throw new Error(`Missing host element ${s}`);
      return el;
    };

    this.stageEl = get('#stage');
    this.stageEl.toggleAttribute('data-sample', opts.sample);
    get('#report-edition').textContent = `${this.report.year} CAPSULE`;
    this.stackEl = get('#viewport-stack');
    this.sceneLayer = get('#scene-layer');
    this.fxCanvas = get('#transition-fx-layer');
    this.birdCanvas = get('#bird-layer');
    this.fxCtx = this.fxCanvas.getContext('2d')!;
    this.birdCtx = this.birdCanvas.getContext('2d')!;
    this.swipeCueBtn = get('#swipe-cue');
    this.shareEntryBtn = get('#share-entry');
    this.creditsEntryBtn = get('#credits-entry');
    this.creditsDialog = get('#credits-dialog');
    this.drawerEl = get('#chapter-drawer');
    this.drawerTitleEl = get('#drawer-title');
    this.chapterListEl = get('#chapter-list');
    this.toastEl = get('#toast');
    this.liveEl = get('#live');
    this.metaTheme = document.querySelector('meta[name="theme-color"]');
    this.shareStudio = new ShareStudio({
      signal: this.hostAbort.signal,
      getReport: () => this.report,
      getSceneIds: () => this.sceneIds,
      getScenes: () => this.scenes,
      getBirdAtlas: () => this.bird.blueAtlas,
      getUserNote: () => this.userNote,
      showToast: msg => this.toast(msg),
      onVisibilityChange: () => this.syncSwipeCue(),
      onExport: id => {
        if (id === '08') this.track('export_portrait');
        else if (id === '09') this.track('export_letter');
        else if (id === '10') this.track('export_seal');
        else this.track('export_other');
      },
    });

    this.bindHostEvents();
    this.bindViewportEvents();
    if (this.home) this.syncDock();
    else this.rebuildNav();
  }

  async boot(): Promise<void> {
    this.handleResize();
    const atlasPromise = this.bird.loadAtlas(birdAtlasUrl);
    const fontsPromise = Promise.race([
      document.fonts?.ready ?? Promise.resolve(),
      new Promise<void>(r => setTimeout(r, 1500)),
    ]);
    await Promise.all([atlasPromise, fontsPromise]);
    if (this.hostAbort.signal.aborted) return;

    document.title = `${this.report.year} 年度胶囊`;
    const rawHash = window.location.hash || '';
    const isPayloadHash = rawHash.startsWith('#v3:');
    const initHash = isPayloadHash ? '' : rawHash.replace('#', '');
    const startIdx = Math.max(0, this.sceneIds.findIndex(id => id === initHash));
    this.mountSceneAt(startIdx);
    if (this.home) return;
    this.exposeQA();
    this.startLoop();
  }

  private bindHostEvents(): void {
    const { signal } = this.hostAbort;
    this.swipeCueBtn.addEventListener('click', () => {
      this.stopAutoplay();
      this.navigateBy(1);
    }, { signal });
    this.shareEntryBtn.addEventListener('click', () => {
      this.openShareStudio(this.sceneIds[this.currentIdx]);
    }, { signal });
    this.creditsEntryBtn.addEventListener('click', () => {
      this.openCreditsDialog();
    }, { signal });
    this.creditsDialog.addEventListener('keydown', e => e.stopPropagation(), { signal });
    this.creditsDialog.addEventListener('wheel', e => e.stopPropagation(), { signal });
    this.creditsDialog.addEventListener('click', e => {
      if (e.target === this.creditsDialog) this.creditsDialog.close();
    }, { signal });
    document.getElementById('credits-close')?.addEventListener('click', () => this.creditsDialog.close(), { signal });
    document.getElementById('drawer-backdrop')?.addEventListener('click', () => this.closeDrawer(), { signal });
    document.getElementById('drawer-close')?.addEventListener('click', () => this.closeDrawer(), { signal });
    document.getElementById('btn-open-share')?.addEventListener('click', () => {
      this.closeDrawer();
      this.openShareStudio(this.sceneIds[this.currentIdx]);
    }, { signal });

    const personaBtn = document.getElementById('btn-toggle-persona');
    if (personaBtn) {
      personaBtn.textContent = this.report.id === 'azhou' ? '切换小满' : '切换阿周';
      personaBtn.addEventListener('click', () => {
        this.closeDrawer();
        this.onSwitchPersona();
      }, { signal });
    }

    const importBtn = document.getElementById('btn-import-json');
    const fileInput = document.getElementById('json-file-input') as HTMLInputElement | null;
    importBtn?.addEventListener('click', () => fileInput?.click(), { signal });
    fileInput?.addEventListener('change', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        if (signal.aborted) return;
        const parsed = parseImportedJson(text);
        this.closeDrawer();
        this.onImportReport(parsed);
        this.toast(`已导入 ${parsed.recipient} 的年度胶囊`);
      } catch {
        this.toast('导入失败，请选择有效的年度胶囊 JSON');
      } finally {
        fileInput.value = '';
      }
    }, { signal });

    if (this.home) return;

    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const payload = this.report.raw;
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `capsule-${this.report.year}-${this.report.slug}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.toast('已导出报告 JSON 备份');
    }, { signal });

    document.getElementById('btn-copy-link')?.addEventListener('click', async () => {
      const base = `${window.location.origin}${window.location.pathname}`;
      const shareUrl = encodeV3ShareUrl(this.report, base);
      try {
        await navigator.clipboard.writeText(shareUrl);
        this.toast('已复制个人胶囊链接');
      } catch {
        this.toast('请直接从地址栏复制链接');
      }
    }, { signal });

    // Vertical touch swipe navigation (block drag/input/scrollable containers so long letter scrolls cleanly)
    const SWIPE_BLOCK_SEL = 'dialog, [data-scrollable], [data-sid="01"] #capsule-hit, #chart, #composer, input, textarea, select';
    this.stackEl.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return;
      const target = e.target as HTMLElement | null;
      const blocked = !!target?.closest(SWIPE_BLOCK_SEL);
      this.swipeStart = { x: e.clientX, y: e.clientY, blocked };
      if (this.autoplayOn) this.stopAutoplay();
    }, { capture: true, passive: true, signal });
    this.stackEl.addEventListener('pointercancel', () => { this.swipeStart = null; }, { passive: true, signal });
    this.stackEl.addEventListener('pointerup', e => {
      if (!this.swipeStart || this.swipeStart.blocked || this.drawerOpen || this.shareStudio.isOpen()) {
        this.swipeStart = null;
        return;
      }
      const dx = e.clientX - this.swipeStart.x;
      const dy = e.clientY - this.swipeStart.y;
      this.swipeStart = null;
      if (Math.abs(dy) > 48 && Math.abs(dy) > 1.35 * Math.abs(dx)) {
        this.suppressClickUntil = performance.now() + 260;
        this.navigateBy(dy < 0 ? 1 : -1);
      }
    }, { passive: true, signal });
    this.stackEl.addEventListener('click', e => {
      if (performance.now() < this.suppressClickUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, { capture: true, signal });

    // Wheel navigation (yield to internal scrollable containers such as the long letter)
    this.stageEl.addEventListener('wheel', e => {
      if (this.drawerOpen || this.shareStudio.isOpen() || this.activeTransition) return;
      const scrollable = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-scrollable]');
      if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 1) return;
      const now = performance.now();
      if (now < this.wheelCooldown || Math.abs(e.deltaY) < 44) return;
      this.wheelCooldown = now + 760;
      this.stopAutoplay();
      this.navigateBy(e.deltaY > 0 ? 1 : -1);
    }, { passive: true, signal });

    // Host keyboard shortcuts (PageUp/PageDown/[ / ] / G / ArrowUp / ArrowDown except on 09)
    window.addEventListener('keydown', e => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (this.shareStudio.isOpen()) {
        e.stopImmediatePropagation();
        if (this.shareStudio.handleKey(e.key)) {
          e.preventDefault();
        }
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag && /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      if (e.key === 'Escape') {
        if (this.drawerOpen) { this.closeDrawer(); e.preventDefault(); return; }
        return;
      }
      if (e.key === 'g' || e.key === 'G' || e.key === 'm' || e.key === 'M') {
        this.toggleDrawer();
        e.preventDefault();
        return;
      }
      if (e.key === 'PageDown' || e.key === ']' || e.key === 'n' || e.key === 'N') {
        this.stopAutoplay();
        this.goToIdx(this.currentIdx + 1);
        e.preventDefault();
        return;
      }
      if (e.key === 'PageUp' || e.key === '[' || e.key === 'p' || e.key === 'P') {
        this.stopAutoplay();
        this.goToIdx(this.currentIdx - 1);
        e.preventDefault();
        return;
      }
      const curId = this.sceneIds[this.currentIdx];
      if (curId !== '09') {
        if (e.key === 'ArrowDown') {
          this.stopAutoplay();
          this.navigateBy(1);
          e.preventDefault();
        } else if (e.key === 'ArrowUp') {
          this.stopAutoplay();
          this.navigateBy(-1);
          e.preventDefault();
        }
      }
    }, { signal });
  }

  private bindViewportEvents(): void {
    const { signal } = this.hostAbort;
    window.addEventListener('resize', () => this.handleResize(), { signal });
    window.addEventListener('orientationchange', () => setTimeout(() => this.handleResize(), 120), { signal });
    document.addEventListener('focusin', () => {
      setTimeout(() => this.handleResize(), 60);
    }, { signal });
    document.addEventListener('focusout', () => {
      setTimeout(() => {
        try { window.scrollTo(0, 0); } catch { /* ignore */ }
        this.handleResize();
      }, 80);
    }, { signal });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.handleResize(), { signal });
      window.visualViewport.addEventListener('scroll', () => {
        try { window.scrollTo(0, 0); } catch { /* ignore */ }
      }, { signal });
    }
    this.motion.addEventListener('change', e => {
      this.reducedMotion = e.matches;
      this.activeRunner?.setReducedMotion(e.matches);
    }, { signal });
  }

  private rebuildNav(): void {
    this.chapterListEl.innerHTML = '';
    this.chapterBtns = [];
    const total = this.sceneIds.length;
    const totalStr = String(total).padStart(2, '0');
    this.drawerTitleEl.textContent = `CONTENTS · 01 — ${totalStr}`;

    this.sceneIds.forEach((id, idx) => {
      const label = getSceneLabel(id, this.report);
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-item';
      btn.innerHTML = `<span class="chapter-num">${id}</span><span class="chapter-title">${label}</span><span class="chapter-mark" aria-hidden="true"></span>`;
      btn.addEventListener('click', () => {
        this.closeDrawer();
        this.stopAutoplay();
        this.goToIdx(idx);
      });
      li.appendChild(btn);
      this.chapterListEl.appendChild(li);
      this.chapterBtns.push(btn);
    });
    this.syncDock();
  }

  private setSurface(mode: SurfaceMode): void {
    this.currentSurface = mode;
    this.stageEl.dataset.surface = mode;
    document.body.dataset.surface = mode;
    if (this.metaTheme) {
      this.metaTheme.setAttribute('content', mode === 'dark' ? '#14161b' : '#fafaf6');
    }
  }

  private syncSwipeCue(): void {
    const id = this.sceneIds[this.currentIdx] ?? '01';
    const isLast = this.currentIdx >= this.sceneIds.length - 1;
    const overlayActive = this.activeTransition !== null || this.drawerOpen || this.shareStudio.isOpen();
    const hideOnOpening = id === '01' && this.currentScenePhase !== 'opened';
    this.swipeCueBtn.hidden = overlayActive || isLast || hideOnOpening;
    this.shareEntryBtn.hidden = overlayActive || hideOnOpening;
    this.creditsEntryBtn.hidden = overlayActive || (!this.home && id !== '10');
  }

  private openCreditsDialog(): void {
    if (this.creditsDialog.open) return;
    this.stopAutoplay();
    this.creditsDialog.showModal();
    const body = this.creditsDialog.querySelector<HTMLElement>('.credits-body');
    if (body) body.scrollTop = 0;
  }

  private navigateBy(dir: 1 | -1): void {
    if (this.activeTransition) return;
    if (this.activeRunner?.step(dir)) return;
    this.goToIdx(this.currentIdx + dir);
  }

  private syncDock(): void {
    const id = this.sceneIds[this.currentIdx] ?? '01';
    this.chapterBtns.forEach((b, i) => {
      b.classList.toggle('is-current', i === this.currentIdx);
      if (i === this.currentIdx) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    this.stageEl.dataset.scene = this.home ? 'home' : id;
    this.syncSwipeCue();
  }

  private handleResize(): void {
    const m = computeMetrics(this.stageEl, this.stackEl, this.fxCanvas, this.birdCanvas);
    if (!m) return;
    this.metrics = m;
    this.bird.setLogicalH(m.logicalH);
    // Reserve the upper edge for the shared header and the lower edge for the swipe cue.
    if (m.isPortrait) {
      const topBuf = m.stackH < 680 ? 10 : 18;
      const bottomBuf = Math.max(m.safeBottomPx, 8) + 34;
      this.stackEl.style.removeProperty('--stage-fit');
      this.stackEl.style.setProperty('--header-top', `${Math.max(m.safeTopPx + 6, topBuf)}px`);
      this.sceneLayer.style.setProperty('--cover-top', `${Math.max(m.safeTopPx, 10)}px`);
      this.sceneLayer.style.setProperty('--safe-bottom-pad', `${bottomBuf}px`);
    } else {
      const scale = Math.min(1, m.fit);
      // Tighten header inset cleanly as desktop height compresses toward DESKTOP_MIN_H,
      // then scale all chrome proportionally alongside the stage once below DESKTOP_MIN_H.
      const baseTop = Math.round(10 + 8 * clamp((m.logicalH - DESKTOP_MIN_H) / 84));
      const topBuf = Math.max(4, Math.round(baseTop * scale));
      const coverTop = Math.max(3, Math.round(6 * scale));
      const bottomBuf = Math.max(13, Math.round(32 * scale));
      this.stackEl.style.setProperty('--stage-fit', scale.toFixed(4));
      this.stackEl.style.setProperty('--header-top', `${topBuf}px`);
      this.sceneLayer.style.setProperty('--cover-top', `${coverTop}px`);
      this.sceneLayer.style.setProperty('--safe-bottom-pad', `${bottomBuf}px`);
    }
  }

  private createSceneRunner(idx: number): SceneRunner {
    const id = this.sceneIds[idx] ?? '01';
    const def = this.scenes[id];
    const atlas = this.bird.blueAtlas;
    if (!atlas) throw new Error('Shared bird atlas not loaded');

    let runner: SceneRunner | null = null;
    runner = new SceneRunner(def, this.sceneLayer, {
      report: this.report,
      sharedBirdAtlas: atlas,
      reducedMotion: this.reducedMotion,
      stackEl: this.sceneLayer,
      wingOffset: this.globalWingClock,
      onSurfaceChange: mode => {
        if (!this.activeTransition || this.activeRunner === runner) {
          this.setSurface(mode);
        }
      },
      onPhaseChange: phase => {
        if (!this.activeTransition || this.activeRunner === runner) {
          this.currentScenePhase = phase;
          this.syncSwipeCue();
        }
      },
      onRequestNav: dir => {
        this.stopAutoplay();
        this.goToIdx(this.currentIdx + dir);
      },
      replayNote: id === '10' ? this.replayNote : undefined,
      onRestart: (text, sealed) => {
        this.replayNote = { text, sealed };
        this.goToIdx(0, { instant: true });
      },
      onSavePng: (dataUrl, filename) => {
        void exportPngDataUrl(dataUrl, filename, '保存纪念图片', {
          showToast: msg => this.toast(msg),
          openModal: () => this.openShareStudio(this.sceneIds[this.currentIdx]),
        });
      },
      onUserNoteChange: (note, confirmed) => {
        if (confirmed) this.track('seal');
        this.replayNote = undefined;
        this.userNote = note;
        this.shareStudio.invalidate();
      },
      onOpenShareStudio: opts => {
        if (typeof opts?.note === 'string') {
          this.userNote = opts.note;
        }
        this.openShareStudio(opts?.preferredScene ?? this.sceneIds[this.currentIdx]);
      },
    });

    this.liveEl.textContent = this.home ? '' : `${id} ${getSceneLabel(id, this.report)}`;
    if (!this.home && !this.visited.has(idx)) {
      if (!this.visited.size) this.track('report_open');
      this.visited.add(idx);
      this.track(`scene_${id}`);
    }
    return runner;
  }

  private syncChapterHash(id: SceneId): void {
    // A local import must never reload as a sample or put private data in the URL.
    const hash = window.location.hash;
    if (this.home || hash === '#import' || hash.startsWith('#v3:')) return;
    try { history.replaceState(null, '', `#${id}`); } catch { /* ignore */ }
  }

  private mountSceneAt(idx: number): void {
    this.activeRunner?.unmount();
    this.activeRunner = null;

    const id = this.sceneIds[idx] ?? '01';
    const def = this.scenes[id];
    this.currentIdx = idx;
    this.currentScenePhase = def.initialPhase || '';
    this.syncDock();
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
    this.syncChapterHash(id);

    this.activeRunner = this.createSceneRunner(idx);
  }

  goToIdx(targetIdx: number, opts: { keepAutoplay?: boolean; instant?: boolean } = {}): void {
    const idx = Math.max(0, Math.min(this.sceneIds.length - 1, targetIdx));
    if (this.activeTransition && !opts.instant) return;
    if (idx === this.currentIdx && !this.activeTransition) return;

    if (!opts.keepAutoplay) this.stopAutoplay();
    this.closeDrawer();
    this.clearAutoplayTimers();
    try { window.scrollTo(0, 0); } catch { /* ignore */ }

    if (opts.instant && this.activeTransition) {
      this.activeTransition.outgoingRunner?.unmount();
      if (this.activeTransition.incomingRunner && this.activeTransition.incomingRunner !== this.activeRunner) {
        this.activeTransition.incomingRunner.unmount();
      }
      this.activeTransition = null;
    }

    const m = this.metrics;
    const outgoing = this.activeRunner;
    const fromId = this.sceneIds[this.currentIdx];
    const toId = this.sceneIds[idx];
    const dir: 1 | -1 = idx >= this.currentIdx ? 1 : -1;

    if (!m || !outgoing || this.reducedMotion || opts.instant) {
      this.fxCtx.clearRect(0, 0, 390, m?.logicalH ?? 844);
      this.bird.state.alpha = 0;
      this.birdCtx.clearRect(0, 0, 390, m?.logicalH ?? 844);
      this.transitionCount++;
      this.mountSceneAt(idx);
      if (this.autoplayOn) this.scheduleCurrentAutoplay();
      return;
    }

    // 1. Keep unified paper-white surface immediately (anti-flash)
    this.setSurface('paper');

    // 2. Live-bird-only relay: ONLY fly out a bird if Scene A actually has one visible inside the frame!
    const liveBird = outgoing.getVisibleLiveBird();
    if (liveBird) {
      this.globalWingClock = liveBird.wingPhase;
      outgoing.suppressBirdAndRedraw();
    } else {
      this.bird.state.alpha = 0;
    }

    // 3. Freeze outgoing scene on top as a single cohesive GPU layer for soft dissolve
    outgoing.beginExit();
    outgoing.hostEl.style.zIndex = '2';
    outgoing.hostEl.style.opacity = '1';
    outgoing.hostEl.style.transform = 'scale(1)';

    // Clear FX layer (no matrix grid)
    this.fxCtx.clearRect(0, 0, 390, m.logicalH);

    // Update dock indicators & hash immediately for snappy feedback (preserve #v3: payload hashes)
    this.currentIdx = idx;
    this.currentScenePhase = this.scenes[toId]?.initialPhase || '';
    this.syncDock();
    this.syncChapterHash(toId);

    this.activeTransition = {
      targetIdx: idx,
      fromId,
      toId,
      dir,
      outgoingRunner: outgoing,
      incomingRunner: null,
      incomingReadyFrames: 0,
      incomingFadeStart: null,
      exitingBird: liveBird,
      elapsed: 0,
      fadeOutDur: 0.28,
      mountAt: 0.14,
      fadeInDur: 0.26,
      birdDur: 0.48,
      keepAutoplay: !!opts.keepAutoplay,
    };
    this.syncSwipeCue();
  }

  /**
   * Render "底色保持一致 + 整屏柔和淡出交叠 + 有鸟才接力起飞"
   * (Anti-flash unified paper surface + dual-slot soft cross-dissolve + live-bird-only relay).
   */
  private renderSceneTransition(tr: SceneTransition, dt: number, m: StageMetrics): void {
    tr.elapsed += dt;

    // 1. Outgoing soft dissolve (0 .. fadeOutDur)
    if (tr.outgoingRunner) {
      const outU = clamp(tr.elapsed / tr.fadeOutDur);
      const outEase = easeIO(outU);
      tr.outgoingRunner.hostEl.style.opacity = String(1 - outEase);
      const sc = 1 - 0.008 * outEase;
      tr.outgoingRunner.hostEl.style.transform = `scale(${sc.toFixed(4)})`;
      if (outU >= 1) {
        tr.outgoingRunner.unmount();
        tr.outgoingRunner = null;
      }
    }

    // 2. Pre-mount incoming scene underneath at t >= mountAt + 2-rAF first-frame ready gate
    if (!tr.incomingRunner && tr.elapsed >= tr.mountAt) {
      const incoming = this.createSceneRunner(tr.targetIdx);
      incoming.hostEl.style.zIndex = '1';
      incoming.hostEl.style.opacity = '0';
      incoming.hostEl.style.transform = 'translate3d(0, 6px, 0)';
      incoming.hostEl.style.pointerEvents = 'none';
      tr.incomingRunner = incoming;
      this.activeRunner = incoming;
    } else if (tr.incomingRunner) {
      if (tr.incomingFadeStart === null) {
        tr.incomingReadyFrames++;
        if (tr.incomingReadyFrames >= 2) {
          tr.incomingFadeStart = tr.elapsed;
        }
      } else {
        const inU = clamp((tr.elapsed - tr.incomingFadeStart) / tr.fadeInDur);
        const inEase = easeOutCubic(inU);
        tr.incomingRunner.hostEl.style.opacity = String(inEase);
        const dy = (1 - inEase) * 6;
        tr.incomingRunner.hostEl.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0)`;
      }
    }

    // 3. Live-bird-only relay exit (strictly NO fake bird when exitingBird is null)
    if (tr.exitingBird) {
      const b = tr.exitingBird;
      const bu = clamp(tr.elapsed / tr.birdDur);
      const eu = bu * bu * (1.45 - 0.45 * bu);
      const targetX = tr.dir === 1 ? 458 : -64;
      const bx = b.stageX + (targetX - b.stageX) * eu;
      const by = b.stageY - Math.sin(Math.PI * bu) * 26 - bu * 12;
      const targetScale = Math.max(b.stageScale, Math.min(0.56, b.stageScale + 0.28));
      const bsc = b.stageScale + (targetScale - b.stageScale) * ease(0, 0.75, bu);
      const targetAng = tr.dir === 1 ? -0.14 : Math.PI + 0.14;
      const bang = b.angle + (targetAng - b.angle) * ease(0, 0.55, bu);

      this.bird.state.x = bx;
      this.bird.state.y = by;
      this.bird.state.scale = bsc;
      this.bird.state.angle = bang;
      this.bird.state.wingPhase = this.globalWingClock;
      this.bird.state.alpha = b.alpha * (1 - ease(0.80, 1.0, bu));
      this.bird.state.colorMix = b.useWhite ? (1 - ease(0, 0.6, bu)) : 0;
    } else {
      this.bird.state.alpha = 0;
    }

    // 4. Completion
    const outDone = tr.outgoingRunner === null;
    const inDone = tr.incomingRunner !== null
      && tr.incomingFadeStart !== null
      && (tr.elapsed - tr.incomingFadeStart) >= tr.fadeInDur;
    const birdDone = !tr.exitingBird || tr.elapsed >= tr.birdDur;

    if (outDone && inDone && birdDone) {
      if (tr.incomingRunner) {
        tr.incomingRunner.hostEl.style.opacity = '';
        tr.incomingRunner.hostEl.style.transform = '';
        tr.incomingRunner.hostEl.style.zIndex = '';
        tr.incomingRunner.hostEl.style.pointerEvents = '';
      }
      this.activeTransition = null;
      this.currentScenePhase = tr.incomingRunner?.hostEl.getAttribute('data-phase') || '';
      this.bird.state.alpha = 0;
      this.birdCtx.clearRect(0, 0, 390, m.logicalH);
      this.transitionCount++;
      this.syncSwipeCue();
      if (this.autoplayOn || tr.keepAutoplay) {
        this.scheduleCurrentAutoplay();
      }
    }
  }

  private startLoop(): void {
    if (this.running) return;
    this.running = true;
    this.lastNow = performance.now();

    const tick = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
      this.lastNow = now;
      this.globalWingClock += dt;
      this.bird.beginFrame(dt);

      const m = this.metrics;
      if (this.activeTransition && m) {
        this.renderSceneTransition(this.activeTransition, dt, m);
        this.bird.renderGlobal(this.birdCtx);
      } else {
        this.bird.state.alpha = 0;
        if (m) this.birdCtx.clearRect(0, 0, 390, m.logicalH);
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  private openDrawer(): void {
    this.drawerOpen = true;
    this.drawerEl.hidden = false;
    this.syncSwipeCue();
  }
  private closeDrawer(): void {
    this.drawerOpen = false;
    this.drawerEl.hidden = true;
    this.syncSwipeCue();
  }
  private toggleDrawer(): void {
    if (this.drawerOpen) this.closeDrawer(); else this.openDrawer();
  }

  private openShareStudio(preferredScene?: SceneId): void {
    this.stopAutoplay();
    this.shareStudio.open({ preferredScene });
  }

  private toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('is-show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('is-show'), 2300);
    this.liveEl.textContent = msg;
  }

  private clearAutoplayTimers(): void {
    for (const id of this.autoplayTimers) clearTimeout(id);
    this.autoplayTimers = [];
  }

  private schedule(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      this.autoplayTimers = this.autoplayTimers.filter(t => t !== id);
      if (this.autoplayOn) fn();
    }, ms);
    this.autoplayTimers.push(id);
  }

  private startAutoplay(): void {
    this.autoplayOn = true;
    this.syncDock();
    this.scheduleCurrentAutoplay();
  }

  private stopAutoplay(): void {
    if (!this.autoplayOn) return;
    this.autoplayOn = false;
    this.clearAutoplayTimers();
    this.syncDock();
  }

  private scheduleCurrentAutoplay(): void {
    this.clearAutoplayTimers();
    if (!this.autoplayOn || !this.activeRunner) return;
    const id = this.sceneIds[this.currentIdx];
    const advance = () => {
      if (!this.autoplayOn) return;
      if (this.currentIdx < this.sceneIds.length - 1) {
        this.goToIdx(this.currentIdx + 1, { keepAutoplay: true });
      } else {
        this.stopAutoplay();
      }
    };

    if (id === '01') {
      this.schedule(2800, () => {
        this.activeRunner?.triggerAutoplayStep();
        this.schedule(2800, () => {
          this.activeRunner?.triggerAutoplayStep();
          this.schedule(7200, advance);
        });
      });
    } else if (id === '02') {
      this.schedule(4800, () => {
        this.activeRunner?.triggerAutoplayStep();
        this.schedule(6200, advance);
      });
    } else if (id === '06') {
      const stageCount = this.report.project?.stages.length ?? 3;
      const steps = Math.max(1, stageCount);
      const runStep = (left: number) => {
        if (left <= 0) {
          this.schedule(2400, advance);
          return;
        }
        this.schedule(2600, () => {
          this.activeRunner?.triggerAutoplayStep();
          runStep(left - 1);
        });
      };
      runStep(steps);
    } else if (id === '07') {
      this.schedule(3600, () => {
        this.activeRunner?.triggerAutoplayStep();
        this.schedule(3200, () => {
          this.activeRunner?.triggerAutoplayStep();
          this.schedule(3000, advance);
        });
      });
    } else if (id === '09') {
      this.schedule(7200, advance);
    } else if (id === '10') {
      this.schedule(2000, () => {
        this.activeRunner?.triggerAutoplayStep();
        this.schedule(5200, () => this.stopAutoplay());
      });
    } else {
      this.schedule(5600, advance);
    }
  }

  private exposeQA(): void {
    const win = window as unknown as { __recapQA?: unknown };
    win.__recapQA = {
      getState: () => ({
        currentId: this.sceneIds[this.currentIdx],
        currentIdx: this.currentIdx,
        sceneIds: [...this.sceneIds],
        surface: this.currentSurface,
        isTransitioning: this.activeTransition !== null,
        transitionCount: this.transitionCount,
        autoplay: this.autoplayOn,
        drawerOpen: this.drawerOpen,
        metrics: this.metrics,
        iframeCount: document.querySelectorAll('iframe').length,
        sceneHostCount: document.querySelectorAll('.scene-host').length,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        scene: this.activeRunner?.getQAState() ?? {},
      }),
      getBirdDiagnostics: () => ({
        ...this.bird.getDiagnostics(),
        globalWingClock: this.globalWingClock,
        sceneLiveBird: this.activeRunner?.getQAState()?.lastBird ?? null,
      }),
      goTo: (idOrIdx: string | number, opts?: { instant?: boolean }) => {
        const idx = typeof idOrIdx === 'number' ? idOrIdx : this.sceneIds.indexOf(idOrIdx as SceneId);
        if (idx >= 0) this.goToIdx(idx, opts);
      },
      step: (dir: 1 | -1) => this.navigateBy(dir),
      triggerSceneAction: () => this.activeRunner?.triggerAutoplayStep(),
      startAutoplay: () => this.startAutoplay(),
      openDrawer: () => this.openDrawer(),
      closeDrawer: () => this.closeDrawer(),
      openShareStudio: (opts?: { note?: string; preferredScene?: SceneId }) => {
        if (typeof opts?.note === 'string') this.userNote = opts.note;
        this.openShareStudio(opts?.preferredScene ?? this.sceneIds[this.currentIdx]);
      },
      closeShareStudio: () => this.shareStudio.close(),
      getShareState: () => this.shareStudio.getState(),
      selectShareCard: (id: SceneId) => this.shareStudio.selectScene(id),
    };
  }

  destroy(): void {
    this.running = false;
    this.hostAbort.abort();
    this.drawerEl.hidden = true;
    if (this.creditsDialog.open) this.creditsDialog.close();
    this.chapterListEl.replaceChildren();
    this.shareStudio.close();
    this.fxCtx.clearRect(0, 0, 390, 960);
    this.birdCtx.clearRect(0, 0, 390, 960);
    delete (window as { __recapQA?: unknown }).__recapQA;
    cancelAnimationFrame(this.raf);
    this.clearAutoplayTimers();
    this.activeRunner?.unmount();
    this.activeTransition?.outgoingRunner?.unmount();
    if (this.activeTransition?.incomingRunner && this.activeTransition.incomingRunner !== this.activeRunner) {
      this.activeTransition.incomingRunner.unmount();
    }
    this.activeTransition = null;
    this.sceneLayer.innerHTML = '';
  }
}
