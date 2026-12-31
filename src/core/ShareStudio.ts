import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';
import type { SceneDefinition, SceneRegistry } from './SceneTypes';
import { captureSharePng } from './SceneSnapshotter';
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
  onExport: (id: SceneId) => void;
}

export class ShareStudio {
  private modalEl: HTMLElement;
  private countEl: HTMLElement;
  private imgEl: HTMLImageElement;
  private stageEl: HTMLElement;
  private prevBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private saveBtn: HTMLButtonElement;
  private noteOption: HTMLLabelElement;
  private includeNote: HTMLInputElement;
  private includeQr: HTMLInputElement;
  private cb: ShareStudioCallbacks;

  private sceneIds: SceneId[] = [];
  private activeIdx = 0;
  private cache = new Map<string, string>();
  private opened = false;
  private fromSeal = false;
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
    this.noteOption = get('#share-note-option');
    this.includeNote = get('#include-note-cb');
    this.includeQr = get('#include-qr-cb');

    const { signal } = cb;
    document.getElementById('share-backdrop')?.addEventListener('click', () => this.close(), { signal });
    document.getElementById('share-close')?.addEventListener('click', () => this.close(), { signal });

    this.prevBtn.addEventListener('click', () => this.step(-1), { signal });
    this.nextBtn.addEventListener('click', () => this.step(1), { signal });
    for (const option of [this.includeNote, this.includeQr]) {
      option.addEventListener('change', () => {
        void this.renderCurrent(this.includeNote.checked);
      }, { signal });
    }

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

  private getPosterIds(): SceneId[] {
    // The annual card can still be saved when the optional portrait is absent.
    const ids = this.cb.getSceneIds().filter(id => id !== '10');
    if (!ids.includes('08')) ids.splice(ids.indexOf('09'), 0, '08');
    return ids;
  }

  invalidate(): void {
    // Captures already in flight must not repopulate the new report's cache.
    this.cache = new Map();
    if (this.opened) {
      this.sceneIds = this.getPosterIds();
      this.activeIdx = Math.min(this.activeIdx, Math.max(0, this.sceneIds.length - 1));
      void this.renderCurrent();
    }
  }

  open(opts?: { preferredScene?: SceneId }): void {
    this.sceneIds = this.getPosterIds();
    this.fromSeal = opts?.preferredScene === '10';
    this.includeQr.checked = true;
    if (opts?.preferredScene) {
      const idx = this.sceneIds.indexOf(opts.preferredScene === '10' ? '08' : opts.preferredScene);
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
    this.includeNote.checked = false;
    this.imgEl.removeAttribute('src');
    this.imgEl.classList.remove('is-loading');
    this.saveBtn.disabled = true;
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
    const idx = this.sceneIds.indexOf(sid === '10' ? '08' : sid);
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

  private enqueueCapture(sid: SceneId, userNote = ''): Promise<string> {
    const report = this.cb.getReport();
    // Only public renders are reusable. Neighbor prewarming always omits the note.
    const cache = userNote ? null : this.cache;
    const includeQr = this.includeQr.checked;
    const key = `${report.id}|${report.slug}|${sid}|${includeQr}`;
    const hit = cache?.get(key);
    if (hit) return Promise.resolve(hit);

    const token = this.renderToken;
    const run = async () => {
      if (token !== this.renderToken) return '';
      const again = cache?.get(key);
      if (again) return again;
      const atlas = this.cb.getBirdAtlas();
      const def = this.cb.getScenes()[sid === '08' ? '10' : sid] as SceneDefinition<SceneId> | undefined;
      if (!atlas || !def) throw new Error(`Missing capture dependency for scene ${sid}`);
      const url = await captureSharePng({
        sid,
        def,
        report,
        birdAtlas: atlas,
        userNote,
        includeQr,
        scale: 2.5,
      });
      cache?.set(key, url);
      return url;
    };

    const p = this.captureQueue.then(run, run);
    this.captureQueue = p.catch(() => {});
    return p;
  }

  private async renderCurrent(includeNote = false): Promise<void> {
    if (!this.opened) return;
    const token = ++this.renderToken;
    this.saveBtn.disabled = true;
    this.imgEl.removeAttribute('src');
    const sid = this.sceneIds[this.activeIdx];
    this.stageEl.classList.toggle('is-letter', sid === '09');
    const note = sid === '08' ? this.cb.getUserNote().trim() : '';
    this.noteOption.hidden = !note;
    this.includeNote.checked = includeNote && !!note;
    if (!sid) return;

    this.countEl.textContent = `${this.activeIdx + 1} / ${this.sceneIds.length}`;
    this.imgEl.alt = sid === '08' ? '年度胶囊封存卡' : `第 ${sid} 屏分享图`;
    this.prevBtn.disabled = this.sceneIds.length <= 1;
    this.nextBtn.disabled = this.sceneIds.length <= 1;

    this.imgEl.classList.add('is-loading');
    try {
      const url = await this.enqueueCapture(sid, this.includeNote.checked ? note : '');
      if (token !== this.renderToken || !this.opened) return;
      this.imgEl.src = url;
      await this.imgEl.decode();
      if (token !== this.renderToken || !this.opened) return;
      this.imgEl.classList.remove('is-loading');
      this.saveBtn.disabled = false;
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
    if (nextSid) {
      void this.enqueueCapture(nextSid).catch(() => {});
    }
    if (prevSid && prevSid !== nextSid) {
      void this.enqueueCapture(prevSid).catch(() => {});
    }
  }

  private async handleSave(): Promise<void> {
    const sid = this.sceneIds[this.activeIdx];
    const dataUrl = this.imgEl.getAttribute('src');
    if (!this.opened || !sid || this.saveBtn.disabled || !dataUrl) return;

    const isWeChat = /MicroMessenger/i.test(navigator.userAgent || '');
    if (isWeChat) {
      this.cb.showToast('长按上方图片即可保存到相册');
      return;
    }

    try {
      const report = this.cb.getReport();
      // The portrait and seal use one poster. Attribute it to the entry point.
      const exportId = sid === '08' && this.fromSeal ? '10' : sid;
      const exported = await exportPngDataUrl(dataUrl, `agent-capsule-${report.year}-${sid}.png`, `第 ${sid} 屏`, {
        showToast: msg => this.cb.showToast(msg),
        openModal: () => {
          this.cb.showToast('请长按上方图片保存');
        },
      });
      if (exported) this.cb.onExport(exportId);
    } catch (err) {
      this.cb.showToast(`保存失败：${(err as Error).message}`);
    }
  }
}
