export interface StageMetrics {
  /** Logical canvas width is always 390 for pixel-consistent composition across phones. */
  logicalW: number;
  /** Fluid logical canvas height: 580..960 on phones, 736..880 on desktop before uniform scaling. */
  logicalH: number;
  /** Viewport CSS pixel width of the stack area (excluding dock). */
  stackW: number;
  /** Viewport CSS pixel height of the stack area (excluding dock). */
  stackH: number;
  /** CSS scale factor from logical 390 coords to rendered CSS pixels. */
  fit: number;
  /** Canvas backing pixel ratio (2..2.5). */
  dpr: number;
  /** Short-phone compression factor: 0 at >=844, 1 at <=624 (WeChat, iPhone SE, 320×568). */
  trim: number;
  /** Tall-phone extra breathing factor: 0 at <=844, 1 at >=984 (412×915, 430×932). */
  tall: number;
  /** True on portrait mobile viewports (full-bleed edge-to-edge). */
  isPortrait: boolean;
  /** Safe-area insets converted to logical 390 units. */
  safeTop: number;
  safeBottom: number;
  safeLeft: number;
  safeRight: number;
  /** Raw CSS pixel safe-area insets. */
  safeTopPx: number;
  safeBottomPx: number;
  /** Soft keyboard occlusion height in CSS px while editing an input on portrait phones. */
  keyboardInsetPx: number;
  /** Dock height in CSS px (includes bottom safe-area inset on portrait phones). */
  dockH: number;
  /** Effective top margin inside logical canvas (respects notch/Dynamic Island). */
  padTop: number;
  /** Effective bottom margin inside logical canvas. */
  padBottom: number;
}

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Desktop keeps width locked at 390px while compressing height down to DESKTOP_MIN_H before scaling. */
export const DESKTOP_STAGE_W = 390;
export const DESKTOP_MIN_H = 736;
export const DESKTOP_MAX_H = 880;

function readSafeInsets(): { top: number; bottom: number; left: number; right: number } {
  const probe = document.getElementById('safe-probe');
  if (!probe) return { top: 0, bottom: 0, left: 0, right: 0 };
  const cs = getComputedStyle(probe);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
    right: parseFloat(cs.paddingRight) || 0,
  };
}

export function computeMetrics(
  stageEl: HTMLElement,
  stackEl: HTMLElement,
  fxCanvas: HTMLCanvasElement,
  birdCanvas: HTMLCanvasElement
): StageMetrics | null {
  const vvW = window.visualViewport?.width || 0;
  const vvH = window.visualViewport?.height || 0;
  const layoutW = Math.round(window.innerWidth || document.documentElement.clientWidth || vvW || 0);
  const layoutH = Math.round(window.innerHeight || document.documentElement.clientHeight || vvH || 0);
  const rawW = Math.round(vvW || layoutW);
  const rawH = Math.round(vvH || layoutH);
  if (rawW < 80 || rawH < 80) return null;

  const insets = readSafeInsets();
  const ae = document.activeElement;
  const editingText = !!ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName);
  const wasPortrait = stageEl.classList.contains('is-portrait');
  // Keep portrait mobile locked in portrait mode while the soft keyboard shrinks visualViewport.height.
  const isPortrait = editingText
    ? (wasPortrait || layoutW / Math.max(layoutH, rawH) <= 0.68)
    : (rawW / rawH <= 0.68);
  const vw = isPortrait && editingText ? layoutW : rawW;
  const vh = isPortrait && editingText ? Math.max(rawH, layoutH) : rawH;
  const keyboardInsetPx = isPortrait && editingText && vvH > 0 ? Math.max(0, vh - Math.round(vvH)) : 0;
  const dpr = Math.min(2.5, Math.max(2, window.devicePixelRatio || 2));

  stageEl.style.setProperty('--kb-inset', `${keyboardInsetPx}px`);

  let stackW: number;
  let stackH: number;
  let fit: number;
  let logicalH: number;
  const dockH = 0;

  if (isPortrait) {
    stackW = vw;
    stackH = Math.max(300, vh);
    fit = Math.max(0.25, stackW / 390);
    logicalH = clamp(stackH / fit, 580, 960);

    stageEl.style.width = `${vw}px`;
    stageEl.style.height = `${vh}px`;
    stageEl.classList.add('is-portrait');
    stageEl.classList.remove('is-desktop');
  } else {
    const availH = Math.max(300, vh - 24);
    const availW = Math.max(240, vw - 24);
    const widthFit = Math.min(1, availW / DESKTOP_STAGE_W);
    const heightAtWidthFit = availH / widthFit;
    if (heightAtWidthFit >= DESKTOP_MIN_H) {
      fit = Math.max(0.25, widthFit);
      logicalH = Math.min(DESKTOP_MAX_H, Math.round(heightAtWidthFit));
    } else {
      logicalH = DESKTOP_MIN_H;
      fit = Math.max(0.25, Math.min(widthFit, availH / DESKTOP_MIN_H));
    }
    stackW = Math.round(DESKTOP_STAGE_W * fit);
    stackH = Math.round(logicalH * fit);

    stageEl.style.width = `${stackW}px`;
    stageEl.style.height = `${stackH}px`;
    stageEl.classList.remove('is-portrait');
    stageEl.classList.add('is-desktop');
  }

  stackEl.style.width = `${stackW}px`;
  stackEl.style.height = `${stackH}px`;

  const resizeCanvas = (cv: HTMLCanvasElement) => {
    const cw = Math.max(1, Math.round(stackW * dpr));
    const ch = Math.max(1, Math.round(stackH * dpr));
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw;
      cv.height = ch;
    }
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.setTransform(cw / 390, 0, 0, ch / logicalH, 0, 0);
    }
  };
  resizeCanvas(fxCanvas);
  resizeCanvas(birdCanvas);

  const safeTop = isPortrait ? Math.min(54, insets.top / fit) : 0;
  const safeBottom = isPortrait ? Math.min(30, insets.bottom / fit) : 0;
  const safeLeft = isPortrait ? Math.min(20, insets.left / fit) : 0;
  const safeRight = isPortrait ? Math.min(20, insets.right / fit) : 0;
  const trim = clamp((844 - logicalH) / 220, 0, 1);
  const tall = clamp((logicalH - 844) / 140, 0, 1);

  return {
    logicalW: 390,
    logicalH,
    stackW,
    stackH,
    fit,
    dpr,
    trim,
    tall,
    isPortrait,
    safeTop,
    safeBottom,
    safeLeft,
    safeRight,
    safeTopPx: insets.top,
    safeBottomPx: insets.bottom,
    keyboardInsetPx,
    dockH,
    padTop: safeTop,
    padBottom: safeBottom,
  };
}
