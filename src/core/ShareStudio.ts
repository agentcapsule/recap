import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';
import type { SceneDefinition, SceneRegistry } from './SceneTypes';
import { captureOriginalScenePng } from './SceneSnapshotter';
import { exportPngDataUrl } from './ShareExporter';

export interface ShareStudioCallbacks {
  signal: AbortSignal;
  getReport: () => RecapReportV3;
  getSceneIds: () => SceneId[];
  getScenes: () => SceneRegistry;
  getBirdAtlas: () => HTMLImageElement | HTMLCanvasElement | null;
  getUserNote: () => string;
  showToast: (msg: string) => void;
  onVisibilityChange: (open: boolean) => void;
}

export class ShareStudio {
  private modalEl: HTMLElement;
  private countEl: HTMLElement;
  private imgEl: HTMLImageElement;
  private stageEl: HTMLElement;
  private prevBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private saveBtn: HTMLButtonElement;
  private cb: ShareStudioCallbacks;

  private sceneIds: SceneId[] = [];
  private activeIdx = 0;
  private cache = new Map<string, string>();
  private opened = false;
  private swipeX: number | null = null;
  private renderToken = 0;
  private captureQueue: Promise<unknown> = Promise.resolve();

  constructor(cb: ShareStudioCallbacks) {
    this.cb = cb;
    const get = <T extends HTMLElement>(sel: string) => {
      const el = document.querySelector<T>(sel);
      if (!el) throw new Error(`ShareStudio missing element: ${sel}`);
      return el;
    };

    this.modalEl = get('#share-modal');
    this.countEl = get('#share-count');
    this.imgEl = get('#share-img');
    this.stageEl = get('#share-stage');
    this.prevBtn = get('#share-prev');
    this.nextBtn = get('#share-next');
    this.saveBtn = get('#share-save-btn');

    const { signal } = cb;
    document.getElementById('share-backdrop')?.addEventListener('click', () => this.close(), { signal });
    document.getElementById('share-close')?.addEventListener('click', () => this.close(), { signal });

    this.prevBtn.addEventListener('click', () => this.step(-1), { signal });
    this.nextBtn.addEventListener('click', () => this.step(1), { signal });

    this.saveBtn.addEventListener('click', () => {
      void this.handleSave();
    }, { signal });

    // Horizontal swipe to switch original scene posters
    this.stageEl.addEventListener(
      'pointerdown',
      e => {
        if (!e.isPrimary) return;
        this.swipeX = e.clientX;
      },
      { passive: true, signal },
    );
    this.stageEl.addEventListener('pointercancel', () => {
      this.swipeX = null;
    }, { signal });
    this.stageEl.addEventListener(
      'pointerup',
      e => {
        if (this.swipeX === null) return;
        const dx = e.clientX - this.swipeX;
        this.swipeX = null;
        if (Math.abs(dx) > 40) {
          this.step(dx < 0 ? 1 : -1);
        }
      },
      { passive: true, signal },
    );
  }

  isOpen(): boolean {
    return this.opened;
  }

  invalidate(): void {
    this.cache.clear();
    if (this.opened) {
      this.sceneIds = [...this.cb.getSceneIds()];
      this.activeIdx = Math.min(this.activeIdx, Math.max(0, this.sceneIds.length - 1));
      void this.renderCurrent();
    }
  }

  open(opts?: { preferredScene?: SceneId }): void {
    this.sceneIds = [...this.cb.getSceneIds()];
    if (opts?.preferredScene) {
      const idx = this.sceneIds.indexOf(opts.preferredScene);
      this.activeIdx = idx >= 0 ? idx : 0;
    } else {
      this.activeIdx = Math.min(this.activeIdx, Math.max(0, this.sceneIds.length - 1));
    }

    this.opened = true;
    this.modalEl.hidden = false;
    this.cb.onVisibilityChange(true);
    void this.renderCurrent();
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.renderToken++;
    this.modalEl.hidden = true;
    this.cb.onVisibilityChange(false);
  }

  handleKey(key: string): boolean {
    if (!this.opened) return false;
    if (key === 'Escape') {
      this.close();
      return true;
    }
    if (key === 'ArrowLeft') {
      this.step(-1);
      return true;
    }
    if (key === 'ArrowRight') {
      this.step(1);
      return true;
    }
    return false;
  }

  selectScene(sid: SceneId): void {
    const idx = this.sceneIds.indexOf(sid);
    if (idx < 0) return;
    this.activeIdx = idx;
    void this.renderCurrent();
  }

