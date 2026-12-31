export interface ShareUiCallbacks {
  showToast(msg: string): void;
  openModal(dataUrl: string, filename: string, title: string): void;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(meta)?.[1] || 'image/png';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/**
 * Platform-aware 1080×1440 PNG exporter matching the delivery guide:
 * - WeChat in-app browser: opens long-press preview modal
 * - iOS/mobile supporting Web Share files: invokes system share sheet
 * - Desktop/Android fallback: direct download + toast
 */
export async function exportPngDataUrl(
  dataUrl: string,
  filename: string,
  title: string,
  ui: ShareUiCallbacks
): Promise<boolean> {
  const ua = navigator.userAgent || '';
  const isWeChat = /MicroMessenger/i.test(ua);
  if (isWeChat) {
    ui.openModal(dataUrl, filename, title || '长按图片保存到相册');
    return false;
  }

  const isMobile = /iPhone|iPad|iPod|Android/i.test(ua);
  if (isMobile && typeof navigator.share === 'function' && typeof File === 'function') {
    try {
      const blob = dataUrlToBlob(dataUrl);
      const file = new File([blob], filename, { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title });
        ui.showToast('已打开系统分享面板');
        return true;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return false;
    }
  }

  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    ui.showToast('已保存图片');
    return true;
  } catch {
    ui.openModal(dataUrl, filename, title || '保存纪念图片');
    return false;
  }
}

/** Helper to draw crisp rounded pill/card border on export canvas. */
export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
