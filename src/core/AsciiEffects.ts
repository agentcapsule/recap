export const TAU = Math.PI * 2;
export const LETTERS = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%";
export const WAVE_GLYPHS = ['-', '~', '=', ':', '/', '|', '^', '+', '!', 'i'];
export const SCRAMBLE_POOL = ".'`:~-_^!i/|=+?sxokfHLX0125689@&#%";

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (a: number, b: number, t: number) => {
  const f = clamp((t - a) / (b - a));
  return f * f * (3 - 2 * f);
};
export const easeOutCubic = (t: number) => {
  const f = clamp(t);
  return 1 - Math.pow(1 - f, 3);
};
export const easeIO = (t: number) => {
  const f = clamp(t);
  return f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
};

export function hash(i: number): number {
  i = Math.imul(i ^ (i >>> 16), 0x7feb352d);
  i = Math.imul(i ^ (i >>> 15), 0x846ca68b);
  return ((i ^ (i >>> 16)) >>> 0) / 4294967296;
}

export function idxOf(ch: string): number {
  const k = LETTERS.indexOf(ch);
  return k >= 0 ? k : 12;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function nlToBr(s: string): string {
  return escapeHtml(s).replace(/\n/g, '<br>');
}

export function strokeBeat(t: number): number {
  return 6.1 * t + 0.62 * Math.sin(2.1 * t) + 0.18 * Math.sin(4 * t);
}

/** Draw subtle paper dot texture (or obsidian dark grain dots). */
export function drawPaperDots(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dark = false,
  step = 13
): void {
  ctx.save();
  ctx.fillStyle = dark ? '#14161b' : '#fafaf6';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = dark ? 'rgba(250,250,246,0.032)' : 'rgba(24,26,32,0.048)';
  for (let y = 7; y < h; y += step) {
    for (let x = 7; x < w; x += step) {
      ctx.fillRect(x, y, 1.05, 1.05);
    }
  }
  ctx.restore();
}

export const AW = 22;
export const AH = 30;

export function markAtlasGlyph(
  ctx: CanvasRenderingContext2D,
  atlas: CanvasImageSource,
  index: number,
  band: number,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha: number
): void {
  if (alpha <= 0.015) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(atlas, index * AW, band * AH, AW, AH, x - w * 0.5, y - h * 0.5, w, h);
}

/** Shared live single-row ASCII signal divider (used across 03, 05, 08, 09). */
export function drawAsciiDivider(
  ctx: CanvasRenderingContext2D,
  atlas: CanvasImageSource | null,
  y: number,
  x0: number,
  x1: number,
  clock: number,
  opts: {
    alpha?: number;
    resX0?: number;
    resX1?: number;
    color?: string;
    step?: number;
    band?: number;
  } = {}
): void {
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.01 || !atlas) return;
  const step = opts.step ?? 7.8;
  const tick = Math.floor(clock * 6.5);
  const count = Math.max(4, Math.floor((x1 - x0) / step));
  ctx.save();
  for (let i = 0; i <= count; i++) {
    const f = i / count;
    const x = lerp(x0, x1, f);
    const inRes = opts.resX0 !== undefined && opts.resX1 !== undefined && x >= opts.resX0 && x <= opts.resX1;
    const env = 0.52 + 0.48 * Math.pow(Math.sin(f * Math.PI), 0.55);
    const gCh = inRes
      ? ['=', '#', '+', 'X', 'H'][Math.abs(i + tick) % 5]
      : WAVE_GLYPHS[Math.abs(Math.floor(hash(i * 19 + tick * 7) * WAVE_GLYPHS.length))];
    const gIdx = idxOf(gCh);
    const band = inRes ? 2 : (opts.band ?? (hash(i * 31 + tick * 3) > 0.55 ? 2 : 1));
    const gw = inRes ? 8.6 : 6.4;
    const gh = inRes ? 11.4 : 8.4;
    const a = alpha * (inRes ? 0.96 : 0.42 + 0.34 * env);
    markAtlasGlyph(ctx, atlas, gIdx, band, x, y, gw, gh, a);
  }
  ctx.restore();
}

