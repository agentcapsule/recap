import type { RecapReportV3 } from '../data/schema';
import { wrapCanvasLine } from '../scenes/shared/canvasText';

const ink = '#181a20';
const blue = '#244fff';
const sans = '"Glow Sans SC Extended", "PingFang SC", sans-serif';
const display = '"Archivo Expanded", sans-serif';

/** Measure the variable-length parts before sizing the export canvas. */
export function layoutAnnualPoster(report: RecapReportV3, userNote: string) {
  const { portrait, year, rhythm, observed } = report;
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = '400 14px ' + sans;
  const subtitle = wrapCanvasLine(measure, portrait?.subtitle ?? '', 294);
  const tags: string[] = [];
  let row = '';
  for (const { label } of portrait?.tags ?? []) {
    const next = row ? `${row}    #${label}` : '#' + label;
    if (row && measure.measureText(next).width > 294) {
      tags.push(row);
      row = '#' + label;
    } else {
      row = next;
    }
  }
  if (row) tags.push(row);
  measure.font = '400 16px ' + sans;
  const note = wrapCanvasLine(measure, userNote, 330);
  const frameY = 290;
  const frameHeight = 154 + subtitle.length * 22 + tags.length * 23;
  const bottom = portrait ? frameY + frameHeight : 388;
  const height = bottom + 42 + (note.length ? 46 + note.length * 28 : 0);

  function draw(ctx: CanvasRenderingContext2D, capsule: HTMLCanvasElement) {
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(65,72,84,.08)';
    for (let y = 10; y < height; y += 12.5) {
      for (let x = 9; x < 390; x += 12.5) ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
    }
    ctx.fillStyle = ink;
    ctx.font = '700 27px ' + sans;
    ctx.fillText(report.seal.sealedTitle, 28, 42);
    ctx.fillStyle = blue;
    ctx.font = '500 11px ' + display;
    ctx.fillText(observed.rangeLabel, 29, 73);
    const end = ctx.measureText(observed.rangeLabel).width + 29;
    ctx.font = '400 13px ' + sans;
    ctx.fillStyle = ink;
    ctx.fillText(rhythm ? ` · ${rhythm.activeDays} 天已封存` : ' · 已封存', end + 4, 73);
    const size = portrait ? 264 : 352;
    ctx.drawImage(capsule, 195 - size / 2, (portrait ? 181 : 240) - size / 2, size, size);

    if (portrait) {
      ctx.save();
      ctx.translate(28, frameY);
      ctx.fillStyle = 'rgba(36,79,255,.45)';
      for (let y = 5; y < frameHeight + 5; y += 3) {
        for (let x = y < frameHeight ? 336 : 6; x < 339; x += 3) ctx.fillRect(x, y, 1.5, 1.5);
      }
      ctx.fillStyle = '#fafaf6';
      ctx.fillRect(0, 0, 334, frameHeight);
      ctx.fillStyle = blue;
      ctx.fillRect(0, 0, 334, 27);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0, 0, 334, frameHeight);
      ctx.fillStyle = '#fff';
      ctx.font = '600 10px ' + display;
      ctx.fillText('CAPSULE BROWSER', 11, 14);
      ctx.font = '12px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`capsule://${year}`, 323, 14);
      ctx.textAlign = 'center';
      ctx.fillStyle = ink;
      ctx.font = '700 19px ' + sans;
      ctx.fillText(portrait.titleLines[0], 167, 63, 294);
      ctx.font = '700 30px ' + sans;
      ctx.fillText(portrait.titleLines[1], 167, 98, 294);
      ctx.font = '400 14px ' + sans;
      subtitle.forEach((line, i) => ctx.fillText(line, 167, 132 + 22 * i));
      ctx.fillStyle = blue;
      tags.forEach((line, i) => ctx.fillText(line, 167, 145 + subtitle.length * 22 + 23 * i));
      ctx.restore();
    }

    if (note.length) {
      ctx.translate(29, bottom + 42);
      ctx.fillStyle = blue;
      ctx.font = '700 13px ' + sans;
      ctx.fillText(`写给 ${Number(year) + 1} 年的自己`, 0, 0);
      ctx.font = '400 16px ' + sans;
      note.forEach((line, i) => {
        const y = 32 + i * 28;
        ctx.fillStyle = ink;
        ctx.fillText(line, 0, y);
        ctx.fillStyle = 'rgba(36,79,255,.25)';
        ctx.fillRect(0, y + 14, 332, 0.7);
      });
    }
    ctx.restore();
  }

  return { draw, height };
}
