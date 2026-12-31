import glowRegularUrl from '../assets/fonts/GlowSansSC-Extended-Regular.woff2?url';
import glowBoldUrl from '../assets/fonts/GlowSansSC-Extended-Bold.woff2?url';
import archivoMediumUrl from '../assets/fonts/ArchivoExpanded-Medium.woff2?url';
import archivoSemiBoldUrl from '../assets/fonts/ArchivoExpanded-SemiBold.woff2?url';
import qrUrl from '../assets/recap-qr.svg?url';
import { layoutAnnualPoster } from './AnnualPoster';
import type { SceneId } from '../data/adapter';
import type { RecapReportV3 } from '../data/schema';
import { SceneRunner } from './SceneRunner';
import type { SceneDefinition } from './SceneTypes';

const BASE_W = 390;
const BASE_H = 670;
const HEADER_H = 62;
const PAPER_BG = '#fafaf6';

const CAPTURE_HIDE_CSS = `
.scene-host.is-share-capture #replay,
.scene-host.is-share-capture #replay-unified,
.scene-host.is-share-capture #counter,
.scene-host.is-share-capture #toggle-view,
.scene-host.is-share-capture #skip,
.scene-host.is-share-capture #memory,
.scene-host.is-share-capture #actions,
.scene-host.is-share-capture #sealed-actions,
.scene-host.is-share-capture #write-actions,
.scene-host.is-share-capture #composer,
.scene-host.is-share-capture #capsule-hit,
.scene-host.is-share-capture #open-btn,
.scene-host.is-share-capture #clock-hint,
.scene-host.is-share-capture #peak-btn,
.scene-host.is-share-capture #peek-btn,
.scene-host.is-share-capture .print-toggle,
.scene-host.is-share-capture #scroll-cue,
.scene-host.is-share-capture #action-bar,
.scene-host.is-share-capture #step-cta,
.scene-host.is-share-capture #intro-hit,
.scene-host.is-share-capture #frame-hit,
.scene-host.is-share-capture #bubble-hit,
.scene-host.is-share-capture #graphic,
.scene-host.is-share-capture #toast,
.scene-host.is-share-capture #seal-toast,
.scene-host.is-share-capture footer {
  display: none !important;
}
.scene-host.is-share-capture,
.scene-host.is-share-capture main,
.scene-host.is-share-capture #sheet {
  background: transparent !important;
}
.scene-host.is-share-capture {
  position: relative !important;
  width: ${BASE_W}px !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  font-family: "Glow Sans SC Extended", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
  -webkit-font-smoothing: antialiased;
}
`;

let fontCssPromise: Promise<string> | null = null;

async function toDataUri(url: string): Promise<string> {
  if (url.startsWith('data:')) return url;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Font fetch failed: ${resp.status}`);
  const buf = await resp.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:font/woff2;base64,${btoa(binary)}`;
}

function getEmbeddedFontCss(): Promise<string> {
  if (fontCssPromise) return fontCssPromise;
  fontCssPromise = (async () => {
    const [glow400, glow700, arch500, arch600] = await Promise.all([
      toDataUri(glowRegularUrl),
      toDataUri(glowBoldUrl),
      toDataUri(archivoMediumUrl),
      toDataUri(archivoSemiBoldUrl),
    ]);
    return `
@font-face {
  font-family: "Glow Sans SC Extended";
  font-style: normal;
  font-weight: 400;
  src: url("${glow400}") format("woff2");
}
@font-face {
  font-family: "Glow Sans SC Extended";
  font-style: normal;
  font-weight: 600;
  src: url("${glow700}") format("woff2");
}
@font-face {
  font-family: "Glow Sans SC Extended";
  font-style: normal;
  font-weight: 700;
  src: url("${glow700}") format("woff2");
}
@font-face {
  font-family: "Archivo Expanded";
  font-style: normal;
  font-weight: 400;
  src: url("${arch500}") format("woff2");
}
@font-face {
  font-family: "Archivo Expanded";
  font-style: normal;
  font-weight: 500;
  src: url("${arch500}") format("woff2");
}
@font-face {
  font-family: "Archivo Expanded";
  font-style: normal;
  font-weight: 600;
  src: url("${arch600}") format("woff2");
}
:root {
  --paper: #fafaf6;
  --paper-soft: #f2f2ee;
  --warm-paper: #fbf8f1;
  --warm-edge: #f4f0e6;
  --ink: #181a20;
  --muted: rgba(24, 26, 32, 0.56);
  --line: rgba(24, 26, 32, 0.14);
  --accent: #244fff;
  --accent-soft: rgba(36, 79, 255, 0.08);
  --sealed: #14161b;
}
*, *::before, *::after { box-sizing: border-box; }
`;
  })().catch(err => {
    fontCssPromise = null;
    throw err;
  });
  return fontCssPromise;
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => resolve()));
}