/** Deterministic scramble-to-real-text HTML helper for DOM reveals. */
export function buildScrambleHtml(
  text: string,
  progress: number,
  seed: number,
  tick: number,
  opts: { highlight?: string; highlightClass?: string; allowNewlines?: boolean } = {}
): string {
  const chars = Array.from(text);
  const n = chars.length;
  if (progress >= 1) {
    const body = opts.allowNewlines ? nlToBr(text) : escapeHtml(text);
    if (opts.highlight) {
      const escHl = escapeHtml(opts.highlight);
      return body.replace(escHl, `<span class="${opts.highlightClass ?? 'accent-word'}">${escHl}</span>`);
    }
    return body;
  }
  if (progress <= 0) {
    return chars.map(ch => (ch === '\n' ? '<br>' : `<span class="scram-ch" style="opacity:0">${escapeHtml(ch === ' ' ? '\u00a0' : ch)}</span>`)).join('');
  }
  let out = '';
  for (let i = 0; i < n; i++) {
    const ch = chars[i];
    if (ch === '\n') {
      out += '<br>';
      continue;
    }
    if (ch === ' ' || ch === '\u00a0') {
      out += ' ';
      continue;
    }
    const startAt = (i / Math.max(1, n)) * 0.58 + hash(seed + i * 17) * 0.14;
    const localP = clamp((progress - startAt) / 0.28);
    if (localP <= 0) {
      out += `<span class="scram-ch" style="opacity:0">${escapeHtml(ch)}</span>`;
    } else if (localP < 1) {
      const gi = Math.abs(Math.floor(hash(seed + i * 31 + tick * 13) * SCRAMBLE_POOL.length));
      const glyph = SCRAMBLE_POOL[gi] || '~';
      out += `<span class="scram-ch is-scram">${escapeHtml(glyph)}</span>`;
    } else {
      out += escapeHtml(ch);
    }
  }
  if (opts.highlight && progress > 0.85) {
    const escHl = escapeHtml(opts.highlight);
    out = out.replace(escHl, `<span class="${opts.highlightClass ?? 'accent-word'}">${escHl}</span>`);
  }
  return out;
}

/** 7-row dot-matrix digit glyphs (0..9) matching Screen 02's visual proportions. */
export const DOT_DIGITS: Record<string, string[]> = {
  '0': ['.1111.', '11..11', '11..11', '11..11', '11..11', '11..11', '.1111.'],
  '1': ['..11..', '.111..', '1111..', '..11..', '..11..', '..11..', '111111'],
  '2': ['.1111.', '11..11', '....11', '...11.', '..11..', '.11...', '111111'],
  '3': ['.1111.', '11..11', '....11', '..111.', '....11', '11..11', '.1111.'],
  '4': ['...11.', '..111.', '.11.11', '11..11', '111111', '....11', '....11'],
  '5': ['111111', '11....', '11111.', '....11', '....11', '11..11', '.1111.'],
  '6': ['..1111', '.11...', '11....', '11111.', '11..11', '11..11', '.1111.'],
  '7': ['111111', '....11', '...11.', '..11..', '..11..', '.11...', '.11...'],
  '8': ['.1111.', '11..11', '11..11', '.1111.', '11..11', '11..11', '.1111.'],
  '9': ['.1111.', '11..11', '11..11', '.11111', '....11', '...11.', '1111..'],
};

/** Compute dot coordinates for any integer number (e.g. 1..366) inside a target bounding box. */
export function buildNumberDots(
  value: number,
  left: number,
  top: number,
  maxWidth: number,
  maxHeight: number
): { dots: Array<{ x: number; y: number; r: number }>; right: number; bottom: number; radius: number } {
  const str = String(Math.max(0, Math.round(value)));
  const colsPerDigit = 6;
  const gapCols = 1.4;
  const totalCols = str.length * colsPerDigit + Math.max(0, str.length - 1) * gapCols;
  const rows = 7;
  const stepX = maxWidth / totalCols;
  const stepY = maxHeight / rows;
  const step = Math.min(stepX, stepY);
  const r = step * 0.43;
  const totalW = totalCols * step;
  const startX = left + Math.max(0, (maxWidth - totalW) * 0.5);
  const dots: Array<{ x: number; y: number; r: number }> = [];
  let cursor = 0;
  for (const ch of str) {
    const grid = DOT_DIGITS[ch] || DOT_DIGITS['0'];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < colsPerDigit; col++) {
        if (grid[row][col] === '1') {
          dots.push({
            x: startX + (cursor + col + 0.5) * step,
            y: top + (row + 0.5) * step,
            r,
          });
        }
      }
    }
    cursor += colsPerDigit + gapCols;
  }
  return {
    dots,
    right: startX + totalW,
    bottom: top + rows * step,
    radius: r,
  };
}