  getState() {
    const activeId = this.sceneIds[this.activeIdx] ?? null;
    return {
      open: this.opened,
      activeIdx: this.activeIdx,
      activeId,
      sceneIds: [...this.sceneIds],
      imgLen: this.imgEl.src?.length ?? 0,
      loading: this.imgEl.classList.contains('is-loading'),
    };
  }

  private step(dir: 1 | -1): void {
    if (this.sceneIds.length <= 1) return;
    this.activeIdx = (this.activeIdx + dir + this.sceneIds.length) % this.sceneIds.length;
    void this.renderCurrent();
  }

  private cacheKey(sid: SceneId): string {
    const report = this.cb.getReport();
    const note = sid === '10' ? this.cb.getUserNote() : '';
    return `${report.id}|${report.slug}|${sid}|${note}`;
  }

  private enqueueCapture(sid: SceneId): Promise<string> {
    const key = this.cacheKey(sid);
    const hit = this.cache.get(key);
    if (hit) return Promise.resolve(hit);

    const run = async () => {
      const again = this.cache.get(key);
      if (again) return again;
      const atlas = this.cb.getBirdAtlas();
      const def = this.cb.getScenes()[sid] as SceneDefinition<SceneId> | undefined;
      if (!atlas || !def) throw new Error(`Missing capture dependency for scene ${sid}`);
      const url = await captureOriginalScenePng({
        sid,
        def,
        report: this.cb.getReport(),
        birdAtlas: atlas,
        userNote: this.cb.getUserNote(),
        scale: 2.5,
      });
      this.cache.set(key, url);
      return url;
    };

    const p = this.captureQueue.then(run, run);
    this.captureQueue = p.catch(() => {});
    return p;
  }

  private async renderCurrent(): Promise<void> {
    const sid = this.sceneIds[this.activeIdx];
    if (!sid) return;

    const token = ++this.renderToken;
    this.countEl.textContent = `${this.activeIdx + 1} / ${this.sceneIds.length}`;
    this.imgEl.alt = `第 ${sid} 屏分享图`;
    this.prevBtn.disabled = this.sceneIds.length <= 1;
    this.nextBtn.disabled = this.sceneIds.length <= 1;

    const hit = this.cache.get(this.cacheKey(sid));
    if (hit) {
      this.imgEl.classList.remove('is-loading');
      this.imgEl.src = hit;
      this.prewarmNeighbors();
      return;
    }

    this.imgEl.classList.add('is-loading');
    try {
      const url = await this.enqueueCapture(sid);
      if (token !== this.renderToken || !this.opened) return;
      this.imgEl.src = url;
      this.imgEl.classList.remove('is-loading');
      this.prewarmNeighbors();
    } catch (err) {
      if (token !== this.renderToken || !this.opened) return;
      this.imgEl.classList.remove('is-loading');
      this.cb.showToast(`生成失败：${(err as Error).message}`);
    }
  }

  private prewarmNeighbors(): void {
    if (!this.opened || this.sceneIds.length <= 1) return;
    const nextSid = this.sceneIds[(this.activeIdx + 1) % this.sceneIds.length];
    const prevSid = this.sceneIds[(this.activeIdx - 1 + this.sceneIds.length) % this.sceneIds.length];
    if (nextSid && !this.cache.has(this.cacheKey(nextSid))) {
      void this.enqueueCapture(nextSid).catch(() => {});
    }
    if (prevSid && prevSid !== nextSid && !this.cache.has(this.cacheKey(prevSid))) {
      void this.enqueueCapture(prevSid).catch(() => {});
    }
  }

  private async handleSave(): Promise<void> {
    const sid = this.sceneIds[this.activeIdx];
    if (!sid) return;

    const isWeChat = /MicroMessenger/i.test(navigator.userAgent || '');
    if (isWeChat) {
      this.cb.showToast('长按上方图片即可保存到相册');
      return;
    }

    try {
      const dataUrl = await this.enqueueCapture(sid);
      const report = this.cb.getReport();
      await exportPngDataUrl(dataUrl, `agent-capsule-${report.year}-${sid}.png`, `第 ${sid} 屏`, {
        showToast: msg => this.cb.showToast(msg),
        openModal: () => {
          this.cb.showToast('请长按上方图片保存');
        },
      });
    } catch (err) {
      this.cb.showToast(`保存失败：${(err as Error).message}`);
    }
  }
}
