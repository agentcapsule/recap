import birdAtlasUrl from '../assets/bird-atlas.png';
import { BirdActor } from './BirdActor';
import { clamp, ease, easeIO } from './AsciiEffects';
import { SceneRunner, type CompiledSceneDef, type LiveBirdSnapshot } from './SceneRunner';
import type { SurfaceMode } from './SceneTypes';
import { computeMetrics, type StageMetrics } from './Viewport';
import { exportPngDataUrl } from './ShareExporter';
import type { RecapReportV3 } from '../data/schema';
import { encodeV2ShareUrl, getSceneLabel, parseImportedJson, type SceneId } from '../data/adapter';

export interface DirectorOptions {
  report: RecapReportV3;
  sceneIds: SceneId[];
  scenes: Record<SceneId, CompiledSceneDef>;
  onSwitchPersona: () => void;
  onImportReport: (report: RecapReportV3) => void;
}

interface ExitTransition {
  targetIdx: number;
  fromId: SceneId;
  toId: SceneId;
  dir: 1 | -1;
  outgoingRunner: SceneRunner;
  snapshot: HTMLCanvasElement | null;
  exitingBird: LiveBirdSnapshot | null;
  elapsed: number;
  duration: number;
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
  private drawerEl: HTMLElement;
  private drawerTitleEl: HTMLElement;
  private chapterListEl: HTMLElement;
  private toastEl: HTMLElement;
  private liveEl: HTMLElement;
  private shareModalEl: HTMLElement;
  private shareTitleEl: HTMLElement;
  private shareImgEl: HTMLImageElement;
  private shareDlEl: HTMLAnchorElement;
  private metaTheme: HTMLMetaElement | null;

  readonly bird = new BirdActor();
  private report: RecapReportV3;
  private sceneIds: SceneId[];
  private scenes: Record<SceneId, CompiledSceneDef>;
  private onSwitchPersona: () => void;
  private onImportReport: (r: RecapReportV3) => void;

  private metrics: StageMetrics | null = null;
  private currentIdx = 0;
  private activeRunner: SceneRunner | null = null;
  private exitTransition: ExitTransition | null = null;
  private visited = new Set<number>([0]);
  private currentSurface: SurfaceMode = 'dark';
  private currentScenePhase = '';
  private drawerOpen = false;
  private autoplayOn = false;
  private autoplayTimers: number[] = [];
  private toastTimer = 0;
  private wheelCooldown = 0;
  private swipeStart: { x: number; y: number; blocked: boolean } | null = null;
  private suppressClickUntil = 0;
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private globalWingClock = 0;
  private transitionCount = 0;

  private chapterBtns: HTMLButtonElement[] = [];
  private raf = 0;
  private lastNow = 0;
  private running = false;

  constructor(opts: DirectorOptions) {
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
    this.stackEl = get('#viewport-stack');
    this.sceneLayer = get('#scene-layer');
    this.fxCanvas = get('#transition-fx-layer');
    this.birdCanvas = get('#bird-layer');
    this.fxCtx = this.fxCanvas.getContext('2d')!;
    this.birdCtx = this.birdCanvas.getContext('2d')!;
    this.swipeCueBtn = get('#swipe-cue');
    this.drawerEl = get('#chapter-drawer');
    this.drawerTitleEl = get('#drawer-title');
    this.chapterListEl = get('#chapter-list');
    this.toastEl = get('#toast');
    this.liveEl = get('#live');
    this.shareModalEl = get('#share-modal');
    this.shareTitleEl = get('#share-title');
    this.shareImgEl = get('#share-img');
    this.shareDlEl = get('#share-dl');
    this.metaTheme = document.querySelector('meta[name="theme-color"]');

    this.bindHostEvents();
    this.rebuildNav();
  }