async function waitSceneReady(runner: SceneRunner, timeoutMs = 850): Promise<void> {
  const start = performance.now();
  while (performance.now() - start < timeoutMs) {
    const st = runner.getQAState();
    if (!('ready' in st) || st.ready === true) break;
    await nextFrame();
  }
  await nextFrame();
  await nextFrame();
}

function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('SVG foreignObject render failed'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  });
}

function escapeCdata(css: string): string {
  return css.replace(/\]\]>/g, ']]]]><![CDATA[>');
}

async function drawHeader(ctx: CanvasRenderingContext2D, year: string, includeQr: boolean, scale: number) {
  const logo = document.querySelector<SVGSVGElement>('.report-brand svg')!.cloneNode(true) as SVGSVGElement;
  logo.setAttribute('fill', '#181a20');
  logo.setAttribute('width', '64');
  logo.setAttribute('height', '64');
  const mark = await loadSvgImage(new XMLSerializer().serializeToString(logo));
  ctx.save();
  ctx.scale(scale, scale);
  ctx.drawImage(mark, 28, 27, 21, 21);
  ctx.fillStyle = '#181a20';
  ctx.textBaseline = 'middle';
  ctx.font = '700 14px "Glow Sans SC Extended", sans-serif';
  ctx.fillText('年度胶囊', 57, 38);
  if (includeQr) {
    const qr = new Image();
    qr.src = qrUrl;
    await qr.decode();
    // Align the dark modules with the right margin. Preserve the four-module quiet zone.
    const moduleSize = Math.max(1, Math.round(1.6 * scale));
    const size = 37 * moduleSize;
    const x = Math.max(0, Math.round(362 * scale) - 33 * moduleSize);
    const y = Math.max(0, Math.round(38 * scale - size / 2));
    ctx.resetTransform();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, x, y, size, size);
  } else {
    ctx.font = '500 12px "Archivo Expanded", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${year} CAPSULE`, 362, 38);
  }
  ctx.restore();
}

export interface CaptureSceneOptions {
  sid: SceneId;
  def: SceneDefinition<SceneId>;
  report: RecapReportV3;
  birdAtlas: HTMLImageElement | HTMLCanvasElement;
  userNote: string;
  includeQr: boolean;
  scale?: number;
}

/** Compose the poster separately from the live viewport, with room for a shared masthead. */
export async function captureSharePng(opts: CaptureSceneOptions): Promise<string> {
  const { sid, def, report, birdAtlas, userNote } = opts;

  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText =
    `position:fixed;left:-9999px;top:0;width:${BASE_W}px;height:${BASE_H}px;` +
    `overflow:hidden;pointer-events:none;background:${PAPER_BG};z-index:-1;`;
  document.body.appendChild(container);

  let runner: SceneRunner | null = null;
  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    runner = new SceneRunner(def, container, {
      report,
      reducedMotion: true,
      sharedBirdAtlas: birdAtlas,
      stackEl: container,
      wingOffset: 0,
      staticCapture: true,
      onSurfaceChange() {},
      onRequestNav() {},
      onSavePng() {},
    });

    await waitSceneReady(runner);

    // Ensure settled showcase state for multi-stage scenes
    if (sid === '06') {
      const stageCount = report.project?.stages.length ?? 3;
      for (let i = 0; i < stageCount; i++) {
        runner.step(1);
      }
      await nextFrame();
      await nextFrame();
    }

    const annual = sid === '08' ? layoutAnnualPoster(report, userNote) : null;
    const rootEl = runner.hostEl.querySelector<HTMLElement>('#sheet') ?? runner.hostEl;
    const rootRect = rootEl.getBoundingClientRect();
    const bodyHeight = annual?.height ?? (sid === '09' ? Math.ceil(rootRect.height) : BASE_H);
    const totalHeight = HEADER_H + bodyHeight;
    // Bound the longest edge on mobile while retaining the complete letter.
    const minHeader = opts.includeQr ? 37 : 0;
    const scale = Math.min(opts.scale ?? 2.5, 16000 / totalHeight, (16000 - minHeader) / bodyHeight);
    const headerHeight = Math.max(minHeader, HEADER_H * scale);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = Math.round(BASE_W * scale);
    outCanvas.height = Math.round(headerHeight + bodyHeight * scale);
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) throw new Error('2D context unavailable');

    outCtx.fillStyle = PAPER_BG;
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    await drawHeader(outCtx, report.year, opts.includeQr, scale);
    outCtx.translate(0, headerHeight);
    if (annual) {
      outCtx.scale(scale, scale);
      annual.draw(outCtx, runner.hostEl.querySelector<HTMLCanvasElement>('#sky')!);
      return outCanvas.toDataURL('image/png');
    }

    const canvases = Array.from(runner.hostEl.querySelectorAll('canvas'));
    const underCanvases: HTMLCanvasElement[] = [];
    const overCanvases: HTMLCanvasElement[] = [];
    for (const cv of canvases) {
      const z = parseInt(window.getComputedStyle(cv).zIndex, 10) || 0;
      if (z >= 10) overCanvases.push(cv);
      else underCanvases.push(cv);
    }

    const drawCanvasLayer = (list: HTMLCanvasElement[]) => {
      for (const cv of list) {
        if (cv.width <= 0 || cv.height <= 0) continue;
        const r = cv.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const dx = (r.left - rootRect.left) * scale;
        const dy = (r.top - rootRect.top) * scale;
        const dw = r.width * scale;
        const dh = r.height * scale;
        try {
          outCtx.drawImage(cv, dx, dy, dw, dh);
        } catch {
          // Ignore tainted/unready canvas slices gracefully
        }
      }
    };

    // Layer 1: Underlay canvases (#paper, #field, #bg, etc.)
    drawCanvasLayer(underCanvases);

    // Layer 2: Authentic HTML/DOM typography & cards via SVG <foreignObject>
    const isCanvasOnly = sid === '01' || sid === '04' || sid === '07';
    if (!isCanvasOnly) {
      const embeddedCss = await getEmbeddedFontCss();
      const clone = runner.hostEl.cloneNode(true) as HTMLElement;
      clone.classList.add('is-share-capture');
      clone.style.setProperty('height', bodyHeight + 'px', 'important');
      clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      for (const cv of Array.from(clone.querySelectorAll('canvas'))) {
        cv.remove();
      }
      const xhtml = new XMLSerializer().serializeToString(clone);
      const styleText = escapeCdata(`${embeddedCss}\n${def.css}\n${CAPTURE_HIDE_CSS}`);
      const svgMarkup =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${BASE_W}" height="${bodyHeight}" viewBox="0 0 ${BASE_W} ${bodyHeight}">` +
        `<style><![CDATA[${styleText}]]></style>` +
        `<foreignObject x="0" y="0" width="${BASE_W}" height="${bodyHeight}">${xhtml}</foreignObject>` +
        `</svg>`;

      const img = await loadSvgImage(svgMarkup);
      outCtx.drawImage(img, 0, 0, outCanvas.width, bodyHeight * scale);
    }

    // Layer 3: Overlay canvases (e.g. letter signature and ASCII effects)
    drawCanvasLayer(overCanvases);

    return outCanvas.toDataURL('image/png');
  } finally {
    runner?.unmount();
    container.remove();
  }
}