  async boot(): Promise<void> {
    this.handleResize();
    const atlasPromise = this.bird.loadAtlas(birdAtlasUrl);
    const fontsPromise = Promise.race([
      document.fonts?.ready ?? Promise.resolve(),
      new Promise<void>(r => setTimeout(r, 1500)),
    ]);
    await Promise.all([atlasPromise, fontsPromise]);

    const rawHash = window.location.hash || '';
    const isPayloadHash = rawHash.startsWith('#v2:') || rawHash.startsWith('#v3:');
    const initHash = isPayloadHash ? '' : rawHash.replace('#', '');
    const startIdx = Math.max(0, this.sceneIds.findIndex(id => id === initHash));
    this.mountSceneAt(startIdx);
    this.exposeQA();
    this.startLoop();
  }

  private bindHostEvents(): void {
    this.swipeCueBtn.addEventListener('click', () => {
      this.stopAutoplay();
      this.goToIdx(this.currentIdx + 1);
    });
    document.getElementById('drawer-backdrop')?.addEventListener('click', () => this.closeDrawer());
    document.getElementById('drawer-close')?.addEventListener('click', () => this.closeDrawer());
    document.getElementById('share-backdrop')?.addEventListener('click', () => this.closeShareModal());
    document.getElementById('share-close')?.addEventListener('click', () => this.closeShareModal());

    const personaBtn = document.getElementById('btn-toggle-persona');
    if (personaBtn) {
      personaBtn.textContent = this.report.id === 'azhou' ? '切换小满' : '切换阿周';
      personaBtn.addEventListener('click', () => {
        this.closeDrawer();
        this.onSwitchPersona();
      });
    }

    const importBtn = document.getElementById('btn-import-json');
    const fileInput = document.getElementById('json-file-input') as HTMLInputElement | null;
    importBtn?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        const parsed = parseImportedJson(text);
        this.closeDrawer();
        this.onImportReport(parsed);
        this.toast(`已导入 ${parsed.recipient} 的年度胶囊`);
      } catch (err) {
        this.toast(`导入失败：${(err as Error).message}`);
      } finally {
        fileInput.value = '';
      }
    });

    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const payload = this.report.rawV2 ?? this.report;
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
    });

    document.getElementById('btn-copy-link')?.addEventListener('click', async () => {
      const base = `${window.location.origin}${window.location.pathname}`;
      const shareUrl = encodeV2ShareUrl(this.report, base) ?? window.location.href;
      try {
        await navigator.clipboard.writeText(shareUrl);
        this.toast('已复制个人胶囊链接');
      } catch {
        this.toast('请直接从地址栏复制链接');
      }
    });

    // Vertical touch swipe navigation (only block true drag/input controls so users can swipe up freely)
    const SWIPE_BLOCK_SEL = '#capsule-hit, #chart, #composer, input, textarea, select';
    this.stackEl.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return;
      const target = e.target as HTMLElement | null;
      const blocked = !!target?.closest(SWIPE_BLOCK_SEL);
      this.swipeStart = { x: e.clientX, y: e.clientY, blocked };
      if (this.autoplayOn) this.stopAutoplay();
    }, { capture: true, passive: true });
    this.stackEl.addEventListener('pointercancel', () => { this.swipeStart = null; }, { passive: true });
    this.stackEl.addEventListener('pointerup', e => {
      if (!this.swipeStart || this.swipeStart.blocked || this.drawerOpen || !this.shareModalEl.hidden) {
        this.swipeStart = null;
        return;
      }
      const dx = e.clientX - this.swipeStart.x;
      const dy = e.clientY - this.swipeStart.y;
      this.swipeStart = null;
      if (Math.abs(dy) > 48 && Math.abs(dy) > 1.35 * Math.abs(dx)) {
        this.suppressClickUntil = performance.now() + 260;
        this.goToIdx(this.currentIdx + (dy < 0 ? 1 : -1));
      }
    }, { passive: true });
    this.stackEl.addEventListener('click', e => {
      if (performance.now() < this.suppressClickUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, { capture: true });

    // Wheel navigation
    this.stageEl.addEventListener('wheel', e => {
      if (this.drawerOpen || !this.shareModalEl.hidden || this.exitTransition) return;
      const now = performance.now();
      if (now < this.wheelCooldown || Math.abs(e.deltaY) < 44) return;
      this.wheelCooldown = now + 760;
      this.stopAutoplay();
      this.goToIdx(this.currentIdx + (e.deltaY > 0 ? 1 : -1));
    }, { passive: true });

    // Host keyboard shortcuts (PageUp/PageDown/[ / ] / G / ArrowUp / ArrowDown except on 07 where ArrowUp/Down swaps bubble)
    window.addEventListener('keydown', e => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag && /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;

      if (e.key === 'Escape') {
        if (!this.shareModalEl.hidden) { this.closeShareModal(); e.preventDefault(); return; }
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
      if (curId !== '07') {
        if (e.key === 'ArrowDown') {
          this.stopAutoplay();
          this.goToIdx(this.currentIdx + 1);
          e.preventDefault();
        } else if (e.key === 'ArrowUp') {
          this.stopAutoplay();
          this.goToIdx(this.currentIdx - 1);
          e.preventDefault();
        }
      }
    });

    window.addEventListener('resize', () => this.handleResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.handleResize(), 120));
    document.addEventListener('focusout', () => {
      setTimeout(() => {
        try { window.scrollTo(0, 0); } catch { /* ignore */ }
        this.handleResize();
      }, 80);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.handleResize());
      window.visualViewport.addEventListener('scroll', () => {
        try { window.scrollTo(0, 0); } catch { /* ignore */ }
      });
    }
    const mm = matchMedia('(prefers-reduced-motion: reduce)');
    mm.addEventListener?.('change', e => { this.reducedMotion = e.matches; });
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
    const hideOnOpening = id === '01' && this.currentScenePhase !== 'opened';
    const shouldHide = this.exitTransition !== null || this.drawerOpen || !this.shareModalEl.hidden || isLast || hideOnOpening;
    this.swipeCueBtn.hidden = shouldHide;
  }

  private syncDock(): void {
    const id = this.sceneIds[this.currentIdx] ?? '01';
    this.chapterBtns.forEach((b, i) => {
      b.classList.toggle('is-current', i === this.currentIdx);
      if (i === this.currentIdx) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    this.stageEl.dataset.scene = id;
    this.syncSwipeCue();
  }

  private handleResize(): void {
    const m = computeMetrics(this.stageEl, this.stackEl, this.fxCanvas, this.birdCanvas);
    if (!m) return;
    this.metrics = m;
    this.bird.setLogicalH(m.logicalH);
    // Balanced top/bottom buffers (especially bottom space for the floating swipe-up cue)
    const topBuf = m.isPortrait ? Math.max(m.safeTopPx, 10) : 6;
    const bottomBuf = m.isPortrait ? Math.max(m.safeBottomPx, 8) + 34 : 32;
    this.sceneLayer.style.paddingTop = `${topBuf}px`;
    this.sceneLayer.style.paddingBottom = `${bottomBuf}px`;
  }

  private mountSceneAt(idx: number): void {
    this.activeRunner?.unmount();
    this.activeRunner = null;

    const id = this.sceneIds[idx] ?? '01';
    const def = this.scenes[id];
    this.currentIdx = idx;
    this.currentScenePhase = def.initialPhase || '';
    this.visited.add(idx);
    this.syncDock();
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
    try {
      const h = window.location.hash || '';
      if (!h.startsWith('#v2:') && !h.startsWith('#v3:')) {
        history.replaceState(null, '', `#${id}`);
      }
    } catch { /* ignore */ }

    const atlas = this.bird.blueAtlas;
    if (!atlas) throw new Error('Shared bird atlas not loaded');

    this.activeRunner = new SceneRunner(def, this.sceneLayer, {
      report: this.report,
      sharedBirdAtlas: atlas,
      stackEl: this.sceneLayer,
      wingOffset: this.globalWingClock,
      onSurfaceChange: mode => {
        if (!this.exitTransition) this.setSurface(mode);
      },
      onPhaseChange: phase => {
        this.currentScenePhase = phase;
        this.syncSwipeCue();
      },
      onRequestNav: dir => {
        this.stopAutoplay();
        this.goToIdx(this.currentIdx + dir);
      },
      onSavePng: (dataUrl, filename) => {
        void exportPngDataUrl(dataUrl, filename, '保存纪念图片', {
          showToast: msg => this.toast(msg),
          openModal: (url, name, title) => this.openShareModal(url, name, title),
        });
      },
      onUserInteract: () => this.stopAutoplay(),
    });

    this.liveEl.textContent = `${id} ${getSceneLabel(id, this.report)}`;
  }

  goToIdx(targetIdx: number, opts: { keepAutoplay?: boolean; instant?: boolean } = {}): void {
    const idx = Math.max(0, Math.min(this.sceneIds.length - 1, targetIdx));
    if (this.exitTransition) return;
    if (idx === this.currentIdx) return;

    if (!opts.keepAutoplay) this.stopAutoplay();
    this.closeDrawer();
    this.clearAutoplayTimers();
    try { window.scrollTo(0, 0); } catch { /* ignore */ }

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

    // 1. Check if Scene A currently has a live visible bird inside the frame!
    const liveBird = outgoing.getVisibleLiveBird();
    if (liveBird) {
      // Sync wing clock to Scene A's exact live bird beat and suppress Scene A's bird before snapshot!
      this.globalWingClock = liveBird.wingPhase;
      outgoing.suppressBirdAndRedraw();
    }

    // 2. Snapshot Scene A's birdless canvases & trigger staggered DOM block slide-fade out!
    const snapshot = outgoing.captureCanvasSnapshot(m.dpr);
    outgoing.staggerDomBlocksOut(dir);
    outgoing.hostEl.style.pointerEvents = 'none';

    // Update dock indicators immediately for snappy feedback
    this.currentIdx = idx;
    this.visited.add(idx);
    this.syncDock();

    this.exitTransition = {
      targetIdx: idx,
      fromId,
      toId,
      dir,
      outgoingRunner: outgoing,
      snapshot,
      exitingBird: liveBird,
      elapsed: 0,
      duration: liveBird ? 0.48 : 0.42,
      keepAutoplay: !!opts.keepAutoplay,
    };
    this.syncSwipeCue();
  }

  /**
   * Render "逐块滑出淡出 + 鸟向右飞出" (Block-by-Block Slide-Out & Fade-Out + Live Bird Rightward Exit).
   */
  private renderExitTransition(tr: ExitTransition, dt: number, m: StageMetrics): void {
    tr.elapsed += dt;
    const u = clamp(tr.elapsed / tr.duration);
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, 390, m.logicalH);

    // Prepare target clean surface color beneath blocks (dark only when heading into sealed 01)
    if (u >= 0.55) {
      this.setSurface(tr.toId === '01' ? 'dark' : 'paper');
    }

    // 1. Modular 5×9 pixel-block grid slide-out & fade-out of Scene A's canvas graphics
    if (tr.snapshot) {
      const cols = 5;
      const rows = 9;
      const cellW = 390 / cols;
      const cellH = m.logicalH / rows;
      const srcW = tr.snapshot.width / cols;
      const srcH = tr.snapshot.height / rows;

      ctx.save();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const colOrder = tr.dir === 1 ? c : (cols - 1 - c);
          const delay = r * 0.032 + colOrder * 0.034;
          const bu = clamp((u - delay) / 0.54);
          if (bu >= 1) continue;
          const easeU = easeIO(bu);
          const alpha = 1 - easeU;
          const slideX = tr.dir * easeU * 30;
          const dstX = c * cellW + slideX;
          const dstY = r * cellH;

          ctx.globalAlpha = alpha;
          ctx.drawImage(
            tr.snapshot,
            c * srcW,
            r * srcH,
            srcW,
            srcH,
            dstX,
            dstY,
            cellW + 0.4,
            cellH + 0.4
          );

          // Crisp 1-bit electric-blue trailing edge tick as each block detaches & slides out
          if (bu > 0.04 && bu < 0.82) {
            ctx.globalAlpha = Math.sin(Math.PI * bu) * 0.28;
            ctx.strokeStyle = '#244fff';
            ctx.lineWidth = 1;
            ctx.strokeRect(dstX + 0.5, dstY + 0.5, cellW - 1, cellH - 1);
          }
        }
      }
      ctx.restore();
    }

    // 2. If Scene A had a bird inside the frame, fly THAT EXACT BIRD smoothly out the right edge!
    if (tr.exitingBird) {
      const b = tr.exitingBird;
      const eu = u * u * (1.45 - 0.45 * u); // smooth forward acceleration
      const targetX = tr.dir === 1 ? 462 : -66;
      const bx = b.stageX + (targetX - b.stageX) * eu;
      const by = b.stageY - Math.sin(Math.PI * u) * 28 - u * 14;
      // If launching from a tiny perch (08 Throbber 0.085 or 09 signature 0.095), gently open wings larger as it takes flight!
      const targetScale = Math.max(b.stageScale, Math.min(0.56, b.stageScale + 0.28));
      const bsc = b.stageScale + (targetScale - b.stageScale) * ease(0, 0.75, u);
      const targetAng = tr.dir === 1 ? -0.14 : Math.PI + 0.14;
      const bang = b.angle + (targetAng - b.angle) * ease(0, 0.55, u);

      this.bird.state.x = bx;
      this.bird.state.y = by;
      this.bird.state.scale = bsc;
      this.bird.state.angle = bang;
      this.bird.state.wingPhase = this.globalWingClock;
      this.bird.state.alpha = b.alpha * (1 - ease(0.82, 1.0, u));
      this.bird.state.colorMix = b.useWhite ? (1 - ease(0, 0.6, u)) : 0;
    } else {
      this.bird.state.alpha = 0;
    }

    // 3. Complete exit -> cleanly mount Scene B so the SAME bird immediately enters from the left!
    if (u >= 1) {
      this.exitTransition = null;
      ctx.clearRect(0, 0, 390, m.logicalH);
      this.bird.state.alpha = 0;
      this.birdCtx.clearRect(0, 0, 390, m.logicalH);
      this.transitionCount++;
      this.mountSceneAt(tr.targetIdx);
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
      if (this.exitTransition && m) {
        this.renderExitTransition(this.exitTransition, dt, m);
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

  private openShareModal(dataUrl: string, filename: string, title: string): void {
    this.shareTitleEl.textContent = title;
    this.shareImgEl.src = dataUrl;
    this.shareDlEl.href = dataUrl;
    this.shareDlEl.download = filename;
    this.shareModalEl.hidden = false;
    this.syncSwipeCue();
  }
  private closeShareModal(): void {
    this.shareModalEl.hidden = true;
    this.syncSwipeCue();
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
      this.schedule(5600, () => {
        this.activeRunner?.triggerAutoplayStep();
        this.schedule(4600, advance);
      });
    } else if (id === '02') {
      this.schedule(12800, advance);
    } else if (id === '06') {
      this.schedule(3600, () => {
        this.activeRunner?.triggerAutoplayStep();
        this.schedule(2200, () => {
          this.activeRunner?.triggerAutoplayStep();
          this.schedule(2200, () => {
            this.activeRunner?.triggerAutoplayStep();
            this.schedule(2400, advance);
          });
        });
      });
    } else if (id === '07') {
      this.schedule(4800, () => {
        this.activeRunner?.triggerAutoplayStep();
        this.schedule(2600, advance);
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
        isTransitioning: this.exitTransition !== null,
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
      triggerSceneAction: () => this.activeRunner?.triggerAutoplayStep(),
      startAutoplay: () => this.startAutoplay(),
      openDrawer: () => this.openDrawer(),
      closeDrawer: () => this.closeDrawer(),
    };
  }

  destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.clearAutoplayTimers();
    this.activeRunner?.unmount();
    this.exitTransition?.outgoingRunner.unmount();
    this.sceneLayer.innerHTML = '';
  }
}
